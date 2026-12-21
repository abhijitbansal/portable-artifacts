// The theme's character on a built dashboard, as the browser computes it: radius, heading weight and case from the
// pack, no sideways scroll, and the export menu still opens and takes clicks under the grain layer. One browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, haveBrowser, buildProject } from './helpers/browser.mjs';
import { loadCharacter } from '../shared/character.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'references/examples/sales-overview.json'), 'utf8'));

let browser;
after(() => Promise.race([browser?.close().catch(() => {}), new Promise((r) => setTimeout(r, 15000).unref())]));

async function open(theme, width) {
  browser ??= await launchBrowser();
  const { out } = buildProject(EXAMPLE, { theme });
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: 'light', reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(pathToFileURL(path.join(out, 'index.html')).href);
  await page.waitForFunction(() => window.paReady === true, null, { timeout: 15000 });
  return { page, context };
}

for (const theme of ['paper', 'mono', 'dusk']) {
  for (const width of [1280, 390]) {
    test(`${theme} @${width}: the pack's radius, heading weight and case reach the dashboard, and nothing scrolls sideways`, async (t) => {
      if (!(await haveBrowser())) return t.skip('no browser');
      const { knobs } = loadCharacter(theme);
      const { page, context } = await open(theme, width);
      try {
        const r = await page.evaluate(() => {
          const css = (sel, prop, pseudo) => { const el = document.querySelector(sel); return el ? getComputedStyle(el, pseudo)[prop] : null; };
          return {
            card: css('.card', 'borderRadius'),
            kpi: css('.kpi', 'borderRadius'),
            h1Weight: css('h1', 'fontWeight'),
            h1Case: css('h1', 'textTransform'),
            h2Weight: css('.card h2', 'fontWeight'),
            grain: css('body', 'content', '::before'),
            grainPointer: css('body', 'pointerEvents', '::before'),
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        assert.equal(r.card, knobs.radiusCard, '.card radius');
        assert.equal(r.kpi, knobs.radiusCard, '.kpi radius');
        assert.equal(r.h1Weight, String(knobs.headWeight), 'h1 weight');
        assert.equal(r.h1Case, knobs.headCase, 'h1 case');
        assert.equal(r.h2Weight, String(knobs.headWeight), '.card h2 weight');
        assert.equal(r.grain !== 'none' && r.grain !== 'normal', knobs.grain > 0, `body::before exists only when grain > 0 (${r.grain})`);
        if (knobs.grain > 0) assert.equal(r.grainPointer, 'none');
        assert.ok(r.overflow <= 0, `sideways scroll by ${r.overflow}px`);
      } finally {
        await context.close();
      }
    });
  }
}

test('the export menu opens and is the element at its own centre, with the grain layer on', async (t) => {
  if (!(await haveBrowser())) return t.skip('no browser');
  assert.ok(loadCharacter('dusk').knobs.grain > 0, 'dusk carries grain, so this proves the layer does not block');
  const { page, context } = await open('dusk', 1280);
  try {
    await page.locator('.export summary').first().click();
    const r = await page.evaluate(() => {
      const menu = document.querySelector('.export[open] .menu');
      const b = menu.getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { open: true, hit: menu.contains(hit) };
    });
    assert.equal(r.open, true);
    assert.ok(r.hit, 'the menu, not the grain layer, is hit at its centre');
  } finally {
    await context.close();
  }
});
