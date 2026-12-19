// What a page says about itself: its description, hero, navigation, sections, calls to action and plans. `readAbout` runs inside the
// page, read-only (it clicks, types, focuses and scrolls nothing, and reads no field value); the rest is plain functions on plain data.
// Nothing here masks text: a string is trimmed, its whitespace collapsed and its length capped, nothing else. Page text is data.
// No imports: `readAbout` is serialised into the page (digest.mjs hands it to page.evaluate), as page-facts.mjs does.

const PER_PAGE = 40; // printed lines of one page
const LINE_MAX = 160; // characters of one piece of text
const TOTAL = 120; // printed lines over all pages
const NOTHING = 'about: nothing found';
const LEFT_OUT = `about: left out (over the ${TOTAL}-line total)`;
// Dropped first to last when a page has more lines than it may keep; the hero and then the description are the last to go.
const DROP_ORDER = ['sections', 'plans', 'actions', 'nav'];

/**
 * Runs in the page and returns { description, hero: { heading, lead }, nav, sections: [{ heading, lead }], actions, plans: [{ name, price }] }.
 * Visible text only: an element that is `display: none`, `visibility: hidden`, of no size, or inside `aria-hidden="true"` is skipped.
 * Self-contained: it holds everything it uses. Every string is trimmed, whitespace-collapsed and cut at 500 characters (trimAbout cuts shorter).
 */
export function readAbout() {
  const MAX_TEXT = 500;
  const MAX_NAV = 12;
  const MAX_SECTIONS = 12;
  const MAX_ACTIONS = 6;
  const MAX_PLANS = 6;
  const PRIMARY = /(?:^|[\s_-])(?:primary|cta)(?:$|[\s_-])/i;
  const PRICE = /(?:[$€£¥]\s?\d[\d.,]*|\d[\d.,]*\s?(?:USD|EUR|GBP|[$€£¥]))(?:(?:\s*\/\s*|\s+(?:per|a|each)\s+)[a-z]+)?/i;
  const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  const shown = (el) => {
    if (el.closest('[aria-hidden="true"]')) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  };
  const textOf = (el) => clean(el.innerText);
  const nameOf = (el) => clean(el.getAttribute('aria-label')) || textOf(el) || clean(el.getAttribute('title'));
  const meta = (selector) => clean(document.querySelector(selector)?.getAttribute('content'));
  const sentence = (text) => /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;

  const flow = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, p')];
  // The text of the first shown paragraph under a heading, before the next heading.
  const firstUnder = (heading) => {
    for (let i = flow.indexOf(heading) + 1; i < flow.length && flow[i].localName === 'p'; i += 1) {
      if (shown(flow[i]) && textOf(flow[i]) !== '') return textOf(flow[i]);
    }
    return '';
  };

  const h1 = [...document.querySelectorAll('h1')].find(shown);
  const hero = { heading: h1 ? textOf(h1) : '', lead: h1 ? firstUnder(h1) : '' };

  const navEl = [...document.querySelectorAll('nav, [role="navigation"]')].find(shown);
  const navNames = navEl ? [...navEl.querySelectorAll('a[href]')].filter(shown).map(nameOf).filter(Boolean) : [];
  const nav = [...new Set(navNames)].slice(0, MAX_NAV);

  // Plans: the priced items (a list item, an article or a row) under the first heading that says pricing or plans.
  const plans = [];
  const planHeading = [...document.querySelectorAll('h1, h2, h3, h4')].find((h) => /pricing|plans/i.test(textOf(h)) && shown(h));
  const planArea = planHeading ? planHeading.closest('section') ?? planHeading.parentElement : null;
  for (const item of planArea ? planArea.querySelectorAll('li, article, tr') : []) {
    if (plans.length >= MAX_PLANS) break;
    if (!shown(item) || plans.some((plan) => plan.el.contains(item))) continue; // the outer item holds the inner one
    const text = textOf(item);
    const price = PRICE.exec(text)?.[0];
    if (!price) continue;
    const named = item.querySelector('h1, h2, h3, h4, h5, h6, strong, b');
    const name = named ? textOf(named) : clean(text.slice(0, text.indexOf(price))).replace(/[\s:\u2013\u2014-]+$/, '');
    if (name) plans.push({ el: item, name, price: clean(price) });
  }

  const sections = [];
  for (const h of flow) {
    if (sections.length >= MAX_SECTIONS) break;
    if (h.localName !== 'h2' || !shown(h) || plans.some((plan) => plan.el.contains(h))) continue;
    const heading = textOf(h);
    if (heading) sections.push({ heading, lead: sentence(firstUnder(h)) });
  }

  // Actions: buttons and links in the header, in the first screen of main, or marked primary by a class; never the navigation itself.
  const actions = [];
  for (const el of document.querySelectorAll('button, a[href], [role="button"]')) {
    if (actions.length >= MAX_ACTIONS) break;
    if (navEl?.contains(el)) continue;
    const marked = PRIMARY.test(el.getAttribute('class') ?? '') || el.hasAttribute('data-primary');
    const inHeader = el.closest('header') !== null;
    const firstScreen = el.closest('main') !== null && el.getBoundingClientRect().top < window.innerHeight;
    if (!(marked || inHeader || firstScreen) || !shown(el)) continue;
    const name = nameOf(el);
    if (name && !actions.includes(name)) actions.push(name);
  }

  return {
    description: meta('meta[name="description" i]') || meta('meta[property="og:description" i]'),
    hero,
    nav,
    sections,
    actions,
    plans: plans.map(({ name, price }) => ({ name, price })),
  };
}

// ---- plain data ----

// readAbout runs in the page's own JavaScript, so a hostile page can defeat its caps: what it returns is bounded again here, in Node.
const MAX_NAV = 12;
const MAX_SECTIONS = 12;
const MAX_ACTIONS = 6;
const MAX_PLANS = 8;
const NAME_MAX = 60; // characters of a navigation item, an action and a plan name
const PREFIX_FACTOR = 4; // a string is cut to this many times the limit before it is trimmed or split into characters

// One piece of text: only a string counts (anything else is ''), trimmed, whitespace collapsed, at most `max` characters (the last is `…` when it was cut).
function cut(text, max) {
  if (typeof text !== 'string') return '';
  const chars = [...text.slice(0, max * PREFIX_FACTOR).replace(/\s+/g, ' ').trim()];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
}

// Printed lines of a page, without the fallback line: one each for the description, the hero, the navigation, every section, the
// actions and every plan.
function contentLines(about) {
  const lines = [];
  if (about.description) lines.push(`  description: ${about.description}`);
  const { heading = '', lead = '' } = about.hero ?? {};
  if (heading || lead) lines.push(`  hero: ${[heading && `"${heading}"`, lead].filter(Boolean).join(' — ')}`);
  if (about.nav?.length > 0) lines.push(`  nav: ${about.nav.join(' | ')}`);
  for (const s of about.sections ?? []) lines.push(`  section "${s.heading}"${s.lead ? `: ${s.lead}` : ''}`);
  if (about.actions?.length > 0) lines.push(`  actions: ${about.actions.join(' | ')}`);
  for (const p of about.plans ?? []) lines.push(`  plan "${p.name}"${p.price ? `: ${p.price}` : ''}`);
  return lines;
}

/**
 * The printed form of one page's about: the lines under an `about:` header, `['about: nothing found']` when there are none, or
 * `['about: left out (over the 120-line total)']` for a page capAbouts marked `leftOut`.
 */
export function aboutLines(about) {
  if (about?.leftOut === true) return [LEFT_OUT];
  const lines = contentLines(about ?? {});
  return lines.length > 0 ? lines : [NOTHING];
}

/**
 * What readAbout returned, kept to the lines a page may hold: every string cut at `lineMax` characters (ending `…`), empty pieces left out
 * (so nothing at all is `{}`), and at most `perPage` printed lines. Over the cap, sections go first, then plans, actions and navigation,
 * then the hero, and the description last. Returns a new object.
 */
export function trimAbout(raw, { perPage = PER_PAGE, lineMax = LINE_MAX } = {}) {
  const text = (value) => cut(value, lineMax);
  const name = (value) => cut(value, Math.min(lineMax, NAME_MAX));
  // Only an array counts (anything else is empty), cut to `max` items before anything is read from them.
  const items = (list, max, keep) => (Array.isArray(list) ? list.slice(0, max) : []).map(keep).filter(Boolean);
  const about = {};
  const description = text(raw?.description);
  if (description) about.description = description;
  const hero = { heading: text(raw?.hero?.heading), lead: text(raw?.hero?.lead) };
  if (hero.heading || hero.lead) about.hero = hero;
  const nav = items(raw?.nav, MAX_NAV, name);
  if (nav.length > 0) about.nav = nav;
  const sections = items(raw?.sections, MAX_SECTIONS, (s) => (text(s?.heading) ? { heading: text(s.heading), lead: text(s.lead) } : null));
  if (sections.length > 0) about.sections = sections;
  const actions = items(raw?.actions, MAX_ACTIONS, name);
  if (actions.length > 0) about.actions = actions;
  const plans = items(raw?.plans, MAX_PLANS, (p) => (name(p?.name) ? { name: name(p.name), price: text(p.price) } : null));
  if (plans.length > 0) about.plans = plans;
  while (contentLines(about).length > perPage) {
    const key = DROP_ORDER.find((k) => about[k]?.length > 0);
    if (key) {
      about[key] = about[key].slice(0, -1);
      if (about[key].length === 0) delete about[key];
    } else if (about.hero) delete about.hero;
    else delete about.description;
  }
  return about;
}

/**
 * The pages with their about kept to `total` printed lines over all of them (aboutLines(about).length each), first pages first. A page
 * that no longer fits keeps its description and hero only, and when even those do not fit it keeps `{ leftOut: true }` (printed as
 * "left out", not "nothing found"; a page that had nothing keeps `{}`). A page with no `about` key (a wall) passes through. Returns new
 * page objects; nothing given is changed.
 */
export function capAbouts(pages, total = TOTAL) {
  let left = total;
  return pages.map((page) => {
    if (page.about === undefined) return page;
    const whole = aboutLines(page.about).length;
    if (whole <= left) {
      left -= whole;
      return page;
    }
    if (contentLines(page.about).length === 0) return page; // nothing to drop: it still says "nothing found"
    const brief = {};
    if (page.about.description) brief.description = page.about.description;
    if (page.about.hero) brief.hero = page.about.hero;
    const fits = Object.keys(brief).length > 0 && aboutLines(brief).length <= left;
    left -= fits ? aboutLines(brief).length : 0;
    return { ...page, about: fits ? brief : { leftOut: true } };
  });
}
