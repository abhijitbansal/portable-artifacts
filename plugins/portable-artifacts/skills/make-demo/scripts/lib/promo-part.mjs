// A step's box as the enlarged part of its frame, and the note for page text that would show too small. Pure numbers: no frame is opened.
// The sizes are measured (phase 5 plan, Task 1): the smallest part width, in CSS px of the page, with no "stops at its own resolution" finding in
// keynote and desk; the width and the height in canvas px a part is shown at (PART_SHOWN_PX and PART_SHOWN_H), the smaller of the two looks; and the widest part (a 0.5 x 0.004 region exits 1 in
// keynote at 16:9, 0.5 x 0.02 renders). The viewport is the take's own, so a part is a fraction of its frame.

export const PART_MIN_CSS = { '9:16': 320, '16:9': 480 };
export const PART_SHOWN_PX = { '9:16': 888, '16:9': 1380 };
export const PART_SHOWN_H = { '9:16': 1100, '16:9': 600 };
export const PART_ASPECT_MAX = 4;
export const TEXT_MIN_PX = 26;

const MIN_VISIBLE = 0.5; // a box with less than this share of its area on screen is skipped
const UNITS = 1e4; // fractions are written to 4 places; the arithmetic is on whole units so a sum never passes 1

const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/** The box cut to the viewport, or null when what is left is under half its area. */
function visible(box, { width, height }) {
  const left = Math.max(box.x, 0);
  const top = Math.max(box.y, 0);
  const w = Math.min(box.x + box.width, width) - left;
  const h = Math.min(box.y + box.height, height) - top;
  if (w <= 0 || h <= 0 || w * h < MIN_VISIBLE * box.width * box.height) return null;
  return { left, top, w, h };
}

/** The size in CSS px: grown to the minimum width with the aspect kept, then taller until the aspect cap holds, never past the viewport. */
function sizeOf({ w, h }, { width, height }, min) {
  const grow = Math.max(1, min / w);
  let outW = Math.min(w * grow, width);
  let outH = Math.min(h * grow, height);
  if (outW / outH > PART_ASPECT_MAX) outH = Math.min(outW / PART_ASPECT_MAX, height);
  if (outW / outH > PART_ASPECT_MAX) outW = outH * PART_ASPECT_MAX;
  return { w: outW, h: outH };
}

/**
 * [x, y, w, h] as fractions of the frame (4 places, each in 0..1, x + w and y + h at most 1), or null. `box` is { x, y, width, height } in CSS px
 * and `viewport` { width, height }; null when under half of the box is on screen. The box is cut to the viewport, grown about its centre, and
 * shifted back inside.
 */
export function partOf(box, viewport, format) {
  const min = PART_MIN_CSS[format];
  if (min === undefined) throw new RangeError(`no part size for format ${format}`);
  const seen = visible(box, viewport);
  if (seen === null) return null;
  const size = sizeOf(seen, viewport, min);
  let wi = clamp(Math.round((size.w / viewport.width) * UNITS), 1, UNITS);
  let hi = clamp(Math.round((size.h / viewport.height) * UNITS), 1, UNITS);
  hi = clamp(Math.max(hi, Math.ceil((wi * viewport.width) / (PART_ASPECT_MAX * viewport.height))), 1, UNITS);
  wi = Math.min(wi, Math.floor((hi * viewport.height * PART_ASPECT_MAX) / viewport.width));
  const xi = clamp(Math.round(((seen.left + seen.w / 2 - size.w / 2) / viewport.width) * UNITS), 0, UNITS - wi);
  const yi = clamp(Math.round(((seen.top + seen.h / 2 - size.h / 2) / viewport.height) * UNITS), 0, UNITS - hi);
  return [xi / UNITS, yi / UNITS, wi / UNITS, hi / UNITS];
}

/** The note for a step whose page text would show under TEXT_MIN_PX in `part` at 1080 (its text scales by the smaller of the width and the height it is shown at), or null (also when the take has no `textPx` for it). */
export function textNote(step, part, viewport, format) {
  if (step.textPx === null || step.textPx === undefined) return null;
  const scale = Math.min(PART_SHOWN_PX[format] / (part[2] * viewport.width), PART_SHOWN_H[format] / (part[3] * viewport.height));
  const shown = step.textPx * scale;
  if (shown >= TEXT_MIN_PX) return null;
  return `step ${step.id}: page text shows at about ${Math.round(shown)} px, under ${TEXT_MIN_PX}; pick a step with larger text or leave it out`;
}
