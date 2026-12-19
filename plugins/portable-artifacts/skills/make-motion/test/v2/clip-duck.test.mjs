// The bed ducks under a clip's own sound as well as under the voice (sound/duck.mjs clipSpans, bedDuckSpans). Pure: no
// browser, no ffmpeg.
import test from 'node:test';
import assert from 'node:assert/strict';
import { clipSpans, bedDuckSpans, duckEnvelope, heardWordSpans } from '../../scripts/v2/sound/duck.mjs';

const CLIPS = [{ src: 'take.mp4', audio: true, duration: 20 }, { src: 'mute.mp4', audio: false, duration: 20 }];
const word = (start, end) => ({ start, end, soundStart: start, soundEnd: end });

// Three shots: a statement 0-2 s, a clip 2-6 s, a clip 6-9 s.
const timeline = {
  shots: [
    { start: 0, duration: 2, words: [word(0.2, 1.5)] },
    { start: 2, duration: 4, words: [] },
    { start: 6, duration: 3, words: [] },
  ],
};
const shot = (extra) => ({ show: 'media', src: 'take.mp4', ...extra });

test('clipSpans: one span per unmuted clip-sound stretch, the muted clip left out', () => {
  const shots = [{ show: 'statement' }, shot({}), shot({ muted: true })];
  assert.deepEqual(clipSpans(shots, timeline, CLIPS), [{ from: 2, to: 6 }]);
});

test('clipSpans: a clip with no sound, an image and a statement make no span', () => {
  const shots = [{ show: 'statement' }, shot({ src: 'mute.mp4' }), shot({ src: 'photo.png' })];
  assert.deepEqual(clipSpans(shots, timeline, CLIPS), []);
});

test('clipSpans: the span ends at the clip\'s out when the shot is longer than the range', () => {
  const shots = [{ show: 'statement' }, shot({ in: 1, out: 2.5 })];
  assert.deepEqual(clipSpans(shots, timeline, CLIPS), [{ from: 2, to: 3.5 }]);
});

test('clipSpans: touching spans merge into one', () => {
  const shots = [{ show: 'statement' }, shot({}), shot({})];
  assert.deepEqual(clipSpans(shots, timeline, CLIPS), [{ from: 2, to: 9 }]);
});

test('clipSpans: a clip with no known length runs for its shot', () => {
  const shots = [{ show: 'statement' }, shot({}), shot({ muted: true })];
  assert.deepEqual(clipSpans(shots, timeline, [{ src: 'take.mp4', audio: true }]), [{ from: 2, to: 6 }]);
});

test('the envelope of a film with no voice and one unmuted clip is non-empty over the clip', () => {
  const shots = [{ show: 'statement' }, shot({}), shot({ muted: true })];
  const spans = bedDuckSpans(timeline, { voiced: false, shots, clips: CLIPS });
  assert.deepEqual(spans, [{ start: 2, end: 6 }]);
  const envelope = duckEnvelope(spans, { seconds: 9 });
  assert.ok(envelope.length > 0);
  const at = (t) => envelope.find((p) => p.t === t)?.gainDb;
  assert.equal(at(2), -9);
  assert.equal(at(6), -9);
  assert.equal(at(0), 0);
});

test('a film with a voice and no clip sound has exactly the envelope it had before', () => {
  const shots = [{ show: 'statement' }, { show: 'statement' }, shot({ muted: true })];
  const spans = bedDuckSpans(timeline, { voiced: true, shots, clips: CLIPS });
  assert.deepEqual(spans, heardWordSpans(timeline));
  assert.deepEqual(duckEnvelope(spans, { seconds: 9 }), duckEnvelope(heardWordSpans(timeline), { seconds: 9 }));
});

test('a film with no voice and no clip sound has no duck', () => {
  const spans = bedDuckSpans(timeline, { voiced: false, shots: [{ show: 'statement' }], clips: CLIPS });
  assert.deepEqual(spans, []);
  assert.deepEqual(duckEnvelope(spans, { seconds: 9 }), []);
});

test('voice words and clip sound both duck the bed', () => {
  const shots = [{ show: 'statement' }, shot({}), shot({ muted: true })];
  const spans = bedDuckSpans(timeline, { voiced: true, shots, clips: CLIPS });
  assert.deepEqual(spans, [{ start: 0.2, end: 1.5 }, { start: 2, end: 6 }]);
  const envelope = duckEnvelope(spans, { seconds: 9 });
  assert.equal(envelope.find((p) => p.t === 0.2)?.gainDb, -9);
  assert.equal(envelope.find((p) => p.t === 2)?.gainDb, -9);
  assert.equal(envelope.find((p) => p.t === 9)?.gainDb, 0);
});
