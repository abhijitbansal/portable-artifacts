// The studio look's sound: a whoosh peaking on a cut into a chapter card, a chime at 45% of the closing card, per-cue gains
// (dB on CUE_GAIN_DB), cues kept 80 ms off a heard word's onset, and the cue track ducked under the voice. Keynote and every
// other look keep their cues exactly. Pure: no browser, no ffmpeg.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { registries } from '../../engine/registry.mjs';
import '../../engine/looks/index.mjs';
import '../../engine/modes/index.mjs';
import { buildTimeline } from '../../engine/script/timing.mjs';
import { withFilmDefaults } from '../../scripts/v2/spec.mjs';
import { loadFilm } from '../../scripts/v2/pipeline.mjs';
import { soundEvents } from '../../scripts/v2/sound/events.mjs';
import { planCues, clearOfOnsets, ducksCues, CUE_GAIN_DB, MIN_CUE_GAP } from '../../scripts/v2/sound/cues.mjs';
import { heardWordSpans } from '../../scripts/v2/sound/duck.mjs';
import { renderCues } from '../../scripts/v2/sound/synth.mjs';
import { peakSeconds } from '../../scripts/v2/sound/samples.mjs';
import { SAMPLE_RATE } from '../../scripts/v2/sound/cue-synth.mjs';
import { mixArgs } from '../../scripts/v2/voice/master.mjs';
import { EXAMPLES_DIR } from './helpers/walk.mjs';

const GATE = 'gate-walk-studio.json';
const ONSET_GAP = 0.08;
const near = (actual, wanted, label) => assert.ok(Math.abs(actual - wanted) < 1e-9, `${label}: ${actual} is not ${wanted}`);
const NO_LOOP = { loudness: { lufs: -16, truePeakDb: -1.5, lra: 11 } };

const chapterFilm = (extra = {}, look = 'studio') => ({
  version: 2, mode: 'pro', look, sound: 'on',
  shots: [
    { id: 'a', show: 'statement', hold: 2, text: 'One' },
    { id: 'b', show: 'statement', hold: 2, text: 'Two', ...extra },
    { id: 'close', show: 'end', say: 'Try it.', ask: 'harbor.example/board', mark: 'Harbor' },
  ],
});
const planned = (film) => {
  const filled = withFilmDefaults(film, registries);
  const timeline = buildTimeline(filled, { fps: 30, modes: registries.modes, kinds: registries.kinds });
  return { film: filled, timeline, cues: planCues(filled, timeline), events: soundEvents(filled, timeline) };
};
const shotOf = (timeline, id) => timeline.shots.find((s) => s.id === id);
const stepEvents = (film, timeline, prepared) => soundEvents(film, timeline, { prepared }).filter((e) => e.kind === 'step');

// (was: a whoosh 0.2 s before the cut; the recording peaks 0.03 s in, so the cue now starts that long before the cut and peaks on it)
test('a studio film whooshes into each chapter-card cut, its peak on the cut, and chimes at 45% of the closing card', () => {
  const { timeline, cues } = planned(chapterFilm());
  const [b, close] = [shotOf(timeline, 'b'), shotOf(timeline, 'close')];
  assert.deepEqual(cues.filter((c) => c.cue === 'whoosh'), [{ cue: 'whoosh', t: b.start - peakSeconds('whoosh'), gainDb: -19.4, pan: 0, sample: true }], 'shot a opens the film: no whoosh');
  assert.deepEqual(cues.filter((c) => c.cue === 'chime'), [{ cue: 'chime', t: close.start + 0.45 * close.duration, gainDb: -16.9, pan: 0, sample: true }]);
});

// The film second at which a planned cue's rendered samples peak: the cue alone through renderCues (take 0), the loudest frame
// of its left channel (a centred cue at any gain: the left channel is the voice itself).
const WAV_HEADER_BYTES = 44;
const FRAME_BYTES = 4; // stereo 16-bit
async function peakSecond(cue, seconds) {
  const out = path.join(mkdtempSync(path.join(tmpdir(), 'sound-studio-peak-')), 'cue.wav');
  await renderCues([cue], { seconds, seed: 3, out });
  const bytes = readFileSync(out);
  let best = 0;
  let at = 0;
  for (let i = 0; WAV_HEADER_BYTES + i * FRAME_BYTES < bytes.length; i++) {
    const level = Math.abs(bytes.readInt16LE(WAV_HEADER_BYTES + i * FRAME_BYTES));
    if (level > best) [best, at] = [level, i];
  }
  return at / SAMPLE_RATE;
}

test('the chapter whoosh recording peaks within 0.05 s of the cut', async () => {
  const { timeline, cues } = planned(chapterFilm());
  const b = shotOf(timeline, 'b');
  const [whoosh] = cues.filter((c) => c.cue === 'whoosh');
  assert.equal(whoosh.sample, true);
  const peak = await peakSecond({ ...whoosh, t: whoosh.t + 1 }, timeline.duration + 2); // a second in, so the head is not cut
  assert.ok(Math.abs(peak - 1 - b.start) < 0.05, `peaks at ${peak - 1} s, the cut is at ${b.start} s`);
});

test('the studio swoosh recording peaks within 0.05 s of its move\'s middle', async () => {
  const { film, timeline, prepared } = loadFilm(path.join(EXAMPLES_DIR, GATE));
  const { voice, ...silent } = film; // a voice may move a cue off a word's onset (cues.mjs), by design
  const move = registries.looks.get('studio').kinds.walk.timing.move;
  const starts = stepEvents(silent, timeline, prepared).filter((e) => e.step === 'move').map((e) => e.t);
  const swooshes = planCues(silent, timeline, { prepared }).filter((c) => c.cue === 'swoosh');
  assert.equal(swooshes.length, 2);
  for (const [i, swoosh] of swooshes.entries()) {
    const peak = await peakSecond({ ...swoosh, t: swoosh.t + 1 }, timeline.duration + 2); // take 0 for each: the take's pitch moves the peak by under 20 ms
    assert.ok(Math.abs(peak - 1 - (starts[i] + move / 2)) < 0.05, `swoosh ${i} peaks at ${peak - 1} s, its move's middle is at ${starts[i] + move / 2} s`);
  }
});

test('a zoom cut into a chapter card plays one whoosh, not two', () => {
  const { timeline, cues } = planned(chapterFilm({ cut: 'zoom' }));
  const b = shotOf(timeline, 'b');
  assert.equal(cues.filter((c) => c.cue === 'whoosh' && Math.abs(c.t - b.start) <= 0.5).length, 1);
  const studio = registries.looks.get('studio');
  assert.deepEqual(Object.keys(studio.sounds.cut), Object.keys(registries.looks.get('keynote').sounds.cut), 'every registered cut keeps its key');
  assert.ok(Object.values(studio.sounds.cut).every((cue) => cue === null));
});

test('keynote sends no open event and no step event', () => {
  const { events } = planned(chapterFilm({}, 'keynote'));
  assert.equal(events.filter((e) => e.kind === 'open').length, 0);
  assert.equal(events.filter((e) => e.kind === 'step').length, 0);
  const studio = planned(chapterFilm()).events.filter((e) => e.kind === 'open');
  assert.deepEqual(studio.map((e) => [e.shot, e.show]), [['b', 'statement'], ['close', 'end']]);
});

test('each studio cue sits at CUE_GAIN_DB plus the look\'s trim', () => {
  const { film, timeline, prepared } = loadFilm(path.join(EXAMPLES_DIR, GATE));
  const cues = planCues(film, timeline, { prepared });
  const gain = (cue) => cues.filter((c) => c.cue === cue).map((c) => c.gainDb);
  assert.equal(CUE_GAIN_DB, -12);
  assert.ok(gain('click').length > 0 && gain('tick').length > 0 && gain('chime').length > 0);
  assert.ok(gain('click').every((g) => g === -12), 'click');
  assert.ok(gain('tick').every((g) => g === -18), 'tick');
  assert.ok(gain('chime').every((g) => g === -16.9), 'chime');
});

test('clearOfOnsets moves a cue to 80 ms after an onset it sits within 80 ms of', () => {
  const at = (t, onsets) => clearOfOnsets([{ t, cue: 'click' }], onsets, ONSET_GAP)[0].t;
  near(at(1.0, [1.03]), 1.11, 'after an onset 30 ms ahead');
  near(at(1.0, [1.03, 1.15]), 1.23, 'then past the next onset');
  assert.equal(at(1.0, [0.9]), 1.0, 'an onset 100 ms before: unchanged');
  near(at(1.08, [1.03]), 1.11, 'an onset 50 ms before: moved');
  const input = Object.freeze([Object.freeze({ t: 1, cue: 'click' })]);
  const out = clearOfOnsets(input, [1.03], ONSET_GAP);
  assert.equal(input[0].t, 1, 'the input is not mutated');
  assert.notEqual(out[0], input[0]);
  assert.equal(out[0].cue, 'click');
});

test('on the voiced gate film every planned cue is at least 80 ms off every heard word onset, and no two are closer than MIN_CUE_GAP', () => {
  const { film, timeline, prepared } = loadFilm(path.join(EXAMPLES_DIR, GATE));
  assert.notEqual(film.voice, undefined);
  const cues = planCues(film, timeline, { prepared });
  const onsets = heardWordSpans(timeline).map((s) => s.start);
  assert.ok(cues.length > 0);
  for (const c of cues) for (const o of onsets) assert.ok(Math.abs(c.t - o) >= ONSET_GAP - 1e-9, `${c.cue} at ${c.t} is within 80 ms of the onset at ${o}`);
  cues.forEach((c, i) => assert.ok(i === 0 || c.t - cues[i - 1].t >= MIN_CUE_GAP - 1e-9, `${c.cue} at ${c.t}`));
  const steps = stepEvents(film, timeline, prepared);
  for (const cue of ['click', 'tick']) {
    const kept = cues.filter((c) => c.cue === cue);
    const wanted = steps.filter((e) => e.step === (cue === 'click' ? 'click' : 'hover'));
    assert.equal(kept.length, wanted.length, `${cue}: none dropped`);
    kept.forEach((c, i) => assert.ok(c.t >= wanted[i].t - 1e-9, `${cue} ${i} at ${c.t} is before its step at ${wanted[i].t}`));
  }
});

test('a silent studio film keeps its cues on their events and does not duck them', () => {
  const { film, timeline, prepared } = loadFilm(path.join(EXAMPLES_DIR, GATE));
  const { voice, ...silent } = film;
  assert.equal(silent.voice, undefined);
  const cues = planCues(silent, timeline, { prepared });
  const steps = stepEvents(silent, timeline, prepared);
  for (const [cue, step] of [['click', 'click'], ['tick', 'hover']]) {
    const kept = cues.filter((c) => c.cue === cue).map((c) => c.t);
    const wanted = steps.filter((e) => e.step === step).map((e) => e.t);
    assert.ok(kept.length > 0);
    assert.deepEqual(kept, wanted, cue);
  }
  assert.equal(ducksCues(silent), false);
});

test('ducksCues: studio with a voice, not keynote with a voice, not studio without one', () => {
  const { film } = loadFilm(path.join(EXAMPLES_DIR, GATE));
  assert.equal(ducksCues(film), true);
  assert.equal(ducksCues({ ...film, look: 'keynote' }), false);
  const { voice, ...silent } = film;
  assert.equal(ducksCues(silent), false);
});

test('the cue chain ducks when the cue track carries breakpoints, and is unchanged without them', () => {
  const graph = (cues) => {
    const args = mixArgs({ cues, duration: 3, ...NO_LOOP });
    return args[args.indexOf('-filter_complex') + 1];
  };
  const ducked = graph({ file: 'c.wav', duck: [{ t: 0, gainDb: 0 }, { t: 1, gainDb: -9 }, { t: 2, gainDb: 0 }] });
  // master.mjs prints decibels to two places: 0 dB is "0.00dB"
  assert.match(ducked, /\[0:a\]aformat=[^;]*volume=0\.00dB,asetnsamples=n=\d+:p=0,[^;]*\[c\]/);
  assert.ok(graph({ file: 'c.wav' }).includes('volume=0.00dB[c]'));
  assert.ok(graph({ file: 'c.wav', duck: [] }).includes('volume=0.00dB[c]'));
});
