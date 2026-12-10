import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULT_VIEWPORT, viewportOf } from '../scripts/lib/viewport.mjs';

const lib = (name) => fs.readFileSync(new URL(`../scripts/lib/${name}`, import.meta.url), 'utf8');

test('the default take viewport is 1440 by 810', () => {
  assert.deepEqual(viewportOf({}), { width: 1440, height: 810 });
  assert.ok(Object.isFrozen(DEFAULT_VIEWPORT));
});

test('demo.json viewport wins over the default', () => {
  assert.deepEqual(viewportOf({ viewport: { width: 960, height: 540 } }), { width: 960, height: 540 });
});

test('take and scout read the one default', () => {
  for (const name of ['take-run.mjs', 'scout-run.mjs']) {
    const source = lib(name);
    assert.ok(source.includes('viewportOf('), `${name} calls viewportOf(`);
    assert.ok(!source.includes('width: 1280'), `${name} has no width: 1280`);
  }
});
