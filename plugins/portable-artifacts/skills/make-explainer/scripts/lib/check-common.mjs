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
const isCovered = (locator) => locator.evaluate((el) => {
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return top !== null && top !== el && !el.contains(top);
}).catch(() => false);

// Open each inline diagram's Present overlay and close it with Esc. A figure is judged on its own button and
// dialog. In a deck the figure's slide is made current first. `limit` caps how many figures are tried.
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
