// The "sheet" field (studio): airy paper (the palette's paper) with two soft lights and a faint drawing-sheet grid: a
// white light high left and a warm one (the palette's accent at `warm`) low right, then a 1-unit hairline in the ink at
// `alpha` every `cell` units, starting on the canvas's own origin (found with canvasSide, as flat.mjs finds it). It is
// still (animated: false), so a held frame is reused. plan() is pure data; paint() draws it once into a cached
// offscreen canvas and blits that after.
import { registries } from '../registry.mjs';
import { checkInput, checkPaint, blitCached, deepFreeze, resolveParams, TAU } from './shared.mjs';
import { canvasSide } from './grid.mjs';
import { rgba } from './color.mjs';

const HAIRLINE = 1; // units
const HALF = 2;

// Light 1 (white) and light 2 (the accent, at `warm`): centre and radius as shares of the canvas (the radius of its width).
const WHITE_LIGHT = Object.freeze({ x: 0.3, y: 0.2, r: 0.9, color: '#ffffff', alpha: 0.55 });
const WARM_LIGHT = Object.freeze({ x: 0.85, y: 0.95, r: 0.6 });

const RULES = Object.freeze({
  cell: { min: 8, max: 400 },
  alpha: { min: 0, max: 1 },
  warm: { min: 0, max: 1 },
});
const NEEDED = Object.freeze(Object.keys(RULES));

// The hairline positions from `start`, every `step` px, up to and including `size` px past it.
// (`cell` in the plan is in px: params.cell in units times the unit.)
function lineAt(start, size, step) {
  return Array.from({ length: Math.floor(size / step) + 1 }, (_, i) => start + i * step);
}

export function plan(input) {
  const { w, h, unit, palette } = checkInput(input);
  const params = resolveParams('sheet', input.params, RULES);
  const missing = NEEDED.filter((name) => params[name] === undefined);
  if (missing.length > 0) throw new Error(`field "sheet" needs params ${missing.join(', ')} (the grid cell and the hairline and warm-light alphas)`);
  const cw = canvasSide(w), ch = canvasSide(h);
  const x0 = (w - cw) / HALF, y0 = (h - ch) / HALF;
  const cell = params.cell * unit;
  const light = (spec, color, alpha) => ({ x: x0 + spec.x * cw, y: y0 + spec.y * ch, r: spec.r * cw, color, alpha });
  return deepFreeze({
    field: 'sheet', w, h, unit, tint: palette.paper, line: palette.ink, alpha: params.alpha, cell,
    xs: lineAt(x0, cw, cell), ys: lineAt(y0, ch, cell),
    lights: [light(WHITE_LIGHT, WHITE_LIGHT.color, WHITE_LIGHT.alpha), light(WARM_LIGHT, palette.accent, params.warm)],
  });
}

function drawLight(c, light) {
  const g = c.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.r);
  g.addColorStop(0, rgba(light.color, light.alpha));
  g.addColorStop(1, rgba(light.color, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(light.x, light.y, light.r, 0, TAU);
  c.fill();
}

function buildSheet(c, p) {
  c.fillStyle = p.tint;
  c.fillRect(0, 0, p.w, p.h);
  for (const light of p.lights) drawLight(c, light);
  c.globalAlpha = p.alpha;
  c.fillStyle = p.line;
  const thick = Math.max(1, Math.round(HAIRLINE * p.unit));
  // hairlines as filled rectangles, so a 1-unit line stays one crisp pixel wide at unit 1
  for (const x of p.xs) c.fillRect(Math.round(x), 0, thick, p.h);
  for (const y of p.ys) c.fillRect(0, Math.round(y), p.w, thick);
  c.globalAlpha = 1;
}

const cache = new WeakMap();

// t is checked but not used: the sheet does not change over time.
export function paint(ctx, fieldPlan, t) {
  checkPaint('sheet', fieldPlan, t);
  blitCached(ctx, cache, fieldPlan, buildSheet);
}

registries.fields.add('sheet', { summary: 'Airy paper with two soft lights and a faint hairline grid: a drawing sheet.', animated: false, plan, paint });
