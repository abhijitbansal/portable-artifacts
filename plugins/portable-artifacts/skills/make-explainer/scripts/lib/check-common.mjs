// What check.mjs (the viewport checks) and check-scroll.mjs (the scroll passes) both use: the timing constants, the console
// rule, the deck walk and the Present overlay probe. No behaviour of its own; split out so each file keeps one job.
export const VIEWPORTS = [{ width: 1280, height: 900 }, { width: 390, height: 780 }, { width: 1800, height: 1000 }];
export const READY_MS = 5000;
export const ACTION_MS = 5000; // default timeout for every page action and navigation
export const SETTLE_MS = 2000; // a state change the runtime makes at once (slide, overlay)
export const CLICK_MS = 1500; // a button that something else covers is not going to uncover itself
const PRESENT_CLICK_MS = 5000; // a button that nothing covers may just be slow (a loaded CI machine); inside the watchdog
export const MAX_OVERLAYS = 5;

export const firstLine = (e) => String(e?.message ?? e).split('\n')[0];

// Chromium on a GPU machine reports its own GL driver performance hints ("GPU stall due to ReadPixels") as warnings;
// they say nothing about the page, so they are the one warning a check lets through.
const GL_DRIVER_PERFORMANCE_HINT = /^\[\.WebGL-[^\]]*\]GL Driver Message \([^)]*Performance/;
/** True when a console message of this type is a problem with the page: every error, and every warning except a GL driver performance hint. */
export function isConsoleProblem(type, text) {
  if (type === 'error') return true;
  return type === 'warning' && !GL_DRIVER_PERFORMANCE_HINT.test(text);
}

export const deckState = () => {
  const deck = document.querySelector('[data-deck]');
  if (!deck) return null;
  return { total: Number(deck.dataset.total), current: Number(deck.dataset.current) };
};

// Press next to the end; the last slide must be current and the counter must read "N / N".
export async function checkDeck(page, label, problems, tally) {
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

// Is the centre of this element's box taken by something that is not the element or part of it?
// `keepDeck` (an armed stages deck): only the element's own slide may scroll, a slide taller than the window does so
// inside itself. scrollIntoView would move the deck off the slide's resting position and bring the next slide over it.
const isCovered = (locator, keepDeck = false) => locator.evaluate((el, still) => {
  if (still) {
    const slide = el.closest('.slide');
    const at = el.getBoundingClientRect();
    const box = slide.getBoundingClientRect();
    slide.scrollTop += (at.top + at.height / 2) - (box.top + box.height / 2);
  } else {
    el.scrollIntoView({ block: 'center', inline: 'center' });
  }
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return top !== null && top !== el && !el.contains(top);
}, keepDeck).catch(() => false);

// A scroll-stages deck the engine has armed (slides.js slideTop asks the same): its slides are stuck on top of each other.
const armedStagesDeck = () => document.documentElement.classList.contains('pa-scroll') && document.querySelector('[data-deck][data-scroll="stages"]') !== null;

const REST_TRIES = 10; // each is one instant scroll and two drawn frames
// Put such a deck on slide `id` ("slide-N") at once, at the offset slides.js gives it (N - 1 deck heights). The hash set off a
// smooth scroll, and what is left of it can still move the deck a few px after an instant one, so this repeats until two
// frames have been drawn with the deck in place. False when it never gets there.
const restOnSlide = (page, id) => page.evaluate(async ({ slideId, tries }) => {
  const deck = document.querySelector('[data-deck]');
  const top = (Number(slideId.replace('slide-', '')) - 1) * deck.clientHeight;
  for (let i = 0; i < tries; i++) {
    deck.scrollTo({ top, behavior: 'instant' });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (Math.abs(deck.scrollTop - top) <= 1) return true;
  }
  return false;
}, { slideId: id, tries: REST_TRIES });

// Open each inline diagram's Present overlay and close it with Esc. A figure is judged on its own button and
// dialog. In a deck the figure's slide is made current first; an armed stages deck is also put at that slide's resting
// position, and the button is judged and clicked from there. `limit` caps how many figures are tried.
export async function checkOverlays(page, label, problems, tally, limit = MAX_OVERLAYS) {
  const patient = { left: true };
  const figures = page.locator('[data-diagram]');
  const count = Math.min(await figures.count(), limit);
  for (let i = 0; i < count; i++) {
    const n = i + 1;
    const figure = figures.nth(i);
    const button = figure.locator('[data-dg-present]');
    if (await button.count() === 0 || await button.evaluate((el) => el.hidden)) {
      problems.push(`${label}: the diagram ${n} viewer did not mount (its Present button is hidden)`);
      continue;
    }
    const slide = await figure.evaluate((el) => el.closest('.slide')?.id ?? null);
    let keepDeck = false;
    if (slide) {
      await page.evaluate((id) => { window.location.hash = `#${id}`; }, slide);
      await page.waitForFunction((id) => document.getElementById(id) && document.querySelector('[data-deck]').dataset.current === id.replace('slide-', ''), slide, { timeout: SETTLE_MS });
      keepDeck = await page.evaluate(armedStagesDeck);
      if (keepDeck && !await restOnSlide(page, slide)) {
        problems.push(`${label}: the deck did not come to rest on the slide of diagram ${n}`);
        continue;
      }
    }
    const dialog = figure.locator('[data-dg-dialog]');
    const covered = `${label}: the Present button of diagram ${n} is covered by another element`;
    // Off an armed deck the button is only looked at while the longer wait below is still on offer.
    const hidden = (keepDeck || patient.left) && await isCovered(button, keepDeck);
    // A click that is intercepted makes Playwright scroll the deck and try again from somewhere else, so on an armed deck a
    // button covered at rest is reported without one.
    if (hidden && keepDeck) {
      problems.push(covered);
      continue;
    }
    // Something else at the button's centre: waiting longer will not help, so that wait is short. Nothing there:
    // the button may only be slow to become actionable, so it gets the longer wait, once per viewport (a page
    // where every button is stuck must still end well inside the watchdog).
    const waitMs = patient.left && !hidden ? PRESENT_CLICK_MS : CLICK_MS;
    try {
      await button.click({ timeout: waitMs });
    } catch {
      patient.left = false;
      if (keepDeck) await restOnSlide(page, slide); // the click's retries may have scrolled the deck
      problems.push(await isCovered(button, keepDeck)
        ? covered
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
