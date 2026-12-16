// The cut list and the recording, checked (scripts/lib/recording-check.mjs): every made clip comes from ffmpeg's lavfi sources in a temp folder.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { siblingDir } from '../scripts/lib/siblings.mjs';
import { checkCuts, readCuts, RECORDING_MAX_BYTES, RECORDING_MAX_SECONDS, RANGES_MAX_SECONDS } from '../scripts/lib/recording-check.mjs';
import { STILLS_LOOKS, TALL_LOOKS } from '../scripts/lib/schema.mjs';
import { Refused } from '../scripts/lib/demo-out.mjs';
import { makeClip } from './helpers/make-clip.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-rec-'));
let seq = 0;
const folder = () => fs.mkdtempSync(path.join(root, `f${++seq}-`));
const clips = {};
const { probeClip } = await import(pathToFileURL(path.join(siblingDir('make-motion'), 'scripts/v2/clips.mjs')).href);

before(async () => {
  const dir = path.join(root, 'clips');
  fs.mkdirSync(dir);
  clips.plain = await makeClip(dir, { name: 'plain.mp4' });
  clips.turned = await makeClip(dir, { name: 'turned.mp4', rotate: 90 });
  clips.extraAudio = await makeClip(dir, { name: 'extra.mp4', extraAudio: true });
  clips.subtitle = await makeClip(dir, { name: 'sub.mp4', subtitle: true });
  const gif = path.join(dir, 'anim.mp4');
  execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=64x64:rate=5:duration=1', '-f', 'gif', gif]);
  clips.gif = gif;
});
after(() => fs.rmSync(root, { recursive: true, force: true }));

test('two zooms under 1 s apart are refused: the clip between them would be shorter than a shot may be', async () => {
  const errors = await refusal(cutsFor({ ranges: [{ from: 0, to: 5.5 }], zooms: [{ at: 2, box: [0, 0, 100, 100] }, { at: 2.5, box: [0, 0, 100, 100] }] }));
  assert.deepEqual(paths(errors), ['zooms[1].at']);
});

test('a cut list with no title reads clean: the title is optional', async () => {
  const file = cutsFor({ title: undefined });
  const { cuts } = await checkCuts(file);
  assert.equal(cuts.title, undefined);
});

// Writes cuts.json in a fresh folder, the clip linked in as `name`, and returns its path.
function cutsFor(overrides = {}, { clip = clips.plain, name = 'rec.mp4' } = {}) {
  const dir = folder();
  const dest = path.join(dir, name);
  if (clip !== null) fs.copyFileSync(clip, dest);
  const cuts = { recording: name, title: 'A title', ranges: [{ from: 1, to: 3 }, { from: 3.5, to: 5.5 }], ...overrides };
  const file = path.join(dir, 'cuts.json');
  fs.writeFileSync(file, JSON.stringify(cuts));
  return file;
}

async function refusal(file, opts) {
  try {
    await checkCuts(file, opts);
  } catch (error) {
    assert.ok(error instanceof Refused, `a Refused, got ${error?.stack}`);
    return error.errors;
  }
  return assert.fail('checkCuts did not refuse');
}
const paths = (errors) => errors.map((e) => e.path);

// A probe that reads the real clip, then reports another length: a long recording without a long file.
const longProbe = (duration) => async (args) => ({ ...(await probeClip(args)), duration });

test('a made clip with two ranges reads clean', async () => {
  const file = cutsFor({ zooms: [{ at: 2, box: [10, 10, 100, 80] }] });
  const got = await checkCuts(file);
  assert.equal(got.dir, fs.realpathSync(path.dirname(file)));
  assert.equal(got.cuts.ranges.length, 2);
  assert.equal(got.recording, fs.realpathSync(path.join(path.dirname(file), 'rec.mp4')));
  assert.equal(got.probe.width, 640);
  assert.equal(got.probe.height, 400);
  assert.equal(got.wordsFile, null);
});

test('the limits are the plan numbers', () => {
  assert.equal(RECORDING_MAX_BYTES, 4 * 1024 ** 3);
  assert.equal(RECORDING_MAX_SECONDS, 600);
  assert.equal(RANGES_MAX_SECONDS, 180);
});

test('a text file named .mp4 is refused under recording, before any decode', async () => {
  const dir = folder();
  fs.writeFileSync(path.join(dir, 'rec.mp4'), 'not a video at all');
  fs.writeFileSync(path.join(dir, 'cuts.json'), JSON.stringify({ recording: 'rec.mp4', title: 't', ranges: [{ from: 1, to: 3 }] }));
  const errors = await refusal(path.join(dir, 'cuts.json'));
  assert.deepEqual(paths(errors), ['recording']);
  assert.match(errors[0].message, /cannot be read as a clip/);
});

test('a GIF named .mp4 is refused for its format', async () => {
  const errors = await refusal(cutsFor({}, { clip: clips.gif }));
  assert.deepEqual(paths(errors), ['recording']);
  assert.match(errors[0].message, /gif|cannot be read as a clip/);
});

test('a second audio stream and a subtitle stream are refused', async () => {
  const two = await refusal(cutsFor({}, { clip: clips.extraAudio }));
  assert.deepEqual(paths(two), ['recording']);
  assert.match(two[0].message, /2 audio streams/);
  const sub = await refusal(cutsFor({}, { clip: clips.subtitle }));
  assert.deepEqual(paths(sub), ['recording']);
  assert.match(sub[0].message, /not one of the accepted codecs/); // the mov_text decoder is off make-motion's list, so ffprobe stops there
});

test('a directory and a link to a directory are not recordings', async () => {
  const dir = folder();
  fs.mkdirSync(path.join(dir, 'rec.mp4'));
  fs.mkdirSync(path.join(dir, 'real'));
  fs.symlinkSync(path.join(dir, 'real'), path.join(dir, 'link.mp4'));
  for (const name of ['rec.mp4', 'link.mp4']) {
    fs.writeFileSync(path.join(dir, 'cuts.json'), JSON.stringify({ recording: name, title: 't', ranges: [{ from: 1, to: 3 }] }));
    const errors = await refusal(path.join(dir, 'cuts.json'));
    assert.deepEqual(paths(errors), ['recording'], name);
    assert.match(errors[0].message, /regular file/);
  }
});

test('an .avi name and a file over maxBytes are refused before ffprobe runs', async () => {
  const avi = await refusal(cutsFor({ recording: 'rec.avi' }, { name: 'rec.avi' }));
  assert.deepEqual(paths(avi), ['recording']);
  assert.match(avi[0].message, /MP4, MOV, M4V, WebM or MKV/);
  const big = await refusal(cutsFor(), { maxBytes: 1000 });
  assert.deepEqual(paths(big), ['recording']);
  assert.match(big[0].message, /bytes/);
});

test('a recording longer than 600 s is refused', async () => {
  const errors = await refusal(cutsFor(), { probe: longProbe(601) });
  assert.deepEqual(paths(errors), ['recording']);
  assert.match(errors[0].message, /600/);
});

test('a range that is not a number, or is negative, is refused under its own path', async () => {
  assert.deepEqual(paths(await refusal(cutsFor({ ranges: [{ from: '1', to: 3 }] }))), ['ranges[0].from']);
  assert.deepEqual(paths(await refusal(cutsFor({ ranges: [{ from: -1, to: 3 }] }))), ['ranges[0].from']);
});

test('a reversed range, an overlap and a range past the end are refused, never clamped', async () => {
  assert.deepEqual(paths(await refusal(cutsFor({ ranges: [{ from: 3, to: 2 }] }))), ['ranges[0].to']);
  assert.deepEqual(paths(await refusal(cutsFor({ ranges: [{ from: 1, to: 3 }, { from: 2.5, to: 5 }] }))), ['ranges[1].from']);
  assert.deepEqual(paths(await refusal(cutsFor({ ranges: [{ from: 1, to: 3 }, { from: 4, to: 6.5 }] }))), ['ranges[1].to']);
});

test('a range under 1 s and a range over 60 s are refused', async () => {
  assert.deepEqual(paths(await refusal(cutsFor({ ranges: [{ from: 1, to: 1.5 }] }))), ['ranges[0].to']);
  const long = await refusal(cutsFor({ ranges: [{ from: 0, to: 61 }] }), { probe: longProbe(120) });
  assert.deepEqual(paths(long), ['ranges[0].to']);
  assert.match(long[0].message, /60/);
});

test('ranges that total over 180 s are refused, and nine ranges are too many', async () => {
  const ranges = [0, 50, 100, 150].map((from) => ({ from, to: from + 50 }));
  const total = await refusal(cutsFor({ ranges }), { probe: longProbe(300) });
  assert.deepEqual(paths(total), ['ranges']);
  assert.match(total[0].message, /180/);
  const nine = Array.from({ length: 9 }, (_, k) => ({ from: k * 2, to: k * 2 + 1.5 }));
  assert.deepEqual(paths(await refusal(cutsFor({ ranges: nine }))), ['ranges']);
});

test('a zoom box outside the frame, and a zoom 0.5 s from a range edge, are refused', async () => {
  assert.deepEqual(paths(await refusal(cutsFor({ zooms: [{ at: 2, box: [600, 10, 100, 80] }] }))), ['zooms[0].box']);
  assert.deepEqual(paths(await refusal(cutsFor({ zooms: [{ at: 2, box: [10, 10, 0, 80] }] }))), ['zooms[0].box']);
  assert.deepEqual(paths(await refusal(cutsFor({ zooms: [{ at: 1.5, box: [10, 10, 100, 80] }] }))), ['zooms[0].at']);
  assert.deepEqual(paths(await refusal(cutsFor({ zooms: [{ at: 3.2, box: [10, 10, 100, 80] }] }))), ['zooms[0].at']);
});

test('a clip turned 90 degrees is checked as shown: sides swapped', async () => {
  const opts = { clip: clips.turned };
  const ok = await checkCuts(cutsFor({ format: '9:16', zooms: [{ at: 2, box: [0, 0, 400, 640] }] }, opts));
  assert.equal(ok.probe.width, 400);
  assert.equal(ok.probe.height, 640);
  assert.deepEqual(paths(await refusal(cutsFor({ format: '9:16', zooms: [{ at: 2, box: [0, 0, 640, 400] }] }, opts))), ['zooms[0].box']);
});

test('a format against the shape of the recording is refused under format', async () => {
  const wide = await refusal(cutsFor({ format: '9:16' }));
  assert.deepEqual(paths(wide), ['format']);
  assert.match(wide[0].message, /use 16:9 for a landscape recording/);
  const tall = await refusal(cutsFor({ format: '16:9' }, { clip: clips.turned }));
  assert.deepEqual(paths(tall), ['format']);
  assert.match(tall[0].message, /use 9:16 for a portrait recording/);
});

test('the cut list is a closed schema: an unknown key and a missing recording are refused', async () => {
  assert.deepEqual(paths(await refusal(cutsFor({ speed: 2 }))), ['speed']);
  const dir = folder();
  fs.writeFileSync(path.join(dir, 'cuts.json'), JSON.stringify({ title: 't', ranges: [{ from: 1, to: 3 }] }));
  assert.deepEqual(paths(await refusal(path.join(dir, 'cuts.json'))), ['recording']);
});

test('a cut list look outside the recording looks is refused when the list is read, naming the looks, before the recording is touched', async () => {
  for (const look of ['studio', 'pop', 'x'.repeat(100)]) {
    const errors = await refusal(cutsFor({ look }, { clip: null })); // no recording file: only the look can be what is refused
    assert.deepEqual(paths(errors), ['look'], look);
    assert.ok(errors[0].message.includes(STILLS_LOOKS.join(', ')), errors[0].message);
    assert.ok(errors[0].message.length < 300, 'a hostile name is not echoed whole');
  }
  for (const look of STILLS_LOOKS) assert.equal(readCuts(cutsFor({ look }, { clip: null })).look, look, look);
});

test('--look wins over the cut list: a bad cuts.look is no refusal when a valid look is given, and is one when none is', async () => {
  const bad = cutsFor({ look: 'studio' });
  assert.deepEqual(paths(await refusal(bad)), ['look']);
  assert.deepEqual(paths(await refusal(bad, {})), ['look']);
  const got = await checkCuts(bad, { look: 'keynote' });
  assert.equal(got.cuts.look, 'studio', 'cuts.json keeps the list as checked');
  assert.equal(readCuts(bad, { checkLook: false }).look, 'studio');
});

test('a 9:16 recording takes the six tall looks: midnight and terminal are refused naming them, from the cut list or --look, and --look wins', async () => {
  const six = TALL_LOOKS.join(', ');
  for (const look of ['midnight', 'terminal']) {
    for (const [overrides, opts] of [[{ look }, undefined], [{ look, format: '9:16' }, undefined], [{}, { look }], [{ look: 'keynote' }, { look }]]) {
      const errors = await refusal(cutsFor(overrides, { clip: clips.turned }), opts);
      assert.deepEqual(paths(errors), ['look'], `${look} ${JSON.stringify(overrides)} ${JSON.stringify(opts)}`);
      assert.ok(errors[0].message.includes(six), errors[0].message);
      assert.ok(errors[0].message.includes('9:16'), errors[0].message);
      assert.ok(!errors[0].message.includes('midnight, terminal'), 'the list does not offer the two looks it refuses');
    }
    await checkCuts(cutsFor({ look }), {}); // a wide recording keeps them
    await checkCuts(cutsFor({ look }, { clip: clips.turned }), { look: 'keynote' }); // --look wins over a cut list look this format refuses
  }
  for (const look of TALL_LOOKS) await checkCuts(cutsFor({ look }, { clip: clips.turned }));
});

test('a words file must be a .srt or .vtt and at most 1 MiB', async () => {
  const bad = cutsFor({ words: 'words.txt' });
  fs.writeFileSync(path.join(path.dirname(bad), 'words.txt'), 'x');
  assert.deepEqual(paths(await refusal(bad)), ['words']);
  const huge = cutsFor({ words: 'big.srt' });
  fs.writeFileSync(path.join(path.dirname(huge), 'big.srt'), Buffer.alloc(1024 ** 2 + 1, 97));
  assert.deepEqual(paths(await refusal(huge)), ['words']);
  const fine = cutsFor({ words: 'w.vtt' });
  fs.writeFileSync(path.join(path.dirname(fine), 'w.vtt'), 'WEBVTT\n');
  const got = await checkCuts(fine);
  assert.equal(got.wordsFile, fs.realpathSync(path.join(path.dirname(fine), 'w.vtt')));
});

test('a folder git would track is refused, and passes once import-*/ is ignored', async () => {
  const file = cutsFor();
  const dir = path.dirname(file);
  const init = spawnSync('git', ['init', '-q'], { cwd: dir });
  assert.equal(init.status, 0, 'git init');
  const errors = await refusal(file);
  assert.match(errors[0].message, /git would track import-\*\/ \(your recording's frames\); add the line import-\*\/ to a \.gitignore/);
  fs.writeFileSync(path.join(dir, '.gitignore'), 'import-*/\n');
  await checkCuts(file);
});
