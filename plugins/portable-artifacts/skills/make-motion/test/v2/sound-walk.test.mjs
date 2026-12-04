// The sound plan sees the walk: a walk shot's `stepEvents` hook (engine/kinds/walk-sound.mjs) sends a click on each click act, a
// hover on each hover act and a move on each camera move over MOVE_ZOOM, and a look whose sounds.step names them (studio) voices
// them as click, tick and swoosh. Pure.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { registries } from '../../engine/registry.mjs';
import '../../engine/kinds/index.mjs';
import { walkSetup } from '../../engine/kinds/walk-layout.mjs';
import { walkStepEvents, MOVE_ZOOM } from '../../engine/kinds/walk-sound.mjs';
import { loadFilm } from '../../scripts/v2/pipeline.mjs';
import { withFilmDefaults } from '../../scripts/v2/spec.mjs';
import { prepareFilm } from '../../scripts/v2/prepare/index.mjs';
import { buildTimeline, withOpeningCut } from '../../engine/script/timing.mjs';
import { soundEvents } from '../../scripts/v2/sound/events.mjs';
import { planCues, MIN_CUE_GAP } from '../../scripts/v2/sound/cues.mjs';
import { cueSamples } from '../../scripts/v2/sound/synth.mjs';
import { peakSeconds } from '../../scripts/v2/sound/samples.mjs';
import { EXAMPLES_DIR, expandWalk, handShot, handTake, walkFilm } from './helpers/walk.mjs';
import { gateTour } from './helpers/walk-gate.mjs';

const GATE = 'gate-walk-studio.json';
const near = (actual, wanted, label) => assert.ok(Math.abs(actual - wanted) < 1e-9, `${label}: ${actual} is not ${wanted}`);
const stepsOf = (film, timeline, prepared) => soundEvents(film, timeline, { prepared }).filter((e) => e.kind === 'step');

test('a studio walk sends a click on each click act and a tick on each hover act, in film seconds', () => {
  const { film, timeline, prepared } = loadFilm(path.join(EXAMPLES_DIR, GATE));
  const tour = gateTour(GATE);
  const { start } = tour.ctx.timing;
  const { plan } = tour.setup;
  const steps = stepsOf(film, timeline, prepared).filter((e) => e.step !== 'move');
  assert.equal(steps.length, 3, 'two clicks and one hover');
  assert.ok(steps.every((e) => e.shot === 'tour'));
  const clicks = steps.filter((e) => e.step === 'click');
  assert.equal(clicks.length, 2);
  near(clicks[0].t, start + plan.steps[1].act, 'tab click');
  near(clicks[1].t, start + plan.steps[4].act, 'add click');
  const hovers = steps.filter((e) => e.step === 'hover');
  assert.equal(hovers.length, 1);
  near(hovers[0].t, start + plan.steps[3].act, 'hover');
});

test('a studio push and pull of more than 0.3 zoom each sound one swoosh; a glide that changes zoom by less does not', () => {
  const data = handTake([12, 12, 12], [[100, 100, 40, 16], [700, 400, 40, 16], [1200, 700, 40, 16]], { viewport: { width: 1440, height: 810 } });
  const shot = handShot(data);
  const out = expandWalk(walkFilm(shot, { look: 'studio' }), { w: data });
  const { ctx } = out; // the real studio look
  const { stops } = walkSetup(shot, ctx).planned;
  // the three pushes land on the same pose, so the second and third are glides (no zoom change); the whole stop pulls back
  assert.deepEqual(stops.map((s) => s.to), ['step:s0', 'step:s1', 'step:s2', 'whole']);
  assert.ok(stops[0].zoom - 1 > MOVE_ZOOM, 'the push is over the threshold');
  assert.ok(Math.abs(stops[1].zoom - stops[0].zoom) < MOVE_ZOOM && Math.abs(stops[2].zoom - stops[1].zoom) < MOVE_ZOOM, 'the glides are under it');
  assert.ok(stops[2].zoom - 1 > MOVE_ZOOM, 'the pull is over the threshold');
  const events = walkStepEvents(shot, { look: ctx.look, mode: ctx.mode, timing: ctx.timing, at: ctx.at, canvas: ctx.canvas, viralInsets: null, prepared: data });
  const moves = events.filter((e) => e.step === 'move');
  assert.equal(moves.length, 2, 'one for the push, one for the pull; none for the glides');
  near(moves[0].t, stops[0].start, 'push');
  near(moves[1].t, stops[3].start, 'pull');
  assert.deepEqual(events.map((e) => e.t), [...events.map((e) => e.t)].sort((a, b) => a - b), 'sorted by time');
});

test('the 960x540 gate film sounds a move for its first push and its last pull, none for the hover and add glides', () => {
  const { film, timeline, prepared } = loadFilm(path.join(EXAMPLES_DIR, GATE));
  const { start } = gateTour(GATE).ctx.timing;
  const { planned } = gateTour(GATE).setup;
  const moves = stepsOf(film, timeline, prepared).filter((e) => e.step === 'move');
  assert.equal(moves.length, 2);
  near(moves[0].t, start + planned.stops[0].start, 'push');
  near(moves[1].t, start + planned.stops.at(-1).start, 'pull');
});

test('a studio walk with no cut of its own: step cues follow the look\'s opening cut, as the picture does', () => {
  const raw = JSON.parse(readFileSync(path.join(EXAMPLES_DIR, GATE), 'utf8'));
  const withoutCut = (s) => { const { cut, ...rest } = s; return rest; };
  const spec = { ...raw, shots: raw.shots.map((s) => (s.show === 'walk' ? withoutCut(s) : s)) };
  const film = withFilmDefaults(spec, registries);
  const { prepared } = prepareFilm(film, { filmDir: EXAMPLES_DIR, kinds: registries.kinds });
  const timeline = buildTimeline(film, { fps: film.fps, modes: registries.modes, kinds: registries.kinds, prepared });
  const index = film.shots.findIndex((s) => s.show === 'walk');
  const tour = gateTour(GATE, { edit: withoutCut });
  const { look } = tour.ctx;
  const drawn = withOpeningCut(film.shots[index], film, index, { look }); // the shot as the render's expansion gets it
  assert.notEqual(drawn.cut, undefined, 'premise: the look gives this shot a cut of its own');
  const picture = walkSetup(drawn, tour.ctx); // the picture's plan
  const bare = walkSetup(film.shots[index], tour.ctx); // the plan the raw shot gets
  const { start } = timeline.shots[index];
  assert.ok(Math.abs(bare.plan.steps[1].act - picture.plan.steps[1].act) > 0.1, 'premise: the cut moves the tab click');
  const steps = stepsOf(film, timeline, prepared);
  const clicks = steps.filter((e) => e.step === 'click');
  near(clicks[0].t, start + picture.plan.steps[1].act, 'tab click');
  near(clicks[1].t, start + picture.plan.steps[4].act, 'add click');
  const moves = steps.filter((e) => e.step === 'move');
  near(moves[0].t, start + picture.planned.stops[0].start, 'first push');
});

test('no prepared take: no step events and no throw; keynote sends none', () => {
  const { film, timeline, prepared } = loadFilm(path.join(EXAMPLES_DIR, GATE));
  assert.equal(soundEvents(film, timeline).filter((e) => e.kind === 'step').length, 0);
  assert.doesNotThrow(() => planCues(film, timeline));
  const keynote = { ...film, look: 'keynote', sound: 'on' };
  assert.equal(stepsOf(keynote, timeline, prepared).length, 0);
});

test('a step event the hook names wrongly is an error naming the kind', () => {
  const { film, timeline, prepared } = loadFilm(path.join(EXAMPLES_DIR, GATE));
  const real = registries.kinds.get('walk');
  const kinds = { has: (n) => registries.kinds.has(n), get: (n) => (n === 'walk' ? { ...real, stepEvents: () => [{ t: 1, step: 'drag' }] } : registries.kinds.get(n)) };
  assert.throws(() => soundEvents(film, timeline, { kinds, prepared }), /kind "walk" sent the step event "drag"; step events are click, hover, move/);
});

test('planCues voices the studio walk\'s steps', () => {
  const { film, timeline, prepared } = loadFilm(path.join(EXAMPLES_DIR, GATE));
  const steps = stepsOf(film, timeline, prepared);
  const cues = planCues(film, timeline, { prepared });
  const clicks = cues.filter((c) => c.cue === 'click');
  const ticks = cues.filter((c) => c.cue === 'tick');
  assert.equal(clicks.length, 2);
  assert.equal(ticks.length, 1);
  const wanted = (step) => steps.filter((e) => e.step === step).map((e) => e.t);
  clicks.forEach((c, i) => near(c.t, wanted('click')[i], `click ${i}`));
  near(ticks[0].t, wanted('hover')[0], 'tick');
  const times = steps.filter((e) => e.step !== 'move').map((e) => e.t);
  assert.ok(times.every((t, i) => i === 0 || t - times[i - 1] > 3), 'the clicks and hover are over 3 s apart, so MIN_CUE_GAP drops none');
  assert.ok(MIN_CUE_GAP < 3);
  const swooshes = cues.filter((c) => c.cue === 'swoosh');
  const moves = wanted('move');
  assert.equal(swooshes.length, 2, 'the first push and the last pull');
  // the swoosh recording peaks peakSeconds('swoosh') in and the look wants that peak 0.45 s into its move (sounds.peaks), so the cue starts
  // at the move plus 0.45 less that (was: at the move's start, which put the peak after the push landed); the film has a voice, so the
  // 80 ms onset rule may move a cue later (never earlier), by under 0.2 s
  swooshes.forEach((c, i) => {
    const wantedAt = moves[i] + 0.45 - peakSeconds('swoosh');
    assert.ok(c.t >= wantedAt - 1e-9 && c.t - wantedAt < 0.2, `swoosh ${i}: ${c.t} against ${wantedAt}`);
  });
});

test('tick is a known cue: short, finite, peaking at the limit, the same for a seed, and take 1 differs from take 0', () => {
  const a = cueSamples('tick', { seed: 3 });
  assert.ok(a.length > 0 && a.length <= 0.04 * 48000, 'short');
  assert.ok(a.every(Number.isFinite), 'finite');
  const peak = a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  assert.ok(peak > 0 && peak <= 0.5 + 1e-6, 'peak at or under the limit');
  assert.deepEqual(cueSamples('tick', { seed: 3 }), a, 'the same for a seed');
  assert.notDeepEqual(cueSamples('tick', { seed: 3, variant: 1 }), a, 'take 1 differs');
});
