// The scroll passes of check.mjs, for a page with stages (.pa-stage, or a deck with data-scroll="stages") or a story page (data-layout="story"): the baseline taken
// by the reduced-motion pass, then motion on at two widths, no JavaScript, and print. check.mjs holds the contract (its header
// comment); the in-page probes are shared/scroll/probe.mjs.
import path from 'node:path';
import { SCROLL_STOPS, stagesProbe, hiddenTextProbe, stuckProbe, swapProbe, veilProbe, coverProbe, newlyHidden, settleReels, settleStop, unseenCards, reelStops, swapStops, reelCardsProbe, scrollTo, stopProblems } from '../../shared/scroll/probe.mjs';
import { ensureOutputFolder, writeFileReplacing } from '../../shared/write-file.mjs';
import { diagramCueProbe, diagramCueMessage } from './viewport-probes.mjs';
import { VIEWPORTS, READY_MS, ACTION_MS, SETTLE_MS, firstLine, isConsoleProblem, checkDeck, checkOverlays } from './check-common.mjs';

export const SCROLL_EXTRA_MS = 30000; // added to the cap for a page with scroll stages: it gets the motion, no-JS and print passes
const MAX_SCROLL_REPORTS = 5; // hidden or sticky elements named per scroll pass
const HAZE_MS = 3000; // how long the story haze (a 1.1 s fade after a short delay) gets to clear before it is reported
const MAX_DECK_STAGES = 3; // covered slides of a scroll-stages deck sampled at the five stops

// A page with stages is judged against what its reduced-motion pass already found hidden by design (an anchor that shows
// on hover, a closed <details>, a Simple English twin, the controls print removes), so the baseline is taken here, before
// any scroll, at the same width.
// A story page ("layout": "story") is judged with or without a moment: its sections rise in behind a haze whether or not one pins.
const scrollPageProbe = () => ({
  stages: document.querySelectorAll('.pa-stage').length,
  deck: document.querySelector('[data-deck][data-scroll="stages"]') !== null,
  story: document.documentElement.getAttribute('data-layout') === 'story',
});

export async function scrollBaseline(page, viewport, tally) {
  const found = await page.evaluate(scrollPageProbe);
  if (found.stages === 0 && !found.deck && !found.story) return;
  tally.scroll = true;
  tally.stages = found.stages;
  tally.baseline = await page.evaluate(hiddenTextProbe);
}

// The same baseline with print media emulated (what print hides by design: the controls). It is taken on a page of its own: a
// page switched to print and back keeps part of its print layout for a frame or two (a diagram's cue is updated by a
// ResizeObserver), and the probes that follow on the same page would judge that stale state (measured, G2).
async function printBaselineOf(browser, url) {
  const context = await browser.newContext({ viewport: VIEWPORTS[0], reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(ACTION_MS);
    page.setDefaultNavigationTimeout(ACTION_MS);
    await page.goto(url);
    await page.waitForFunction(() => window.paReady === true, null, { timeout: READY_MS });
    await page.emulateMedia({ media: 'print' });
    return await page.evaluate(hiddenTextProbe);
  } finally {
    await context.close().catch(() => {});
  }
}

// A section that has not risen yet (base.css: opacity 0 until the reader gets to it, then half a second) is not text hidden by
// the stage, so each stop waits for the stage's own sections. A section that never rises is reported by the probe that follows.
// With no index it waits for every section the reader has reached (.sec.in), at the end of the scroll.
async function waitForRise(page, index) {
  await page.waitForFunction((i) => {
    if (i === undefined) return [...document.querySelectorAll('.sec.in')].every((s) => Number(getComputedStyle(s).opacity) >= 0.99);
    for (let a = document.querySelectorAll('.pa-stage')[i]; a; a = a.parentElement) if (a.classList.contains('sec') && Number(getComputedStyle(a).opacity) < 0.99) return false;
    return true;
  }, index, { timeout: SETTLE_MS }).catch(() => {});
}

// Scroll each stage to 0, 25, 50, 75 and 100 % of its own range and judge what --p and the pin did. A stage taken out of
// the pin (pa-off: its content is taller than the viewport) has no range and is not judged for motion.
// A stage with a reel (a card list marked data-pa-reel, which slides sideways) is also scrolled to one stop per card, and the
// cards that were wholly inside the pin at any stop are returned as `seen`: a card clipped at the end of the page is only a
// problem if it was never whole (the reel rule, settleReels in shared/scroll/probe.mjs). A stage with a swap group (a diagram
// story's captions) is scrolled to enough stops for each item to show, and an item that never shows is named.
// At every stop the stage's own text is judged: anything newly hidden is a problem, apart from the named exceptions of
// hiddenTextProbe (reel cards, marks that arrive, swapped captions).
async function sampleStages(page, label, problems, base) {
  const stages = await page.evaluate(stagesProbe);
  const seen = new Set();
  let covers = 0;
  for (const stage of stages) {
    const n = stage.index + 1;
    if (stage.off) continue;
    if (stage.kind === 'pin' && !stage.range) {
      problems.push(`${label} (motion): stage ${n}${stage.name ? ` (${stage.name})` : ''} is not taller than the window, and was not taken out of the pin either, so it never pins`);
      continue;
    }
    if (!stage.range) continue;
    // A deck has one covered slide per slide: the first MAX_DECK_STAGES are sampled, the rest run the same rule.
    if (stage.kind === 'cover' && covers++ >= MAX_DECK_STAGES) continue;
    const samples = [];
    const whole = new Set();
    const shown = new Set();
    const hiddenAt = [];
    const coveredAt = [];
    let swapCount = 0;
    const visit = async (stop) => {
      const [from, to] = (await page.evaluate(stagesProbe))[stage.index]?.range ?? stage.range;
      await scrollTo(page, { scroller: stage.scroller, top: Math.round(from + (stop / 100) * (to - from)) });
      await waitForRise(page, stage.index);
      const now = (await page.evaluate(stagesProbe))[stage.index];
      if (stage.reelCards > 0) for (const key of await page.evaluate(reelCardsProbe, stage.index)) whole.add(key);
      const swap = await page.evaluate(swapProbe, stage.index);
      swapCount = Math.max(swapCount, swap.count);
      swap.keys.forEach((key) => shown.add(key));
      let found = newlyHidden(await page.evaluate(hiddenTextProbe, { index: stage.index, stop }), base.baseline);
      // At the last stop everything that arrives is in, but a camera that glides home (a diagram story) needs a moment to land.
      for (let until = Date.now() + SETTLE_MS; stop === 100 && found.some((e) => e.arrives) && Date.now() < until;) {
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        found = newlyHidden(await page.evaluate(hiddenTextProbe, { index: stage.index, stop }), base.baseline);
      }
      hiddenAt.push({ stop, found });
      // What takes the click at the centre of the stage's heading must be the heading. A slide is covered by the next one at its last
      // stop by design, so only a pin stage is hit-tested.
      if (stage.kind === 'pin') {
        for (const { what, by } of await page.evaluate(coverProbe, stage.index)) coveredAt.push({ stop, what, by });
      }
      if (stop === 0 && stage.kind === 'cover') {
        for (const { what, opacity } of await page.evaluate(veilProbe, stage.index)) problems.push(`${label} (motion): at 0% of stage ${n} ${what} is at opacity ${shown3(opacity)}, so it covers the text`);
      }
      return now;
    };
    for (const stop of SCROLL_STOPS) {
      const now = await visit(stop);
      samples.push({ stop, p: now.p, pinTop: now.pinTop });
    }
    for (const stop of reelStops(stage.reelCards)) await visit(stop);
    for (const stop of swapStops(stage.swapItems)) await visit(stop);
    problems.push(...stopProblems(label, stage.index, samples));
    if (stage.reelCards > 0) {
      for (const i of unseenCards(stage.reelCards, whole)) {
        problems.push(`${label} (motion): stage ${n} reel card ${i + 1} of ${stage.reelCards} is never wholly in view`);
      }
    }
    for (const i of unseenCards(swapCount, shown)) {
      problems.push(`${label} (motion): stage ${n} caption ${i + 1} of ${swapCount} never shows at any stop`);
    }
    const said = new Set();
    for (const { stop, found } of hiddenAt) {
      for (const { what, why } of settleStop(found, stop, whole)) {
        if (said.has(what + why) || said.size >= MAX_SCROLL_REPORTS) continue;
        said.add(what + why);
        problems.push(`${label} (motion): at ${stop}% of stage ${n} ${what} is hidden (${why})`);
      }
    }
    const coverSaid = new Set();
    for (const { stop, what, by } of coveredAt) {
      if (coverSaid.has(what + by) || coverSaid.size >= MAX_SCROLL_REPORTS) continue;
      coverSaid.add(what + by);
      problems.push(`${label} (motion): at ${stop}% of stage ${n} ${what} is covered by ${by}`);
    }
    whole.forEach((key) => seen.add(key));
  }
  return { stages, seen };
}

const shown3 = (v) => String(Number(Number(v).toFixed(3)));

// What covers a section's text must be gone once its reveal has run (the story haze lasts about 1.2 s after the section comes in).
async function checkVeils(page, label, problems) {
  const clear = async () => (await page.evaluate(veilProbe)).length === 0;
  const until = Date.now() + HAZE_MS;
  while (!(await clear()) && Date.now() < until) await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  for (const { what, opacity } of (await page.evaluate(veilProbe)).slice(0, MAX_SCROLL_REPORTS)) {
    problems.push(`${label} (motion): ${what} is still at opacity ${shown3(opacity)} after the page has settled, so it covers the text`);
  }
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
// Returns { pinned }: how many of the page's stages are pinned at this width (the rest are plain blocks).
async function motionPass(browser, url, viewport, base, { shotsDir, problems, shots, warnings }) {
  const label = `${viewport.width}px`;
  const out = { pinned: 0 };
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
      return out;
    }
    // Motion is allowed here, so the page must be armed: without html.pa-scroll no stage pins and every other rule below is moot.
    if (!await page.evaluate(() => document.documentElement.classList.contains('pa-scroll'))) {
      problems.push(`${label} (motion): the page is not armed (html.pa-scroll is missing), so none of its stages pins or moves`);
      return out;
    }
    const { stages, seen } = await sampleStages(page, label, problems, base);
    out.pinned = stages.filter((s) => !s.off).length;
    // A stage laid out as a plain block is legitimate on a phone and when its content is taller than the window; at the widest
    // desktop width it usually means the moment the author asked for is absent, which is worth a line (never a failure).
    if (viewport.width === VIEWPORTS[0].width) {
      for (const s of stages.filter((x) => x.off)) {
        warnings.push(`${label}: stage ${s.index + 1}${s.name ? ` (${s.name})` : ''} is taken out of the pin (pa-off) at ${viewport.width}px: it shows as a plain block here and its scroll moment does not run; its content may be taller than the window`);
      }
    }
    const scroller = stages[0]?.scroller ?? null;
    if (await page.evaluate(() => document.querySelector('[data-deck][data-scroll="stages"]') !== null)) await walkStagesDeck(page, scroller, label, problems);
    await scrollTo(page, { scroller, top: Number.MAX_SAFE_INTEGER });
    await waitForRise(page);
    for (const { what, why } of settleReels(newlyHidden(await page.evaluate(hiddenTextProbe), base.baseline), seen).slice(0, MAX_SCROLL_REPORTS)) {
      problems.push(`${label} (motion): after scrolling to the end ${what} is still hidden (${why})`);
    }
    await checkVeils(page, label, problems);
    // A diagram that scrolls sideways must say so, with the page armed too (the cue is [data-pa-cond] and so not judged as text).
    for (const found of await page.evaluate(diagramCueProbe)) problems.push(diagramCueMessage(found, `${label} (motion)`));
    if (shotsDir) await takeScrollShots(page, scroller, viewport.width, shotsDir, shots);
    // The Present overlay is closed chrome, left out of every text comparison; open one with motion on, so a button that is dead
    // while the page is armed is found.
    await checkOverlays(page, `${label} (motion)`, problems, { presented: 0 }, 1);
  } catch (e) {
    problems.push(`${label} (motion): scroll check crashed: ${firstLine(e)}`);
  } finally {
    await context.close().catch(() => {});
  }
  return out;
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
export async function checkScroll(browser, url, results, { shotsDir, isExpired }) {
  const problems = [];
  const shots = [];
  const baseFor = (width) => results.find((r) => r.width === width && !r.simple && r.scroll) ?? { baseline: [], printBaseline: [] };
  const wide = baseFor(VIEWPORTS[0].width);
  try {
    if (!isExpired()) wide.printBaseline = await printBaselineOf(browser, url);
  } catch (e) {
    problems.push(`${VIEWPORTS[0].width}px (print): the print baseline failed: ${firstLine(e)}`);
  }
  const warnings = [];
  let pinned = 0;
  for (const viewport of [VIEWPORTS[0], VIEWPORTS[1]]) {
    if (isExpired()) continue;
    const done = await motionPass(browser, url, viewport, baseFor(viewport.width), { shotsDir, problems, shots, warnings });
    if (viewport.width === VIEWPORTS[0].width) pinned = done.pinned;
  }
  if (!isExpired()) await noJsPass(browser, url, baseFor(VIEWPORTS[0].width), problems);
  if (!isExpired()) await printPass(browser, url, VIEWPORTS[0], baseFor(VIEWPORTS[0].width), problems);
  return { problems, shots, warnings, pinned };
}
