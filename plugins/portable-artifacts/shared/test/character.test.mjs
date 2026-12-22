import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  FAMILIES, CLASSIC, NUMERALS, SHADOW_KINDS, DECK_ART, DEFAULT_CHARACTER,
  loadCharacter, characterFor, characterCss, grainCss, scrimCss, rootAttrs,
  characterProblems, cardInkProblems, scrimProblems, narrowestKpiTile, CharacterError,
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
  ':root[data-flavor]{--r-card:22px;--r-big:40px;--rule-w:1px;--head-weight:700;--head-case:none;--head-track:-0.035em;--lh-hero:0.95;--display:var(--fs-display);--grain-op:0.09;--card-shadow:8px 10px 0 var(--text);--card-shadow-sm:7px 9px 0 var(--text)}',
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
  // F14: the one-step-smaller shadow (the dusk deck cover's subtitle tag), derived from the pack, not a literal in a sheet
  assert.ok(press[0].includes('--card-shadow-sm:5px 5px 0 var(--accent)'), press[0]);
  assert.ok(!characterCss(loadCharacter('poster')).includes('--card-shadow-sm'), 'a pack with no hard shadow has no small one');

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

test('every theme has knobs', () => {
  for (const name of listThemes()) assert.notEqual(loadCharacter(name).knobs, null, `${name} has knobs`);
});

test('paper emits its knobs at :root', () => {
  const paper = loadCharacter('paper');
  const first = characterCss(paper).split('\n')[0];
  assert.ok(first.startsWith(':root{'), first);
  assert.ok(first.includes(`--r-card:${paper.knobs.radiusCard}`), first);
  assert.ok(first.includes(`--r-big:${paper.knobs.radiusBig}`), first);
  assert.ok(first.includes(`--head-weight:${paper.knobs.headWeight}`), first);
  assert.ok(first.includes(`--grain-op:${paper.knobs.grain}`), first);
  assert.ok(first.includes('--card-shadow:var(--elev-1)'), 'a soft shadow is the page card shadow');
  assert.equal(characterCss(paper).split('\n').length, 1, 'no phone line and no card inks for a classic pack');
});

test('a pack with no knobs and no card inks emits nothing', () => {
  assert.equal(characterCss(DEFAULT_CHARACTER), '');
});

test('the classic packs keep their identity: the display font ships the weight, the shadow kind and grain follow the table', () => {
  const kinds = { paper: 'soft', ink: 'soft', blueprint: 'soft', editorial: 'none', mono: 'none', brief: 'soft' };
  for (const [name, kind] of Object.entries(kinds)) {
    const c = loadCharacter(name);
    assert.equal(c.family, 'classic', name);
    assert.equal(c.shadow.kind, kind, name);
  }
  assert.equal(loadCharacter('mono').knobs.headCase, 'uppercase');
  assert.equal(loadCharacter('blueprint').knobs.grain, 0);
  assert.equal(loadCharacter('mono').knobs.grain, 0);
  assert.equal(loadCharacter('editorial').knobs.ruleWidth, '2px');
});

// The classic tone chips ship near the 4.5:1 floor (editorial's warn chip is 4.52:1 with no grain), so a classic
// pack's grain is a budget the contrast probe measured (.scratch/theme-scroll-plan/gate2/grain-probe.mjs, and
// make-explainer's effects-browser test). Raising one means re-running that test; it fails when the text slips.
test('classic grain stays inside the measured contrast budget', () => {
  const budget = { paper: 0, editorial: 0, blueprint: 0, mono: 0, ink: 0.02, brief: 0.05 };
  for (const [name, max] of Object.entries(budget)) assert.ok(loadCharacter(name).knobs.grain <= max, `${name} grain is at most ${max}`);
});

test('grainCss names its target and hides in print and under reduced transparency', () => {
  const css = grainCss('html[data-flavor] body');
  assert.ok(css.includes('html[data-flavor] body::before{') || css.includes('html[data-flavor] body::before {'), 'the target carries the layer');
  assert.ok(css.includes('opacity: var(--grain-op)'), 'the opacity is the --grain-op property');
  assert.ok(css.includes('pointer-events: none'), 'the grain never takes pointer events');
  assert.match(css, /@media \(prefers-reduced-transparency: reduce\)\s*\{\s*html\[data-flavor\] body::before\s*\{\s*display: none/);
  assert.match(css, /@media print\s*\{\s*html\[data-flavor\] body::before\s*\{\s*display: none/);
  assert.ok(grainCss().startsWith('body::before'), 'the target defaults to body');
  assert.ok(!/url\(\s*["']?https?:/.test(css), 'a data-uri mask, no network url');
});

test('scope defaults to :root', () => {
  assert.ok(characterCss(loadCharacter('dusk')).startsWith(':root{--r-card:22px'));
});

test('a soft shadow reads the elevation scale at the level the page cards already use', () => {
  const soft = { ...loadCharacter('dusk'), shadow: { kind: 'soft' }, phone: null };
  assert.ok(characterCss(soft).split('\n')[0].endsWith('--card-shadow:var(--elev-1)}'));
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

// ---- F5: the grain steps aside for readers who ask for more contrast --------------------------------------------
test('grainCss hides the layer under prefers-contrast: more and forced-colors', () => {
  const css = grainCss('body');
  assert.match(css, /@media \(prefers-contrast: more\), \(forced-colors: active\)\s*\{\s*body::before\s*\{\s*display: none/);
});

// ---- F1: the shadow knob in skills that draw soft elevation ---------------------------------------------------
test('elevation mode: a hard shadow becomes the card level, none stays none, and the phone step-down is dropped', () => {
  const css = (name) => characterCss(loadCharacter(name), { elevation: true });
  assert.ok(css('dusk').split('\n')[0].includes('--card-shadow:var(--elev-1);'), css('dusk'));
  assert.ok(!/\d+px \d+px 0/.test(css('dusk')), 'no hard shadow offsets');
  assert.ok(!/@media \(max-width: 640px\)\{[^}]*--card-shadow/.test(css('press')), 'no phone shadow step');
  assert.ok(css('mono').split('\n')[0].includes('--card-shadow:none;'));
  assert.ok(css('paper').split('\n')[0].includes('--card-shadow:var(--elev-1);'));
  assert.ok(characterCss(loadCharacter('dusk')).includes('8px 10px 0 var(--text)'), 'the default mode keeps the hard shadow');
  // floating panels with their own border (popovers, menus) take --float-shadow: the popover level, or none
  assert.ok(css('mono').split('\n')[0].includes('--float-shadow:none'));
  assert.ok(css('paper').split('\n')[0].includes('--float-shadow:var(--elev-2)'));
  assert.ok(css('dusk').split('\n')[0].includes('--float-shadow:var(--elev-2)'));
  assert.ok(!characterCss(loadCharacter('paper')).includes('--float-shadow'), 'the default mode does not write it');
});

// ---- F6 + F8: packs are validated when they load -----------------------------------------------------------------
const packText = (name, edit) => {
  const pack = copy(JSON.parse(fs.readFileSync(`${CHARACTER_DIR}${name}.json`, 'utf8')));
  edit(pack);
  return () => JSON.stringify(pack);
};

test('loadCharacter throws a CharacterError naming the pack and the field, and never returns a half pack', () => {
  const bad = (name, edit) => () => loadCharacter(name, { read: packText(name, edit) });
  assert.throws(bad('paper', (p) => { delete p.knobs.radiusCard; }), (e) => e instanceof CharacterError && /paper: knobs\.radiusCard/.test(e.message) && Array.isArray(e.problems));
  assert.throws(bad('paper', (p) => { p.knobs.radiusCard = '0px}body{display:none'; }), /paper: knobs\.radiusCard/);
  assert.throws(bad('paper', (p) => { p.knobs = { radiusCard: '4px' }; }), /paper: knobs\./);
  assert.throws(bad('paper', (p) => { p.kpi = { pageTilePx: 200 }; }), /paper: kpi\./);
  assert.throws(bad('paper', (p) => { p.shadow = {}; }), /paper: shadow\.kind/);
  assert.throws(bad('paper', (p) => { p.knobs.grain = 'lots'; }), /paper: knobs\.grain/);
  assert.throws(() => loadCharacter('paper', { read: () => '{not json' }), /paper: .*JSON/);
});

test('every shipped pack loads through the validation', () => {
  for (const name of listThemes()) assert.doesNotThrow(() => loadCharacter(name), name);
});

test('the schema refuses family, numeral and shadow combinations the CSS does not draw', () => {
  const problemsFor = (name, edit) => {
    const c = copy(loadCharacter(name));
    edit(c);
    return characterProblems(name, c, loadTheme(name));
  };
  // a classic page never loads flavors.css, so a numeral on it would be silently ignored
  assert.match(problemsFor('paper', (c) => { c.numeral = 'margin'; }).join('|'), /paper: numeral .* classic/);
  // the margin numeral needs the press section padding, which is keyed on the press family
  assert.match(problemsFor('dusk', (c) => { c.numeral = 'margin'; }).join('|'), /dusk: numeral "margin" .* press/);
  // poster draws a border where dusk and press draw the hard shadow
  assert.match(problemsFor('poster', (c) => { c.shadow = { kind: 'hard', x: 4, y: 4, ink: 'text' }; }).join('|'), /poster: shadow\.kind "hard" .* poster/);
  assert.deepEqual(problemsFor('press', () => {}), []);
});

test('narrowestKpiTile is the minimum over the shipped themes', () => {
  assert.equal(narrowestKpiTile('page'), 240);
  assert.equal(narrowestKpiTile('deck'), 200);
});

// A pack that fails validation stops a page that uses its theme, not every page that asks for the narrowest tile.
test('narrowestKpiTile leaves out a pack that fails validation, which loadCharacter still refuses', () => {
  const broken = (bad) => ({ read: (file, encoding) => (file.endsWith(`${bad}.json`) ? '{ not json' : fs.readFileSync(file, encoding)) });
  const others = listThemes().filter((name) => name !== 'dusk').map((name) => loadCharacter(name).kpi.pageTilePx);
  assert.equal(narrowestKpiTile('page', broken('dusk')), Math.min(...others));
  assert.throws(() => loadCharacter('dusk', broken('dusk')), CharacterError);
  assert.throws(() => narrowestKpiTile('page', { read: () => { throw new Error('disk gone'); } }), /disk gone/, 'other failures are not swallowed');
});

test('depot is a flat sign: poster family, square corners, no shadow, an uppercase heading the display font ships; its tile is wide enough for 16 characters', () => {
  const depot = loadCharacter('depot');
  assert.equal(depot.family, 'poster');
  assert.equal(depot.knobs.radiusCard, '0px');
  assert.equal(depot.shadow.kind, 'none');
  assert.equal(depot.knobs.headCase, 'uppercase');
  assert.ok(depot.kpi.pageTilePx >= 240, `kpi.pageTilePx ${depot.kpi.pageTilePx} keeps KPI_LONG_CHARS at 16`);
  assert.ok(depot.kpi.deckTilePx >= 200, `kpi.deckTilePx ${depot.kpi.deckTilePx}`);
  assert.ok(depot.summary.length > 0 && depot.suits.length > 0, 'the docs read summary and suits');
  // the two card inks are the sign panel: ink on the ground in light, the sign yellow lit in dark
  assert.deepEqual(depot.cardInk, { light: ['text', 'page'], dark: ['accent', 'page'] });
});

test('copper is a cut sheet on the dusk family: small radii, its own numeral, its own shadow, so it does not read as a recoloured dusk', () => {
  const copper = loadCharacter('copper');
  const dusk = loadCharacter('dusk');
  assert.equal(copper.family, 'dusk', 'dusk\'s hero art and large shapes suit sheet metal');
  assert.equal(copper.deckArt, 'bleed');
  assert.ok(parseFloat(copper.knobs.radiusCard) <= 6 && parseFloat(copper.knobs.radiusBig) <= 12, `corners ${copper.knobs.radiusCard}/${copper.knobs.radiusBig} are cut, not soft`);
  assert.notEqual(copper.numeral, dusk.numeral, 'its own numeral');
  assert.notEqual(copper.numeral, 'none');
  assert.equal(copper.shadow.kind, 'hard');
  assert.ok(copper.shadow.x < dusk.shadow.x && copper.shadow.y < dusk.shadow.y, 'a short drop, not the dusk offset');
  assert.ok(parseFloat(copper.knobs.ruleWidth) > parseFloat(dusk.knobs.ruleWidth), 'a heavier rule than dusk');
  assert.ok(copper.kpi.pageTilePx >= 240, `kpi.pageTilePx ${copper.kpi.pageTilePx} keeps KPI_LONG_CHARS at 16`);
  assert.ok(copper.kpi.deckTilePx >= 200, `kpi.deckTilePx ${copper.kpi.deckTilePx}`);
  assert.ok(copper.summary.length > 0 && copper.suits.length > 0, 'the docs read summary and suits');
  const sig = (c) => JSON.stringify([c.knobs.radiusCard, c.knobs.radiusBig, c.knobs.ruleWidth, c.knobs.headCase, c.knobs.headTrack, c.shadow.kind, c.shadow.x, c.shadow.y, c.numeral]);
  for (const name of listThemes().filter((n) => n !== 'copper' && loadCharacter(n).family === 'dusk')) {
    assert.notEqual(sig(loadCharacter(name)), sig(copper), `copper's knobs read as a recoloured ${name}`);
  }
});

test('exposure is a classic print with its own knobs: no other classic pack shares its corner, rule, head and shadow settings', () => {
  const exposure = loadCharacter('exposure');
  assert.equal(exposure.family, CLASSIC, 'depot took poster; exposure stays on the classic sheet');
  assert.equal(exposure.numeral, 'none', 'a classic page draws no numeral');
  assert.ok(exposure.kpi.pageTilePx >= 240, `kpi.pageTilePx ${exposure.kpi.pageTilePx} keeps KPI_LONG_CHARS at 16`);
  assert.ok(exposure.kpi.deckTilePx >= 200, `kpi.deckTilePx ${exposure.kpi.deckTilePx}`);
  assert.ok(exposure.summary.length > 0 && exposure.suits.length > 0, 'the docs read summary and suits');
  const sig = (c) => JSON.stringify([c.knobs.radiusCard, c.knobs.radiusBig, c.knobs.ruleWidth, c.knobs.headCase, c.knobs.headTrack, c.shadow.kind]);
  for (const name of listThemes().filter((n) => n !== 'exposure' && loadCharacter(n).family === CLASSIC)) {
    assert.notEqual(sig(loadCharacter(name)), sig(exposure), `exposure's knobs read as a recoloured ${name}`);
  }
  assert.ok(exposure.knobs.grain > 0 && exposure.knobs.grain <= 0.05, `grain ${exposure.knobs.grain} is film grain inside the classic contrast budget`);
});
