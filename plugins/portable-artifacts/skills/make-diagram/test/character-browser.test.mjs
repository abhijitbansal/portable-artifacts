// The theme's character on the viewer chrome, as the browser computes it: the toolbar buttons stay buttons (a radius
// of at most 12 px), the heading takes the pack's weight, no grain layer lies over the page, and a click on a node
// still selects it and the wheel still zooms. One browser, one file at a time.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildPage, example } from './helpers/browser.mjs';
import { openPage, closeBrowser, skipUnlessBrowser, settle, viewBox } from './helpers/page.mjs';
import { loadCharacter } from '../shared/character.mjs';

after(closeBrowser);

const THEMES = ['blueprint', 'dusk', 'poster'];
const WIDTHS = [1280, 390];
const MAX_CHROME_RADIUS = 12;

// ---- F2 + F3: the grain never touches what the diagram draws ---------------------------------------------------
// The page carries no grain layer at all, so the stage (nodes, edges, labels) is exactly what the tokens say: the shot
// of the built page equals the shot with the grain forced off, and node-label contrast is the token contrast. The
// proof step lays a grain-like overlay over the page (the old z-index 60 layer) and the shot must then differ, so the
// comparison can see a layer if one ever comes back.
const GRAIN_THEMES = ['brief', 'ink', 'dusk', 'press', 'poster'];
const OVERLAY = 'body::before { content: ""; position: fixed; inset: 0; z-index: 60; pointer-events: none; background: var(--text); opacity: 0.09; }';

async function stageShot(page, css) {
  const style = css ? await page.addStyleTag({ content: css }) : null;
  await settle(page);
  const png = await page.locator('#pa-stage').screenshot();
  if (style) await style.evaluate((el) => el.remove());
  return png;
}

for (const theme of GRAIN_THEMES) {
  test(`${theme}: no grain layer lies over the page, and the stage is pixel-identical with the grain forced off`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    assert.ok(loadCharacter(theme).knobs.grain > 0, `${theme}'s pack carries grain`);
    const { url } = buildPage(example('story'), { theme, name: `grain-stage-${theme}` });
    const { page, problems, context } = await openPage(url, { width: 1280, height: 900, reducedMotion: 'reduce' });
    try {
      const layer = await page.evaluate(() => getComputedStyle(document.body, '::before').content);
      assert.ok(layer === 'none' || layer === 'normal', `no body::before layer (${layer})`);
      const built = await stageShot(page);
      const without = await stageShot(page, ':root { --grain-op: 0 !important; }');
      assert.ok(built.equals(without), 'the stage shows no grain');
      const over = await stageShot(page, OVERLAY);
      assert.ok(!over.equals(without), 'proof: a layer laid over the page changes the same shot, so the check sees a layer');
      assert.deepEqual(problems, []);
    } finally {
      await context.close();
    }
  });
}

for (const theme of THEMES) {
  for (const width of WIDTHS) {
    test(`${theme} @${width}: chrome radius is min(pack, 12px), the heading takes the pack, the stage still takes clicks and the wheel`, async (t) => {
      if (await skipUnlessBrowser(t)) return;
      const { knobs, shadow } = loadCharacter(theme);
      const { url } = buildPage(example('story'), { theme, name: `character-${theme}` });
      const { page, problems, context } = await openPage(url, { width, height: width === 390 ? 800 : 900, reducedMotion: 'reduce' });
      try {
        const r = await page.evaluate(() => {
          const css = (sel, prop, pseudo) => { const el = document.querySelector(sel); return el ? getComputedStyle(el, pseudo)[prop] : null; };
          return {
            tool: css('.tool', 'borderRadius'),
            legendRule: css('.legend', 'borderTopWidth'),
            tipShadow: css('.tip', 'boxShadow'),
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
        assert.equal(r.legendRule, knobs.ruleWidth, '.legend border width is the pack rule width');
        if (shadow.kind === 'none') assert.equal(r.tipShadow, 'none', 'the tooltip is flat with shadow.kind none');
        else assert.notEqual(r.tipShadow, 'none', 'the tooltip keeps its shadow');
        assert.equal(r.h1Weight, String(knobs.headWeight), 'h1 weight');
        assert.equal(r.h1Case, knobs.headCase, 'h1 case');
        assert.ok(r.grain === 'none' || r.grain === 'normal', `no body::before layer (${r.grain})`);
        assert.ok(r.overflow <= 0, `sideways scroll by ${r.overflow}px`);

        // A click at a node's own centre selects it.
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
