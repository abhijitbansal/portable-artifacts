// depot: a split-flap board seen close, drawn as rows of flaps, by the antialgorithm seed method.
//   method  a mechanical board: hinged flap cards in rows     move  swap: one row changes as you look
//   marks   hinge lines and axle pins, flap edges in perspective, the shadow a falling flap throws on the half below
// Each cell is a tile cut across its middle by a hinge: the lower half is shaded, the upper half takes the light. A cell
// shows the fragment of a stroke on each half (a bar, an arch, a slash, a square) and never a whole character: the two
// halves are of different kinds, so they cannot close into a letter, a bar or an O. Most of the board stands still. One
// row is caught in the middle of a swap: a run of cells whose flaps are turning, the first nearly landed, the last only
// just lifting, each drawn as a foreshortened card hung on its hinge with its shadow on the half below. Also on the board:
// a row of cells in the route colour, now and then a cell in the alert colour, and some blank flaps.
// Light is the sign on the wall (navy flaps, sign-yellow strokes); dark is the same board at night (deep-blue flaps on a
// lighter blue wall, lit yellow strokes). Tokens only, no gradients, no text, no round objects. The cell count is capped
// (a long thin canvas gets fewer, larger cells), so the drawing stays small at any aspect ratio.
import { f, op } from './pieces.mjs';

const CELL_ASPECT = 1.4; // flap card height : width
const BUDGET = 200; // cells that touch the canvas, at most
const SHADE = '.26'; // opacity of the shade on every lower half
const CAST = '.55'; // opacity of the shadow a turning flap throws
const ANCHORS = [0.28, 0.5, 0.72]; // where a bar stands across a card, as a share of its width
const KINDS = 5;

const rect = (x, y, w, h) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;
const quad = (pts) => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}z`;

// The fragment of one half of a character: a stroke cut by the hinge or by the card's edge. `up` is the upper half, whose
// hinge is its bottom edge; the lower half is the same shapes turned over. (x0, y0) is the half's top-left, (w, h) its size.
function fragment(kind, up, x0, y0, w, h, anchor, mw) {
  const hinge = up ? y0 + h : y0;
  const outer = up ? y0 : y0 + h;
  const at = (t) => outer + (up ? h : -h) * t; // t = 0 at the outer edge, 1 at the hinge
  const x = x0 + w * ANCHORS[anchor];
  switch (kind) {
    case 0: return `M${f(x)} ${f(at(0.18))}V${f(hinge)}`; // a bar that runs into the hinge
    case 1: return `M${f(x0 + w * 0.2)} ${f(at(0.32))}h${f(w * 0.6)}`; // a bar across, near the outer edge
    case 2: return `M${f(x0 + w * 0.16)} ${f(at(0.78))}h${f(w * 0.36)}`; // a short stub, off to one side, near the hinge
    case 3: return `M${f(x0 + w * (up ? 0.18 : 0.82))} ${f(at(0.2))}L${f(x0 + w * (up ? 0.82 : 0.18))} ${f(hinge)}`; // a slash into the hinge
    default: return `M${f(x - mw / 2)} ${f(at(0.55))}h${f(mw)}`; // a square dot
  }
}

// What one cell shows: a kind and an anchor for each half. The lower kind is never the upper kind. Some halves stay blank.
function glyph(r) {
  const up = Math.floor(r() * KINDS);
  const low = (up + 1 + Math.floor(r() * (KINDS - 1))) % KINDS;
  const au = Math.floor(r() * 3);
  const al = Math.floor(r() * 3);
  const roll = r(); // a tenth of the flaps are blank, a tenth show only the upper half, a tenth only the lower
  return { up, low, au, al, hasUp: roll >= 0.1 && !(roll >= 0.22 && roll < 0.34), hasLow: roll >= 0.22 };
}

export function depot(ctx) {
  const { r, c, W, H } = ctx;
  const dark = ctx.mode === 'dark';
  // what each token plays: the wall, the flap, the flap turning toward the light, the stroke on a flap
  const ground = dark ? c.surface2 : c.page;
  const tile = dark ? c.page : c.text;
  const lift = dark ? c.surface3 : c.text3;
  const mark = dark ? c.accent : c.page;

  // the grid: cells about a tenth of the picture across, grown until the ones that touch the canvas fit the budget
  const Q = Math.sqrt(W * H);
  let cw = Q * (0.085 + r() * 0.03);
  const touching = (w) => (Math.ceil(W / w) + 1) * (Math.ceil(H / (w * CELL_ASPECT)) + 1);
  while (touching(cw) > BUDGET) cw *= 1.08;
  const ch = cw * CELL_ASPECT;
  const tw = cw - Math.max(0.8, cw * 0.07);
  const th = ch - Math.max(0.8, ch * 0.05);
  const hh = th / 2;
  const mw = Math.max(0.6, tw * 0.17);
  const hw = Math.max(0.7, th * 0.018);
  const pinW = Math.max(1, tw * 0.07);
  const pinH = Math.max(1.4, th * 0.07);
  const ox = -r() * cw * 0.9;
  const oy = -r() * ch * 0.7;
  const cols = Math.ceil((W - ox) / cw);
  const rows = Math.ceil((H - oy) / ch);

  // the row caught mid-swap is the one nearest a seeded height; the route row is another; the swap runs one way or the other
  const target = H * (0.34 + r() * 0.32);
  let swapRow = 0;
  for (let j = 1; j < rows; j++) if (Math.abs(oy + j * ch + th / 2 - target) < Math.abs(oy + swapRow * ch + th / 2 - target)) swapRow = j;
  const routeRow = rows > 1 ? (swapRow + 1 + Math.floor(r() * (rows - 1))) % rows : -1;
  const visibleCols = Math.min(cols, Math.ceil(W / cw));
  const span = Math.min(visibleCols, 5 + Math.floor(r() * 3));
  const first = Math.floor(-ox / cw) + Math.floor(r() * (visibleCols - span + 1));
  const leftToRight = r() < 0.5;

  const tiles = [];
  const routeTiles = [];
  const alertTiles = [];
  const shade = [];
  const hinges = [];
  const pins = [];
  const strokes = [];
  const strokesOnColour = [];
  const swapped = [];

  const stroke = (list, g, x, y, upper, lower) => {
    if (upper && g.hasUp) list.push(fragment(g.up, true, x, y, tw, hh, g.au, mw));
    if (lower && g.hasLow) list.push(fragment(g.low, false, x, y + hh, tw, hh, g.al, mw));
  };

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const x = ox + i * cw;
      const y = oy + j * ch;
      if (x + tw < 0 || y + th < 0 || x > W || y > H) continue;
      const g = glyph(r);
      const alert = r() < 0.025;
      const hy = y + hh;
      (j === routeRow ? routeTiles : alert ? alertTiles : tiles).push(rect(x, y, tw, th));
      shade.push(rect(x, hy, tw, hh));
      hinges.push(`M${f(x)} ${f(hy)}h${f(tw)}`);
      pins.push(rect(x, hy - pinH / 2, pinW, pinH), rect(x + tw - pinW, hy - pinH / 2, pinW, pinH));
      const list = j === routeRow || alert ? strokesOnColour : strokes;
      if (j !== swapRow || i < first || i >= first + span) {
        stroke(list, g, x, y, true, true);
        continue;
      }
      // in the swap: the new character's upper half and the old one's lower half stand still behind the turning flap, which
      // is the old upper half falling (before the half turn) or the new lower half landing (after it)
      const old = glyph(r);
      stroke(list, g, x, y, true, false);
      stroke(list, old, x, y, false, true);
      const n = leftToRight ? i - first : span - 1 - (i - first);
      const turn = Math.PI * (1 - (n + 0.5) / span) + (r() - 0.5) * 0.12;
      const sy = Math.max(0.07, Math.abs(Math.cos(turn)));
      const falling = Math.cos(turn) > 0;
      const edge = falling ? hy - hh * sy : hy + hh * sy;
      const grow = tw * 0.04 * Math.sin(turn);
      const castTop = falling ? hy : edge;
      const castBottom = Math.min(y + th, castTop + (falling ? hh * 0.3 * sy + hh * 0.06 : hh * 0.22));
      // the flap's own marks, in a frame whose origin is the left end of its hinge, so they can be scaled from the hinge
      const onFlap = falling ? old : g;
      const piece = falling ? (onFlap.hasUp ? fragment(onFlap.up, true, 0, -hh, tw, hh, onFlap.au, mw) : '') : (onFlap.hasLow ? fragment(onFlap.low, false, 0, 0, tw, hh, onFlap.al, mw) : '');
      swapped.push(
        `<path d="${quad([[x, castTop], [x + tw, castTop], [x + tw, castBottom], [x, castBottom]])}" fill="${c.shadow}" opacity="${CAST}"/>`
        + `<path d="${quad([[x, hy], [x + tw, hy], [x + tw + grow, edge], [x - grow, edge]])}" fill="${lift}"/>`
        + `<path d="M${f(x - grow)} ${f(edge)}H${f(x + tw + grow)}" fill="none" stroke="${mark}" stroke-width="${f(hw * 2)}"/>` // the lit lip of the free edge
        + (piece ? `<g transform="translate(${f(x)} ${f(hy)}) scale(1 ${op(sy)})"><path d="${piece}" fill="none" stroke="${mark}" stroke-width="${f(mw)}"/></g>` : ''),
      );
    }
  }

  const path = (d, attrs) => (d.length ? `<path d="${d.join('')}" ${attrs}/>` : '');
  const body = `<rect width="${f(W)}" height="${f(H)}" fill="${ground}"/>`
    + path(tiles, `fill="${tile}"`) + path(routeTiles, `fill="${c.accent}"`) + path(alertTiles, `fill="${c.bad}"`)
    + path(shade, `fill="${c.shadow}" opacity="${SHADE}"`)
    + path(hinges, `fill="none" stroke="${ground}" stroke-width="${f(hw)}"`) + path(pins, `fill="${ground}"`)
    + `<g fill="none">${path(strokes, `stroke="${mark}" stroke-width="${f(mw)}"`)}${path(strokesOnColour, `stroke="${c.page}" stroke-width="${f(mw)}"`)}</g>`
    + swapped.join('');
  return { defs: '', body, grain: 0.1 };
}
