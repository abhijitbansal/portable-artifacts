// shared/scroll engine, the second review's findings in a real browser: G7 (a stage that is off comes back when it fits pinned,
// without moving the reader), G10 (reduced motion switched on or off while the page is open), G24 (one read pass, no inline --p
// where the CSS timeline writes it) and G17's marker (a covered deck slide). One small page per test, built from the engine's
// own strings. Browser tests run one after another.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { haveBrowser, openPage, closeSharedBrowser, scratchDir } from './helpers/browser.mjs';
import { SCROLL_CSS, SCROLL_JS, SCROLL_HEAD_JS } from '../shared/scroll/index.mjs';

after(closeSharedBrowser);

const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

const BLOCK = 1500;
let counter = 0;
function writePage(body, { css = '', head = SCROLL_HEAD_JS } = {}) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>stage</title>
<script>${head}</script>
<style>${SCROLL_CSS}
html, body { margin: 0; }
.blk { height: ${BLOCK}px; background: #eee; }
.pa-pin { background: #fff; }
${css}</style></head><body>${body}
<script>${SCROLL_JS}
window.handle = PAScroll.mount();
window.paReady = true;</script></body></html>`;
  const file = path.join(scratchDir(), `engine2-${process.pid}-${counter++}.html`);
  fs.writeFileSync(file, html);
  return pathToFileURL(file).href;
}
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
const settle = async (page) => { await frames(page); await page.waitForTimeout(120); await frames(page); };
const classes = (page) => page.evaluate(() => ({ html: document.documentElement.className, stage: document.querySelector('.pa-stage').className }));

const STAGE = (inner) => `<div class="blk" id="before">before</div><div class="pa-stage" data-pa-stage="pin" data-pa-steps="4" style="--stage-len:300"><div class="pa-pin"><h2>Stage</h2>${inner}</div></div><div class="blk" id="after">after</div>`;

// ---- G7 -----------------------------------------------------------------------------------------------------------------
// The chart and diagram stages size their drawing to the window only while pinned, so the plain layout is taller than the pinned
// one. Once off, a stage used to return only when its plain layout fitted.
const SHORT_WHEN_PINNED = '.big { height: 1100px; background: #ddd; } .pa-scroll .pa-stage:not(.pa-off) .big { height: 300px; }';

test('G7: a stage that was taken out of the pin comes back when the window grows, though its plain layout is taller than the window', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(STAGE('<div class="big"></div>'), { css: SHORT_WHEN_PINNED }), { width: 1280, height: 1000, reducedMotion: 'no-preference' });
  assert.ok(!(await classes(page)).stage.includes('pa-off'), 'pinned at 1000 px: the 300 px drawing fits');
  await page.setViewportSize({ width: 1280, height: 330 });
  await settle(page);
  assert.ok((await classes(page)).stage.includes('pa-off'), 'taken out of the pin at 330 px: it does not fit');
  await page.setViewportSize({ width: 1280, height: 1000 });
  await settle(page);
  assert.ok(!(await classes(page)).stage.includes('pa-off'), 'back in the pin at 1000 px, where the drawing is short again');
  await context.close();
});

test('G7: trying an off stage that is still too tall puts it back and does not move a reader who is below it (scroll anchoring on)', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  // 1500 px of content in a 800 px window: too tall pinned and plain, so the stage stays off, and each trial must leave no trace.
  const { page, context } = await openPage(writePage(STAGE('<div style="height:1500px"></div>')), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  assert.ok((await classes(page)).stage.includes('pa-off'));
  const at = BLOCK + 1700; // inside the plain stage, below its top
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), at);
  await frames(page);
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => { window.handle.refresh(); window.dispatchEvent(new Event('resize')); });
    await settle(page);
  }
  assert.equal(await page.evaluate(() => Math.round(window.scrollY)), at, 'the reader did not move');
  assert.ok((await classes(page)).stage.includes('pa-off'), 'and the stage is still a plain block');
  await context.close();
});

// ---- G10 ----------------------------------------------------------------------------------------------------------------
// Plain layout (reduced motion) is taller than the window, the pinned one is short, so the reader's place is easy to lose.
const BIG = { css: SHORT_WHEN_PINNED };
const countMotionListeners = () => {
  const real = window.matchMedia.bind(window);
  window.__mq = { added: 0, removed: 0 };
  window.matchMedia = (query) => {
    const list = real(query);
    if (String(query).includes('prefers-reduced-motion')) {
      const add = list.addEventListener.bind(list);
      const remove = list.removeEventListener.bind(list);
      list.addEventListener = (type, ...rest) => { if (type === 'change') window.__mq.added++; return add(type, ...rest); };
      list.removeEventListener = (type, ...rest) => { if (type === 'change') window.__mq.removed++; return remove(type, ...rest); };
    }
    return list;
  };
};
const stageState = (page) => page.evaluate(() => {
  const stage = document.querySelector('.pa-stage');
  const top = stage.getBoundingClientRect().top + window.scrollY;
  return {
    armed: document.documentElement.classList.contains('pa-scroll'),
    inlineP: stage.style.getPropertyValue('--p'),
    step: stage.getAttribute('data-pa-step'),
    p: parseFloat(getComputedStyle(stage).getPropertyValue('--p')),
    scrollY: Math.round(window.scrollY),
    top: Math.round(top),
    height: Math.round(stage.getBoundingClientRect().height),
    afterTop: Math.round(document.getElementById('after').getBoundingClientRect().top),
    vh: window.innerHeight,
  };
});
const toY = async (page, y) => { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y); await settle(page); };

test('G10: reduced motion switched on takes the page out of the armed state and keeps a reader inside the stage in the same part of it', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(STAGE('<div class="big"></div>'), BIG), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  await toY(page, BLOCK + 800); // half way through a 2400 px stage (range 1600)
  const before = await stageState(page);
  assert.ok(before.armed && Math.abs(before.p - 0.5) < 0.05 && before.step === '2', JSON.stringify(before));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settle(page);
  const after = await stageState(page);
  assert.equal(after.armed, false, 'html.pa-scroll is gone');
  assert.equal(after.inlineP, '', 'no --p is written');
  assert.equal(after.step, '3', 'the beat is the finished state (the last of four), as on a page that loaded under reduced motion');
  assert.ok(after.height > after.vh, 'the plain stage is taller than the window, so scrolling it is not progress');
  const fraction = (after.scrollY - after.top) / (after.height - after.vh);
  assert.ok(fraction > 0.3 && fraction < 0.7, `the reader is still about half way through the stage (${fraction.toFixed(2)})`);
  await toY(page, after.top);
  assert.equal((await stageState(page)).step, '3', 'scrolling the plain stage changes no beat');
  await context.close();
});

test('G10: a reader below or above the stage keeps their place in both directions', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const [name, y] of [['above', 600], ['below', BLOCK + 2400 + 300]]) {
    const { page, context } = await openPage(writePage(STAGE('<div class="big"></div>'), BIG), { width: 1280, height: 800, reducedMotion: 'no-preference' });
    await toY(page, y);
    const start = await stageState(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await settle(page);
    const off = await stageState(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await settle(page);
    const on = await stageState(page);
    if (name === 'above') {
      assert.deepEqual([off.scrollY, on.scrollY], [start.scrollY, start.scrollY], 'above the stage nothing moves');
    } else {
      // the content at the top of the window is the same content: the "after" block keeps its offset
      assert.ok(Math.abs(off.afterTop - start.afterTop) <= 3, `below, reduced on: ${start.afterTop} became ${off.afterTop}`);
      assert.ok(Math.abs(on.afterTop - start.afterTop) <= 3, `below, reduced off again: ${start.afterTop} became ${on.afterTop}`);
    }
    assert.equal(on.armed, true, `${name}: armed again`);
    await context.close();
  }
});

test('G10: turned off again, the page arms and --p follows the scroll; a page that loaded under reduced motion arms too', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(STAGE('<div class="big"></div>'), BIG), { width: 1280, height: 800, reducedMotion: 'reduce' });
  assert.equal((await stageState(page)).armed, false, 'loaded under reduced motion: not armed');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await settle(page);
  assert.equal((await stageState(page)).armed, true);
  await toY(page, BLOCK + 800);
  const mid = await stageState(page);
  assert.ok(Math.abs(mid.p - 0.5) < 0.05, `--p follows the scroll again (${mid.p})`);
  assert.equal(mid.step, '2');
  await context.close();
});

test('G10: a page that is not armed for any other reason is not armed by a motion change', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(STAGE('<div class="big"></div>'), { css: SHORT_WHEN_PINNED, head: '' }), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  assert.equal((await stageState(page)).armed, false, 'no head script: never armed');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settle(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await settle(page);
  assert.equal((await stageState(page)).armed, false, 'still not armed');
  await context.close();
});

test('G10: the engine listens for the motion query once, and destroy() removes that listener', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(STAGE('<div class="big"></div>'), BIG), { width: 1280, height: 800, reducedMotion: 'no-preference', init: countMotionListeners });
  assert.deepEqual(await page.evaluate(() => window.__mq), { added: 1, removed: 0 });
  await page.evaluate(() => window.handle.destroy());
  assert.deepEqual(await page.evaluate(() => window.__mq), { added: 1, removed: 1 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settle(page);
  assert.equal((await stageState(page)).armed, true, 'a destroyed engine no longer follows the query');
  await context.close();
});

// ---- G24 and G17 ----------------------------------------------------------------------------------------------------------
test('G24: on the timeline path a cover stage with a successor gets no inline --p; the last one does; covered slides are marked', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const slides = [1, 2, 3].map((n) => `<section class="pa-stage" data-pa-stage="cover" id="s${n}" style="height:100vh"><div class="pa-pin">Slide ${n}</div></section>`).join('');
  const css = '@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%)) { .pa-scroll:not(.pa-fallback) .pa-stage[data-pa-stage="cover"]:not(:last-child) { animation: pa-p 1s linear both; animation-timeline: scroll(root block); } }';
  const { page, context } = await openPage(writePage(`<div id="deck">${slides}</div>`, { css: `${css} .pa-stage[data-pa-stage="cover"] { position: sticky; top: 0; }` }), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  await toY(page, 800 * 2);
  const read = () => page.evaluate(() => [...document.querySelectorAll('.pa-stage')].map((s) => ({ inline: s.style.getPropertyValue('--p'), covered: s.hasAttribute('data-pa-covered') })));
  const got = await read();
  assert.deepEqual(got.map((s) => s.inline === ''), [true, true, false], 'only the last slide has an inline --p');
  assert.deepEqual(got.map((s) => s.covered), [true, true, true], 'slides 1 and 2 are covered, and the last one has nothing over it (p 1)');
  await toY(page, 0);
  assert.equal((await read())[0].covered, false, 'back at the top the first slide is no longer covered');
  await context.close();
});
