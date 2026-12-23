import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { flavorFor, flavoredThemes, FLAVORS, CLASSIC } from '../scripts/lib/flavor.mjs';
import { loadCharacter } from '../shared/character.mjs';
import { listThemes } from '../shared/theme.mjs';

// The family of a theme is read from its character pack (shared/character/<theme>.json). The card-ink and scrim
// contrast proofs live in shared/test/character.test.mjs, beside the data they check.

test('flavorFor reads the pack family', () => {
  assert.deepEqual([...FLAVORS], ['dusk', 'press', 'poster']);
  assert.equal(CLASSIC, 'classic');
  for (const name of listThemes()) assert.equal(flavorFor(name), loadCharacter(name).family, name);
  for (const name of ['dusk', 'press', 'poster']) assert.equal(flavorFor(name), name, `${name} must not fall to classic`);
  // A later theme may name any family, so only the six founding classic names and bad input are pinned here.
  for (const name of ['blueprint', 'brief', 'editorial', 'ink', 'mono', 'paper', 'nope', undefined, '__proto__', 'toString']) {
    assert.equal(flavorFor(name), 'classic', String(name));
  }
});

test('flavoredThemes() starts with dusk, press, poster and holds exactly the themes whose family is not classic', () => {
  const flavored = flavoredThemes();
  assert.deepEqual(flavored.slice(0, 3), ['dusk', 'press', 'poster']);
  for (const name of flavored) assert.notEqual(flavorFor(name), CLASSIC, name);
  assert.deepEqual([...flavored].sort(), listThemes().filter((name) => flavorFor(name) !== CLASSIC).sort());
});

// Every flavor still styles the hero (page) and the cover (deck) after the shared pieces moved to their own sheets.
const read = (f) => fs.readFileSync(new URL(`../template/${f}`, import.meta.url), 'utf8');

test('every flavor still styles the hero: flavors.css has its title, art and verdict-card rules', () => {
  const css = read('flavors.css');
  for (const rule of ['html[data-flavor] h1 {', '.hero-art {', 'html[data-flavor] .hero-tldr {']) assert.ok(css.includes(rule), rule);
  for (const flavor of FLAVORS) assert.ok(css.includes(`:root[data-flavor="${flavor}"]`), `${flavor} has its own rules`);
});

test('flavors.css declares no knob and no literal shadow: the pack owns them', () => {
  const css = read('flavors.css');
  assert.ok(!css.includes('--r-card:'), 'no --r-card declaration');
  assert.ok(!css.includes('--grain-op:'), 'no --grain-op declaration');
  assert.ok(!css.includes('0 var(--text)'), 'no hard shadow in ink');
  assert.ok(!css.includes('0 var(--accent)'), 'no hard shadow in accent');
  assert.ok(!css.includes(':root[data-flavor="dusk"] .sec:has(> .sec-title)::before'), 'the dusk numeral is keyed on data-numeral');
  // a page numbers its chapters (class sec-num: a titled wide or full section outside a media group), not every heading
  assert.ok(!css.includes('.sec:has(> .sec-title)'), 'no numeral or counter rule is keyed on every titled section');
  assert.ok(css.includes(':root[data-numeral="outline-float"] .sec-num::before'));
  assert.ok(css.includes(':root[data-numeral="margin"] .sec-num::before'));
  assert.ok(css.includes(':root[data-numeral="outline-left"] .sec-num::before'));
  assert.ok(css.includes('html[data-flavor] .sec-num { counter-increment: sec; }'));
  assert.ok(css.includes('box-shadow: var(--card-shadow)'));
});

// F14: the dusk cover's subtitle tag had a literal 7px 9px shadow, so a dusk-family pack could not change it.
test('deck-flavors.css draws the dusk cover tag from the pack variable, not a literal offset shadow in the dusk rules', () => {
  const css = read('deck-flavors.css');
  const rule = css.split('\n').find((l) => l.includes('[data-flavor="dusk"] .slide-cover .subtitle::before'));
  assert.ok(rule, 'the rule exists');
  assert.ok(rule.includes('box-shadow: var(--card-shadow-sm)'), rule);
  assert.ok(!/box-shadow: \d+px \d+px 0 var\(--text\)/.test(rule), 'no literal offset shadow');
});

test('every flavor still styles the deck cover: deck-art.css and deck-flavors.css between them', () => {
  const css = `${read('deck-art.css')}\n${read('deck-flavors.css')}`;
  assert.ok(css.includes('.slide-cover h1'), 'the cover title');
  assert.ok(css.includes('.slide-art {'), 'the art layer');
  assert.ok(css.includes('.slide-close'), 'the closing slide');
  for (const flavor of FLAVORS) assert.ok(read('deck-flavors.css').includes(`:root[data-flavor="${flavor}"] .slide-cover`), `${flavor} styles its cover`);
});

test('the cover title takes the hero tokens (size floor, leading, tracking)', () => {
  const rule = /\.slide-cover h1 \{([^}]*)\}/.exec(read('deck-art.css'))?.[1] ?? '';
  assert.match(rule, /var\(--fs-hero\)/);
  assert.match(rule, /var\(--lh-hero\)/);
  assert.match(rule, /var\(--track-hero\)/);
});
