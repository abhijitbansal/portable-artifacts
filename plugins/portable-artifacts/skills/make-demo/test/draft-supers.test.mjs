// draft-supers.mjs: which look takes supers on which kind, the hold rule, the hook and the chapter chip. Pure: no file, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { takesSupers, holdSeconds, hookSuper, chapterChip, noSupersNote, keptCards, fitsSuper, walkSupers, overLengthNote, writtenSupersNotes, SUPER_MAX } from '../scripts/lib/draft-supers.mjs';

test('the walk takes supers in studio, midnight, terminal and spark; screen and media in the stills looks and those three; pop, marker and unknown looks in none', () => {
  for (const look of ['studio', 'midnight', 'terminal', 'spark']) assert.equal(takesSupers(look, 'walk'), true, `walk ${look}`);
  for (const look of ['keynote', 'desk', 'cosmos', 'ledger', 'poster', 'pop', 'marker']) assert.equal(takesSupers(look, 'walk'), false, `walk ${look}`);
  for (const kind of ['screen', 'media']) {
    for (const look of ['desk', 'cosmos', 'ledger', 'poster', 'keynote', 'midnight', 'terminal', 'spark']) assert.equal(takesSupers(look, kind), true, `${kind} ${look}`);
    for (const look of ['studio', 'pop', 'marker', 'nope']) assert.equal(takesSupers(look, kind), false, `${kind} ${look}`);
  }
  assert.equal(takesSupers('studio', 'statement'), false, 'a kind with no supers');
  assert.equal(noSupersNote('pop'), 'look "pop" takes no supers: the words stay on cards');
});

test('holdSeconds is make-motion\'s max(1.5, characters / 20 + 0.5)', () => {
  assert.equal(holdSeconds('Hi'), 1.5);
  assert.equal(holdSeconds('x'.repeat(20)), 1.5);
  assert.equal(holdSeconds('x'.repeat(42)), 42 / 20 + 0.5);
});

test('hookSuper reads the hook as a viewer does and drops one over 42 characters', () => {
  assert.equal(hookSuper('Buying is *quick*.'), 'Buying is quick.');
  assert.equal(hookSuper('x'.repeat(SUPER_MAX)), 'x'.repeat(SUPER_MAX));
  assert.equal(hookSuper('x'.repeat(SUPER_MAX + 1)), undefined);
  assert.equal(hookSuper(undefined), undefined);
});

test('chapterChip is "<n> of <N> · <title>" cut at a word to 42 characters, and the use case id for a title with no word', () => {
  assert.equal(chapterChip(1, 3, { id: 'a', title: 'Buy a thing' }), '1 of 3 · Buy a thing');
  assert.equal(chapterChip(2, 3, { id: 'cart', title: '(!)' }), '2 of 3 · cart');
  const long = chapterChip(1, 2, { id: 'a', title: 'Find every order you ever placed, however old' });
  assert.ok(long.length <= SUPER_MAX && long.startsWith('1 of 2 · Find every order'), long);
  assert.doesNotMatch(long, / $/);
});

// make-motion counts a super's text as `text.length` (UTF-16 units: engine/kinds/supers.mjs), so a character outside the basic plane counts twice.
test('the 42-character cap is make-motion\'s text.length: an astral character counts twice, in the hook, the chip and a written super', () => {
  const smile = String.fromCodePoint(0x1f600);
  assert.equal(fitsSuper(smile.repeat(21)), true, '42 units');
  assert.equal(fitsSuper(smile.repeat(22)), false, '44 units, 22 characters');
  assert.equal(hookSuper(smile.repeat(22)), undefined);
  const chip = chapterChip(1, 2, { id: 'a', title: `Find ${smile.repeat(30)}` });
  assert.ok(chip.length <= SUPER_MAX, `${chip.length} units: ${chip}`);
  const { wants, notes, tooLong } = walkSupers({ steps: [{ id: 's' }], drawn: new Set(['s']), lines: { s: { super: smile.repeat(22) } } });
  assert.deepEqual(wants, []);
  assert.equal(tooLong, 1, 'counted, for the one note a draft prints');
  assert.deepEqual(notes, [], 'no note of its own');
});

test('overLengthNote counts the written supers a draft leaves out for their length, in one line', () => {
  assert.equal(overLengthNote(1), '1 written super is over 42 characters and is left out: shorten it');
  assert.equal(overLengthNote(3), '3 written supers are over 42 characters and are left out: shorten them');
});

test('writtenSupersNotes: one note a draft, for the look when it takes none, else for the length; none when everything shows', () => {
  const smile = String.fromCodePoint(0x1f600);
  assert.deepEqual(writtenSupersNotes([], { look: 'x', takes: false }), []);
  assert.deepEqual(writtenSupersNotes(['A', 'B'], { look: 'pop', takes: false }), ['look "pop" takes no supers: 2 written supers are left out; use --look studio to show them']);
  assert.deepEqual(writtenSupersNotes(['A', 'x'.repeat(43), smile.repeat(22)], { look: 'keynote', takes: true }), ['2 written supers are over 42 characters and are left out: shorten them']);
  assert.deepEqual(writtenSupersNotes(['A', smile.repeat(21)], { look: 'keynote', takes: true }), []);
});

test('keptCards: a hook that fits as a super, or a fact with a step on screen that fits; no card of any other kind', () => {
  const drawn = new Set(['s']);
  assert.equal(keptCards({ useCases: [{}] }, drawn), false, 'no opening');
  assert.equal(keptCards({ useCases: [{}], opening: { hook: 'Hi' } }, drawn), true, 'the hook would be a super');
  assert.equal(keptCards({ useCases: [{}, {}] }, drawn), false, 'two use cases: the title is on the walk, not a card');
  assert.equal(keptCards({ useCases: [{}], brief: { lines: { a: { super: 'New' } } } }, drawn), false, 'a written super has no card');
  assert.equal(keptCards({ useCases: [{}], opening: { hook: 'x'.repeat(SUPER_MAX + 1) } }, drawn), false, 'a hook over 42 characters is a card in every look');
  const long = 'x'.repeat(SUPER_MAX + 1);
  assert.equal(keptCards({ useCases: [{}], opening: { hook: long, facts: [{ text: 'Three clicks', value: 3, step: 's' }] } }, drawn), true, 'a fact with a step would be a beside super');
  assert.equal(keptCards({ useCases: [{}], opening: { hook: long, facts: [{ text: 'Three clicks', value: 3 }] } }, drawn), false, 'a fact with no step is a card in every look');
  assert.equal(keptCards({ useCases: [{}], opening: { hook: long, facts: [{ text: 'Three clicks', value: 3, step: 'gone' }] } }, drawn), false, 'a step with no box on screen');
  assert.equal(keptCards({ useCases: [{}], opening: { hook: long, facts: [{ text: long, step: 's' }] } }, drawn), false, 'a fact over 42 characters');
});
