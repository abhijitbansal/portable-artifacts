// Moment "layers": the markup a story page with hero.scroll gets, the errors, and that a page without it is untouched.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage, BuildError } from '../scripts/lib/page.mjs';
import { build } from '../scripts/build.mjs';
import { validateSpec } from '../scripts/lib/spec.mjs';
import { heroStage } from '../scripts/lib/story.mjs';
import { LAYERED_ART } from '../../../shared/art.mjs';
import { listThemes } from '../../../shared/theme.mjs';

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const OUT = path.join(FIXTURES, '..', '.unused', 'story-layers.html');
const FIXTURE = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'story-layers.explainer.json'), 'utf8'));
const build_ = async (spec, opts = {}) => (await buildPage(spec, { dir: FIXTURES, out: OUT, ...opts })).html;
const heroOf = (html) => html.slice(html.indexOf('<header class="hero">'), html.indexOf('</header>'));
const count = (text, re) => (text.match(re) ?? []).length;

test('the fixture is a valid spec', async () => {
  assert.deepEqual((await validateSpec(FIXTURE, { dir: FIXTURES })).errors, []);
});

test('a dusk story with hero.scroll pins the hero and holds 3 to 5 layers per mode plus one blur twin', async () => {
  const hero = heroOf(await build_(FIXTURE));
  assert.match(hero, /^<header class="hero">\n?<div class="pa-stage st-layers" data-pa-stage="pin" style="--stage-len:300"><div class="pa-pin">/);
  assert.ok(hero.indexOf('class="pa-pin"') < hero.indexOf('class="mast-text"'), 'the title block sits under the pin');
  assert.ok(hero.indexOf('class="mast-text"') < hero.indexOf('class="hero-art'), 'title first, then the art');
  assert.ok(hero.indexOf('class="hero-art') < hero.indexOf('class="hero-tldr') || !hero.includes('class="hero-tldr'), 'the art is inside the stage');
  for (const mode of ['light', 'dark']) {
    const layers = count(hero, new RegExp(`<svg [^>]*class="art-layer art-${mode}"`, 'g'));
    assert.ok(layers >= 3 && layers <= 5, `${layers} ${mode} layers`);
    assert.equal(count(hero, new RegExp(`<svg [^>]*class="art-blur art-${mode}"`, 'g')), 1, `one ${mode} blur twin`);
  }
});

test('each layer carries a depth that rises from far to near, and a role', async () => {
  const hero = heroOf(await build_(FIXTURE));
  const light = [...hero.matchAll(/<svg [^>]*class="art-layer art-light"[^>]*>/g)].map((m) => m[0]);
  const depths = light.map((tag) => Number(tag.match(/--depth:([\d.]+)/)?.[1]));
  assert.deepEqual(depths, [...depths].sort((a, b) => a - b), 'far to near');
  assert.equal(depths[0], 0);
  assert.equal(depths.at(-1), 1);
  const roles = light.map((tag) => tag.match(/data-role="(\w+)"/)?.[1]);
  assert.deepEqual(roles, ['still', 'sky', 'land', 'burn', 'near'], 'paper, sky, ground, burn, tooth and embers');
});

test('one veil per mode sits between the ground and the burning horizon, so the burn and the near strokes stay over it', async () => {
  const hero = heroOf(await build_(FIXTURE));
  for (const mode of ['light', 'dark']) {
    assert.equal(count(hero, new RegExp(`<div class="art-veil art-${mode}"></div>`, 'g')), 1, `one ${mode} veil`);
    const order = [...hero.matchAll(new RegExp(`<(?:svg|div) [^>]*class="art-(?:layer|veil) art-${mode}"(?: data-role="(\\w+)")?`, 'g'))].map((m) => m[1] ?? 'veil');
    assert.deepEqual(order, ['still', 'sky', 'land', 'veil', 'burn', 'near']);
  }
});

test('the blur twin is the sky layer again, with no layer index and no ids of its own', async () => {
  const hero = heroOf(await build_(FIXTURE));
  const twin = hero.match(/<svg [^>]*class="art-blur art-light"[^>]*>[\s\S]*?<\/svg>/)[0];
  assert.ok(!twin.includes('data-art-layer'), 'not counted as a layer');
  assert.ok(!/ id="/.test(twin), 'a twin draws no id');
  const sky = hero.match(/<svg class="art-layer art-light" data-role="sky"[^>]*>[\s\S]*?<\/svg>/)[0];
  const inner = (svg) => svg.slice(svg.indexOf('<g '), svg.lastIndexOf('</svg>'));
  assert.equal(inner(twin), inner(sky));
});

test('a theme that draws one art layer throws a BuildError at hero.scroll, naming the layered themes', async () => {
  assert.deepEqual(LAYERED_ART, ['dusk']);
  for (const theme of ['press', 'paper']) {
    await assert.rejects(build_({ ...FIXTURE, theme }), (e) => e instanceof BuildError
      && e.errors.length === 1 && e.errors[0].path === 'hero.scroll'
      && e.errors[0].message === `theme "${theme}" draws one art layer; the layers moment needs layered art (dusk)`);
  }
  // --theme overrides the spec, so the build keeps its own check (validateSpec judges the theme the spec itself names, below)
  await assert.rejects(build_(FIXTURE, { theme: 'press' }), (e) => e instanceof BuildError && e.errors[0].path === 'hero.scroll');
});

test('H9: validate refuses a layers hero on every theme without layered art when the spec names that theme, with the build\'s own message', async () => {
  for (const theme of listThemes().filter((name) => !LAYERED_ART.includes(name))) {
    const { ok, errors } = await validateSpec({ ...FIXTURE, theme }, { dir: FIXTURES });
    assert.equal(ok, false, theme);
    assert.deepEqual(errors, [{ path: 'hero.scroll', message: `theme "${theme}" draws one art layer; the layers moment needs layered art (dusk)` }], theme);
  }
  assert.deepEqual((await validateSpec({ ...FIXTURE, theme: 'dusk' }, { dir: FIXTURES })).errors, [], 'dusk is layered');
  const { theme, ...unthemed } = FIXTURE;
  assert.equal(theme, 'dusk');
  assert.deepEqual((await validateSpec(unthemed, { dir: FIXTURES })).errors, [], 'a spec that names no theme is judged at build (--theme or the default)');
});

test('--image-api with hero.scroll is refused before any request', async () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'explainer-layers-')));
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const spec = path.join(dir, 'explainer.json');
  fs.writeFileSync(spec, JSON.stringify(FIXTURE));
  let calls = 0;
  await assert.rejects(
    build(spec, { out: path.join(dir, 'out.html'), imageApi: 'https://img.example.com/gen', fetchImpl: async () => { calls++; throw new Error('network touched'); }, env: { PA_IMAGE_API_KEY: 'sk-test-1234' } }),
    (e) => e.name === 'ImageHookError' && e.message === '--image-api replaces the hero art; remove hero.scroll or drop the flag',
  );
  assert.equal(calls, 0);
  assert.equal(fs.existsSync(path.join(dir, 'out.html')), false);
});

test('a page without hero.scroll has empty hero markers and the same hero as before', async () => {
  const template = fs.readFileSync(fileURLToPath(new URL('../template/page.html', import.meta.url)), 'utf8');
  assert.ok(template.includes('<!--@HEROSTAGEOPEN-->') && template.includes('<!--@HEROSTAGECLOSE-->'));
  assert.ok(!/^<!--@HEROSTAGE(?:OPEN|CLOSE)-->$/m.test(template), 'a hero marker never sits alone on a line, so an empty one leaves the old bytes');
  const { hero: _hero, ...plain } = FIXTURE;
  for (const spec of [plain, { ...plain, layout: undefined }]) {
    const hero = heroOf(await build_(spec));
    assert.ok(!hero.includes('pa-stage') && !hero.includes('art-layer') && !hero.includes('art-blur'), 'no stage');
    assert.match(hero, /<div class="hero-art" aria-hidden="true"><svg class="art-light"/);
  }
});

test('a story page with hero.scroll carries the scrim; one without it does not', async () => {
  assert.match(await build_(FIXTURE), /--scrim:color-mix\(in srgb, var\(--page\) 84%, transparent\)/);
  const { hero: _hero, ...plain } = FIXTURE;
  assert.ok(!(await build_(plain)).includes('--scrim:'));
});

test('heroStage gives the open and close markup around the title and art', () => {
  const { open, close } = heroStage({ moment: 'layers', length: 240 });
  assert.equal(open, '<div class="pa-stage st-layers" data-pa-stage="pin" style="--stage-len:240"><div class="pa-pin">');
  assert.equal(close, '</div></div>');
  assert.deepEqual(heroStage(undefined), { open: '', close: '' });
});

test('the hero art of the fixture is under 400 KB for three titles', async () => {
  for (const title of ['The evening release', 'Six checks every release passes, in the same order, whoever wrote the change', 'x']) {
    const html = await build_({ ...FIXTURE, title });
    const hero = html.slice(html.indexOf('<div class="hero-art'), html.indexOf('</div>', html.lastIndexOf('</svg>')));
    const bytes = Buffer.byteLength(hero);
    assert.ok(bytes > 20000, `${title}: ${bytes} bytes is suspiciously small`);
    assert.ok(bytes < 400 * 1024, `${title}: ${bytes} bytes`);
  }
});
