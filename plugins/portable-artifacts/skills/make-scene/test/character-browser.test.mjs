// The theme's character on the scene page chrome, as the browser computes it: the heading takes the pack's weight,
// the toolbar button radius is min(pack, 12px), and a drag on the canvas still orbits under the grain layer. The
// prefers-reduced-transparency rule that hides the layer is pinned in shared/test/character.test.mjs (grainCss);
// Playwright cannot emulate that media feature. Skips without Chromium (or without WebGL2 for the drag).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { buildWorldPage, canvasHash, launchBrowser } from './helpers/browser.mjs';
import { consoleProblem, skipUnlessReady } from './helpers/webgl.mjs';
import { loadCharacter } from '../shared/character.mjs';

const VIEWPORTS = [{ width: 1280, height: 800 }, { width: 390, height: 780 }];
const MAX_CHROME_RADIUS = 12;

let browser = null;
let skipReason = null;
before(async () => {
  try {
    browser = await launchBrowser();
  } catch (err) {
    skipReason = `no browser (${String(err.message).split('\n')[0]})`;
  }
});
after(async () => {
  await browser?.close();
});

async function open(t, theme, viewport, contextOptions = {}) {
  const { file } = await buildWorldPage(t, 'city', { spec: { theme } });
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', ...contextOptions });
  t.after(() => context.close());
  const page = await context.newPage();
  const problems = [];
  page.on('console', (m) => { const problem = consoleProblem(m); if (problem) problems.push(problem); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(() => document.querySelector('[data-pa-scene]').dataset.sceneState !== 'loading', null, { timeout: 10000 });
  return { page, problems };
}

for (const theme of ['dusk', 'paper']) {
  for (const viewport of VIEWPORTS) {
    test(`${theme} @${viewport.width}: heading weight and case, chrome radius min(pack, 12px), no sideways scroll`, async (t) => {
      if (!browser) return t.skip(skipReason);
      const { knobs } = loadCharacter(theme);
      const { page, problems } = await open(t, theme, viewport);
      const r = await page.evaluate(() => {
        const css = (sel, prop, pseudo) => { const el = document.querySelector(sel); return el ? getComputedStyle(el, pseudo)[prop] : null; };
        return {
          h1Weight: css('h1', 'fontWeight'),
          h1Case: css('h1', 'textTransform'),
          tool: css('.tool', 'borderRadius'),
          grain: css('body', 'content', '::before'),
          grainPointer: css('body', 'pointerEvents', '::before'),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      assert.equal(r.h1Weight, String(knobs.headWeight), 'h1 weight');
      assert.equal(r.h1Case, knobs.headCase, 'h1 case');
      assert.equal(r.tool, `${Math.min(parseFloat(knobs.radiusCard), MAX_CHROME_RADIUS)}px`, '.tool radius is min(pack, 12px)');
      assert.equal(r.grain !== 'none' && r.grain !== 'normal', knobs.grain > 0, `body::before exists only when grain > 0 (${r.grain})`);
      if (knobs.grain > 0) assert.equal(r.grainPointer, 'none', 'the grain takes no pointer events');
      assert.ok(r.overflow <= 0, `sideways scroll by ${r.overflow}px`);
      assert.deepEqual(problems, []);
    });
  }
}

test('a drag on the canvas still orbits with the grain layer over it', async (t) => {
  if (!browser) return t.skip(skipReason);
  const { page, problems } = await open(t, 'dusk', VIEWPORTS[0]);
  if (await skipUnlessReady(t, page, assert)) return;
  assert.ok(loadCharacter('dusk').knobs.grain > 0, 'dusk carries grain');
  const box = await page.locator('canvas').boundingBox();
  const before_ = await canvasHash(page);
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.45, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  assert.notEqual(await canvasHash(page), before_, 'the camera moved: the sampled pixels changed');
  assert.deepEqual(problems, []);
});
