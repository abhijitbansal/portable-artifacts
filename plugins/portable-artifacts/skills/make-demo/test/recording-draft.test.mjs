// draftRecordingFilm (scripts/lib/recording-draft.mjs) on hand-made inputs: shot order, the segment rule, captions from cues, the zoom stills, the bed,
// the notes, and make-motion's own validation of the written film (made clips and a made still in a temp folder).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { draftRecordingFilm, FIT_ASPECT_TOLERANCE, STILL_FRAME } from '../scripts/lib/recording-draft.mjs';
import { parseCues } from '../scripts/lib/recording-words.mjs';
import { partOf } from '../scripts/lib/promo-part.mjs';
import { STILLS_LOOKS } from '../scripts/lib/schema.mjs';
import { siblingDir } from '../scripts/lib/siblings.mjs';
import { makeClip } from './helpers/make-clip.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAKE = path.join(SKILL, '..', 'make-motion', 'scripts', 'make.mjs');
const { findFfmpeg } = await import(pathToFileURL(path.join(siblingDir('make-motion'), 'scripts/v2/render.mjs')).href);

const PROBE = { width: 1280, height: 800, duration: 60, audio: true };
const CUTS = {
  recording: 'rec.mp4',
  title: 'Board tour',
  ranges: [{ from: 2, to: 12, title: 'Drag a card' }, { from: 20, to: 26, muted: true }],
  zooms: [{ at: 6, box: [100, 100, 400, 200] }],
  end: { say: 'That is the board.', ask: 'Try it', mark: 'Board' },
};
const CLIPS = [{ src: 'clip-1.mp4', from: 2, to: 12, audio: true }, { src: 'clip-2.mp4', from: 20, to: 26, audio: false }];
const STILLS = [{ src: 'stills/still-1.png', at: 6, box: [100, 100, 400, 200] }];
const draft = (over = {}) => draftRecordingFilm({ cuts: CUTS, probe: PROBE, clips: CLIPS, stills: STILLS, cues: [], ...over });
const ids = (film) => film.shots.map((s) => s.id);

test('a zoom in a range with no sound (a silent recording or a muted range) gets no sound-break note', () => {
  const silent = CLIPS.map((c) => ({ ...c, audio: false }));
  const { notes } = draftRecordingFilm({ cuts: CUTS, probe: PROBE, clips: silent, stills: STILLS, cues: [] });
  assert.ok(!notes.some((n) => n.startsWith('sound breaks')), notes.join(' | '));
  assert.ok((CUTS.zooms ?? []).length > 0, 'the fixture has a zoom');
});

test('every bled clip shot keeps its subject high, so a caption card never enlarges one segment of a range and not the next', () => {
  const { film } = draftRecordingFilm({ cuts: CUTS, probe: { ...PROBE, width: 1920, height: 1080 }, clips: CLIPS, stills: STILLS, cues: [cueOf(2, 3)] });
  const clips = film.shots.filter((s) => s.show === 'media');
  assert.ok(clips.length > 1 && clips.every((s) => s.fit === 'bleed'));
  for (const shot of clips) assert.deepEqual(shot.focus, [0.5, 0.3], shot.id);
});
const segments = (film, k) => film.shots.filter((s) => s.id.startsWith(`range-${k}-`) && s.show === 'media');
const cueOf = (start, end, text = 'words') => ({ start, end, text });

test('the shot order is segments, zoom, segments, then the next range and the close; the titles are supers on the first clip, not cards', () => {
  const { film } = draft();
  assert.deepEqual(ids(film), ['range-1-1', 'zoom-1', 'range-1-2', 'range-2-1', 'close']);
  assert.deepEqual(film.shots[0].supers, [{ text: 'Drag a card', at: 0.4, place: 'lower' }, { text: 'Board tour', at: 0.4, place: 'chip' }]);
  assert.equal(film.shots.some((s) => s.show === 'statement'), false);
  assert.deepEqual(film.shots.at(-1), { id: 'close', show: 'end', cut: 'cut', say: 'That is the board.', ask: 'Try it', mark: 'Board' });
});

test('a title that cannot be a super stays a card, with a note: a short first clip, a title over 42 characters, a look with no supers', () => {
  const cuts = (over) => ({ ...CUTS, zooms: [], ...over });
  const short = draft({ cuts: cuts({ title: undefined, ranges: [{ from: 2, to: 3.5, title: 'Drag a card' }] }), clips: [{ src: 'clip-1.mp4', from: 2, to: 3.5, audio: true }], stills: [] });
  assert.deepEqual(ids(short.film), ['range-1-title', 'range-1-1', 'close']);
  assert.deepEqual(short.film.shots[0], { id: 'range-1-title', show: 'statement', say: 'Drag a card', cut: 'cut' });
  assert.ok(short.notes.some((n) => /range 1 title stays a card: .*too short for a super/.test(n)), short.notes.join('|'));
  const title = 'Drag the card from the backlog into the done column';
  const long = draft({ cuts: cuts({ title, ranges: [{ from: 2, to: 12, title }] }), clips: [CLIPS[0]], stills: [] });
  assert.ok(title.length > 42);
  assert.deepEqual(ids(long.film).slice(0, 3), ['title', 'range-1-title', 'range-1-1']);
  assert.equal(JSON.stringify(long.film).includes('supers'), false);
  assert.ok(long.notes.includes('range 1 title is over 42 characters: it stays a card'), long.notes.join('|'));
  assert.ok(long.notes.includes('the film title is over 42 characters: it stays a card'), long.notes.join('|'));
  const pop = draft({ cuts: cuts({ look: 'pop' }) });
  assert.deepEqual(ids(pop.film).slice(0, 3), ['title', 'range-1-title', 'range-1-1']);
  assert.equal(JSON.stringify(pop.film).includes('supers'), false);
  assert.ok(pop.notes.includes('look "pop" takes no supers: the words stay on cards'), pop.notes.join('|'));
  assert.equal(draft().notes.some((n) => /takes no supers/.test(n)), false);
});

test('a super ends before its clip does: at 0.4 s plus the hold of max(1.5, characters / 20 + 0.5) is under the clip\'s hold', () => {
  const { film } = draft();
  for (const shot of film.shots.filter((s) => s.supers !== undefined)) {
    for (const s of shot.supers) assert.ok(s.at + Math.max(1.5, s.text.length / 20 + 0.5) < shot.hold, `${shot.id}: ${s.text}`);
    assert.ok(shot.supers.length <= 8 && shot.supers.every((s) => s.text.length <= 42));
  }
  const text = 'x'.repeat(42); // 42 / 20 + 0.5 = 2.6 s, so 3.0 s in all: a 3.0 s clip is too short, a 3.1 s one is not
  const on = (to) => draft({ cuts: { ...CUTS, title: undefined, zooms: [], ranges: [{ from: 2, to, title: text }] }, clips: [{ src: 'clip-1.mp4', from: 2, to, audio: true }], stills: [] }).film;
  assert.equal(on(5).shots[0].show, 'statement');
  assert.equal(on(5.1).shots[0].show, 'media');
});

test('every shot cuts in hard, the first too (make-motion accepts "cut" on the first shot)', () => {
  assert.ok(draft().film.shots.every((s) => s.cut === 'cut'));
  const bare = draft({ cuts: { recording: 'rec.mp4', ranges: [{ from: 2, to: 12 }] }, clips: [CLIPS[0]], stills: [] }).film;
  assert.deepEqual(ids(bare), ['range-1-1']);
  assert.equal(bare.shots[0].cut, 'cut');
});

test('the root carries version 2, mode pro, the look (keynote by default) and no voice', () => {
  const { film } = draft();
  assert.deepEqual({ version: film.version, mode: film.mode, look: film.look, format: film.format }, { version: 2, mode: 'pro', look: 'keynote', format: '16:9' });
  assert.equal(Object.hasOwn(film, 'voice'), false);
  assert.equal(draft({ cuts: { ...CUTS, look: 'desk' } }).film.look, 'desk');
});

test('a segment is media with the clip, in and out from the clip start to 3 places, a hold of out minus in, and a fit', () => {
  const [a, b] = segments(draft().film, 1);
  const { supers, ...bare } = a;
  assert.equal(supers.length, 2, 'the range title and the film title ride on the first clip');
  assert.deepEqual(bare, { id: 'range-1-1', show: 'media', src: 'clip-1.mp4', in: 0, out: 4, hold: 4, fit: 'bleed', focus: [0.5, 0.3], cut: 'cut' });
  assert.deepEqual(b, { id: 'range-1-2', show: 'media', src: 'clip-1.mp4', in: 4, out: 10, hold: 6, fit: 'bleed', focus: [0.5, 0.3], cut: 'cut' });
});

test('the holds of each range\'s segments sum to its length, with cue edges and zooms in the range', () => {
  const cues = [cueOf(2.3333, 4.7777), cueOf(7.1234, 9.8765), cueOf(21.111, 23.456)];
  const { film } = draft({ cues });
  assert.ok(Math.abs(segments(film, 1).reduce((s, x) => s + x.hold, 0) - 10) < 0.001);
  assert.ok(Math.abs(segments(film, 2).reduce((s, x) => s + x.hold, 0) - 6) < 0.001);
  for (const s of film.shots.filter((x) => x.show === 'media')) assert.equal(s.hold, Math.round((s.out - s.in) * 1000) / 1000);
});

test('a 45 s range with no cues gives two segments of 22.5 s', () => {
  const cuts = { recording: 'rec.mp4', ranges: [{ from: 0, to: 45 }] };
  const { film } = draft({ cuts, clips: [{ src: 'clip-1.mp4', from: 0, to: 45, audio: true }], stills: [] });
  assert.deepEqual(segments(film, 1).map((s) => [s.in, s.out, s.hold]), [[0, 22.5, 22.5], [22.5, 45, 22.5]]);
});

test('a cue from 0.2 to 0.6 s gives no segment under 1 s', () => {
  const { film } = draft({ cues: [cueOf(2.2, 2.6)] });
  for (const s of film.shots.filter((x) => x.show === 'media')) assert.ok(s.hold >= 1, `${s.id} holds ${s.hold}`);
  assert.deepEqual(segments(film, 1).map((s) => [s.in, s.out]), [[0, 4], [4, 10]]);
});

test('a short segment joins the one before it; a short first segment joins the next', () => {
  const cuts = { recording: 'rec.mp4', ranges: [{ from: 0, to: 10 }] };
  const clips = [{ src: 'clip-1.mp4', from: 0, to: 10, audio: true }];
  const spans = (cues) => segments(draft({ cuts, clips, stills: [], cues }).film, 1).map((s) => [s.in, s.out]);
  assert.deepEqual(spans([cueOf(0, 0.4), cueOf(5, 5.5)]), [[0, 5.5], [5.5, 10]], 'the first 0.4 s went to the next; 5 to 5.5 went to the one before it');
  assert.deepEqual(spans([cueOf(3, 6)]), [[0, 3], [3, 6], [6, 10]], 'cue edges that leave 1 s or more are kept');
});

test('a segment takes the text of the cue that covers its midpoint, and none when no cue does', () => {
  const { film } = draft({ cues: [cueOf(2.5, 5, 'drag it')] });
  const [a, b] = segments(film, 1);
  assert.deepEqual([a.in, a.out, a.caption], [0, 3, 'drag it']);
  assert.equal(Object.hasOwn(b, 'caption'), false);
  assert.equal(Object.hasOwn(segments(film, 2)[0], 'caption'), false);
});

test('a cue edge splits a range, and the caption is the cue text as parseCues cut it (at most 60 characters)', () => {
  const srt = '1\n00:00:03,000 --> 00:00:08,000\n' + Array.from({ length: 30 }, () => 'long').join(' ') + '\n';
  const { film } = draft({ cuts: { recording: 'rec.mp4', ranges: [{ from: 2, to: 12 }] }, clips: [CLIPS[0]], stills: [], cues: parseCues(srt, 'srt').cues });
  assert.deepEqual(segments(film, 1).map((s) => [s.in, s.out]), [[0, 1], [1, 6], [6, 10]]);
  assert.ok(segments(film, 1)[1].caption.length <= 60);
});

test('a zoom is a boundary: a cue edge just after it cannot pull the still out of place', () => {
  const { film } = draft({ cues: [cueOf(6.2, 6.5)] });
  assert.deepEqual(segments(film, 1).map((s) => [s.in, s.out]), [[0, 4], [4, 10]]);
  assert.deepEqual(ids(film).slice(0, 3), ['range-1-1', 'zoom-1', 'range-1-2']);
});

test('a muted range has muted on every one of its segments, and no other segment has it', () => {
  const { film } = draft({ cues: [cueOf(21, 23)] });
  assert.ok(segments(film, 2).length >= 2);
  assert.ok(segments(film, 2).every((s) => s.muted === true));
  assert.ok(segments(film, 1).every((s) => !Object.hasOwn(s, 'muted')));
});

test('a zoom is a screen shot of the still with the promo\'s part of the box, on no frame, held 2.5 s unless the zoom says otherwise', () => {
  const { film } = draft();
  const zoom = film.shots.find((s) => s.id === 'zoom-1');
  const k = 960 / PROBE.width;
  const region = partOf({ x: 100 * k, y: 100 * k, width: 400 * k, height: 200 * k }, { width: 960, height: PROBE.height * k }, '16:9');
  assert.equal(STILL_FRAME, 'none');
  assert.deepEqual(zoom, { id: 'zoom-1', show: 'screen', src: 'stills/still-1.png', frame: 'none', regions: { part: region }, zoom: 'part', hold: 2.5, cut: 'cut' });
  assert.ok(region[2] * 960 >= 480 - 0.1);
  const long = draft({ cuts: { ...CUTS, zooms: [{ ...CUTS.zooms[0], hold: 4 }] } }).film.shots.find((s) => s.id === 'zoom-1');
  assert.equal(long.hold, 4);
});

test('a 9:16 film grows the part to the 9:16 minimum', () => {
  const probe = { width: 800, height: 1280, duration: 60, audio: true };
  const film = draft({ probe, stills: [{ ...STILLS[0], box: [10, 10, 100, 100] }] }).film;
  assert.equal(film.format, '9:16');
  assert.ok(film.shots.find((s) => s.id === 'zoom-1').regions.part[2] * 960 >= 320 - 0.1);
});

test('the format follows the recording\'s shape unless the cut list gives one', () => {
  assert.equal(draft().film.format, '16:9');
  assert.equal(draft({ probe: { ...PROBE, width: 800, height: 1280 } }).film.format, '9:16');
  assert.equal(draft({ probe: { ...PROBE, width: 800, height: 800 } }).film.format, '9:16');
  assert.equal(draft({ cuts: { ...CUTS, format: '9:16' } }).film.format, '9:16');
});

test('fit is bleed when the recording\'s aspect is within 12% of the film\'s, else cutout', () => {
  const fits = (probe, format) => draft({ probe: { ...PROBE, ...probe }, cuts: { ...CUTS, format } }).film.shots.filter((s) => s.show === 'media').map((s) => s.fit);
  assert.equal(FIT_ASPECT_TOLERANCE, 0.12);
  assert.ok(fits({ width: 1280, height: 800 }, '16:9').every((f) => f === 'bleed'), '16:10 is 10% under 16:9');
  assert.ok(fits({ width: 1280, height: 720 }, '16:9').every((f) => f === 'bleed'));
  assert.ok(fits({ width: 1000, height: 800 }, '16:9').every((f) => f === 'cutout'), '5:4 is 30% under');
  assert.ok(fits({ width: 800, height: 1280 }, '9:16').every((f) => f === 'bleed'));
  assert.ok(fits({ width: 1000, height: 1000 }, '9:16').every((f) => f === 'cutout'));
});

test('the pulse bed always plays, ducked under a range that keeps its own sound; a recording never gets a voice', () => {
  const silent = draft({ clips: CLIPS.map((c) => ({ ...c, audio: false })) });
  assert.deepEqual(silent.film.music, { bed: 'pulse' });
  assert.ok(silent.notes.includes('no range has sound: the pulse bed plays'), silent.notes.join('|'));
  const sound = draft();
  assert.deepEqual(sound.film.music, { bed: 'pulse' });
  assert.ok(sound.notes.includes('a range keeps its own sound: the bed plays under it, ducked'), sound.notes.join('|'));
  assert.equal(sound.notes.some((n) => /no music bed/.test(n)), false);
  for (const { film } of [silent, sound]) assert.equal(Object.hasOwn(film, 'voice'), false);
});

test('the notes name each zoom, the cues outside every range, and a missing end card', () => {
  const { film, notes } = draft({ cues: [cueOf(0, 1), cueOf(13, 14), cueOf(40, 41), cueOf(3, 4)] });
  assert.ok(notes.includes('sound breaks at 6 s for the still'), notes.join('|'));
  assert.ok(notes.some((n) => /3 subtitle cues fall outside every range/.test(n)), notes.join('|'));
  const noEnd = draft({ cuts: { ...CUTS, end: undefined } });
  assert.ok(noEnd.notes.some((n) => /no end/.test(n)), noEnd.notes.join('|'));
  assert.equal(noEnd.film.shots.at(-1).show, 'media');
  assert.equal(film.shots.at(-1).show, 'end');
});

test('the end card carries only the fields the cut list gives', () => {
  const { film } = draft({ cuts: { ...CUTS, end: { say: 'Done.' } } });
  assert.deepEqual(film.shots.at(-1), { id: 'close', show: 'end', cut: 'cut', say: 'Done.' });
});

test('the inputs are not changed', () => {
  const before = JSON.stringify({ CUTS, CLIPS, STILLS });
  draft({ cues: [cueOf(2.5, 5)] });
  assert.equal(JSON.stringify({ CUTS, CLIPS, STILLS }), before);
});

// ---- looks: the draft takes any of the stills looks, from the cut list or from `--look` (a `look` option); no flag and no cut-list look is keynote, as it was ----

// Pinned from the draft before the look option existed (CUTS, PROBE, CLIPS, STILLS and no cues).
const PINNED_DRAFT = '0ca19cd53569cfaf22518458ffe75ca4999663337c38a0cc7046bdff9a62b453';

test('with no look the draft is byte for byte what it was', () => {
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(draft())).digest('hex'), PINNED_DRAFT);
});

test('each stills look draws the recording; the option wins over the cut list, and the titles stay supers because every one takes them on a clip', () => {
  for (const look of STILLS_LOOKS) {
    for (const drawn of [draft({ cuts: { ...CUTS, look } }), draft({ look }), draft({ cuts: { ...CUTS, look: 'desk' }, look })]) {
      assert.equal(drawn.film.look, look);
      assert.deepEqual(ids(drawn.film), ['range-1-1', 'zoom-1', 'range-1-2', 'range-2-1', 'close'], look);
      assert.deepEqual(drawn.film.shots[0].supers.map((s) => s.place), ['lower', 'chip'], look);
      assert.equal(drawn.notes.some((n) => /takes no supers/.test(n)), false, look);
    }
  }
});

test('the three new looks add the experimental note naming keynote as the listed look; the other stills looks add none', () => {
  for (const look of ['midnight', 'terminal', 'spark']) {
    assert.ok(draft({ look }).notes.includes(`look "${look}" is experimental: pass --look keynote for the listed look`), look);
    assert.ok(draft({ cuts: { ...CUTS, look } }).notes.includes(`look "${look}" is experimental: pass --look keynote for the listed look`), look);
  }
  for (const look of ['keynote', 'desk', 'cosmos', 'ledger', 'poster']) assert.equal(draft({ look }).notes.some((n) => /is experimental/.test(n)), false, look);
});

// ---- make-motion's own validation: --outline validates the film (the files it names included) and builds the timeline in Node alone. ----

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-draft-'));
const run = (file) => new Promise((resolve) => {
  execFile(process.execPath, [MAKE, file, '--outline', '--json'], { encoding: 'utf8', timeout: 120000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr }));
});

before(async () => {
  const ffmpeg = await findFfmpeg();
  fs.mkdirSync(path.join(root, 'stills'));
  await makeClip(root, { name: 'clip-1.mp4', seconds: 10, width: 1280, height: 800 });
  await makeClip(root, { name: 'clip-2.mp4', seconds: 6, width: 1280, height: 800, audio: false });
  await new Promise((resolve, reject) => {
    execFile(ffmpeg, ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1280x800:rate=25:duration=1', '-frames:v', '1', path.join(root, 'stills', 'still-1.png')], (err) => (err ? reject(err) : resolve()));
  });
});
after(() => fs.rmSync(root, { recursive: true, force: true }));

test('make-motion accepts the film: captions, a zoom still, and a muted range included', { timeout: 300000 }, async () => {
  const { film } = draft({ cues: [cueOf(2.5, 5, 'drag it'), cueOf(21, 23, 'muted words')] });
  const file = path.join(root, 'film.json');
  fs.writeFileSync(file, JSON.stringify(film));
  const ok = await run(file);
  assert.equal(ok.code, 0, ok.stdout + ok.stderr);
  assert.equal(JSON.parse(ok.stdout).ok, true, ok.stdout);
  const broken = path.join(root, 'broken.json');
  fs.writeFileSync(broken, JSON.stringify({ ...film, shots: film.shots.map((s) => (s.id === 'range-1-1' ? { ...s, caption: 'x'.repeat(61) } : s)) }));
  const bad = await run(broken);
  assert.equal(bad.code, 1, 'the check is real: a caption over the cap is refused');
});

test('make-motion accepts a silent film with the pulse bed', { timeout: 300000 }, async () => {
  const { film } = draftRecordingFilm({
    cuts: { recording: 'rec.mp4', ranges: [{ from: 0, to: 6 }], end: { say: 'Done.' } },
    probe: PROBE,
    clips: [{ src: 'clip-2.mp4', from: 0, to: 6, audio: false }],
    stills: [],
    cues: [],
  });
  const file = path.join(root, 'silent.json');
  fs.writeFileSync(file, JSON.stringify(film));
  const ok = await run(file);
  assert.equal(ok.code, 0, ok.stdout + ok.stderr);
  assert.deepEqual(film.music, { bed: 'pulse' });
});

test('make-motion accepts the recording film in every stills look: titles as supers on a clip, captions, a zoom still and a muted range', { timeout: 300000 }, async () => {
  for (const look of STILLS_LOOKS) {
    const { film } = draft({ look, cues: [cueOf(2.5, 5, 'drag it'), cueOf(21, 23, 'muted words')] });
    assert.equal(film.look, look);
    assert.ok(film.shots.some((s) => s.supers !== undefined), `${look}: a title rides on a clip`);
    const file = path.join(root, `look-${look}.json`);
    fs.writeFileSync(file, JSON.stringify(film));
    const ok = await run(file);
    assert.equal(ok.code, 0, `${look}: ${ok.stdout}${ok.stderr}`);
  }
});
