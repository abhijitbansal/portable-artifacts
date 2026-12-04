// The studio walk camera's rules (a look whose walk data has `timing`): the look's own move, establish, result-hold and glide
// seconds, which steps get a push, and what each push does after its step (glide to the next push, pull back to the whole picture,
// or rest). walkPlan reads the Camera this builds to time the steps (walk-time.mjs) and studioStops draws its keys
// (walk-camera.mjs). Without `timing` there is no camera, and the walk behaves as it always has. Pure and DOM-free.
import { cutEnd } from './camera.mjs';
import { MOVE_SECONDS, RESULT_HOLD, STEP_PREFIX } from './walk-time.mjs';

/** The seconds a look that names none gets; `glideWithin` 0 never glides; `minRest` 0 pulls back however short the rest. */
export const DEFAULT_TIMING = Object.freeze({ move: MOVE_SECONDS, establish: 2, resultHold: RESULT_HOLD, glideWithin: 0, minRest: 0 });

/** The look's camera seconds: DEFAULT_TIMING with `data.timing` laid over it. */
export const walkTiming = (data) => ({ ...DEFAULT_TIMING, ...data?.timing });

/** Does a take step carry what a push needs: a box and a pointer, and not a scroll. */
export const isEligible = (take) => Boolean(take.box && take.pointer) && take.do !== 'scroll';

/**
 * What each named step stop is followed by: Map<stepId, 'whole' | 'glide' | null>. `'whole'` when a whole stop comes next,
 * `'glide'` when another step stop comes next, null when it is the last stop.
 */
export function namedRoles(stops = []) {
  const roles = new Map();
  stops.forEach((stop, i) => {
    if (stop.to === 'whole') return;
    const next = stops[i + 1];
    roles.set(stop.to.slice(STEP_PREFIX.length), next === undefined ? null : next.to === 'whole' ? 'whole' : 'glide');
  });
  return roles;
}

/**
 * The studio camera of `shot`, or null for a look without `data.timing`: { timing, from, auto, roles, eligible, scrolls }.
 * `timing` is the shot's own ({ index, duration, ... }, for the incoming cut), `prepared` the take, `data` the look's walk data.
 * `from` is the second the camera may first set off, `auto` that the camera makes its own stops (no `stops` given and the look
 * says so), `roles` the named stops' roles (when not auto), `eligible` the ids of the take steps a push may go to and `scrolls`
 * those that scroll.
 */
export function studioCamera(shot, timing, prepared, data) {
  if (data?.timing === undefined) return null;
  const T = walkTiming(data);
  const auto = shot.stops === undefined && data.autoStops === true;
  const eligible = new Set(prepared.steps.filter(isEligible).map((s) => s.id));
  // a step stop on a step with no push is not a stop the camera meets: roles follow the ones it does
  const met = (shot.stops ?? []).filter((stop) => stop.to === 'whole' || eligible.has(stop.to.slice(STEP_PREFIX.length)));
  return {
    timing: T,
    from: cutEnd(shot, timing) + T.establish,
    auto,
    roles: auto ? new Map() : namedRoles(met),
    eligible,
    scrolls: new Set(prepared.steps.filter((s) => s.do === 'scroll').map((s) => s.id)),
  };
}
