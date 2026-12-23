// checkOverlays on a scroll-stages deck, without a browser: a stand-in page whose deck behaves like the stacked one. Its
// slides are stuck at the top, so any scroll off the diagram slide's resting position puts another slide over the button.
// check-deck-scroll.test.mjs checks the same against a real page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkOverlays } from '../scripts/lib/check-common.mjs';

const HEIGHT = 900;
const SLIDE = 'slide-3'; // the diagram's slide: two deck heights down
const REST = 2 * HEIGHT;

// `slow`: the click times out, after Playwright's own retries have scrolled the deck.
function fakePage({ armed, coveredAtRest = false, slow = false }) {
  const log = { deckScrolls: [], scrolledIntoView: 0, clicks: 0 };
  const slide = { id: SLIDE, scrollTop: 0, getBoundingClientRect: () => ({ top: 0, height: HEIGHT }) };
  const deck = {
    clientHeight: HEIGHT,
    scrollTop: 5 * HEIGHT, // where an earlier walk left it: on a later slide
    dataset: { current: '3', scroll: 'stages' },
    scrollTo: ({ top, behavior }) => { log.deckScrolls.push({ top, behavior }); deck.scrollTop = top; },
  };
  const cover = {};
  const el = {
    hidden: false,
    contains: () => false,
    closest: () => slide,
    scrollIntoView: () => { log.scrolledIntoView += 1; if (armed) deck.scrollTop += 250; },
    getBoundingClientRect: () => ({ left: 100, top: 700, width: 80, height: 30 }),
  };
  const covered = () => armed && (deck.scrollTop !== REST || coveredAtRest);
  const document = {
    documentElement: { classList: { contains: (name) => armed && name === 'pa-scroll' } },
    querySelector: (selector) => (selector.includes('[data-deck]') ? deck : null),
    getElementById: (id) => (id === SLIDE ? slide : null),
    elementFromPoint: () => (covered() ? cover : el),
  };
  const run = async (fn, ...args) => {
    const before = { document: globalThis.document, window: globalThis.window, frame: globalThis.requestAnimationFrame };
    Object.assign(globalThis, { document, window: { location: {} }, requestAnimationFrame: (done) => setImmediate(done) });
    try {
      return await fn(...args);
    } finally {
      Object.assign(globalThis, { document: before.document, window: before.window, requestAnimationFrame: before.frame });
    }
  };
  const button = {
    count: async () => 1,
    evaluate: (fn, arg) => run(fn, el, arg),
    click: async () => {
      if (slow) { deck.scrollTop += 250; throw new Error('timed out'); }
      if (covered()) throw new Error('intercepted');
      log.clicks += 1;
    },
  };
  const dialog = { evaluate: async () => true, elementHandle: async () => ({}) };
  const figure = {
    locator: (selector) => (selector === '[data-dg-present]' ? button : dialog),
    evaluate: (fn) => run(fn, { closest: () => slide }),
  };
  const page = {
    locator: () => ({ count: async () => 1, nth: () => figure }),
    evaluate: (fn, arg) => run(fn, arg),
    waitForFunction: async (fn, arg) => {
      if (arg && typeof arg === 'object') return true; // the dialog handle: Esc closed it
      if (!await run(fn, arg)) throw new Error('timed out');
      return true;
    },
    keyboard: { press: async () => {} },
  };
  return { page, deck, log };
}

async function overlays(options) {
  const fake = fakePage(options);
  const problems = [];
  const tally = { presented: 0 };
  await checkOverlays(fake.page, '1280px (motion)', problems, tally, 1);
  return { ...fake, problems, tally };
}

test('on an armed stages deck the deck is put at the slide’s resting position at once and stays there for the click', async () => {
  const { deck, log, problems, tally } = await overlays({ armed: true });
  assert.deepEqual(problems, []);
  assert.equal(tally.presented, 1);
  assert.deepEqual(log.deckScrolls, [{ top: REST, behavior: 'instant' }]);
  assert.equal(deck.scrollTop, REST);
  assert.equal(log.scrolledIntoView, 0, 'scrollIntoView would move the deck and bring the next slide over the button');
});

test('on an armed stages deck a button covered at the resting position is reported, and not clicked from somewhere else', async () => {
  const { deck, log, problems } = await overlays({ armed: true, coveredAtRest: true });
  assert.deepEqual(problems, ['1280px (motion): the Present button of diagram 1 is covered by another element']);
  assert.equal(log.clicks, 0);
  assert.equal(deck.scrollTop, REST);
});

test('a click that times out on an armed deck is judged again from rest, not from where its retries left the deck', async () => {
  const { problems } = await overlays({ armed: true, slow: true });
  assert.deepEqual(problems, ['1280px (motion): the Present button of diagram 1 did not become clickable within 5 s (disabled, hidden or very slow)']);
});

test('any other deck is judged as before: the button is scrolled into view and the deck is left alone', async () => {
  const { log, problems, tally } = await overlays({ armed: false });
  assert.deepEqual(problems, []);
  assert.equal(tally.presented, 1);
  assert.deepEqual(log.deckScrolls, []);
  assert.equal(log.scrolledIntoView, 1);
});
