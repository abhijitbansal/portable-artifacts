// scripts/import.mjs as a command, on clips ffmpeg's lavfi sources make in a temp folder. No browser and no render: the written film is checked by
// make-motion's own `make.mjs <film> --outline --json` (it validates the film and builds the timeline in Node alone).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { siblingDir } from '../scripts/lib/siblings.mjs';
import { runExplainerJson } from '../scripts/lib/explainer.mjs';
import { makeClip, makeSceneClip } from './helpers/make-clip.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMPORT = path.join(SKILL, 'scripts', 'import.mjs');
const MAKE = path.join(SKILL, '..', 'make-motion', 'scripts', 'make.mjs');
const T = { timeout: 120000 };
const motion = (rel) => import(pathToFileURL(path.join(siblingDir('make-motion'), rel)).href);
const { probeClip } = await motion('scripts/v2/clips.mjs');
const { findFfmpeg, findFfprobe } = await motion('scripts/v2/render.mjs');
const ffprobe = findFfprobe({ ffmpeg: await findFfmpeg() });

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-import-'));
let seq = 0;
let plain;
let six;
let soundy;
let scenes;
after(() => fs.rmSync(root, { recursive: true, force: true }));
before(async () => {
  const dir = path.join(root, 'made');
  fs.mkdirSync(dir);
  plain = await makeClip(dir, { name: 'plain.mp4', seconds: 12 });
  six = await makeClip(dir, { name: 'six.mp4', seconds: 6 });
  soundy = await makeClip(dir, { name: 'soundy.mp4', seconds: 3, audioSeconds: 6 }); // 3 s of picture, 6 s of sound
  scenes = await makeSceneClip(dir);
});

const run = (args, { env } = {}) => new Promise((resolve) => {
  const child = spawn(process.execPath, [IMPORT, ...args], { cwd: os.tmpdir(), env: { ...process.env, ...env } });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('close', (code) => resolve({ code, stdout, stderr }));
});

// A fresh folder holding the recording and a cut list (two ranges, a zoom, a title and an end card), whose path comes back with the folder.
function setup(overrides = {}, { clip = plain, name = 'rec.mp4' } = {}) {
  const dir = fs.mkdtempSync(path.join(root, `f${++seq}-`));
  fs.copyFileSync(clip, path.join(dir, name));
  const cuts = {
    recording: name,
    title: 'A short tour',
    ranges: [{ from: 1, to: 4 }, { from: 6, to: 10, muted: true }],
    zooms: [{ at: 2.5, box: [10, 10, 200, 120] }],
    end: { say: 'That is the tour.' },
    ...overrides,
  };
  const file = path.join(dir, 'cuts.json');
  fs.writeFileSync(file, JSON.stringify(cuts));
  return { dir, file };
}

const digest = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const listing = (dir) => fs.readdirSync(dir, { recursive: true }).sort();
const importFolders = (dir) => fs.readdirSync(dir).filter((n) => /^import-\d+$/.test(n));
const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });

test('an import exits 0, writes import-1/ with clips, a still and a film make-motion accepts, and prints the notes and no masking line', T, async () => {
  const { dir, file } = setup();
  const r = await run([file]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const out = path.join(dir, 'import-1');
  assert.ok(fs.existsSync(path.join(out, 'clip-1.mp4')) && fs.existsSync(path.join(out, 'clip-2.mp4')));
  assert.ok(fs.existsSync(path.join(out, 'stills', 'still-1.png')));
  const film = JSON.parse(fs.readFileSync(path.join(out, 'film.json'), 'utf8'));
  assert.deepEqual(film.shots.map((s) => s.id), ['title', 'range-1-1', 'zoom-1', 'range-1-2', 'range-2-1', 'close']);
  assert.equal(film.shots[1].src, 'clip-1.mp4', 'a clip src is relative to the import folder');
  assert.ok(!/masked/.test(r.stdout), r.stdout);
  assert.match(r.stdout, /clip-1\.mp4/);
  assert.match(r.stdout, /shots: 6/);
  assert.match(r.stdout, /note: .*sound breaks at 2\.5 s for the still/);
  assert.ok(r.stdout.includes(`next: node ${MAKE} ${path.join(fs.realpathSync(out), 'film.json')} --json`), r.stdout);
  const made = spawnSync(process.execPath, [MAKE, path.join(out, 'film.json'), '--outline', '--json'], { encoding: 'utf8' });
  assert.equal(made.status, 0, made.stdout + made.stderr);
  assert.equal(JSON.parse(made.stdout.trim().split('\n').at(-1)).ok, true);
});

test('--json prints one JSON line with the folder and the film, and no warning', T, async () => {
  const { dir, file } = setup();
  const r = await run([file, '--json']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const lines = r.stdout.trim().split('\n');
  assert.equal(lines.length, 1);
  const body = JSON.parse(lines[0]);
  assert.equal(body.ok, true);
  assert.equal(body.file, path.join(fs.realpathSync(dir), 'import-1', 'film.json'));
  assert.equal(body.shots, 6);
  assert.equal('warning' in body, false);
});

test('a second run writes import-2/ and leaves import-1/ byte for byte', T, async () => {
  const { dir, file } = setup();
  assert.equal((await run([file])).code, 0);
  const first = path.join(dir, 'import-1');
  const before = Object.fromEntries(listing(first).filter((n) => fs.statSync(path.join(first, n)).isFile()).map((n) => [n, digest(path.join(first, n))]));
  const r = await run([file]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(importFolders(dir), ['import-1', 'import-2']);
  assert.ok(fs.existsSync(path.join(dir, 'import-2', 'film.json')));
  for (const [n, sum] of Object.entries(before)) assert.equal(digest(path.join(first, n)), sum, n);
});

test('a folder git would track exits 1 and writes no folder; an ignore line lets it through', T, async () => {
  const { dir, file } = setup();
  assert.equal(git(dir, 'init', '-q').status, 0);
  const r = await run([file]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /git would track import-\*\//);
  assert.deepEqual(importFolders(dir), []);
  fs.writeFileSync(path.join(dir, '.gitignore'), 'import-*/\n');
  assert.equal((await run([file])).code, 0);
});

test('the git check covers the folder being made: an ignore line for import-1/ alone does not let import-2/ through', T, async () => {
  const { dir, file } = setup();
  assert.equal(git(dir, 'init', '-q').status, 0);
  fs.writeFileSync(path.join(dir, '.gitignore'), 'import-1/\n');
  assert.equal((await run([file])).code, 0);
  const r = await run([file]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /git would track import-2\//);
  assert.deepEqual(importFolders(dir), ['import-1']);
});

test('a recording that is a text file exits 1 under recording and writes no folder', T, async () => {
  const text = path.join(root, 'not-a-video.txt');
  fs.writeFileSync(text, 'hello');
  const { dir, file } = setup({}, { clip: text });
  const r = await run([file]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /recording:/);
  assert.deepEqual(importFolders(dir), []);
});

test('an ffmpeg failure partway exits 1, names the import folder it left and says the next run takes the next number', T, async () => {
  const { dir, file } = setup();
  const fake = path.join(fs.mkdtempSync(path.join(root, 'fake-')), 'ffmpeg');
  fs.writeFileSync(fake, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const r = await run([file], { env: { FFMPEG_PATH: fake } });
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /recording:/);
  assert.match(r.stdout, /import-1\//);
  assert.match(r.stdout, /import-2\//);
  assert.deepEqual(importFolders(dir), ['import-1']);
  assert.ok(!fs.existsSync(path.join(dir, 'import-1', 'film.json')));
  const again = await run([file]);
  assert.equal(again.code, 0, again.stdout + again.stderr);
  assert.deepEqual(importFolders(dir), ['import-1', 'import-2']);
});

test('--scenes prints the two scene times of the red-blue-red clip and writes nothing', T, async () => {
  const dir = fs.mkdtempSync(path.join(root, 'scenes-'));
  const rec = path.join(dir, 'scenes.mp4');
  fs.copyFileSync(scenes, rec);
  const before = listing(dir);
  const r = await run(['--scenes', rec]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /duration: 6\.0 s/);
  assert.match(r.stdout, /size: 320 x 200 px/);
  assert.match(r.stdout, /codec: h264/);
  assert.match(r.stdout, /sound: no/);
  assert.match(r.stdout, /scenes: 2(\.0)?, 4(\.0)?\s*$/m);
  assert.deepEqual(listing(dir), before);
  const j = await run(['--scenes', rec, '--json']);
  const body = JSON.parse(j.stdout.trim());
  assert.equal(body.ok, true);
  assert.equal(body.times.length, 2);
  assert.equal(body.more, false);
});

test('--scenes on a text file named .mp4 exits 1', T, async () => {
  const bad = path.join(root, 'fake.mp4');
  fs.writeFileSync(bad, 'not a video');
  const r = await run(['--scenes', bad]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /recording:/);
});

// An import folder with its film, made by a real import, and a film.mp4 beside it (any made clip: compare only reads the name, size and place).
async function imported() {
  const { dir, file } = setup();
  assert.equal((await run([file])).code, 0);
  const out = path.join(dir, 'import-1');
  fs.copyFileSync(plain, path.join(out, 'film.mp4'));
  return { dir, out, film: path.join(out, 'film.json') };
}

test('--compare with a link to an .mp4 outside the import folder exits 1 and writes nothing', T, async () => {
  const { out, film } = await imported();
  fs.rmSync(path.join(out, 'film.mp4'));
  fs.symlinkSync(plain, path.join(out, 'film.mp4'));
  const r = await run([film, '--compare', path.join(out, 'film.mp4')]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /video:/);
  assert.ok(!fs.existsSync(path.join(out, 'compare.json')));
});

test('--compare with an .mp4 inside writes compare.json that make-explainer validates, and prints the build command', T, async () => {
  const { out, film } = await imported();
  const r = await run([film, '--compare', path.join(out, 'film.mp4')]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const spec = path.join(fs.realpathSync(out), 'compare.json');
  assert.ok(r.stdout.includes(`wrote ${spec}`), r.stdout);
  assert.match(r.stdout, /next: node .*build\.mjs .*compare\.json/);
  const body = JSON.parse(fs.readFileSync(spec, 'utf8'));
  assert.equal(body.title, 'A short tour');
  assert.equal(body.sections[0].type, 'table');
  assert.equal(body.sections[1].video, 'film.mp4');
  const checked = runExplainerJson('validate', [spec, '--json']);
  assert.equal(checked.status, 0, JSON.stringify(checked.result));
  const again = await run([film, '--compare', path.join(out, 'film.mp4')]);
  assert.equal(again.code, 1, 'compare.json is never overwritten');
});

test('--compare with no cuts.json in the import folder exits 1 naming it', T, async () => {
  const { out, film } = await imported();
  fs.renameSync(path.join(out, 'cuts.json'), path.join(out, 'moved.json'));
  const r = await run([film, '--compare', path.join(out, 'film.mp4')]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /cuts\.json/);
});

test('an import writes the checked cut list into import-<n>/cuts.json and never over an existing one', T, async () => {
  const { dir, file } = setup();
  assert.equal((await run([file])).code, 0);
  const kept = JSON.parse(fs.readFileSync(path.join(dir, 'import-1', 'cuts.json'), 'utf8'));
  assert.deepEqual(kept, JSON.parse(fs.readFileSync(file, 'utf8')));
});

test('--compare reads import-<n>/cuts.json: another cut list one folder up changes nothing on the timing sheet', T, async () => {
  const { dir, out, film } = await imported();
  fs.writeFileSync(path.join(dir, 'cuts.json'), JSON.stringify({ recording: 'rec.mp4', ranges: [{ from: 7, to: 9 }] }));
  const r = await run([film, '--compare', path.join(out, 'film.mp4')]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const spec = JSON.parse(fs.readFileSync(path.join(out, 'compare.json'), 'utf8'));
  const titles = spec.sections.map((s) => s.title);
  assert.ok(titles.includes('Range 1 as recorded (0:01.0 to 0:04.0)') && titles.includes('Range 2 as recorded (0:06.0 to 0:10.0)'), titles.join(' | '));
  assert.ok(spec.sections[0].rows.some((row) => row[0] === 'range-1-1' && row[1] === '0:01.0 to 0:02.5'));
});

test('a range ending 0.04 s past the clip end gives a film whose last clip shot ends inside the cut', T, async () => {
  const { dir, file } = setup({ ranges: [{ from: 2, to: 6.04 }], zooms: [], end: undefined }, { clip: six });
  const r = await run([file]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const out = path.join(dir, 'import-1');
  const cut = await probeClip({ file: path.join(out, 'clip-1.mp4'), ffprobe });
  const shots = JSON.parse(fs.readFileSync(path.join(out, 'film.json'), 'utf8')).shots.filter((s) => s.show === 'media');
  assert.ok(shots.at(-1).out <= cut.duration, `out ${shots.at(-1).out} past the cut's ${cut.duration}`);
});

test('a cut that comes out under 1 s is refused under recording, names the folder left, and writes no film', T, async () => {
  const { dir, file } = setup({ ranges: [{ from: 5.04, to: 6.04, muted: true }], zooms: [] }, { clip: six });
  const r = await run([file]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /recording:/);
  assert.match(r.stdout, /import-1\//);
  assert.deepEqual(importFolders(dir), ['import-1']);
  assert.ok(!fs.existsSync(path.join(dir, 'import-1', 'film.json')));
});

test('a zoom past the picture (3 s of picture, 6 s of sound, zoom at 4.5 s) is refused, not a film missing its still', T, async () => {
  const { dir, file } = setup({ ranges: [{ from: 1, to: 6 }], zooms: [{ at: 4.5, box: [10, 10, 100, 60] }] }, { clip: soundy });
  const r = await run([file]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /recording:.*no picture/);
  assert.match(r.stdout, /import-1\//);
  assert.ok(!fs.existsSync(path.join(dir, 'import-1', 'film.json')));
});

test('a range from 1e-7 s imports: times reach ffmpeg in plain decimals', T, async () => {
  const { dir, file } = setup({ ranges: [{ from: 1e-7, to: 3 }], zooms: [] });
  const r = await run([file]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'import-1', 'film.json')));
});

test('a cut list look outside the stills looks exits 1 naming the allowed looks, before any clip is encoded: no import folder is made', T, async () => {
  for (const look of ['nope', 'studio']) {
    const { dir, file } = setup({ look });
    const r = await run([file]);
    assert.equal(r.code, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /look: .*is not a look for a recording; use keynote, desk, cosmos, ledger, poster, midnight, terminal, spark/, look);
    assert.deepEqual(importFolders(dir), [], `${look}: nothing was encoded`);
  }
});

test('a film make-motion refuses (a title with an unpaired mark) exits 1, names film.json and the problem, and the file stays', T, async () => {
  const { dir, file } = setup({ title: 'A *broken title' });
  const r = await run([file]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  const film = path.join(fs.realpathSync(dir), 'import-1', 'film.json');
  assert.ok(r.stdout.includes(film), r.stdout);
  assert.match(r.stdout, /edit film\.json or the cut list/);
  assert.ok(fs.existsSync(film));
});

test('--look draws the film in that look, over the cut list\'s own, and make-motion accepts it; the cut list copy is as checked', T, async () => {
  const { dir, file } = setup({ look: 'desk' });
  const r = await run([file, '--look', 'ledger']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const out = path.join(dir, 'import-1');
  assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'film.json'), 'utf8')).look, 'ledger');
  assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'cuts.json'), 'utf8')).look, 'desk', 'cuts.json is the cut list as checked, not the flag');
  const plain = setup();
  const p = await run([plain.file]);
  assert.equal(p.code, 0, p.stdout + p.stderr);
  assert.equal(JSON.parse(fs.readFileSync(path.join(plain.dir, 'import-1', 'film.json'), 'utf8')).look, 'keynote', 'no flag, no cut-list look: keynote as before');
});

test('--look wins over a bad cuts.look: the import is written and --compare of it still reads the list', T, async () => {
  const { dir, file } = setup({ look: 'studio' });
  assert.equal((await run([file])).code, 1, 'no --look: the bad look is refused');
  assert.deepEqual(importFolders(dir), []);
  const r = await run([file, '--look', 'keynote']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const out = path.join(dir, 'import-1');
  assert.equal(JSON.parse(fs.readFileSync(path.join(out, 'film.json'), 'utf8')).look, 'keynote');
  fs.copyFileSync(plain, path.join(out, 'film.mp4'));
  const c = await run([path.join(out, 'film.json'), '--compare', path.join(out, 'film.mp4')]);
  assert.equal(c.code, 0, c.stdout + c.stderr);
});

test('a 9:16 recording takes the six tall looks: midnight and terminal exit 1 naming the six, before any clip is encoded; --look wins over the cut list', T, async () => {
  const tall = await makeClip(path.join(root, 'made'), { name: 'tall.mp4', seconds: 12, rotate: 90 });
  const tallLooks = 'keynote, desk, cosmos, ledger, poster, spark';
  for (const look of ['midnight', 'terminal']) {
    const fromList = setup({ look }, { clip: tall });
    const a = await run([fromList.file]);
    assert.equal(a.code, 1, a.stdout + a.stderr);
    assert.ok(a.stdout.includes(`use ${tallLooks}`), a.stdout);
    assert.deepEqual(importFolders(fromList.dir), [], 'nothing was encoded');
    const fromFlag = setup({}, { clip: tall });
    const b = await run([fromFlag.file, '--look', look]);
    assert.equal(b.code, 1, b.stdout + b.stderr);
    assert.ok(b.stdout.includes(`use ${tallLooks}`), b.stdout);
    assert.deepEqual(importFolders(fromFlag.dir), []);
    const wins = setup({ look }, { clip: tall });
    assert.equal((await run([wins.file, '--look', 'spark'])).code, 0, '--look spark wins');
  }
});

test('--look with a name outside the stills looks exits 2 before any folder is made', T, async () => {
  const { dir, file } = setup();
  const r = await run([file, '--look', 'studio']);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /keynote, desk, cosmos, ledger, poster, midnight, terminal, spark/);
  assert.deepEqual(importFolders(dir), []);
});

test('a missing ffmpeg and ffprobe is usage (exit 2), before any check probes the recording, and no folder is made', T, async () => {
  const { dir, file } = setup();
  const empty = fs.mkdtempSync(path.join(root, 'empty-'));
  const r = await run([file], { env: { PATH: empty, FFMPEG_PATH: '', FFPROBE_PATH: '' } });
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /ffmpeg not found/);
  assert.deepEqual(importFolders(dir), []);
  const s = await run(['--scenes', path.join(dir, 'rec.mp4')], { env: { PATH: empty, FFMPEG_PATH: '', FFPROBE_PATH: '' } });
  assert.equal(s.code, 2, s.stdout + s.stderr);
});

test('a missing make-explainer is usage (exit 2) for --compare and writes no compare.json', T, async () => {
  const { out, film } = await imported();
  const none = fs.mkdtempSync(path.join(root, 'no-siblings-'));
  const r = await run([film, '--compare', path.join(out, 'film.mp4')], { env: { NODE_ENV: 'test', PA_SIBLINGS_ROOT: none } });
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /make-explainer/);
  assert.ok(!fs.existsSync(path.join(out, 'compare.json')));
});

test('usage: no positional, an unknown flag, an extra positional or two commands at once all exit 2, and --json says so as JSON', T, async () => {
  const { file } = setup();
  assert.equal((await run([])).code, 2);
  assert.equal((await run([file, '--nope'])).code, 2);
  assert.equal((await run([file, '--scenes', '--compare', 'x.mp4'])).code, 2);
  assert.equal((await run([file, 'extra'])).code, 2);
  const j = await run([file, '--nope', '--json']);
  assert.equal(JSON.parse(j.stdout.trim()).ok, false);
});
