// The `media` kind: one still photo, full bleed (`fit: bleed`, the default) or as a cut-out object (`fit: cutout`),
// treated in the look's duotone or halftone (`treatment`, default look.kinds.media.treatment; engine/devices/treatments.mjs),
// cropped around `focus`, with a caption that arrives with the narration and a small credit. The picture always moves on
// its own track (a slow push), so a shot with no caption is not a still in a look whose camera is locked. A clip plays
// its decoded frames (media-clip.mjs; scripts/v2/clips.mjs decodes them) and takes no treatment. How each look composes it is look data (look.kinds.media); the layout is
// media-layout.mjs. Pure and DOM-free.
import { registries } from '../registry.mjs';
import { kindData, kindSupportProblems } from '../looks/index.mjs';
import { treatmentsOf } from '../devices/treatments.mjs';
import { fieldNode, onDevices, placeDevices, deviceCamera, NOT_BLANK, assertNoBlanks } from './shared.mjs';
import { defaultCamera } from './camera.mjs';
import { bleedLayout, cutoutLayout, isBleed } from './media-layout.mjs';
import { unmarked } from './shared.mjs';
import { CLIP_EXTENSIONS, isClipSrc } from './media-clip.mjs';
import { STILL_SUPERS_SCHEMA, stillMinSeconds, stillSuperNodes, stillSuperProblems, superField } from './supers-stills.mjs';

const KIND = 'media';
const CAPTION_MAX = 60;
const CREDIT_MAX = 40;
const STILLS = Object.freeze(['png', 'jpg', 'jpeg', 'webp', 'gif']);
const CLIP_FIELDS = Object.freeze(['in', 'out', 'muted']);
const extensionOf = (src) => (/\.([a-z0-9]+)$/i.exec(src)?.[1] ?? '').toLowerCase();

function srcProblems(shot) {
  if (typeof shot.src !== 'string' || isClipSrc(shot.src)) return [];
  if (!STILLS.includes(extensionOf(shot.src))) return [{ path: 'src', message: `must be a still (${STILLS.join(', ')}) or a clip (${CLIP_EXTENSIONS.join(', ')}), got ${JSON.stringify(shot.src)}` }];
  return [];
}

// A clip's own fields: in, out and muted only on a clip, out after in, and no treatment (a clip is shown as filmed).
function clipProblems(shot) {
  if (!isClipSrc(shot.src)) return CLIP_FIELDS.filter((f) => shot[f] !== undefined).map((f) => ({ path: f, message: `only a clip takes ${CLIP_FIELDS.join(', ')}; this src is a still` }));
  const problems = [];
  if (shot.in !== undefined && shot.out !== undefined && shot.out <= shot.in) problems.push({ path: 'out', message: `must be after in (${shot.in} s)` });
  if (shot.treatment !== undefined) problems.push({ path: 'treatment', message: 'a clip is shown as filmed: it takes no treatment' });
  return problems;
}

const focusProblems = (shot) => (shot.focus ?? []).flatMap((v, i) => (v >= 0 && v <= 1 ? [] : [{ path: `focus.${i}`, message: 'must be from 0 to 1' }]));

function treatmentProblems(shot, look) {
  if (!look || shot.treatment === undefined) return [];
  const has = treatmentsOf(look);
  return has.includes(shot.treatment) ? [] : [{ path: 'treatment', message: `the ${look.name} look has no "${shot.treatment}"; it has: ${has.join(', ')}` }];
}

// A clip's seconds when the shot gives them (its out less its in): what its supers must end inside. Without an `out` the clip's own
// length is read where it is decoded (expandMedia).
const clipSeconds = (shot) => (isClipSrc(shot.src) && shot.out !== undefined ? shot.out - (shot.in ?? 0) : undefined);

function mediaProblems(shot, { look, recording } = {}) {
  return [...kindSupportProblems(KIND, look), ...srcProblems(shot), ...focusProblems(shot), ...(isClipSrc(shot.src) ? [] : treatmentProblems(shot, look)), ...clipProblems(shot), ...stillSuperProblems(shot, { look, kind: KIND, recording, clipSeconds: clipSeconds(shot) })];
}

// The second a clip shot's picture ends at, for its supers: the shot's own end, or the clip's last decoded frame, whichever is sooner.
function clipLimit(shot, ctx) {
  const video = (shot.supers ?? []).length === 0 ? undefined : ctx.asset(shot.src).clip;
  if (!video) return undefined;
  const decodedEnd = video.from + video.count / video.fps - (shot.in ?? 0);
  return Math.min(ctx.timing.duration, decodedEnd, clipSeconds(shot) ?? Infinity);
}

function expandMedia(shot, ctx) {
  assertNoBlanks(shot, KIND);
  const { look, timing, unit } = ctx;
  const data = kindData(look, KIND);
  const laid = isBleed(shot, { ...ctx, data }) ? bleedLayout(shot, { ...ctx, data }) : cutoutLayout(shot, { ...ctx, data });
  const devices = onDevices(shot, ctx, { boxes: laid.boxes, defaultTarget: 'picture' });
  // a lower super stands above the caption card; the supers are pinned over the picture, the card and the credit
  const supers = stillSuperNodes(shot, ctx, { kind: KIND, avoid: laid.boxes.caption ? [laid.boxes.caption] : [], limit: clipLimit(shot, ctx) });
  return {
    nodes: [...placeDevices([fieldNode(shot, ctx), ...laid.nodes], devices), ...supers],
    camera: [...defaultCamera(look, timing, unit), ...deviceCamera(devices)],
    boxes: laid.boxes,
    hero: laid.hero,
    background: look.palette.paper,
  };
}

// The field a node shows: the picture (src), the caption, the credit; null for the plates and cards they sit on.
function mediaField(shot, id) {
  if (id === `${shot.id}.caption`) return 'caption';
  if (id === `${shot.id}.credit`) return 'credit';
  if (id === `${shot.id}.picture` || id.startsWith(`${shot.id}.picture.`)) return 'src';
  return superField(shot, id);
}

registries.kinds.add(KIND, {
  summary: 'One still photo or video clip, full bleed or as a cut-out, a still in the look\'s duotone or halftone, with a caption that arrives with the narration and a small credit. A clip (mp4, mov, m4v, webm, mkv) plays from `in` to `out` with its sound under the voice unless `muted`. Supers lay short text over it (a lower line or a chip).',
  example: { id: 'catch', show: KIND, src: 'assets/screenshot.png', say: 'Every morning the boats bring in the catch.', caption: 'The morning catch' },
  schema: {
    required: ['src'],
    properties: {
      src: { type: 'string', minLength: 1 },
      fit: { enum: ['bleed', 'cutout'] },
      treatment: { enum: ['none', 'duotone', 'halftone'] },
      focus: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
      caption: { type: 'string', minLength: 1, pattern: NOT_BLANK, maxLength: CAPTION_MAX },
      credit: { type: 'string', minLength: 1, pattern: NOT_BLANK, maxLength: CREDIT_MAX },
      // a clip's: the second of the clip the shot starts on, the second it stops at (then holds), and its sound left out
      in: { type: 'number', minimum: 0 },
      out: { type: 'number', exclusiveMinimum: 0 },
      muted: { type: 'boolean' },
      supers: STILL_SUPERS_SCHEMA,
    },
  },
  srcFields: ['src'],
  // fields that change how the others are drawn and are never drawn themselves (the look bar, test/v2/helpers/bar.mjs)
  steeringFields: ['fit', 'treatment', 'focus', 'in', 'out', 'muted'],
  heroTarget: 'picture',
  targets: (shot) => ['picture', ...(shot.caption === undefined ? [] : ['caption'])],
  ids: (shot) => [`${shot.id}.picture`],
  nodeField: mediaField,
  validate: mediaProblems,
  // a still lasts until its last super is gone; a clip is never stretched (its supers must fit it: stillSuperProblems, clipLimit)
  minSeconds: (shot) => (isClipSrc(shot.src) ? 0 : stillMinSeconds(shot)),
  expand: (shot, ctx) => expandMedia(unmarked(shot), ctx),
  lookData: true, // a look ships it only with a kinds.media entry (engine/looks/index.mjs listedKinds)
  numbered: false,
  // with a caption its words are on screen as they are spoken: never captioned; without one, the narration is captioned
  showsWords: (shot) => shot.caption !== undefined,
});
