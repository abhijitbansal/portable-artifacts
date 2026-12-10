import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import '../../engine/fields/index.mjs';
import { canvasSide } from '../../engine/fields/grid.mjs';

const palette = { paper: '#edeae4', ink: '#141414', ink2: '#5e594f', accent: '#c8412f', accent2: '#5e594f', rule: '#d6d1c7' };
const params = { cell: 48, alpha: 0.045, warm: 0.07 };
const W = 1920, H = 1080;
const sheet = () => registries.fields.get('sheet');
const make = (p = params) => sheet().plan({ w: W, h: H, unit: 1, seed: 1, palette, params: p });
const origin = () => [(W - canvasSide(W)) / 2, (H - canvasSide(H)) / 2, canvasSide(W), canvasSide(H)];

test('sheet plan: hairlines every 48 units from the canvas origin in the ink at 0.045', () => {
  const plan = make();
  const [x0, y0, cw, ch] = origin();
  assert.equal(plan.line, palette.ink);
  assert.equal(plan.alpha, 0.045);
  assert.equal(plan.xs[1] - plan.xs[0], 48);
  assert.equal(plan.xs[0], x0);
  assert.equal(plan.ys[0], y0);
  assert.ok(plan.xs.at(-1) <= x0 + cw && plan.xs.at(-1) + 48 > x0 + cw, 'xs cover the canvas width');
  assert.ok(plan.ys.at(-1) <= y0 + ch && plan.ys.at(-1) + 48 > y0 + ch, 'ys cover the canvas height');
});

test('sheet plan: a white light at (0.3, 0.2) of radius 0.9 of the width at 0.55, and the accent at (0.85, 0.95) of radius 0.6 at warm', () => {
  const plan = make();
  const [x0, y0, cw, ch] = origin();
  assert.deepEqual(plan.lights, [
    { x: x0 + 0.3 * cw, y: y0 + 0.2 * ch, r: 0.9 * cw, color: '#ffffff', alpha: 0.55 },
    { x: x0 + 0.85 * cw, y: y0 + 0.95 * ch, r: 0.6 * cw, color: palette.accent, alpha: 0.07 },
  ]);
  assert.equal(plan.tint, palette.paper);
});

test('sheet plan is frozen, still, and refuses a missing param', () => {
  const plan = make();
  assert.equal(Object.isFrozen(plan), true);
  assert.equal(registries.fields.get('sheet').animated, false);
  assert.throws(() => make({ cell: 48 }), /needs params/);
});
