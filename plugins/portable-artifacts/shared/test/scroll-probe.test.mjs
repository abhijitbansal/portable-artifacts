// shared/scroll/probe.mjs: the pure parts (the in-page probes run in make-explainer's browser tests).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCROLL_STOPS, newlyHidden, stopProblems, stagesProbe, hiddenTextProbe, stuckProbe, scrollTo } from '../scroll/probe.mjs';

const samples = (ps, pinTops = [0, 0, 0, 0, 0]) => SCROLL_STOPS.map((stop, i) => ({ stop, p: ps[i], pinTop: pinTops[i] }));

test('SCROLL_STOPS are the five percent stops', () => {
  assert.deepEqual([...SCROLL_STOPS], [0, 25, 50, 75, 100]);
  assert.ok(Object.isFrozen(SCROLL_STOPS));
});

test('the probes that run in the page are functions, and scrollTo takes a page', () => {
  for (const f of [stagesProbe, hiddenTextProbe, stuckProbe, scrollTo]) assert.equal(typeof f, 'function');
});

test('newlyHidden returns only what the baseline did not hide', () => {
  const found = [{ key: 'a', what: 'A', why: 'x' }, { key: 'b', what: 'B', why: 'y' }];
  assert.deepEqual(newlyHidden(found, [{ key: 'a' }]), [found[1]]);
  assert.deepEqual(newlyHidden(found, []), found);
  assert.deepEqual(newlyHidden([], found), []);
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
