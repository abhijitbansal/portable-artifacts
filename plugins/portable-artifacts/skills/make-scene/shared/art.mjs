// Seeded procedural art: artSvg() returns one inline <svg> string drawn in a
// theme's own tokens. Pure and dependency-free: no Math.random, no Date, so the
// same arguments always give the same bytes (Math.sin/cos are rounded to 0.1,
// which keeps output stable across V8 versions in practice, not by spec).
// One style per theme, one module per style under shared/art/ (shared pieces in
// art/pieces.mjs). press and poster are ported from specimen sheets: press =
// halftone screens and contour lines in overprint; poster = halftone gradient,
// grid warp and registration marks. dusk = a children's crayon drawing in warm
// wax, drawn in layers (artLayers() hands the layers to a parallax scene).
//
// Safety contract: the output has no script, no foreignObject, no href and no
// external url(); the only colours interpolated are #rrggbb tokens checked by
// assertHex; the seed text is only ever hashed, never written out. The root
// carries the SVG namespace (a name, not a reference) so the string also works
// in <img>, data: URIs, CSS backgrounds, canvas and as a saved .svg file.
// Ids are unique per argument set: inlining the exact same call twice on one
// page duplicates its ids (harmless, identical defs), so vary the seed if a
// page shows one title twice and you need distinct ids.
import { loadTheme, ThemeError } from './theme.mjs';
import { assertHex, seedFrom, mulberry32, f, grain } from './art/pieces.mjs';
import { dusk } from './art/dusk.mjs';
import { press } from './art/press.mjs';
import { poster } from './art/poster.mjs';
import { paper } from './art/paper.mjs';
import { ink } from './art/ink.mjs';
import { blueprint } from './art/blueprint.mjs';
import { mono } from './art/mono.mjs';
import { brief } from './art/brief.mjs';
import { editorial } from './art/editorial.mjs';
import { depot } from './art/depot.mjs';
import { exposure } from './art/exposure.mjs';
import { copper } from './art/copper.mjs';

export { ThemeError, assertHex, seedFrom };

// paper = ruled sheet and folds; ink = brush washes; blueprint = drafting grid and dimensions; mono = dot-matrix
// raster; brief = memo tabs and rules; editorial = column rules and a fleuron; depot = a split-flap board, one row
// caught mid-swap; exposure = a long-exposure light trace across an empty field; copper = three folded sheets of
// copper under one raking light, patina stippled in from the edges (flat: the layers moment knows only dusk's roles).
const GENERATORS = { dusk, press, poster, paper, ink, blueprint, mono, brief, editorial, depot, exposure, copper };

// Theme name -> style: one per shipped theme. A theme file added later without its own style falls back to press,
// whose print look reads well in any palette.
export const ART_STYLES = Object.freeze(Object.fromEntries(Object.keys(GENERATORS).map((k) => [k, k])));
const FALLBACK_STYLE = 'press';
const MODES = ['light', 'dark'];
const MIN_SIZE = 16;
const MAX_SIZE = 8192;
const XMLNS = 'http://www.w3.org/2000/svg';

function size(name, value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a finite number, got ${typeof value === 'number' ? String(value) : JSON.stringify(value) ?? String(value)}`);
  }
  if (value < MIN_SIZE || value > MAX_SIZE) {
    throw new RangeError(`${name} must be between ${MIN_SIZE} and ${MAX_SIZE}, got ${String(value)}`);
  }
  return value;
}

// The themes whose generator draws in layers (far to near) and so can feed artLayers() to a parallax scene. Any other
// theme gives artLayers() one layer, its flat drawing.
export const LAYERED_ART = Object.freeze(['dusk']);

// The shared set-up of artSvg and artLayers: validated arguments, the generator's result and the grain.
function draw({ theme, seed, width, height, mode = 'dark' } = {}) {
  const tokens = loadTheme(theme);
  if (!MODES.includes(mode)) throw new TypeError(`mode must be one of ${MODES.join(', ')}, got ${JSON.stringify(mode)}`);
  const W = size('width', width);
  const H = size('height', height);
  const seedInt = seedFrom(seed);
  const style = Object.hasOwn(ART_STYLES, theme) ? ART_STYLES[theme] : FALLBACK_STYLE;
  const c = Object.fromEntries(Object.entries(tokens[mode]).map(([k, v]) => [k, assertHex(v, k)]));
  // ids: a letter, then a hash of every argument, so two different pieces on
  // one page never share an id (identical pieces have identical defs anyway).
  const prefix = `a${seedFrom(`${style}|${theme}|${mode}|${W}x${H}|${seed}`).toString(36)}-`;
  const ctx = {
    W, H, S: Math.min(W, H), L: Math.max(W, H), c, mode, seedInt,
    r: mulberry32(seedInt), blend: mode === 'light' ? 'multiply' : 'screen',
    id: (name) => prefix + name,
    // seq ramps run page -> contrast in both modes, so mirror them to keep
    // "tone(n)" meaning the same hue family: dark seqN is light seq(7-N).
    tone: (n) => assertHex(c[`seq${mode === 'dark' ? n : 7 - n}`], `tone(${n})`),
  };
  const art = GENERATORS[style](ctx);
  return { art, g: grain(ctx, art.grain), style, W, H };
}

const root = ({ style, W, H }, extra = '') => `<svg xmlns="${XMLNS}" viewBox="0 0 ${f(W)} ${f(H)}" width="${f(W)}" height="${f(H)}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" data-art="${style}"${extra} style="isolation:isolate">`;

// mode defaults to 'dark': the dusk and poster specimens are dark-first.
export function artSvg(args) {
  const d = draw(args);
  const { art, g } = d;
  return `${root(d)}<defs>${art.defs}${g.defs}</defs>${art.body}${g.layer}</svg>`;
}

// The same drawing as one standalone <svg> per layer, far to near, for a scene that moves them at different speeds.
// Same viewBox, size and crop as artSvg; the first layer holds the ground, and the defs and bodies of the set joined in
// order are the flat drawing's without its grain. The grain is left out on purpose: it blends (soft-light) with what is
// under it, and every layer's root is its own isolated group, so on its own layer it has nothing to blend with and paints
// as flat grey noise over the picture. The page ground and the tooth layer carry the texture. A style without layers gives
// [artSvg(args)], grain included.
export function artLayers(args) {
  const d = draw(args);
  const { art, g } = d;
  if (!art.layers) return [`${root(d)}<defs>${art.defs}${g.defs}</defs>${art.body}${g.layer}</svg>`];
  return art.layers.map((l, i) => `${root(d, ` data-art-layer="${i}"`)}<defs>${l.defs}</defs>${l.body}</svg>`);
}
