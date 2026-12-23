// shared/scroll/probe.mjs: the pure parts (the in-page probes run in make-explainer's browser tests).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCROLL_STOPS, newlyHidden, settleReels, settleStop, swapStops, unseenCards, reelStops, reelCardsProbe, stopProblems, stagesProbe, hiddenTextProbe, stuckProbe, swapProbe, veilProbe, scrollTo } from '../scroll/probe.mjs';

const samples = (ps, pinTops = [0, 0, 0, 0, 0]) => SCROLL_STOPS.map((stop, i) => ({ stop, p: ps[i], pinTop: pinTops[i] }));

test('SCROLL_STOPS are the five percent stops', () => {
  assert.deepEqual([...SCROLL_STOPS], [0, 25, 50, 75, 100]);
  assert.ok(Object.isFrozen(SCROLL_STOPS));
});

test('the probes that run in the page are functions, and scrollTo takes a page', () => {
  for (const f of [stagesProbe, hiddenTextProbe, stuckProbe, scrollTo]) assert.equal(typeof f, 'function');
});

// What the in-page probes decide (the swap rule, the closed dialog, the conditional cue, a scroll container's reach, a sticky or
// fixed element inside a slide) runs in a real page: make-explainer's test/scroll-probe-browser.test.mjs. Here only that a
// probe is self-contained, because page.evaluate serialises it and a closure over this module would not survive.
test('the in-page probes hold no import, so page.evaluate can run them', () => {
  for (const f of [stagesProbe, hiddenTextProbe, stuckProbe, swapProbe, veilProbe, reelCardsProbe]) assert.doesNotMatch(f.toString(), /\bimport\b|\brequire\b/);
});

test('newlyHidden returns only what the baseline did not hide', () => {
  const found = [{ key: 'a', what: 'A', why: 'x' }, { key: 'b', what: 'B', why: 'y' }];
  assert.deepEqual(newlyHidden(found, [{ key: 'a' }]), [found[1]]);
  assert.deepEqual(newlyHidden(found, []), found);
  assert.deepEqual(newlyHidden([], found), []);
});

test('newlyHidden counts entries per key: a baseline of two twins excuses two, not three', () => {
  const entry = (what) => ({ key: 'bugs|text|Core', what, why: 'opacity 0' });
  const baseline = [entry('light twin'), entry('dark twin')];
  const found = [entry('dark twin'), entry('light twin'), entry('the visible one')];
  assert.deepEqual(newlyHidden(found, baseline), [found[2]]);
  assert.deepEqual(newlyHidden(found.slice(0, 2), baseline), [], 'the same two hidden twins are still not new');
  assert.deepEqual(newlyHidden([entry('only one')], [entry('a'), entry('b')]), [], 'fewer than the baseline is fine');
});

test('settleStop: an arriving entry is excused before the last stop only, the rest is left as it was', () => {
  const found = [{ key: 'a', what: 'label', why: 'opacity 0', arrives: true }, { key: 'b', what: 'title', why: 'opacity 0' }];
  assert.deepEqual(settleStop(found, 0, new Set()), [found[1]]);
  assert.deepEqual(settleStop(found, 75, new Set()), [found[1]]);
  assert.deepEqual(settleStop(found, 100, new Set()), found, 'at the last stop everything has arrived');
  const card = { key: 'c', what: 'p', why: 'clipped by <div.pa-pin>', card: '0:1' };
  assert.deepEqual(settleStop([card], 50, new Set(['0:1'])), [], 'a card that was whole at some stop');
  assert.deepEqual(settleStop([card], 50, new Set()), [card]);
});

test('swapStops: three stops per item, from 0 to 100, none for a group that cannot swap', () => {
  assert.deepEqual(swapStops(0), []);
  assert.deepEqual(swapStops(1), []);
  const six = swapStops(6);
  assert.equal(six.length, 18);
  assert.equal(six[0], 0);
  assert.equal(six.at(-1), 100);
  assert.ok(six.every((v, i) => i === 0 || v > six[i - 1]), 'increasing');
});

test('stopProblems: a stage that moves, stays pinned and ends at 1 has no problem', () => {
  assert.deepEqual(stopProblems('1280px', 0, samples([0, 0.25, 0.5, 0.75, 1])), []);
});

test('stopProblems: five equal values say the stage did not move', () => {
  const found = stopProblems('1280px', 1, samples([1, 1, 1, 1, 1]));
  assert.deepEqual(found, ['1280px (motion): stage 2 did not move: --p stayed at 1 across its five stops']);
});

test('stopProblems: a stage that is off its pin at a middle stop is named with the stop', () => {
  const found = stopProblems('390px', 0, samples([0, 0.25, 0.5, 0.75, 1], [0, 0, 40, 0, 0]));
  assert.deepEqual(found, ['390px (motion): stage 1 is not pinned at 50% of its range']);
});

test('stopProblems: a stage that ends short of 1 says what it reached', () => {
  const found = stopProblems('1280px', 0, samples([0, 0.2, 0.4, 0.5, 0.6]));
  assert.deepEqual(found, ['1280px (motion): stage 1 ends at --p 0.6, expected 1']);
});

test('stopProblems: a stage stuck at 0 reports both the stall and the wrong end', () => {
  const found = stopProblems('1280px', 0, samples([0, 0, 0, 0, 0]));
  assert.equal(found.length, 2);
  assert.match(found[0], /did not move: --p stayed at 0/);
  assert.match(found[1], /ends at --p 0, expected 1/);
});

test('stopProblems: a missing --p reads as the finished state, so a page without the engine is a stall, not a crash', () => {
  const found = stopProblems('1280px', 0, samples([Number.NaN, Number.NaN, Number.NaN, Number.NaN, Number.NaN]));
  assert.deepEqual(found, ['1280px (motion): stage 1 did not move: --p stayed at 1 across its five stops']);
});

test('stopProblems: a stage that starts at 0.6 is named, and so is one whose --p falls on the way', () => {
  assert.deepEqual(stopProblems('1280px', 0, samples([0.6, 0.7, 0.8, 0.9, 1])), ['1280px (motion): stage 1 starts at --p 0.6, expected 0']);
  assert.deepEqual(stopProblems('1280px', 1, samples([0, 0.5, 0.3, 0.8, 1])), ['1280px (motion): stage 2 --p falls from 0.5 at 25% to 0.3 at 50% of its range']);
  assert.deepEqual(stopProblems('1280px', 0, samples([0.04, 0.25, 0.5, 0.75, 1])), [], 'a start within 0.05 of 0 is a start');
  assert.deepEqual(stopProblems('1280px', 0, samples([0, 0.25, 0.24, 0.75, 1])), [], 'a dip of a hundredth is rounding, not a fall');
});

test('reelStops: one stop per card, p = i / (n - 1), as percent of the stage range', () => {
  assert.deepEqual(reelStops(3), [0, 50, 100]);
  assert.deepEqual(reelStops(5), [0, 25, 50, 75, 100]);
  assert.equal(reelStops(6)[1], 20);
  assert.equal(reelStops(7)[1], 16.6667, 'rounded to four places');
  assert.deepEqual(reelStops(1), [], 'one card has nothing to travel');
  assert.deepEqual(reelStops(0), []);
});

test('hiddenTextProbe and reelCardsProbe are in-page functions', () => {
  assert.equal(typeof reelCardsProbe, 'function');
});

test('settleReels: a clipped card that was whole at some stop is not a problem', () => {
  const found = [
    { key: 'a', what: 'h3 A', why: 'clipped by <div.pa-pin>', card: '0:0' },
    { key: 'b', what: 'p A', why: 'clipped by <div.pa-pin>', card: '0:0' },
    { key: 'c', what: 'h3 B', why: 'clipped by <div.pa-pin>', card: '0:1' },
  ];
  assert.deepEqual(settleReels(found, new Set(['0:0'])), [found[2]], 'the card never seen stays an error');
  assert.deepEqual(settleReels(found, new Set(['0:0', '0:1'])), []);
  assert.deepEqual(settleReels(found, new Set()), found);
  assert.deepEqual(settleReels(found, ['0:1']), found.slice(0, 2), 'an array works as well as a set');
});

test('settleReels: only a clip is excused, and only on a card', () => {
  const found = [
    { key: 'a', what: 'h3 A', why: 'opacity 0', card: '0:0' },
    { key: 'b', what: 'p B', why: 'clipped by <div.pa-pin>' },
    { key: 'c', what: 'p C', why: 'display none', card: '0:0' },
  ];
  assert.deepEqual(settleReels(found, new Set(['0:0'])), found, 'an element with opacity 0 or display none stays reported even on a seen card, and one outside a card is not settled');
});

test('unseenCards: the cards of one reel that no stop showed whole', () => {
  assert.deepEqual(unseenCards(4, ['0:0', '0:1', '0:2', '0:3']), []);
  assert.deepEqual(unseenCards(4, ['0:0', '0:2']), [1, 3]);
  assert.deepEqual(unseenCards(3, []), [0, 1, 2], 'no card was ever whole');
  assert.deepEqual(unseenCards(3, ['1:0', '1:2']), [1], 'keys name their track; only that track counts');
  assert.deepEqual(unseenCards(3, new Set(['0:1'])), [0, 2], 'a set works as well as an array');
});
