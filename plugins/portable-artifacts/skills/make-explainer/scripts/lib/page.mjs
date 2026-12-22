// Page assembly: one self-contained HTML file around the rendered sections.
// Theme CSS and fonts, the hero (with a leading tldr as its card), a contents
// list (4+ titled sections), the sections, and the inlined runtime. No network,
// no LLM. Every string from the spec goes through the markdown-lite renderer or
// escapeHtml.
import fs from 'node:fs';
import path from 'node:path';
import { themeCss, loadTheme, listThemes } from '../../shared/theme.mjs';
import { specTheme } from './default-theme.mjs';
import { pathJoin } from '../../shared/errors.mjs';
import { META_KEYS } from './schema.mjs';
import { SECTIONS } from './sections.mjs';
import { resolveOutput, pageSlug, assetsFolder } from './output.mjs';
import { slugify } from '../../shared/output.mjs';
import { loadSibling, SiblingError } from './siblings.mjs';
import { SectionErrors } from './section-errors.mjs';
import { isSlides, renderDeck } from './slides.mjs';
import { faviconLink } from '../../shared/icons.mjs';
import { generatorMeta, provenanceHtml, buildDate } from '../../shared/provenance.mjs';
import { toggleIcons, TOGGLE_CSS, TOGGLE_JS } from '../../shared/theme-toggle.mjs';
import { esc, inline, headingInline, plain, rawText, toneClass } from './render/ui.mjs';
import { CLASSIC } from './flavor.mjs';
import { characterFor, characterCss, grainCss, scrimCss, rootAttrs } from '../../shared/character.mjs';
import { artSvg, LAYERED_ART } from '../../shared/art.mjs';
import { deckArtPair } from './deck-art.mjs';
import { colophonHtml } from './colophon.mjs';
import { dataUri } from './image.mjs';
import { planHash, planKey } from './plan-hash.mjs';
import { saveBlock } from './render/plan-ui.mjs';
import { hasSimple, hasSimpleText, withSimple } from './simple.mjs';
import { dualText, titleHtml, simpleToggle, simpleHead } from './simple-view.mjs';
import { inlineCode } from './inline-code.mjs';
import { SCROLL_CSS, SCROLL_JS, SCROLL_HEAD_JS } from '../../shared/scroll/index.mjs';
import { STORY_LIMITS, HERO_IMAGE_REFUSAL, DEFAULT_DECK_TRANSITION, isStory, isStagesDeck, stageHtml, stageSteps, heroStage, layersArt, flatThemeMessage } from './story.mjs';

const TEMPLATES = { page: new URL('../../template/page.html', import.meta.url), slides: new URL('../../template/slides.html', import.meta.url) };
const BASE_CSS = new URL('../../template/base.css', import.meta.url);
const FLAVOR_CSS = new URL('../../template/flavors.css', import.meta.url);
const CHARACTER_CSS = new URL('../../template/character.css', import.meta.url);
const DECK_FLAVOR_CSS = new URL('../../template/deck-flavors.css', import.meta.url);
const DECK_ART_CSS = new URL('../../template/deck-art.css', import.meta.url);
const ART = { width: 1280, height: 720 };
const SLIDES_JS = new URL('../../template/slides.js', import.meta.url);
const PA_LIB = new URL('../../template/pa-lib.js', import.meta.url);
const RUNTIME = new URL('../../template/runtime.js', import.meta.url);
const STORY_CSS = new URL('../../template/story.css', import.meta.url);
const STORY_JS = new URL('../../template/story.js', import.meta.url);
const DECK_SCROLL_CSS = new URL('../../template/deck-scroll.css', import.meta.url);
const TOC_MIN = 4;
const MAX_ID = 40;

export class BuildError extends Error {
  constructor(errors) {
    super(errors.map((e) => `${e.path || '(root)'}: ${e.message}`).join('\n'));
    this.name = 'BuildError';
    this.errors = errors;
  }
}

/** The page's Content-Security-Policy: no network; media from disk only when a motion section needs it. */
export function contentSecurityPolicy(spec) {
  const base = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:";
  return spec.sections.some((s) => s.type === 'motion') ? `${base}; media-src 'self' file: blob:` : base;
}

const slugOf = (title) => slugify(rawText(title), '').slice(0, MAX_ID).replace(/-+$/, '');

// Explicit ids are kept; the rest come from the title (or "section-N"), get the
// "s-" prefix when they would start with a digit, and are made unique with a
// numeric suffix applied to that final id. A generated id also avoids every
// "<id>-title" heading id already taken.
export function sectionIds(sections) {
  const taken = new Set();
  for (const s of sections) {
    if (s.id !== undefined) {
      taken.add(s.id);
      taken.add(`${s.id}-title`);
    }
  }
  return sections.map((s, i) => {
    if (s.id !== undefined) return s.id;
    const slug = (s.title !== undefined && slugOf(s.title)) || `section-${i + 1}`;
    const base = /^[a-z]/.test(slug) ? slug : `s-${slug}`;
    let id = base;
    for (let n = 2; taken.has(id) || taken.has(`${id}-title`); n++) id = `${base}-${n}`;
    taken.add(id);
    taken.add(`${id}-title`);
    return id;
  });
}

// Heading ids: "<id>-title", numbered when an explicit section id already
// claims that name, so no two elements on the page share an id.
export function headingIds(ids) {
  const taken = new Set(ids);
  return ids.map((id) => {
    let h = `${id}-title`;
    for (let n = 2; taken.has(h); n++) h = `${id}-title-${n}`;
    taken.add(h);
    return h;
  });
}

function renderBody(section, i, def, ctx) {
  try {
    return def.render(section, ctx);
  } catch (e) {
    throw new BuildError([{ path: pathJoin('sections', i), message: e.message }]);
  }
}

// Async work a section type needs before its synchronous render.
// A SiblingError (a missing skill) passes through unchanged; section-relative errors get the section's path.
async function prepareSection(section, i, def, ctx) {
  try {
    await def.prepare(section, ctx, i);
  } catch (e) {
    if (e instanceof SiblingError) throw e;
    const at = pathJoin('sections', i);
    if (e instanceof SectionErrors) throw new BuildError(e.errors.map((x) => ({ path: pathJoin(at, x.path), message: x.message })));
    throw new BuildError([{ path: at, message: e.message }]);
  }
}

// Stylesheets and scripts a section type ships once per page, only when the page has one. Types that ship the
// same stylesheet or script (the answerable plan types) share one copy.
function sectionPageParts(spec, ctx) {
  const css = new Set();
  const js = new Set();
  for (const type of new Set(spec.sections.map((s) => s.type))) {
    const part = SECTIONS[type].page?.(ctx);
    if (!part) continue;
    css.add(part.css);
    for (const code of part.js) js.add(code);
  }
  return {
    SECTIONCSS: css.size > 0 ? `<style>\n${[...css].join('\n')}\n</style>` : '',
    SECTIONJS: [...js].map((code) => `<script>\n${inlineCode(code)}\n</script>`).join('\n'),
  };
}

// The small label above a heading; only a section that shows its own title gets one.
const eyebrow = (section) => (section.label === undefined ? '' : `<p class="sec-eyebrow pa-label">${plain(section.label)}</p>\n`);

// A section with simple text (simple.mjs) renders its body twice, normal then simple; one without renders as before.
// `view` is the section as the simple view shows it, or null.
function renderBodies(section, view, i, def, ctx) {
  const body = renderBody(section, i, def, ctx);
  return view === null ? body : dualText(body, renderBody(view, i, def, ctx));
}
const simpleView = (section) => (hasSimpleText(section) ? withSimple(section) : null);

// `alt`: the section sits on the alternating surface band (every second visual section). `grouped`: it sits inside a
// media group, which is the band, so it takes no band of its own and no numeral. Width and numeral classes follow the
// older ones: `sec-wide` / `sec-full` from the registry's width, `sec-num` on a titled wide section (the numeral
// rules in flavors.css key on it, so a page numbers its chapters, not every heading). A full section draws none: its
// numeral would not show on the inverted band, and the visible numbers would skip.
// A story page's section with a scroll moment (story.mjs) pins its heading with its body: the heading sits under
// .pa-pin, so the section draws no numeral and never sits on a surface band (the pin is the stage).
function renderSection(section, i, id, titleId, def, ctx, alt = false, grouped = false) {
  const view = simpleView(section);
  const body = renderBodies(section, view, i, def, ctx);
  const staged = ctx.story === true && section.scroll !== undefined;
  const hasHeading = section.title !== undefined && !def.ownHeading;
  const widthClass = def.width === 'text' ? '' : ` sec-${def.width}${def.width === 'full' ? ' sec-band' : ''}`;
  const numClass = hasHeading && def.width === 'wide' && !grouped && !staged ? ' sec-num' : '';
  const heading = hasHeading
    ? `${eyebrow(section)}<h2 class="sec-title" id="${esc(titleId)}">${titleHtml(section, view)}<a class="anchor" href="#${esc(id)}" aria-label="Link to this section: ${plain(section.title)}">#</a></h2>\n`
    : '';
  const labelled = hasHeading ? ` aria-labelledby="${esc(titleId)}"` : '';
  const classes = `sec sec-${section.type}${alt && !staged ? ' sec-alt' : ''}${widthClass}${numClass}${staged ? ' sec-staged' : ''}`;
  const inner = staged
    ? stageHtml({ moment: section.scroll.moment, length: section.scroll.length ?? STORY_LIMITS.defaultLengthSvh, steps: stageSteps(section), inner: `${heading}${body}` })
    : `${heading}${body}`;
  return `<section class="${classes}" id="${esc(id)}"${labelled}>\n${inner}\n</section>`;
}

// A leading tldr is the hero's card: same body, the section id kept for deep links, the tone on the card.
// The label is the card's visible heading; with a label the title stays for screen readers only (it names
// the region), because the lead sentence already states the verdict. Without a label the title shows.
function renderHeroTldr(section, id, titleId, ctx) {
  const view = simpleView(section);
  const body = renderBodies(section, view, 0, SECTIONS.tldr, ctx);
  const hidden = section.label === undefined ? '' : ' sr-only';
  const title = section.title === undefined ? '' : `<h2 class="hero-tldr-title${hidden}" id="${esc(titleId)}">${titleHtml(section, view)}</h2>\n`;
  const name = section.label === undefined ? 'Summary' : plain(section.label);
  const labelled = section.title === undefined ? ` aria-label="${name}"` : ` aria-labelledby="${esc(titleId)}"`;
  const tone = section.tone === undefined ? '' : ` ${toneClass(section.tone)}`;
  return `<div class="hero-tldr${tone}" id="${esc(id)}" role="region"${labelled}>\n${eyebrow(section)}${title}${body}\n</div>`;
}

// Plan mode: the sections a reader answers. A page that has one carries the plan's key (the answers' storage
// namespace) and its hash on <html>; the answers validator (answers.mjs) recomputes both from the spec.
const PLAN_ITEM_TYPES = new Set(['decision', 'approval', 'question', 'verdict']);
const hasPlanItems = (spec) => spec.sections.some((s) => PLAN_ITEM_TYPES.has(s.type));
const planAttrs = (spec, slides) => (slides || !hasPlanItems(spec)
  ? ''
  : ` data-plan-key="${esc(planKey(spec))}" data-plan-hash="${planHash(spec)}"`);

// Review links name the section they point at: explicit id -> link text as escaped HTML. The title or label when
// there is one, else the start of its question, item or text as plain text, cut at a word near LINK_CHARS.
const LINK_CHARS = 60;
function clip(text) {
  const flat = rawText(text).replace(/\s+/g, ' ').trim();
  if ([...flat].length <= LINK_CHARS) return esc(flat);
  const cut = [...flat].slice(0, LINK_CHARS).join('');
  const space = cut.lastIndexOf(' ');
  return `${esc((space > LINK_CHARS / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:]+$/, ''))}…`;
}
function linkText(s) {
  const name = s.title ?? s.label;
  if (name !== undefined) return headingInline(name);
  const words = [s.question, s.item, s.text].find((x) => typeof x === 'string');
  return words === undefined ? undefined : clip(words);
}
const linkTargets = (sections) => new Map(sections
  .filter((s) => s.id !== undefined && linkText(s) !== undefined)
  .map((s) => [s.id, linkText(s)]));

function renderMeta(meta) {
  const entries = META_KEYS.filter((k) => meta?.[k] !== undefined);
  if (entries.length === 0) return '';
  const items = entries.map((k) => `<div class="m-${k}"><dt>${k[0].toUpperCase()}${k.slice(1)}</dt><dd>${esc(meta[k])}</dd></div>`);
  return `<dl class="meta">\n${items.join('\n')}\n</dl>`;
}

// `extra` is a block that rides along under the list (a plan page's Save button), so it is as sticky as the list.
function renderToc(entries, extra = '') {
  if (entries.length < TOC_MIN) return '';
  const items = entries.map(({ id, title, label }) => `<li><a href="#${esc(id)}">${plain(label ?? title)}</a></li>`);
  return `<nav class="toc" aria-label="Contents">\n<details open>\n<summary>Contents</summary>\n<ol>\n${items.join('\n')}\n</ol>\n</details>${extra === '' ? '' : `\n${extra}`}\n</nav>`;
}

async function loadIcons(spec) {
  const used = spec.sections.some((s) => s.type === 'cards' && s.items.some((c) => c.icon !== undefined));
  if (!used) return null;
  try {
    return await loadSibling('make-diagram', 'scripts/lib/icons.mjs');
  } catch (e) {
    if (e instanceof SiblingError) throw new BuildError([{ path: 'sections', message: `icons need the make-diagram skill: ${e.message}` }]);
    throw e;
  }
}

function unsupported(spec) {
  const errors = [];
  spec.sections.forEach((s, i) => {
    if (!Object.hasOwn(SECTIONS, s.type)) {
      errors.push({ path: pathJoin(pathJoin('sections', i), 'type'), message: `no renderer for section type ${JSON.stringify(s.type)}; remove the section or use another type` });
    }
  });
  return errors;
}

// Visual sections (a registry `band` flag) alternate onto a surface band, starting with the first: 1st, 3rd, ...
// A section that is a band already (a full quote, a media group) is never one of them: those types carry no `band` flag.
function altFlags(sections) {
  let visual = 0;
  return sections.map((s) => SECTIONS[s.type].band && visual++ % 2 === 0);
}

const MEDIA_TYPES = new Set(['image', 'motion']);
/** Runs of two or more consecutive image or motion sections (mixed runs count): [{ start, end }], end exclusive. */
export function mediaRuns(sections) {
  const runs = [];
  for (let i = 0; i < sections.length;) {
    if (!MEDIA_TYPES.has(sections[i].type)) { i++; continue; }
    let end = i + 1;
    while (end < sections.length && MEDIA_TYPES.has(sections[end].type)) end++;
    if (end - i >= 2) runs.push({ start: i, end });
    i = end;
  }
  return runs;
}

// A media run becomes one band with the sections inside it, so look-alike clips read as one gallery, not five blocks.
function groupMedia(sections, rendered) {
  const runs = new Map(mediaRuns(sections).map((r) => [r.start, r.end]));
  const out = [];
  for (let i = 0; i < rendered.length; i++) {
    const end = runs.get(i);
    if (end === undefined) { out.push(rendered[i]); continue; }
    out.push(`<div class="sec-group sec-band" data-count="${end - i}">\n${rendered.slice(i, end).join('\n')}\n</div>`);
    i = end - 1;
  }
  return out;
}

// Procedural art for one slot: one drawing per colour mode, the stylesheet shows the one that matches.
function artPair(theme, seed, size) {
  const drawing = (mode) => artSvg({ theme: theme.name, seed, ...size, mode }).replace(/^<svg /, `<svg class="art-${mode}" `);
  return `${drawing('light')}${drawing('dark')}`;
}

// The hero's art, seeded from the title. Decorative, so hidden from assistive tech.
// With a returned image (build.mjs --image-api) it replaces the procedural pair.
function heroArt(spec, theme, image, layered) {
  if (layered) return `<div class="hero-art art-layers" aria-hidden="true">${layersArt({ theme: theme.name, seed: spec.title })}</div>`;
  const inner = image ? `<img src="${dataUri(image)}" alt="" role="presentation">` : artPair(theme, spec.title, ART);
  return `<div class="hero-art" aria-hidden="true">${inner}</div>`;
}

// The layers moment (story.mjs) needs art that is drawn in layers, and the theme can be overridden at build time,
// so this is checked here and not in validateSpec. A hero image from --image-api would replace the layers.
function checkHeroLayers(spec, themeName, heroImage) {
  if (!isStory(spec) || !spec.hero?.scroll) return;
  if (!LAYERED_ART.includes(themeName)) throw new BuildError([{ path: 'hero.scroll', message: flatThemeMessage(themeName) }]);
  if (heroImage) throw new BuildError([{ path: 'hero.scroll', message: HERO_IMAGE_REFUSAL }]);
}

// The page layout: hero pieces, the contents list and the sections.
function pageParts(spec, ctx, ids) {
  const titleIds = headingIds(ids);
  // A tldr that is the only section stays in <main>: the skip link then still lands on content.
  const heroTldr = spec.sections[0].type === 'tldr' && spec.sections.length > 1;
  const alt = altFlags(spec.sections);
  const grouped = new Set(mediaRuns(spec.sections).flatMap(({ start, end }) => Array.from({ length: end - start }, (_, k) => start + k)));
  const rendered = spec.sections.map((section, i) => (heroTldr && i === 0
    ? ''
    : renderSection(section, i, ids[i], titleIds[i], SECTIONS[section.type], ctx, alt[i], grouped.has(i))));
  const tocEntries = spec.sections
    .map((s, i) => ({ id: ids[i], title: s.title, label: s.label, own: SECTIONS[s.type].ownHeading }))
    .filter((e) => e.title !== undefined && !e.own);
  const answerable = hasPlanItems(spec);
  const toc = renderToc(tocEntries, answerable ? saveBlock() : '');
  return {
    BODYCLASS: toc ? 'has-toc' : '',
    H1: inline(spec.title),
    SUBTITLE: spec.subtitle === undefined ? '' : `<p class="subtitle">${inline(spec.subtitle)}</p>`,
    META: renderMeta(spec.meta),
    HEROTLDR: heroTldr ? renderHeroTldr(spec.sections[0], ids[0], titleIds[0], ctx) : '',
    // No contents list to sit in: the Save button stands alone (fixed to the corner by CSS).
    TOC: toc || (answerable ? saveBlock({ solo: true }) : ''),
    SECTIONS: groupMedia(spec.sections, rendered).filter(Boolean).join('\n'),
  };
}

// The slide layout: the whole deck is one marker. Every deck's first and last slides get full-bleed art in its
// theme's own style, seeded from the title and the slide number so the two drawings (and their svg ids) differ.
function deckParts(spec, ctx) {
  const rendered = spec.sections.map((section, i) => {
    const def = SECTIONS[section.type];
    const view = simpleView(section);
    return { section, ownHeading: def.ownHeading, body: renderBody(section, i, def, ctx), simple: view === null ? undefined : { view, body: renderBody(view, i, def, ctx) } };
  });
  const artFor = (n) => deckArtPair(ctx.theme.name, `${spec.title}${n}`);
  const transition = isStagesDeck(spec) ? spec.deck.transition ?? DEFAULT_DECK_TRANSITION : undefined;
  return { DECK: renderDeck({ spec, rendered, metaHtml: renderMeta(spec.meta), slug: ctx.slug, footerHtml: ctx.deckFooter, artFor, transition }) };
}

// What the scroll-stages deck adds (story.mjs isStagesDeck): the head script that arms scrolling before first paint, the
// stage and deck stylesheets, and the engine, defined before the slides script that mounts it on the deck. A snap deck gets
// three empty strings, so it keeps its bytes.
function deckScrollParts(spec) {
  if (!isStagesDeck(spec)) return { SCROLLHEAD: '', DECKSCROLLCSS: '', DECKSCROLLJS: '' };
  return {
    SCROLLHEAD: `<script>${inlineCode(SCROLL_HEAD_JS)}</script>`,
    DECKSCROLLCSS: `<style>\n${SCROLL_CSS}\n${readCss(DECK_SCROLL_CSS)}\n</style>`,
    DECKSCROLLJS: `<script>\n${inlineCode(SCROLL_JS)}\n</script>\n`,
  };
}

const readCss = (url) => fs.readFileSync(url, 'utf8').replace(/\n$/, '');

// Stylesheets after the template's own. Every deck gets the art sheet (title and closing slides) and the scrim, so
// every theme draws art; a flavored page gets the flavor sheet, and a flavored deck gets it too (its section
// treatments are shared) plus the deck flavor sheet. A classic page or deck gets the classic character sheet when its
// pack has knobs. The film grain is the shared rule, for every family whose pack asks for it.
function flavorSheets(flavor, slides, character) {
  const flavored = flavor !== CLASSIC;
  const sheets = [];
  if (flavored) sheets.push(readCss(FLAVOR_CSS));
  else if (character.knobs) sheets.push(readCss(CHARACTER_CSS));
  if (character.knobs?.grain > 0) sheets.push(grainCss('html[data-flavor] body'));
  if (slides) sheets.push(scrimCss(character), readCss(DECK_ART_CSS), ...(flavored ? [readCss(DECK_FLAVOR_CSS)] : []));
  return sheets.length === 0 ? '' : `<style>\n${sheets.join('\n')}\n</style>`;
}

// The theme tokens, then the pack's own block (knobs, phone step-down, card inks) when it has one. The knobs sit on
// :root[data-flavor], the specificity the flavor sheet's own rules were written against.
function themeWithCharacter(themeData, character) {
  const block = characterCss(character, { scope: ':root[data-flavor]' });
  return block === '' ? themeCss(themeData) : `${themeCss(themeData)}\n${block}`;
}

// What a story page adds (story.mjs): the layout attribute, the head script that arms scrolling before first paint, the
// stage and story stylesheets, and the engine with the story script that mounts it. A standard page gets four empty strings.
// A layers hero also gets the deck's scrim (the plate the title sits on), the one place a page uses it.
function storyParts(spec, character) {
  if (!isStory(spec)) return { LAYOUTATTR: '', SCROLLHEAD: '', STORYCSS: '', STORYJS: '' };
  const scrim = spec.hero?.scroll ? `${scrimCss(character)}\n` : '';
  return {
    LAYOUTATTR: ' data-layout="story"',
    SCROLLHEAD: `<script>${inlineCode(SCROLL_HEAD_JS)}</script>`,
    STORYCSS: `<style>\n${SCROLL_CSS}\n${scrim}${readCss(STORY_CSS)}\n</style>`,
    STORYJS: `<script>\n${inlineCode(SCROLL_JS)}\n</script>\n<script>\n${inlineCode(fs.readFileSync(STORY_JS, 'utf8'))}\n</script>\n`,
  };
}

/**
 * The finished page for a validated spec.
 * `dir` is the spec's folder (file references resolve against it), `theme`
 * overrides spec.theme, `out` is the destination (file.html or directory; the
 * default output rules apply when omitted), `heroImage` ({ mime, bytes }, or an async function of `{ assets }` returning one, called last) replaces the page hero's
 * procedural art.
 * -> { html, assets: [{ from, to } or { content, to }] } with absolute paths; nothing is written.
 * Throws BuildError (path + message list) when a section cannot be rendered.
 */
export async function buildPage(spec, { dir = process.cwd(), theme, out, env = process.env, heroImage } = {}) {
  const problems = unsupported(spec);
  if (problems.length > 0) throw new BuildError(problems);
  // A user-added theme file may carry a display name, or none. The deck art and the charts look the theme up by name,
  // so it then goes by its file's name. A name that is a shipped theme's stays: the copy keeps that theme's character.
  const themeKey = theme ?? specTheme(spec);
  const loaded = loadTheme(themeKey);
  const themeData = listThemes().includes(loaded.name) ? loaded : { ...loaded, name: themeKey };
  if (!isSlides(spec)) checkHeroLayers(spec, themeData.name, heroImage);
  const target = resolveOutput({ out, title: spec.title, env });
  const slug = pageSlug(target);
  const slides = isSlides(spec);
  const ids = sectionIds(spec.sections);
  const character = characterFor(themeData);
  const flavor = character.family;
  const footer = `<footer class="pa-footer">${provenanceHtml('make-explainer', spec.generatedBy, buildDate(env))}<p class="pa-theme">Theme: ${esc(themeData.name)}</p></footer>`;
  const ctx = {
    theme: themeData,
    dir,
    outDir: path.dirname(target),
    assetsDir: assetsFolder(target),
    slug,
    mode: slides ? 'slides' : 'page',
    idFor: slides ? (_section, i) => `slide-${i + 2}` : (_section, i) => ids[i],
    icons: await loadIcons(spec),
    env,
    footer,
    deckFooter: colophonHtml('make-explainer', spec.generatedBy, buildDate(env), themeData.name),
    targets: linkTargets(spec.sections),
    story: !slides && isStory(spec),
  };

  const assets = [];
  for (const [i, section] of spec.sections.entries()) {
    const def = SECTIONS[section.type];
    if (def.prepare) await prepareSection(section, i, def, ctx);
    if (def.assets) assets.push(...(await def.assets(section, ctx)).map((a) => ({ ...a, at: `sections[${i}]` })));
  }
  const flavored = flavor !== CLASSIC;
  const layout = slides ? deckParts(spec, ctx) : pageParts(spec, ctx, ids);
  const heroLayers = ctx.story && spec.hero?.scroll !== undefined;
  const heroStageParts = heroStage(heroLayers ? spec.hero.scroll : undefined);

  const parts = {
    CSP: esc(contentSecurityPolicy(spec)),
    TITLE: plain(spec.title),
    FAVICON: faviconLink('make-explainer', themeData),
    GENERATOR: generatorMeta('make-explainer', spec.generatedBy),
    TOGGLE_ICONS: toggleIcons(),
    TOGGLE_CSS,
    TOGGLE_JS: inlineCode(TOGGLE_JS),
    FOOTER: footer,
    THEME: themeWithCharacter(themeData, character),
    BASECSS: fs.readFileSync(BASE_CSS, 'utf8').replace(/\n$/, ''),
    FLAVOR: flavor,
    THEMENAME: esc(themeData.name),
    PRESETATTR: spec.preset === undefined ? '' : ` data-preset="${esc(spec.preset)}"`,
    PLANATTRS: planAttrs(spec, slides),
    CHARATTRS: rootAttrs(character),
    FLAVORCSS: flavorSheets(flavor, slides, character),
    SIMPLEHEAD: hasSimple(spec) ? simpleHead() : '',
    SIMPLETOGGLE: hasSimple(spec) ? simpleToggle() : '',
    HEROART: flavored && !slides ? heroArt(spec, themeData, typeof heroImage === 'function' ? undefined : heroImage, heroLayers) : '',
    HEROSTAGEOPEN: heroStageParts.open,
    HEROSTAGECLOSE: heroStageParts.close,
    ...layout,
    ...(ctx.story ? storyParts(spec, character) : {}),
    ...(slides ? deckScrollParts(spec) : {}),
    ...sectionPageParts(spec, ctx),
    PALIB: inlineCode(fs.readFileSync(PA_LIB, 'utf8')),
    SLIDESJS: slides ? inlineCode(fs.readFileSync(SLIDES_JS, 'utf8')) : '',
    RUNTIME: inlineCode(fs.readFileSync(RUNTIME, 'utf8')),
  };
  // One pass: a value that contains "<!--@X-->" is never substituted again.
  const template = fs.readFileSync(TEMPLATES[ctx.mode], 'utf8');
  const fill = (values) => template.replace(/<!--@(\w+)-->/g, (_, key) => values[key] ?? '');
  const html = fill(parts);
  // Everything that can throw has run. Only now may a provider be asked for the image (it may call the network);
  // the hero art is then swapped in by a pure string operation.
  const image = typeof heroImage === 'function' && parts.HEROART !== '' ? await heroImage({ assets }) : undefined;
  return { html: image ? fill({ ...parts, HEROART: heroArt(spec, themeData, image) }) : html, assets };
}
