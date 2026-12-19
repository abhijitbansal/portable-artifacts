// length.mjs: the budget of a chosen length, the notes on a plan, the estimate of a drafted film and the target line. Pure: no file, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUDGETS, budgetOf, planNotes, estimateSeconds, targetLine, stepSecondsOf, promoLength, productShare, productNote } from '../scripts/lib/length.mjs';

const ESTIMATE = '(an estimate: make.mjs --outline gives the real length)';
const words = (n) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');
const walk = (id, say) => ({ id, show: 'walk', src: 'take-1', say, steps: [{ id: 'x' }] });
// One walk shot whose steps take `seconds`: it adds 2.5 s, so `seconds` of 71.5 drafts about 74 s.
const filmOf = (seconds) => ({ film: { shots: [walk('uc-a', 'One.')] }, opts: { stepSeconds: { 'uc-a': seconds } } });

test('the tiers are the brief\'s budgets', () => {
  assert.deepEqual(BUDGETS, {
    teaser: { seconds: [20, 30], useCases: 1, steps: 4, words: 70 },
    standard: { seconds: [60, 90], useCases: 3, steps: 12, words: 220 },
    tour: { seconds: [120, 180], useCases: 5, steps: 24, words: 450 },
  });
});

test('budgetOf: a tier name is its budget; seconds scale it', () => {
  for (const tier of Object.keys(BUDGETS)) assert.deepEqual(budgetOf(tier), BUDGETS[tier], tier);
  assert.deepEqual(budgetOf(45), { seconds: [38, 52], useCases: 2, steps: 6, words: 113 });
  assert.deepEqual(budgetOf(10), { seconds: [9, 12], useCases: 1, steps: 2, words: 25 }, 'steps never below 2, use cases never below 1');
  assert.deepEqual(budgetOf(300), { seconds: [255, 345], useCases: 5, steps: 43, words: 750 }, 'use cases never above 5');
});

test('budgetOf: no length or one it does not know is null', () => {
  for (const value of [undefined, null, 'huge', Number.NaN, {}]) assert.equal(budgetOf(value), null, String(value));
});

const useCase = (n) => ({ id: `u${n}`, steps: Array.from({ length: n }, (_, i) => ({ id: `s${i}` })) });

test('planNotes: a plan over its step budget and over its use case budget gets one note each', () => {
  const spec = { brief: { length: 'teaser' }, useCases: [useCase(3), useCase(2)] };
  assert.deepEqual(planNotes(spec), [
    'length teaser: 5 steps planned, the budget is 4',
    'length teaser: 2 use cases planned, the budget is 1',
  ]);
});

test('planNotes: a length in seconds is named "<n> s"', () => {
  const spec = { brief: { length: 45 }, useCases: [useCase(4), useCase(3)] };
  assert.deepEqual(planNotes(spec), ['length 45 s: 7 steps planned, the budget is 6']);
});

test('planNotes: a plan inside its budget, or a brief with no length, has no length note', () => {
  assert.deepEqual(planNotes({ brief: { length: 'standard' }, useCases: [useCase(6), useCase(6)] }), [], 'exactly 12 steps is inside');
  assert.deepEqual(planNotes({ brief: { product: 'x' }, useCases: [useCase(30)] }), []);
});

test('planNotes: no brief at all says the words are placeholders', () => {
  assert.deepEqual(planNotes({ useCases: [useCase(2)] }), ['no brief: words are placeholders']);
});

test('estimateSeconds: a shot that is not a walk takes max(2.5, words / 2.5 + 1)', () => {
  assert.equal(estimateSeconds({ shots: [{ id: 'close', show: 'end' }] }), 3, 'no words: 2.5 s, rounded');
  assert.equal(estimateSeconds({ shots: [{ id: 'hook', show: 'statement', say: words(5) }] }), 3, '5 words: 2 + 1');
  assert.equal(estimateSeconds({ shots: [{ id: 'hook', show: 'statement', say: words(25) }] }), 11, '25 words: 10 + 1');
});

test('estimateSeconds: the words of a say list are its sentences joined', () => {
  assert.equal(estimateSeconds({ shots: [{ id: 'hook', show: 'statement', say: [words(10), words(15)] }] }), 11);
});

test('estimateSeconds: a walk shot takes max(its steps\' seconds, words / 2.5) + 2.5', () => {
  const shots = [walk('uc-a', words(10))];
  assert.equal(estimateSeconds({ shots }, { stepSeconds: { 'uc-a': 12 } }), 15, 'steps longer than the words: 12 + 2.5 = 14.5');
  assert.equal(estimateSeconds({ shots }, { stepSeconds: { 'uc-a': 1 } }), 7, 'words longer than the steps: 4 + 2.5 = 6.5');
  assert.equal(estimateSeconds({ shots }), 7, 'no map: the words alone');
  assert.equal(estimateSeconds({ shots }, { stepSeconds: { 'uc-other': 99 } }), 7, 'a walk shot missing from the map uses its words only');
});

test('estimateSeconds: the shots add up and the total is a whole second', () => {
  const film = { shots: [{ id: 'hook', show: 'statement', say: words(5) }, walk('uc-a', words(10)), { id: 'close', show: 'end' }] };
  assert.equal(estimateSeconds(film, { stepSeconds: { 'uc-a': 12 } }), 20, '3 + 14.5 + 2.5');
  assert.equal(estimateSeconds({ shots: [] }), 0);
});

test('targetLine: a tier inside its range prints the range and the estimate, no suffix', () => {
  const { film, opts } = filmOf(71.5);
  assert.equal(targetLine('standard', film, opts), `target standard 60 to 90 s; drafted about 74 s ${ESTIMATE}`);
});

test('targetLine: over the top of the range says over; under the bottom says under; the bounds are inside', () => {
  const at = (seconds, length = 'standard') => { const { film, opts } = filmOf(seconds); return targetLine(length, film, opts); };
  assert.equal(at(90.5), `target standard 60 to 90 s; drafted about 93 s ${ESTIMATE} — over`);
  assert.equal(at(40.5), `target standard 60 to 90 s; drafted about 43 s ${ESTIMATE} — under`);
  assert.ok(!/over|under/.test(at(87.5)), '90 s is the top');
  assert.ok(!/over|under/.test(at(57.5)), '60 s is the bottom');
});

test('targetLine: a length in seconds names the seconds and its range', () => {
  const { film, opts } = filmOf(71.5);
  assert.equal(targetLine(45, film, opts), `target 45 s (38 to 52 s); drafted about 74 s ${ESTIMATE} — over`);
});

test('targetLine: no length, or one it does not know, says none was chosen', () => {
  const { film, opts } = filmOf(71.5);
  assert.equal(targetLine(undefined, film, opts), `no length chosen; drafted about 74 s ${ESTIMATE}`);
  assert.equal(targetLine('huge', film, opts), `no length chosen; drafted about 74 s ${ESTIMATE}`);
});

test('estimateSeconds: a shot with a hold and no say takes its hold; a say wins over it', () => {
  assert.equal(estimateSeconds({ shots: [{ id: 'recap', show: 'free', hold: 6 }] }), 6, 'a hold of 6 s, not the 2.5 s floor');
  assert.equal(estimateSeconds({ shots: [{ id: 'zoom', show: 'screen', hold: 1.5 }] }), 2, 'a hold under the floor still counts as it is: 1.5 s');
  assert.equal(estimateSeconds({ shots: [{ id: 'zoom', show: 'screen', hold: 6, say: words(5) }] }), 3, 'with a say its words set the length (make-motion refuses both)');
  assert.equal(estimateSeconds({ shots: [{ id: 'x', show: 'screen', hold: 'long' }] }), 3, 'a hold that is no number is ignored');
});

test('promoLength: one use case is measured against the teaser tier; two against the brief\'s length, else no tier', () => {
  assert.equal(promoLength(undefined, 1), 'teaser');
  assert.equal(promoLength('tour', 1), 'teaser', 'a one-use promo stays at teaser whatever the brief says');
  assert.equal(promoLength(undefined, 2), undefined);
  assert.equal(promoLength('standard', 2), 'standard');
  assert.equal(promoLength(45, 2), 45);
});

test('productShare: the share of the estimated seconds in shots that are not walk, screen, media or the closing end card', () => {
  const end = { id: 'close', show: 'end', say: words(3) }; // 2.5 s, in the film's seconds but never in the cards
  assert.equal(productShare({ shots: [walk('uc-a', words(10)), walk('uc-b', words(10)), end] }), 0, 'the end card is not "no product"');
  assert.equal(productShare({ shots: [walk('uc-a', words(10)), { id: 'z', show: 'screen', say: words(5) }, { id: 'm', show: 'media', hold: 4 }] }), 0, 'screen and media are product');
  assert.equal(productShare({ shots: [{ id: 'hook', show: 'statement', say: words(5) }, walk('uc-a', words(10))] }), 3 / 9.5, 'a statement is not');
  assert.equal(productShare({ shots: [{ id: 'hook', show: 'statement', say: words(5) }, walk('uc-a', words(10)), end] }), 3 / 12, 'the end card is in the total');
  assert.equal(productShare({ shots: [] }), 0, 'no shots, no share');
  assert.equal(productShare({ shots: [{ id: 'close', show: 'end' }] }), 0, 'a film of the end card alone has none');
});

test('productShare: a walk shot counts its steps\' seconds when they are given', () => {
  const film = { shots: [walk('uc-a', 'One.'), { id: 'ch', show: 'statement' }] };
  assert.equal(productShare(film, { stepSeconds: { 'uc-a': 12 } }), 2.5 / 17);
});

test('productNote: names the percentage when the share is over a tenth, else none', () => {
  assert.equal(productNote(0.1), null);
  assert.equal(productNote(0.12), '12% of the film has no product on screen; aim for a tenth');
  assert.equal(productNote(0.347), '35% of the film has no product on screen; aim for a tenth');
  assert.equal(productNote(0), null);
});

test('the product-share note, from a film: walks and a close under a tenth give none; cards before and between the walks give the note with the share', () => {
  const end = { id: 'close', show: 'end', say: words(3) }; // 2.5 s
  const walks = [walk('uc-a', words(30)), walk('uc-b', words(30))]; // 14.5 s each
  assert.equal(productNote(productShare({ shots: [...walks, end] })), null, 'the end card is none of the cards');
  const card = (id) => ({ id, show: 'statement', say: words(3) }); // 2.5 s each
  const carded = { shots: [card('hook'), walks[0], card('ch-b'), walks[1], end] }; // 5 s of cards in 36.5
  assert.equal(productNote(productShare(carded)), '14% of the film has no product on screen; aim for a tenth');
});

test('a one-use-case film with an end card and no other card gets no product-share note', () => {
  const film = { shots: [walk('uc-a', words(6)), { id: 'close', show: 'end', say: words(3) }] }; // about 5 s of walk and a 2.5 s end card
  assert.equal(productNote(productShare(film)), null);
});

test('stepSecondsOf: a walk shot\'s seconds are its steps\' frames from startFrame to the settled frame, at the take\'s 30 fps', () => {
  const take = { steps: [
    { id: 'a', startFrame: 0, settledIndex: 29 }, // frames 0 to 30: 1 s
    { id: 'b', startFrame: 30, settledIndex: 59 }, // 1 s
    { id: 'c', startFrame: 60, settledIndex: 44 }, // never below 0
  ] };
  const film = { shots: [walk('uc-a', 'One.'), { id: 'hook', show: 'statement', say: 'Hi.' }] };
  film.shots[0].steps = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(stepSecondsOf(film, take), { 'uc-a': 2 });
});
