// exposure: a long exposure, by the antialgorithm seed method.
//   method  one light trace drawn across a large empty field, built from thin offsets of one path (no gradient pretends to be glow)
//   move    a lingering: the trace slows and curls where it hesitates, its offsets spread into a bloom, then it doubles in two
//   marks   hairline strands, a second branch in the clashing colour, sparse frame ticks along one edge, nothing readable
// The trace is the event of the picture, and it is placed for a title slide: a deck puts its title at the left in a page-coloured
// glow that hides whatever runs behind it. So the trace stays low along the long edge for the first half (under the title), then
// climbs in a steep sweep, and lingers in the right half, where the loop and its bloom are plainly in view. Every strand is the
// one centre line pushed sideways by its own distance, so they bunch tight along the run and fan out where the light lingered;
// the curl of the hesitation is added to all of them (each a little different), so where the trace slowed the strands cross
// over each other and brighten by overlap alone, and a few stronger strands ink the loop itself. After the linger the path
// doubles: a second bundle in the second colour leaves the first and runs on beside it. The rest of the field is left empty.
// Light is the print (dark trace on the grey card), dark is the negative (lit cyan on the film base). Tokens only, no
// gradients, no filters of its own, no text, no round objects. The strand count and the samples per strand are fixed, so the
// drawing stays small at any aspect ratio: it is drawn along the long side.
import { f, op } from './pieces.mjs';

const MAIN_STRANDS = 20; // the core strand and its offsets
const FLARE_STRANDS = 18; // short offsets that exist only around the linger: they make the bloom
const LINGER_CORES = 4; // a few stronger strands that ink the loop itself
const BRANCH_STRANDS = 12;
const SAMPLES = 24; // along the run, plus the extra ones in the linger
const LINGER_SAMPLES = 40;
const CLIMB_SAMPLES = 14;
const TAIL_SAMPLES = 10;
const LINGER_WIDTH = 0.045; // the linger's spread, as a share of the run (narrower on a shallow field, so the loop still closes)
const FLARE_REACH = 0.08; // the bloom strands run this far (a share of the run) either side of the linger
const LOW = 0.82; // the trace's depth along the first half, as a share of the field depth: low, under the title
const HIGH = 0.46; // and after the sweep
const TICK_GAP = 0.12; // frame ticks: spacing as a share of sqrt(W*H)
const smooth = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const bump = (x) => Math.exp(-x * x); // a soft hill centred on 0

export function exposure(ctx) {
  const { r, c, W, H } = ctx;
  const L = Math.max(W, H); // the run, along the long side
  const T = Math.min(W, H); // the field's depth
  const Q = Math.sqrt(W * H);
  // a big picture rounds to whole pixels (a hairline cannot show a tenth of one), which keeps the file small
  const fx = Q >= 500 ? (v) => String(Math.round(v)) : f;
  const at = (l, t) => (W >= H ? `${fx(l)} ${fx(t)}` : `${fx(t)} ${fx(l)}`);

  // seeded shape: where the trace lingers (in the right half), how it waves, which way the branch leaves
  const phase = [r() * 6.28, r() * 6.28];
  const lingerAt = 0.72 + r() * 0.04;
  const sweepFrom = lingerAt - 0.15; // the climb runs from here to just before the linger
  const doubleAt = lingerAt + 0.07;
  const branchSide = r() < 0.5 ? -1 : 1;
  const l0 = L * 0.03;
  const run = L * 0.94;
  const centre = (u) => {
    const climb = smooth((u - sweepFrom) / 0.14);
    const wave = 0.028 * Math.sin(u * 9 + phase[0]) * (1 - climb) + 0.03 * Math.sin(u * 13 + phase[1]) * climb;
    return T * (LOW - (LOW - HIGH) * climb + wave);
  };
  const slope = (u) => {
    const e = 0.004;
    return (centre(Math.min(1, u + e)) - centre(Math.max(0, u - e))) / (run * (Math.min(1, u + e) - Math.max(0, u - e)));
  };
  // the linger: where the light waited, the trace curls back on itself (a loop, as a hand-held light does). The loop is a
  // trochoid: forward travel of `run * lw` per width against a swing of `swing`, so the swing must beat the travel to close it.
  const curlRate = 2 + r() * 0.8; // radians per linger width
  const swing = T * 0.09;
  const lw = Math.min(LINGER_WIDTH, (swing * curlRate) / (1.4 * run));
  // the half-width of the bundle: a hairline's worth along the run, a bloom where the light lingered and a little where it doubled
  const spread = (u) => T * (0.006 + 0.085 * bump((u - lingerAt) / (lw * 1.8)) + 0.02 * bump((u - doubleAt) / 0.05));

  // the sample points along the run: even, plus a dense run of them inside the linger, where the trace slows
  const us = [];
  for (let i = 0; i <= SAMPLES; i++) us.push(i / SAMPLES);
  for (let j = 0; j < LINGER_SAMPLES; j++) us.push(lingerAt + lw * 2.4 * (j / (LINGER_SAMPLES - 1) * 2 - 1));
  // the climb and the run-out after the doubling bend fast: a few more samples there keep them smooth, not a kinked line
  for (let j = 0; j < CLIMB_SAMPLES; j++) us.push(sweepFrom + 0.15 * ((j + 0.5) / CLIMB_SAMPLES));
  for (let j = 0; j < TAIL_SAMPLES; j++) us.push(doubleAt + (1 - doubleAt) * ((j + 0.5) / TAIL_SAMPLES));
  us.sort((a, b) => a - b);

  // the same curl on every strand, each with its own amount
  const curl = (u, k) => {
    const x = (u - lingerAt) / lw;
    const g = bump(x * 0.7);
    const th = x * curlRate;
    return [-swing * k * g * Math.sin(th), -swing * k * g * (1 - Math.cos(th))];
  };

  // one strand: the centre line moved off by `side` of the half-width, from u = from to u = to, with its own bit of curl
  const strand = (side, k, from, to, lift) => {
    const pts = [];
    for (const u of us) {
      if (u < from || u > to) continue;
      const slopeAt = slope(u);
      const nl = -slopeAt / Math.hypot(1, slopeAt);
      const nt = 1 / Math.hypot(1, slopeAt);
      const off = side * spread(u) + lift(u);
      const [dl, dt] = curl(u, k);
      pts.push(`${at(l0 + run * u + nl * off + dl, centre(u) + nt * off + dt)}`);
    }
    return `M${pts.join('L')}`;
  };

  // widths follow the picture's size, kept thin: a hairline is the point (the core and the loop's cores a little more)
  const hair = Math.min(2.8, Math.max(0.9, Q * 0.0028));
  const make = (count, colour, from, to, lift, boost, core = true) => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const isCore = core && i === 0;
      const side = isCore ? 0 : (r() * 2 - 1) * Math.pow(r(), 0.55) * 1.6;
      const near = 1 - Math.min(1, Math.abs(side) / 1.6);
      const k = 0.85 + r() * 0.3;
      const width = isCore ? hair : Math.max(0.6, hair * (0.35 + 0.5 * near * r()));
      const alpha = isCore ? 1 : 0.14 + 0.34 * near * near + 0.08 * r();
      out.push(`<path d="${strand(side, k, from, to, lift)}" stroke="${colour}" stroke-width="${f(width * boost)}" opacity="${op(alpha)}"/>`);
    }
    return out.join('');
  };
  // the strands that ink the loop: close to the centre, stronger and a little wider than the offsets around them
  const cores = (colour, from, to) => {
    const out = [];
    for (let i = 0; i < LINGER_CORES; i++) {
      const side = (i / (LINGER_CORES - 1) * 2 - 1) * 0.3;
      out.push(`<path d="${strand(side, 0.95 + 0.1 * r(), from, to, () => 0)}" stroke="${colour}" stroke-width="${f(hair * 1.2)}" opacity="${op(0.72 + 0.2 * r())}"/>`);
    }
    return out.join('');
  };

  // the branch: the second bundle peels away from the first after the doubling point and runs on beside it, well clear of it
  const gap = (u) => branchSide * T * 0.17 * smooth((u - doubleAt) / (1 - doubleAt - 0.03));
  const branch = make(BRANCH_STRANDS, c.cat2, doubleAt - 0.01, 1, gap, 0.95);
  const flare = make(FLARE_STRANDS, c.accent, lingerAt - FLARE_REACH, lingerAt + FLARE_REACH, () => 0, 0.8, false)
    + cores(c.accent, lingerAt - FLARE_REACH, lingerAt + FLARE_REACH);
  const main = make(MAIN_STRANDS, c.accent, 0, 1, () => 0, 1);

  // sparse frame ticks along one long edge: short ones, every fourth one longer, never a numeral. On a wide frame they hang
  // from the top edge (a deck's controls cover the bottom one); on a tall one they stand on the right edge.
  const n = Math.min(28, Math.max(8, Math.round(L / (Q * TICK_GAP))));
  const step = L / n;
  const tickShort = Math.max(3, Q * 0.018);
  const tickLong = tickShort * 2.4;
  const margin = Math.max(1.5, Q * 0.006);
  const ticks = [];
  for (let i = 0; i < n; i++) {
    const l = step * (i + 0.5);
    const len = i % 4 === 0 ? tickLong : tickShort;
    ticks.push(W >= H ? `M${f(l)} ${f(margin)}v${f(len)}` : `M${f(W - margin)} ${f(l)}h${f(-len)}`);
  }
  const tickPath = `<path d="${ticks.join('')}" stroke="${c.text3}" stroke-width="${f(Math.max(1.4, Q * 0.0017))}" opacity=".85"/>`;

  const body = `<rect width="${f(W)}" height="${f(H)}" fill="${c.page}"/>`
    + `<g fill="none" stroke-linejoin="round" stroke-linecap="round">${tickPath}${branch}${flare}${main}</g>`;
  return { defs: '', body, grain: 0.1 };
}
