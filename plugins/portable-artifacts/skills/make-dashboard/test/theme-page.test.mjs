import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildProject } from './helpers/browser.mjs';
import { loadCharacter } from '../shared/character.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VALIDATE = path.join(ROOT, 'scripts/validate.mjs');
const CSP = `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:`;
const base = {
  title: 'T',
  sources: { sales: { type: 'csv', path: 'data/sales.csv' } },
  queries: { rev: 'SELECT region, SUM(amount) AS revenue FROM sales GROUP BY 1 ORDER BY 2 DESC' },
  charts: [{ id: 'c1', title: 'Chart', query: 'rev', vegaLite: { mark: 'bar', encoding: { x: { field: 'region', type: 'nominal' }, y: { field: 'revenue', type: 'quantitative' } } } }],
};

test('default build embeds the paper theme, its fonts and keeps the strict CSP', () => {
  const { html } = buildProject(base);
  assert.ok(html.includes(`content="${CSP}"`));
  assert.match(html, /--font-display:"Geist"/);
  assert.match(html, /@font-face\{font-family:"Geist"/);
  assert.ok(!/Roboto|Arial/.test(html.match(/<style>[\s\S]*?<\/style>/)[0]), 'old system font stack is gone');
  // The SVG icons and the grain mask carry the xmlns namespace URI; it is an identifier, not a fetch.
  const noNs = html.replace(/<script>[\s\S]*?<\/script>/g, '').replaceAll('xmlns="http://www.w3.org/2000/svg"', '').replaceAll("xmlns='http://www.w3.org/2000/svg'", '');
  assert.ok(!/https?:\/\//.test(noNs), 'no network URLs outside vendored scripts');
});

test('spec theme and --theme both select a theme; --theme wins', () => {
  assert.match(buildProject({ ...base, theme: 'ink' }).html, /--font-display:"Bricolage Grotesque"/);
  assert.match(buildProject({ ...base, theme: 'ink' }, { theme: 'editorial' }).html, /--font-display:"Newsreader"/);
});

test('unknown spec theme is a validation error with did-you-mean', () => {
  const { file } = buildProject(base);
  fs.writeFileSync(file, JSON.stringify({ ...base, theme: 'papr' }));
  const r = spawnSync(process.execPath, [VALIDATE, file], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^theme: unknown theme "papr"; did you mean "paper"\?/m);
});

test('a paper dashboard carries its character block after the theme tokens', () => {
  const { html } = buildProject(base);
  const knobs = loadCharacter('paper').knobs;
  const style = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.ok(style.indexOf('--font-display:') < style.indexOf('--r-card:'), 'the pack block follows the theme tokens');
  assert.ok(style.includes(`--r-card:${knobs.radiusCard}`));
  assert.ok(style.includes(`--head-weight:${knobs.headWeight}`));
  assert.ok(!html.includes('body::before'), 'paper is clean: no grain layer');
});

test('a theme with grain gets the grain rule, one without gets none, and every theme reads the knobs with fallbacks', () => {
  assert.ok(loadCharacter('brief').knobs.grain > 0);
  assert.ok(buildProject({ ...base, theme: 'brief' }).html.includes('body::before {'), 'brief has grain');
  const { html } = buildProject({ ...base, theme: 'blueprint' });
  assert.ok(html.includes('--r-card:2px'));
  assert.ok(!html.includes('body::before'), 'blueprint has grain 0');
  assert.match(html, /border-radius: var\(--r-card, 12px\)/);
  assert.match(html, /font-weight: var\(--head-weight, var\(--display-weight\)\)/);
});

test('the shadow knob: tiles and cards read --card-shadow; none removes it, a hard shadow stays at the card level, and the title case is not on chart titles', () => {
  const mono = buildProject({ ...base, theme: 'mono' }).html;
  assert.ok(mono.includes('--card-shadow:none'), 'mono says shadow none');
  assert.match(mono, /\.kpi \{[^}]*box-shadow: var\(--card-shadow, var\(--elev-1\)\)/);
  assert.match(mono, /\.card \{[^}]*box-shadow: var\(--card-shadow, var\(--elev-1\)\)/);
  assert.ok(mono.includes('--float-shadow:none'), 'mono popovers are flat too');
  assert.ok(/\.export \.menu \{[^}]*box-shadow: var\(--float-shadow, var\(--elev-2\)\)/.test(mono), 'the export menu reads the popover shadow');
  const dusk = buildProject({ ...base, theme: 'dusk' }).html;
  assert.ok(dusk.includes('--card-shadow:var(--elev-1)'), 'a hard pack shadow is written as the card level here');
  assert.ok(!/--card-shadow:\d+px/.test(dusk), 'no hard offset shadow in a dashboard');
  assert.ok(!/\.card h2 \{[^}]*--head-case/.test(mono), 'a chart title is a sentence: the case knob stays on the h1');
  assert.match(mono, /h1 \{[^}]*text-transform: var\(--head-case, none\)/);
});

test('page font payload stays within 200 KB', () => {
  const { html } = buildProject(base);
  const bytes = [...html.matchAll(/base64,([A-Za-z0-9+/=]+)\)/g)].reduce((n, m) => n + Buffer.from(m[1], 'base64').length, 0);
  assert.ok(bytes > 0 && bytes <= 200 * 1024, `${bytes} bytes`);
});

test('theme toggle ships as an icon button in auto mode', () => {
  const { html } = buildProject(base);
  assert.match(html, /data-theme-toggle data-mode="auto" aria-label="Theme: Auto\. Switch to Light"/);
  assert.doesNotMatch(html, /Theme: Auto<\/button>/);
});
