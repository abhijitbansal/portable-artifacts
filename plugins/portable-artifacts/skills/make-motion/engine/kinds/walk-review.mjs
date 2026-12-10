// What the review says about a walk shot (the kind's `review` hook; creative advice, never mechanical): page text too
// small at its stop (with the take's own resolution named when it stopped the push), a step whose action leaves the frame,
// a take step the shot jumps across, a stop that has no room to move or cannot land, a title on a frame that draws none, and
// (in bleed) a take cropped to fill the frame. It reads the same setup the expansion
// does (walk-layout.mjs walkSetup) from the prepared take, so it says nothing without one. Pure and DOM-free.
import { pointThroughCamera } from '../graph/camera.mjs';
import { unitOf } from '../units.mjs';
import { walkSetup } from './walk-layout.mjs';
import { walkCamera } from './walk-camera.mjs';

const READABLE_PX = 26; // page text at 1080 px of canvas height reads at this size or more
const REFERENCE_HEIGHT = 1080;
const RESOLUTION_SLACK = 1.01; // a push within 1% of the take's pixels is not reported
const SAMPLE_SECONDS = 0.1; // the camera is looked at this often over a step's action

const number = (n) => Number(n.toFixed(1));
const stopNumber = (s) => s.index + 1;

// Has the take's own resolution stopped this stop's push short of what its box asked for?
const isCapped = (s) => Number.isFinite(s.cap) && s.wanted > s.cap * RESOLUTION_SLACK;

// Page text of a known size that shows under READABLE_PX at its step stop. Where the take's pixels also stopped the push, the
// message says so and points at the lift (the spot in a look that draws one, studio): pushing closer would only soften the frame. A stop whose text size is unknown
// gets no finding, capped or not: there is no standalone "wants Nx" finding (it fired at every stop of a high-resolution take).
function textFindings(shot, setup, canvas) {
  const [, , iw] = setup.geo.image;
  return setup.planned.stops.filter((s) => s.id !== undefined && !s.dropped).flatMap((s) => {
    const textPx = setup.data.steps.find((t) => t.id === s.id)?.textPx;
    if (!Number.isFinite(textPx)) return [];
    const shown = textPx * (iw / setup.geo.viewport.width) * s.zoom * (REFERENCE_HEIGHT / canvas.h);
    if (shown >= READABLE_PX) return [];
    const raise = setup.look.spot === undefined ? 'lift it' : 'spot it'; // a look that draws a spot (studio, which refuses lifts) says spot
    const advice = isCapped(s) ? `the take's own resolution stops the push at ${number(s.cap)}x; ${raise} instead` : `push closer or ${raise}`;
    const path = s.auto === true ? `steps[${shot.steps.findIndex((r) => r.id === s.id)}]` : `stops[${s.index}]`; // an auto stop is not in the spec
    return [{ path, at: s.land, message: `step "${s.id}": page text of ${textPx} px shows at ${number(shown)} px at its stop; ${advice}` }];
  });
}

const inside = ([x, y], canvas) => x >= 0 && y >= 0 && x <= canvas.w && y <= canvas.h;

// A step whose box centre, or whose pointer at its act, is outside the camera's view while it runs.
function leaveFindings(shot, setup, ctx) {
  const camera = walkCamera(ctx, setup.planned);
  const shown = (point, t) => inside(pointThroughCamera(point, camera(t), ctx.canvas), ctx.canvas);
  return shot.steps.flatMap(({ id }, i) => {
    const box = setup.geo.stepBoxes.get(id);
    const take = setup.data.steps.find((t) => t.id === id);
    const step = setup.plan.steps[i];
    if (!box || !take) return [];
    const centre = [box[0] + box[2] / 2, box[1] + box[3] / 2];
    const times = Array.from({ length: Math.floor((step.end - step.start) / SAMPLE_SECONDS) + 1 }, (_, k) => step.start + k * SAMPLE_SECONDS);
    const seen = [...times, step.end].every((t) => shown(centre, t)) && shown(setup.geo.mapPoint(take.pointer), step.act);
    return seen ? [] : [{ path: `steps[${i}]`, at: step.start, message: `step "${id}"'s action leaves the frame` }];
  });
}

// A take step between the shot's first and last that the shot does not play.
function jumpFindings(shot, data) {
  const played = new Set(shot.steps.map((s) => s.id));
  const order = shot.steps.map((s) => data.steps.findIndex((t) => t.id === s.id)).filter((k) => k >= 0);
  if (order.length === 0) return [];
  return data.steps.slice(Math.min(...order) + 1, Math.max(...order)).filter((t) => !played.has(t.id))
    .map((t) => ({ path: 'steps', at: 0, message: `take step "${t.id}" is not in this shot's steps: the film jumps across it` }));
}

// A stop that moves nothing, and one that cannot land before the next starts moving.
const stopFindings = (setup) => setup.planned.stops.flatMap((s) => {
  const path = `stops[${s.index}]`;
  if (s.flagged) return [{ path, at: s.land, message: `stop ${stopNumber(s)} has no room to move` }];
  if (s.dropped) return [{ path, at: s.start, message: `stop ${stopNumber(s)} cannot land before stop ${stopNumber(s) + 1} starts moving, so it is dropped: give the stops more time apart, or remove one` }];
  return [];
});

const ASPECT_SLACK = 0.01; // a take within 1% of the film's shape is not reported

// In bleed, a take of another shape than the canvas is cut at its bottom (or its sides): the share of that side out of frame.
function cropFindings(setup, canvas) {
  const { frame, image, viewport } = setup.geo;
  if (frame !== 'bleed' || Math.abs(viewport.width / viewport.height / (canvas.w / canvas.h) - 1) <= ASPECT_SLACK) return [];
  const tall = image[3] > canvas.h;
  const lost = Math.round((1 - (tall ? canvas.h / image[3] : canvas.w / image[2])) * 100);
  return [{ path: 'frame', at: 0, message: `the take is ${viewport.width}x${viewport.height} page px, not the film's shape: frame "bleed" fills the frame from the take's top, so ${lost}% of its ${tall ? 'height' : 'width'} is out of frame` }];
}

// A `title` on a bleed or none frame: neither has a title row, so the title is never drawn (walk-layout.mjs).
function titleFindings(shot, setup) {
  const { frame } = setup.geo;
  if (shot.title === undefined || !['bleed', 'none'].includes(frame)) return [];
  return [{ path: 'title', at: 0, message: `a ${frame} frame has no title row, so the title is not drawn; use frame "browser" or "window", or remove it` }];
}

/** The findings of walk shot `shot` for review ctx `ctx` ({ look, canvas, timing, at, prepared, mode, viralInsets }): [{ path, at, message }]. */
export function walkReview(shot, ctx) {
  if (!ctx.prepared || !ctx.look?.kinds?.walk) return [];
  const full = { ...ctx, unit: unitOf(ctx.canvas), captions: false };
  const setup = walkSetup(shot, full);
  return [...cropFindings(setup, ctx.canvas), ...titleFindings(shot, setup), ...textFindings(shot, setup, ctx.canvas), ...leaveFindings(shot, setup, full), ...jumpFindings(shot, ctx.prepared), ...stopFindings(setup)];
}
