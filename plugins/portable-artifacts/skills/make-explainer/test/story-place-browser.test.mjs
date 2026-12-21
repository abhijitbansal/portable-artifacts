// The reader's place when reduced motion is switched while a page is open, in a real browser. The engine remembers the place as
// content (the stage and how far through it, or the block at the window top and its distance), so the cases here change the height
// of what lies above the stage (a <details> opened, the Simple English toggle), reach a deck by wheel, and switch more than once.
// "Kept" means: a block above or below the stage is within a line of where it was; a reader inside a stage is still inside it.
// Browser tests run one after another.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';

after(closeSharedBrowser);

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.explainer.json`), 'utf8'));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
const MOVED = 14; // a line of text; a section that has not risen yet is 10 px off
const MOTION = { reducedMotion: 'no-preference' };

const settle = async (page) => {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), 80)))));
};
const toY = async (page, y) => { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y); await settle(page); };
const switchTo = async (page, reduced) => { await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' }); await settle(page); };

const LONG = 'The path climbs for an hour and then it does not. Nobody hurries here, and the light stays long on the grass until well after supper. '.repeat(5);
const text = (n) => ({ type: 'text', title: `Part ${n} of the walk`, text: `Number ${n}. ${LONG}\n\nSecond paragraph of ${n}. ${LONG}` });
// The fixture's own stage, with long text sections before it (one of them a <details>) and six after it.
function richSpec(fixtureName, { simple = false } = {}) {
  const spec = fixture(fixtureName);
  const staged = spec.sections.find((s) => s.scroll);
  const head = [text(1), text(2), { type: 'details', title: 'More', summary: 'Open me', text: Array.from({ length: 5 }, (_, i) => `Detail ${i}. ${LONG}`).join('\n\n') }, text(3)];
  spec.sections = [...head, staged, ...[4, 5, 6, 7, 8, 9].map(text)];
  if (simple) spec.sections.filter((s) => s.type === 'text').slice(0, 3).forEach((s) => { s.simple = { text: 'Short words. All is fine.' }; });
  return spec;
}
const built = new Map();
const pageOf = (key, make) => {
  if (!built.has(key)) built.set(key, buildSpec(make(), { name: key }));
  return built.get(key);
};

// The stage's box in the page (the layers hero is not a box when plain: its section stands for it).
const geometry = (page) => page.evaluate(() => {
  const s = document.querySelector('.pa-stage');
  const r = (s.getClientRects().length ? s : s.parentElement).getBoundingClientRect();
  return { top: r.top + window.scrollY, bottom: r.bottom + window.scrollY, height: r.height, vh: window.innerHeight };
});
// What a reader would notice moving: the section just above the stage and the one just below it, and the stage's own box.
const read = (page) => page.evaluate(() => {
  const secs = [...document.querySelectorAll('main .sec')];
  const k = secs.findIndex((s) => s.querySelector('.pa-stage'));
  const r = document.querySelector('.pa-stage').getBoundingClientRect();
  return { above: secs[k - 1].getBoundingClientRect().top, below: secs[k + 1].getBoundingClientRect().top, stage: [r.top, r.bottom] };
});
const POSITIONS = {
  above: (g) => g.top - 300,
  inside: (g) => g.top + 0.3 * Math.max(0, g.height - g.vh),
  tail: (g) => g.bottom - 250, // the pinned stage is leaving: its end is 250 px down the window
  tailFar: (g) => g.bottom - 600, // the stage end is 600 px down the window: further than the plain stage is tall
  below: (g) => g.bottom + 500,
};
function assertKept(where, before, after, label) {
  if (where === 'inside') {
    assert.ok(after.stage[0] <= 5 && after.stage[1] > 0, `${label}: the reader was inside the stage and is now outside it: ${JSON.stringify(after.stage)}`);
    return;
  }
  const key = where === 'above' ? 'above' : 'below';
  assert.ok(Math.abs(after[key] - before[key]) <= MOVED, `${label}: the section ${key} the stage was ${Math.round(before[key])}px from the top and is now ${Math.round(after[key])}px`);
}

// ---- content above the stage changes height (F1) ------------------------------------------------------------------------------------
for (const [moment, name] of [['reel', 'story-reel'], ['build', 'story-build']]) {
  test(`${moment}: a <details> opened above the stage, then reduced motion on: a reader above, inside, at the tail of and below the stage keeps their place (1280 and 390)`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { url } = pageOf(`place-${moment}`, () => richSpec(name));
    for (const width of [1280, 390]) {
      for (const where of ['above', 'inside', 'tail', 'below']) {
        const { page, context } = await openPage(url, { width, height: 800, ...MOTION });
        await settle(page);
        await page.evaluate(() => { document.querySelector('main details').open = true; });
        await settle(page);
        await toY(page, Math.round(POSITIONS[where](await geometry(page))));
        const before = await read(page);
        await switchTo(page, true);
        assertKept(where, before, await read(page), `${moment} ${width} ${where}`);
        await context.close();
      }
    }
  });
}

test('build: the Simple English toggle pressed, then reduced motion on: a reader above, inside and below the stage keeps their place (1280 and 390)', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageOf('place-simple', () => richSpec('story-build', { simple: true }));
  for (const width of [1280, 390]) {
    for (const where of ['above', 'inside', 'below']) {
      const { page, context } = await openPage(url, { width, height: 800, ...MOTION });
      await settle(page);
      await page.click('[data-simple-toggle]');
      await settle(page);
      await toY(page, Math.round(POSITIONS[where](await geometry(page))));
      const before = await read(page);
      await switchTo(page, true);
      assertKept(where, before, await read(page), `build simple ${width} ${where}`);
      await context.close();
    }
  }
});

// ---- the second and third switch (F2, F10) ----------------------------------------------------------------------------------------
for (const [moment, name] of [['path', 'story-path'], ['reel', 'story-reel'], ['build', 'story-build']]) {
  test(`${moment}: reduced motion on, off, on: a reader above, inside, at the tail of and below the stage keeps their place at every switch (1280)`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { url } = pageOf(`place-${moment}`, () => richSpec(name));
    for (const where of ['above', 'inside', 'tail', 'tailFar', 'below']) {
      const { page, context } = await openPage(url, { width: 1280, height: 800, ...MOTION });
      await settle(page);
      await toY(page, Math.round(POSITIONS[where](await geometry(page))));
      const home = await read(page);
      for (const [i, reduced] of [true, false, true].entries()) {
        const before = await read(page);
        await switchTo(page, reduced);
        const label = `${moment} ${where} switch ${i + 1} (${reduced ? 'reduced' : 'motion'})`;
        if (where === 'tailFar') {
          // the plain stage is shorter than 600 px, so its end cannot be there: the reader is at the top of it, and the pinned stage's
          // end is back where it was when the reader returns to motion
          const after = await read(page);
          if (reduced) assert.ok(after.stage[0] <= 5 && after.stage[1] > 0, `${label}: the stage is not at the top of the window: ${JSON.stringify(after.stage)}`);
          else assert.ok(Math.abs(after.below - home.below) <= MOVED, `${label}: the section below the stage was ${Math.round(home.below)}px from the top and is now ${Math.round(after.below)}px`);
        } else {
          assertKept(where, before, await read(page), label);
        }
      }
      await context.close();
    }
  });
}

// ---- reduced motion off, a reader below the stage at any offset (F2) -------------------------------------------------------------------
// The gaps between sections are what a reader can stand in: the hit under the window top is then the page's own column, not a block.
for (const [moment, name] of [['path', 'story-path'], ['reel', 'story-reel'], ['build', 'story-build']]) {
  test(`${moment}: a reader below the stage, at every 40 px offset, keeps their place when reduced motion goes off (1280)`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { url } = pageOf(`place-${moment}`, () => richSpec(name));
    const { page, context } = await openPage(url, { width: 1280, height: 800, reducedMotion: 'reduce' });
    await settle(page);
    const g = await geometry(page);
    const lost = [];
    let n = 0;
    for (let y = Math.round(g.bottom + 20); y < g.bottom + 2000; y += 40) {
      await switchTo(page, true);
      await toY(page, y);
      const mark = await page.evaluate(() => {
        const secs = [...document.querySelectorAll('main .sec')];
        const i = secs.findIndex((s) => !s.querySelector('.pa-stage') && s.getBoundingClientRect().bottom > 0 && s.getBoundingClientRect().top > document.querySelector('.pa-stage').getBoundingClientRect().top);
        return { i, top: secs[i].getBoundingClientRect().top };
      });
      await switchTo(page, false);
      const now = await page.evaluate((i) => document.querySelectorAll('main .sec')[i].getBoundingClientRect().top, mark.i);
      n++;
      if (Math.abs(now - mark.top) > MOVED) lost.push(`y=${y}: ${Math.round(mark.top)} -> ${Math.round(now)}`);
    }
    assert.ok(n >= 40, `swept ${n} offsets`);
    assert.deepEqual(lost, [], `${moment}: ${lost.length} of ${n} offsets lost the place`);
    await context.close();
  });
}

// ---- a stages deck reached by wheel or by a jump (F4) -----------------------------------------------------------------------------
const deckState = (page) => page.evaluate(() => {
  const d = document.querySelector('[data-deck]');
  return { current: d.dataset.current, at: Math.round((d.scrollTop / d.clientHeight) * 100) / 100 };
});
for (const how of ['wheel', 'scrollTo']) {
  test(`a stages deck reached by ${how} keeps slide 2, 3 and 4 when reduced motion goes on, and when it goes off again`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { url } = pageOf('place-deck', () => ({ ...fixture('deck-scroll'), theme: 'dusk' }));
    for (const slide of [2, 3, 4]) {
      const { page, context } = await openPage(url, { width: 1280, height: 800, ...MOTION });
      await settle(page);
      if (how === 'wheel') {
        await page.mouse.move(640, 400);
        // one wheel of exactly the slides' height, then wait until the deck stops moving: the reader is on the slide
        await page.mouse.wheel(0, (slide - 1) * 800);
        for (let i = 0, last = -1; i < 40; i++) {
          await page.waitForTimeout(100);
          const at = (await deckState(page)).at;
          if (at === last) break;
          last = at;
        }
      } else {
        await page.evaluate((v) => document.querySelector('[data-deck]').scrollTo({ top: v, behavior: 'instant' }), (slide - 1) * 800);
      }
      await settle(page);
      await page.waitForTimeout(400);
      const before = await deckState(page);
      assert.ok(before.at >= slide - 1 && before.at < slide - 0.5, `${how} reached slide ${slide}: ${JSON.stringify(before)}`);
      const same = async (label) => {
        const now = await deckState(page);
        // the same slide: a wheel can stop a little past one, and the plain deck's own snap then settles on it
        assert.ok(now.current === before.current && Math.round(now.at) === Math.round(before.at) && Math.abs(now.at - Math.round(before.at)) <= 0.12, `${how}, slide ${slide}, ${label}: ${JSON.stringify(before)} became ${JSON.stringify(now)}`);
      };
      await switchTo(page, true);
      await same('reduced motion on');
      await switchTo(page, false);
      await same('reduced motion off again');
      await context.close();
    }
  });
}

// ---- the hero title does not follow a phone's address bar (F5) ----------------------------------------------------------------------
// Headless Chromium has no address bar, so 100svh and window.innerHeight move together when the window is resized and cannot be told
// apart that way. What is tested is the input: with innerHeight reported 80 px taller (what a hidden address bar does) and the layout
// asked again, the fit of the title is the one it had. A real resize still refits it (the H5 tests in story-gate3-browser).
test('the layers hero title is fitted to the small viewport height, not window.innerHeight', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const spec = fixture('story-layers');
  spec.title = 'The evening release and the long road home for everybody who waited';
  const { url } = pageOf('place-hero', () => spec);
  for (const [width, height] of [[360, 560], [375, 553]]) {
    const { page, context } = await openPage(url, { width, height, ...MOTION });
    await settle(page);
    const fit = () => page.evaluate(() => document.querySelector('.st-layers h1').style.getPropertyValue('--fit'));
    const before = await fit();
    assert.notEqual(before, '', `${width}x${height}: the title is stepped down, so the test can see a change`);
    await page.evaluate(() => {
      const real = window.innerHeight;
      Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => real + 80 });
      window.dispatchEvent(new Event('resize'));
    });
    await settle(page);
    assert.equal(await fit(), before, `${width}x${height}: the fit changed with innerHeight alone`);
    await context.close();
  }
});
