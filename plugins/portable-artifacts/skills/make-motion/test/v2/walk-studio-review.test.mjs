// The walk review's text-size message in studio, which refuses lifts: it says "spot it", never "lift it". The same two
// arrangements as walk-kind.test.mjs (a 2x take whose pixels stop the push, and a take with room to push), on the studio
// look with no stops (studio stops itself). Looks with a lift keep their text (walk-kind.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import { handShot, handTake, reviewCtx, walkFilm } from './helpers/walk.mjs';

const walk = registries.kinds.get('walk');
const bigBoxes = [[100, 80, 700, 400], [100, 80, 700, 400], [100, 80, 700, 400]];

const studioReview = (data) => {
  const film = walkFilm(handShot(data), { look: 'studio' });
  return walk.review(film.shots[0], reviewCtx(film, { w: data })).map((f) => f.message).filter((m) => /page text of/.test(m));
};

test('text size in studio: a push the take\'s pixels stop short says spot it, never lift it', () => {
  const data = { ...handTake([30, 30, 30], [[40, 40, 120, 60], [400, 200, 120, 60], [700, 400, 120, 60]], { textPx: 5 }), width: 1920, height: 1080, scale: 2 };
  const found = studioReview(data);
  assert.equal(found.filter((m) => /step "s1"/.test(m)).length, 1, found.join(' | '));
  assert.match(found.find((m) => /step "s1"/.test(m)), /^step "s1": page text of 5 px shows at \d+(\.\d)? px at its stop; the take's own resolution stops the push at \d(\.\d)?x; spot it instead$/);
  for (const m of found) assert.doesNotMatch(m, /lift/);
});

test('text size: a look with a spot says spot it; one with no spot keeps the lift wording, even with no lift', () => {
  const data = handTake([30, 30, 30], bigBoxes, { textPx: 5 });
  const film = walkFilm(handShot(data), { look: 'studio' });
  const base = reviewCtx(film, { w: data });
  const studio = registries.looks.get('studio');
  const { spot, ...walkNoSpot } = studio.kinds.walk;
  const bare = { ...base, look: { ...studio, kinds: { ...studio.kinds, walk: walkNoSpot } } };
  const messages = (ctx) => walk.review(film.shots[0], ctx).map((f) => f.message).filter((m) => /page text of/.test(m));
  assert.ok(messages(base).every((m) => /spot it$/.test(m)), messages(base).join(' | '));
  assert.ok(messages(bare).length > 0 && messages(bare).every((m) => /lift it$/.test(m)), messages(bare).join(' | '));
});

test('text size in studio: a stop with room to push says push closer or spot it, never lift it', () => {
  const found = studioReview(handTake([30, 30, 30], bigBoxes, { textPx: 5 }));
  assert.ok(found.some((m) => /; push closer or spot it$/.test(m)), found.join(' | '));
  for (const m of found) assert.doesNotMatch(m, /lift/);
});
