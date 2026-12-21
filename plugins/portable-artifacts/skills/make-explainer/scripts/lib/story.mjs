// "layout": "story": the opt-in page layout with one scroll moment. This file holds the spec side (which moments a spec
// carries, the lint that keeps a page to one, the caps) and the stage markup the section renderers wrap their output in.
// The engine (pinning, --p) is shared/scroll; the look is template/story.css and its behaviour template/story.js.
import { pathJoin } from '../../shared/errors.mjs';
import { STAGE_LIMITS } from '../../shared/scroll/index.mjs';
import { MOMENT_TYPES } from './schema.mjs';

/** One moment per page, and the engine's own caps (stages, total svh, length range, default length). */
export const STORY_LIMITS = Object.freeze({ moments: 1, ...STAGE_LIMITS });

export const isStory = (spec) => spec.layout === 'story';

const HERO_MOMENT = 'layers';

/** Every scroll moment a spec carries, the hero first: [{ at: 'hero' | 'sections[i]', index: number | null, moment, length }]. */
export function storyMoments(spec, limits = STORY_LIMITS) {
  const found = [];
  if (spec.hero?.scroll) found.push({ at: 'hero', index: null, moment: spec.hero.scroll.moment, length: spec.hero.scroll.length ?? limits.defaultLengthSvh });
  spec.sections.forEach((s, i) => {
    if (s.scroll) found.push({ at: pathJoin('sections', i), index: i, moment: s.scroll.moment, length: s.scroll.length ?? limits.defaultLengthSvh });
  });
  return found;
}

const list = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const plural = (type) => (type.endsWith('s') ? type : `${type}s`);

function checkMomentType(spec, found, errors) {
  if (found.index === null) {
    if (found.moment !== HERO_MOMENT) errors.push({ path: 'hero.scroll.moment', message: `the hero takes the "${HERO_MOMENT}" moment only` });
    return;
  }
  const { type } = spec.sections[found.index];
  const types = MOMENT_TYPES[found.moment];
  if (types.includes(type)) return;
  const at = pathJoin(found.at, 'scroll.moment');
  if (types.length === 0) {
    errors.push({ path: at, message: `moment "${found.moment}" works on the hero art, not on ${type}; move it to hero.scroll or remove scroll` });
    return;
  }
  errors.push({ path: at, message: `moment "${found.moment}" works on ${list(types)} sections, not on ${plural(type)}; move it or remove scroll` });
}

/** A reel needs somewhere to travel: with fewer cards they all fit on screen and there is nothing to scroll through. */
export const REEL_MIN_CARDS = 3;

function checkReelCards(spec, found, errors) {
  if (found.moment !== 'reel' || found.index === null) return;
  const section = spec.sections[found.index];
  const count = Array.isArray(section.items) ? section.items.length : 0;
  if (section.type === 'cards' && count < REEL_MIN_CARDS) {
    errors.push({ path: pathJoin(found.at, 'scroll'), message: `moment "reel" needs ${REEL_MIN_CARDS} or more cards; this section has ${count}` });
  }
}

function checkLength(found, errors, limits) {
  const [min, max] = limits.lengthSvh;
  if (found.length < min || found.length > max) {
    errors.push({ path: pathJoin(found.at, 'scroll.length'), message: `length is ${found.length} svh; use ${min} to ${max}` });
  }
}

/** The lint rows for the story layout. `limits` is a parameter so the stage and svh caps can be tested. Pushes { path, message }. */
export function checkStory(spec, errors, limits = STORY_LIMITS) {
  const deck = spec.mode === 'slides' || spec.preset === 'slides';
  const moments = storyMoments(spec, limits);
  if (!isStory(spec)) {
    spec.sections.forEach((s, i) => {
      if (s.scroll) errors.push({ path: pathJoin(pathJoin('sections', i), 'scroll'), message: 'scroll needs "layout": "story" at the top level; add it or remove scroll' });
    });
    if (spec.hero?.scroll) errors.push({ path: 'hero', message: 'hero.scroll needs "layout": "story" at the top level; add it or remove hero' });
    return;
  }
  if (deck) errors.push({ path: 'layout', message: 'layout "story" is a page layout and this spec renders as slides; remove layout' });
  moments.forEach((found, n) => {
    checkMomentType(spec, found, errors);
    checkReelCards(spec, found, errors);
    checkLength(found, errors, limits);
    if (n >= limits.moments) {
      errors.push({ path: pathJoin(found.at, 'scroll'), message: `a story page has one scroll moment and ${moments[0].at} already has it; remove this one` });
    }
  });
  if (moments.length > limits.stages) errors.push({ path: 'sections', message: `the page pins ${moments.length} stages; the limit is ${limits.stages}` });
  const total = moments.reduce((sum, m) => sum + m.length, 0);
  if (total > limits.totalSvh) errors.push({ path: 'sections', message: `the stages add up to ${total} svh; the limit is ${limits.totalSvh}` });
}

/** How many steps a stage reports (data-pa-steps): the items of a `path` section, which marks each as the reader reaches it; none for the rest. */
export const stageSteps = (section) => (section.scroll?.moment === 'path' ? section.items?.length ?? 0 : 0);

// ---- moment "path" ------------------------------------------------------------------------------
// The spine of a path: a cubic curve with vertical tangents from node to node, down to an end point. story.js draws the
// same shape from the measured positions of the items; this copy is the placeholder the page ships with.
export function spineD(nodes, end) {
  const all = [...nodes, end];
  let d = `M ${all[0].x} ${all[0].y}`;
  for (let i = 1; i < all.length; i++) {
    const mid = (all[i - 1].y + all[i].y) / 2;
    d += ` C ${all[i - 1].x} ${mid} ${all[i].x} ${mid} ${all[i].x} ${all[i].y}`;
  }
  return d;
}

// Where item i of n sits along the ink, 0 to 1; story.js replaces it with the measured length once the page has laid out.
export const pathK = (i, n) => Math.round((i / n) * 10000) / 10000;

const PATH_ROW = 80; // placeholder row height in the svg's own units
const PATH_X = [22, 50]; // the two sides the nodes alternate between
const PATH_NODE_Y = 14;

/** The decorative drawing of a path: a faint ghost of the whole spine and the ink drawn over it. Hidden until story.js has measured the items. */
export function pathSvg(count) {
  const nodes = Array.from({ length: count }, (_, i) => ({ x: PATH_X[i % 2], y: i * PATH_ROW + PATH_NODE_Y }));
  const d = spineD(nodes, { x: (PATH_X[0] + PATH_X[1]) / 2, y: count * PATH_ROW });
  return `<svg class="st-path-svg" aria-hidden="true" focusable="false" viewBox="0 0 72 ${count * PATH_ROW}" preserveAspectRatio="none"><path class="st-ghost" d="${d}"/><path class="st-ink" pathLength="1" d="${d}"/></svg>`;
}

/** The inline style that gives an item its place along the path. */
export const pathItemStyle = (i, n) => ` style="--k:${pathK(i, n)}"`;

/** True when this section is drawn as a path: a story page and the `path` moment. */
export const isPathSection = (section, ctx) => ctx?.story === true && section.scroll?.moment === 'path';

/** The wrapper of a path section's list: the svg, then the list. `kind` is "tl" for a timeline (its markers are small dots). */
export const pathWrap = (count, list, kind = 'steps') => `<div class="st-trail${kind === 'tl' ? ' st-tl' : ''}">${pathSvg(count)}\n${list}</div>`;

// ---- moment "reel" ------------------------------------------------------------------------------
/** True when this section is drawn as a reel: a story page and the `reel` moment. */
export const isReelSection = (section, ctx) => ctx?.story === true && section.scroll?.moment === 'reel';

/** The marker on the card list that story.css turns into a sideways track (check.mjs and story.js find the track by it). */
export const REEL_ATTR = ' data-pa-reel';

/** The scroll stage markup (shared/scroll/stage.css) around a section's heading and body, with class st-<moment> for the look. */
export function stageHtml({ moment, length, steps = 0, inner }) {
  const count = steps > 0 ? ` data-pa-steps="${steps}"` : '';
  return `<div class="pa-stage st-${moment}" data-pa-stage="pin"${count} style="--stage-len:${length}"><div class="pa-pin">${inner}</div></div>`;
}
