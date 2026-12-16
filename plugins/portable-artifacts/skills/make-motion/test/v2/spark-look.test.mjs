// The `spark` look (make-demo director, Task 15): the contract every look owes (helpers/look-contract.mjs) on one saturated
// flat ground, and what is particular to spark: studio's walk direction in pop's heavy extra-condensed caps, pop's springy
// moves, large supers (near-black plate, ground-coloured text), one blue accent, and both modes (pro and viral) at 9:16.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import '../../engine/kinds/index.mjs';
import '../../engine/fields/index.mjs';
import { contrastRatio } from '../../shared/contrast.mjs';
import { validateFilm } from '../../scripts/v2/spec.mjs';
import { lookContract } from './helpers/look-contract.mjs';

const look = () => registries.looks.get('spark');
const pop = () => registries.looks.get('pop');
const MIN_TEXT = 4.5;
const TALL = '9:16';

lookContract('spark', {
  modes: ['pro', 'viral'],
  grounds: ['#ffd60a'],
  pairs: [
    ['ink', 'paper', MIN_TEXT], ['ink2', 'paper', MIN_TEXT], ['accent', 'paper', MIN_TEXT],
    ['paper', 'ink', MIN_TEXT], // supers: the ground's colour on the near-black plate, and a screen's chrome text on its frame
    ['paper', 'ink2', MIN_TEXT], // a screen's url on its pill
    ['ink', 'card', MIN_TEXT], ['accent', 'card', 3], // the caption pill and a media card
    ['paper', 'accent', MIN_TEXT], // the end's mark tag
  ],
  banned: [['rule', 'paper']],
  kinds: ['statement', 'number', 'end', 'walk', 'screen', 'media', 'free'],
  parked: {},
  listed: false,
});

test('spark carries data for statement, number, end, walk, screen, media and free only', () => {
  assert.deepEqual(Object.keys(look().kinds).sort(), ['end', 'free', 'media', 'number', 'screen', 'statement', 'walk']);
});

test('pop\'s heavy extra-condensed face in caps, its scale and its springy moves; no weight sweep, no chapter card', () => {
  const l = look();
  assert.deepEqual(l.fonts, pop().fonts);
  assert.deepEqual([...l.scale], [36, 56, 96, 120, 320]); // pop's, with the fourth step 120 (the number's label)
  assert.deepEqual(l.caps, pop().caps);
  assert.deepEqual(l.moves, pop().moves);
  assert.match(l.moves.enter.ease, /^spring\(/);
  assert.equal(l.kinds.statement.chapter, undefined, 'a statement enters word by word on the spring');
  assert.notEqual(l.opens, 'set');
  assert.equal(l.sweep, undefined);
  assert.equal(l.emphasis, 'recolor');
});

test('one flat saturated ground, near-black ink, one blue accent: accent2 is ink2, nothing else is a hue', () => {
  const { palette: p, field } = look();
  assert.equal(field.field, 'paper');
  assert.deepEqual(field.params, { blotches: 0, fibres: 0, specks: 0, grainAlpha: 0 });
  assert.equal(p.accent2, p.ink2);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.accent.slice(i, i + 2), 16));
  assert.ok(b > r && b > g, `the accent is blue: ${p.accent}`);
  assert.ok(contrastRatio(p.ink, p.paper) >= 12, 'near-black type on the ground');
});

test('supers are large: lower at step 3 (96 units), chip and beside at step 2 (56), on a near-black plate in the ground\'s colour', () => {
  const { palette: p, kinds, scale } = look();
  const { supers } = kinds.walk;
  assert.deepEqual(supers.steps, { lower: 3, chip: 2, beside: 2 });
  assert.equal(scale[supers.steps.lower - 1], 96);
  assert.deepEqual([supers.paper, supers.ink, supers.weight], ['ink', 'paper', 900]);
  assert.ok(contrastRatio(p[supers.ink], p[supers.paper]) >= MIN_TEXT);
  assert.deepEqual(kinds.screen.supers, supers);
  assert.deepEqual(kinds.media.supers, supers);
});

test('spark does not take the flood cut (only pop and poster do); its offset shadow is hard and follows the accent', () => {
  const l = look();
  assert.equal(l.cutPalette.includes('flood'), false);
  assert.equal(l.shadow.blur, 0);
  assert.equal(l.shadow.color, l.palette.accent);
});

test('a short validates in pro and in viral at 9:16 with a statement, two screens with supers and an end', () => {
  for (const mode of ['pro', 'viral']) {
    const spec = {
      version: 2, mode, look: 'spark', format: TALL, fps: 30, shots: [
        { id: 'a', show: 'statement', say: 'Every project, on one board.' },
        { id: 'b', show: 'screen', src: 'dashboard.png', say: 'Orders at a glance.', supers: [{ text: 'Every order' }, { text: 'Live', place: 'chip', at: 0.6 }] },
        { id: 'c', show: 'end', say: 'Try it.', ask: 'harbor.example', mark: 'Harbor' },
      ],
    };
    const { errors } = validateFilm(spec, { specDir: new URL('../../references/examples/v2', import.meta.url).pathname });
    assert.deepEqual(errors, [], mode);
  }
});
