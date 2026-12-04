// The `studio` look (make-demo studio, phase 1, Task 2): the contract every look owes (helpers/look-contract.mjs) on the
// paper ground, and what is particular to studio: four kinds only (statement, number, end, walk), refused for any other
// kind by `strictKinds`, a camera that rests, and the sheet field.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import '../../engine/kinds/index.mjs';
import '../../engine/fields/index.mjs';
import { validateFilm } from '../../scripts/v2/spec.mjs';
import { lookContract } from './helpers/look-contract.mjs';

const look = () => registries.looks.get('studio');
const film = (look, shots) => ({ version: 2, mode: 'pro', look, format: '16:9', fps: 30, shots });
const check = (spec) => validateFilm(spec, { specDir: '.' });
const NOT_SUPPORTED = /^kind "(\w+)" is not supported by look "studio"/;

lookContract('studio', {
  modes: ['pro'],
  grounds: ['#edeae4'],
  pairs: [['ink', 'paper', 4.5], ['ink2', 'paper', 4.5], ['accent', 'paper', 3]],
  banned: [['rule', 'paper']],
  kinds: ['statement', 'number', 'end', 'walk'],
  parked: { walk: true },
  listed: false,
});

test('studio carries data for statement, number, end and walk only', () => {
  assert.deepEqual(Object.keys(look().kinds).sort(), ['end', 'number', 'statement', 'walk']);
});

test('a clipping shot and a free shot in studio are refused with the not-supported message', () => {
  for (const show of ['clipping', 'free']) {
    const { ok, errors } = check(film('studio', [{ id: 'a', show, say: 'One line to check the look.' }]));
    assert.equal(ok, false, show);
    const found = errors.filter((e) => e.path === 'shots[0].show' && NOT_SUPPORTED.test(e.message));
    assert.equal(found.length, 1, `${show}: ${JSON.stringify(errors)}`);
    assert.match(found[0].message, new RegExp(`^kind "${show}" is not supported by look "studio"`));
  }
});

test('a list shot in studio is refused once (the lookData path)', () => {
  const { errors } = check(film('studio', [{ id: 'a', show: 'list', items: ['one', 'two'], say: 'One line to check the look.' }]));
  const refusals = errors.filter((e) => /^kind "list" is not supported by look "studio"/.test(e.message));
  assert.equal(refusals.length, 1, JSON.stringify(errors));
});

test('a statement in studio validates; strictKinds is studio\'s alone: a free shot in desk and pop, which have no free entry, validates', () => {
  const statement = check(film('studio', [{ id: 'a', show: 'statement', say: 'One line to check the look.' }]));
  assert.equal(statement.ok, true, JSON.stringify(statement.errors));
  for (const name of ['desk', 'pop']) {
    assert.equal(registries.looks.get(name).kinds?.free, undefined, `${name} has no free entry`);
    const free = check({ version: 2, mode: registries.looks.get(name).modes[0], look: name, format: '16:9', fps: 30, shots: [{ id: 'a', show: 'free', nodes: [] }] });
    assert.equal(free.ok, true, `${name}: ${JSON.stringify(free.errors)}`);
    assert.equal(free.errors.some((e) => e.path === 'shots[0].show' && /is not supported by look/.test(e.message)), false, name);
  }
});

test('studio rests: camera drift 0, locked; the sheet field with cell 48, alpha 0.045, warm 0.07', () => {
  assert.deepEqual(look().camera, { drift: 0, style: 'locked' });
  assert.deepEqual(look().field, { field: 'sheet', params: { cell: 48, alpha: 0.045, warm: 0.07 } });
});
