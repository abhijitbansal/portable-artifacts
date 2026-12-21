import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULT_THEME, TOKENS, listThemes, loadTheme, themeCss, fontPayloadBytes, ThemeError, themeWeights, nearestWeight } from '../theme.mjs';

test('the nine founding themes still ship, the list is sorted, paper is the default', () => {
  const names = listThemes();
  for (const name of ['blueprint', 'brief', 'dusk', 'editorial', 'ink', 'mono', 'paper', 'poster', 'press']) assert.ok(names.includes(name), `${name} ships`);
  assert.deepEqual(names, [...names].sort());
  assert.equal(DEFAULT_THEME, 'paper');
});

test('unknown theme throws ThemeError listing what exists', () => {
  assert.throws(() => loadTheme('papr'), (e) => e instanceof ThemeError && e.available.includes('paper'));
  assert.throws(() => loadTheme('../etc/passwd'), ThemeError, 'names are checked, not resolved as paths');
});

test('themeCss: light tokens on :root, dark under the media query AND data-theme, fonts embedded', () => {
  const css = themeCss(loadTheme('paper'));
  for (const v of ['--page', '--surface', '--text-3', '--s8', '--seq7', '--font-display', '--font', '--mono', '--accent-soft']) {
    assert.ok(css.includes(`${v}:`), v);
  }
  assert.match(css, /@media \(prefers-color-scheme: dark\)\{:root:not\(\[data-theme="light"\]\)\{color-scheme:dark;/);
  assert.match(css, /:root\[data-theme="dark"\]\{color-scheme:dark;/);
  assert.match(css, /@font-face\{font-family:"Geist";font-style:normal;font-weight:400;font-display:swap;src:url\(data:font\/woff2;base64,[A-Za-z0-9+/=]+\) format\("woff2"\)\}/);
  assert.ok(!/url\((?!data:)/.test(css), 'no external url() anywhere');
});

test('every theme defines every token in both modes and stays within the font budget', () => {
  for (const name of listThemes()) {
    const t = loadTheme(name);
    for (const mode of ['light', 'dark']) for (const k of TOKENS) assert.match(t[mode][k] ?? '', /^#[0-9a-f]{6}$/, `${name}.${mode}.${k}`);
    const files = new Set(Object.values(t.fonts).flatMap((f) => Object.values(f.weights)));
    assert.ok(files.size <= 6, `${name} uses ${files.size} font files`);
    assert.ok(fontPayloadBytes(t) <= 200 * 1024, `${name} fonts ${fontPayloadBytes(t)} bytes`);
  }
});

test('surface steps and the shadow colour are tokens; the elevation scale has a plain fallback before color-mix', () => {
  for (const k of ['surface2', 'surface3', 'shadow']) assert.ok(TOKENS.includes(k), k);
  const css = themeCss(loadTheme('editorial'));
  assert.ok(css.includes('--surface-2:#f8f7f4') && css.includes('--surface-3:#f1f0ed') && css.includes('--shadow:#1b1a17'), 'light steps on :root');
  assert.ok(css.includes('--surface-2:#21201d') && css.includes('--shadow:#080706'), 'dark steps');
  const plain = css.indexOf(':root{--elev-1:');
  const mixed = css.indexOf('@supports (color: color-mix(in srgb, red, red)){:root{--elev-1:');
  assert.ok(plain >= 0 && mixed > plain, 'fallback first, then the color-mix scale');
  for (const n of [1, 2, 3]) assert.match(css.slice(mixed), new RegExp(`--elev-${n}:[^;}]*color-mix\\(in srgb, var\\(--shadow\\) \\d+%, transparent\\)`));
  assert.doesNotMatch(css.slice(plain, mixed), /var\(--shadow\)/, 'the fallback needs no color-mix');
});

test('kind hues and the glow are tokens with their own CSS variables', () => {
  for (const k of ['kindPerson', 'kindService', 'kindData', 'kindQueue', 'kindExternal', 'kindDecision', 'glow']) assert.ok(TOKENS.includes(k), k);
  const css = themeCss(loadTheme('blueprint'));
  assert.ok(css.includes('--k-person:#a3480a'), 'light person hue on :root');
  assert.ok(css.includes('--k-service:#38bdf8'), 'dark service hue');
  assert.ok(css.includes('--glow:#8fd0ff'), 'dark glow');
  for (const v of ['--k-data', '--k-queue', '--k-external', '--k-decision']) assert.ok(css.includes(`${v}:`), v);
});

test('type systems: Geist for paper/blueprint/ink, serif editorial and brief, mono for mono, and the dusk, press and poster pairings', () => {
  const fam = (t, role) => loadTheme(t).fonts[role].family;
  for (const t of ['paper', 'blueprint']) {
    assert.equal(fam(t, 'display'), 'Geist');
    assert.equal(fam(t, 'body'), 'Geist');
  }
  assert.equal(fam('ink', 'display'), 'Bricolage Grotesque');
  assert.equal(fam('ink', 'body'), 'Geist');
  assert.equal(fam('editorial', 'display'), 'Newsreader');
  assert.equal(fam('editorial', 'body'), 'Atkinson Hyperlegible');
  for (const t of ['paper', 'blueprint', 'ink', 'editorial']) assert.equal(fam(t, 'mono'), 'Geist Mono');
  assert.equal(fam('dusk', 'display'), 'Funnel Display');
  assert.equal(fam('dusk', 'body'), 'Host Grotesk');
  assert.equal(fam('dusk', 'mono'), 'Commit Mono');
  assert.equal(fam('press', 'display'), 'Young Serif');
  assert.equal(fam('press', 'body'), 'Schibsted Grotesk');
  assert.equal(fam('press', 'mono'), 'JetBrains Mono');
  assert.equal(fam('poster', 'display'), 'Big Shoulders Display');
  assert.equal(fam('poster', 'body'), 'Familjen Grotesk');
  assert.equal(fam('poster', 'mono'), 'Martian Mono');
  for (const role of ['display', 'body', 'mono']) assert.equal(fam('mono', role), 'JetBrains Mono');
  assert.equal(fam('brief', 'display'), 'Newsreader');
  assert.equal(fam('brief', 'body'), 'Atkinson Hyperlegible');
  assert.equal(fam('brief', 'mono'), 'Geist Mono');
  assert.equal(fam('depot', 'display'), 'Barlow Semi Condensed');
  assert.equal(fam('depot', 'body'), 'Barlow');
  assert.equal(fam('depot', 'mono'), 'Courier Prime');
  assert.equal(fam('exposure', 'display'), 'IBM Plex Sans');
  assert.equal(fam('exposure', 'body'), 'IBM Plex Sans');
  assert.equal(fam('exposure', 'mono'), 'Share Tech Mono');
  assert.equal(fam('copper', 'display'), 'Zilla Slab');
  assert.equal(fam('copper', 'body'), 'Work Sans');
  assert.equal(fam('copper', 'mono'), 'Red Hat Mono');
});

test('copper uses faces no other theme ships, and none with a high-contrast serif', () => {
  const own = new Set(Object.values(loadTheme('copper').fonts).map((f) => f.family));
  assert.equal(own.size, 3, 'three distinct families');
  for (const name of listThemes().filter((n) => n !== 'copper')) {
    for (const font of Object.values(loadTheme(name).fonts)) assert.ok(!own.has(font.family), `${name} already ships ${font.family}`);
  }
  assert.ok(!own.has('Newsreader') && !own.has('Young Serif') && !own.has('Instrument Serif'), 'a sturdy slab, not a high-contrast serif');
});

const FOUNDING = ['blueprint', 'brief', 'dusk', 'editorial', 'ink', 'mono', 'paper', 'poster', 'press'];
const BANNED_FACES = ['Inter', 'Geist', 'Geist Mono', 'Space Grotesk', 'Instrument Serif', 'Fraunces', 'Playfair Display', 'Roboto'];

test('no theme added after the founding nine ships a banned face', () => {
  const added = listThemes().filter((name) => !FOUNDING.includes(name));
  assert.ok(added.includes('depot') && added.includes('exposure') && added.includes('copper'), 'depot, exposure and copper are added themes');
  for (const name of added) {
    for (const [role, font] of Object.entries(loadTheme(name).fonts)) {
      assert.ok(!BANNED_FACES.includes(font.family), `${name} ${role} uses the banned face ${font.family}`);
    }
  }
});

const channels = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

test('depot keeps coloured grounds: sign yellow in light, transit blue in dark, neither drifting to off-white or near-black', () => {
  const depot = loadTheme('depot');
  const [lr, lg, lb] = channels(depot.light.page);
  assert.ok(lr >= 0xd0 && lg >= 0xb8, `light ground ${depot.light.page} is yellow, not grey`);
  assert.ok(Math.max(lr, lg) - lb >= 80, `light ground ${depot.light.page} is clearly yellow (chroma ${Math.max(lr, lg) - lb})`);
  assert.ok(Math.max(lr, lg, lb) <= 0xf0 && Math.min(lr, lg, lb) <= 0xa0, `light ground ${depot.light.page} is not off-white`);
  const [dr, dg, db] = channels(depot.dark.page);
  assert.ok(db - dr >= 50 && db >= 0x48, `dark ground ${depot.dark.page} is clearly blue (blue ${db}, red ${dr})`);
  assert.ok(db - dg >= 25, `dark ground ${depot.dark.page} leans blue, not grey`);
});

test('depot ships at most 6 font files, OFL licences committed, and a SOURCES.md entry for each', () => {
  const depot = loadTheme('depot');
  const files = [...new Set(Object.values(depot.fonts).flatMap((f) => Object.values(f.weights)))];
  assert.ok(files.length <= 6, `${files.length} files`);
  const sources = fs.readFileSync(new URL('../fonts/SOURCES.md', import.meta.url), 'utf8');
  for (const file of files) {
    assert.ok(fs.existsSync(new URL(`../fonts/${file}`, import.meta.url)), `${file} exists`);
    const slug = file.replace(/-latin-\d+-normal\.woff2$/, '');
    assert.ok(sources.includes(`@fontsource/${slug}@`), `${file} has a SOURCES.md entry naming its package and version`);
  }
  for (const slug of ['barlow', 'barlow-semi-condensed', 'courier-prime']) {
    const licence = fs.readFileSync(new URL(`../fonts/LICENSES/${slug}.txt`, import.meta.url), 'utf8');
    assert.match(licence, /SIL OPEN FONT LICENSE Version 1\.1/, `${slug} licence is the OFL 1.1`);
  }
});

test('exposure keeps coloured grounds: a mid-light neutral grey card in light, the brown film mask in dark, neither off-white nor near-black', () => {
  const exposure = loadTheme('exposure');
  const [lr, lg, lb] = channels(exposure.light.page);
  assert.ok(Math.max(lr, lg, lb) - Math.min(lr, lg, lb) <= 0x0c, `light ground ${exposure.light.page} is a neutral grey, not tinted`);
  assert.ok(lr >= 0xc4 && lr <= 0xdc, `light ground ${exposure.light.page} is mid-light (red ${lr}), neither white nor dark`);
  const [dr, dg, db] = channels(exposure.dark.page);
  assert.ok(dr >= 0x34 && dr <= 0x58, `dark ground ${exposure.dark.page} is clearly brown, not near-black (red ${dr})`);
  assert.ok(dr - db >= 0x20 && dr - dg >= 0x14 && dg >= db, `dark ground ${exposure.dark.page} is the orange-brown of a film base (red ${dr}, green ${dg}, blue ${db})`);
});

// Revision: the light page is a print lying on a grey card, so the raised surfaces are print white and lift off the card.
const luminance = (hex) => { const [r, g, b] = channels(hex).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test('exposure revision: light cards are print white on the grey card, clearly lifted, with a visible edge', () => {
  const { light } = loadTheme('exposure');
  const [r, g, b] = channels(light.surface);
  assert.ok(r >= 0xf0 && Math.max(r, g, b) - Math.min(r, g, b) <= 0x06, `surface ${light.surface} is cool print white (red ${r})`);
  assert.ok(ratio(light.surface, light.page) >= 1.35, `surface ${light.surface} lifts off the page ${light.page}: ${ratio(light.surface, light.page).toFixed(2)}:1`);
  assert.ok(ratio(light.line, light.surface) >= 2, `the edge ${light.line} shows on the surface: ${ratio(light.line, light.surface).toFixed(2)}:1`);
  assert.ok(ratio(light.surface2, light.surface) >= 1.04 && ratio(light.surface3, light.surface2) >= 1.04, 'raised steps still go darker');
});

test('exposure ships at most 6 font files, OFL licences committed, and a SOURCES.md entry for each', () => {
  const exposure = loadTheme('exposure');
  const files = [...new Set(Object.values(exposure.fonts).flatMap((f) => Object.values(f.weights)))];
  assert.ok(files.length <= 6, `${files.length} files`);
  const sources = fs.readFileSync(new URL('../fonts/SOURCES.md', import.meta.url), 'utf8');
  let total = 0;
  for (const file of files) {
    assert.ok(fs.existsSync(new URL(`../fonts/${file}`, import.meta.url)), `${file} exists`);
    total += fs.statSync(new URL(`../fonts/${file}`, import.meta.url)).size;
    const slug = file.replace(/-latin-\d+-normal\.woff2$/, '');
    assert.ok(sources.includes(`@fontsource/${slug}@`), `${file} has a SOURCES.md entry naming its package and version`);
  }
  assert.ok(total <= 200 * 1024, `${total} bytes of fonts, over 200 KiB`);
  for (const slug of ['ibm-plex-sans', 'share-tech-mono']) {
    const licence = fs.readFileSync(new URL(`../fonts/LICENSES/${slug}.txt`, import.meta.url), 'utf8');
    assert.match(licence, /SIL Open Font License, Version 1\.1/i, `${slug} licence is the OFL 1.1`);
  }
});

test('copper keeps coloured grounds: pale verdigris in light with lighter cards, oxidised deep green in dark, neither grey, white nor near-black', () => {
  const copper = loadTheme('copper');
  const [lr, lg, lb] = channels(copper.light.page);
  assert.ok(lg - lr >= 0x0e && lg >= lb, `light ground ${copper.light.page} is clearly green (green ${lg}, red ${lr})`);
  assert.ok(lr >= 0xc0 && lr <= 0xd8, `light ground ${copper.light.page} is pale verdigris, mid-light (red ${lr})`);
  assert.ok(ratio(copper.light.surface, copper.light.page) >= 1.15 && luminance(copper.light.surface) > luminance(copper.light.page), `light cards ${copper.light.surface} are lighter than the page ${copper.light.page}`);
  assert.ok(ratio(copper.light.line, copper.light.surface) >= 2, 'the card edge shows');
  const [ar, ag, ab] = channels(copper.light.accent);
  assert.ok(ar - ag >= 0x40 && ag >= ab, `light accent ${copper.light.accent} is copper brown-red`);
  const [dr, dg, db] = channels(copper.dark.page);
  assert.ok(dg - dr >= 0x14 && dg >= 0x20 && dg >= db, `dark ground ${copper.dark.page} is clearly green, not near-black (red ${dr}, green ${dg}, blue ${db})`);
  const [br, bg, bb] = channels(copper.dark.accent);
  assert.ok(br >= 0xe0 && br - bb >= 0x60 && br > bg, `dark accent ${copper.dark.accent} is bright copper`);
});

test('copper ships at most 6 font files, OFL licences committed, and a SOURCES.md entry for each', () => {
  const copper = loadTheme('copper');
  const files = [...new Set(Object.values(copper.fonts).flatMap((f) => Object.values(f.weights)))];
  assert.ok(files.length <= 6, `${files.length} files`);
  const sources = fs.readFileSync(new URL('../fonts/SOURCES.md', import.meta.url), 'utf8');
  let total = 0;
  for (const file of files) {
    assert.ok(fs.existsSync(new URL(`../fonts/${file}`, import.meta.url)), `${file} exists`);
    total += fs.statSync(new URL(`../fonts/${file}`, import.meta.url)).size;
    const slug = file.replace(/-latin-\d+-normal\.woff2$/, '');
    assert.ok(sources.includes(`@fontsource/${slug}@`), `${file} has a SOURCES.md entry naming its package and version`);
  }
  assert.ok(total <= 200 * 1024, `${total} bytes of fonts, over 200 KiB`);
  for (const slug of ['zilla-slab', 'work-sans', 'red-hat-mono']) {
    const licence = fs.readFileSync(new URL(`../fonts/LICENSES/${slug}.txt`, import.meta.url), 'utf8');
    assert.match(licence, /SIL Open Font License,? Version 1\.1/i, `${slug} licence is the OFL 1.1`);
  }
});

test('weights: --display-weight and --strong-weight are declared once, and the value is a weight the theme ships', () => {
  for (const name of listThemes()) {
    const theme = loadTheme(name);
    const css = themeCss(theme);
    for (const [v, role] of [['--display-weight', 'display'], ['--strong-weight', 'body']]) {
      // one declaration only: a later default (typeCss, a dark block) would override the theme value at equal specificity
      const all = [...css.matchAll(new RegExp(`${v}:(\\d+)`, 'g'))].map((m) => Number(m[1]));
      assert.equal(all.length, 1, `${name}: ${v} declared ${all.length} times`);
      assert.ok(Object.keys(theme.fonts[role].weights).map(Number).includes(all[0]), `${name}: ${v} ${all[0]} is not shipped by ${role}`);
    }
  }
});

test('weights: nearest to 600, heavier on a tie; press draws Young Serif at 400, editorial strong text at 700', () => {
  assert.equal(nearestWeight({ weights: { 400: 'a', 700: 'b' } }), 700);
  assert.equal(nearestWeight({ weights: { 400: 'a', 800: 'b' } }), 800, 'a tie goes to the heavier');
  assert.equal(nearestWeight({ weights: { 400: 'a' } }), 400);
  assert.deepEqual(themeWeights(loadTheme('press')), { display: 400, strong: 700 });
  assert.deepEqual(themeWeights(loadTheme('blueprint')), { display: 600, strong: 600 });
  assert.equal(themeWeights(loadTheme('editorial')).strong, 700);
});
