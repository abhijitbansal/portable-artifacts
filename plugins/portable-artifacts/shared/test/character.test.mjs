import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  FAMILIES, CLASSIC, NUMERALS, SHADOW_KINDS, DECK_ART, DEFAULT_CHARACTER,
  loadCharacter, characterFor, characterCss, scrimCss, rootAttrs,
  characterProblems, cardInkProblems, scrimProblems, narrowestKpiTile,
} from '../character.mjs';
import { listThemes, loadTheme, ThemeError } from '../theme.mjs';
import { contrastRatio, mixHex } from '../contrast.mjs';

const CHARACTER_DIR = fileURLToPath(new URL('../character/', import.meta.url));
const copy = (o) => JSON.parse(JSON.stringify(o));

test('every shipped theme has a pack and every pack is valid', () => {
  for (const name of listThemes()) {
    assert.ok(fs.existsSync(`${CHARACTER_DIR}${name}.json`), `character/${name}.json exists`);
    assert.deepEqual(characterProblems(name, loadCharacter(name), loadTheme(name)), [], name);
  }
});

test('every pack file lists every key of the schema', () => {
  const keys = Object.keys(DEFAULT_CHARACTER).sort();
  for (const name of listThemes()) {
    const pack = JSON.parse(fs.readFileSync(`${CHARACTER_DIR}${name}.json`, 'utf8'));
    assert.deepEqual(Object.keys(pack).sort(), keys, name);
  }
});

test('the constants name the families, numerals, shadow kinds and deck art', () => {
  assert.deepEqual([...FAMILIES], ['dusk', 'press', 'poster']);
  assert.equal(CLASSIC, 'classic');
  assert.deepEqual([...NUMERALS], ['outline-float', 'margin', 'outline-left', 'none']);
  assert.deepEqual([...SHADOW_KINDS], ['hard', 'soft', 'none']);
  assert.deepEqual([...DECK_ART], ['bleed', 'card']);
});

const DUSK_CSS = [
  ':root[data-flavor]{--r-card:22px;--r-big:40px;--rule-w:1px;--head-weight:700;--head-case:none;--head-track:-0.035em;--lh-hero:0.95;--display:var(--fs-display);--grain-op:0.09;--card-shadow:8px 10px 0 var(--text)}',
  '@media (max-width: 640px){:root[data-flavor]{--hero-top:64px;--fs-hero-phone:clamp(34px, 9.5vw, 44px);--card-shadow:5px 6px 0 var(--text)}}',
  ':root{--card-bg:var(--accent);--card-fg:var(--page)}',
  '@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--card-bg:var(--accent);--card-fg:var(--page)}}',
  ':root[data-theme="dark"]{--card-bg:var(--accent);--card-fg:var(--page)}',
].join('\n');

test('characterCss pins the dusk, press and poster values', () => {
  assert.equal(characterCss(loadCharacter('dusk'), { scope: ':root[data-flavor]' }), DUSK_CSS);

  const press = characterCss(loadCharacter('press'), { scope: ':root[data-flavor]' }).split('\n');
  assert.ok(press[0].includes('--rule-w:2px;--head-weight:400'), press[0]);
  assert.ok(press[0].includes('--display:calc(var(--fs-display) * 0.92)'), press[0]);
  assert.ok(press[0].includes('--card-shadow:6px 6px 0 var(--accent)'), press[0]);
  assert.ok(press[1].includes('--card-shadow:4px 4px 0 var(--accent)'), press[1]);

  const poster = characterCss(loadCharacter('poster'), { scope: ':root[data-flavor]' });
  const lines = poster.split('\n');
  assert.ok(lines[0].includes('--head-case:uppercase'), lines[0]);
  assert.ok(lines[0].includes('--display:calc(var(--fs-display) * 1.22)'), lines[0]);
  assert.ok(lines[0].includes('--card-shadow:none'), lines[0]);
  assert.ok(!lines[1].includes('--card-shadow'), 'poster has no shadow to step down on a phone');
  assert.ok(lines[1].includes('--fs-hero-phone:clamp(40px, 12.5vw, 56px)'), lines[1]);
  assert.ok(lines[4].includes('--card-bg:var(--glow);--card-fg:var(--page)'), lines[4]);
  assert.ok(lines[2].includes('--card-bg:var(--glow);--card-fg:var(--text)'), lines[2]);
});

test('a classic pack emits no CSS in phase 1', () => {
  assert.equal(characterCss(loadCharacter('paper')), '');
  assert.equal(characterCss(DEFAULT_CHARACTER), '');
});

test('scope defaults to :root', () => {
  assert.ok(characterCss(loadCharacter('dusk')).startsWith(':root{--r-card:22px'));
});

test('a soft shadow reads the elevation scale', () => {
  const soft = { ...loadCharacter('dusk'), shadow: { kind: 'soft' }, phone: null };
  assert.ok(characterCss(soft).split('\n')[0].endsWith('--card-shadow:var(--elev-2)}'));
});

test('scrimCss is one declaration for any theme', () => {
  const declaration = ':root{--scrim:color-mix(in srgb, var(--page) 84%, transparent)}';
  for (const name of listThemes()) assert.equal(scrimCss(loadCharacter(name)), declaration, name);
  assert.equal(scrimCss(DEFAULT_CHARACTER), declaration);
});

test('rootAttrs writes the numeral as one attribute with a leading space', () => {
  assert.equal(rootAttrs(loadCharacter('press')), ' data-numeral="margin"');
  assert.equal(rootAttrs(loadCharacter('dusk')), ' data-numeral="outline-float"');
  assert.equal(rootAttrs(loadCharacter('poster')), ' data-numeral="outline-left"');
  assert.equal(rootAttrs(loadCharacter('paper')), ' data-numeral="none"');
});

const withInks = () => Object.fromEntries(listThemes().map((n) => [n, loadCharacter(n)]).filter(([, c]) => c.cardInk).map(([n, c]) => [n, c.cardInk]));
const allThemes = () => Object.fromEntries(listThemes().map((n) => [n, loadTheme(n)]));

test('card inks and scrim pass 4.5:1 for every theme and mode', () => {
  assert.deepEqual(cardInkProblems(withInks(), allThemes(), contrastRatio), []);
  for (const name of listThemes()) {
    const { scrim } = loadCharacter(name);
    assert.deepEqual(scrimProblems(scrim, allThemes(), contrastRatio, mixHex), [], name);
  }
});

test('card inks guardrail: the same check reports an unsafe pair and a missing theme', () => {
  const loaded = allThemes();
  const bad = { press: { light: ['page', 'surface'], dark: ['text', 'page'] }, nope: { light: ['text', 'page'] } };
  const light = loaded.press.light;
  const unsafe = `press light: surface on page is ${contrastRatio(light.surface, light.page).toFixed(2)}:1`;
  assert.ok(contrastRatio(light.surface, light.page) < 4.5, 'the fixture pair must stay unsafe');
  assert.deepEqual(cardInkProblems(bad, loaded, contrastRatio), [unsafe, 'nope light: page on text is 0.00:1']);
});

test('scrim guardrail: a thin scrim or a muted ink is reported', () => {
  const loaded = allThemes();
  const scrim = loadCharacter('dusk').scrim;
  const thin = scrimProblems({ ...scrim, alpha: 0.4 }, { dusk: loaded.dusk, press: loaded.press }, contrastRatio, mixHex);
  assert.ok(thin.some((p) => p.startsWith('dusk light: text on the scrim over ')), thin.join('\n'));
  const muted = scrimProblems({ ...scrim, inks: ['accent'] }, { dusk: loaded.dusk, press: loaded.press }, contrastRatio, mixHex);
  assert.ok(muted.some((p) => p.startsWith('press light: accent on the scrim over #000000')), muted.join('\n'));
  const thinAll = scrimProblems({ ...scrim, alpha: 0.4 }, loaded, contrastRatio, mixHex);
  assert.ok(thinAll.some((p) => /^(paper|ink|blueprint|editorial|mono|brief) (light|dark): text on the scrim over /.test(p)), 'classic themes are covered too');
});

test('characterProblems runs both contrast proofs', () => {
  const bad = copy(loadCharacter('press'));
  bad.cardInk = { light: ['page', 'surface'], dark: ['text', 'page'] };
  assert.ok(characterProblems('press', bad, loadTheme('press')).some((p) => p.startsWith('press light: surface on page')));
  const thin = { ...copy(loadCharacter('dusk')), scrim: { token: 'page', alpha: 0.4, inks: ['text'] } };
  assert.ok(characterProblems('dusk', thin, loadTheme('dusk')).some((p) => p.includes('on the scrim over')));
});

test('headWeight is a weight the display font ships', () => {
  const bad = copy(loadCharacter('dusk'));
  bad.knobs.headWeight = 650;
  const problems = characterProblems('dusk', bad, loadTheme('dusk'));
  assert.equal(problems.length, 1, problems.join('\n'));
  assert.ok(problems[0].includes('dusk') && problems[0].includes('650') && problems[0].includes('700'), problems[0]);
});

test('enums and ranges', () => {
  const mutate = (fn) => {
    const c = copy(loadCharacter('dusk'));
    fn(c);
    return characterProblems('dusk', c, loadTheme('dusk'));
  };
  for (const [label, fn] of [
    ['family', (c) => { c.family = 'neon'; }],
    ['numeral', (c) => { c.numeral = 'spiral'; }],
    ['shadow.kind', (c) => { c.shadow.kind = 'glow'; }],
    ['deckArt', (c) => { c.deckArt = 'wall'; }],
    ['grain', (c) => { c.knobs.grain = 0.5; }],
    ['scrim.alpha', (c) => { c.scrim.alpha = 1.5; }],
  ]) {
    const problems = mutate(fn);
    assert.equal(problems.length, 1, `${label}: ${problems.join(' | ')}`);
    assert.ok(problems[0].includes(label), `${label}: ${problems[0]}`);
  }
});

test('a theme with no pack file falls back to classic', () => {
  const missing = () => { throw Object.assign(new Error('no such file'), { code: 'ENOENT' }); };
  assert.equal(loadCharacter('paper', { read: missing }), DEFAULT_CHARACTER);
  assert.throws(() => loadCharacter('nope'), ThemeError);
  assert.throws(() => loadCharacter('../x'), ThemeError);
  assert.equal(characterFor({ name: 'nope' }), DEFAULT_CHARACTER);
  assert.equal(characterFor({}), DEFAULT_CHARACTER);
  assert.equal(characterFor(undefined), DEFAULT_CHARACTER);
  assert.deepEqual(characterFor(loadTheme('dusk')), loadCharacter('dusk'));
});

test('a pack read that fails for another reason is not hidden', () => {
  const broken = () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); };
  assert.throws(() => loadCharacter('paper', { read: broken }), /denied/);
});

test('the default character is frozen and classic', () => {
  assert.ok(Object.isFrozen(DEFAULT_CHARACTER));
  assert.equal(DEFAULT_CHARACTER.family, CLASSIC);
  assert.equal(DEFAULT_CHARACTER.knobs, null);
  assert.deepEqual(DEFAULT_CHARACTER.scrim, { token: 'page', alpha: 0.84, inks: ['text', 'text2'] });
  assert.deepEqual(DEFAULT_CHARACTER.kpi, { pageTilePx: 246, deckTilePx: 246 });
});

test('the six classic packs are classic and the three flavored packs name their own family', () => {
  for (const name of ['paper', 'ink', 'blueprint', 'editorial', 'mono', 'brief']) assert.equal(loadCharacter(name).family, CLASSIC, name);
  for (const name of FAMILIES) assert.equal(loadCharacter(name).family, name, name);
});

test('narrowestKpiTile is the minimum over the shipped themes', () => {
  assert.equal(narrowestKpiTile('page'), 240);
  assert.equal(narrowestKpiTile('deck'), 200);
});
