// The cause of a stepped load, and what the take does with it. Pure: no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { steppedCause, causeOfSettle, steppedVerdict } from '../scripts/lib/stepped-cause.mjs';

const OLD_TIME_TEXT = 'scout again: this scout predates the frame-by-frame causes';

// ---- steppedCause: a written cause, else the 2.5.0 reason text ----

test('a written cause is used as it is', () => {
  assert.equal(steppedCause({ ok: false, cause: 'requests', reason: 'whatever' }), 'requests');
});

test('2.5.0 reasons map to a cause', () => {
  assert.equal(steppedCause({ ok: true, reason: 'still' }), 'still');
  assert.equal(steppedCause({ ok: false, reason: 'did not settle (frames)' }), 'loop');
  assert.equal(steppedCause({ ok: false, reason: 'did not settle (time)' }), 'legacy-time');
  assert.equal(steppedCause({ ok: false, reason: 'a video plays in real time' }), 'video');
  assert.equal(steppedCause({ ok: false, reason: 'stopped: Error' }), 'error');
});

test('no stepped object is missing', () => {
  assert.equal(steppedCause(undefined), 'missing');
  assert.equal(steppedCause(null), 'missing');
});

// ---- causeOfSettle: checked in order ----

const still = { capped: false, reason: 'still', pendingRequests: 0, timersDue: 0 };
const noVideo = { playingVideos: 0 };

test('a playing video wins over everything', () => {
  assert.equal(causeOfSettle({ ...still, reason: 'stuck', capped: true }, { playingVideos: 1 }), 'video');
});

test('a settle that ended stuck is stuck', () => {
  assert.equal(causeOfSettle({ ...still, reason: 'stuck', capped: true, pendingRequests: 2 }, noVideo), 'stuck');
});

test('a stuck settle has no real-time report (the page is closed): stuck', () => {
  assert.equal(causeOfSettle({ ...still, reason: 'stuck', capped: true }, null), 'stuck');
});

test('a settle that was not capped is still', () => {
  assert.equal(causeOfSettle({ ...still, pendingRequests: 3 }, noVideo), 'still');
});

test('capped with requests pending is requests', () => {
  assert.equal(causeOfSettle({ ...still, capped: true, reason: 'time', pendingRequests: 1, timersDue: 4 }, noVideo), 'requests');
});

test('capped with timers due is timers', () => {
  assert.equal(causeOfSettle({ ...still, capped: true, reason: 'frames', timersDue: 2 }, noVideo), 'timers');
});

test('capped with neither is loop', () => {
  assert.equal(causeOfSettle({ ...still, capped: true, reason: 'frames' }, noVideo), 'loop');
});

// ---- steppedVerdict ----

test('a loop is a note, not a refusal', () => {
  const v = steppedVerdict({ ok: false, cause: 'loop', reason: 'did not settle (frames)' });
  assert.equal(v.refuse, null);
  assert.equal(v.note, 'note: the first page did not go still in scout (loop); rows may run to the settle cap');
});

test('requests and timers are notes too', () => {
  for (const cause of ['requests', 'timers']) {
    const v = steppedVerdict({ ok: false, cause });
    assert.equal(v.refuse, null);
    assert.equal(v.note, `note: the first page did not go still in scout (${cause}); rows may run to the settle cap`);
  }
});

test('still has neither a refusal nor a note', () => {
  assert.deepEqual(steppedVerdict({ ok: true, cause: 'still', reason: 'still' }), { refuse: null, note: null });
});

test('video and stuck refuse', () => {
  for (const cause of ['video', 'stuck']) {
    const v = steppedVerdict({ ok: false, cause, reason: 'why' });
    assert.equal(v.refuse.path, 'scout.stepped');
    assert.equal(v.note, null);
  }
});

test('an error cause is a note, whether written or mapped from a 2.5.0 "stopped: ..." reason', () => {
  for (const stepped of [{ ok: false, cause: 'error', reason: 'why' }, { ok: false, reason: 'stopped: Error' }]) {
    const v = steppedVerdict(stepped);
    assert.equal(v.refuse, null);
    assert.equal(v.note, 'note: the first page did not go still in scout (error); rows may run to the settle cap');
  }
});

test('an old (time) scout refuses and says to scout again', () => {
  const v = steppedVerdict({ ok: false, reason: 'did not settle (time)' });
  assert.deepEqual(v.refuse, { path: 'scout.stepped', message: OLD_TIME_TEXT });
  assert.equal(v.note, null);
});

test('a missing stepped check refuses and says to scout again', () => {
  const v = steppedVerdict(undefined);
  assert.deepEqual(v.refuse, { path: 'scout.stepped', message: 'scout.json has no frame by frame check; run scout again' });
});
