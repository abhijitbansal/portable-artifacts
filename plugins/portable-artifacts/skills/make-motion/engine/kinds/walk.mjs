// The `walk` kind: a take folder from make-demo played as a film shot. The picture is the take's own frames in the screen
// kind's browser chrome (walk-layout.mjs), retimed so step n plays on sentence n (or its `at`) at real speed with idle
// stretches cut, the last frame holding until the next step starts; an action longer than its words stretches the shot
// (walk-time.mjs). `stops` move the camera to the whole picture or onto a step's box (walk-camera.mjs). The take is read
// in Node (scripts/v2/take.mjs) and arrives as ctx.prepared, so no take path reaches the page. Pure and DOM-free.
// Parked in keynote and desk (look.kinds.walk.experimental) until its look gate passes.
import { registries } from '../registry.mjs';
import { kindData, kindSupportProblems, supportsKind } from '../looks/index.mjs';
import { AnchorError, SECONDS_RE, showValue } from '../script/anchors.mjs';
import { FORMATS } from '../formats.mjs';
import { didYouMean } from '../../shared/errors.mjs';
import { fieldNode, placeDevices, deviceCamera, NOT_BLANK, assertNoBlanks, unmarked } from './shared.mjs';
import { layeredCamera } from '../graph/camera.mjs';
import { defaultCamera, driftReach } from './camera.mjs';
import { STEP_PREFIX } from './walk-camera.mjs';
import { cursorNodes } from './walk-cursor.mjs';
import { liftNodes } from './walk-lift.mjs';
import { walkDevices } from './walk-marks.mjs';
import { liftsOf, walkSetup, walkLayout } from './walk-layout.mjs';
import { studioCamera } from './walk-push.mjs';
import { walkReview } from './walk-review.mjs';
import { spotNodes } from './walk-spot.mjs';
import { walkStepEvents } from './walk-sound.mjs';
import { WALK_AT_MAX, superSpans, walkMinSeconds } from './walk-time.mjs';
import { superArea, superNodes, superProblems } from './supers.mjs';

const KIND = 'walk';
const STEPS_MAX = 40;
const STOPS_MAX = 12;
const LIFTS_MAX = 4;
const SPOTS_MAX = 6;
const TITLE_MAX = 40;
const ID_PATTERN = '^[a-z][a-z0-9-]{0,39}$';
const STOP_PATTERN = `^(whole|${STEP_PREFIX}[a-z][a-z0-9-]{0,39})$`;
const END_FORM = /^end(?:[+-].*)?$/;
const WALK_FRAMES = Object.freeze(['browser', 'window', 'none', 'bleed']);
const WIDE_FRAME = 'walk needs a wide frame (16:9) for now';
const RECORDED = 'walk cannot play in a film narrated by one recording: its shots cannot stretch to their steps; use a made voice, or no voice';

const idOf = (to) => to.slice(STEP_PREFIX.length);

// An anchor of the shot as `at` reads it: its problem at `path`, or none. Without `at` (a voiced film, before its words are
// measured) nothing can be said yet.
function anchorProblem(ref, path, at) {
  if (ref === undefined || typeof at !== 'function') return [];
  try {
    at(ref);
    return [];
  } catch (err) {
    if (!(err instanceof AnchorError)) throw err;
    return [{ path, message: err.message }];
  }
}

// A format whose canvas is not wider than tall (a format the film does not name or the schema refuses is not judged here).
const isNotWide = (format) => {
  const size = FORMATS[format]?.size;
  return size !== undefined && size[0] <= size[1];
};

// The film-level refusals: a canvas that is not wide, and a film narrated by one recording.
const filmProblems = ({ format, recording }) => [
  ...(isNotWide(format) ? [{ path: 'show', message: WIDE_FRAME }] : []),
  ...(recording === true ? [{ path: 'show', message: RECORDED }] : []),
];

// A step's `at` in the `end` form reads the shot's natural length, but the shot stretches to its steps: refused.
const endProblems = (shot) => shot.steps.flatMap((s, i) => (typeof s.at === 'string' && END_FORM.test(s.at)
  ? [{ path: `steps.${i}.at`, message: `"${s.at}" is relative to the shot's end, which stretches to fit the steps; anchor the step to a sentence, a word or a number of seconds` }] : []));

// The steps a stop or a lift may name: the shot's own.
function nameProblems(shot) {
  const ids = shot.steps.map((s) => s.id);
  const unknown = (id, path) => {
    if (ids.includes(id)) return [];
    const hint = didYouMean(id, ids);
    return [{ path, message: `no step "${id}" in this shot${hint ? `; did you mean "${hint}"?` : ''} (steps: ${ids.join(', ')})` }];
  };
  return [
    ...(shot.stops ?? []).flatMap((stop, i) => (stop.to === 'whole' ? [] : unknown(idOf(stop.to), `stops.${i}.to`))),
    ...(shot.lift ?? []).flatMap((l, i) => unknown(l.step, `lift.${i}.step`)),
    ...(shot.spot ?? []).flatMap((sp, i) => unknown(sp.step, `spot.${i}.step`)),
  ];
}

const SIGNED_OFFSET_RE = /[+-](?:\d+(?:\.\d+)?|\.\d+)$/;

// The seconds an anchor gives outright: a number, a numeric string, or the `+<s>` of a word or sentence form; else 0.
function givenSeconds(ref) {
  if (typeof ref === 'number') return ref;
  if (typeof ref !== 'string') return 0;
  const text = SECONDS_RE.test(ref) ? ref : SIGNED_OFFSET_RE.exec(ref)?.[0];
  return text === undefined ? 0 : Number(text);
}

// A step, stop or lift `at` further out than WALK_AT_MAX seconds would stretch the film (the shot stretches to its steps, so no
// `hold` cap reaches it): refused at its field.
function farProblems(shot) {
  const far = (ref, path) => (givenSeconds(ref) > WALK_AT_MAX
    ? [{ path, message: `at ${showValue(ref)} is past ${WALK_AT_MAX} s, and a walk shot stretches to its anchors; name a second up to ${WALK_AT_MAX}` }] : []);
  return [
    ...shot.steps.flatMap((s, i) => far(s.at, `steps.${i}.at`)),
    ...(shot.stops ?? []).flatMap((s, i) => far(s.at, `stops.${i}.at`)),
    ...(shot.lift ?? []).flatMap((l, i) => far(l.at, `lift.${i}.at`)),
    ...(shot.spot ?? []).flatMap((sp, i) => far(sp.at, `spot.${i}.at`)),
  ];
}

function anchorProblems(shot, at) {
  return [
    ...shot.steps.flatMap((s, i) => anchorProblem(s.at, `steps.${i}.at`, at)),
    ...(shot.stops ?? []).flatMap((s, i) => anchorProblem(s.at, `stops.${i}.at`, at)),
    ...(shot.lift ?? []).flatMap((l, i) => anchorProblem(l.at, `lift.${i}.at`, at)),
    ...(shot.spot ?? []).flatMap((sp, i) => anchorProblem(sp.at, `spot.${i}.at`, at)),
  ];
}

// Pushes are parked: a stop onto a step is refused unless the look's `kinds.walk.pushes` is true (no look sets it yet). The camera
// code for `step:` stops stays, so a look that turns pushes on gets them back.
const PUSH_PARKED = 'a stop onto a step is parked: a push can cut the page\'s rows. Use "whole" and a lift';
// A look with no walk data is refused by kindSupportProblems, so it gets no second finding here.
const pushProblems = (shot, look) => (!supportsKind(look, KIND) || kindData(look, KIND).pushes === true ? []
  : (shot.stops ?? []).flatMap((stop, i) => (stop.to === 'whole' ? [] : [{ path: `stops.${i}.to`, message: PUSH_PARKED }])));

// Bleed draws the take over the whole canvas, so a drifting camera would show ground at its edge: only a still look may use it.
const bleedProblems = (shot, look) => (shot.frame === 'bleed' && look && driftReach(look, 1) > 0
  ? [{ path: 'frame', message: `frame "bleed" needs a still camera; look "${look.name}" drifts` }] : []);

// A look that times its own camera moves (its walk data has `timing`) refuses a stop's `at`, stops out of the steps' order and a
// step named by two stops.
function studioProblems(shot, look) {
  if (!supportsKind(look, KIND) || kindData(look, KIND).timing === undefined) return [];
  const stops = shot.stops ?? [];
  const ids = shot.steps.map((s) => s.id);
  let before; // the latest step stop's step id, and its place in the shot
  const named = new Map(); // step id -> the index of the stop that named it first
  return stops.flatMap((stop, i) => {
    const found = [];
    if (stop.at !== undefined) found.push({ path: `stops.${i}.at`, message: `look "${look.name}" times its own camera moves: leave out at` });
    if (stop.to === 'whole' || !ids.includes(idOf(stop.to))) return found;
    const id = idOf(stop.to);
    if (named.has(id)) {
      found.push({ path: `stops.${i}.to`, message: `a step gets one stop: "${id}" is named twice (stops.${named.get(id)}.to and stops.${i}.to)` });
    } else if (before !== undefined && ids.indexOf(id) < ids.indexOf(before)) {
      found.push({ path: `stops.${i}.to`, message: `stops follow the steps' order: "${id}" comes before "${before}" in the shot` });
    } else {
      before = id;
      named.set(id, i);
    }
    return found;
  });
}

// A look whose walk data has no `lift` draws none: a shot's `lift` is refused.
const liftProblems = (shot, look) => (!supportsKind(look, KIND) || kindData(look, KIND).lift !== undefined ? []
  : (shot.lift ?? []).map((_, i) => ({ path: `lift.${i}.step`, message: `look "${look.name}" draws no lift: leave lift out` })));

// A look whose walk data has no `spot` draws none: a shot's `spot` is refused. A step may have a lift or a spot, not both.
function spotProblems(shot, look) {
  if (!supportsKind(look, KIND)) return [];
  if (kindData(look, KIND).spot === undefined) return (shot.spot ?? []).map((_, i) => ({ path: `spot.${i}.step`, message: `look "${look.name}" draws no spot: leave spot out` }));
  const lifted = new Set((shot.lift ?? []).map((l) => l.step));
  return (shot.spot ?? []).flatMap((sp, i) => (lifted.has(sp.step) ? [{ path: `spot.${i}.step`, message: `step "${sp.step}" has a lift and a spot; keep one` }] : []));
}

// Supers: the look that draws them (its walk data has `supers`), the count, texts, places and steps. A look with no walk data is
// refused by kindSupportProblems, so it gets no second finding here.
const supersProblems = (shot, look) => (!look || !supportsKind(look, KIND) ? []
  : superProblems(shot, { stepIds: shot.steps.map((s) => s.id), lookData: kindData(look, KIND), lookName: look.name, kind: KIND }));

function shotProblems(shot, { look, at, format, recording } = {}) {
  return [...kindSupportProblems(KIND, look), ...filmProblems({ format, recording }), ...bleedProblems(shot, look), ...endProblems(shot), ...pushProblems(shot, look), ...studioProblems(shot, look), ...liftProblems(shot, look), ...spotProblems(shot, look), ...nameProblems(shot), ...supersProblems(shot, look), ...farProblems(shot), ...anchorProblems(shot, at)];
}

// `walkMinSeconds` with the look's lifts and its studio camera; a shot whose anchors do not parse has no minimum (the validator says so).
function minSeconds(shot, context) {
  try {
    const { prepared, look, sentences, words, seconds, index } = context;
    // no `duration`: the cut is not clamped to the natural length, which the shot outgrows (the timeline's shot is as long as its steps)
    const camera = Array.isArray(prepared?.steps) ? studioCamera(shot, { sentences, words, duration: undefined, index }, prepared, look?.kinds?.walk) : null;
    return walkMinSeconds(shot, context, { lifts: liftsOf(shot, look), camera, spot: look?.kinds?.walk?.spot });
  } catch (err) {
    if (err instanceof AnchorError) return undefined;
    throw err;
  }
}

// The supers' nodes: each shows from its step's act for its hold (superSpans), a `beside` one riding the shot's whole camera.
function supersOf(shot, ctx, setup, cam) {
  const spans = superSpans(shot, setup.plan);
  if (spans.length === 0) return [];
  const { canvas, unit, measure, seed, fps, look } = ctx;
  return superNodes(spans, { id: shot.id, style: setup.look.supers, look, unit, canvas, measure, seed, fps, area: superArea(ctx), boxOf: (s) => setup.geo.stepBoxes.get(s.step) ?? null, cam, picture: { id: `${shot.id}.screen.image`, rect: setup.geo.image } });
}

// The expansion: the framed take, the lifts, the camera stops and the `on` devices on `screen` or `step:<id>`, with the supers,
// and the cursor and its ripples over all of it. The cursor follows the shot's whole camera, devices' layers included, so the camera is
// made once here.
function expandWalk(shot, ctx) {
  assertNoBlanks(shot, KIND);
  const { look, timing, unit } = ctx;
  const setup = walkSetup(shot, ctx);
  const laid = walkLayout(shot, { ...ctx, data: kindData(look, KIND) }, setup);
  const devices = walkDevices(shot, ctx, setup, laid.boxes);
  const camera = [...defaultCamera(look, timing, unit), ...laid.camera, ...deviceCamera(devices)];
  const cam = layeredCamera(camera, `shot "${shot.id}" overlays`);
  const overlay = cursorNodes(shot, ctx, setup, cam);
  return {
    // the supers go over the spot and the lifts, under the cursor
    nodes: [...placeDevices([fieldNode(shot, ctx), ...laid.nodes, ...spotNodes(shot, ctx, setup), ...liftNodes(shot, ctx, setup, cam)], devices), ...supersOf(shot, ctx, setup, cam), ...overlay],
    camera,
    boxes: laid.boxes,
    hero: `${shot.id}.screen`,
    background: look.palette.paper,
  };
}

const SUPER_TEXT = /\.super(\d+)(?:\.label)?\.text$/;

function walkField(shot, id) {
  if (id === `${shot.id}.title`) return 'title';
  if (id === `${shot.id}.screen.image`) return 'src';
  const sup = id.startsWith(`${shot.id}.`) ? SUPER_TEXT.exec(id.slice(shot.id.length)) : null;
  return sup === null ? undefined : `supers[${sup[1]}].text`;
}

const ANCHOR = {}; // a number or an anchor string: the validator says which forms exist

registries.kinds.add(KIND, {
  summary: 'A take folder from make-demo (the real frames of a scripted walk through a product) played in a browser frame: step n plays on sentence n at real speed, idle stretches cut, the last frame held; the whole page stays in view and a lift raises a step\'s box; in studio, supers lay short text over the picture. Experimental.',
  example: {
    // the committed fixture take (references/examples/v2/walk-take): five steps, one sentence each
    id: 'tour', show: KIND, src: 'walk-take', say: 'Open the page. Pick the tab. Type a word. Hover a card. Add it.',
    steps: [{ id: 'open' }, { id: 'tab' }, { id: 'search' }, { id: 'hover' }, { id: 'add' }], stops: [{ to: 'whole' }],
  },
  schema: {
    required: ['src', 'steps'],
    properties: {
      src: { type: 'string', minLength: 1 },
      steps: { type: 'array', minItems: 1, maxItems: STEPS_MAX, items: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string', pattern: ID_PATTERN }, at: ANCHOR } } },
      frame: { enum: [...WALK_FRAMES] },
      stops: { type: 'array', maxItems: STOPS_MAX, items: { type: 'object', additionalProperties: false, required: ['to'], properties: { to: { type: 'string', pattern: STOP_PATTERN }, at: ANCHOR } } },
      lift: { type: 'array', maxItems: LIFTS_MAX, items: { type: 'object', additionalProperties: false, required: ['step'], properties: { step: { type: 'string', pattern: ID_PATTERN }, at: ANCHOR } } },
      spot: { type: 'array', maxItems: SPOTS_MAX, items: { type: 'object', additionalProperties: false, required: ['step'], properties: { step: { type: 'string', pattern: ID_PATTERN }, box: { enum: ['row', 'self'] }, at: ANCHOR } } },
      // the count, the text length and the place are the kind's own refusals (supers.mjs superProblems), so their messages reach the author
      supers: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text', 'step'], properties: { text: { type: 'string', minLength: 1, pattern: NOT_BLANK }, step: { type: 'string', pattern: ID_PATTERN }, place: { type: 'string', pattern: NOT_BLANK } } } },
      title: { type: 'string', minLength: 1, pattern: NOT_BLANK, maxLength: TITLE_MAX },
    },
  },
  srcFields: [], // the take folder is read by scripts/v2/take.mjs, never resolved as a picture
  steeringFields: ['steps', 'frame', 'stops', 'lift', 'spot'],
  heroTarget: 'screen',
  targets: (shot) => ['screen', ...(shot.steps ?? []).map((s) => `${STEP_PREFIX}${s.id}`)],
  ids: (shot) => [`${shot.id}.screen`],
  nodeField: walkField,
  validate: shotProblems,
  review: walkReview,
  minSeconds,
  expand: (shot, ctx) => expandWalk(unmarked(shot), ctx),
  // no `events` hook (that one is device events, which a look's sounds.device must name): the sound plan reads the walk through `stepEvents`, given the prepared take
  stepEvents: walkStepEvents,
  lookData: true, // a look ships it only with a kinds.walk entry (engine/looks/index.mjs listedKinds)
  blursCamera: true, // its camera moves take the look's motion blur (look.motionBlur: engine/graph/motion-blur.mjs)
  prepared: true,
  numbered: false,
  showsWords: false, // its narration is not its picture: captioned (engine/captions)
});
