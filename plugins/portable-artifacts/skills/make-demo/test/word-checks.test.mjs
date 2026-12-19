// wordNotes: three cheap checks on the words of a drafted film (a placeholder sentence left in, a super over 7 words, a super that repeats the
// narration). The shots are made by hand: no draft, no file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordNotes } from '../scripts/lib/word-checks.mjs';

const walk = (over = {}) => ({ id: 'uc-a', show: 'walk', say: 'Find any order in a second. See the totals.', steps: [{ id: 'search' }, { id: 'totals' }], ...over });
const supersOf = (...texts) => texts.map((text, i) => ({ text, step: 'search', place: 'lower' }));

test('a clean shot gives no note', () => {
  assert.deepEqual(wordNotes({ shots: [walk({ supers: supersOf('Order search') })] }), []);
  assert.deepEqual(wordNotes({ shots: [walk()], placeholders: [] }), []);
  assert.deepEqual(wordNotes({ shots: [] }), []);
});

test('one placeholder sentence is named by its shot, in the singular', () => {
  const notes = wordNotes({ shots: [{ id: 'hook', show: 'statement', say: 'Hi.' }, walk()], placeholders: [{ shot: 1, sentence: 2 }] });
  assert.deepEqual(notes, ['shots[1].say: 1 placeholder sentence: write it for the viewer']);
});

test('several placeholder sentences of one shot make one note with their count', () => {
  const notes = wordNotes({ shots: [{ id: 'hook', show: 'statement', say: 'Hi.' }, walk()], placeholders: [{ shot: 1, sentence: 3 }, { shot: 1, sentence: 1 }, { shot: 1, sentence: 2 }] });
  assert.deepEqual(notes, ['shots[1].say: 3 placeholder sentences: write them for the viewer']);
});

test('placeholders of two shots make one note each, in shot order', () => {
  const notes = wordNotes({ shots: [walk(), walk()], placeholders: [{ shot: 1, sentence: 1 }, { shot: 0, sentence: 1 }, { shot: 0, sentence: 2 }] });
  assert.deepEqual(notes, ['shots[0].say: 2 placeholder sentences: write them for the viewer', 'shots[1].say: 1 placeholder sentence: write it for the viewer']);
});

test('a super of more than 7 words is noted with its count; 7 words are fine', () => {
  const seven = 'one two three four five six seven';
  assert.deepEqual(wordNotes({ shots: [walk({ supers: supersOf(seven) })] }), []);
  const notes = wordNotes({ shots: [walk({ supers: supersOf('Order search', 'a b c d e f g h') })] });
  assert.deepEqual(notes, ['shots[0].supers[1]: 8 words; keep a super to 7']);
});

test('a super whose words run inside the narration repeats it; punctuation and case do not hide it', () => {
  const shot = walk({ say: "Today's bookings, in order. See the week.", supers: supersOf("TODAY'S bookings, IN order!!", 'Week view') });
  assert.deepEqual(wordNotes({ shots: [shot] }), ['shots[0].supers[0]: repeats the narration']);
});

test('a super repeats only when its words are a contiguous run of the narration', () => {
  const shot = walk({ say: 'Filter the orders by status.', supers: supersOf('Filter status orders', 'Filter the orders', 'Orders by status') });
  assert.deepEqual(wordNotes({ shots: [shot] }), ['shots[0].supers[1]: repeats the narration', 'shots[0].supers[2]: repeats the narration']);
});

test('a super of one or two words never counts as a repeat', () => {
  const shot = walk({ say: 'Find any order in a second.', supers: supersOf('Order', 'any order') });
  assert.deepEqual(wordNotes({ shots: [shot] }), []);
});

test('a list say is joined with spaces to look for the repeat', () => {
  const shot = walk({ say: ['Open the week view', 'See every booking'], supers: supersOf('view see every') });
  assert.deepEqual(wordNotes({ shots: [shot] }), ['shots[0].supers[0]: repeats the narration']);
});

test('a super of 8 or more words that also repeats is noted for both faults, in the order: words, then repeat', () => {
  const say = 'one two three four five six seven eight nine.';
  const notes = wordNotes({ shots: [walk({ say, supers: supersOf('one two three four five six seven eight') })] });
  assert.deepEqual(notes, ['shots[0].supers[0]: 8 words; keep a super to 7', 'shots[0].supers[0]: repeats the narration']);
});

test('a chip is a drafter-made label, not copy: it gets neither the word count nor the repeat check', () => {
  const chip = { text: '2 of 2 · Add it to a basket', step: 'add', place: 'chip' };
  assert.deepEqual(wordNotes({ shots: [walk({ say: 'Add it to a basket.', supers: [chip] })] }), []);
  const lower = { ...chip, place: 'lower' };
  assert.deepEqual(wordNotes({ shots: [walk({ say: 'x.', supers: [lower] })] }), ['shots[0].supers[0]: 9 words; keep a super to 7'], 'the same text in another place is still checked');
  assert.deepEqual(wordNotes({ shots: [walk({ say: 'x.', supers: [{ text: 'one two three four five six seven eight', place: 'chip' }] })] }), [], 'any chip');
});

test('a shot with no say gives no repeat note', () => {
  assert.deepEqual(wordNotes({ shots: [{ id: 'x', show: 'screen', supers: [{ text: 'Today bookings in order', place: 'lower' }] }] }), []);
});

test('every fault of every shot is listed in shot order', () => {
  const shots = [walk({ supers: supersOf('a b c d e f g h') }), walk({ supers: supersOf('Find any order in') })];
  const notes = wordNotes({ shots, placeholders: [{ shot: 1, sentence: 1 }] });
  assert.deepEqual(notes, ['shots[0].supers[0]: 8 words; keep a super to 7', 'shots[1].say: 1 placeholder sentence: write it for the viewer', 'shots[1].supers[0]: repeats the narration']);
});
