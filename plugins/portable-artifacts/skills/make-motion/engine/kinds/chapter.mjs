// The chapter card (studio's statement, look.kinds.statement.chapter): the line is set small, centred, whole from frame 0,
// and the camera pushes in on it until its ink spans `span` of the width at `push` of the shot. An accent wash sweeps
// left to right over each emphasised run from `wash.from` of the shot, and an optional mono kicker sits above. No devices.
// Pure and DOM-free.
import { node } from '../graph/node.mjs';
import { track } from '../time/track.mjs';
import { layoutText } from '../text/layout.mjs';
import { BAND_HEIGHT } from '../devices/highlight.mjs';
import { CAP_HEIGHT, sizeAt, fontFor, heroId, fieldNode, runInk, setCase, cutReveal } from './shared.mjs';
import { emphasisRuns, bandBox } from './highlighter.mjs';
import { wordTimes } from './words.mjs';

const HALF = 2;
const KICKER = Object.freeze({ step: 1, gap: 28 }); // units above the cap line
const PUSH_EASE = 'inOutCubic';
const WASH_EASE = 'outCubic';

/** The zoom that makes `inkWidth` span `data.span` of the canvas width: never under 1, never over data.maxZoom. */
export const chapterZoom = (inkWidth, canvasW, data) => Math.min(data.maxZoom, Math.max(1, (data.span * canvasW) / inkWidth));

/** The widest line's ink in px: `runInk` over each line's first to last word. */
export function blockInkWidth(layout, font, measure) {
  return Math.max(...layout.lines.map((line) => {
    const ink = runInk(line, font, measure);
    return ink.right - ink.left;
  }));
}

/** The wash's reveal: 0 until `wash.from * duration`, then 1 `wash.dur` later. */
export const washTrack = (duration, wash) => {
  const at = wash.from * duration;
  return track([{ t: 0, v: 0 }, { t: at, v: 0 }, { t: at + wash.dur, v: 1, ease: WASH_EASE }]);
};

// The ink of a layout set at (0, 0): [left, top, width, height], first line's ink top to last line's ink bottom.
function inkBox(layout, font, measure) {
  const inks = layout.lines.map((line) => runInk(line, font, measure));
  const left = Math.min(...inks.map((i) => i.left)), right = Math.max(...inks.map((i) => i.right));
  const top = layout.lines[0].y - inks[0].up, bottom = layout.lines.at(-1).y + inks.at(-1).down;
  return [left, top, right - left, bottom - top];
}

// The kicker above the line: label face, step 1, ink2, centred on the canvas, KICKER.gap units above the cap line.
function kickerNode(shot, ctx, at) {
  const { look, unit, measure, canvas } = ctx;
  const font = fontFor(look, 'label', sizeAt(look, KICKER.step, unit), unit);
  const layout = layoutText({ text: setCase(look, 'label', shot.kicker), font, maxWidth: canvas.w, align: 'center', measure });
  const capLine = at.y + at.layout.lines[0].y - CAP_HEIGHT * at.font.size;
  const y = capLine - KICKER.gap * unit - layout.lines[0].y;
  return node('text', `${shot.id}.kicker`, { x: 0, y, layout, font, fill: look.palette.ink2, role: 'kicker', furniture: true }); // a label: the review's size and hero rules leave it out
}

// A wash over one emphasised run: a rectangle path over the run's band, revealed left to right.
function washNode(shot, k, placed, run, ctx, data) {
  const [x, y, w, h] = bandBox(placed, run.line, run, ctx.measure);
  const band = h * BAND_HEIGHT, top = y + h / HALF - band / HALF;
  const d = `M${x} ${top}H${x + w}V${top + band}H${x}Z`;
  const { look, timing } = ctx;
  return node('path', `${shot.id}.wash${k}`, { d, fill: look.palette.accent, opacity: data.wash.alpha, under: true }, { tracks: { reveal: washTrack(timing.duration, data.wash) } });
}

/**
 * The chapter card of a statement: { nodes, camera, boxes, hero, background }. `text` is the statement's plain text
 * (statement.mjs sourceText).
 */
export function expandChapter(shot, ctx, text) {
  const { look, unit, timing, canvas, measure } = ctx;
  const data = look.kinds.statement.chapter;
  const font = fontFor(look, 'display', sizeAt(look, data.step, unit), unit);
  const layout = layoutText({ text, font, maxWidth: data.span * canvas.w, align: 'center', measure, optical: true });
  const [left, top, w, h] = inkBox(layout, font, measure);
  const placed = { x: canvas.w / HALF - left - w / HALF, y: canvas.h / HALF - top - h / HALF, layout, font };
  const hero = heroId(shot, 'text');
  const words = layout.lines.flatMap((line) => line.words).sort((a, b) => a.index - b.index);
  const times = wordTimes(words.map((word) => word.text), timing, cutReveal(shot, ctx));
  const washes = emphasisRuns(layout, times, timing).map((run, k) => washNode(shot, k, placed, run, ctx, data));
  const line = node('text', hero, { x: placed.x, y: placed.y, layout, font, fill: look.palette.ink, role: 'hero' });
  const zoom = chapterZoom(w, canvas.w, data);
  return {
    nodes: [fieldNode(shot, ctx), ...(shot.kicker === undefined ? [] : [kickerNode(shot, ctx, placed)]), ...washes, line],
    camera: [[{ t: 0, x: 0, y: 0, zoom: 1 }, { t: data.push * timing.duration, x: 0, y: 0, zoom, ease: PUSH_EASE }]],
    boxes: { text: [placed.x + left, placed.y + top, w, h] },
    hero,
    background: look.palette.paper,
  };
}
