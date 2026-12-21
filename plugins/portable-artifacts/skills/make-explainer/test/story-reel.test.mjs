// Moment "reel": the markup a staged cards section gets, the three-card minimum, and that the same section without scroll is today's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from '../scripts/lib/page.mjs';
import { validateSpec } from '../scripts/lib/spec.mjs';
import { SECTIONS } from '../scripts/lib/sections.mjs';
import { REEL_MIN_CARDS } from '../scripts/lib/story.mjs';

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const OUT = path.join(FIXTURES, '..', '.unused', 'story-reel.html');
const FIXTURE = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'story-reel.explainer.json'), 'utf8'));
const build = async (spec) => (await buildPage(spec, { dir: FIXTURES, out: OUT })).html;
const sectionOf = (html, id) => html.slice(html.indexOf(`id="${id}"`), html.indexOf('</section>', html.indexOf(`id="${id}"`)));

const cards = (n, scroll) => ({ type: 'cards', title: 'What changed', items: Array.from({ length: n }, (_, i) => ({ title: `Card ${i + 1}`, text: `Card ${i + 1} says something.` })), ...(scroll ? { scroll } : {}) });
const errorsOf = async (section) => (await validateSpec({ title: 'T', layout: 'story', sections: [section] })).errors.map((e) => `${e.path}: ${e.message}`);

test('the fixture is a valid spec', async () => {
  const r = await validateSpec(FIXTURE, { dir: FIXTURES });
  assert.deepEqual(r.errors, []);
});

test('a staged cards section is one track marked data-pa-reel, with every card in order', async () => {
  const sec = sectionOf(await build(FIXTURE), 'checks');
  assert.equal((sec.match(/<ul class="cards" data-pa-reel>/g) ?? []).length, 1);
  const titles = FIXTURE.sections[1].items.map((c) => c.title);
  const at = titles.map((t) => sec.indexOf(`<h3>${t}</h3>`));
  assert.ok(at.every((n, i) => n > 0 && (i === 0 || n > at[i - 1])), at.join(' '));
  assert.match(sec, /class="pa-stage st-reel" data-pa-stage="pin" style="--stage-len:300"/);
  assert.ok(!sec.includes('data-pa-steps'), 'a reel reports no steps');
});

test('a reel track keeps its column class and the same section without scroll renders exactly as today', () => {
  const section = cards(4);
  const today = SECTIONS.cards.render(section);
  assert.equal(SECTIONS.cards.render(section, { story: true }), today, 'a story page without scroll');
  const staged = SECTIONS.cards.render(cards(4, { moment: 'reel' }), { story: true });
  assert.equal(staged, today.replace('<ul class="cards">', '<ul class="cards" data-pa-reel>'), 'only the marker is added');
  const wide = SECTIONS.cards.render({ ...cards(4, { moment: 'reel' }), columns: 3 }, { story: true });
  assert.match(wide, /^<ul class="cards cols-3" data-pa-reel>/);
  assert.equal(SECTIONS.cards.render(cards(4, { moment: 'reel' }), { story: false }), today, 'a standard page ignores scroll');
});

test(`reel needs ${REEL_MIN_CARDS} or more cards`, async () => {
  assert.equal(REEL_MIN_CARDS, 3);
  assert.deepEqual(await errorsOf(cards(2, { moment: 'reel' })), ['sections[0].scroll: moment "reel" needs 3 or more cards; this section has 2']);
  assert.deepEqual(await errorsOf(cards(3, { moment: 'reel' })), []);
  assert.deepEqual(await errorsOf(cards(2)), [], 'two cards are fine without a moment');
});

test('reel on a steps section is the type error', async () => {
  const steps = { type: 'steps', title: 'How', items: [{ title: 'A', text: 'a.' }], scroll: { moment: 'reel' } };
  assert.deepEqual(await errorsOf(steps), ['sections[0].scroll.moment: moment "reel" works on cards sections, not on steps; move it or remove scroll']);
});
