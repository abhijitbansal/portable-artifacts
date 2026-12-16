// The walk shot's time: which frames of a take it plays, when each step starts, and the frame track the picture reads.
// A step plays on its sentence (or its `at`), at the take's real speed with idle stretches cut. Its last frame holds
// until the next step starts, and the next step waits for that hold. Everything is in shot seconds and in 0-based indexes
// into the take's frame names (scripts/v2/prepare/walk.mjs gives `data`). Pure and DOM-free.
import { track } from '../time/track.mjs';
import { anchorSeconds } from '../script/anchors.mjs';
import { scheduleSupers } from './supers-time.mjs';

/** A run of more than this many frames with one name is idle. */
export const IDLE_RUN = 15;
/** The frames of an idle run that are kept (the first ones). */
export const IDLE_KEEP = 6;
/** The frames before a step's act that are always kept: the cursor travels over them. */
export const GLIDE = 10;
/** The least seconds a step's last frame holds. */
export const HOLD_MIN = 0.5;
/** The seconds a lift takes to come up and to go back (0.4 s each). */
export const LIFT_MOVES = 0.8;
/** Seconds after a step's end that a lift without an `at` starts. */
export const LIFT_LEAD = 0.5;
/** The seconds a camera move takes. */
export const MOVE_SECONDS = 0.8;
/** The seconds the last step's result holds on its own stop before the camera goes to the whole picture. */
export const RESULT_HOLD = 1;
/** The least seconds the shot holds the whole picture before it ends, when its last stop is the whole picture. */
export const WHOLE_HOLD = 1.5;
/** The most seconds a step, stop or lift `at` may name (the validator), and how far past its natural length a shot may stretch. */
export const WALK_AT_MAX = 180;
/** The least seconds the last step's settled frame holds before the shot ends (the walk's result is its payoff). */
export const FINAL_HOLD = 2;
/** The prefix of a stop that goes to a step. */
export const STEP_PREFIX = 'step:';
const EPSILON = 1e-9;

const sentenceCount = (n) => `${n} sentence${n === 1 ? '' : 's'}`;
const stepCount = (n) => `${n} step${n === 1 ? '' : 's'}`;
const takeSteps = (data) => new Map(data.steps.map((s, i) => [s.id, { ...s, order: i }]));

/**
 * The indexes a step plays: startIndex..settledIndex, with each run of more than IDLE_RUN frames of one name cut to its
 * first IDLE_KEEP frames, but for the GLIDE frames before actIndex, which are always kept.
 */
export function keptFrames(data, step) {
  const kept = [];
  const glideFrom = step.actIndex - GLIDE;
  let first = step.startIndex;
  while (first <= step.settledIndex) {
    let last = first;
    while (last < step.settledIndex && data.names[last + 1] === data.names[first]) last += 1;
    const idle = last - first + 1 > IDLE_RUN;
    for (let k = first; k <= last; k += 1) {
      if (!idle || k - first < IDLE_KEEP || (k >= glideFrom && k < step.actIndex)) kept.push(k);
    }
    first = last + 1;
  }
  return kept;
}

// Whether a step's box has area and reaches into the viewport (layout cuts any other to nothing: no lift can be built on it).
const hasDrawnBox = (box, viewport) => box !== null && box.width > 0 && box.height > 0
  && box.x + box.width > 0 && box.x < viewport.width && box.y + box.height > 0 && box.y < viewport.height;

/**
 * What stops `shot`'s steps from being played on `data`, as { path, message } with the path from the shot: a step id the
 * take lacks, steps out of the take's order, a lift or a spot on a step the take has no box for (none, no area, or wholly off the page), and (for a shot with a say) some
 * steps without `at` while the sentence count is not the step count.
 */
export function walkProblems(shot, timing, data) {
  const byId = takeSteps(data);
  const problems = [];
  shot.steps.forEach((ref, i) => {
    const found = byId.get(ref.id);
    const before = i > 0 ? byId.get(shot.steps[i - 1].id) : undefined;
    if (found === undefined) {
      problems.push({ path: `steps[${i}].id`, message: `step "${ref.id}" is not a step of the take (it has: ${data.steps.map((s) => s.id).join(', ')})` });
    } else if (before !== undefined && found.order <= before.order) {
      problems.push({ path: `steps[${i}].id`, message: `step "${ref.id}" comes after "${before.id}" in the shot but before "${before.id}" in the take: steps follow the take's order` });
    }
  });
  (shot.lift ?? []).forEach((lift, i) => {
    if (byId.get(lift.step) !== undefined && !hasDrawnBox(byId.get(lift.step).box, data.viewport)) {
      problems.push({ path: `lift[${i}].step`, message: `lift on step ${lift.step}: the take has no box for it` });
    }
  });
  (shot.spot ?? []).forEach((spot, i) => {
    if (byId.get(spot.step) !== undefined && !hasDrawnBox(byId.get(spot.step).box, data.viewport)) {
      problems.push({ path: `spot[${i}].step`, message: `spot on step ${spot.step}: the take has no box for it` });
    }
  });
  (shot.supers ?? []).forEach((sup, i) => {
    if (sup.place === 'beside' && byId.get(sup.step) !== undefined && !hasDrawnBox(byId.get(sup.step).box, data.viewport)) {
      problems.push({ path: `supers[${i}].step`, message: `beside super on step ${sup.step}: the take has no box for it` });
    }
  });
  const sentences = timing.sentences?.length ?? 0;
  if (sentences > 0 && sentences !== shot.steps.length && shot.steps.some((s) => s.at === undefined)) {
    problems.push({ path: 'steps', message: `${stepCount(shot.steps.length)}, ${sentenceCount(sentences)}: give each step a sentence or an at` });
  }
  return problems;
}

// Shot seconds an anchor names. Not clamped to the shot: the shot stretches to its steps, so its length is not known yet.
const secondsOf = (ref, shot, timing) => Math.max(0, anchorSeconds(ref, {
  id: shot.id, words: timing.words ?? [], sentences: timing.sentences ?? [], duration: timing.duration ?? 0,
}));

/** (ref) => the shot seconds an anchor names, as walkPlan reads it (the lift's drawing starts on the same second). */
export const anchorOf = (shot, timing) => (ref) => secondsOf(ref, shot, timing);

// Seconds from a step's end to the end of its longest lift: its wait, the moves, the hold.
function liftSeconds(lifts, id, end, anchor) {
  const own = lifts.filter((l) => l.step === id);
  return own.reduce((most, l) => {
    const from = l.at === undefined ? LIFT_LEAD : anchor(l.at) - end;
    return Math.max(most, from + LIFT_MOVES + (l.hold ?? 0));
  }, 0);
}

/**
 * The second a whole stop (with no `at`) lands that follows the stop on `step` ({ end, until } from the plan): the camera
 * stays on the step until its result has held RESULT_HOLD (and, for a lifted step, until the lift starts to return), then
 * the move takes MOVE_SECONDS.
 */
export const wholeLanding = ({ end, until }) => Math.max(end + RESULT_HOLD, until - LIFT_MOVES / 2) + MOVE_SECONDS;

// The earliest second the shot may end for its closing whole stop: the whole picture holds WHOLE_HOLD after it lands. A shot
// that does not end on a whole stop, or whose last whole stop is its first (the shot start), asks for nothing.
function closingEnd(shot, steps, anchor) {
  const stops = shot.stops ?? [];
  const last = stops.at(-1);
  if (last?.to !== 'whole') return 0;
  if (last.at !== undefined) return anchor(last.at) + WHOLE_HOLD;
  const before = stops.at(-2);
  const step = before === undefined || before.to === 'whole' ? undefined : steps.find((s) => s.id === before.to.slice(STEP_PREFIX.length));
  return step === undefined ? 0 : wholeLanding(step) + WHOLE_HOLD;
}

/**
 * Where each of `shot.steps` starts, acts and ends, in shot seconds, and where the shot ends (`end`, the last step's
 * `until`, or later for a closing whole stop: closingEnd, or for the last step's settled frame to hold FINAL_HOLD). `timing` is the shot's { words, sentences, duration }; a step
 * without `at` takes its sentence's start, or 0 in a shot with no say. `start` is the later of that and the previous step's
 * `until`, the end of its hold: `until = end + max(HOLD_MIN, lift seconds)`. `lifts` is [{ step, at?, hold }]. Throws for a
 * step id the take lacks (walkProblems says so first).
 */
export function walkPlan(shot, timing, data, { lifts = [], camera = null, spot } = {}) {
  const byId = takeSteps(data);
  const anchor = (ref) => secondsOf(ref, shot, timing);
  const studio = camera === null ? null : studioPlanner(camera);
  let until = 0;
  const done = []; // the steps planned so far, for the supers' schedule
  const steps = shot.steps.map((ref, i) => {
    const take = byId.get(ref.id);
    if (take === undefined) throw new RangeError(`steps[${i}].id: "${ref.id}" is not a step of the take`);
    const kept = keptFrames(data, take);
    const wanted = ref.at === undefined ? (timing.sentences?.[i]?.start ?? 0) : anchor(ref.at);
    const lead = kept.filter((k) => k < take.actIndex).length / data.fps;
    const placed = studio === null ? { start: Math.max(wanted, until) } : studio.place(ref, Math.max(wanted, until), lead);
    const { start } = placed;
    const end = start + kept.length / data.fps;
    const act = start + lead;
    // a super longer than the step's hold holds the next step back, as a lift does (superSpans: the seconds drawing uses)
    const superEnd = Math.max(0, ...superSpans(shot, { steps: [...done, { id: ref.id, act }] }).filter((s) => s.step === ref.id).map((s) => s.to));
    until = Math.max(end + Math.max(HOLD_MIN, liftSeconds(lifts, ref.id, end, anchor)), superEnd);
    const record = { id: ref.id, start, act, end, until, ...(placed.cam === undefined ? {} : { cam: placed.cam }) };
    studio?.settle(record);
    done.push(record);
    return record;
  });
  // a spot's fade-out finishes inside the shot, as a lift's return does: the shot stretches to its end
  const spotEnd = spot === undefined ? 0 : Math.max(0, ...spotSpans(shot, timing, { steps }, spot).map((s) => s.end));
  if (studio === null) return { steps, end: Math.max(until, closingEnd(shot, steps, anchor), (steps.at(-1)?.end ?? 0) + FINAL_HOLD, spotEnd) };
  studio.finish();
  const lastPull = steps.findLast((s) => s.pull !== undefined)?.pull;
  const end = Math.max(until, lastPull === undefined ? 0 : lastPull.land + WHOLE_HOLD, (steps.at(-1)?.end ?? 0) + FINAL_HOLD, spotEnd);
  return { steps, end, stops: studioStopList(shot, steps, camera) };
}

// The studio camera's side of walkPlan: where each push starts and lands and what follows each step (a glide, a pull-back or a
// rest), carried step by step. `free` is the second the camera may set off.
function studioPlanner(camera) {
  const T = camera.timing;
  const isPushed = (ref) => camera.eligible.has(ref.id) && (camera.auto || camera.roles.has(ref.id));
  let free = camera.from;
  let prev = null; // { record, pushed } of the step before
  let held = null; // the record of the last push, until a pull-back is planned for it: the camera is still on it
  const pullAfter = (last) => camera.auto || camera.roles.get(last.record.id) === 'whole';
  const release = ({ record }) => record.end + T.resultHold;
  return {
    // The step's { start, cam? } from `wanted`, the second it would start without a camera, and `lead` seconds from start to act.
    place(ref, wanted, lead) {
      let start = wanted;
      const pushed = isPushed(ref);
      if (prev?.pushed) {
        // auto: glide when the next push is near, or when a pull-back would leave it under `minRest` s at zoom 1 before it sets off
        const shortRest = T.minRest > 0 && start - T.move - (release(prev) + T.move) < T.minRest;
        const glide = pushed && (camera.auto ? start - prev.record.end < T.glideWithin || shortRest : camera.roles.get(prev.record.id) === 'glide');
        if (glide) free = release(prev);
        else if (pullAfter(prev) || camera.scrolls.has(ref.id)) { // a scroll plays at rest, whatever the stops say
          prev.record.pull = { start: release(prev), land: release(prev) + T.move };
          free = prev.record.pull.land;
          held = null;
        } else free = release(prev);
      } else if (held !== null && camera.scrolls.has(ref.id)) {
        // a boxless step between a push and the scroll: the camera is still on that push, so it pulls back before the scroll
        held.pull = { start: release({ record: held }), land: release({ record: held }) + T.move };
        free = Math.max(free, held.pull.land);
        held = null;
      }
      if (camera.scrolls.has(ref.id)) start = Math.max(start, free); // a scroll plays under a camera at rest
      if (!pushed) return { start };
      const land = Math.max(start, free + T.move); // land on the step's start, or as soon as the camera can
      if (land > start + lead + EPSILON) start = land - lead; // stretch: the act waits for the push
      const at = Math.max(start, free + T.move);
      return { start, cam: { start: at - T.move, land: at } };
    },
    settle(record) {
      prev = { record, pushed: record.cam !== undefined };
      if (prev.pushed) held = record;
      if (camera.scrolls.has(record.id)) free = Math.max(free, record.end); // no push sets off until the scroll has ended
    },
    // The last step's push pulls back to the whole picture, when the look makes its own stops or the stops say so.
    finish() {
      if (prev?.pushed && pullAfter(prev)) prev.record.pull = { start: release(prev), land: release(prev) + T.move };
    },
  };
}

// The stops a studio camera makes of the plan's steps: [{ to, auto?, step }] with `step` the shot step index the stop belongs to.
// Auto: a push to each pushed step and a whole after each pull-back. Named: the shot's own stops, as they are.
function studioStopList(shot, steps, camera) {
  if (camera.auto) {
    return steps.flatMap((s, step) => (s.cam === undefined ? [] : [{ to: `${STEP_PREFIX}${s.id}`, auto: true, step }, ...(s.pull === undefined ? [] : [{ to: 'whole', auto: true, step }])]));
  }
  // A whole stop belongs to the last step stop the camera pushed to (a stop on a boxless step moves nothing). A pushed step the
  // stops leave without a whole after it, but that pulls back (a scroll step comes next), gets an auto whole stop right after it.
  // `index` is the stop's place in `shot.stops`.
  const named = shot.stops ?? [];
  const meets = (stop) => stop.to === 'whole' || camera.eligible.has(stop.to.slice(STEP_PREFIX.length));
  let pushedTo = null;
  return named.flatMap((stop, index) => {
    if (stop.to === 'whole') return [{ to: stop.to, step: pushedTo, index }];
    const step = shot.steps.findIndex((s) => s.id === stop.to.slice(STEP_PREFIX.length));
    if (!camera.eligible.has(stop.to.slice(STEP_PREFIX.length))) return [{ to: stop.to, step, index }];
    pushedTo = step;
    const next = named.slice(index + 1).find(meets);
    const strays = steps[step]?.pull !== undefined && next?.to !== 'whole';
    return [{ to: stop.to, step, index }, ...(strays ? [{ to: 'whole', auto: true, step }] : [])];
  });
}

/**
 * The seconds each of `shot.lift`'s lifts is up: [{ k, step, index, start, end }] with `k` the lift's place in the shot's
 * lifts and `index` its step's place in the shot. `lifts` is liftsOf's ([{ step, at?, hold }]); a lift starts on its `at`,
 * else LIFT_LEAD after its step ends, and lasts the moves and the hold (the same seconds `until` counts). A lift on a step
 * the shot lacks is left out.
 */
export function liftSpans(shot, timing, plan, lifts) {
  const anchor = anchorOf(shot, timing);
  return lifts.flatMap((lift, k) => {
    const index = shot.steps.findIndex((s) => s.id === lift.step);
    if (index < 0) return [];
    const start = lift.at === undefined ? plan.steps[index].end + LIFT_LEAD : anchor(lift.at);
    return [{ k, step: lift.step, index, start, end: start + LIFT_MOVES + (lift.hold ?? 0) }];
  });
}

/**
 * The seconds each of `shot.spot` ([{ step, at?, box? }]) is up: [{ k, step, index, box, start, held, end }]. `spotData` is the
 * look's kinds.walk.spot ({ fade, hold }). A spot starts on its `at`, else its step's act; it holds until the next step starts,
 * at most `hold` s (never less than the fade in), and fades out. A spot on a step the shot lacks is left out. `walkPlan` counts
 * the latest `end` into the shot's end, so a spot is never cut.
 */
export function spotSpans(shot, timing, plan, spotData) {
  const anchor = anchorOf(shot, timing);
  const { fade, hold } = spotData;
  return (shot.spot ?? []).flatMap((spot, k) => {
    const index = shot.steps.findIndex((s) => s.id === spot.step);
    if (index < 0) return [];
    const start = spot.at === undefined ? plan.steps[index].act : anchor(spot.at);
    const next = plan.steps[index + 1]?.start ?? Infinity;
    const held = Math.max(start + fade, Math.min(start + hold, next));
    return [{ k, step: spot.step, index, box: spot.box ?? 'self', start, held, end: held + fade }];
  });
}

/**
 * The seconds each of `shot.supers` shows: scheduleSupers' [{ text, step, place, from, to }], each starting at its step's act
 * (the step's result is on screen; in studio the push has landed). A super on a step `plan` lacks is left out. `walkPlan`
 * counts the latest `to` of a step's supers into that step's hold, so a super is never cut and never crosses the shot's end.
 */
export function superSpans(shot, plan) {
  const acts = new Map(plan.steps.map((s) => [s.id, s.act]));
  return scheduleSupers((shot.supers ?? []).filter((s) => acts.has(s.step)), (s) => acts.get(s.step));
}

// [{ first, length }]: the runs of consecutive indexes in `kept`.
function runsOf(kept) {
  const runs = [];
  for (const k of kept) {
    const last = runs.at(-1);
    if (last !== undefined && last.first + last.length === k) last.length += 1;
    else runs.push({ first: k, length: 1 });
  }
  return runs;
}

/**
 * The track of the take frame index the picture shows (what `frameIndexOf` reads). Over a run of kept frames it rises
 * `fps` per second; at a cut it jumps (two keys at one time); over a hold it is flat at the step's settledIndex; before the
 * first step starts it is that step's startIndex. At a step's `end` it is exactly settledIndex.
 */
export function walkFrameTrack(plan, data) {
  const byId = takeSteps(data);
  const keys = [];
  const push = (t, v) => {
    const last = keys.at(-1);
    if (last === undefined || last.t !== t || last.v !== v) keys.push({ t, v });
  };
  let held = byId.get(plan.steps[0].id).startIndex;
  push(0, held);
  for (const step of plan.steps) {
    const take = byId.get(step.id);
    push(step.start, held);
    let done = 0;
    for (const run of runsOf(keptFrames(data, take))) {
      push(step.start + done / data.fps, run.first);
      done += run.length;
      push(step.start + done / data.fps, run.first + run.length);
    }
    push(step.end, take.settledIndex);
    held = take.settledIndex;
  }
  return track(keys);
}

/**
 * The `minSeconds` of the walk kind: the seconds the shot needs to play its steps and their holds, or undefined when it
 * cannot say (no prepared take, or steps that do not fit it: the validator reports those). `seconds` is the shot's natural
 * length; it stands in for `end` in an anchor.
 */
export function walkMinSeconds(shot, { sentences, words, seconds, prepared }, { lifts = [], camera = null, spot } = {}) {
  if (!Array.isArray(prepared?.steps)) return undefined; // no take (or one with no steps): the validator says so
  const timing = { sentences, words, duration: seconds };
  if (walkProblems(shot, timing, prepared).length > 0) return undefined;
  return Math.min(walkPlan(shot, timing, prepared, { lifts, camera, spot }).end, (seconds ?? 0) + WALK_AT_MAX); // defensive: whatever the anchors say
}
