// The promo's recap board: a `free` make-motion shot written by rule. Every chosen step's frame on one grid, fading in one after another, and a route
// line through their centres drawn in the same order, under the tiles. Pure: no file, no clock, no model; no frame is opened (a tile takes the take's
// viewport aspect). The canvas, the safe margin and the look's colours come from make-motion itself (a sibling skill, found as film.mjs finds it), so no
// size or colour is copied here.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { siblingDir } from './siblings.mjs';
import { DEFAULT_LOOK } from './schema.mjs';

const motion = (rel) => import(pathToFileURL(path.join(siblingDir('make-motion'), rel)).href);
const { FORMATS, safeInsets } = await motion('engine/formats.mjs');
const { registries } = await motion('engine/registry.mjs');
const { applyAccent } = await motion('engine/looks/index.mjs');

export const RECAP_MIN_STEPS = 2;
const COLUMNS_MAX = 3;
const GAP = 32;
const RADIUS = 8;
const HOLD = 3;
const FADE = 0.3;
const STAGGER = 0.25;
const ROUTE_START = 0.3;
const ROUTE_WIDTH = 4;
const OUTLINE_WIDTH = 1;
const OUTLINE_ALPHA = 0.15;
const EASE = 'outCubic';
const PLACES = 100; // layout is written to 2 decimals of a pixel

const round = (v) => Math.round(v * PLACES) / PLACES;
const num = (v) => String(round(v));

/** The palette the film's look shows: the look's own, with the film's accent when it has one. */
function paletteOf(look, accent) {
  const found = registries.looks.get(look);
  return (accent === undefined ? found : applyAccent(found, accent)).palette;
}

/** Tile k's box { x, y, w, h } in canvas px: a grid of 1 to COLUMNS_MAX columns, whichever gives the largest tiles, in the safe area, the take's aspect, rows
 *  centred, a short last row centred. */
function tilesOf(count, format, viewport) {
  const size = FORMATS[format].size;
  const inset = safeInsets(size);
  const areaW = size[0] - inset.left - inset.right;
  const areaH = size[1] - inset.top - inset.bottom;
  const aspect = viewport.width / viewport.height;
  const widthAt = (c) => { const r = Math.ceil(count / c); return Math.min((areaW - GAP * (c - 1)) / c, ((areaH - GAP * (r - 1)) / r) * aspect); };
  const cols = Array.from({ length: COLUMNS_MAX }, (_, i) => i + 1).reduce((best, c) => (widthAt(c) > widthAt(best) ? c : best));
  const rows = Math.ceil(count / cols);
  const w = widthAt(cols);
  const h = w / aspect;
  const top = inset.top + (areaH - (rows * h + (rows - 1) * GAP)) / 2;
  return Array.from({ length: count }, (_, k) => {
    const row = Math.floor(k / cols);
    const inRow = row === rows - 1 ? count - row * cols : cols;
    const left = inset.left + (areaW - (inRow * w + (inRow - 1) * GAP)) / 2;
    return { x: round(left + (k % cols) * (w + GAP)), y: round(top + row * (h + GAP)), w: round(w), h: round(h) };
  });
}

// 0 until `at`, then up to `to` over FADE; the first tile (at 0) is there from frame 0, so the shot never opens on an empty frame (make-motion's
// empty-first-frame rule).
const fade = (at, to) => ({ opacity: { keys: at > 0 ? [{ t: 0, v: 0 }, { t: at, v: 0 }, { t: round(at + FADE), v: to, ease: EASE }] : [{ t: 0, v: to }, { t: FADE, v: to }] } });

// A rounded rectangle, 1 px outside the tile on every side, as a path from the tile's own top-left.
function outlineD({ w, h }) {
  const [x0, y0, x1, y1] = [-OUTLINE_WIDTH, -OUTLINE_WIDTH, w + OUTLINE_WIDTH, h + OUTLINE_WIDTH].map(num);
  const r = RADIUS;
  return `M${x0} ${Number(y0) + r}A${r} ${r} 0 0 1 ${Number(x0) + r} ${y0}H${Number(x1) - r}A${r} ${r} 0 0 1 ${x1} ${Number(y0) + r}V${Number(y1) - r}A${r} ${r} 0 0 1 ${Number(x1) - r} ${y1}H${Number(x0) + r}A${r} ${r} 0 0 1 ${x0} ${Number(y1) - r}Z`;
}

/**
 * The recap shot, or null for fewer than RECAP_MIN_STEPS steps. `steps` are the promo's { src } in order; `format` is '9:16' or '16:9', `viewport` the take's
 * { width, height } (the tiles' aspect), `look` the film's look name (the ground, the ink and the accent come from its palette) and `accent` the film's own
 * accent (#rrggbb) when it has one.
 */
export function recapShot(steps, { format, viewport, look = DEFAULT_LOOK, accent }) {
  if (steps.length < RECAP_MIN_STEPS) return null;
  const palette = paletteOf(look, accent);
  const boxes = tilesOf(steps.length, format, viewport);
  const centres = boxes.map((b) => `${num(b.x + b.w / 2)} ${num(b.y + b.h / 2)}`);
  const route = {
    type: 'path',
    id: 'recap-route',
    props: { d: `M${centres.join('L')}`, stroke: palette.accent, strokeWidth: ROUTE_WIDTH },
    tracks: { draw: { keys: [{ t: 0, v: 0 }, { t: ROUTE_START, v: 0 }, { t: round(ROUTE_START + STAGGER * steps.length), v: 1 }] } },
  };
  const tiles = boxes.flatMap((b, k) => {
    const at = round(STAGGER * k);
    return [
      { type: 'path', id: `recap-edge-${k}`, props: { d: outlineD(b), x: b.x, y: b.y, stroke: palette.ink, strokeWidth: OUTLINE_WIDTH }, tracks: fade(at, OUTLINE_ALPHA) },
      { type: 'image', id: `recap-tile-${k}`, props: { src: steps[k].src, x: b.x, y: b.y, w: b.w, h: b.h, round: RADIUS }, tracks: fade(at, 1) },
    ];
  });
  return { id: 'recap', show: 'free', hold: HOLD, cut: 'cut', background: palette.paper, srcs: steps.map((s) => s.src), nodes: [route, ...tiles] };
}
