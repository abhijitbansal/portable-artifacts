// copper: a folded sheet of copper under one raking light, drawn in deep layers, by the antialgorithm seed method.
//   method  folded sheet: planes between fold lines        move  weather: patina creeps in from the edges
//   marks   flat facets, thin bright burrs along the folds, a cast shadow under each sheet, stippled patina
// Three sheets lie one over another, far to near. Each is an accordion: a band cut across by fold lines that lean a little
// from one another, so the planes between them are tapering strips. Each plane is one flat tone of the copper ramp, picked
// by its angle to a single raking light: planes that face the light are the pale end of the ramp, planes that turn from it
// the deep end, and the angle alternates fold by fold. Some planes are creased a second time across, which turns the far
// half a step toward or from the light. A thin bright burr runs along most folds and along every cut edge. The far sheet
// fills the frame; the middle one and the near one are cut, so their edges show, with a shadow cast on what lies behind.
// Patina is stippled in verdigris squares, thick at a sheet's edge and thinning inward, in patches. Tokens only, no
// gradients, no text, no round objects. The fold count is capped by the longer side, so the drawing stays small at any
// aspect ratio.
import { f } from './pieces.mjs';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const FOLD_FLOOR = 0.1; // the narrowest plane, as a share of the picture's size (sqrt of its area)
const FOLDS_ACROSS = 60; // ...and never narrower than the longer side over this
const MAX_FOLDS = 120;
const TRIES = 40000; // patina samples per sheet, at most
const LAYER_OPACITY = ['.5', '.85', '1']; // atmosphere: the far sheet sits back into the ground

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const unit = (a) => [Math.cos(a), Math.sin(a)];
// A plane is a half-plane: a point is inside when nx*x + ny*y >= c. Normals are unit length, so side() is a distance.
const plane = (nx, ny, c) => ({ nx, ny, c });
const flip = (p) => plane(-p.nx, -p.ny, -p.c);
const side = (p, x, y) => p.nx * x + p.ny * y - p.c;

function clip(poly, p) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const da = side(p, a[0], a[1]);
    const db = side(p, b[0], b[1]);
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

function clipAll(poly, planes) {
  let out = poly;
  for (const p of planes) {
    out = clip(out, p);
    if (out.length < 3) return [];
  }
  return out;
}

const area = (poly) => Math.abs(poly.reduce((s, a, i) => { const b = poly[(i + 1) % poly.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const outline = (poly) => `M${poly.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}z`;

// The stretch of the line P + t*D that lies inside every plane (Cyrus-Beck), or null.
function stretch(px, py, dx, dy, planes) {
  let t0 = -Infinity;
  let t1 = Infinity;
  for (const p of planes) {
    const den = p.nx * dx + p.ny * dy;
    const num = side(p, px, py);
    if (Math.abs(den) < 1e-9) {
      if (num < 0) return null;
      continue;
    }
    const t = -num / den;
    if (den > 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
  }
  return t0 < t1 ? [t0, t1] : null;
}

// The fold lines of one sheet: offsets across the sheet, each line leaning a little (the tilt keeps neighbours from crossing).
function folds(ctx, phi, gScale) {
  const { r, W, H } = ctx;
  const Q = Math.sqrt(W * H);
  const L = Math.max(W, H);
  const gap = Math.max(Q * FOLD_FLOOR, L / FOLDS_ACROSS) * gScale;
  const [nx, ny] = unit(phi + 90 * DEG);
  const reach = (Math.abs(W * nx) + Math.abs(H * ny)) / 2;
  const tilt = 0.22 * gap * 0.6 / L;
  const lines = [];
  for (let p = -reach - gap * 0.5 * r(); p < reach + gap && lines.length < MAX_FOLDS; p += gap * (0.6 + 0.8 * r())) {
    const a = phi + 90 * DEG + (r() - 0.5) * 2 * tilt;
    const [ax, ay] = unit(a);
    lines.push({ p, nx: ax, ny: ay, c: ax * W / 2 + ay * H / 2 + p });
  }
  return lines;
}

// Patina: verdigris squares sampled across the picture, kept inside the sheet, thick near the sheet's edges and thinning
// inward, and only in patches. Three sizes, the biggest nearest the edge.
function patina(ctx, inside, edges, count, spread) {
  const { r, W, H } = ctx;
  const Q = Math.sqrt(W * H);
  const kx = TAU / (Q * (0.35 + 0.2 * r()));
  const ky = TAU / (Q * (0.35 + 0.2 * r()));
  const px = r() * TAU;
  const py = r() * TAU;
  const bins = [[], [], []];
  let placed = 0;
  for (let n = 0; n < TRIES && placed < count; n++) {
    const x = r() * W;
    const y = r() * H;
    const keep = r();
    if (inside.some((p) => side(p, x, y) < 0)) continue;
    const d = Math.min(...edges.map((e) => side(e, x, y)));
    const patch = Math.sin(x * kx + px) * Math.sin(y * ky + py) > 0.15 ? 1 : 0.15;
    if (keep > Math.exp(-d / spread) * patch) continue;
    bins[d < spread * 0.35 ? 2 : d < spread * 0.9 ? 1 : 0].push(`M${f(x)} ${f(y)}h.1`);
    placed++;
  }
  return bins;
}

// One sheet: its planes by tone, the burrs, the shadow it casts, the patina.
function sheet(ctx, i, spec, rect, burrInk) {
  const { r, c, W, H, tone } = ctx;
  const Q = Math.sqrt(W * H);
  const [dx, dy] = unit(spec.phi);
  const [cx, cy] = unit(spec.phi + (r() - 0.5) * 8 * DEG);
  const cutReach = (Math.abs(W * cx) + Math.abs(H * cy)) / 2;
  const at = (share) => cx * W / 2 + cy * H / 2 - cutReach + 2 * cutReach * share;
  const cuts = [];
  if (spec.cut?.[0] != null) cuts.push(plane(cx, cy, at(spec.cut[0])));
  if (spec.cut?.[1] != null) cuts.push(flip(plane(cx, cy, at(spec.cut[1]))));
  const region = [...rect, ...cuts];
  const [lo, hi] = spec.tones;
  const lines = folds(ctx, spec.phi, spec.gap);
  const wobble = r() * TAU;
  const buckets = new Map();
  const burrs = [];
  const put = (poly, n) => {
    if (poly.length < 3 || area(poly) < 4) return;
    if (!buckets.has(n)) buckets.set(n, []);
    buckets.get(n).push(outline(poly));
  };

  const box = [[0, 0], [W, 0], [W, H], [0, H]];
  for (let k = 0; k < lines.length; k++) {
    const a = lines[k];
    const burr = stretch(a.nx * a.p + W / 2, a.ny * a.p + H / 2, -a.ny, a.nx, region);
    if (burr && burr[1] - burr[0] > Q * 0.05 && r() < 0.88) {
      const span = burr[1] - burr[0];
      const from = burr[0] + span * r() * 0.3;
      const to = Math.min(burr[1], from + span * (0.5 + 0.5 * r()));
      burrs.push(`M${f(a.nx * a.p + W / 2 - a.ny * from)} ${f(a.ny * a.p + H / 2 + a.nx * from)}L${f(a.nx * a.p + W / 2 - a.ny * to)} ${f(a.ny * a.p + H / 2 + a.nx * to)}`);
    }
    const b = lines[k + 1];
    if (!b) break;
    const poly = clipAll(box, [plane(a.nx, a.ny, a.c), flip(plane(b.nx, b.ny, b.c)), ...cuts]);
    if (poly.length < 3) continue;
    // the plane's angle to the light: alternate fold by fold, drifting, a different lean each time
    const lean = (k % 2 ? 1 : -1) * (0.5 + 0.8 * r()) + 0.3 * Math.sin(k * 0.6 + wobble);
    const n = clamp(lo + Math.round((0.5 + 0.5 * Math.sin(lean)) * (hi - lo)), lo, hi);
    if (r() >= 0.55) {
      put(poly, n);
      continue;
    }
    const mid = (a.p + b.p) / 2;
    const [kx, ky] = unit(spec.phi + (r() < 0.5 ? -1 : 1) * (15 + r() * 25) * DEG);
    const px = W / 2 + a.nx * mid + dx * (r() - 0.5) * 1.4 * cutReach;
    const py = H / 2 + a.ny * mid + dy * (r() - 0.5) * 1.4 * cutReach;
    const crease = plane(kx, ky, kx * px + ky * py);
    put(clipAll(poly, [crease]), n);
    put(clipAll(poly, [flip(crease)]), clamp(n + (r() < 0.5 ? -1 : 1) * (1 + (r() < 0.4 ? 1 : 0)), lo, hi));
  }

  // the burr along each cut edge
  const edgeBurrs = cuts.flatMap((p) => {
    const e = stretch(p.nx * p.c, p.ny * p.c, -p.ny, p.nx, region);
    return e ? [`M${f(p.nx * p.c - p.ny * e[0])} ${f(p.ny * p.c + p.nx * e[0])}L${f(p.nx * p.c - p.ny * e[1])} ${f(p.ny * p.c + p.nx * e[1])}`] : [];
  });

  const base = clipAll(box, cuts);
  const reach = Q * 0.022;
  const parts = [];
  if (cuts.length && base.length) parts.push(`<path d="${outline(base.map(([x, y]) => [x - dx * reach, y - dy * reach]))}" fill="${c.shadow}" opacity=".34"/>`);
  if (base.length) parts.push(`<path d="${outline(base)}" fill="${tone(3)}"/>`);
  for (const n of [...buckets.keys()].sort((p, q) => p - q)) parts.push(`<path d="${buckets.get(n).join('')}" fill="${tone(n)}"/>`);
  const bw = clamp(Q * 0.0018, 0.8, 2.6);
  if (burrs.length) parts.push(`<path d="${burrs.join('')}" fill="none" stroke="${burrInk}" stroke-width="${f(bw)}" opacity=".9"/>`);
  if (edgeBurrs.length) parts.push(`<path d="${edgeBurrs.join('')}" fill="none" stroke="${burrInk}" stroke-width="${f(bw * 1.1)}"/>`);

  const edges = cuts.length ? cuts : rect;
  const bins = patina(ctx, region, edges, spec.dots, Q * (0.05 + 0.03 * r()));
  const sizes = [clamp(Q * 0.0022, 1.2, 4), clamp(Q * 0.0038, 1.6, 6), clamp(Q * 0.0058, 2.2, 9)];
  bins.forEach((d, n) => { if (d.length) parts.push(`<path d="${d.join('')}" fill="none" stroke="${c.cat2}" stroke-width="${f(sizes[n])}" stroke-linecap="square" opacity=".82"/>`); });
  return `<g data-layer="${i}" opacity="${LAYER_OPACITY[i]}">${parts.join('')}</g>`;
}

export function copper(ctx) {
  const { r, c, W, H } = ctx;
  const burrInk = ctx.mode === 'dark' ? c.text : c.surface;
  const rect = [plane(1, 0, 0), plane(0, 1, 0), plane(-1, 0, -W), plane(0, -1, -H)];
  // each sheet folds along its own lean: the middle one turns one way from the far sheet, the near one the other
  const phi = (32 + r() * 44) * DEG;
  const turn = r() < 0.5 ? 1 : -1;
  const specs = [
    { phi, gap: 0.7, cut: null, tones: [2, 5], dots: 240 },
    { phi: phi + turn * (24 + r() * 14) * DEG, gap: 0.85, cut: [0.26 + r() * 0.06, 0.8 + r() * 0.05], tones: [1, 6], dots: 360 },
    { phi: phi - turn * (18 + r() * 16) * DEG, gap: 1.05, cut: [0.6 + r() * 0.06, null], tones: [1, 6], dots: 520 },
  ];
  const body = `<rect width="${f(W)}" height="${f(H)}" fill="${c.page}"/>${specs.map((s, i) => sheet(ctx, i, s, rect, burrInk)).join('')}`;
  return { defs: '', body, grain: 0.08 };
}
