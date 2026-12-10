// Review fixes for the studio walk and chapter card (PR #24): a cut anchor on a word of a chapter card is refused at validation
// (the card has only `text`), a studio walk refuses a step stop named twice, and a walk `title` on a bleed or none frame draws
// nowhere, so the review says so. Pure: no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import { validateFilm } from '../../scripts/v2/spec.mjs';
import { filmFor } from './helpers/kinds.mjs';
import { handShot, handTake, reviewCtx, walkFilm } from './helpers/walk.mjs';

const check = (spec) => validateFilm(spec, { specDir: '.' }).errors.map((e) => `${e.path}: ${e.message}`);
const cutFilm = (look, at) => ({
  version: 2, mode: 'pro', look, format: '16:9', fps: 30, seed: 1,
  shots: [{ id: 'a', show: 'statement', say: 'Every project, on one board.' }, { id: 'b', show: 'statement', say: 'Next.', cut: { type: 'iris', at } }],
});

test('a cut at a word of a chapter card is refused at validation: the card offers only text', () => {
  assert.deepEqual(check(cutFilm('studio', 'word:1')), ['shots[1].cut.at: shot "a" (statement) is a chapter card in look "studio", which offers only "text" to open a cut from; use at "text" or leave at out']);
  assert.deepEqual(check(cutFilm('studio', 'text')), []);
});

test('a mistyped cut anchor on a chapter card offers text, never word:N (which validation then refuses)', () => {
  const studio = check(cutFilm('studio', 'wrd:1'));
  assert.equal(studio.length, 1, studio.join('\n'));
  assert.match(studio[0], /unknown target "wrd:1"/);
  assert.doesNotMatch(studio[0], /word:/, 'no word target is offered or listed');
  assert.match(studio[0], /the targets of shot "a" \(statement\) are: text$/, 'the list is text alone');
  assert.match(check(cutFilm('keynote', 'wrd:1'))[0], /did you mean "word:1"\?/, 'control: a look without a card still offers words');
});

test('keynote: the same cut at a word still validates and builds', () => {
  assert.deepEqual(check(cutFilm('keynote', 'word:1')), []);
  const film = cutFilm('keynote', 'word:1');
  const built = filmFor(film.shots, 'keynote');
  assert.ok(built.duration > 0);
});

const walk = registries.kinds.get('walk');
const studio = () => registries.looks.get('studio');
const THREE = () => handTake([30, 30, 30], [[40, 40, 120, 60], [400, 200, 120, 60], [760, 420, 120, 60]]);
const stopsOf = (...to) => to.map((t) => ({ to: t }));
const refusals = (stops) => walk.validate(handShot(THREE(), { stops }), { look: studio(), format: '16:9' }).filter((p) => p.path.startsWith('stops.'));

test('a studio walk refuses a step stop named twice', () => {
  assert.deepEqual(refusals(stopsOf('step:s1', 'step:s1', 'whole')), [{ path: 'stops.1.to', message: 'a step gets one stop: "s1" is named twice (stops.0.to and stops.1.to)' }]);
  assert.deepEqual(refusals(stopsOf('step:s1', 'whole', 'step:s1')), [{ path: 'stops.2.to', message: 'a step gets one stop: "s1" is named twice (stops.0.to and stops.2.to)' }]);
  assert.deepEqual(refusals(stopsOf('step:s0', 'step:s1', 'whole')), [], 'an ascending list passes');
});

const titled = (extra) => {
  const data = THREE();
  const film = walkFilm(handShot(data, { title: 'Pricing', ...extra }), { look: 'studio' });
  return walk.review(film.shots[0], reviewCtx(film, { w: data })).filter((f) => f.path === 'title');
};

test('the review says a walk title on a bleed or none frame is not drawn; a window frame draws it', () => {
  const expected = (frame) => [{ path: 'title', at: 0, message: `a ${frame} frame has no title row, so the title is not drawn; use frame "browser" or "window", or remove it` }];
  assert.deepEqual(titled({}), expected('bleed'), 'studio defaults to bleed');
  assert.deepEqual(titled({ frame: 'none' }), expected('none'));
  assert.deepEqual(titled({ frame: 'window' }), []);
});
