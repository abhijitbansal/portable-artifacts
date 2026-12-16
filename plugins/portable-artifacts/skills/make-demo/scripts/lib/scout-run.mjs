// The scout walk: the start URL, then the named `pages`, then plain links, breadth first, 6 pages in all (a page that cannot be used
// counts). Nothing is clicked, typed or submitted; a link is followed only when `isFollowable` says it is a look without a query
// (effects.mjs). A scout with a session (`state`) reads exactly as one without, but follows no links: it opens the start URL and the
// named pages only.
//
// A page that cannot be used is a page of scout.json with an empty `controls` and its reason in `wall`: `left to <origin>` (a redirect
// or a script moved it to another origin: no digest of that site, and the request to it was refused before it was sent unless the
// server redirected, see the tests), `did not load (<code>)`, `could not be read (<error name>)`, a wall reason, or `not signed in`.
// The first page unusable stops the scout (`{ ok: false, reason }`, nothing written); a later one is listed and the walk goes on.
// `skipped` lists links not followed, by reason.
// A hash that starts `#/` or `#!` is a route of its own page; a link to one is the same document and is not followed (page-identity.mjs).
import { classify, isFollowable } from './effects.mjs';
import { originsOf } from './spec.mjs';
import { visitPage } from './scout-page.mjs';
import { steppedLoad, mergeSteppedSeen } from './scout-stepped.mjs';
import { documentOf, pageIdentity } from './page-identity.mjs';
import { proposeBrand } from './brand.mjs';
import { viewportOf } from './viewport.mjs';
import { SCOUT_VERSION } from './plan-rows.mjs';
import { capAbouts } from './page-about.mjs';

export { writeScout } from './scout-write.mjs';

const MAX_PAGES = 6;
const SKIPPED_MAX = 100;

/** The start URL and the named pages as { url }; a named page with a danger word is left out and listed as skipped. */
function startQueue(spec, origins) {
  const start = spec.source.url;
  const queue = [{ url: start }];
  const skipped = [];
  (spec.pages ?? []).forEach((named) => {
    const url = new URL(named, start).href;
    const effect = classify({ do: 'goto', value: url, pageUrl: start, origins });
    if (effect.effect === 'danger') skipped.push({ name: 'named page', url, reason: `danger: ${effect.reason}` });
    else if (!queue.some((q) => pageIdentity(q.url) === pageIdentity(url))) queue.push({ url });
  });
  return { queue, skipped };
}

/** Sort the links of a read page: those to follow, and those skipped with a reason. A link to the same document is neither. */
function sortLinks({ links, linkLang, linkPage }, origins) {
  const follow = [];
  const skipped = [];
  for (const control of links.filter((c) => c.kind === 'link')) {
    const ctx = { pageUrl: linkPage, origins, lang: linkLang };
    if (control.effect !== 'look') skipped.push({ name: control.name, url: control.href, reason: `${control.effect}: ${control.reason}` });
    else if (isFollowable(control, ctx)) follow.push(control.href);
    else if (documentOf(control.href) !== documentOf(linkPage)) {
      skipped.push({ name: control.name, url: control.href, reason: 'look: on another origin of the demo, not followed' }); // a query link is change (effects.mjs)
    }
  }
  return { follow, skipped };
}

function addSkipped(list, more) {
  for (const entry of more) if (list.length < SKIPPED_MAX && !list.some((e) => e.url === entry.url)) list.push(entry);
}

async function walk(options, queue, skipped) {
  const { origins } = options;
  const pages = [];
  const shots = new Map();
  const queued = new Set(queue.map((q) => pageIdentity(q.url)));
  let brandFacts = null; // the first page's, for the brand proposal
  for (let i = 0; i < queue.length && pages.length < MAX_PAGES; i += 1) {
    const id = `p${pages.length + 1}`;
    const result = await visitPage(options.browser, { ...options, url: queue[i].url, id });
    if (!result.ok && pages.length === 0) return { stop: `the start page: ${result.wall}` };
    pages.push(result.entry);
    if (!result.ok) continue;
    if (pages.length === 1) brandFacts = result.brandFacts;
    if (result.shot) shots.set(id, result.shot);
    const sorted = sortLinks(result, origins);
    addSkipped(skipped, sorted.skipped);
    if (options.state !== null) continue; // signed in: a GET link on a live account can change it or end the session, so only the named pages are opened
    for (const href of sorted.follow) {
      if (!queued.has(pageIdentity(href))) {
        queued.add(pageIdentity(href));
        queue.push({ url: href });
      }
    }
  }
  return { pages, shots, brandFacts };
}

/**
 * Scout a demo. `spec` is a valid demo.json; `state` a stored sign-in or null. Returns { ok: true, scout, shots } or { ok: false, reason }.
 * Writes nothing: the caller writes (writeScout) when ok.
 */
export async function runScout({ browser, spec, state = null, now = () => new Date() }) {
  const origins = originsOf(spec);
  const options = { browser, origins, viewport: viewportOf(spec), state };
  const { queue, skipped } = startQueue(spec, origins);
  const walked = await walk(options, queue, skipped);
  if (walked.stop) return { ok: false, reason: walked.stop };
  const { stepped, seen } = await steppedLoad(browser, { ...options, url: spec.source.url });
  const brand = proposeBrand({ ...walked.brandFacts, url: walked.pages[0].url }, { rights: spec.rights });
  const scout = {
    version: SCOUT_VERSION,
    url: spec.source.url,
    origins,
    session: spec.session ?? null,
    named: (spec.pages ?? []).map((p) => new URL(p, spec.source.url).href),
    viewport: options.viewport, // a plan made for another size is stale (plan-rows.mjs)
    scoutedAt: now().toISOString(),
    stepped,
    brand, // null for third-party (a third party's brand is not taken); else { name, accent }, each with where it came from
    pages: capAbouts([mergeSteppedSeen(walked.pages[0], seen), ...walked.pages.slice(1)]), // the lines of `about` over all pages are capped, later pages first
    skipped,
  };
  return { ok: true, scout, shots: walked.shots };
}
