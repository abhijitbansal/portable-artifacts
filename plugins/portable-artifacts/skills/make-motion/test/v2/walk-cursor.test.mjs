// The walk cursor (gate round 1): its drawn arrow is 5% of the canvas height, measured on the path's own bounds (not a box
// round it), and it has a soft shadow so it reads on white. Pure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { all } from './helpers/kinds.mjs';
import { committed, expandWalk, handShot, handTake, walkFilm, walkShot } from './helpers/walk.mjs';
import { sample } from '../../engine/time/track.mjs';
import { pointThroughCamera } from '../../engine/graph/camera.mjs';
import { walkSetup } from '../../engine/kinds/walk-layout.mjs';
import { walkCamera } from '../../engine/kinds/walk-camera.mjs';
import * as cursorModule from '../../engine/kinds/walk-cursor.mjs';

const boundsOf = (d) => {
  const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const [xs, ys] = [nums.filter((_, i) => i % 2 === 0), nums.filter((_, i) => i % 2 === 1)];
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), top: Math.min(...ys), left: Math.min(...xs) };
};

test('the drawn arrow is 5% of the canvas height on its own path bounds, tip at the origin', () => {
  for (const look of ['keynote', 'desk']) {
    const out = expandWalk(walkFilm(walkShot(), { look }), { w: committed() });
    const arrow = all(out.nodes).find((n) => n.id === 'w.cursor.arrow');
    const { h, top, left } = boundsOf(arrow.props.d);
    assert.ok(Math.abs(h - 0.05 * out.ctx.canvas.h) < 0.02, `${look}: ${h} vs ${0.05 * out.ctx.canvas.h}`);
    assert.ok(Math.abs(top) < 1e-9 && Math.abs(left) < 1e-9, `${look}: the tip is the origin`);
  }
});

test('the cursor never draws smaller than 4% of the canvas height (the pull-back keeps it): its size is constant and its dip stays above 0.9', () => {
  for (const look of ['keynote', 'desk']) {
    const out = expandWalk(walkFilm(walkShot({ stops: [{ to: 'step:tab' }, { to: 'whole' }] }), { look }), { w: committed() });
    const cursor = out.nodes.find((n) => n.id === 'w.cursor');
    const arrow = all(out.nodes).find((n) => n.id === 'w.cursor.arrow');
    const least = Math.min(...cursor.tracks.scale.points.map((p) => p.v));
    assert.ok(boundsOf(arrow.props.d).h * least >= 0.04 * out.ctx.canvas.h, `${look}: ${boundsOf(arrow.props.d).h * least} px`);
    assert.equal(cursor.props.fixed, true, `${look}: fixed to the frame, so the camera does not shrink it`);
  }
});

test('the click ripple reads on white UI and on the blue button: the look\'s ripple data (ink, 0.08) over a paper keyline, never the accent', () => {
  for (const look of ['keynote', 'desk']) {
    const out = expandWalk(walkFilm(walkShot(), { look }), { w: committed() });
    const { palette, kinds } = out.ctx.look;
    const size = 0.05 * out.ctx.canvas.h;
    const ids = all(out.nodes).filter((n) => /^w\.ripple\d+$/.test(n.id)).map((n) => n.id);
    assert.ok(ids.length >= 2, `${look}: ripples on the click steps`);
    for (const id of ids) {
      const ring = all(out.nodes).find((n) => n.id === `${id}.ring`);
      const keyline = all(out.nodes).find((n) => n.id === `${id}.keyline`);
      assert.equal(ring.props.stroke, palette[kinds.walk.ripple.color], `${look} ${id}: the look's ripple colour`);
      assert.notEqual(ring.props.stroke, palette.accent, `${look} ${id}: not the accent (the button is that colour)`);
      assert.ok(ring.props.strokeWidth >= 0.07 * size && ring.props.strokeWidth <= 0.09 * size, `${look} ${id}: about 0.08 of the cursor (a visible outline), ${ring.props.strokeWidth}`);
      assert.equal(keyline.props.stroke, palette.paper, `${look} ${id}: a paper keyline`);
      assert.ok(keyline.props.strokeWidth > ring.props.strokeWidth, `${look} ${id}: wider than the ring`);
    }
  }
});

test('the arrow has a soft shadow: ink at low alpha, offset down and right, drawn under it, in both looks', () => {
  for (const look of ['keynote', 'desk']) {
    const out = expandWalk(walkFilm(walkShot(), { look }), { w: committed() });
    const cursor = out.nodes.find((n) => n.id === 'w.cursor');
    const shadows = cursor.children.filter((n) => /^w\.cursor\.shadow\d+$/.test(n.id));
    assert.ok(shadows.length >= 2, `${look}: stacked soft layers`);
    assert.equal(cursor.children.at(-1).id, 'w.cursor.arrow', `${look}: the arrow on top`);
    const size = 0.05 * out.ctx.canvas.h;
    for (const s of shadows) {
      assert.equal(s.props.fill, out.ctx.look.palette.ink);
      assert.ok(s.props.opacity > 0 && s.props.opacity <= 0.2, `${look}: low alpha ${s.props.opacity}`);
      assert.ok(s.props.x > 0 && s.props.y > 0 && s.props.y <= size / 4, `${look}: offset down and right`);
      assert.ok(s.props.strokeWidth > 0, `${look}: wider than the arrow, so its edge is soft`);
    }
  }
});

// The studio cursor: on a gentle arc, sized from look data, scaled with the camera's zoom. Read the plan and camera as the
// expansion did: the helper's own plan has no camera, so the pushes' times come from walkSetup.
const near = (actual, wanted, tolerance, label) => assert.ok(Math.abs(actual - wanted) <= tolerance, `${label}: ${actual} is not ${wanted} (within ${tolerance})`);

function studioWalk() {
  const data = committed();
  const shot = walkShot();
  const out = expandWalk(walkFilm(shot, { look: 'studio' }), { w: data });
  const setup = walkSetup(shot, out.ctx);
  return { out, setup, data, cam: walkCamera(out.ctx, setup.planned), cursor: out.nodes.find((n) => n.id === 'w.cursor') };
}

test('arcPoint bows sideways by sin(pi k): none at the ends, 14% of the distance at the middle', () => {
  const { arcPoint } = cursorModule;
  const [mx, my] = arcPoint([0, 0], [100, 0], 0.5, 0.14, 60);
  near(mx, 50, 1e-9, 'middle x');
  near(my, 14, 1e-9, 'middle y');
  assert.deepEqual(arcPoint([0, 0], [100, 0], 0, 0.14, 60), [0, 0]);
  const [ex, ey] = arcPoint([0, 0], [100, 0], 1, 0.14, 60);
  near(ex, 100, 1e-9, 'end x');
  near(ey, 0, 1e-9, 'end y');
  assert.deepEqual(arcPoint([5, 5], [5, 5], 0.5, 0.14, 60), [5, 5], 'no distance: no bow');
});

test('the bow is at most 60 page px', () => {
  const [x, y] = cursorModule.arcPoint([0, 0], [1000, 0], 0.5, 0.14, 60);
  near(x, 500, 1e-9, 'middle x');
  near(y, 60, 1e-9, 'middle y');
});

test('studio cursor sits on the take\'s pointer at every act', () => {
  const { out, setup, data, cam, cursor } = studioWalk();
  const { canvas } = out.ctx;
  const aimed = data.steps.flatMap((take, i) => (take.pointer && take.box ? [{ take, act: setup.plan.steps[i].act }] : []));
  assert.ok(aimed.length >= 2, 'the fixture has steps with a pointer and a box');
  for (const { take, act } of aimed) {
    const [x, y] = pointThroughCamera(setup.geo.mapPoint(take.pointer), cam(act), canvas);
    near(sample(cursor.tracks.x, act), x, 0.5, `${take.id} x at act`);
    near(sample(cursor.tracks.y, act), y, 0.5, `${take.id} y at act`);
  }
});

test('studio cursor is 3% of the canvas high at zoom 1 and scales with zoom to the power 0.55', () => {
  const { out, setup, cam, cursor } = studioWalk();
  const arrow = all(out.nodes).find((n) => n.id === 'w.cursor.arrow');
  near(boundsOf(arrow.props.d).h, 0.03 * out.ctx.canvas.h, 0.02, 'arrow height');
  const pushes = setup.plan.steps.filter((s) => s.cam !== undefined && cam(s.cam.land + 0.3).zoom > 1);
  assert.ok(pushes.length >= 1, 'a push holds past its land');
  for (const { cam: { land } } of pushes) {
    const t = land + 0.3; // past the click's dip, still held at the push
    near(sample(cursor.tracks.scale, t), cam(t).zoom ** 0.55, 1e-3, `scale at ${t}`);
  }
  const act = setup.plan.steps.find((s) => s.cam !== undefined && cam(s.act).zoom > 1).act;
  near(sample(cursor.tracks.scale, act), 0.9 * cam(act).zoom ** 0.55, 1e-3, 'the click dips to 0.9 of the zoomed size');
});

test('studio travel bows: the pointer leaves the straight line between two steps by at most 14% of it', () => {
  const { out, setup, data, cam, cursor } = studioWalk();
  const { canvas } = out.ctx;
  const [s0, s1] = setup.plan.steps;
  // undo the camera at t: the cursor's canvas position back to the drawn picture's
  const drawn = (t) => {
    const { x: cx, y: cy, zoom } = cam(t);
    return [(sample(cursor.tracks.x, t) - canvas.w / 2 + cx) / zoom + canvas.w / 2, (sample(cursor.tracks.y, t) - canvas.h / 2 + cy) / zoom + canvas.h / 2];
  };
  const [from, to] = [s1.act - 0.6, s1.act]; // the travel's least length; the cursor is clear of s0 by then in this fixture
  assert.ok(from >= s0.act, 'the travel starts after the previous act');
  const [a, b] = [drawn(from), setup.geo.mapPoint(data.steps[1].pointer)];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let widest = 0;
  for (let k = 1; k < 20; k += 1) {
    const [px, py] = drawn(from + ((to - from) * k) / 20);
    widest = Math.max(widest, Math.abs(((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / length));
  }
  const cap = (60 * setup.geo.image[2]) / setup.geo.viewport.width; // 60 page px, drawn
  near(widest, Math.min(0.14 * length, cap), 1, `the widest bow (a chord of ${length}, 14% or 60 page px = ${cap})`);
});

test('studio cursor stays inside the frame when scaled up at a push', () => {
  const data = handTake([30, 30], [[40, 40, 120, 60], [840, 520, 120, 20]]); // the second pointer sits at the page's bottom-right corner
  const shot = handShot(data);
  const out = expandWalk(walkFilm(shot, { look: 'studio' }), { w: data });
  const { plan } = walkSetup(shot, out.ctx);
  const { canvas } = out.ctx;
  const cursor = out.nodes.find((n) => n.id === 'w.cursor');
  const { w, h } = boundsOf(all(out.nodes).find((n) => n.id === 'w.cursor.arrow').props.d);
  const push = plan.steps[1].cam;
  assert.ok(push !== undefined, 'the second step has a push');
  for (const t of [push.land, push.land + 0.3]) {
    const scale = sample(cursor.tracks.scale, t);
    assert.ok(scale > 1, `scaled up at ${t}: ${scale}`); // at the land the click's dip is on, so the scale is 0.9 of the zoomed size
    const [x, y] = [sample(cursor.tracks.x, t), sample(cursor.tracks.y, t)];
    assert.ok(x + w * scale <= canvas.w + 1e-6, `right edge at ${t}: ${x + w * scale} vs ${canvas.w}`);
    assert.ok(y + h * scale <= canvas.h + 1e-6, `bottom edge at ${t}: ${y + h * scale} vs ${canvas.h}`);
  }
});

test('keynote keeps today\'s cursor: 5% high, scale never above 1', () => {
  const out = expandWalk(walkFilm(walkShot(), { look: 'keynote' }), { w: committed() });
  const cursor = out.nodes.find((n) => n.id === 'w.cursor');
  const arrow = all(out.nodes).find((n) => n.id === 'w.cursor.arrow');
  near(boundsOf(arrow.props.d).h, 0.05 * out.ctx.canvas.h, 0.02, 'arrow height');
  assert.ok(Math.max(...cursor.tracks.scale.points.map((p) => p.v)) <= 1, 'scale never above 1');
});
