import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as pieces from '../art/pieces.mjs';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

// The art styles, the art entry point and the explainer's deck art are all who build on the pieces.
function importedNames() {
  const styles = fs.readdirSync(new URL('../art/', import.meta.url)).filter((f) => f !== 'pieces.mjs').map((f) => read(`../art/${f}`));
  const sources = [...styles, read('../art.mjs'), read('../../skills/make-explainer/scripts/lib/deck-art.mjs')];
  const imports = sources.flatMap((src) => [...src.matchAll(/import \{([^}]+)\} from '[^']*pieces\.mjs'/g)]);
  return new Set(imports.flatMap((m) => m[1].split(',').map((name) => name.trim())));
}

test('every export of art/pieces.mjs is imported by an art style or the deck art', () => {
  const used = importedNames();
  assert.deepEqual(Object.keys(pieces).filter((name) => !used.has(name)), []);
});
