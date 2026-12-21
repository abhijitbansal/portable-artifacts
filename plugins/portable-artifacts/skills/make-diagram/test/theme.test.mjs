import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIAGRAM_THEME, themeFor } from '../scripts/lib/theme.mjs';
import { loadTheme, listThemes, DEFAULT_THEME, ThemeError } from '../shared/theme.mjs';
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

test('the diagram page carries no film grain for any theme: a fixed layer would lie over every node and label', async () => {
  // F2: the grain is a fixed overlay (z-index 60) over the whole page. A diagram is data on a stage, so it emits none,
  // even for the themes whose pack has grain; the grain knob stays in --grain-op for a skin that wants it.
  for (const name of listThemes()) {
    const { html } = await page(loadTheme(name));
    assert.ok(!html.includes('body::before'), `${name}: no grain layer`);
    assert.ok(!html.includes('feTurbulence'), `${name}: no noise mask`);
  }
  assert.ok(loadCharacter('brief').knobs.grain > 0 && loadCharacter('dusk').knobs.grain > 0, 'the test covers themes that do carry grain');
});

test('rule width and the shadow knob reach the diagram chrome borders (F1, F11)', async () => {
  const { html } = await page(loadTheme('editorial'));
  // regex.test keeps a failure message short (assert.match would print the whole page)
  assert.ok(/\.legend \{[^}]*border: var\(--rule-w, 1px\) solid var\(--line\)/.test(html), '.legend border width');
  assert.ok(/\.panel \{[^}]*border-top: var\(--rule-w, 1px\) solid var\(--line\)/.test(html), 'phone .panel border width');
  assert.ok(/\.lg-toggle \{[^}]*border-radius: min\(var\(--r-card, 10px\), 12px\)/.test(html), '.lg-toggle radius');
  assert.ok(html.includes('--card-shadow:none'), 'editorial says shadow none');
  assert.ok(html.includes('--float-shadow:none'), 'so its popovers are flat too');
  assert.ok(/\.tip \{[^}]*box-shadow: var\(--float-shadow, var\(--elev-2\)\)/.test(html), 'the tooltip reads the popover shadow');
  assert.ok(!/\.panel-title \{[^}]*--head-case/.test(html), 'a node title is a label: the case knob stays on the h1');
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
