// The gate films' tour (keynote and desk) at every film frame of every hold: no word of the fixture page is cut by a frame
// edge while the camera rests on a stop or a lift is up (gate round 2: the tab row cut at the top during the lift, the header
// cut in a hold). Mid-move frames may slice for a moment, so only the holds are checked. Pure, on the committed take.
// Two variants of each film: the films as shipped (a whole stop and one lift: pushes are parked) and a pushed copy with the
// old step stops, built without validation, so the push camera keeps the guards it earned.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pointThroughCamera } from '../../engine/graph/camera.mjs';
import { registries } from '../../engine/registry.mjs';
import { LIFT_MOVES } from '../../engine/kinds/walk-time.mjs';
import { ADDED_TEXT, LIFTED_TEXT, PAGE_TEXT, gateTour, sliced } from './helpers/walk-gate.mjs';

const FILMS = ['gate-walk-keynote.json', 'gate-walk-desk.json'];
const EPSILON = 1e-9;
const ADDED_CARD = [716, 272, 212, 122]; // the card the add click brings, in page px

// [{ label, from, to, lifted }]: the seconds the camera rests: each stop from where it lands to where the next move (or lift)
// starts, and each lift while its card is fully up. In a pushed tour only the lifts the camera plans for count; in the shipped
// whole-picture tour the camera does not move for a lift, so every lift counts.
function holdsOf(tour, { pushed }) {
  const { stops, lifts: held } = tour.setup.planned;
  const moves = stops.filter((s) => !s.dropped && !s.noRoom);
  const spans = tour.setup.lifts;
  const nextStart = (land) => Math.min(tour.duration, ...[...moves.map((s) => s.start), ...spans.map((l) => l.start)].filter((t) => t > land + EPSILON));
  return [
    ...moves.map((s) => ({ label: `stop ${s.to}`, from: s.land, to: nextStart(s.land), lifted: false })),
    ...spans.filter((l) => !pushed || held.some((h) => h.step === l.step)).map((l) => ({ label: `lift ${l.step}`, from: l.start + LIFT_MOVES / 2, to: l.end - LIFT_MOVES / 2, lifted: true })),
  ];
}

const allNodes = (nodes) => nodes.flatMap((n) => [n, ...allNodes(n.children)]);

function markStaysInPad(file, pushed) {
  const tour = gateTour(file, { pushed });
  const mark = allNodes(tour.out.nodes).find((n) => n.id === `${tour.shot.id}.on0`);
  const clear = allNodes(tour.out.nodes).find((n) => n.id === `${tour.shot.id}.on0.clear`);
  const { w, h } = tour.ctx.canvas;
  const pad = tour.ctx.look.kinds.walk.pushPad * tour.ctx.unit;
  const nums = mark.props.d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const points = Array.from({ length: nums.length / 2 }, (_, i) => [nums[2 * i], nums[2 * i + 1]]);
  // while the camera rests: from the first stroke to where the mark clears or the next camera move starts (a mid-move frame may cross the pad)
  const moves = tour.setup.planned.stops.filter((s) => !s.dropped && !s.noRoom).map((s) => s.start);
  const from = mark.tracks.draw.points[0].t;
  const to = Math.min(clear.tracks.opacity.points.at(-1).t, ...moves.filter((t) => t > from));
  assert.ok(to > from + 1, `the mark is up for a while: ${from} to ${to}`);
  for (let k = Math.ceil(from * tour.fps); k / tour.fps <= to; k += 1) {
    const cam = tour.cam(k / tour.fps);
    const half = (mark.props.strokeWidth / 2) * cam.zoom; // the ring's own stroke (its soft glow under it is exempt)
    for (const p of points) {
      const [x, y] = pointThroughCamera(p, cam, tour.ctx.canvas);
      assert.ok(x - half >= pad - 0.5 && x + half <= w - pad + 0.5 && y - half >= pad - 0.5 && y + half <= h - pad + 0.5, `${file} at ${(k / tour.fps).toFixed(2)} s: the mark reaches (${Math.round(x)}, ${Math.round(y)}) inside the ${pad} px pad`);
    }
  }
}

function noWordCut(file, pushed, minHolds) {
  const tour = gateTour(file, { pushed });
  const addAct = tour.setup.plan.steps.at(-1).act;
  const holds = holdsOf(tour, { pushed });
  assert.ok(holds.length >= minHolds, `the tour has holds to check: ${holds.map((h) => h.label)}`);
  for (const hold of holds) {
    for (let k = Math.ceil(hold.from * tour.fps - EPSILON); k / tour.fps <= hold.to + EPSILON; k += 1) {
      const t = k / tour.fps;
      const texts = [...PAGE_TEXT.filter((r) => !hold.lifted || r !== LIFTED_TEXT), ...(t >= addAct + 0.5 ? ADDED_TEXT : [])];
      const box = tour.window(t);
      const cut = texts.filter((rect) => sliced(box, rect));
      assert.deepEqual(cut, [], `${file} ${hold.label} at ${t.toFixed(2)} s: window ${box.map(Math.round)} slices ${JSON.stringify(cut)}`);
    }
  }
}

// the frame shows (all but 1% of) the page's width and holds the new card whole, for each t from `from` until `until`
function widthHolds(file, tour, from, until) {
  for (let t = from; t < until; t += 0.1) {
    const [left, top, right, bottom] = tour.window(t);
    assert.ok(right - left >= 0.98 * 960, `${file} at ${t.toFixed(2)} s: ${Math.round(right - left)} page px wide`);
    const [cx, cy, cw, ch] = ADDED_CARD;
    assert.ok(left <= cx && top <= cy && right >= cx + cw && bottom >= cy + ch, `${file} at ${t.toFixed(2)} s: window ${[left, top, right, bottom].map(Math.round)} holds the new card ${ADDED_CARD}`);
  }
}

for (const file of FILMS) {
  // ---- as shipped: a whole stop and one lift (on the hover card) ----
  test(`${file}: the mark on the Activity tab stays out of the title-safe pad at every frame it is up`, () => markStaysInPad(file, false));

  test(`${file}: from the add click to the shot's end the frame shows (all but 1% of) the page's width, so the card the click adds is in frame whole`, () => {
    const tour = gateTour(file);
    const addAct = tour.setup.plan.steps.at(-1).act;
    assert.deepEqual(tour.setup.lifts.map((l) => l.step), ['hover'], 'the one lift is on the hover card, so nothing lifts after the click');
    assert.ok(tour.duration > addAct + 0.5, `the shot runs on past the click: ${addAct} then ${tour.duration}`);
    widthHolds(file, tour, addAct + 0.5, tour.duration);
  });

  // the camera stays on the whole picture here, so this holds at zoom 1 by construction; it guards a look that moves it
  test(`${file}: no word is cut by a frame edge at any film frame of the lift hold`, () => noWordCut(file, false, 1));

  // ---- the pushed copy: the old step stops, the guards the push camera earned ----
  // Look-gate revision 2 made the mark an ellipse about the field with radii of 1.45 times half the box (wider than the field,
  // so the ellipse reaches past the frame's edge on the old step stops: about 150 px out at the tab stop). Pushes are parked, so
  // the pushed copies are a todo (it runs and reports, it does not fail the run); the push camera must frame the mark's own
  // extent before pushes return. The shipped films' guard above passes.
  const parked = { todo: 'pushes are parked: the ellipse round the whole field reaches into the pad on the old step stops' };
  test(`${file} (pushed copy): the mark on the Activity tab stays out of the title-safe pad at every frame it is up`, parked, () => markStaysInPad(file, true));

  test(`${file} (pushed copy): the last step's hold shows (all but 1% of) the page's width, so the card the click adds is in frame whole`, () => {
    const tour = gateTour(file, { pushed: true });
    const { stops } = tour.setup.planned;
    const add = stops.find((s) => s.to === 'step:add');
    widthHolds(file, tour, add.land + 0.5, stops.find((s) => s.to === 'whole').start);
  });

  test(`${file} (pushed copy): no word is cut by a frame edge at any film frame of any stop hold or lift hold`, () => noWordCut(file, true, 4));
}

// ---- the studio gate film: the look's own camera pushes on tab, search, hover and add; no lift, no named stop ----
const STUDIO = 'gate-walk-studio.json';
const STUDIO_PUSHES = ['step:tab', 'step:search', 'step:hover', 'step:add'];

// Ruling (orchestrator, Task 5): search shares tab's pose on the 960x540 fixture: a 1.5x cap leaves no zoom that frames tab, search
// and add apart. So tab, hover and add are real moves; search may move nothing, as long as its step box stays whole in the
// window the camera holds, so the viewer still sees it.
test(`${STUDIO}: no word is cut by a frame edge at any film frame of any push hold or rest`, () => {
  const tour = gateTour(STUDIO);
  const { stops } = tour.setup.planned;
  const steps = stops.filter((s) => s.to.startsWith('step:'));
  assert.deepEqual(steps.map((s) => s.to), STUDIO_PUSHES, 'four step stops planned');
  for (const id of ['tab', 'hover', 'add']) assert.equal(steps.find((s) => s.to === `step:${id}`).noRoom, false, `${id} is a real move`);
  const search = steps.find((s) => s.to === 'step:search');
  if (search.noRoom) {
    const { x, y, width, height } = tour.ctx.prepared.steps.find((s) => s.id === 'search').box;
    const moves = stops.filter((s) => !s.noRoom).map((s) => s.start).filter((t) => t > search.land + EPSILON);
    const to = Math.min(tour.duration, ...moves);
    for (let k = Math.ceil(search.land * tour.fps - EPSILON); k / tour.fps <= to + EPSILON; k += 1) {
      const [l, t, r, b] = tour.window(k / tour.fps);
      assert.ok(l <= x && t <= y && r >= x + width && b >= y + height, `search box ${[x, y, width, height]} is whole in window ${[l, t, r, b].map(Math.round)} at ${(k / tour.fps).toFixed(2)} s`);
    }
  }
  noWordCut(STUDIO, false, 4);
});

test(`${STUDIO}: the open step plays whole, and the camera is at zoom 1 before the first push and after the last pull-back`, () => {
  const tour = gateTour(STUDIO);
  const { plan } = tour.setup;
  const [open, tab] = plan.steps;
  assert.equal(open.cam, undefined, 'the open step has no push');
  assert.equal(tour.cam(0).zoom, 1);
  assert.equal(tour.cam(open.end).zoom, 1, 'the open step plays under the whole picture');
  assert.equal(tour.cam(tab.cam.start).zoom, 1, 'at rest until the first push starts');
  const last = plan.steps.at(-1);
  assert.ok(last.pull !== undefined, 'the last step pulls back');
  assert.equal(tour.cam(last.pull.land).zoom, 1);
  assert.equal(tour.cam(tour.duration).zoom, 1);
});

test(`${STUDIO}: the review finds no stop and no leave finding on the studio tour`, () => {
  const tour = gateTour(STUDIO);
  const { ctx, shot } = tour;
  const reviewCtx = { look: ctx.look, mode: ctx.mode, timing: ctx.timing, at: ctx.at, canvas: ctx.canvas, viralInsets: ctx.viralInsets, asset: () => undefined, prepared: ctx.prepared };
  const found = registries.kinds.get('walk').review(shot, reviewCtx);
  const bad = found.filter((f) => /no room to move|cannot land|leaves the frame/.test(f.message));
  assert.deepEqual(bad, []);
});
