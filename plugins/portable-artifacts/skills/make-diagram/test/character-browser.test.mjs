// The theme's character on the viewer chrome, as the browser computes it: the toolbar buttons stay buttons (a radius
// of at most 12 px), the heading takes the pack's weight, and the grain layer never takes input from the stage:
// a click on a node still selects it and the wheel still zooms. One browser, one file at a time.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildPage, example } from './helpers/browser.mjs';
import { openPage, closeBrowser, skipUnlessBrowser, settle, viewBox } from './helpers/page.mjs';
import { loadCharacter } from '../shared/character.mjs';

after(closeBrowser);

const THEMES = ['blueprint', 'dusk', 'poster'];
const WIDTHS = [1280, 390];
const MAX_CHROME_RADIUS = 12;

for (const theme of THEMES) {
  for (const width of WIDTHS) {
    test(`${theme} @${width}: chrome radius is min(pack, 12px), the heading takes the pack, the stage still takes clicks and the wheel`, async (t) => {
      if (await skipUnlessBrowser(t)) return;
      const { knobs } = loadCharacter(theme);
      const { url } = buildPage(example('story'), { theme, name: `character-${theme}` });
      const { page, problems, context } = await openPage(url, { width, height: width === 390 ? 800 : 900, reducedMotion: 'reduce' });
      try {
        const r = await page.evaluate(() => {
          const css = (sel, prop, pseudo) => { const el = document.querySelector(sel); return el ? getComputedStyle(el, pseudo)[prop] : null; };
          return {
            tool: css('.tool', 'borderRadius'),
            h1Weight: css('h1', 'fontWeight'),
            h1Case: css('h1', 'textTransform'),
            grain: css('body', 'content', '::before'),
            grainPointer: css('body', 'pointerEvents', '::before'),
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          };
        });
        const want = `${Math.min(parseFloat(knobs.radiusCard), MAX_CHROME_RADIUS)}px`;
        assert.equal(r.tool, want, '.tool radius is min(pack, 12px)');
        assert.ok(parseFloat(r.tool) <= MAX_CHROME_RADIUS);
        assert.equal(r.h1Weight, String(knobs.headWeight), 'h1 weight');
        assert.equal(r.h1Case, knobs.headCase, 'h1 case');
        assert.equal(r.grain !== 'none' && r.grain !== 'normal', knobs.grain > 0, `body::before exists only when grain > 0 (${r.grain})`);
        if (knobs.grain > 0) assert.equal(r.grainPointer, 'none', 'the grain takes no pointer events');
        assert.ok(r.overflow <= 0, `sideways scroll by ${r.overflow}px`);

        // A click at a node's own centre selects it, with the grain layer over the stage.
        // On a phone the diagram opens zoomed past the screen: Fit first, as explore-browser does.
        if (width === 390) await page.click('[data-act="fit"]');
        await settle(page);
        const c = await page.evaluate(() => { const b = document.querySelector('.pa-node[data-id="orders"]').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
        await page.mouse.click(c.x, c.y);
        assert.equal(await page.isVisible('[data-pa-panel]'), true, 'a click at the node centre opens the panel');
        await page.click('[data-pa-panel-close]');

        // The wheel over the stage still zooms: the viewBox shrinks.
        await settle(page);
        const before = (await viewBox(page))[2];
        await page.locator('#pa-stage').hover();
        for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -300);
        await settle(page);
        const after = (await viewBox(page))[2];
        assert.ok(after < before, `the wheel zooms in (${before} to ${after})`);
        assert.deepEqual(problems, []);
      } finally {
        await context.close();
      }
    });
  }
}
