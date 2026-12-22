// "layout": "story": the opt-in page layout with one scroll moment. This file holds the spec side (which moments a spec
// carries, the lint that keeps a page to one, the caps) and the stage markup the section renderers wrap their output in.
// The engine (pinning, --p) is shared/scroll; the look is template/story.css and its behaviour template/story.js.
import { pathJoin } from '../../shared/errors.mjs';
import { STAGE_LIMITS } from '../../shared/scroll/index.mjs';
import { artLayers, LAYERED_ART } from '../../shared/art.mjs';
import { MOMENT_TYPES } from './schema.mjs';

/** One moment per page, and the engine's own caps (stages, total svh, length range, default length). */
export const STORY_LIMITS = Object.freeze({ moments: 1, ...STAGE_LIMITS });

export const isStory = (spec) => spec.layout === 'story';

const HERO_MOMENT = 'layers';

/** The refusal for a theme that draws one flat art layer: the build says it for the theme in use (--theme counts), validate for the theme the spec names. */
export function flatThemeMessage(themeName) {
  const names = LAYERED_ART.length > 1 ? `${LAYERED_ART.slice(0, -1).join(', ')} or ${LAYERED_ART.at(-1)}` : LAYERED_ART.join('');
  return `theme "${themeName}" draws one art layer; the layers moment needs layered art (${names})`;
}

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

/** A built chart is a picture drawn once: the interactive dashboard behind a link is not part of the stage. */
function checkBuildStatic(spec, found, errors) {
  if (found.moment !== 'build' || found.index === null) return;
  if (spec.sections[found.index].interactive === true) {
    errors.push({ path: pathJoin(found.at, 'scroll'), message: 'moment "build" works on a static chart; remove interactive or remove scroll' });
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
    // Slides refuse the story layout, so for a deck the only remedy is to remove the moment.
    const sectionMessage = deck ? 'scroll is for a story page and this spec renders as slides; remove scroll' : 'scroll needs "layout": "story" at the top level; add it or remove scroll';
    const heroMessage = deck ? 'hero.scroll is for a story page and this spec renders as slides; remove hero.scroll' : 'hero.scroll needs "layout": "story" at the top level; add it or remove hero.scroll';
    spec.sections.forEach((s, i) => {
      if (s.scroll) errors.push({ path: pathJoin(pathJoin('sections', i), 'scroll'), message: sectionMessage });
    });
    if (spec.hero?.scroll) errors.push({ path: 'hero', message: heroMessage });
    return;
  }
  if (deck) errors.push({ path: 'layout', message: 'layout "story" is a page layout and this spec renders as slides; remove layout' });
  // The theme the spec names; --theme can still override it, so the build checks the theme in use as well.
  if (spec.hero?.scroll && typeof spec.theme === 'string' && !LAYERED_ART.includes(spec.theme)) {
    errors.push({ path: 'hero.scroll', message: flatThemeMessage(spec.theme) });
  }
  moments.forEach((found, n) => {
    checkMomentType(spec, found, errors);
    checkReelCards(spec, found, errors);
    checkBuildStatic(spec, found, errors);
    checkLength(found, errors, limits);
    if (n >= limits.moments) {
      errors.push({ path: pathJoin(found.at, 'scroll'), message: `a story page has one scroll moment and ${moments[0].at} already has it; remove this one` });
    }
  });
  if (moments.length > limits.stages) errors.push({ path: 'sections', message: `the page pins ${moments.length} stages; the limit is ${limits.stages}` });
  const total = moments.reduce((sum, m) => sum + m.length, 0);
  if (total > limits.totalSvh) errors.push({ path: 'sections', message: `the stages add up to ${total} svh; the limit is ${limits.totalSvh}` });
}

/** Warnings for the story layout (the page still builds): a checklist is for ticking steps off as you work. Pushes { path, message }. */
export function storyWarnings(spec) {
  if (!isStory(spec) || spec.preset !== 'checklist') return [];
  return [{ path: 'layout', message: 'preset "checklist" with "layout": "story": the story layout is made for reading a page once, not for ticking steps off as you work; remove layout to keep the checklist as it is' }];
}

/** The transition a stages deck uses when its spec names none. */
export const DEFAULT_DECK_TRANSITION = 'blur';

/** True when a slides spec asks for the scroll-stages deck (the snap deck is the default and has no field). */
export const isStagesDeck = (spec) => spec.deck?.scroll === 'stages';

/** The lint rows for `deck`. Named for what it checks: check.mjs already has a function called checkDeck. Pushes { path, message }. */
export function checkDeckScroll(spec, errors) {
  if (spec.deck === undefined) return;
  const slides = spec.mode === 'slides' || spec.preset === 'slides';
  if (!slides) {
    errors.push({ path: 'deck', message: 'deck applies to slides; set "mode": "slides" or remove deck' });
    return;
  }
  if (spec.deck.transition !== undefined && !isStagesDeck(spec)) {
    errors.push({ path: 'deck.transition', message: 'transition needs "scroll": "stages"' });
  }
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

// ---- moment "build" -----------------------------------------------------------------------------
/** True when this section is drawn as a build: a story page and the `build` moment (on a chart). */
export const isBuildSection = (section, ctx) => ctx?.story === true && section.scroll?.moment === 'build';

// How a chart's marks arrive, by what they are: bars grow from the baseline (transform), a line or an area is wiped in from
// the left (clip-path), anything else (dots, cells, arcs) fades in one by one. A bar below the baseline cannot grow from
// it, so a bar chart with a negative value is wiped instead; so is one make-dashboard draws sideways, whose baseline is on
// the left (read off the view it built, where the categories then sit on y). story.js orders the marks; story.css moves them.
const GROW_KINDS = ['Bar', 'Stacked', 'Grouped', 'Histogram'];
const WIPE_KINDS = ['Line', 'Area'];

/** 'grow', 'wipe' or 'fade' for a loaded chart source ({ label, plotRows, roles, vegaLite }, see chart-source.mjs). */
export function buildMode({ label, plotRows = [], roles = {}, vegaLite }) {
  if (WIPE_KINDS.includes(label)) return 'wipe';
  if (!GROW_KINDS.includes(label)) return 'fade';
  const below = roles.y !== undefined && plotRows.some((row) => Number(row[roles.y]) < 0);
  const sideways = vegaLite?.encoding?.y?.type === 'nominal';
  return below || sideways ? 'wipe' : 'grow';
}

// ---- moment "story" -----------------------------------------------------------------------------
/** True when this section is drawn as a story: a story page and the `story` moment (on a diagram). */
export const isStorySection = (section, ctx) => ctx?.story === true && section.scroll?.moment === 'story';

/** The scroll picks a beat, so the diagram needs at least two to have anything to scroll through. */
export const STORY_MIN_BEATS = 2;

// ---- moment "layers" ----------------------------------------------------------------------------
// The hero is the stage: the title block and the art sit together under one pin, so the markup opens right after
// <header class="hero"> and closes before the verdict card (the two markers in template/page.html). Without
// hero.scroll both are empty strings and the page is today's.
const HERO_SPLIT = '\u0000';

/** The refusal when --image-api would replace the layered art (build-run.mjs before any request, page.mjs when called directly). */
export const HERO_IMAGE_REFUSAL = '--image-api replaces the hero art; remove hero.scroll or drop the flag';

/** { open, close } around the hero's title block and art, or two empty strings when the spec has no hero.scroll. */
export function heroStage(scroll) {
  if (!scroll) return { open: '', close: '' };
  const [open, close] = stageHtml({ moment: scroll.moment, length: scroll.length ?? STORY_LIMITS.defaultLengthSvh, inner: HERO_SPLIT }).split(HERO_SPLIT);
  return { open, close };
}

// The drawing is made taller and wider than the window needs (the layer elements are laid out 15% above the pin, 30%
// below it and 4% to each side, story.css), so a layer that rises never uncovers a bare strip. One drawing is cut to every
// window by the art's own slice crop.
export const LAYERS_ART_SIZE = Object.freeze({ width: 1500, height: 1000 });

// What each layer of a layered theme does, far to near. `still` stays where it is (the paper), `sky` drifts up a little and
// softens, `land` and `burn` (the burning horizon) rise together to take half the stage, `near` (the ember strokes and the
// tooth) travels furthest and grows. The veil that deepens the evening sits just above the first `land` layer, so the burn
// and the near strokes stay bright over it.
const LAYER_ROLES = Object.freeze({ dusk: ['still', 'sky', 'land', 'burn', 'near'] });
const rolesFor = (theme, count) => LAYER_ROLES[theme] ?? Array.from({ length: count }, () => 'still');

const round3 = (n) => Math.round(n * 1000) / 1000;

/**
 * The hero art of a layers stage: for each colour mode (the stylesheet shows the one that matches) one standalone
 * <svg> per layer, far to near, each with its role and its --depth, and one blurred copy of the sky layer that
 * crossfades in by opacity. -> the inner markup of <div class="hero-art">.
 */
export function layersArt({ theme, seed }) {
  const modes = ['light', 'dark'].map((mode) => {
    const layers = artLayers({ theme, seed, ...LAYERS_ART_SIZE, mode });
    const roles = rolesFor(theme, layers.length);
    const last = Math.max(1, layers.length - 1);
    const veilAfter = roles.indexOf('land');
    return layers.map((svg, i) => {
      const depth = round3(i / last);
      const layer = svg.replace(/^<svg /, `<svg class="art-layer art-${mode}" data-role="${roles[i]}" `).replace('style="isolation:isolate">', `style="isolation:isolate;--depth:${depth}">`);
      const veil = i === veilAfter ? `<div class="art-veil art-${mode}"></div>` : '';
      if (roles[i] !== 'sky') return `${layer}${veil}`;
      const twin = svg.replace(/^<svg /, `<svg class="art-blur art-${mode}" `).replace(/ data-art-layer="\d+"/, '');
      return `${layer}${twin}`;
    }).join('');
  });
  return modes.join('');
}
