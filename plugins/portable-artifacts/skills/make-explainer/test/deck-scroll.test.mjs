// "deck": { "scroll": "stages" }: the spec fields and their two errors, the stages deck's markup, what a snap deck must not carry,
// and the stylesheet's own rules (one height measure, no animated filter, nothing the print and reduced-motion decks lose).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSpec } from '../scripts/lib/spec.mjs';
import { buildPage } from '../scripts/lib/page.mjs';
import { DECK_SCROLLS, DECK_TRANSITIONS } from '../scripts/lib/schema.mjs';
import { checkDeckScroll } from '../scripts/lib/story.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const FIXTURES = path.join(HERE, 'fixtures');
const OUT = path.join(HERE, '.unused', 'deck-scroll.html');
const build = async (spec, opts = {}) => (await buildPage(spec, { dir: FIXTURES, out: OUT, ...opts })).html;
const read = (rel) => fs.readFileSync(path.join(HERE, '..', rel), 'utf8');

const topic = (n) => ({ type: 'text', title: `Topic ${n}`, text: `Body ${n}.` });
const deck = (extra = {}, count = 3) => ({ title: 'Deck', mode: 'slides', sections: Array.from({ length: count }, (_, i) => topic(i + 1)), ...extra });
const errorsOf = async (spec) => (await validateSpec(spec)).errors;
const at = (errors, p) => errors.filter((e) => e.path === p).map((e) => e.message);

test('DECK_SCROLLS and DECK_TRANSITIONS name the modes and the three transitions', () => {
  assert.deepEqual(DECK_SCROLLS, ['snap', 'stages']);
  assert.deepEqual(DECK_TRANSITIONS, ['blur', 'scale', 'clip']);
});

test('deck on a page spec is refused, naming the fix', async () => {
  const errors = await errorsOf({ title: 'T', deck: { scroll: 'stages' }, sections: [topic(1)] });
  assert.deepEqual(at(errors, 'deck'), ['deck applies to slides; set "mode": "slides" or remove deck']);
});

test('a transition without "scroll": "stages" is refused (no scroll, or snap)', async () => {
  for (const d of [{ transition: 'scale' }, { scroll: 'snap', transition: 'clip' }]) {
    const errors = await errorsOf(deck({ deck: d }));
    assert.deepEqual(at(errors, 'deck.transition'), ['transition needs "scroll": "stages"'], JSON.stringify(d));
  }
});

test('the valid deck fields pass: stages alone, with each transition, snap alone, and the slides preset', async () => {
  for (const d of [{ scroll: 'stages' }, { scroll: 'snap' }, ...DECK_TRANSITIONS.map((transition) => ({ scroll: 'stages', transition }))]) {
    assert.deepEqual(await errorsOf(deck({ deck: d })), [], JSON.stringify(d));
  }
  assert.deepEqual(await errorsOf({ title: 'T', preset: 'slides', deck: { scroll: 'stages' }, sections: [topic(1)] }), []);
});

test('an unknown scroll mode or transition gets the schema enum error', async () => {
  const bad = await errorsOf(deck({ deck: { scroll: 'parallax' } }));
  assert.equal(bad.length, 1);
  assert.equal(bad[0].path, 'deck.scroll');
  assert.match(bad[0].message, /snap/);
  assert.match(bad[0].message, /stages/);
  const worse = await errorsOf(deck({ deck: { scroll: 'stages', transition: 'wipe' } }));
  assert.equal(worse[0].path, 'deck.transition');
  assert.match(worse[0].message, /blur/);
});

test('checkDeckScroll pushes nothing for a spec without a deck field', () => {
  const errors = [];
  checkDeckScroll(deck(), errors);
  checkDeckScroll({ title: 'T', sections: [topic(1)] }, errors);
  assert.deepEqual(errors, []);
});

test('a stages deck carries data-scroll, data-transition (blur by default) and --i on each slide', async () => {
  const html = await build(deck({ deck: { scroll: 'stages' } }));
  assert.match(html, /<main [^>]*\bdata-deck\b[^>]*data-scroll="stages"[^>]*data-transition="blur"/);
  const slides = [...html.matchAll(/<section class="slide ([^"]*)" id="slide-(\d+)"([^>]*)>/g)];
  assert.equal(slides.length, 4, 'a title slide and three sections');
  slides.forEach(([, classes, n, rest]) => {
    assert.ok(classes.split(' ').includes('pa-stage'), `slide ${n} is a stage: ${classes}`);
    assert.match(rest, /data-pa-stage="cover"/, `slide ${n}`);
    assert.match(rest, new RegExp(`style="--i:${Number(n) - 1}"`), `slide ${n} --i`);
  });
  const scaled = await build(deck({ deck: { scroll: 'stages', transition: 'clip' } }));
  assert.match(scaled, /data-transition="clip"/);
});

test('a snap deck, with or without the field, is the same bytes and carries no scroll machinery', async () => {
  const plain = await build(deck());
  const snap = await build(deck({ deck: { scroll: 'snap' } }));
  assert.equal(snap, plain, '"scroll": "snap" is the default');
  for (const needle of ['pa-stage', 'PAScrollReady', "classList.add('pa-scroll')", 'host.PAScroll', 'data-scroll="stages"','data-transition', '@property --p', '--deck-h']) assert.ok(!plain.includes(needle), `no ${needle} in a snap deck`);
});

test('a stages deck inlines the scroll CSS, the head script and the engine before the slides script', async () => {
  const html = await build(deck({ deck: { scroll: 'stages' } }));
  assert.ok(html.includes('@property --p'), 'the stage CSS');
  assert.ok(html.includes('--deck-h'), 'the deck stage CSS');
  assert.ok(html.includes("classList.add('pa-scroll')"), 'the head script');
  assert.ok(html.includes('host.PAScroll = {'), 'the engine');
  assert.ok(html.indexOf('host.PAScroll = {') < html.indexOf('function slideTop('), 'the engine is defined before the slides script that mounts it');
  assert.ok(html.indexOf("classList.add('pa-scroll')") < html.indexOf('<body'), 'the head script runs before first paint');
});

test('the template markers sit on existing lines, so a snap deck keeps its bytes', () => {
  const template = read('template/slides.html');
  for (const marker of ['SCROLLHEAD', 'DECKSCROLLCSS', 'DECKSCROLLJS']) {
    assert.ok(template.includes(`<!--@${marker}-->`), `${marker} marker`);
    assert.ok(!new RegExp(`^<!--@${marker}-->$`, 'm').test(template), `${marker} never sits alone on a line`);
  }
});

test('deck-scroll.css has one height measure, no animated filter, no url, and gates everything on armed, motion-allowed screens', () => {
  const css = read('template/deck-scroll.css');
  const heights = css.split('\n').filter((line) => /\b100d?vh\b/.test(line));
  assert.ok(heights.length > 0 && heights.length <= 4, `the viewport units sit in the --deck-h definitions only (${heights.length} lines)`);
  for (const line of heights) assert.match(line, /--deck-h\s*:|height:\s*100d?vh\s*!important|@supports/, line);
  for (const block of css.match(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g) ?? []) assert.ok(!/filter/.test(block), block);
  assert.ok(!css.includes('url('), 'no url()');
  assert.ok(/backdrop-filter/.test(css), 'the blur veil carries a static backdrop-filter');
  assert.match(css, /@media screen and \(prefers-reduced-motion: no-preference\)/);
  assert.match(css, /prefers-reduced-transparency: reduce/);
  assert.match(css, /max-width: 640px/);
  assert.match(css, /prefers-reduced-motion: reduce/, 'a reduced-motion rule keeps the slides as tall as the deck');
});
