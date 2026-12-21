import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIAGRAM_THEME, themeFor } from '../scripts/lib/theme.mjs';
import { loadTheme, DEFAULT_THEME, ThemeError } from '../shared/theme.mjs';
import { loadCharacter } from '../shared/character.mjs';
import { buildDiagram } from '../scripts/lib/api.mjs';
import { renderViewer } from '../scripts/lib/viewer.mjs';
import { standaloneSvg } from '../scripts/lib/svg-export.mjs';
import { example } from './helpers/browser.mjs';

const page = async (theme) => {
  const spec = example('flow');
  const built = await buildDiagram(spec, { theme });
  return { built, html: renderViewer(spec, built, { theme }) };
};

test('make-diagram defaults to blueprint while the shared default stays paper; an override, then the spec, win', () => {
  assert.equal(DIAGRAM_THEME, 'blueprint');
  assert.equal(DEFAULT_THEME, 'paper');
  assert.equal(themeFor({}).name, 'blueprint');
  assert.equal(themeFor({ theme: 'ink' }).name, 'ink');
  assert.equal(themeFor({ theme: 'ink' }, 'paper').name, 'paper', 'a name override wins');
  const loaded = loadTheme('editorial');
  assert.equal(themeFor({ theme: 'ink' }, loaded), loaded, 'a loaded theme passes through untouched');
  assert.throws(() => themeFor({}, 'nope'), ThemeError);
});

test('the viewer carries the character block for blueprint and the chrome reads the knobs with fallbacks', async () => {
  const { html } = await page(loadTheme('blueprint'));
  const { knobs } = loadCharacter('blueprint');
  assert.ok(html.includes(`--r-card:${knobs.radiusCard}`), 'the pack block is in the page');
  assert.ok(html.includes(`--head-weight:${knobs.headWeight}`));
  assert.ok(!html.includes('body::before'), 'blueprint has grain 0, so no grain layer');
  assert.ok(html.includes('border-radius: min(var(--r-card, 8px), 12px)'), 'chrome radius is capped at 12px');
  assert.ok(html.includes('font-weight: var(--head-weight, var(--display-weight))'));
});

test('a theme with grain gets the grain layer, on the body and never on the stage', async () => {
  const { html } = await page(loadTheme('brief'));
  assert.ok(html.includes('body::before {'), 'brief has grain');
  assert.ok(html.includes('pointer-events: none'));
});

test('svg export carries no character', async () => {
  const theme = loadTheme('paper');
  const { built } = await page(theme);
  const svg = standaloneSvg(built, theme, { note: 'test' });
  assert.ok(!svg.includes('--r-card'), 'no --r-card');
  assert.ok(!svg.includes('--head-weight'), 'no --head-weight');
  assert.ok(!svg.includes('--grain-op'), 'no grain');
});

test('a theme object with an unshipped name builds, with no character block', async () => {
  const theme = { ...loadTheme('paper'), name: 'custom' };
  const { html } = await page(theme);
  assert.ok(!html.includes('--r-card:'), 'no pack for an unshipped name');
  assert.ok(html.includes('var(--r-card, 8px)'), 'the chrome still reads the knob with its own fallback');
});
