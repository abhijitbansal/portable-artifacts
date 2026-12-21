// "layout": "story": the schema fields, the one-moment rule and the caps, each with its exact message.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSpec } from '../scripts/lib/spec.mjs';
import { MOMENT_TYPES, LAYOUTS } from '../scripts/lib/schema.mjs';
import { STORY_LIMITS, isStory, storyMoments, checkStory } from '../scripts/lib/story.mjs';

const steps = (scroll) => ({ type: 'steps', title: 'How it runs', items: [{ title: 'Read the spec' }, { title: 'Build the page' }], ...(scroll ? { scroll } : {}) });
const cards = (scroll) => ({ type: 'cards', title: 'What changed', items: [{ title: 'One', text: 'First card.' }, { title: 'Two', text: 'Second card.' }, { title: 'Three', text: 'Third card.' }], ...(scroll ? { scroll } : {}) });
const text = () => ({ type: 'text', text: 'A plain paragraph.' });
const doc = (sections, extra = {}) => ({ title: 'A story', layout: 'story', sections, ...extra });
const errorsOf = async (spec) => (await validateSpec(spec)).errors;
const at = (errors, path) => errors.filter((e) => e.path === path).map((e) => e.message);

test('MOMENT_TYPES has the five moments and LAYOUTS the two layouts', () => {
  assert.deepEqual(Object.keys(MOMENT_TYPES), ['path', 'reel', 'build', 'story', 'layers']);
  assert.deepEqual(MOMENT_TYPES.path, ['steps', 'timeline']);
  assert.deepEqual(MOMENT_TYPES.reel, ['cards']);
  assert.deepEqual(MOMENT_TYPES.layers, []);
  assert.deepEqual(LAYOUTS, ['standard', 'story']);
});

test('a story page with no moment is valid, with no warning at the new fields', async () => {
  const r = await validateSpec(doc([steps(), text()]));
  assert.deepEqual(r.errors, []);
  assert.equal(r.ok, true);
  assert.deepEqual(r.warnings.filter((w) => /^(layout|hero|sections\[\d+\]\.scroll)/.test(w.path)), []);
});

test('a story page with one moment on the right section and a hero layers moment is valid', async () => {
  assert.equal((await validateSpec(doc([steps({ moment: 'path', length: 300 }), text()]))).ok, true);
  assert.equal((await validateSpec(doc([steps(), text()], { hero: { scroll: { moment: 'layers' } } }))).ok, true);
});

test('an unknown layout gets the schema enum error', async () => {
  const errors = await errorsOf({ title: 'T', layout: 'scrolly', sections: [text()] });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].path, 'layout');
  assert.match(errors[0].message, /standard/);
  assert.match(errors[0].message, /story/);
});

test('layout story on a slides spec is refused', async () => {
  const errors = await errorsOf(doc([text()], { mode: 'slides' }));
  assert.deepEqual(at(errors, 'layout'), ['layout "story" is a page layout and this spec renders as slides; remove layout']);
});

test('scroll on a section needs the story layout', async () => {
  const errors = await errorsOf({ title: 'T', sections: [steps({ moment: 'path' })] });
  assert.deepEqual(at(errors, 'sections[0].scroll'), ['scroll needs "layout": "story" at the top level; add it or remove scroll']);
});

test('hero.scroll needs the story layout', async () => {
  const errors = await errorsOf({ title: 'T', hero: { scroll: { moment: 'layers' } }, sections: [text()] });
  assert.deepEqual(at(errors, 'hero'), ['hero.scroll needs "layout": "story" at the top level; add it or remove hero.scroll']);
});

test('scroll on a slides spec says to remove it, never to add the story layout (which slides refuse)', async () => {
  const hero = await errorsOf({ title: 'T', mode: 'slides', hero: { scroll: { moment: 'layers' } }, sections: [text()] });
  assert.deepEqual(at(hero, 'hero'), ['hero.scroll is for a story page and this spec renders as slides; remove hero.scroll']);
  const section = await errorsOf({ title: 'T', preset: 'slides', sections: [steps({ moment: 'path' })] });
  assert.deepEqual(at(section, 'sections[0].scroll'), ['scroll is for a story page and this spec renders as slides; remove scroll']);
});

test('preset checklist with the story layout is a warning, not an error', async () => {
  const r = await validateSpec(doc([steps({ moment: 'path' }), text()], { preset: 'checklist' }));
  assert.equal(r.ok, true);
  assert.deepEqual(r.warnings.filter((w) => w.path === 'layout').map((w) => w.message), ['preset "checklist" with "layout": "story": the story layout is made for reading a page once, not for ticking steps off as you work; remove layout to keep the checklist as it is']);
  assert.deepEqual((await validateSpec(doc([text()], { preset: 'plan' }))).warnings.filter((w) => w.path === 'layout'), []);
});

test('a moment on the wrong section type names the types it works on', async () => {
  const errors = await errorsOf(doc([cards({ moment: 'path' })]));
  assert.deepEqual(at(errors, 'sections[0].scroll.moment'), ['moment "path" works on steps and timeline sections, not on cards; move it or remove scroll']);
});

test('the hero takes the layers moment only', async () => {
  const errors = await errorsOf(doc([text()], { hero: { scroll: { moment: 'path' } } }));
  assert.deepEqual(at(errors, 'hero.scroll.moment'), ['the hero takes the "layers" moment only']);
});

test('layers on a section points at the hero', async () => {
  const errors = await errorsOf(doc([steps({ moment: 'layers' })]));
  assert.deepEqual(at(errors, 'sections[0].scroll.moment'), ['moment "layers" works on the hero art, not on steps; move it to hero.scroll or remove scroll']);
});

test('a second moment is refused and names the first', async () => {
  const errors = await errorsOf(doc([steps({ moment: 'path' }), text(), steps({ moment: 'path' })]));
  assert.deepEqual(at(errors, 'sections[2].scroll'), ['a story page has one scroll moment and sections[0] already has it; remove this one']);
  const withHero = await errorsOf(doc([steps({ moment: 'path' })], { hero: { scroll: { moment: 'layers' } } }));
  assert.deepEqual(at(withHero, 'sections[0].scroll'), ['a story page has one scroll moment and hero already has it; remove this one']);
});

test('a length outside 120 to 600 is refused', async () => {
  assert.deepEqual(at(await errorsOf(doc([steps({ moment: 'path', length: 90 })])), 'sections[0].scroll.length'), ['length is 90 svh; use 120 to 600']);
  assert.deepEqual(at(await errorsOf(doc([steps({ moment: 'path', length: 700 })])), 'sections[0].scroll.length'), ['length is 700 svh; use 120 to 600']);
  assert.deepEqual(at(await errorsOf(doc([steps(), text()], { hero: { scroll: { moment: 'layers', length: 50 } } })), 'hero.scroll.length'), ['length is 50 svh; use 120 to 600']);
  assert.equal((await validateSpec(doc([steps({ moment: 'path', length: 120 })]))).ok, true);
  assert.equal((await validateSpec(doc([steps({ moment: 'path', length: 600 })]))).ok, true);
});

test('the stage and svh caps are checked by the same function once moments is raised', () => {
  const four = doc([steps({ moment: 'path' }), steps({ moment: 'path' }), steps({ moment: 'path' }), steps({ moment: 'path' })]);
  const errors = [];
  checkStory(four, errors, { ...STORY_LIMITS, moments: 9 });
  assert.deepEqual(errors.filter((e) => e.path === 'sections').map((e) => e.message), ['the page pins 4 stages; the limit is 3']);
  const tall = doc([steps({ moment: 'path', length: 600 }), steps({ moment: 'path', length: 600 }), steps({ moment: 'path', length: 600 })]);
  const tallErrors = [];
  checkStory(tall, tallErrors, { ...STORY_LIMITS, moments: 9 });
  assert.deepEqual(tallErrors.filter((e) => e.path === 'sections').map((e) => e.message), ['the stages add up to 1800 svh; the limit is 1500']);
});

test('storyMoments lists the hero first, then the sections, and defaults length to 300', () => {
  const spec = doc([text(), cards({ moment: 'reel' })], { hero: { scroll: { moment: 'layers', length: 400 } } });
  assert.deepEqual(storyMoments(spec), [
    { at: 'hero', index: null, moment: 'layers', length: 400 },
    { at: 'sections[1]', index: 1, moment: 'reel', length: 300 },
  ]);
  assert.deepEqual(storyMoments({ title: 'T', sections: [text()] }), []);
  assert.equal(isStory(spec), true);
  assert.equal(isStory({ title: 'T', sections: [] }), false);
  assert.equal(STORY_LIMITS.moments, 1);
  assert.equal(STORY_LIMITS.stages, 3);
});
