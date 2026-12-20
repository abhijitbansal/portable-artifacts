import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KPI_CHAR_PX, KPI_LONG_CHARS } from '../scripts/lib/render/kpis.mjs';
import { narrowestKpiTile } from '../shared/character.mjs';

test('KPI_LONG_CHARS is 16 and comes from the narrowest page tile in the packs', () => {
  assert.equal(KPI_CHAR_PX, 14.7);
  assert.equal(narrowestKpiTile('page'), 240);
  assert.equal(KPI_LONG_CHARS, Math.floor(240 / 14.7));
  assert.equal(KPI_LONG_CHARS, 16);
});
