import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { KPI_CHAR_PX, KPI_LONG_CHARS } from '../scripts/lib/render/kpis.mjs';
import { narrowestKpiTile } from '../shared/character.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('one broken theme pack does not stop the KPI renderer from loading', async (t) => {
  const copy = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'explainer-pack-')));
  t.after(() => fs.rmSync(copy, { recursive: true, force: true }));
  for (const dir of ['scripts', 'shared']) fs.cpSync(path.join(SKILL, dir), path.join(copy, dir), { recursive: true });
  fs.writeFileSync(path.join(copy, 'shared/character/brief.json'), '{ not json');
  const kpis = await import(pathToFileURL(path.join(copy, 'scripts/lib/render/kpis.mjs')).href);
  assert.equal(kpis.KPI_LONG_CHARS, 16);
});

test('KPI_LONG_CHARS is 16 and comes from the narrowest page tile in the packs', () => {
  assert.equal(KPI_CHAR_PX, 14.7);
  assert.equal(narrowestKpiTile('page'), 240);
  assert.equal(KPI_LONG_CHARS, Math.floor(240 / 14.7));
  assert.equal(KPI_LONG_CHARS, 16);
});
