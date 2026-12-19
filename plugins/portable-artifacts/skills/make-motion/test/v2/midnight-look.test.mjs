// The `midnight` look (make-demo director, Task 15): the contract every look owes (helpers/look-contract.mjs) on a cool
// near-black ground, and what is particular to midnight: studio's walk direction (full-bleed page, pushes, spot, supers) with
// its own tokens, seven kinds (statement, number, end, walk, screen, media, free), one cool accent, no sweep, no gradient.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import '../../engine/kinds/index.mjs';
import '../../engine/fields/index.mjs';
import { contrastRatio } from '../../shared/contrast.mjs';
import { validateFilm } from '../../scripts/v2/spec.mjs';
import { lookContract } from './helpers/look-contract.mjs';

const look = () => registries.looks.get('midnight');
const film = (shots) => ({ version: 2, mode: 'pro', look: 'midnight', format: '16:9', fps: 30, shots });
const check = (spec) => validateFilm(spec, { specDir: '.' });
const PURE_BLACK = '#000000';
const MIN_TEXT = 4.5;

lookContract('midnight', {
  modes: ['pro'],
  grounds: ['#0b0f1a'],
  pairs: [
    ['ink', 'paper', MIN_TEXT], ['ink2', 'paper', MIN_TEXT], ['accent', 'paper', 3],
    ['ink', 'card', MIN_TEXT], ['ink2', 'card', MIN_TEXT], ['accent', 'card', 3], // the caption pill, the tag, the screen frame and a supers plate
  ],
  banned: [['rule', 'paper']],
  kinds: ['statement', 'number', 'end', 'walk', 'screen', 'media', 'free'],
  parked: {},
  listed: false,
});

test('midnight carries data for statement, number, end, walk, screen, media and free only', () => {
  assert.deepEqual(Object.keys(look().kinds).sort(), ['end', 'free', 'media', 'number', 'screen', 'statement', 'walk']);
});

test('the ground is a cool near-black, never pure black; one accent (accent2 is ink2), light text', () => {
  const { palette: p } = look();
  assert.notEqual(p.paper.toLowerCase(), PURE_BLACK);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.paper.slice(i, i + 2), 16));
  assert.ok(b > r && b >= g, `the ground leans cool: ${p.paper}`);
  assert.equal(p.accent2, p.ink2, 'there is no second accent');
});

test('supers: the plate is the card colour, its text the ink, both read at 4.5:1; walk, screen and media carry the same entry', () => {
  const { palette: p, kinds } = look();
  const supers = kinds.walk.supers;
  assert.deepEqual([supers.paper, supers.ink], ['card', 'ink']);
  assert.ok(contrastRatio(p[supers.ink], p[supers.paper]) >= MIN_TEXT);
  assert.deepEqual(kinds.screen.supers, supers);
  assert.deepEqual(kinds.media.supers, supers);
});

test('the spot is the existing treatment in the accent at low alpha; no sweep, no mesh, no halftone, no bloom', () => {
  const { kinds, field, post } = look();
  assert.ok(kinds.walk.spot.lineAlpha <= 0.5, `the spot outline is soft: ${kinds.walk.spot.lineAlpha}`);
  assert.equal(kinds.screen.sweep, false);
  assert.equal(kinds.end.sweep, false);
  assert.notEqual(field.field, 'mesh');
  assert.deepEqual(post, { grain: 0, halftone: 0, bloom: 0 });
});

test('a clipping shot is refused with the not-supported message; a screen, a media and a free shot validate as kinds', () => {
  const { ok, errors } = check(film([{ id: 'a', show: 'clipping', say: 'One line to check the look.' }]));
  assert.equal(ok, false);
  assert.ok(errors.some((e) => e.path === 'shots[0].show' && /^kind "clipping" is not supported by look "midnight"/.test(e.message)), JSON.stringify(errors));
  for (const show of ['screen', 'media', 'free']) {
    const spec = check(film([{ id: 'a', show, say: 'One line to check the look.' }]));
    assert.equal(spec.errors.some((e) => e.path === 'shots[0].show' && /is not supported by look/.test(e.message)), false, `${show}: ${JSON.stringify(spec.errors)}`);
  }
});
