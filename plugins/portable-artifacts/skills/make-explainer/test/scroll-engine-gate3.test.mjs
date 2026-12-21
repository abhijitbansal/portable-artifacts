// shared/scroll engine, the third review's findings in a real browser: H2 (the reader's place when reduced motion is switched on, for a
// stage with no steps and no subscribers, whose --p nothing keeps fresh) and the page hook that H1, H4 and H5 need (a callback the page
// registers with mount(); the engine calls it when it arms or disarms and on a window resize, before it measures). One small page
// per test, built from the engine's own strings. Browser tests run one after another.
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
function writePage(body, { css = '', mount = 'PAScroll.mount()' } = {}) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>stage</title>
<script>${SCROLL_HEAD_JS}</script>
<style>${SCROLL_CSS}
html, body { margin: 0; }
.blk { height: ${BLOCK}px; background: #eee; }
.pa-pin { background: #fff; }
${css}</style></head><body>${body}
<script>${SCROLL_JS}
window.handle = ${mount};
window.paReady = true;</script></body></html>`;
  const file = path.join(scratchDir(), `engine3-${process.pid}-${counter++}.html`);
  fs.writeFileSync(file, html);
  return pathToFileURL(file).href;
}
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
const settle = async (page) => { await frames(page); await page.waitForTimeout(120); await frames(page); };
const toY = async (page, y) => { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y); await settle(page); };

// A stage with no data-pa-steps and nothing subscribed: on the CSS timeline path no scroll listener runs, so its --p is only read at
// load, on a resize and on refresh().
const PLAIN = '<div class="blk" id="before">before</div><div class="pa-stage" data-pa-stage="pin" style="--stage-len:300"><div class="pa-pin"><h2>Stage</h2><div class="big"></div></div></div><div class="blk" id="after">after</div>';
const SHORT_WHEN_PINNED = '.big { height: 1100px; background: #ddd; } .pa-scroll .pa-stage:not(.pa-off) .big { height: 300px; }';
const read = (page) => page.evaluate(() => {
  const stage = document.querySelector('.pa-stage');
  const r = stage.getBoundingClientRect();
  return {
    armed: document.documentElement.classList.contains('pa-scroll'),
    scrollY: Math.round(window.scrollY),
    stageTop: Math.round(r.top),
    stageBottom: Math.round(r.bottom),
    stageHeight: Math.round(r.height),
    afterTop: Math.round(document.getElementById('after').getBoundingClientRect().top),
    vh: window.innerHeight,
  };
});

test('H2 case A: a reader far below a stage whose --p went stale keeps their place when reduced motion is switched on', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(PLAIN, { css: SHORT_WHEN_PINNED }), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  await toY(page, BLOCK + 800); // half way through the stage
  await page.evaluate(() => window.handle.refresh()); // any resize or reload mid-stage reads --p once: it is now about 0.5
  await toY(page, BLOCK + 2400 + 300); // on to the section after the stage, with no scroll listener to keep the value fresh
  const start = await read(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settle(page);
  const off = await read(page);
  assert.equal(off.armed, false);
  assert.ok(Math.abs(off.afterTop - start.afterTop) <= 3, `the section after the stage stays put: ${start.afterTop} became ${off.afterTop}`);
  await context.close();
});

test('H2 case B: a reader inside a stage whose --p is stale at 0 stays in the same part of it when reduced motion is switched on', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(PLAIN, { css: SHORT_WHEN_PINNED }), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  await toY(page, BLOCK + 960); // 60 % of the 1600 px range; nothing has read --p since load, so the engine holds 0
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settle(page);
  const off = await read(page);
  assert.ok(off.stageHeight > off.vh, 'the plain stage is taller than the window');
  const through = -off.stageTop / (off.stageHeight - off.vh);
  assert.ok(through > 0.45 && through < 0.75, `the reader is still about 60 % through the stage (${through.toFixed(2)}): ${JSON.stringify(off)}`);
  await context.close();
});

// ---- the page hook ------------------------------------------------------------------------------------------------------------
const HOOKED = "PAScroll.mount({ layout: function (armed) { (window.__calls = window.__calls || []).push({ armed: armed, root: document.documentElement.classList.contains('pa-scroll'), off: document.querySelector('.pa-stage').classList.contains('pa-off') }); } })";

test('hook: the engine calls the page back when reduced motion goes off, with the page armed and the stage not yet judged', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(PLAIN, { css: SHORT_WHEN_PINNED, mount: HOOKED }), { width: 1280, height: 800, reducedMotion: 'reduce' });
  assert.equal(await page.evaluate(() => (window.__calls ?? []).length), 0, 'a page loaded under reduced motion is not asked to lay out until motion comes back');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await settle(page);
  assert.deepEqual(await page.evaluate(() => window.__calls), [{ armed: true, root: true, off: false }], 'once, armed, with pa-off cleared so the page measures the pinned layout');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settle(page);
  const calls = await page.evaluate(() => window.__calls);
  assert.deepEqual(calls[1], { armed: false, root: false, off: false }, 'and once more when it disarms');
  assert.equal(calls.length, 2);
  await context.close();
});

test('hook: a window resize calls the page back before the engine measures; refresh() does not', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(writePage(PLAIN, { css: SHORT_WHEN_PINNED, mount: HOOKED }), { width: 1280, height: 800, reducedMotion: 'no-preference' });
  await settle(page); // the load event asks once
  const count = () => page.evaluate(() => (window.__calls ?? []).length);
  const loaded = await count();
  await page.evaluate(() => window.handle.refresh());
  assert.equal(await count(), loaded, 'refresh() is the page asking the engine, not the other way round');
  await page.setViewportSize({ width: 1280, height: 700 });
  await settle(page);
  const calls = await page.evaluate(() => window.__calls);
  assert.ok(calls.length > loaded, 'a resize asks the page');
  assert.ok(calls.every((c) => c.armed === true && c.root === true), JSON.stringify(calls));
  await context.close();
});
