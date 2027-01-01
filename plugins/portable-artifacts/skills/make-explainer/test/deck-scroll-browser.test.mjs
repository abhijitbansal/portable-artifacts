// The scroll-stages deck in a real browser: the stack of sticky slides, --p on the scroll timeline and on the frame-loop
// fallback (and that the two agree), keys, links and the saved position, the three transitions, the plain deck under reduced
// motion, a tall slide, the colours of the title slide against a snap deck, and check.mjs. Serial; skips without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';

after(closeSharedBrowser);
const FIXTURE = JSON.parse(fs.readFileSync(fileURLToPath(new URL('./fixtures/deck-scroll.explainer.json', import.meta.url)), 'utf8'));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

const built = new Map();
const pageFor = ({ theme = 'dusk', transition = 'blur', snap = false, spec = FIXTURE } = {}) => {
  const key = JSON.stringify([theme, transition, snap, spec.title]);
  if (!built.has(key)) {
    const { deck, ...rest } = spec;
    built.set(key, buildSpec({ ...rest, theme, ...(snap ? {} : { deck: { scroll: 'stages', transition } }) }, { name: 'page' }));
  }
  return built.get(key);
};
const SLIDES = FIXTURE.sections.length + 1;
const MOTION = { reducedMotion: 'no-preference' };
const DESKTOP = { width: 1280, height: 900 };
const PHONE = { width: 390, height: 844 };

// CSS.supports refuses animation-timeline, so the head script arms the page as `pa-fallback` and the frame loop writes --p.
const forceFallback = () => {
  const orig = CSS.supports.bind(CSS);
  CSS.supports = (...args) => (String(args[0]).includes('animation-timeline') ? false : orig(...args));
};
const PATHS = [['timeline', undefined], ['fallback', forceFallback]];

// A soft snap (scroll-snap-type y proximity) pulls a position within about a third of a slide back to the nearest slide, also for
// a scroll made by script, so a test that reads --p at 25 or 75 % turns it off; one at 50 % does not need to.
const noSnap = (page) => page.addStyleTag({ content: '.deck { scroll-snap-type: none !important; }' });
const frames = (page) =>page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
const scrollDeck = async (page, top) => {
  await page.evaluate((y) => document.querySelector('[data-deck]').scrollTo({ top: y, behavior: 'instant' }), top);
  await frames(page);
};
const readDeck = (page) => page.evaluate(() => {
  const deck = document.querySelector('[data-deck]');
  return {
    H: deck.clientHeight,
    top: deck.scrollTop,
    current: Number(deck.dataset.current),
    slides: [...deck.querySelectorAll('.slide')].map((s) => ({
      top: s.getBoundingClientRect().top,
      height: s.getBoundingClientRect().height,
      position: getComputedStyle(s).position,
      p: parseFloat(getComputedStyle(s).getPropertyValue('--p')),
      inline: s.style.getPropertyValue('--p'),
    })),
  };
});

// ---- the stack ----------------------------------------------------------------------------------------------------------
test('a snap deck still has scroll-snap-type y mandatory, with motion allowed', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor({ snap: true }).url, { ...DESKTOP, ...MOTION });
  try {
    assert.match(await page.evaluate(() => getComputedStyle(document.querySelector('[data-deck]')).scrollSnapType), /y mandatory/);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('pa-scroll')), false);
  } finally { await context.close(); }
});

for (const [name, init] of PATHS) {
  for (const size of [DESKTOP, PHONE]) {
    test(`${name} path, ${size.width}: slides stack, the first stays at the top and its --p follows the scroll`, async (t) => {
      if (await skipUnlessBrowser(t)) return;
      const { page, problems, context } = await openPage(pageFor().url, { ...size, ...MOTION, init });
      try {
        const start = await readDeck(page);
        // Chromium serialises "y proximity" as "y": proximity is the default strictness.
        assert.match(await page.evaluate(() => getComputedStyle(document.querySelector('[data-deck]')).scrollSnapType), /^y( proximity)?$/);
        assert.equal(await page.evaluate(() => document.documentElement.classList.contains('pa-scroll')), true, 'the page is armed');
        assert.equal(await page.evaluate(() => document.documentElement.classList.contains('pa-fallback')), Boolean(init));
        assert.ok(start.slides.every((s) => s.position === 'sticky'), 'every slide is sticky');
        assert.ok(start.slides.every((s) => Math.abs(s.height - start.H) < 1), `every slide is as tall as the deck (${start.H})`);
        await noSnap(page);
        for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
          await scrollDeck(page, Math.round(fraction * start.H));
          const now = await readDeck(page);
          assert.ok(Math.abs(now.slides[0].top) < 1, `slide 1 stays at the top at ${fraction}: ${now.slides[0].top}`);
          assert.ok(Math.abs(now.slides[0].p - fraction) <= 0.05, `slide 1 --p at ${fraction} is ${now.slides[0].p}`);
        }
        assert.deepEqual(problems, []);
      } finally { await context.close(); }
    });

    test(`${name} path, ${size.width}: the --p the browser draws and the --p the engine wrote never differ by more than 0.05`, async (t) => {
      if (await skipUnlessBrowser(t)) return;
      const { page, context } = await openPage(pageFor().url, { ...size, ...MOTION, init });
      try {
        const { H } = await readDeck(page);
        await noSnap(page);
        let seen = 0;
        for (const at of [0.07, 0.3, 0.5, 0.82, 1, 1.4, 2.5, 3.5, 4.2, SLIDES - 1]) {
          await scrollDeck(page, Math.round(at * H));
          const now = await readDeck(page);
          // On the timeline path the engine writes nothing inline for a slide the CSS animates (one read pass, no style writes);
          // its own value is what progressOf() reports.
          const engine = await page.evaluate(() => [...document.querySelectorAll('.slide')].map((el) => PAScroll.progressOf(el)));
          now.slides.slice(0, -1).forEach((s, i) => {
            if (init) assert.notEqual(s.inline, '', `slide ${i + 1} has an engine value at ${at}`);
            else assert.equal(s.inline, '', `slide ${i + 1} has no inline value on the timeline path`);
            const drawn = s.p;
            const wrote = init ? parseFloat(s.inline) : engine[i];
            assert.ok(Math.abs(drawn - wrote) <= 0.05, `${name} ${at} slide ${i + 1}: drawn ${drawn}, engine ${wrote}`);
            if (init) assert.equal(drawn, wrote, 'on the fallback path the inline value is the one drawn');
            seen += 1;
          });
          const last = now.slides.at(-1);
          assert.equal(await page.evaluate(() => getComputedStyle([...document.querySelectorAll('.slide')].at(-1).querySelector('.slide-inner')).opacity), '1', 'the last slide is never dimmed');
          assert.ok(Number.isFinite(last.p));
        }
        assert.ok(seen >= 40);
      } finally { await context.close(); }
    });
  }
}

test('a slide nothing has covered yet reads as uncovered, before and without the engine', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor().url, { ...DESKTOP, ...MOTION });
  try {
    const { H } = await readDeck(page);
    await scrollDeck(page, 0);
    const now = await readDeck(page);
    assert.ok(now.slides.slice(1, -1).every((s) => s.p === 0), `slides below the first read --p 0: ${now.slides.map((s) => s.p)}`);
    await scrollDeck(page, (SLIDES - 1) * H);
    const end = await readDeck(page);
    assert.ok(end.slides.slice(0, -1).every((s) => s.p === 1), `every covered slide reads --p 1: ${end.slides.map((s) => s.p)}`);
    const inner = await page.evaluate(() => [...document.querySelectorAll('.slide-inner')].map((el) => getComputedStyle(el).opacity));
    assert.equal(inner.at(-1), '1', 'the last slide is whole');
  } finally { await context.close(); }
});

// ---- keys, links, the saved position -------------------------------------------------------------------------------------
for (const size of [DESKTOP, PHONE]) {
  test(`${size.width}: the arrow keys reach the last slide and the counter reads N / N`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, problems, context } = await openPage(pageFor().url, { ...size, ...MOTION });
    try {
      for (let i = 1; i < SLIDES; i++) await page.keyboard.press('ArrowRight');
      await page.waitForFunction((n) => Number(document.querySelector('[data-deck]').dataset.current) === n, SLIDES);
      await page.waitForFunction(() => { const d = document.querySelector('[data-deck]'); return Math.abs(d.scrollTop - (d.querySelectorAll('.slide').length - 1) * d.clientHeight) < 2; });
      assert.equal(await page.locator('.deck-count').evaluate((el) => el.textContent.replace(/\s+/g, ' ').trim()), `${SLIDES} / ${SLIDES}`);
      await page.keyboard.press('Home');
      await page.waitForFunction(() => document.querySelector('[data-deck]').scrollTop < 2);
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });

  test(`${size.width}: #slide-3 and a saved position of 3 both leave the deck at two heights, with slide 3 current`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    for (const [label, suffix, seed] of [['deep link', '#slide-3', {}], ['saved position', '', { 'pa-slides:page': '3' }]]) {
      const { page, context } = await openPage(pageFor().url + suffix, { ...size, ...MOTION, seed });
      try {
        const now = await readDeck(page);
        assert.equal(now.top, 2 * now.H, `${label}: scrollTop ${now.top}, two heights ${2 * now.H}`);
        assert.equal(now.current, 3, label);
        assert.ok(Math.abs(now.slides[2].top) < 1, `${label}: slide 3 is at the top of the deck`);
      } finally { await context.close(); }
    }
  });

  test(`${size.width}: an outline link moves to its slide`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(pageFor().url, { ...size, ...MOTION });
    try {
      await page.click('[data-outline-open]');
      await page.click('.outline-list a[data-slide="4"]');
      await page.waitForFunction(() => Number(document.querySelector('[data-deck]').dataset.current) === 4);
      await page.waitForFunction(() => { const d = document.querySelector('[data-deck]'); return Math.abs(d.scrollTop - 3 * d.clientHeight) < 2; });
    } finally { await context.close(); }
  });
}

test('a resize keeps the current slide aligned', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor().url + '#slide-3', { ...DESKTOP, ...MOTION });
  try {
    await page.setViewportSize({ width: 1000, height: 640 });
    await page.waitForFunction(() => { const d = document.querySelector('[data-deck]'); return Math.abs(d.scrollTop - 2 * d.clientHeight) < 2; });
    assert.equal((await readDeck(page)).current, 3);
  } finally { await context.close(); }
});

// ---- a slow machine --------------------------------------------------------------------------------------------------------
// One smooth move is many scroll events, and a slow machine leaves gaps between them. The deck must not take a slide it is only
// passing for the one the reader is on: the counter would name it and the next key would go on from there. Here the test stands in
// for the browser's own smooth scroll, so the gap is where it puts it. Each step runs in the page in one go, waits for the scroll
// event itself, and reads in the same task as its timer, so how fast the machine is does not matter.
const GAP_MS = 300; // more than three times the quiet the deck takes for the end of a reader's scroll
const steerScroll = () => {
  const real = Element.prototype.scrollTo;
  Element.prototype.scrollTo = function (options) { if (options.behavior !== 'smooth') real.call(this, options); };
  window.addEventListener('scrollend', (event) => { if (!window.steer.ends) event.stopImmediatePropagation(); }, true);
  const deck = () => document.querySelector('[data-deck]');
  window.steer = {
    ends: false, // true lets the browser's scrollend through
    key: (key) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })),
    wait: (ms) => new Promise((done) => setTimeout(done, ms)),
    /** Puts the deck `at` heights down and resolves in its scroll event, after the deck's own listener (which was there first). */
    to: (at) => new Promise((done) => {
      deck().addEventListener('scroll', () => done(), { once: true });
      real.call(deck(), { top: Math.round(at * deck().clientHeight), behavior: 'instant' });
    }),
    current: () => Number(deck().dataset.current),
    count: () => Number(document.querySelector('.deck-count').textContent.split('/')[0]),
  };
};
const noScrollEnd = () => { delete window.onscrollend; }; // Safari before 26.2: the deck asks for the property
const steered = async (t, { snap = false, older = false } = {}, run) => {
  if (await skipUnlessBrowser(t)) return;
  const opened = await openPage(pageFor({ snap }).url, { ...DESKTOP, ...MOTION, init: steerScroll });
  try {
    if (older) {
      await opened.page.addInitScript(noScrollEnd);
      await opened.page.reload();
      await opened.page.waitForFunction(() => window.paReady === true);
      assert.equal(await opened.page.evaluate(() => 'onscrollend' in window), false);
    }
    await noSnap(opened.page);
    await run(opened.page);
    assert.deepEqual(opened.problems, []);
  } finally { await opened.context.close(); }
};
const isOn = (page, n) => page.waitForFunction((want) => window.steer.current() === want, n, { timeout: 5000 });

for (const [name, options] of [['stages deck', {}], ['snap deck', { snap: true }], ['stages deck, no scrollend in the browser', { older: true }]]) {
  test(`${name}: a gap in the middle of a smooth move does not change the slide, and the next key goes on from the slide asked for`, (t) => steered(t, options, async (page) => {
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    const stepped = (at) => page.evaluate(async ([y, ms]) => {
      await window.steer.to(y);
      await window.steer.wait(ms);
      const held = [window.steer.current(), window.steer.count()];
      window.steer.key('ArrowRight');
      return [...held, window.steer.current()];
    }, [at, GAP_MS]);
    assert.deepEqual(await stepped(0.1), [4, 4, 5], 'a gap just after the start');
    assert.deepEqual(await stepped(1.2), [5, 5, 6], 'a gap on the way');
    await page.evaluate(async (ms) => { window.steer.ends = true; await window.steer.to(5); await window.steer.wait(ms); }, GAP_MS);
    assert.equal(await page.evaluate(() => window.steer.count()), 6, 'the move has arrived');
    assert.equal(await page.evaluate(() => location.hash), await page.evaluate(() => `#${document.querySelector('#slide-6').dataset.sid || 'slide-6'}`));
  }));
}

test('back to the slide a move has just left: a gap on the way does not pick the slide in between', (t) => steered(t, {}, async (page) => {
  assert.equal(await page.evaluate(async (ms) => {
    window.steer.key('ArrowRight');
    window.steer.key('ArrowLeft'); // the deck has not been seen to move yet
    await window.steer.to(0.8);
    await window.steer.wait(ms);
    return window.steer.current();
  }, GAP_MS), 1);
}));

test('the end of the move before does not count as the end of this one', (t) => steered(t, {}, async (page) => {
  assert.equal(await page.evaluate(async (ms) => {
    window.steer.key('ArrowRight');
    await window.steer.to(1);
    await window.steer.wait(ms);
    window.steer.key('ArrowRight');
    window.steer.ends = true;
    for (const late of ['scroll', 'scrollend']) document.querySelector('[data-deck]').dispatchEvent(new Event(late));
    await window.steer.wait(700); // the first frame of the new move is late
    return window.steer.current();
  }, GAP_MS), 3);
}));

test('a move that has ended is over: the reader\'s next scroll is followed after the usual quiet', (t) => steered(t, {}, async (page) => {
  assert.equal(await page.evaluate(async (ms) => {
    const deck = document.querySelector('[data-deck]');
    window.steer.key('ArrowRight');
    window.steer.ends = true;
    const ended = new Promise((done) => deck.addEventListener('scrollend', () => done(), { once: true }));
    await window.steer.to(1);
    await ended;
    window.steer.ends = false;
    await window.steer.to(2);
    await window.steer.wait(ms);
    return window.steer.current();
  }, GAP_MS), 3);
}));

test('a new height in the middle of a move, with the offset clamped to the last slide, keeps the slide asked for', (t) => steered(t, {}, async (page) => {
  assert.deepEqual(await page.evaluate(async (ms) => {
    window.steer.key('End');
    await window.steer.to(3);
    const style = document.createElement('style');
    style.textContent = '.deck { --deck-h: 400px !important; }';
    document.head.append(style);
    const deck = document.querySelector('[data-deck]');
    const clamped = [deck.clientHeight, deck.scrollTop];
    deck.dispatchEvent(new Event('scroll'));
    await window.steer.wait(ms);
    return [...clamped, window.steer.current()];
  }, GAP_MS), [400, (SLIDES - 1) * 400, SLIDES]);
}));

test('a slide height that is not a whole number (browser zoom): a move to the last slide still ends there', (t) => steered(t, {}, async (page) => {
  const got = await page.evaluate(async (ms) => {
    const deck = document.querySelector('[data-deck]');
    const last = document.querySelectorAll('.deck > .slide').length - 1;
    const style = document.createElement('style');
    style.textContent = '.deck { --deck-h: 640.5px !important; } .deck, .deck > .slide { height: 640.5px !important; }';
    document.head.append(style);
    window.dispatchEvent(new Event('resize'));
    await window.steer.wait(ms);
    window.steer.key('End');
    window.steer.ends = true;
    const ended = new Promise((done) => deck.addEventListener('scrollend', () => done(), { once: true }));
    await window.steer.to(last * 640.5 / deck.clientHeight);
    await ended;
    window.steer.ends = false;
    await window.steer.to((last - 1) * 640.5 / deck.clientHeight);
    await window.steer.wait(ms);
    return window.steer.current();
  }, GAP_MS);
  assert.equal(got, SLIDES - 1, 'the move was over, so the reader\'s scroll back is followed');
}));

test('a new height that stops a move short of its slide keeps the slide asked for', (t) => steered(t, {}, async (page) => {
  assert.equal(await page.evaluate(async () => {
    window.steer.key('End');
    await window.steer.to(2);
    const style = document.createElement('style');
    style.textContent = '.deck { --deck-h: 640px !important; } .deck, .deck > .slide { height: 640px !important; }';
    document.head.append(style);
    window.steer.ends = true;
    document.querySelector('[data-deck]').dispatchEvent(new Event('scrollend'));
    await window.steer.wait(700);
    return window.steer.current();
  }), SLIDES);
}));

test('a move the reader stops part of the way leaves the deck on the slide it stopped at, and scrolling is followed again', (t) => steered(t, {}, async (page) => {
  await page.keyboard.press('End');
  await page.evaluate(() => { window.steer.ends = true; return window.steer.to(2); }); // the scroll ends here, short of the last slide
  await isOn(page, 3);
  await page.evaluate(() => window.steer.to(4));
  await isOn(page, 5);
}));

// ---- a new height before its resize event ----------------------------------------------------------------------------------
// The layout has the new height and no resize event has come yet; Chromium runs timers here. The scroll offset is still the old one,
// or the browser has clamped it to the shorter deck, or it has snapped the slide back into place.
for (const [name, { snap = false, start, scrolledTo, height }] of [
  ['the old offset', { start: 3, height: 640 }],
  ['a slide the reader has just scrolled to', { start: 1, scrolledTo: 3, height: 640 }],
  ['an offset clamped to the shorter deck', { start: 5, height: 400 }],
  ['a snap deck', { snap: true, start: 3, height: 640 }],
  ['a snap deck the reader has just scrolled', { snap: true, start: 1, scrolledTo: 3, height: 640 }],
]) {
  test(`a scroll that settles after the window has changed size but before its resize event keeps the slide: ${name}`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(`${pageFor({ snap }).url}#slide-${start}`, { ...DESKTOP, ...MOTION });
    try {
      const want = scrolledTo ?? start;
      const got = await page.evaluate(async ([to, h, ms]) => {
        const deck = document.querySelector('[data-deck]');
        const wait = (time) => new Promise((done) => setTimeout(done, time));
        await wait(ms);
        if (to) {
          const scrolled = new Promise((done) => deck.addEventListener('scroll', () => done(), { once: true }));
          deck.scrollTo({ top: (to - 1) * deck.clientHeight, behavior: 'instant' });
          await scrolled;
        }
        const style = document.createElement('style');
        style.textContent = `.deck { --deck-h: ${h}px !important; } .deck, .deck > .slide { height: ${h}px !important; }`;
        document.head.append(style);
        const layout = deck.clientHeight;
        deck.dispatchEvent(new Event('scroll'));
        await wait(ms);
        // a late frame can bring one more scroll event, and the deck then settles after that one
        for (let tries = 0; to && Number(deck.dataset.current) !== to && tries < 50; tries += 1) await wait(100);
        const settled = Number(deck.dataset.current);
        window.dispatchEvent(new Event('resize'));
        return { layout, settled, current: Number(deck.dataset.current), top: deck.scrollTop };
      }, [scrolledTo, height, GAP_MS]);
      assert.deepEqual(got, { layout: height, settled: want, current: want, top: (want - 1) * height });
    } finally { await context.close(); }
  });
}

test('a resize that comes before a reader\'s scroll has settled keeps the slide the reader is on', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor().url, { ...DESKTOP, ...MOTION });
  try {
    assert.equal(await page.evaluate(() => new Promise((done) => {
      const deck = document.querySelector('[data-deck]');
      deck.addEventListener('scroll', () => { window.dispatchEvent(new Event('resize')); done(Number(deck.dataset.current)); }, { once: true });
      deck.scrollTo({ top: 2 * deck.clientHeight, behavior: 'instant' });
    })), 3);
  } finally { await context.close(); }
});

test('print changes neither the slide nor its place', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(`${pageFor().url}#slide-3`, { ...DESKTOP, ...MOTION });
  const wait = () => page.evaluate((ms) => new Promise((done) => setTimeout(done, ms)), GAP_MS);
  try {
    await wait();
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => { document.querySelector('[data-deck]').dispatchEvent(new Event('scroll')); window.dispatchEvent(new Event('resize')); });
    await wait();
    await page.emulateMedia({ media: 'screen' });
    await wait();
    const back = await readDeck(page);
    assert.deepEqual([back.current, back.top], [3, 2 * back.H]);
    await scrollDeck(page, 4 * back.H);
    await wait();
    const after = await readDeck(page);
    assert.deepEqual([after.current, after.top], [5, 4 * after.H], 'and the next scroll is followed');
  } finally { await context.close(); }
});

// ---- the three transitions ----------------------------------------------------------------------------------------------
const covered = async (page, fraction = 0.5) => {
  const { H } = await readDeck(page);
  await scrollDeck(page, Math.round(fraction * H));
};
const veilOf = (page) => page.evaluate(() => {
  const el = document.querySelector('#slide-1 > .slide-veil');
  if (!el) return null;
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return { display: cs.display, backdrop: cs.backdropFilter, position: cs.position, opacity: Number(cs.opacity), box: [r.left, r.top, r.width, r.height] };
});

test('blur: the veil carries a static backdrop blur, its opacity follows the scroll, and no animation names a filter', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor().url, { ...DESKTOP, ...MOTION });
  try {
    await covered(page, 0);
    const none = await veilOf(page);
    assert.match(none.backdrop, /blur\(/);
    assert.equal(none.opacity, 0, 'no veil before the next slide comes');
    await covered(page, 0.5);
    const half = await veilOf(page);
    assert.ok(Math.abs(half.opacity - 0.5) <= 0.05, `veil opacity ${half.opacity}`);
    assert.equal(half.display, 'block');
    const names = await page.evaluate(() => document.getAnimations().flatMap((a) => [...(a.effect?.getKeyframes?.().flatMap((k) => Object.keys(k)) ?? []), a.transitionProperty ?? '']).filter((k) => /filter/i.test(k)));
    assert.deepEqual(names, [], 'nothing animates filter or backdrop-filter');
    const transform = await page.evaluate(() => getComputedStyle(document.querySelector('#slide-1 .slide-inner')).transform);
    assert.equal(transform, 'none', 'blur does not also scale');
  } finally { await context.close(); }
});

test('blur: the veil loses its blur at 390, and under prefers-reduced-transparency, and washes the slide out instead (not a scale)', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const phone = await openPage(pageFor().url, { ...PHONE, ...MOTION });
  try {
    await covered(phone.page, 0.5);
    const veil = await veilOf(phone.page);
    assert.equal(veil.display, 'block');
    assert.equal(veil.backdrop, 'none', 'nothing blurs on a phone');
    assert.ok(Math.abs(veil.opacity - 0.5) <= 0.05, `the wash follows the scroll (${veil.opacity})`);
    assert.equal(await phone.page.evaluate(() => getComputedStyle(document.querySelector('#slide-1 .slide-inner')).transform), 'none', 'blur does not turn into scale');
  } finally { await phone.context.close(); }
  const { page, context } = await openPage(pageFor().url, { ...DESKTOP, ...MOTION });
  try {
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
    assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches), true);
    await covered(page, 0.5);
    assert.equal((await veilOf(page)).backdrop, 'none');
  } finally { await context.close(); }
});

test('blur: the veil covers the whole window whatever the covered slide has scrolled inside itself', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const tall = { ...FIXTURE, title: 'A tall one', sections: [{ type: 'text', title: 'A long slide', text: Array.from({ length: 5 }, (_, i) => `- Point ${i + 1} says one thing at some length so the slide runs long.`).join('\n') }, FIXTURE.sections[0]] };
  const { page, context } = await openPage(pageFor({ spec: tall }).url + '#slide-2', { width: 1100, height: 360, ...MOTION });
  try {
    const inner = await page.evaluate(() => { const s = document.querySelector('#slide-2'); s.scrollTop = s.scrollHeight; return { scrolls: s.scrollHeight > s.clientHeight + 1, top: s.scrollTop }; });
    assert.ok(inner.scrolls && inner.top > 0, `the slide is taller than the window and scrolled to its end (${JSON.stringify(inner)})`);
    const { H } = await readDeck(page);
    await scrollDeck(page, H + Math.round(H * 0.5));
    const box = await page.evaluate(() => { const r = document.querySelector('#slide-2 > .slide-veil').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
    assert.deepEqual(box.map(Math.round), [0, 0, 1100, 360], 'the veil is the window, not the first screen of the slide');
  } finally { await context.close(); }
});

test('scale: the covered slide steps back inside its frame and dims; clip: the frame shrinks into a card; neither has a veil', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const transition of ['scale', 'clip']) {
    const { page, context } = await openPage(pageFor({ transition }).url, { ...DESKTOP, ...MOTION });
    try {
      assert.equal(await veilOf(page), null, `${transition} has no veil element`);
      await covered(page, 0.5);
      const now = await page.evaluate(() => {
        const slide = document.querySelector('#slide-1');
        const inner = slide.querySelector('.slide-inner');
        return { transform: getComputedStyle(inner).transform, opacity: Number(getComputedStyle(inner).opacity), clip: getComputedStyle(slide).clipPath, slideTransform: getComputedStyle(slide).transform, deckBg: getComputedStyle(document.querySelector('[data-deck]')).backgroundColor, page: getComputedStyle(document.body).backgroundColor };
      });
      assert.equal(now.slideTransform, 'none', 'the slide box itself is never transformed');
      if (transition === 'scale') {
        assert.match(now.transform, /^matrix\(0\.92/, `scale ${now.transform}`);
        assert.ok(now.opacity < 0.8 && now.opacity > 0.5, `dim ${now.opacity}`);
        assert.equal(now.clip, 'none');
      } else {
        assert.match(now.clip, /^inset\(/);
        assert.notEqual(now.deckBg, now.page, 'a card needs a recessed ground behind it');
      }
    } finally { await context.close(); }
  }
});

test('every slide has an opaque ground, so a covered slide never shows through the one that arrives', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of ['dusk', 'press', 'poster', 'paper', 'mono']) {
    for (const colorScheme of ['light', 'dark']) {
      const { page, context } = await openPage(pageFor({ theme }).url, { ...DESKTOP, ...MOTION, colorScheme });
      try {
        const grounds = await page.evaluate(() => [...document.querySelectorAll('.slide')].map((s) => getComputedStyle(s).backgroundColor));
        assert.ok(grounds.every((c) => /^rgb\(/.test(c) || /^color\(/.test(c)), `${theme} ${colorScheme}: ${grounds.join(' | ')}`);
      } finally { await context.close(); }
    }
  }
});

// ---- the plain deck ---------------------------------------------------------------------------------------------------------
test('reduced motion gives today\'s deck: mandatory snap, nothing sticky, a slide as tall as the deck, art inside its slide', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, problems, context } = await openPage(pageFor().url, { ...DESKTOP, reducedMotion: 'reduce' });
  try {
    const now = await readDeck(page);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('pa-scroll')), false);
    assert.match(await page.evaluate(() => getComputedStyle(document.querySelector('[data-deck]')).scrollSnapType), /y mandatory/);
    assert.ok(now.slides.every((s) => s.position === 'relative'), `positions ${now.slides.map((s) => s.position)}`);
    assert.ok(now.slides.every((s) => Math.abs(s.height - now.H) < 1), `heights ${now.slides.map((s) => s.height)} against ${now.H}`);
    const art = await page.evaluate(() => { const s = document.querySelector('#slide-1'); const a = s.querySelector('.slide-art'); const sr = s.getBoundingClientRect(); const ar = a.getBoundingClientRect(); return { slide: [sr.width, sr.height], art: [ar.width, ar.height] }; });
    assert.ok(art.art[0] <= art.slide[0] + 1 && art.art[1] <= art.slide[1] + 1, `the art sits inside its slide: ${JSON.stringify(art)}`);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => { const d = document.querySelector('[data-deck]'); return Math.abs(d.scrollTop - document.querySelector('#slide-2').offsetTop) < 2 && d.scrollTop > 100; });
    assert.deepEqual(problems, []);
  } finally { await context.close(); }
});

test('a tall slide scrolls inside itself before the next slide comes', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const tall = { ...FIXTURE, title: 'A tall one', sections: [{ type: 'text', title: 'A long slide', text: Array.from({ length: 5 }, (_, i) => `- Point ${i + 1} says one thing at some length so the slide runs long.`).join('\n') }, FIXTURE.sections[0]] };
  const { page, context } = await openPage(pageFor({ spec: tall }).url + '#slide-2', { width: 1100, height: 360, ...MOTION });
  try {
    const before = await page.evaluate(() => { const s = document.querySelector('#slide-2'); return { scrolls: s.scrollHeight > s.clientHeight + 1, deck: document.querySelector('[data-deck]').scrollTop }; });
    assert.ok(before.scrolls, 'the slide is taller than the window');
    // Space is a paged key: it scrolls a tall slide first and moves on only at its bottom.
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('#slide-2').scrollTop > 0);
    const during = await page.evaluate(() => ({ slide: document.querySelector('#slide-2').scrollTop, deck: document.querySelector('[data-deck]').scrollTop, current: document.querySelector('[data-deck]').dataset.current }));
    assert.equal(during.deck, before.deck, 'the deck has not moved');
    assert.equal(during.current, '2');
    await page.waitForFunction(() => { const s = document.querySelector('#slide-2'); return s.scrollTop + s.clientHeight >= s.scrollHeight - 1; });
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('[data-deck]').dataset.current === '3');
  } finally { await context.close(); }
});

// ---- no grey film -------------------------------------------------------------------------------------------------------------
// The title slide, before anything covers it, against the same slide of a snap deck: the stack adds a ground and nothing else.
const REGIONS = { top: [0.02, 0.03, 0.2, 0.18], right: [0.86, 0.1, 0.98, 0.5], middle: [0.4, 0.45, 0.6, 0.55], left: [0.02, 0.5, 0.3, 0.7], low: [0.1, 0.8, 0.9, 0.9], corner: [0.8, 0.8, 0.98, 0.88] };
const shoot = async (page) => (await page.screenshot({ type: 'png' })).toString('base64');
const regionMeans = (page, b64, width, height) => page.evaluate(async ([data, rs, W, H]) => {
  const img = new Image();
  img.src = `data:image/png;base64,${data}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const out = {};
  for (const [name, [x0, y0, x1, y1]] of Object.entries(rs)) {
    const d = ctx.getImageData(Math.round(x0 * W), Math.round(y0 * H), Math.round((x1 - x0) * W), Math.round((y1 - y0) * H)).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; }
    out[name] = sum.map((s) => s / (d.length / 4));
  }
  return out;
}, [b64, REGIONS, width, height]);

for (const theme of ['dusk', 'press', 'poster', 'mono']) {
  for (const colorScheme of ['light', 'dark']) {
    test(`${theme} ${colorScheme}: the title slide of a stages deck has the colours of the snap deck's (no grey film)`, async (t) => {
      if (await skipUnlessBrowser(t)) return;
      const colours = {};
      for (const snap of [true, false]) {
        const { page, context } = await openPage(pageFor({ theme, snap }).url, { ...DESKTOP, ...MOTION, colorScheme });
        try {
          await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; }' });
          await frames(page);
          colours[snap ? 'snap' : 'stages'] = await regionMeans(page, await shoot(page), DESKTOP.width, DESKTOP.height);
        } finally { await context.close(); }
      }
      for (const name of Object.keys(REGIONS)) {
        const dist = Math.max(...colours.snap[name].map((v, i) => Math.abs(v - colours.stages[name][i])));
        assert.ok(dist <= 4, `${theme} ${colorScheme} ${name}: snap ${colours.snap[name].map(Math.round)}, stages ${colours.stages[name].map(Math.round)}, distance ${dist.toFixed(1)}`);
      }
    });
  }
}

// ---- the three transitions are plainly different ------------------------------------------------------------------------------
// Halfway through the hand-over from slide 1 to 2, a 300 px wide thumbnail of each transition against the others: mean absolute
// channel difference (0 to 255). Measured on dusk with this fixture: desktop 4.5, 4.3 and 3.7 to 4.6; phone 4.2 to 5.0; the same
// transition against itself is 0. The floor sits below the lowest measured pair, well above zero.
const THUMB_FLOOR = 3;
const THUMB_WIDTH = 300;
const thumbnail = (page, b64, width, height) => page.evaluate(async ([data, W, H, TW]) => {
  const img = new Image();
  img.src = `data:image/png;base64,${data}`;
  await img.decode();
  const th = Math.round((TW * H) / W);
  const canvas = document.createElement('canvas');
  canvas.width = TW;
  canvas.height = th;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, TW, th);
  return Array.from(ctx.getImageData(0, 0, TW, th).data);
}, [b64, width, height, THUMB_WIDTH]);
const thumbDistance = (a, b) => {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.length; i += 4) { sum += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); n += 3; }
  return sum / n;
};

for (const [name, size] of [['1280', DESKTOP], ['390', PHONE]]) {
  test(`${name}: blur, scale and clip are plainly different at 50% in a ${THUMB_WIDTH}px thumbnail`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const thumbs = {};
    for (const transition of ['blur', 'scale', 'clip']) {
      const { page, context } = await openPage(pageFor({ transition }).url, { ...size, ...MOTION });
      try {
        await noSnap(page);
        await covered(page, 0.5);
        thumbs[transition] = await thumbnail(page, await shoot(page), size.width, size.height);
      } finally { await context.close(); }
    }
    assert.equal(thumbDistance(thumbs.blur, thumbs.blur), 0, 'the same picture is no distance apart');
    for (const [a, b] of [['blur', 'scale'], ['blur', 'clip'], ['scale', 'clip']]) {
      const dist = thumbDistance(thumbs[a], thumbs[b]);
      assert.ok(dist >= THUMB_FLOOR, `${a} against ${b} at ${name}: ${dist.toFixed(1)} is under ${THUMB_FLOOR}`);
    }
  });
}

// ---- check.mjs -------------------------------------------------------------------------------------------------------------------
test('check.mjs is ok on a stages deck in each transition and reports its stages', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const transition of ['blur', 'scale', 'clip']) {
    const result = await checkPage(pageFor({ transition }).file);
    assert.deepEqual(result.problems, [], transition);
    assert.equal(result.status, 'ok', transition);
    assert.equal(result.stages, SLIDES, `${transition}: one stage per slide`);
    assert.equal(result.slides, SLIDES);
  }
});
