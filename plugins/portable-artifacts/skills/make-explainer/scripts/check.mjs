#!/usr/bin/env node
// node scripts/check.mjs <page.html> [--json] [--shots <dir>]
// Opens a built page at 1280, 390 and 1800 px and fails on console errors or warnings, a page that scrolls
// sideways, elements wider than the page (outside a scrolling region), content clipped sideways inside a
// slide (a slide hides what overflows it, so the page-level checks cannot see that), a deck that cannot
// reach its last slide with the arrow keys or whose counter disagrees, a number-plus-unit token that wraps
// across two lines, a KPI value wider than its tile (a page with a Simple English toggle is measured a second
// time at each width with the toggle pressed; those problems say "(simple)"), a diagram whose viewer did not mount,
// and a Present overlay that cannot be clicked, will not open or will not close on Esc, a diagram that scrolls
// sideways with its cue line hidden, and (over loopback http, once) a checklist whose ticks are not saved under
// pa-checklist:<key>, do not survive a reload, or are not cleared by Reset. At 390 px a deck slide whose table
// scrolls vertically inside its frame is a warning (printed, never a failure). One probe that crashes is reported
// as such and the rest of the viewport still runs.
// A page with scroll stages (.pa-stage, or a deck with data-scroll="stages") gets three more passes in the same
// browser, each judged against the text the reduced-motion pass found hidden by design: motion on at 1280 and 390
// (every stage scrolled to 0, 25, 50, 75 and 100 % of its own range; a stage whose --p never moves, is not pinned
// mid-range or does not end at 1 is a stalled stage, and text still hidden after scrolling to the end fails), no
// JavaScript at 1280 (text a script reveals, anything sticky or fixed in a stage) and print at 1280 from the middle
// of the first stage (anything hidden, anything sticky). A page with no stage runs none of them. A scroll-stages deck
// (data-scroll="stages") samples its first three covered slides at the five stops, then runs the arrow-key walk again with
// motion on; a table head or checklist bar that sticks inside a slide is not a stuck element, the slide itself is judged.
// A stage with a reel (a card list marked data-pa-reel, whose cards slide sideways inside the pin) is also scrolled to
// one stop per card, and the end-of-scroll rule has one exception: text clipped by that stage's own pin inside a reel card is
// accepted when the card was wholly inside the pin at one or more of those stops. A card that was never wholly in view is
// reported by name, and so is anything in a reel that is hidden any other way.
// --shots <dir> then writes one PNG per viewport (390, 1280) and colour scheme (light, dark) into <dir> through
// shared/shot.mjs, plus scroll-<width>-<stop>.png at the five stops of a scroll page, and prints each path: open
// them and look before you report.
// exit 0 ok or skipped (no browser), 1 problems, 2 usage/IO
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, BrowserUnavailable } from './lib/browser.mjs';
import { skipHint } from './lib/doctor-hint.mjs';
import { takeShots } from './lib/shots.mjs';
import { probe as probePersistence, servedPage } from './lib/persistence-probe.mjs';
import { tableScrollProbe, diagramCueProbe, tableScrollMessage, diagramCueMessage, PHONE_MAX_WIDTH } from './lib/viewport-probes.mjs';
import { startServer } from '../shared/shot.mjs';
import { warnIfStaleCopy } from '../shared/stale-copy.mjs';
import { nowrapProblems, overflowProblems } from '../shared/nowrap-probe.mjs';
import { SCROLL_STOPS, stagesProbe, hiddenTextProbe, stuckProbe, newlyHidden, settleReels, unseenCards, reelStops, reelCardsProbe, scrollTo, stopProblems } from '../shared/scroll/probe.mjs';
import { ensureOutputFolder, writeFileReplacing } from '../shared/write-file.mjs';
import { UsageError, parseCli, exitUsage } from '../shared/cli.mjs';

const USAGE = 'node scripts/check.mjs <page.html> [--json] [--shots <dir>]';
const OPTIONS = { json: { type: 'boolean' }, shots: { type: 'string' } };
const VIEWPORTS = [{ width: 1280, height: 900 }, { width: 390, height: 780 }, { width: 1800, height: 1000 }];
const READY_MS = 5000;
const ACTION_MS = 5000; // default timeout for every page action and navigation
const SETTLE_MS = 2000; // a state change the runtime makes at once (slide, overlay)
const CLICK_MS = 1500; // a button that something else covers is not going to uncover itself
const PRESENT_CLICK_MS = 5000; // a button that nothing covers may just be slow (a loaded CI machine); inside the watchdog
const WATCHDOG_MS = 60000; // wall-clock cap for the whole check
const SCROLL_EXTRA_MS = 30000; // added to the cap for a page with scroll stages: it gets the motion, no-JS and print passes
const MAX_SCROLL_REPORTS = 5; // hidden or sticky elements named per scroll pass
const MAX_DECK_STAGES = 3; // covered slides of a scroll-stages deck sampled at the five stops
const OVERFLOW_TOLERANCE_PX = 1;
const MAX_WIDE_ELEMENTS = 3;
const MAX_CLIPPED = 3;
const MAX_OVERLAYS = 5;
const MAX_NUMBER_PROBLEMS = 3;
const TIMED_OUT = Symbol('timed out');
const firstLine = (e) => String(e?.message ?? e).split('\n')[0];
// Chromium on a GPU machine reports its own GL driver performance hints ("GPU stall due to ReadPixels") as warnings;
// they say nothing about the page, so they are the one warning a check lets through.
const GL_DRIVER_PERFORMANCE_HINT = /^\[\.WebGL-[^\]]*\]GL Driver Message \([^)]*Performance/;
/** True when a console message of this type is a problem with the page: every error, and every warning except a GL driver performance hint. */
export function isConsoleProblem(type, text) {
  if (type === 'error') return true;
  return type === 'warning' && !GL_DRIVER_PERFORMANCE_HINT.test(text);
}
const article = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

// Runs in the page. Two lists of elements that stick out sideways:
// wide: right edge past the page, outside any scrolling or clipping ancestor (a table wrapper, a code block,
//   a diagram slot scrolls on its own and is by design). <body> does not count as such an ancestor: an
//   overflow-x on it hides the overflow instead of containing it.
// clipped: in a deck, right edge past its slide, outside a region that scrolls on its own. The slide itself
//   clips sideways, so the page-level probe takes everything in a slide for contained.
const overflowProbe = ({ tol, max, maxClipped }) => {
  const describe = (el) => (el.id ? `#${el.id}` : `<${el.tagName.toLowerCase()}${el.classList.length ? `.${el.classList[0]}` : ''}>`);
  const scrolls = (el) => ['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(el).overflowX);
  const unseen = (el) => el.closest('[hidden], dialog:not([open])'); // a slide that is not current is inert but laid out
  const containedBelow = (el, top) => {
    for (let a = el.parentElement; a && a !== top; a = a.parentElement) if (scrolls(a)) return true;
    return false;
  };
  const wide = [];
  const limit = window.innerWidth + tol;
  for (const el of document.body.querySelectorAll('*')) {
    if (wide.length >= max) break;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.right <= limit || el.closest('[hidden], [inert], dialog:not([open])')) continue;
    if (getComputedStyle(el).position === 'fixed') continue;
    let contained = false;
    for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      if (scrolls(a)) { contained = true; break; }
    }
    if (!contained) wide.push({ what: describe(el), width: Math.round(r.width) });
  }
  const clipped = [];
  [...document.querySelectorAll('[data-deck] .slide')].forEach((slide, i) => {
    const edge = slide.getBoundingClientRect().right + tol;
    for (const el of slide.querySelectorAll('*')) {
      if (clipped.length >= maxClipped) return;
      if (el.ownerSVGElement) continue; // an svg is judged as a whole; its parts clip to it
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.right <= edge || unseen(el)) continue;
      if (getComputedStyle(el).position === 'fixed' || containedBelow(el, slide)) continue;
      clipped.push({ slide: i + 1, what: describe(el), width: Math.round(r.width) });
    }
  });
  return { wide, clipped };
};

const pageFits = () => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth });

const deckState = () => {
  const deck = document.querySelector('[data-deck]');
  if (!deck) return null;
  return { total: Number(deck.dataset.total), current: Number(deck.dataset.current) };
};

// Press next to the end; the last slide must be current and the counter must read "N / N".
async function checkDeck(page, label, problems, tally) {
  const { total } = await page.evaluate(deckState);
  tally.slides = total;
  for (let i = 1; i < total; i++) await page.keyboard.press('ArrowRight');
  try {
    await page.waitForFunction((n) => Number(document.querySelector('[data-deck]').dataset.current) === n, total, { timeout: SETTLE_MS });
  } catch {
    const { current } = await page.evaluate(deckState);
    problems.push(`${label}: the deck stopped at slide ${current} of ${total} after the arrow keys; expected slide ${total} of ${total}`);
    return;
  }
  const counter = await page.evaluate(() => document.querySelector('.deck-count').textContent.replace(/\s+/g, ' ').trim());
  if (counter !== `${total} / ${total}`) problems.push(`${label}: on the last slide the counter reads "${counter}", expected "${total} / ${total}"`);
}

// Numbers stay on one line: no number-plus-unit token ("87%", "1,204 ms") may span two lines, and no KPI
// value may be wider than its tile (nowrap keeps it on one line, so a value that is too long spills instead).
async function checkNumbers(page, label, problems) {
  for (const { text } of (await nowrapProblems(page)).slice(0, MAX_NUMBER_PROBLEMS)) {
    problems.push(`${label}: a number-plus-unit token wraps across lines: "${text}"`);
  }
  for (const { text } of (await overflowProblems(page, '.kpi-value')).slice(0, MAX_NUMBER_PROBLEMS)) {
    problems.push(`${label}: a KPI value overflows its tile: "${text}"`);
  }
}

// Regions that scroll on their own are exempt from the overflow probe, so each gets its own rule: a diagram that
// scrolls sideways must show its cue line (a failure), and at phone width a deck slide whose table scrolls vertically
// is a warning (nothing marks the hidden rows).
async function checkRegions(page, viewport, label, problems, warnings) {
  for (const found of await page.evaluate(diagramCueProbe)) problems.push(diagramCueMessage(found, label));
  if (viewport.width > PHONE_MAX_WIDTH || !await page.evaluate(deckState)) return;
  for (const found of await page.evaluate(tableScrollProbe)) warnings.push(tableScrollMessage(found, label));
}

// Is the centre of this element's box taken by something that is not the element or part of it?
const isCovered = (locator) => locator.evaluate((el) => {
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return top !== null && top !== el && !el.contains(top);
}).catch(() => false);

// Open each inline diagram's Present overlay and close it with Esc. A figure is judged on its own button and
// dialog. In a deck the figure's slide is made current first.
async function checkOverlays(page, label, problems, tally) {
  const patient = { left: true };
  const figures = page.locator('[data-diagram]');
  const count = Math.min(await figures.count(), MAX_OVERLAYS);
  for (let i = 0; i < count; i++) {
    const n = i + 1;
    const figure = figures.nth(i);
    const button = figure.locator('[data-dg-present]');
    if (await button.count() === 0 || await button.evaluate((el) => el.hidden)) {
      problems.push(`${label}: the diagram ${n} viewer did not mount (its Present button is hidden)`);
      continue;
    }
    const slide = await figure.evaluate((el) => el.closest('.slide')?.id ?? null);
    if (slide) {
      await page.evaluate((id) => { window.location.hash = `#${id}`; }, slide);
      await page.waitForFunction((id) => document.getElementById(id) && document.querySelector('[data-deck]').dataset.current === id.replace('slide-', ''), slide, { timeout: SETTLE_MS });
    }
    const dialog = figure.locator('[data-dg-dialog]');
    // Something else at the button's centre: waiting longer will not help, so that wait is short. Nothing there:
    // the button may only be slow to become actionable, so it gets the longer wait, once per viewport (a page
    // where every button is stuck must still end well inside the watchdog).
    const waitMs = patient.left && !await isCovered(button) ? PRESENT_CLICK_MS : CLICK_MS;
    try {
      await button.click({ timeout: waitMs });
    } catch {
      patient.left = false;
      problems.push(await isCovered(button)
        ? `${label}: the Present button of diagram ${n} is covered by another element`
        : `${label}: the Present button of diagram ${n} did not become clickable within ${waitMs / 1000} s (disabled, hidden or very slow)`);
      continue;
    }
    if (!await dialog.evaluate((d) => d.open)) {
      problems.push(`${label}: the Present overlay did not open for diagram ${n}`);
      continue;
    }
    await page.keyboard.press('Escape');
    const closed = await page.waitForFunction((d) => !d.open, await dialog.elementHandle(), { timeout: SETTLE_MS }).then(() => true, () => false);
    if (closed) tally.presented += 1;
    else problems.push(`${label}: the Present overlay did not close on Esc for diagram ${n}`);
  }
}

// One probe. If it throws it is a problem of its own and the viewport carries on, unless the page itself is gone.
async function probe(page, label, problems, name, run) {
  try {
    await run();
  } catch (e) {
    problems.push(`${label}: ${name} check crashed: ${firstLine(e)}`);
  }
  return !page.isClosed();
}

// The second pass over a page with a Simple English toggle: press it, so every probe below sees the simple text.
async function showSimple(page, label, problems) {
  await page.click('[data-simple-toggle]', { timeout: CLICK_MS });
  try {
    await page.waitForFunction(() => document.querySelector('[data-simple-toggle]').getAttribute('aria-pressed') === 'true', null, { timeout: SETTLE_MS });
  } catch {
    problems.push(`${label}: the Simple English toggle did not switch the page to simple text`);
    return false;
  }
  return true;
}

// `simple`: the Simple English pass (only run for a page that has the toggle); its problems are labelled "(simple)".
async function checkViewport(browser, url, viewport, simple = false) {
  const label = simple ? `${viewport.width}px (simple)` : `${viewport.width}px`;
  const problems = [];
  const warnings = [];
  const tally = { slides: 0, presented: 0, hasSimple: false, checklists: 0, scroll: false, stages: 0, baseline: [], printBaseline: [] };
  const result = () => ({ problems, warnings, width: viewport.width, simple, slides: tally.slides, presented: tally.presented, hasSimple: tally.hasSimple, checklists: tally.checklists, scroll: tally.scroll, stages: tally.stages, baseline: tally.baseline, printBaseline: tally.printBaseline });
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(ACTION_MS);
    page.setDefaultNavigationTimeout(ACTION_MS);
    page.on('console', (m) => {
      if (isConsoleProblem(m.type(), m.text())) problems.push(`${label}: console ${m.type()}: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`${label}: page error: ${e.message}`));
    page.on('dialog', (d) => { problems.push(`${label}: the page opened ${article(d.type())} ${d.type()} dialog`); d.dismiss(); });
    await page.goto(url);
    try {
      await page.waitForFunction(() => window.paReady === true, null, { timeout: READY_MS });
    } catch {
      problems.push(`${label}: the page never became ready (window.paReady)`);
      return result();
    }
    tally.hasSimple = await page.locator('[data-simple-toggle]').count() > 0;
    // A deck keeps every slide but the current one inert, so the saving probe (which clicks a tick box) skips decks.
    tally.checklists = await page.evaluate(() => (document.querySelector('[data-deck]') ? 0 : document.querySelectorAll('[data-checklist]').length));
    if (simple && !(tally.hasSimple && await showSimple(page, label, problems))) return result();
    if (!simple) await probe(page, label, problems, 'scroll baseline', () => scrollBaseline(page, viewport, tally));
    let ok = await probe(page, label, problems, 'layout', async () => {
      const fit = await page.evaluate(pageFits);
      if (fit.scrollW > fit.innerW + OVERFLOW_TOLERANCE_PX) {
        problems.push(`${label}: the page scrolls sideways (${fit.scrollW}px wide in ${fit.innerW}px)`);
      }
      const found = await page.evaluate(overflowProbe, { tol: OVERFLOW_TOLERANCE_PX, max: MAX_WIDE_ELEMENTS, maxClipped: MAX_CLIPPED });
      for (const { what, width } of found.wide) problems.push(`${label}: ${what} is ${width}px wide, wider than the ${fit.innerW}px page`);
      for (const { slide, what, width } of found.clipped) problems.push(`${label}: slide ${slide}: ${what} is ${width}px wide and is clipped by the slide`);
    });
    if (ok) ok = await probe(page, label, problems, 'one-line numbers', () => checkNumbers(page, label, problems));
    if (ok) ok = await probe(page, label, problems, 'scrolling regions', () => checkRegions(page, viewport, label, problems, warnings));
    if (ok && await page.evaluate(deckState).catch(() => null)) ok = await probe(page, label, problems, 'deck', () => checkDeck(page, label, problems, tally));
    // Diagrams do not change with the toggle: the simple pass leaves their overlays to the normal pass.
    if (ok && !simple) await probe(page, label, problems, 'diagram overlay', () => checkOverlays(page, label, problems, tally));
    return result();
  } catch (e) {
    problems.push(`${label}: check crashed: ${firstLine(e)}`);
    return result();
  } finally {
    await context.close().catch(() => {});
  }
}

// ---- scroll stages ----------------------------------------------------------------------------
// A page with stages is judged against what its reduced-motion pass already found hidden by design (an anchor that shows
// on hover, a closed <details>, a Simple English twin, the controls print removes), so the baseline is taken here, before
// any scroll, at the same width: on screen, and at 1280 also with print media emulated.
const scrollPageProbe = () => ({ stages: document.querySelectorAll('.pa-stage').length, deck: document.querySelector('[data-deck][data-scroll="stages"]') !== null });

async function scrollBaseline(page, viewport, tally) {
  const found = await page.evaluate(scrollPageProbe);
  if (found.stages === 0 && !found.deck) return;
  tally.scroll = true;
  tally.stages = found.stages;
  tally.baseline = await page.evaluate(hiddenTextProbe);
  if (viewport.width !== VIEWPORTS[0].width) return;
  await page.emulateMedia({ media: 'print' });
  try {
    tally.printBaseline = await page.evaluate(hiddenTextProbe);
  } finally {
    await page.emulateMedia({ media: null });
  }
}

// Scroll each stage to 0, 25, 50, 75 and 100 % of its own range and judge what --p and the pin did. A stage taken out of
// the pin (pa-off: its content is taller than the viewport) has no range and is not judged.
// A stage with a reel (a card list marked data-pa-reel, which slides sideways) is also scrolled to one stop per card, and the
// cards that were wholly inside the pin at any stop are returned as `seen`: a card clipped at the end of the page is only a
// problem if it was never whole (the reel rule, settleReels in shared/scroll/probe.mjs).
async function sampleStages(page, label, problems) {
  const stages = await page.evaluate(stagesProbe);
  const seen = new Set();
  let covers = 0;
  for (const stage of stages) {
    if (stage.off || !stage.range) continue;
    // A deck has one covered slide per slide: the first MAX_DECK_STAGES are sampled, the rest run the same rule.
    if (stage.kind === 'cover' && covers++ >= MAX_DECK_STAGES) continue;
    const samples = [];
    const whole = new Set();
    const visit = async (stop) => {
      const [from, to] = (await page.evaluate(stagesProbe))[stage.index]?.range ?? stage.range;
      await scrollTo(page, { scroller: stage.scroller, top: Math.round(from + (stop / 100) * (to - from)) });
      const now = (await page.evaluate(stagesProbe))[stage.index];
      if (stage.reelCards > 0) for (const key of await page.evaluate(reelCardsProbe, stage.index)) whole.add(key);
      return now;
    };
    for (const stop of SCROLL_STOPS) {
      const now = await visit(stop);
      samples.push({ stop, p: now.p, pinTop: now.pinTop });
    }
    for (const stop of reelStops(stage.reelCards)) await visit(stop);
    problems.push(...stopProblems(label, stage.index, samples));
    if (stage.reelCards > 0) {
      for (const i of unseenCards(stage.reelCards, whole)) {
        problems.push(`${label} (motion): stage ${stage.index + 1} reel card ${i + 1} of ${stage.reelCards} is never wholly in view`);
      }
    }
    whole.forEach((key) => seen.add(key));
  }
  return { stages, seen };
}

// One PNG of the viewport at each of the five stops of the whole scroller (not of one stage).
async function takeScrollShots(page, scroller, width, dir, shots) {
  const max = await page.evaluate((selector) => {
    const el = selector ? document.querySelector(selector) : null;
    return el ? el.scrollHeight - el.clientHeight : document.documentElement.scrollHeight - window.innerHeight;
  }, scroller);
  const folder = ensureOutputFolder(dir);
  for (const stop of SCROLL_STOPS) {
    await scrollTo(page, { scroller, top: Math.round((stop / 100) * Math.max(0, max)) });
    const file = path.join(folder, `scroll-${width}-${stop}.png`);
    writeFileReplacing(file, await page.screenshot());
    shots.push(file);
  }
}

// The print pass, on a fresh page so nothing below the middle of the first stage has been on screen: load with motion
// allowed, scroll to the middle of the first stage, then emulate print. Nothing may be hidden or stuck.
async function printPass(browser, url, viewport, base, problems) {
  const label = `${viewport.width}px`;
  const context = await browser.newContext({ viewport, reducedMotion: 'no-preference' });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(ACTION_MS);
    page.setDefaultNavigationTimeout(ACTION_MS);
    page.on('dialog', (d) => d.dismiss());
    await page.goto(url);
    try {
      await page.waitForFunction(() => window.paReady === true, null, { timeout: READY_MS });
    } catch {
      problems.push(`${label} (print): the page never became ready (window.paReady)`);
      return;
    }
    const first = (await page.evaluate(stagesProbe)).find((s) => !s.off && s.range);
    if (first) await scrollTo(page, { scroller: first.scroller, top: Math.round((first.range[0] + first.range[1]) / 2) });
    await page.emulateMedia({ media: 'print' });
    for (const { what, why } of newlyHidden(await page.evaluate(hiddenTextProbe), base.printBaseline).slice(0, MAX_SCROLL_REPORTS)) {
      problems.push(`${label} (print): ${what} is hidden (${why})`);
    }
    for (const { what, position } of (await page.evaluate(stuckProbe)).slice(0, MAX_SCROLL_REPORTS)) {
      problems.push(`${label} (print): ${what} is ${position}; print must not pin`);
    }
  } catch (e) {
    problems.push(`${label} (print): scroll check crashed: ${firstLine(e)}`);
  } finally {
    await context.close().catch(() => {});
  }
}

// A scroll-stages deck, motion on: back to the first slide, then the same arrow-key walk the plain pass does. The slides are
// stuck on top of each other here, so the keys, the counter and the deck's own alignment are checked in that arrangement.
async function walkStagesDeck(page, scroller, label, problems) {
  await scrollTo(page, { scroller, top: 0 });
  try {
    await page.waitForFunction(() => Number(document.querySelector('[data-deck]').dataset.current) === 1, null, { timeout: SETTLE_MS });
  } catch {
    problems.push(`${label} (motion): the deck did not return to slide 1 after scrolling to the top`);
    return;
  }
  await checkDeck(page, `${label} (motion)`, problems, { slides: 0 });
}

// Motion on, one viewport.
async function motionPass(browser, url, viewport, base, { shotsDir, problems, shots }) {
  const label = `${viewport.width}px`;
  const context = await browser.newContext({ viewport, reducedMotion: 'no-preference' });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(ACTION_MS);
    page.setDefaultNavigationTimeout(ACTION_MS);
    page.on('console', (m) => {
      if (isConsoleProblem(m.type(), m.text())) problems.push(`${label} (motion): console ${m.type()}: ${m.text()}`);
    });
    page.on('pageerror', (e) => problems.push(`${label} (motion): page error: ${e.message}`));
    page.on('dialog', (d) => d.dismiss());
    await page.goto(url);
    try {
      await page.waitForFunction(() => window.paReady === true, null, { timeout: READY_MS });
    } catch {
      problems.push(`${label} (motion): the page never became ready (window.paReady)`);
      return;
    }
    const { stages, seen } = await sampleStages(page, label, problems);
    const scroller = stages[0]?.scroller ?? null;
    if (await page.evaluate(() => document.querySelector('[data-deck][data-scroll="stages"]') !== null)) await walkStagesDeck(page, scroller, label, problems);
    await scrollTo(page, { scroller, top: Number.MAX_SAFE_INTEGER });
    for (const { what, why } of settleReels(newlyHidden(await page.evaluate(hiddenTextProbe), base.baseline), seen).slice(0, MAX_SCROLL_REPORTS)) {
      problems.push(`${label} (motion): after scrolling to the end ${what} is still hidden (${why})`);
    }
    if (shotsDir) await takeScrollShots(page, scroller, viewport.width, shotsDir, shots);
  } catch (e) {
    problems.push(`${label} (motion): scroll check crashed: ${firstLine(e)}`);
  } finally {
    await context.close().catch(() => {});
  }
}

// No JavaScript at 1280: every word is there and nothing pins.
async function noJsPass(browser, url, base, problems) {
  const label = `${VIEWPORTS[0].width}px`;
  const context = await browser.newContext({ viewport: VIEWPORTS[0], reducedMotion: 'no-preference', javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(ACTION_MS);
    page.setDefaultNavigationTimeout(ACTION_MS);
    await page.goto(url);
    for (const { what, why } of newlyHidden(await page.evaluate(hiddenTextProbe), base.baseline).slice(0, MAX_SCROLL_REPORTS)) {
      problems.push(`${label} (no JS): ${what} is hidden (${why})`);
    }
    for (const { what, position } of (await page.evaluate(stuckProbe)).slice(0, MAX_SCROLL_REPORTS)) {
      problems.push(`${label} (no JS): ${what} is ${position}; nothing may pin without JS`);
    }
  } catch (e) {
    problems.push(`${label} (no JS): scroll check crashed: ${firstLine(e)}`);
  } finally {
    await context.close().catch(() => {});
  }
}

// The three extra passes of a page with scroll stages, on the browser the viewports already used.
async function checkScroll(browser, url, results, { shotsDir, isExpired }) {
  const problems = [];
  const shots = [];
  const baseFor = (width) => results.find((r) => r.width === width && !r.simple && r.scroll) ?? { baseline: [], printBaseline: [] };
  for (const viewport of [VIEWPORTS[0], VIEWPORTS[1]]) {
    if (!isExpired()) await motionPass(browser, url, viewport, baseFor(viewport.width), { shotsDir, problems, shots });
  }
  if (!isExpired()) await noJsPass(browser, url, baseFor(VIEWPORTS[0].width), problems);
  if (!isExpired()) await printPass(browser, url, VIEWPORTS[0], baseFor(VIEWPORTS[0].width), problems);
  return { problems, shots };
}

// The checklist probe: a fresh browser context against the page served over loopback http (file:// storage is not
// reliable across a reload, so a file:// probe would fail for reasons that say nothing about the page).
async function checkPersistence(browser, file) {
  const label = '1280px (http)';
  const problems = [];
  const { root, name } = servedPage(file);
  let server;
  let context;
  try {
    server = await startServer(root);
    context = await browser.newContext({ viewport: VIEWPORTS[0], reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(ACTION_MS);
    page.setDefaultNavigationTimeout(ACTION_MS);
    await probePersistence(page, `${server.origin}/${encodeURIComponent(name)}`, problems, label);
  } catch (e) {
    problems.push(`${label}: checklist saving check crashed: ${firstLine(e)}`);
  } finally {
    await context?.close().catch(() => {});
    await server?.close().catch(() => {});
  }
  return problems;
}

/**
 * Check one built page. Returns { status: 'ok' | 'failed' | 'skipped', viewports, slides, presented, problems, warnings, reason? },
 * and for a page with scroll stages also `stages` (their count) and `scrollShots` (the PNG paths, when `shotsDir` is given).
 * `timeoutMs` is a wall-clock cap: past it the browser is closed and the result is a failure. A page with scroll stages
 * gets SCROLL_EXTRA_MS more for its extra passes.
 */
export async function checkPage(file, { env = process.env, timeoutMs = WATCHDOG_MS, shotsDir } = {}) {
  let browser;
  let expired = false;
  const started = Date.now();
  let deadline = started + timeoutMs;
  let timer;
  let fire;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => fire(TIMED_OUT), Math.max(0, deadline - Date.now()));
  };
  const extendBudget = (ms) => {
    deadline += ms;
    arm();
  };
  const watchdog = new Promise((resolve) => { fire = resolve; arm(); });
  const work = (async () => {
    try {
      browser = await launchBrowser(env);
    } catch (e) {
      if (!(e instanceof BrowserUnavailable)) throw e;
      return { status: 'skipped', viewports: 0, slides: 0, presented: 0, problems: [], warnings: [], reason: firstLine(e) };
    }
    try {
      const url = pathToFileURL(file).href;
      const results = [];
      for (const viewport of VIEWPORTS) {
        if (expired) break;
        const normal = await checkViewport(browser, url, viewport);
        results.push(normal);
        if (normal.hasSimple && !expired) results.push(await checkViewport(browser, url, viewport, true));
      }
      const scrollPage = results.some((r) => r.scroll);
      let scrolled = { problems: [], shots: [] };
      if (scrollPage && !expired) {
        extendBudget(SCROLL_EXTRA_MS);
        scrolled = await checkScroll(browser, url, results, { shotsDir, isExpired: () => expired });
      }
      const saving = Math.max(0, ...results.map((r) => r.checklists)) > 0 && !expired ? await checkPersistence(browser, file) : [];
      const problems = [...results.flatMap((r) => r.problems), ...scrolled.problems, ...saving];
      return {
        status: problems.length ? 'failed' : 'ok',
        warnings: results.flatMap((r) => r.warnings),
        viewports: VIEWPORTS.length,
        slides: Math.max(0, ...results.map((r) => r.slides)),
        presented: Math.max(0, ...results.map((r) => r.presented)),
        ...(scrollPage ? { stages: Math.max(0, ...results.map((r) => r.stages)), scrollShots: scrolled.shots } : {}),
        problems,
      };
    } finally {
      await browser.close().catch(() => {}); // also when the watchdog already fired and the launch finished late
    }
  })();
  try {
    const result = await Promise.race([work, watchdog]);
    if (result !== TIMED_OUT) return result;
    expired = true;
    work.catch(() => {}); // the closed browser rejects whatever was in flight
    const seconds = Number(((deadline - started) / 1000).toFixed(3));
    return { status: 'failed', viewports: 0, slides: 0, presented: 0, problems: [`check: timed out after ${seconds} s`], warnings: [], timedOut: true };
  } finally {
    clearTimeout(timer);
    await browser?.close().catch(() => {});
  }
}

function okLine(result) {
  const parts = [`${result.viewports} viewports`];
  if (result.slides > 0) parts.push(`${result.slides} slides`);
  if (result.stages > 0) parts.push(`${result.stages} ${result.stages === 1 ? 'stage' : 'stages'}`);
  if (result.presented > 0) parts.push(`${result.presented} diagram ${result.presented === 1 ? 'overlay' : 'overlays'}`);
  return `check: ok (${parts.join(', ')})\n`;
}

function report(result, json) {
  const warnings = result.warnings ?? [];
  if (json) {
    const errors = result.problems.map((message) => ({ path: '', message }));
    const base = { ok: result.status !== 'failed' };
    const body = result.status === 'skipped' ? { ...base, skipped: true, reason: result.reason, hint: skipHint(result.reason) }
      : result.status === 'ok' ? { ...base, viewports: result.viewports, slides: result.slides, presented: result.presented, ...(result.stages === undefined ? {} : { stages: result.stages }) }
        : { ...base, errors, problems: result.problems };
    const withWarnings = warnings.length > 0 ? { ...body, warnings } : body;
    process.stdout.write(`${JSON.stringify(result.shots ? { ...withWarnings, shots: result.shots, ...(result.shotsError ? { shotsError: result.shotsError } : {}) } : withWarnings)}\n`);
    return;
  }
  // On stderr: stdout stays the verdict (the one ok line, or the problems and their tally).
  for (const w of warnings) process.stderr.write(`warning: ${w}\n`);
  if (result.status === 'skipped') process.stdout.write(`check: skipped (no browser: ${result.reason}; ${skipHint(result.reason)})\n`);
  else if (result.status === 'ok') process.stdout.write(okLine(result));
  else {
    // The timeout line already reads as a verdict; every other failure gets a tally.
    for (const p of result.problems) process.stdout.write(`${p}\n`);
    if (!result.timedOut) process.stdout.write(`check: ${result.problems.length} problem${result.problems.length === 1 ? '' : 's'}\n`);
  }
}

// PA_CHECK_TIMEOUT_MS shortens the wall-clock cap (tests; slow machines can raise it).
function timeoutFromEnv(env) {
  if (env.PA_CHECK_TIMEOUT_MS === undefined || env.PA_CHECK_TIMEOUT_MS === '') return WATCHDOG_MS;
  const ms = Number(env.PA_CHECK_TIMEOUT_MS);
  if (!Number.isFinite(ms) || ms <= 0) throw new UsageError(`PA_CHECK_TIMEOUT_MS must be a positive number of milliseconds, got ${JSON.stringify(env.PA_CHECK_TIMEOUT_MS)}`);
  return ms;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  let json = argv.includes('--json');
  try {
    const { values, positionals } = parseCli(argv, OPTIONS, USAGE);
    json = values.json === true;
    if (positionals.length !== 1) throw new UsageError(`expected one page file; usage: ${USAGE}`);
    const file = path.resolve(positionals[0]);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new UsageError(`cannot read ${positionals[0]}`);
    const timeoutMs = timeoutFromEnv(process.env);
    if (values.shots !== undefined && values.shots.trim() === '') throw new UsageError(`--shots needs a folder path; usage: ${USAGE}`);
    warnIfStaleCopy();
    const result = await checkPage(file, { timeoutMs, shotsDir: values.shots === undefined ? undefined : path.resolve(values.shots) });
    let code = result.status === 'failed' ? 1 : 0;
    // A skipped check (no browser) takes no screenshots either; a failed one still does: the page is what you need to look at.
    const shots = values.shots !== undefined && result.status !== 'skipped' ? takeShots(file, path.resolve(values.shots)) : null;
    const allShots = shots ? [...shots.paths, ...(result.scrollShots ?? [])] : null;
    report(shots ? { ...result, shots: allShots, shotsError: shots.message } : result, json);
    if (!json && shots) {
      for (const p of allShots) process.stdout.write(`${p}\n`);
      if (shots.message) process.stderr.write(`shots: ${shots.message}\n`);
    } else if (!json && values.shots !== undefined) process.stdout.write('shots: skipped (the check was skipped)\n');
    if (shots && shots.status !== 0) code = Math.max(code, shots.status);
    process.exitCode = code;
  } catch (e) {
    if (e instanceof UsageError) exitUsage(e, { json });
    else {
      // Anything else is a failed check, never a stack trace.
      report({ status: 'failed', problems: [`check crashed: ${firstLine(e)}`] }, json);
      process.exitCode = 1;
    }
  }
}
