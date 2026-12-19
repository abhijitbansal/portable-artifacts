// The `terminal` look (make-demo director, Task 15): the contract every look owes (helpers/look-contract.mjs) on a dark slate
// ground, and what is particular to terminal: studio's walk direction in JetBrains Mono (bundled at weight 400 only, so no
// role, supers weight, title weight or caption weight asks for another), one amber accent, square corners everywhere the
// look's data reaches (supers plate, spot, card, tag).
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import '../../engine/kinds/index.mjs';
import '../../engine/fields/index.mjs';
import { contrastRatio } from '../../shared/contrast.mjs';
import { lookContract } from './helpers/look-contract.mjs';

const look = () => registries.looks.get('terminal');
const MIN_TEXT = 4.5;
const MONO = 'JetBrains Mono';
const MONO_WEIGHT = 400;

lookContract('terminal', {
  modes: ['pro'],
  grounds: ['#14181d'],
  pairs: [
    ['ink', 'paper', MIN_TEXT], ['ink2', 'paper', MIN_TEXT], ['accent', 'paper', 3],
    ['ink', 'card', MIN_TEXT], ['ink2', 'card', MIN_TEXT], ['accent', 'card', 3], // the caption pill, the tag, the screen frame and a supers plate
  ],
  banned: [['rule', 'paper']],
  kinds: ['statement', 'number', 'end', 'walk', 'screen', 'media', 'free'],
  parked: {},
  listed: false,
});

test('terminal carries data for statement, number, end, walk, screen, media and free only', () => {
  assert.deepEqual(Object.keys(look().kinds).sort(), ['end', 'free', 'media', 'number', 'screen', 'statement', 'walk']);
});

test('every role is JetBrains Mono at 400, and nothing the look sets asks the face for another weight', () => {
  const l = look();
  for (const [role, font] of Object.entries(l.fonts)) assert.deepEqual([font.family, font.weight, font.width], [MONO, MONO_WEIGHT, 'normal'], role);
  for (const kind of ['walk', 'screen', 'media']) assert.equal(l.kinds[kind].supers.weight, MONO_WEIGHT, `${kind} supers`);
  assert.equal(l.kinds.walk.supers.type, 'label', 'supers are set in the mono label face');
  assert.equal(l.kinds.end.titleWeight, MONO_WEIGHT);
  assert.equal(l.captionWeight, undefined, 'a caption steps no weight');
  assert.equal(l.sweep, undefined, 'no weight sweep');
  assert.notEqual(l.emphasis, 'weight-sweep');
});

test('one amber accent on a slate ground; accent2 is ink2; the ground is not green on black', () => {
  const { palette: p } = look();
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.accent.slice(i, i + 2), 16));
  assert.ok(r > g && g > b, `the accent is amber (red over green over blue): ${p.accent}`);
  assert.equal(p.accent2, p.ink2);
  const [pr, pg, pb] = [1, 3, 5].map((i) => parseInt(p.paper.slice(i, i + 2), 16));
  assert.ok(pr > 0 && pg > 0 && pb > 0 && pb >= pr, `the ground is a lit cool slate, not black: ${p.paper}`);
});

test('square corners: the supers plate, the spot, the card and the tag carry no radius', () => {
  const l = look();
  for (const kind of ['walk', 'screen', 'media']) assert.equal(l.kinds[kind].supers.radius, 0, `${kind} supers`);
  assert.equal(l.kinds.walk.spot.radius, 0);
  assert.equal(l.devices.card.edge, 'hairline');
  assert.equal(l.devices.card.radius ?? 0, 0);
  assert.notEqual(l.devices.tag.shape, 'pill');
});

test('supers: a card plate under ink text at 4.5:1, the leader in the accent', () => {
  const { palette: p, kinds } = look();
  const { supers } = kinds.walk;
  assert.deepEqual([supers.paper, supers.ink, supers.leader], ['card', 'ink', 'accent']);
  assert.ok(contrastRatio(p[supers.ink], p[supers.paper]) >= MIN_TEXT);
  assert.deepEqual(kinds.screen.supers, supers);
  assert.deepEqual(kinds.media.supers, supers);
});
