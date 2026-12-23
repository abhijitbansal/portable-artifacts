// The theme's character on a built dashboard, as the browser computes it: radius, heading weight and case from the
// pack, no sideways scroll, and the export menu still opens and takes clicks under the grain layer. One browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, haveBrowser, buildProject } from './helpers/browser.mjs';
import { loadCharacter } from '../shared/character.mjs';
import { listThemes } from '../shared/theme.mjs';
import { grainContrast } from '../shared/grain-probe.mjs';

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
      const { knobs, shadow } = loadCharacter(theme);
      const { page, context } = await open(theme, width);
      try {
        const r = await page.evaluate(() => {
          const css = (sel, prop, pseudo) => { const el = document.querySelector(sel); return el ? getComputedStyle(el, pseudo)[prop] : null; };
          return {
            card: css('.card', 'borderRadius'),
            kpi: css('.kpi', 'borderRadius'),
            cardShadow: css('.card', 'boxShadow'),
            kpiShadow: css('.kpi', 'boxShadow'),
            cardRule: css('.card', 'borderTopWidth'),
            kpiRule: css('.kpi', 'borderTopWidth'),
            h1Weight: css('h1', 'fontWeight'),
            h1Case: css('h1', 'textTransform'),
            h2Case: css('.card h2', 'textTransform'),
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
        // F10: a chart title is a sentence stating the finding; the case knob belongs to the short page title only.
        assert.equal(r.h2Case, 'none', '.card h2 keeps its own case');
        // F1: the shadow kind and the rule width of the pack reach the tiles and cards.
        for (const [what, got] of [['.card', r.cardShadow], ['.kpi', r.kpiShadow]]) {
          if (shadow.kind === 'none') assert.equal(got, 'none', `${what} box-shadow with shadow.kind none`);
          else assert.notEqual(got, 'none', `${what} keeps its elevation shadow`);
        }
        assert.equal(r.cardRule, knobs.ruleWidth, '.card border width');
        assert.equal(r.kpiRule, knobs.ruleWidth, '.kpi border width');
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

// ---- F3: text under the grain, measured ---------------------------------------------------------------------
// The grain lays over the whole dashboard (the cards included), so every text box on a flat ground is measured (p05 of
// its pixels, shared/grain-probe.mjs) with the grain on, in both modes, for each theme that carries grain. Text on a
// chart (svg or canvas) is not measured: the skipped count is capped to notice text leaving the check.
const TEXT_MIN = 4.5;
const HEADROOM = 0.05;
const MIN_MEASURED = 100; // measured on sales-overview: 120 boxes, 145 skipped (the data table's cells and zero-size text)
const MAX_SKIPPED = 170;
const grained = listThemes().filter((name) => loadCharacter(name).knobs?.grain > 0);

async function openForProbe(url, { width, height, colorScheme }) {
  browser ??= await launchBrowser();
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.paReady === true, null, { timeout: 15000 });
  return { page, context };
}

test(`text on a flat ground reads >= ${TEXT_MIN} + ${HEADROOM}:1 under the grain in every grained theme, light and dark`, async (t) => {
  if (!(await haveBrowser())) return t.skip('no browser');
  assert.ok(grained.length >= 4, `themes with grain: ${grained.join(', ')}`);
  const problems = [];
  for (const theme of grained) {
    const { out } = buildProject(EXAMPLE, { theme });
    const url = pathToFileURL(path.join(out, 'index.html')).href;
    for (const colorScheme of ['light', 'dark']) {
      const { results, skipped } = await grainContrast(openForProbe, url, { colorScheme });
      assert.ok(results.length >= MIN_MEASURED, `${theme} ${colorScheme}: only ${results.length} text boxes measured`);
      assert.ok(skipped <= MAX_SKIPPED, `${theme} ${colorScheme}: ${skipped} text boxes skipped (cap ${MAX_SKIPPED})`);
      for (const r of results) if (r.ratio < TEXT_MIN + HEADROOM) problems.push(`${theme} ${colorScheme}: ${r.what} ${r.ratio.toFixed(2)}:1`);
    }
  }
  assert.deepEqual(problems, []);
});

test('the grain measurement sees the grain: a strong grain drops dashboard text below 4.5:1', async (t) => {
  if (!(await haveBrowser())) return t.skip('no browser');
  const { out } = buildProject(EXAMPLE, { theme: 'brief' });
  const { results } = await grainContrast(openForProbe, pathToFileURL(path.join(out, 'index.html')).href, { grainOp: 0.4 });
  assert.ok(Math.min(...results.map((r) => r.ratio)) < TEXT_MIN, 'the forced grain breaks some text');
});

test('the export menu opens and is the element at its own centre, with the grain layer on', async (t) => {
  if (!(await haveBrowser())) return t.skip('no browser');
  assert.ok(loadCharacter('dusk').knobs.grain > 0, 'dusk carries grain, so this proves the layer does not block');
  const { page, context } = await open('dusk', 1280);
  try {
    await page.locator('.export summary').first().click();
    const r = await page.evaluate(() => {
      const menu = document.querySelector('.export[open] .menu');
      if (!menu) return { open: false, hit: false };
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
