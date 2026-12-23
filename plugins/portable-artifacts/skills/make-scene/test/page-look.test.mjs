// The page's own stylesheet: labels use the shared type tokens, panels sit on a surface step with elevation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTheme, listThemes } from '../shared/theme.mjs';
import { loadCharacter } from '../shared/character.mjs';
import { buildScene } from '../scripts/lib/api.mjs';
import { renderPage } from '../scripts/lib/page.mjs';
import { PINNED_ENV, citySpec } from './helpers/scene-fixtures.mjs';

const theme = loadTheme('dusk');

async function html() {
  const spec = citySpec();
  return renderPage(spec, await buildScene(spec, { dir: process.cwd(), theme }), { theme, env: PINNED_ENV });
}

// The declarations of every rule whose selector list contains `selector` exactly.
const rule = (text, selector) => {
  const bodies = [];
  for (const m of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].split(',').some((s) => s.trim() === selector)) bodies.push(m[2]);
  }
  return bodies.join(';');
};

test('the page ships the shared type rules and the labels use them', async () => {
  const page = await html();
  assert.match(page, /\.pa-caps/, 'the shared caps style is on the page');
  assert.match(page, /\.pa-num/, 'the shared numeral style is on the page');
  const label = rule(page, '.sc-label');
  assert.match(label, /font-weight:\s*var\(--strong-weight\)/);
  assert.doesNotMatch(label, /font-weight:\s*\d/, 'no literal weight');
  assert.match(rule(page, '.sc-label.pa-caps'), /color:\s*var\(--text\)/, 'caps labels stay at full text contrast over the canvas');
});

test('the legend and the toolbar buttons keep a hairline edge that reads over the canvas and on a grey fill', async () => {
  const page = await html();
  const host = page.replace(/\/\*[\s\S]*?\*\//g, '').match(/\.pa-scene\s*\{([^{}]*)\}/)?.[1] ?? ''; // the first rule follows a <style> tag, which rule() would take for part of its selector
  const edge = host.match(/--sc-edge:\s*([^;]+);/)?.[1] ?? '';
  assert.match(edge, /color-mix\([^)]*var\(--text-3\)[^)]*var\(--line\)/, 'the edge is the line colour pulled towards the text, so it is stronger than --line');
  for (const control of ['.sc-legend', '.sc-btn']) assert.match(rule(page, control), /border:\s*1px solid var\(--sc-edge\)/, `${control} has its border back`);
});

test('panels sit on the surface with elevation, their controls one surface step up', async () => {
  const page = await html();
  for (const panel of ['.sc-legend', '.sc-tour']) {
    const body = rule(page, panel);
    assert.match(body, /background:\s*var\(--surface\)/, `${panel} is on the surface`);
    assert.match(body, /box-shadow:\s*var\(--elev-1\)/, `${panel} is lifted one step`);
  }
  for (const panel of ['.sc-explore', '.sc-tip']) assert.match(rule(page, panel), /box-shadow:\s*var\(--elev-2\)/, `${panel} floats higher`);
  assert.match(rule(page, '.sc-btn'), /background(?:-color)?:\s*var\(--surface-2\)/, 'a control is a step above its panel');
  assert.match(page, /@media print\s*\{[^@]*\.sc-bottom[^@]*\.sc-explore[^@]*\.sc-tip/s, 'the print rules hide the panels (legend and tour live in .sc-bottom), so no shadow prints');
});

test('a dusk scene page carries --r-card:22px and --head-weight:700, and the chrome reads them with fallbacks', async () => {
  const page = await html();
  assert.ok(page.includes('--r-card:22px'));
  assert.ok(page.includes('--head-weight:700'));
  assert.ok(page.includes('border-radius: min(var(--r-card, 8px), 12px)'), 'the toolbar button radius is capped at 12px');
  assert.match(page, /font-weight: var\(--head-weight, 600\)/);
});

async function pageFor(name) {
  const t = loadTheme(name);
  const spec = citySpec();
  return renderPage(spec, await buildScene(spec, { dir: process.cwd(), theme: t }), { theme: t, env: PINNED_ENV });
}

test('the scene page carries no film grain for any theme: a fixed layer would lie over the 3D canvas', async () => {
  // F2: the default scene theme is dusk, whose pack has grain .09. The layer is a fixed overlay at z-index 60, above
  // the canvas, and it would put noise over the world. The scene takes its chrome character only.
  assert.ok(loadCharacter('dusk').knobs.grain > 0, 'dusk does carry grain');
  for (const name of listThemes()) {
    const page = await pageFor(name);
    assert.ok(!page.includes('body::before'), `${name}: no grain layer`);
    assert.ok(!page.includes('feTurbulence'), `${name}: no noise mask`);
  }
  assert.ok((await pageFor('blueprint')).includes('--r-card:2px'));
});

test('the shadow knob and the rule width reach the scene panels (F1)', async () => {
  const mono = await pageFor('mono');
  assert.ok(mono.includes('--card-shadow:none'), 'mono says shadow none');
  assert.ok(/main \.sc-legend, main \.sc-tour \{[^}]*box-shadow: var\(--card-shadow, var\(--elev-1\)\)/.test(mono), 'the legend and the tour card read the card shadow');
  assert.ok(/main \.sc-legend \{[^}]*border-width: var\(--rule-w, 1px\)/.test(mono), 'the legend border takes the rule width');
  const dusk = await pageFor('dusk');
  assert.ok(dusk.includes('--card-shadow:var(--elev-1)') && !/--card-shadow:\d+px/.test(dusk), 'a hard pack shadow is the card level here');
});

test('a theme object with an unshipped name builds, with no character block and the fallbacks in the chrome', async () => {
  const custom = { ...loadTheme('paper'), name: 'custom' };
  const spec = citySpec();
  const page = renderPage(spec, await buildScene(spec, { dir: process.cwd(), theme: custom }), { theme: custom, env: PINNED_ENV });
  assert.ok(!page.includes('--r-card:'), 'no pack block');
  assert.ok(!page.includes('body::before'), 'no grain');
  assert.ok(page.includes('var(--r-card, 8px)'), 'the chrome keeps its own radius as the fallback');
});
