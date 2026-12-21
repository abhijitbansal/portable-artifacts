// The classic character sheet (template/character.css) and the grain rule that moved out of flavors.css: what the
// stylesheets say, not how they render (character-browser.test.mjs measures that).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from '../scripts/lib/page.mjs';
import { loadCharacter } from '../shared/character.mjs';
import { CLASSIC_THEMES, FLAVORED } from './helpers/themes.mjs';

const read = (name) => fs.readFileSync(new URL(`../template/${name}`, import.meta.url), 'utf8');
const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const OUT = path.join(FIXTURES, '..', '.unused', 'page.html');
const CORE = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'core.explainer.json'), 'utf8'));
const build = (theme) => buildPage(CORE, { dir: FIXTURES, out: OUT, theme });

const SCOPE = ':root[data-flavor="classic"]';

// Top-level selectors of every rule, descending into @media blocks. Commas inside :is( ) and :not( ) do not split.
function selectors(css) {
  const out = [];
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  while (i < src.length) {
    const open = src.indexOf('{', i);
    if (open < 0) break;
    const head = src.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < src.length && depth > 0) { depth += src[j] === '{' ? 1 : src[j] === '}' ? -1 : 0; j++; }
    if (head.startsWith('@media')) out.push(...selectors(src.slice(open + 1, j - 1)));
    else {
      let paren = 0;
      let cur = '';
      for (const ch of head) {
        if (ch === '(') paren++;
        if (ch === ')') paren--;
        if (ch === ',' && paren === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
      }
      out.push(cur.trim());
    }
    i = j;
  }
  return out;
}

test('character.css is scoped to the classic family', () => {
  const list = selectors(read('character.css'));
  assert.ok(list.length >= 6, 'the sheet has rules');
  for (const sel of list) assert.ok(sel.startsWith(SCOPE), `selector is scoped: ${sel}`);
});

test('character.css reads the six knobs and sets no colour', () => {
  const css = read('character.css');
  for (const name of ['--r-card', '--r-big', '--rule-w', '--head-weight', '--head-case', '--head-track']) assert.ok(css.includes(`var(${name})`), `reads ${name}`);
  assert.ok(!css.includes('#'), 'no hex colour');
  assert.ok(!/color\s*:/.test(css), 'no colour property');
  assert.ok(!/background/.test(css), 'no fill');
});

test('character.css gives the section band its big radius from 641 px only, so the phone reset still wins', () => {
  const css = read('character.css');
  assert.match(css, /@media \(min-width: 641px\)\s*\{[\s\S]*?\.sec-alt[^}]*var\(--r-big\)/);
  assert.equal(css.split('var(--r-big)').length - 1, 1, '--r-big is read once, inside that block');
});

test('a classic page loads the sheet and a flavored page does not', async () => {
  for (const theme of CLASSIC_THEMES) {
    const { html } = await build(theme);
    assert.ok(html.includes(read('character.css').trimEnd()), `${theme} loads character.css`);
  }
  for (const theme of FLAVORED) assert.ok(!(await build(theme)).html.includes('/* character */'), `${theme} does not`);
});

test('the grain rule is emitted for every theme whose pack has grain, and only those', async () => {
  for (const theme of [...CLASSIC_THEMES, ...FLAVORED]) {
    const { html } = await build(theme);
    const wanted = loadCharacter(theme).knobs.grain > 0;
    assert.equal(html.includes('html[data-flavor] body::before{') || html.includes('html[data-flavor] body::before {'), wanted, `${theme}: grain rule ${wanted ? 'present' : 'absent'}`);
    assert.equal(html.includes('prefers-reduced-transparency'), wanted, `${theme}: reduced-transparency rule travels with the grain`);
  }
});

test('flavors.css no longer carries the grain rule', () => {
  const css = read('flavors.css');
  assert.ok(!css.includes('body::before'), 'no body::before');
  assert.ok(!css.includes('feTurbulence'), 'no noise mask');
  assert.ok(!css.includes('prefers-reduced-transparency'), 'no reduced-transparency rule');
});

test('flavors.css is not loaded for a classic page: its .sec-alt and numeral rules never reach paper', async () => {
  const { html } = await build('paper');
  assert.ok(!html.includes('/* flavors */'));
});
