// The classic themes' character as the browser computes it: each pack's radius, heading weight and case reach the
// page, the section band's big radius stops at the phone breakpoint, the grain layer exists only when the pack asks
// for it, and nothing scrolls sideways. One browser, run one file at a time.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildFile, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';
import { CLASSIC_THEMES } from './helpers/themes.mjs';
import { loadCharacter } from '../shared/character.mjs';

after(closeSharedBrowser);

const SPEC = fileURLToPath(new URL('./fixtures/all-types.explainer.json', import.meta.url));
const WIDTHS = [1280, 390];

const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

// First element matching `selector`, one computed property, as the page reports it.
const probe = () => {
  const css = (selector, prop, pseudo) => {
    const el = document.querySelector(selector);
    return el ? getComputedStyle(el, pseudo)[prop] : null;
  };
  return {
    card: css('.card', 'borderRadius'),
    kpi: css('.kpi', 'borderRadius'),
    code: css('.code', 'borderRadius'),
    secAlt: css('.sec-alt', 'borderRadius'),
    weight: css('.sec-title', 'fontWeight'),
    transform: css('.sec-title', 'textTransform'),
    h1: css('h1', 'textTransform'),
    grain: css('body', 'content', '::before'),
    grainPointer: css('body', 'pointerEvents', '::before'),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
};

for (const theme of CLASSIC_THEMES) {
  test(`${theme}: the pack's radius, heading weight and case reach the page at 1280 and 390`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { knobs } = loadCharacter(theme);
    const { url } = buildFile(SPEC, { theme, name: `character-${theme}` });
    for (const width of WIDTHS) {
      const { page, context, problems } = await openPage(url, { width, height: 900, reducedMotion: 'reduce' });
      try {
        const r = await page.evaluate(probe);
        const where = `${theme} @${width}`;
        assert.equal(r.card, knobs.radiusCard, `${where}: .card radius`);
        assert.equal(r.kpi, knobs.radiusCard, `${where}: .kpi radius`);
        assert.equal(r.code, knobs.radiusCard, `${where}: .code radius`);
        assert.equal(r.weight, String(knobs.headWeight), `${where}: .sec-title weight`);
        assert.equal(r.transform, knobs.headCase, `${where}: .sec-title case`);
        assert.equal(r.h1, knobs.headCase, `${where}: h1 case`);
        assert.equal(r.secAlt, width > 640 ? knobs.radiusBig : '0px', `${where}: .sec-alt radius (the phone reset wins at 390)`);
        assert.equal(r.grain !== 'none' && r.grain !== 'normal', knobs.grain > 0, `${where}: body::before exists only when grain > 0 (${r.grain})`);
        if (knobs.grain > 0) assert.equal(r.grainPointer, 'none', `${where}: the grain takes no pointer events`);
        assert.ok(r.overflow <= 0, `${where}: the page scrolls sideways by ${r.overflow}px`);
        assert.deepEqual(problems, [], `${where}: console problems`);
      } finally {
        await context.close();
      }
    }
  });
}

