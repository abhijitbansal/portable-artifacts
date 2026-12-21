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
// A page with scroll stages (.pa-stage, or a deck with data-scroll="stages") or a story page ("layout": "story", with or
// without a moment) gets three more passes in the same
// browser (lib/check-scroll.mjs), each judged against the text the reduced-motion pass found hidden by design: motion on
// at 1280 and 390 (the page must be armed, html.pa-scroll; every stage is scrolled to 0, 25, 50, 75 and 100 % of its own
// range; a stage whose --p never moves, is not pinned mid-range or does not end at 1 is a stalled stage, a stage that is
// neither taller than the window nor taken out of the pin never pins, and text hidden or drawn under 95 % opacity at any
// stop (a diagram's dimmed labels excepted, and a stages deck's slide above its own 0 % stop), a stage heading with another element over it at the heading's centre, or text
// still hidden after scrolling to the end, fails), no JavaScript at 1280 (text a script reveals, anything sticky or fixed in a stage) and
// print at 1280 from the middle of the first stage, on a page of its own (anything hidden, anything sticky). A page with
// no stage that is not a story page runs none of them; a story page with no moment runs them with no stage to scroll, so
// they judge its sections and its haze. A stage taken out of the pin (pa-off) at 1280 is a warning that names it, and the ok line
// counts the stages that are pinned there. A scroll-stages deck (data-scroll="stages") samples its first three covered
// slides at the five stops, then runs the arrow-key walk again with motion on; a table head or checklist bar that sticks
// inside a slide is not a stuck element, the slide itself is judged.
// Text is counted per word and place, so a word that vanished is not excused by a hidden twin with the same words. The
// named exceptions each have a test in which a broken page still fails: a reel card clipped by the stage's pin is accepted
// when the card was wholly inside the pin at one stop or more (a card that was never wholly in view is reported by
// name); a chart or diagram label that arrives with its mark; a caption of a swapped group (a diagram story) that is
// current at some stop, and one that never is is reported by name; a running 3D scene's own chrome and hidden table, while
// its view shows; the controls of a scene that fell back to its table. What covers the text (the story haze, a deck's veil)
// must have reached opacity 0 by the end.
// What the check judges is progress and the pin. It does not judge the effect itself (whether a path draws, a reel
// slides or a veil blurs well): that is judged by looking at the --shots PNGs.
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
import { scrollBaseline, checkScroll, SCROLL_EXTRA_MS } from './lib/check-scroll.mjs';
import { VIEWPORTS, READY_MS, ACTION_MS, SETTLE_MS, CLICK_MS, firstLine, isConsoleProblem, deckState, checkDeck, checkOverlays } from './lib/check-common.mjs';
import { UsageError, parseCli, exitUsage } from '../shared/cli.mjs';

export { isConsoleProblem };

const USAGE = 'node scripts/check.mjs <page.html> [--json] [--shots <dir>]';
const OPTIONS = { json: { type: 'boolean' }, shots: { type: 'string' } };
const WATCHDOG_MS = 60000; // wall-clock cap for the whole check
const OVERFLOW_TOLERANCE_PX = 1;
const MAX_WIDE_ELEMENTS = 3;
const MAX_CLIPPED = 3;
const MAX_NUMBER_PROBLEMS = 3;
const TIMED_OUT = Symbol('timed out');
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
      let scrolled = { problems: [], shots: [], warnings: [], pinned: 0 };
      if (scrollPage && !expired) {
        extendBudget(SCROLL_EXTRA_MS);
        scrolled = await checkScroll(browser, url, results, { shotsDir, isExpired: () => expired });
      }
      const saving = Math.max(0, ...results.map((r) => r.checklists)) > 0 && !expired ? await checkPersistence(browser, file) : [];
      const problems = [...results.flatMap((r) => r.problems), ...scrolled.problems, ...saving];
      return {
        status: problems.length ? 'failed' : 'ok',
        warnings: [...results.flatMap((r) => r.warnings), ...scrolled.warnings],
        viewports: VIEWPORTS.length,
        slides: Math.max(0, ...results.map((r) => r.slides)),
        presented: Math.max(0, ...results.map((r) => r.presented)),
        ...(scrollPage ? { stages: Math.max(0, ...results.map((r) => r.stages)), pinned: scrolled.pinned, scrollShots: scrolled.shots } : {}),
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
  if (result.stages > 0) parts.push(`${result.stages} ${result.stages === 1 ? 'stage' : 'stages'}`, `${result.pinned ?? 0} pinned at ${VIEWPORTS[0].width}px`);
  if (result.presented > 0) parts.push(`${result.presented} diagram ${result.presented === 1 ? 'overlay' : 'overlays'}`);
  return `check: ok (${parts.join(', ')})\n`;
}

function report(result, json) {
  const warnings = result.warnings ?? [];
  if (json) {
    const errors = result.problems.map((message) => ({ path: '', message }));
    const base = { ok: result.status !== 'failed' };
    const body = result.status === 'skipped' ? { ...base, skipped: true, reason: result.reason, hint: skipHint(result.reason) }
      : result.status === 'ok' ? { ...base, viewports: result.viewports, slides: result.slides, presented: result.presented, ...(result.stages === undefined ? {} : { stages: result.stages, pinned: result.pinned }) }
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
