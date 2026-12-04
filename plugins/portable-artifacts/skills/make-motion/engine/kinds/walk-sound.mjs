// What a walk shot gives the sound plan (the kind's `stepEvents` hook, read by scripts/v2/sound/events.mjs): a click at the
// act of each step the take did by clicking, a hover at the act of each hover, and a move at the start of each camera move
// of more than MOVE_ZOOM zoom. Times are shot seconds, sorted. It reads the same setup the expansion does, so it says
// nothing without the prepared take. Pure.
import { unitOf } from '../units.mjs';
import { walkSetup } from './walk-layout.mjs';

// A camera move changing the zoom by more than this is heard (a swoosh). Orchestrator ruling, 2026-12-04: not the spec's 0.4. Studio's
// context width (0.69) caps every push at 1/0.69 = 1.45x, so a push or a pull there is 0.3 to 0.45 zoom and 0.4 would never fire;
// a glide from push to push changes the zoom by much less.
export const MOVE_ZOOM = 0.3;
const ACTS = Object.freeze({ click: 'click', hover: 'hover' }); // the take step's `do` -> the step event it sends

// The camera moves: a stop that moves, landing more than MOVE_ZOOM from the zoom before it (a stop that moves nothing keeps the zoom).
function moveEvents(stops) {
  let previous = 1;
  return stops.flatMap((stop) => {
    const from = previous;
    previous = stop.zoom;
    return !stop.noRoom && Math.abs(stop.zoom - from) > MOVE_ZOOM ? [{ t: stop.start, step: 'move' }] : [];
  });
}

/** The step events of walk shot `shot` for ctx `{ look, mode, timing, at, canvas, viralInsets, prepared }`: [{ t, step }], sorted by t. */
export function walkStepEvents(shot, ctx) {
  if (!Array.isArray(ctx.prepared?.steps)) return [];
  const setup = walkSetup(shot, { ...ctx, unit: unitOf(ctx.canvas), captions: false });
  const taken = new Map(ctx.prepared.steps.map((s) => [s.id, s]));
  const acts = shot.steps.flatMap(({ id }, i) => {
    const step = ACTS[taken.get(id)?.do];
    return step !== undefined && setup.plan.steps[i] ? [{ t: setup.plan.steps[i].act, step }] : [];
  });
  return [...acts, ...moveEvents(setup.planned.stops)].sort((a, b) => a.t - b.t);
}
