// dusk: a children's crayon drawing of a dusk sky, made by the antialgorithm seed method.
//   method  children's crayon drawing       colour  warm colours only
//   layout  split into two halves           verb    burn
//   anchor  a field of light, no single object
// The crayon is carried by the geometry, never by a filter laid over clean vectors. The whole sheet is covered edge to
// edge: strokes start outside the frame and are cut by it. The picture splits at a horizon a little below the middle.
// Above it the sky is hatched in three passes (long near-horizontal, long diagonal, a shorter cross diagonal), each
// stroke with its own angle, length, weight and bow, a few doubling back on themselves, thickening and deepening toward
// the horizon, and every stroke breaks where the paper tooth shows through (irregular stroke-dasharray). Below it the
// ground is a darker mass of short strokes pressed hard, some catching the light. At the horizon itself is the burn: the
// brightest wax pressed over both halves, unevenly, a band of light and no sun, no orb, no single object. A last layer
// of scratches in the paper's own colour lifts the wax again.
// Drawn in layers, far to near (shared/art.mjs artLayers): paper, sky, ground, burn, tooth. Tokens only (warm ones), no
// gradients; the stroke counts are fixed, so a long thin canvas stays small.
import { f } from './pieces.mjs';

// An irregular stroke-dasharray: where the wax lifts and the paper shows. Lengths and gaps are fractions of Q.
function tooth(ctx, Q, lift, gap) {
  const { r } = ctx;
  const parts = [];
  for (let i = 0; i < 4; i++) parts.push(f(Math.max(0.6, Q * lift * (0.3 + r() * 1.4))), f(Math.max(0.25, Q * gap * (0.4 + r() * 1.2))));
  return parts.join(' ');
}

// One stroke as a path: a bowed line through (x, y) at angle `a`, and now and then a second bowed line back beside it.
function strokeD(ctx, x, y, a, len, bow, back) {
  const { r } = ctx;
  const co = Math.cos(a);
  const si = Math.sin(a);
  const h = len / 2;
  const x0 = x - co * h;
  const y0 = y - si * h;
  const x1 = x + co * h;
  const y1 = y + si * h;
  let d = `M${f(x0)} ${f(y0)}Q${f(x - si * bow)} ${f(y + co * bow)} ${f(x1)} ${f(y1)}`;
  if (back) {
    // the hand turns and comes back along the stroke, a little off it and short of where it began
    const off = (r() - 0.5) * Math.abs(bow) * 2 + bow * 0.6;
    const ex = x0 + co * len * (0.08 + r() * 0.3) - si * off;
    const ey = y0 + si * len * (0.08 + r() * 0.3) + co * off;
    d += `Q${f((x1 + ex) / 2 - si * bow * 0.5)} ${f((y1 + ey) / 2 + co * bow * 0.5)} ${f(ex)} ${f(ey)}`;
  }
  return d;
}

// A pass of hatching. `n` strokes between heights y0 and y1; t runs 0..1 down the band and `pull` crowds the strokes
// toward t = 1. The colour and opacity step with t (three steps), the weight and the tooth vary stroke to stroke.
// `ang` is [mean, spread] in radians (negative climbs to the right), `len` [min, max] times `unit`.
function hatch(ctx, o) {
  const { r, W } = ctx;
  const { n, y0, y1, ang, len, unit, weights, colours, opacity, Q, pull = 2, flip = false, edge = 0.12, back = 0.25, pad, lift = 0.2, gap = 0.014 } = o;
  const dashes = [tooth(ctx, Q, lift, gap), tooth(ctx, Q, lift * 0.6, gap * 1.4)];
  const slots = colours.map(() => weights.map(() => dashes.map(() => '')));
  for (let i = 0; i < n; i++) {
    const t = Math.pow(r(), 1 / pull);
    const y = y0 + (y1 - y0) * (flip ? 1 - t : t);
    const a = ang[0] + (r() - 0.5) * ang[1];
    const sin = Math.abs(Math.sin(a));
    let l = unit * (len[0] + (len[1] - len[0]) * Math.pow(r(), 1.3));
    // a stroke does not wander far from its own band: near an edge of it, it is cut short
    const room = Math.min(y - (y0 - pad), y1 + pad - y);
    if (sin > 0.001) l = Math.min(l, (2 * Math.max(room, 0)) / sin);
    const x = -W * edge + r() * W * (1 + 2 * edge);
    const b = t < 0.4 ? 0 : t < 0.78 ? 1 : 2;
    const w = r() < 0.35 ? 1 : 0;
    const k = r() < 0.5 ? 0 : 1;
    const bow = (r() - 0.5) * l * 0.07;
    const doubled = r() < back;
    slots[b][w][k] += strokeD(ctx, x, y, a, l, bow, doubled);
  }
  let out = '';
  slots.forEach((byWeight, b) => byWeight.forEach((byDash, w) => byDash.forEach((d, k) => {
    if (!d) return;
    out += `<path d="${d}" stroke="${colours[b]}" stroke-width="${f(Math.max(0.5, Q * weights[w]))}" stroke-linecap="round" stroke-dasharray="${dashes[k]}" opacity="${opacity[b]}"/>`;
  })));
  return out;
}

const layer = (body) => ({ defs: '', body: `<g fill="none" stroke-linejoin="round">${body}</g>` });

export function dusk(ctx) {
  const { r, c, W, H, S } = ctx;
  const dark = ctx.mode === 'dark';
  // the unit of stroke weight and short strokes: the picture's size, held in by its short side on a long thin canvas
  const Q = Math.min(Math.sqrt(W * H), S * 4);
  const hy = H * (0.56 + (r() - 0.5) * 0.04); // the horizon, a little below the middle
  const lead = Q * 0.02;
  const paper = { defs: '', body: `<rect width="${f(W)}" height="${f(H)}" fill="${c.page}"/>` };

  // the sky: three passes, the far sky light and sparse, the near sky deeper and denser
  const sky = (n, ang, len, weights, colours, opacity, opts = {}) => hatch(ctx, {
    Q, n, y0: -lead, y1: hy, ang, len, unit: W, weights, colours, opacity, pull: 1.8, pad: Q * 0.03, ...opts,
  });
  const skyLayer = layer(
    sky(62, [-0.05, 0.16], [0.35, 1.1], [0.0045, 0.009], dark ? [ctx.tone(2), ctx.tone(3), ctx.tone(4)] : [ctx.tone(4), c.cat1, c.accent], dark ? ['.34', '.42', '.5'] : ['.2', '.26', '.3'])
    + sky(54, [-0.55, 0.3], [0.14, 0.5], [0.004, 0.008], dark ? [ctx.tone(3), ctx.tone(4), ctx.tone(5)] : [ctx.tone(4), c.cat3, c.cat1], dark ? ['.3', '.4', '.46'] : ['.18', '.26', '.3'], { lift: 0.14 })
    + sky(36, [0.5, 0.3], [0.08, 0.32], [0.0035, 0.007], dark ? [ctx.tone(2), ctx.tone(3), c.cat1] : [ctx.tone(3), ctx.tone(4), c.accent], dark ? ['.26', '.34', '.4'] : ['.16', '.22', '.26'], { lift: 0.1, back: 0.35 }),
  );

  // the ground: land laid down in long, near-level strokes pressed hard, a second pass of shorter ones crossing them
  const land = dark ? [ctx.tone(2), ctx.tone(1), ctx.tone(1)] : [c.accent, c.text, c.text];
  const ground = (n, ang, len, unit, weights, opacity, opts = {}) => hatch(ctx, {
    Q, n, y0: hy, y1: H + lead, ang, len, unit, weights, colours: land, opacity, pull: 1.1, pad: Q * 0.03, lift: 0.22, gap: 0.012, ...opts,
  });
  const groundLayer = layer(
    ground(84, [0.02, 0.12], [0.22, 0.95], W, [0.009, 0.017], dark ? ['.5', '.65', '.75'] : ['.32', '.42', '.52'])
    + ground(46, [0.42, 0.3], [0.05, 0.2], W, [0.005, 0.009], dark ? ['.4', '.5', '.6'] : ['.24', '.32', '.4'], { back: 0.35, lift: 0.14 }),
  );

  // the burn: the brightest wax, pressed hard along the horizon over both halves, unevenly
  const burnTokens = dark ? [c.cat3, ctx.tone(6), c.glow] : [c.cat3, c.glow, ctx.tone(5)];
  const band = (n, spread, weights, opacity, len, opts = {}) => hatch(ctx, {
    Q, n, y0: hy - H * spread, y1: hy + H * spread, ang: [0, 0.05], len, unit: W, weights, colours: burnTokens, opacity, pull: 1, pad: Q * 0.04, edge: 0.15, back: 0.3, lift: 0.35, gap: 0.01, ...opts,
  });
  const burnLayer = layer(
    band(42, 0.05,[0.006, 0.014], ['.45', '.55', '.45'], [0.2, 0.9])
    + band(18, 0.012,[0.003, 0.006], ['.85', '.9', '.85'], [0.3, 1], { lift: 0.5 }),
  );

  // tooth: scratches in the paper's own colour lift the wax, and a few strokes on the ground catch the light
  const scratch = (n, ang, len) => hatch(ctx, {
    Q, n, y0: -lead, y1: H + lead, ang, len, unit: W, weights: [0.003, 0.005], colours: [c.page, c.page, c.page], opacity: ['.3', '.3', '.3'], pull: 1, pad: Q * 0.03, lift: 0.05, gap: 0.05, back: 0.1,
  });
  const light = hatch(ctx, {
    Q, n: 22, y0: hy, y1: H + lead, ang: [0.6, 1.2], len: [0.02, 0.07], unit: Q, weights: [0.004, 0.007], colours: dark ? [c.cat1, c.cat3, ctx.tone(5)] : [c.cat1, c.glow, c.cat3], opacity: ['.7', '.75', '.8'], pull: 1.6, flip: true, pad: Q * 0.03, edge: 0.06, lift: 0.08, gap: 0.01, back: 0,
  });
  const marks = layer(scratch(18, [-0.1, 0.3], [0.2, 0.8]) + scratch(14, [-0.55, 0.5], [0.08, 0.3]) + light);

  const layers = [paper, skyLayer, groundLayer, burnLayer, marks];
  return { defs: layers.map((l) => l.defs).join(''), body: layers.map((l) => l.body).join(''), grain: 0.5, layers };
}
