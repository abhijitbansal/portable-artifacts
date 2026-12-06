// The page's frame keys (engine/page/frame-keys.mjs): a motion-blurred frame is drawn from sub-frames its sampled state does not
// hold, so its key carries the frame and no blurred frame is held as a copy of its neighbour. The browser test cannot tell: a
// frame on a camera move differs from its neighbour in its state anyway. Here the stub gives every frame the same state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { frameKeys } from '../../engine/page/frame-keys.mjs';

const sameState = () => ({ background: '#fff', sampled: [] });
const keysOf = (blurred) => frameKeys({ frameState: sameState, fps: 30, grainNow: () => 0, look: {}, overlays: { has: false }, blurred });

test('two frames with the same state have the same key when neither is blurred', () => {
  const { drawKey, captureKey } = keysOf(() => false);
  assert.equal(drawKey(4), drawKey(5));
  assert.equal(captureKey(4), captureKey(5));
});

test('two blurred frames with the same state never have the same key', () => {
  const { drawKey, captureKey } = keysOf(() => true);
  assert.notEqual(drawKey(4), drawKey(5));
  assert.notEqual(captureKey(4), captureKey(5));
});

test('a blurred frame never has the key of the unblurred frame before it', () => {
  const { drawKey, captureKey } = keysOf((i) => i === 5);
  assert.notEqual(drawKey(4), drawKey(5));
  assert.notEqual(captureKey(4), captureKey(5));
});
