// shared/scroll in a real browser: --p follows the scroll on the CSS timeline path and on the rAF fallback path
// (the fallback is forced by making CSS.supports refuse animation-timeline, which also arms the page as `pa-fallback`),
// reduced motion and a dead runtime leave nothing pinned, a pin taller than the viewport unpins, and the engine works
// when the scroller is an element. One small page per test, built from the engine's own strings.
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

const BLOCK = 1500; // px of plain page above and below the stage
let counter = 0;
// `anchor: true` leaves the browser's scroll anchoring on, as on a real page. The tests that resize the viewport turn it
// off: the stage's own height (300 svh) changes with the viewport there, and the shift that causes is the browser's doing.
function writePage(body, { runtime = true, mount = 'PAScroll.mount();', extraCss = '', anchor = false } = {}) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>stage</title>
<script>${SCROLL_HEAD_JS}</script>
<style>${SCROLL_CSS}
html, body { margin: 0; }
.blk { height: ${BLOCK}px; background: #eee; }
.pa-pin { background: #fff; }
.scroller { height: 100vh; overflow: auto; }
${anchor ? '' : 'html, body, .scroller { overflow-anchor: none; }'}
${extraCss}</style></head><body>${body}
<script>${runtime ? SCROLL_JS : ''}
${runtime ? mount : ''}
window.paReady = true;</script></body></html>`;
  const file = path.join(scratchDir(), `engine-${process.pid}-${counter++}.html`);
  fs.writeFileSync(file, html);
  return pathToFileURL(file).href;
}

const STAGE = '<div class="pa-stage" data-pa-stage="pin" data-pa-steps="4" style="--stage-len:300"><div class="pa-pin"><h2 id="h">Stage</h2></div></div>';
const page3 = `<div class="blk">before</div>${STAGE}<div class="blk">after</div>`;

// CSS.supports refuses animation-timeline, so the head script arms the page as `pa-fallback` and the CSS rule stays off.
const forceFallback = () => {
  const orig = CSS.supports.bind(CSS);
  CSS.supports = (...args) => (String(args[0]).includes('animation-timeline') ? false : orig(...args));
};
const MODES = [['CSS path', undefined], ['fallback path', forceFallback]];

const scrollTo = (page, y, selector = null) => page.evaluate(async ({ y, selector }) => {
  const el = selector ? document.querySelector(selector) : null;
  if (el) el.scrollTo({ top: y, behavior: 'instant' }); else window.scrollTo({ top: y, behavior: 'instant' });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}, { y, selector });

const readStage = (page) => page.evaluate(() => {
  const stage = document.querySelector('.pa-stage');
  const pin = stage.querySelector('.pa-pin');
  return {
    p: parseFloat(getComputedStyle(stage).getPropertyValue('--p')),
    inlineP: stage.style.getPropertyValue('--p'),
    pinTop: Math.round(pin.getBoundingClientRect().top),
    pinPosition: getComputedStyle(pin).position,
    stageHeight: Math.round(stage.getBoundingClientRect().height),
    step: stage.dataset.paStep ?? null,
    off: stage.classList.contains('pa-off'),
    classes: document.documentElement.className,
  };
});

for (const [name, init] of MODES) {
  test(`${name}: --p follows the scroll and the pin stays at the top`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context, problems } = await openPage(writePage(page3), { width: 1280, height: 800, reducedMotion: 'no-preference', init });
    const range = 3 * 800 - 800; // a 300 svh stage minus one viewport
    const stops = [[0, 0], [0.5, 0.5], [1, 1]];
    for (const [at, want] of stops) {
      await scrollTo(page, BLOCK + at * range);
      const s = await readStage(page);
      assert.ok(Math.abs(s.p - want) <= 0.05, `${name}: --p ${s.p} at ${at * 100}%, wanted ${want}`);
      if (at === 0.5) {
        assert.equal(s.pinTop, 0, `${name}: the pin sits at the top at 50 %`);
        assert.equal(s.pinPosition, 'sticky');
        assert.equal(s.step, '2', `${name}: data-pa-steps="4" writes step 2 at 50 %`);
      }
      if (init) assert.notEqual(s.inlineP, '', `${name}: the fallback writes --p inline`);
      else assert.equal(s.inlineP, '', `${name}: the CSS timeline drives --p, nothing is written inline`);
    }
    const s = await readStage(page);
    assert.equal(s.classes.includes('pa-fallback'), Boolean(init));
    assert.deepEqual(problems, []);
    await context.close();
  });

  test(`${name}: resize recomputes --p for the new sizes`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(writePage(page3), { width: 1280, height: 800, reducedMotion: 'no-preference', init });
    await scrollTo(page, BLOCK + 800);
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.waitForTimeout(150);
    const want = await page.evaluate(() => {
      const top = document.querySelector('.pa-stage').getBoundingClientRect();
      return PAScroll.pinProgress(top.top, top.height, window.innerHeight);
    });
    const s = await readStage(page);
    assert.ok(want > 0.3 && want < 0.9, `the probe lands inside the stage (${want})`);
    assert.ok(Math.abs(s.p - want) <= 0.05, `${name}: --p ${s.p} after resize, pinProgress says ${want}`);
    await context.close();
  });

  test(`${name}: an element scroller works the same`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const body = `<div class="scroller" id="sc">${page3}</div>`;
    const url = writePage(body, { mount: "PAScroll.mount({ root: document.getElementById('sc') });" });
    const { page, context } = await openPage(url, { width: 1280, height: 800, reducedMotion: 'no-preference', init });
    await scrollTo(page, BLOCK + 800, '#sc');
    const s = await readStage(page);
    assert.ok(Math.abs(s.p - 0.5) <= 0.05, `${name}: --p ${s.p} in an element scroller at 50 %`);
    assert.equal(s.pinTop, 0, 'the pin sits at the top of the scroller');
    await context.close();
  });
}

test('reduced motion: nothing pins and --p is 1', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(page3), { width: 1280, height: 800, reducedMotion: 'reduce' });
  const s = await readStage(page);
  assert.ok(!s.classes.includes('pa-scroll'), 'the page is not armed');
  assert.equal(s.pinPosition, 'static');
  assert.equal(s.p, 1);
  assert.ok(s.stageHeight < 400, `the stage takes its natural height (${s.stageHeight})`);
  await context.close();
});

test('reduced motion beats an armed page and an inline --p', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(page3), { width: 1280, height: 800, reducedMotion: 'reduce' });
  await page.evaluate(() => {
    document.documentElement.classList.add('pa-scroll');
    document.querySelector('.pa-stage').style.setProperty('--p', '0.2');
  });
  const s = await readStage(page);
  assert.equal(s.p, 1, 'the !important rule wins over the inline value');
  assert.equal(s.pinPosition, 'static');
  await context.close();
});

test('the page disarms when the runtime never starts', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(page3, { runtime: false }), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  assert.ok((await readStage(page)).classes.includes('pa-scroll'), 'armed at first');
  await page.waitForTimeout(2200);
  const s = await readStage(page);
  assert.ok(!s.classes.includes('pa-scroll'), 'disarmed after 2 s');
  assert.equal(s.pinPosition, 'static');
  assert.equal(s.p, 1);
  await context.close();
});

test('a pin taller than the viewport unpins and nothing is clipped', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const tall = '<div class="pa-stage" data-pa-stage="pin" style="--stage-len:300"><div class="pa-pin"><div style="height:1200px">long step text</div><p id="last">The last line</p></div></div>';
  const { page, context } = await openPage(writePage(`<div class="blk">before</div>${tall}<div class="blk">after</div>`), { width: 390, height: 500, reducedMotion: 'no-preference' });
  const s = await readStage(page);
  assert.ok(s.off, 'the stage has pa-off');
  assert.equal(s.pinPosition, 'static');
  assert.equal(s.p, 1);
  await page.evaluate(() => document.getElementById('last').scrollIntoView({ block: 'center' }));
  const m = await page.evaluate(() => {
    const last = document.getElementById('last').getBoundingClientRect();
    const pin = document.querySelector('.pa-pin').getBoundingClientRect();
    return { top: last.top, bottom: last.bottom, pinBottom: pin.bottom, inner: window.innerHeight, pinHeight: pin.height, overflow: getComputedStyle(document.querySelector('.pa-pin')).overflow };
  });
  assert.ok(m.top >= 0 && m.bottom <= m.inner, `the last line is on screen (${m.top}..${m.bottom} of ${m.inner})`);
  assert.ok(m.bottom <= m.pinBottom + 1, 'the last line sits inside the pin box');
  assert.ok(m.pinHeight >= 1200, `the pin grew to its content (${m.pinHeight})`);
  assert.equal(m.overflow, 'visible');
  await context.close();
});

test('a pin that fits is not unpinned, and refresh() lifts the pin when its content grows', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(page3, { mount: 'window.mounted = PAScroll.mount();' }), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  assert.equal((await readStage(page)).off, false);
  await page.evaluate(() => {
    const filler = document.createElement('div');
    filler.style.height = '1200px';
    document.querySelector('.pa-pin').append(filler);
    window.mounted.refresh();
  });
  assert.equal((await readStage(page)).off, true, 'taller than the viewport after the change');
  await context.close();
});

test('data-pa-flat makes a stage that fits unpin on refresh(), and removing it pins the stage again', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(page3, { mount: 'window.mounted = PAScroll.mount();' }), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  assert.equal((await readStage(page)).off, false);
  await page.evaluate(() => { document.querySelector('.pa-stage').setAttribute('data-pa-flat', ''); window.mounted.refresh(); });
  const flat = await readStage(page);
  assert.equal(flat.off, true, 'flat stage is laid out as a plain block');
  assert.equal(flat.pinPosition, 'static');
  assert.equal(flat.p, 1);
  await page.evaluate(() => { document.querySelector('.pa-stage').removeAttribute('data-pa-flat'); window.mounted.refresh(); });
  assert.equal((await readStage(page)).off, false, 'pinned again once the stage is no longer flat');
  await context.close();
});

for (const [name, init] of MODES) {
  test(`${name}: refresh() and a resize event leave a reader who is mid-stage where they are`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const url = writePage(page3, { anchor: true, mount: 'window.mounted = PAScroll.mount();' });
    const { page, context } = await openPage(url, { width: 1280, height: 800, reducedMotion: 'no-preference', init });
    await scrollTo(page, BLOCK + 800);
    const before = await page.evaluate(() => window.scrollY);
    await page.evaluate(() => { window.mounted.refresh(); window.dispatchEvent(new Event('resize')); });
    await page.waitForTimeout(150);
    const after = await page.evaluate(() => window.scrollY);
    assert.equal(after, before, `${name}: scrollY ${before} became ${after}`);
    const s = await readStage(page);
    assert.ok(Math.abs(s.p - 0.5) <= 0.05, `${name}: --p ${s.p}`);
    assert.equal(s.off, false);
    await context.close();
  });
}

test('a cover stage in an element scroller: sticky, and --p is how far the next block has slid over it', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const body = '<div class="scroller" id="sc"><div class="pa-stage cover" data-pa-stage="cover"><div class="pa-pin"><h2>Cover</h2></div></div><div class="next">Next block</div><div class="blk">tail</div></div>';
  const url = writePage(body, { mount: "PAScroll.mount({ root: document.getElementById('sc') });", extraCss: 'h2 { margin: 0; } .cover { height: 100svh; } .next { height: 100svh; background: #ccc; position: relative; }' });
  const { page, context } = await openPage(url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  const read = () => page.evaluate(() => ({ p: parseFloat(document.querySelector('.cover').style.getPropertyValue('--p')), top: Math.round(document.querySelector('.cover').getBoundingClientRect().top), progress: PAScroll.progressOf(document.querySelector('.cover')) }));
  for (const [y, want] of [[0, 0], [400, 0.5], [800, 1]]) {
    await scrollTo(page, y, '#sc');
    const s = await read();
    assert.ok(Math.abs(s.p - want) <= 0.02, `--p ${s.p} at scrollTop ${y}, wanted ${want}`);
    assert.ok(Math.abs(s.progress - want) <= 0.02, `progressOf ${s.progress}`);
    assert.equal(s.top, 0, 'the cover stays at the top of the scroller');
  }
  await context.close();
});

test('onProgress fires, progressOf agrees, scrollToProgress lands, and unsubscribing stops the callbacks', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(page3), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  await page.evaluate(() => {
    window.calls = [];
    window.stage = document.querySelector('.pa-stage');
    window.unsubscribe = PAScroll.onProgress(window.stage, (p, stage) => window.calls.push({ p, same: stage === window.stage }));
  });
  await scrollTo(page, BLOCK + 800);
  await page.waitForTimeout(100);
  const got = await page.evaluate(() => ({ n: window.calls.length, last: window.calls.at(-1), progress: PAScroll.progressOf(window.stage) }));
  assert.ok(got.n > 0, 'the callback fired');
  assert.ok(got.last.same, 'the callback gets the stage');
  assert.ok(Math.abs(got.last.p - 0.5) <= 0.05, `callback p ${got.last.p}`);
  assert.ok(Math.abs(got.progress - 0.5) <= 0.05, `progressOf ${got.progress}`);
  await page.evaluate(() => { window.unsubscribe(); window.calls.length = 0; });
  await scrollTo(page, BLOCK + 1600);
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.calls.length), 0, 'no callback after unsubscribing');
  await page.evaluate(() => PAScroll.scrollToProgress(window.stage, 0.25));
  await page.waitForTimeout(100);
  const landed = await readStage(page);
  assert.ok(Math.abs(landed.p - 0.25) <= 0.05, `scrollToProgress landed at ${landed.p}`);
  await context.close();
});
