// The studio walk camera (look.kinds.walk.timing): auto stops (a push per boxed step), the look's own timing (move 0.9 s, establish 1.0 s,
// result hold 0.6 s, glide within 2.0 s), a glide from push to push, a stretch when a push cannot land before its act, named stops kept,
// and the three refusals. Read every plan as walkSetup(...).plan: the helper's own plan has no camera. Pure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import { buildTimeline, withOpeningCut } from '../../engine/script/timing.mjs';
import { shotContext, lookOfShot } from '../../engine/graph/film.mjs';
import { explicitCut, resolveShotCut } from '../../engine/cuts/resolve.mjs';
import { walkPlan } from '../../engine/kinds/walk-time.mjs';
import { walkSetup } from '../../engine/kinds/walk-layout.mjs';
import { walkCamera } from '../../engine/kinds/walk-camera.mjs';
import { cursorNodes } from '../../engine/kinds/walk-cursor.mjs';
import { studioCamera } from '../../engine/kinds/walk-push.mjs';
import { canvasOf, viralOf, measure, FPS } from './helpers/kinds.mjs';
import { expandWalk, handShot, handTake, reviewCtx, walkFilm } from './helpers/walk.mjs';
import { gateTour } from './helpers/walk-gate.mjs';
import { kindFindings } from '../../scripts/v2/review.mjs';

const near = (actual, wanted, label) => assert.ok(Math.abs(actual - wanted) < 1e-9, `${label}: ${actual} is not ${wanted}`);
const THREE = () => handTake([30, 30, 30], [[40, 40, 120, 60], [400, 200, 120, 60], [760, 420, 120, 60]]);
const AUTO = (data, extra = {}) => handShot(data, { steps: [{ id: 's0' }, { id: 's1', at: 4 }, { id: 's2', at: 8 }], ...extra });
// s2 at 9 s: s1's pull-back lands at 6.77 s, so the camera rests 1.33 s at zoom 1 before s2's push (at 8 s it would rest 0.33 s: a glide)
const AUTO_REST = (data) => AUTO(data, { steps: [{ id: 's0' }, { id: 's1', at: 4 }, { id: 's2', at: 9 }] });
const LEAD = 2 / 30; // each step acts on its third frame
const s0Held = (plan) => plan.steps[0].end; // the second the first step's result shows

// the shot expanded in studio, and its setup as the expansion read it
function setupOf(shot, data) {
  const out = expandWalk(walkFilm(shot, { look: 'studio' }), { w: data });
  return { out, ...walkSetup(shot, out.ctx) };
}

test('studio auto stops: a push per boxed step, a glide when the next push starts within 2.0 s, a whole otherwise and at the end', () => {
  const data = THREE();
  const { plan } = setupOf(AUTO_REST(data), data);
  assert.deepEqual(plan.stops.map((s) => s.to), ['step:s0', 'step:s1', 'whole', 'step:s2', 'whole']);
  assert.ok(plan.stops.every((s) => s.auto === true));
  assert.deepEqual(plan.stops.map((s) => s.step), [0, 1, 1, 2, 2]);
});

test('the whole picture holds 1.0 s and a move takes 0.9 s; a push that cannot land before its act stretches the step', () => {
  const data = THREE();
  const { plan } = setupOf(AUTO(data), data);
  const [s0] = plan.steps;
  near(s0.cam.start, 1.0, 's0 push starts');
  near(s0.cam.land, 1.9, 's0 push lands');
  near(s0.start, 1.9 - LEAD, 's0 starts');
  near(s0.act, 1.9, 's0 acts');
});

test('a glide sets off 0.6 s after the step\'s last frame', () => {
  const data = THREE();
  const { plan } = setupOf(AUTO(data), data);
  const [s0, s1] = plan.steps;
  const release = s0.end + 0.6;
  near(s0.end, 1.9 - LEAD + 1, 's0 ends');
  near(s1.cam.start, release, 's1 push starts');
  near(s1.cam.land, release + 0.9, 's1 push lands');
  near(s1.act, s1.cam.land, 's1 acts as it lands');
  assert.equal(s0.pull, undefined, 'a glide has no pull-back');
});

test('a pull-back starts 0.6 s after the step\'s last frame and lands 0.9 s later; the camera rests at zoom 1 until the next push', () => {
  const data = THREE();
  const { plan, out, planned } = setupOf(AUTO_REST(data), data);
  const s1 = plan.steps[1];
  near(s1.pull.start, s1.end + 0.6, 's1 pull starts');
  near(s1.pull.land, s1.end + 0.6 + 0.9, 's1 pull lands');
  assert.equal(walkCamera(out.ctx, planned)(7.0).zoom, 1);
});

test('auto: a pull-back that would leave under 0.5 s at zoom 1 glides instead', () => {
  const data = THREE();
  const s0End = 1.9 - LEAD + 1;
  // the gap from s0's end to s1's start is 2.567 s: past glideWithin (2.0 s), but the pull-back (0.6 + 0.9 s) would leave 0.167 s at rest
  const short = setupOf(AUTO(data, { steps: [{ id: 's0' }, { id: 's1', at: s0End + 2.567 }, { id: 's2', at: 30 }] }), data).plan;
  assert.equal(short.steps[0].pull, undefined, 's0 glides to s1: no pull-back');
  assert.deepEqual(short.stops.slice(0, 2).map((s) => s.to), ['step:s0', 'step:s1']);
  // a gap that leaves 0.6 s at rest still pulls back
  const long = setupOf(AUTO(data, { steps: [{ id: 's0' }, { id: 's1', at: s0End + 3.0 }, { id: 's2', at: 30 }] }), data).plan;
  assert.notEqual(long.steps[0].pull, undefined, 's0 pulls back: 0.6 s at rest');
  assert.ok(long.steps[1].cam.start - long.steps[0].pull.land >= 0.5 - 1e-9, 'at least 0.5 s at zoom 1 before the next push');
});

test('a push that can land in time does not stretch', () => {
  const data = THREE();
  const { plan } = setupOf(AUTO(data), data);
  const s2 = plan.steps[2];
  near(s2.start, 8, 's2 starts');
  near(s2.cam.land, 8, 's2 push lands');
});

test('the shot ends 1.5 s after the last pull-back lands', () => {
  const data = THREE();
  const { plan } = setupOf(AUTO(data), data);
  near(plan.end, 9 + 0.6 + 0.9 + 1.5, 'the shot ends');
  near(plan.end, 12, 'twelve seconds');
});

test('a scroll step plays under a camera at rest, and a boxless step stays whole', () => {
  const data = THREE();
  data.steps[1] = { ...data.steps[1], do: 'scroll', box: null, pointer: null };
  const shot = handShot(data, { steps: [{ id: 's0', at: 3 }, { id: 's1', at: 4 }, { id: 's2', at: 9 }] });
  const { plan } = setupOf(shot, data);
  near(plan.steps[1].start, 4 + 0.6 + 0.9, 's1 waits for the camera to rest');
  assert.equal(plan.steps[1].cam, undefined);
  assert.deepEqual(plan.stops.map((s) => s.to), ['step:s0', 'whole', 'step:s2', 'whole']);
});

test('five boxed steps back to back glide push to push, each landing by its act', () => {
  const data = handTake([30, 30, 30, 30, 30], [[40, 40, 120, 60], [400, 200, 120, 60], [760, 420, 120, 60], [200, 300, 120, 60], [600, 100, 120, 60]]);
  const { plan } = setupOf(handShot(data), data);
  plan.steps.forEach((s, i) => {
    assert.ok(s.cam.land <= s.act + 1e-9, `step ${i} lands by its act`);
    if (i > 0) {
      assert.ok(s.start >= plan.steps[i - 1].until - 1e-9, `step ${i} starts after the last one's hold`);
      assert.equal(plan.steps[i - 1].pull, undefined, `no pull before step ${i}`);
    }
  });
  assert.ok(plan.end <= 180);
});

test('a take with no boxed step: no push, no stretch, the plan as without the camera', () => {
  const data = THREE();
  data.steps = data.steps.map((s) => ({ ...s, box: null, pointer: null }));
  const shot = AUTO(data);
  const { out, plan, planned } = setupOf(shot, data);
  const bare = walkPlan(shot, out.ctx.timing, data);
  assert.deepEqual(plan.steps, bare.steps);
  assert.deepEqual(plan.stops, []);
  assert.equal(planned.layer, null);
  const setup = walkSetup(shot, out.ctx);
  assert.deepEqual(cursorNodes(shot, out.ctx, setup, walkCamera(out.ctx, setup.planned)), []);
});

test('named stops are kept; a step stop on a boxless step moves nothing and stretches nothing', () => {
  const data = THREE();
  data.steps[1] = { ...data.steps[1], box: null, pointer: null };
  const shot = AUTO(data, { stops: [{ to: 'whole' }, { to: 'step:s1' }, { to: 'whole' }] });
  const { out, plan, planned } = setupOf(shot, data);
  assert.equal(plan.stops.length, 3);
  assert.equal(planned.stops.length, 3);
  assert.equal(planned.stops[1].noRoom, true);
  assert.equal(plan.steps[1].cam, undefined);
  near(plan.steps[1].start, walkPlan(shot, out.ctx.timing, data).steps[1].start, 's1 starts as without the camera');
});

test('after a slide cut the stretched plan ends within the timeline\'s shot', () => {
  const data = THREE();
  const shot = { ...AUTO(data), cut: { type: 'slide', direction: 'left' } };
  const film = { ...walkFilm(shot, { look: 'studio' }), shots: [{ id: 'a', show: 'statement', hold: 1, text: 'Hi' }, shot] };
  const prepared = { w: data };
  const timeline = buildTimeline(film, { fps: FPS, prepared });
  const canvas = canvasOf(film.format);
  const ctx = shotContext({ film, index: 1, timeline, canvas, measure, assets: new Map(), viralInsets: viralOf(canvas), prepared });
  const { plan } = walkSetup(shot, ctx);
  assert.ok(plan.end <= ctx.timing.duration + 1 / FPS, `${plan.end} fits ${ctx.timing.duration}`);
});

test('after a crossfade cut on a short walk the stretched plan ends within the timeline\'s shot', () => {
  const data = THREE();
  const shot = { ...AUTO(data), hold: 0.5, cut: { type: 'crossfade', duration: 1.5 } };
  const film = { ...walkFilm(shot, { look: 'studio' }), shots: [{ id: 'a', show: 'statement', hold: 1, text: 'Hi' }, shot] };
  const prepared = { w: data };
  const timeline = buildTimeline(film, { fps: FPS, prepared });
  const canvas = canvasOf(film.format);
  const ctx = shotContext({ film, index: 1, timeline, canvas, measure, assets: new Map(), viralInsets: viralOf(canvas), prepared });
  const { plan } = walkSetup(shot, ctx);
  assert.ok(plan.end <= ctx.timing.duration + 1 / FPS, `${plan.end} fits ${ctx.timing.duration}`);
});

test('a film-level crossfade on a short studio walk: the stretched plan ends within the timeline\'s shot', () => {
  const data = THREE();
  const shot = { ...AUTO(data), hold: 0.5 };
  const film = { ...walkFilm(shot, { look: 'studio' }), cut: { type: 'crossfade', duration: 1.5 }, shots: [{ id: 'a', show: 'statement', hold: 1, text: 'Hi' }, shot] };
  const prepared = { w: data };
  const timeline = buildTimeline(film, { fps: FPS, prepared });
  const canvas = canvasOf(film.format);
  const ctx = shotContext({ film, index: 1, timeline, canvas, measure, assets: new Map(), viralInsets: viralOf(canvas), prepared });
  const cut = resolveShotCut(film, 1, { look: lookOfShot(film, 1) });
  const { plan } = walkSetup({ ...shot, cut: explicitCut(cut) }, ctx); // the shot as the expansion hands it to the kind
  assert.ok(plan.end <= ctx.timing.duration + 1 / FPS, `${plan.end} fits ${ctx.timing.duration}`);
});

test('the push after a scroll sets off only once the scroll has ended', () => {
  const data = THREE();
  data.steps[1] = { ...data.steps[1], do: 'scroll', box: null, pointer: null };
  const steps = [{ id: 's0', at: 3 }, { id: 's1', at: 4 }, { id: 's2' }];
  for (const extra of [{ stops: [{ to: 'step:s0' }, { to: 'step:s2' }] }, {}]) {
    const { plan } = setupOf(handShot(data, { steps, ...extra }), data);
    const [, s1, s2] = plan.steps;
    assert.ok(s2.cam.start >= s1.end - 1e-9, `${extra.stops ? 'named' : 'auto'}: s2's push starts at ${s2.cam.start}, the scroll ends at ${s1.end}`);
  }
});

test('a named whole after a boxless step stop still pulls the camera back', () => {
  const data = THREE();
  data.steps[1] = { ...data.steps[1], box: null, pointer: null };
  const shot = AUTO(data, { stops: [{ to: 'step:s0' }, { to: 'step:s1' }, { to: 'whole' }] });
  const { out, plan, planned } = setupOf(shot, data);
  assert.notEqual(plan.steps[0].pull, undefined, 's0 pulls back');
  assert.equal(planned.stops[1].noRoom, true, 'the boxless step stop moves nothing');
  assert.equal(planned.stops[1].flagged, true);
  assert.equal(planned.stops[2].noRoom, false, 'the closing whole moves the camera');
  assert.equal(walkCamera(out.ctx, planned)(plan.end).zoom, 1);
});

test('named stops: a scroll step between two pushes plays at zoom 1', () => {
  const data = THREE();
  data.steps[1] = { ...data.steps[1], do: 'scroll', box: null, pointer: null };
  const shot = handShot(data, { steps: [{ id: 's0', at: 3 }, { id: 's1', at: 4 }, { id: 's2', at: 12 }], stops: [{ to: 'step:s0' }, { to: 'step:s2' }] });
  const { out, plan, planned } = setupOf(shot, data);
  const camera = walkCamera(out.ctx, planned);
  const s1 = plan.steps[1];
  assert.ok(camera(s0Held(plan)).zoom > 1, 'pushed on s0 before');
  assert.equal(camera(s1.start).zoom, 1, 'the scroll starts at rest');
  assert.equal(camera((s1.start + s1.end) / 2).zoom, 1, 'and plays at rest');
  assert.deepEqual(planned.stops.map((s) => s.to), ['step:s0', 'whole', 'step:s2'], 'the pull-back is kept as a stop');
  assert.ok(camera(plan.steps[2].act).zoom > 1, 's2 is pushed at its act');
});

// H1: s1's box sits 4 px from s0's, so its push lands on the pose s0 already reached and moves nothing
const SHARED = () => handTake([30, 30, 30], [[40, 40, 120, 60], [44, 42, 120, 60], [760, 420, 120, 60]]);

test('a pull-back after a push that shares the previous pose still returns the camera to zoom 1', () => {
  const data = SHARED();
  const { out, plan, planned } = setupOf(handShot(data, { steps: [{ id: 's0' }, { id: 's1', at: 4 }, { id: 's2', at: 12 }] }), data);
  const [, s1] = plan.steps;
  assert.equal(planned.stops.find((s) => s.to === 'step:s1').noRoom, true, 's1 moves nothing');
  const camera = walkCamera(out.ctx, planned);
  assert.ok(camera(s1.end).zoom > 1, 'still pushed while s1 plays');
  assert.equal(camera(s1.pull.land + 0.1).zoom, 1, 'at rest once the planned pull-back has landed');
  assert.equal(camera(plan.steps[2].cam.start - 0.1).zoom, 1, 'and until the next push sets off');
});

test('a scroll after a same-pose push plays at zoom 1', () => {
  const data = SHARED();
  data.steps[2] = { ...data.steps[2], do: 'scroll', box: null, pointer: null };
  const { out, plan, planned } = setupOf(handShot(data, { steps: [{ id: 's0' }, { id: 's1', at: 4 }, { id: 's2' }] }), data);
  const camera = walkCamera(out.ctx, planned);
  const scroll = plan.steps[2];
  assert.equal(camera(scroll.start).zoom, 1, 'the scroll starts at rest');
  assert.equal(camera((scroll.start + scroll.end) / 2).zoom, 1, 'plays at rest');
  assert.equal(camera(scroll.end).zoom, 1, 'and ends at rest');
  assert.equal(camera(plan.end).zoom, 1, 'the shot ends at rest');
});

test('the gate film with its hover a long way after search: the camera is at zoom 1 at the planned rest', () => {
  const tour = gateTour('gate-walk-studio.json', { edit: (shot) => ({ ...shot, steps: shot.steps.map((s) => (s.id === 'hover' ? { ...s, at: 9 } : s)) }) });
  const { plan } = tour.setup;
  const [, , search, hover] = plan.steps;
  assert.ok(search.pull !== undefined, 'search pulls back');
  assert.ok(search.pull.land + 0.5 < hover.cam.start, `a rest of at least 0.5 s: ${search.pull.land} to ${hover.cam.start}`);
  assert.equal(tour.cam(search.pull.land + 0.1).zoom, 1, 'rests at zoom 1 after search');
  assert.equal(tour.cam(hover.cam.start - 0.1).zoom, 1, 'and until the hover push');
});

test('named stops: a scroll after a boxless step that follows a push plays at zoom 1', () => {
  const data = handTake([30, 30, 30, 30], [[40, 40, 120, 60], [400, 200, 120, 60], [400, 200, 120, 60], [760, 420, 120, 60]]);
  data.steps[1] = { ...data.steps[1], do: 'wait', box: null, pointer: null };
  data.steps[2] = { ...data.steps[2], do: 'scroll', box: null, pointer: null };
  const shot = handShot(data, { steps: [{ id: 's0', at: 3 }, { id: 's1' }, { id: 's2' }, { id: 's3', at: 14 }], stops: [{ to: 'step:s0' }, { to: 'step:s3' }, { to: 'whole' }] });
  const { out, plan, planned } = setupOf(shot, data);
  const camera = walkCamera(out.ctx, planned);
  const scroll = plan.steps[2];
  assert.ok(camera(s0Held(plan)).zoom > 1, 'pushed on s0 before');
  assert.equal(camera(scroll.start).zoom, 1, 'the scroll starts at rest');
  assert.equal(camera((scroll.start + scroll.end) / 2).zoom, 1, 'plays at rest');
  assert.equal(camera(scroll.end).zoom, 1, 'and ends at rest');
  assert.ok(camera(plan.steps[3].act).zoom > 1, 's3 is pushed at its act');
});

test('the review plans a studio walk after a statement with the same pushes as the render', () => {
  const data = handTake([30, 30, 30], [[40, 40, 120, 60], [400, 200, 120, 60], [760, 420, 120, 60]], { textPx: 4 });
  const walk = AUTO(data);
  const film = { ...walkFilm(walk, { look: 'studio' }), shots: [{ id: 'a', show: 'statement', say: 'Hello there.' }, walk] };
  const prepared = { w: data };
  const timeline = buildTimeline(film, { fps: FPS, prepared });
  const canvas = canvasOf(film.format);
  const ctx = shotContext({ film, index: 1, timeline, canvas, measure, assets: new Map(), viralInsets: viralOf(canvas), prepared });
  const cut = resolveShotCut(film, 1, { look: lookOfShot(film, 1) });
  assert.ok(cut !== null && cut.dur > 0, `studio picks a timed cut into the walk: ${JSON.stringify(cut)}`);
  const rendered = walkSetup({ ...walk, cut: explicitCut(cut) }, ctx).planned.stops.filter((s) => s.id !== undefined);
  const found = kindFindings(film, timeline, {}, prepared).filter((f) => f.message.includes('page text'));
  assert.equal(found.length, 3);
  found.forEach((f, i) => near(f.t, timeline.shots[1].start + rendered[i].land, `finding ${i}`));
});

test('withOpeningCut leaves a shot with an unknown cut as given and rethrows any other error', () => {
  const walk = { id: 'w', show: 'walk', src: 't', steps: [{ id: 's0' }], cut: 'nope' };
  const film = { ...walkFilm(walk, { look: 'studio' }), shots: [{ id: 'a', show: 'statement', say: 'Hi.' }, walk] };
  const look = lookOfShot(film, 1);
  assert.equal(withOpeningCut(walk, film, 1, { look }), walk, 'unknown cut: the shot stays');
  const broken = { get: () => { throw new TypeError('boom'); }, has: () => true, names: () => [] };
  assert.throws(() => withOpeningCut({ ...walk, cut: 'fade' }, film, 1, { look, cuts: broken }), /boom/);
});

test('a named stop keeps its place in shot.stops after an auto whole is inserted before it', () => {
  const data = THREE();
  data.steps[1] = { ...data.steps[1], do: 'scroll', box: null, pointer: null };
  const shot = handShot(data, { steps: [{ id: 's0', at: 3 }, { id: 's1', at: 4 }, { id: 's2', at: 12 }], stops: [{ to: 'step:s0' }, { to: 'step:s2' }] });
  const { planned } = setupOf(shot, data);
  assert.equal(planned.stops.length, 3, 'an auto whole sits between the two named stops');
  assert.deepEqual(planned.stops.filter((s) => s.auto !== true).map((s) => [s.to, s.index]), [['step:s0', 0], ['step:s2', 1]]);
});

test('a take with no steps has no minimum, not a crash, in every look', () => {
  const shot = { id: 'w', show: 'walk', src: 't', steps: [{ id: 's0' }] };
  for (const name of ['keynote', 'studio']) {
    const context = { sentences: [], words: [], seconds: 3, prepared: {}, look: registries.looks.get(name), index: 0 };
    assert.equal(registries.kinds.get('walk').minSeconds(shot, context), undefined, name);
  }
});

test('the review puts a text finding on an auto stop at its step, and an auto stop that moves nothing is no finding', () => {
  const data = handTake([30, 30, 30], [[40, 40, 120, 60], [400, 200, 120, 60], [760, 420, 120, 60]], { textPx: 4 });
  const film = walkFilm(AUTO(data), { look: 'studio' });
  const found = registries.kinds.get('walk').review(film.shots[0], reviewCtx(film, { w: data }));
  assert.deepEqual(found.filter((f) => f.message.includes('page text')).map((f) => f.path), ['steps[0]', 'steps[1]', 'steps[2]']);
  assert.ok(found.every((f) => !f.message.includes('no room')));
});

test('studio refusals: a stop with at, stops out of step order, a lift', () => {
  const data = THREE();
  const shot = handShot(data, { stops: [{ to: 'step:s1', at: 3 }, { to: 'step:s0' }], lift: [{ step: 's0' }] });
  const problems = registries.kinds.get('walk').validate(shot, { look: registries.looks.get('studio'), format: '16:9' });
  const byPath = Object.fromEntries(problems.map((p) => [p.path, p.message]));
  assert.equal(byPath['stops.0.at'], 'look "studio" times its own camera moves: leave out at');
  assert.equal(byPath['stops.1.to'], 'stops follow the steps\' order: "s0" comes before "s1" in the shot');
  assert.equal(byPath['lift.0.step'], 'look "studio" draws no lift: leave lift out');
});

test('keynote and desk: no camera, so the plan is today\'s', () => {
  const data = THREE();
  const shot = AUTO(data);
  for (const name of ['keynote', 'desk']) {
    const look = registries.looks.get(name);
    assert.equal(studioCamera(shot, { index: 0, duration: 5 }, data, look.kinds.walk), null, name);
  }
});
