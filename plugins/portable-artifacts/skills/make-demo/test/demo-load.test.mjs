// loadDemo (film.mjs and guide.mjs read an existing take): a scout.json made at another viewport size, or by a release before 2.8.0 (version 1),
// does not stop them, while the plan and take path (planRows with its defaults) still refuses it. Pure: a hand-built demo folder, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDemo } from '../scripts/lib/demo-load.mjs';
import { planRows } from '../scripts/lib/plan-rows.mjs';
import { control, page, scoutOf, specOf } from './fixtures/plan-scouts.mjs';

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STEPS = [{ id: 'go', do: 'hover', target: { role: 'button', name: 'Go' } }];

function folder(spec, scout) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-load-'));
  fs.mkdirSync(path.join(dir, 'scout'));
  fs.writeFileSync(path.join(dir, 'demo.json'), JSON.stringify(spec));
  fs.writeFileSync(path.join(dir, 'scout', 'scout.json'), JSON.stringify(scout));
  return path.join(dir, 'demo.json');
}

test('an existing take of a demo scouted at another size still loads for film and guide; the plan path refuses it', async () => {
  const spec = specOf(STEPS);
  const old = scoutOf([page({ controls: [control({ name: 'Go' })] })], { viewport: { width: 1280, height: 720 } });
  const loaded = await loadDemo(folder(spec, old), { json: true, skillRoot: SKILL_ROOT });
  assert.ok(loaded, 'loadDemo returned null (it refused)');
  assert.equal(loaded.rows.length, 2);
  assert.match(planRows(spec, old).errors[0]?.message ?? '', /other viewport; run scout again/);
});

test('a version 1 scout beside an existing take still loads for film, guide and promo; the plan and take path refuses it', async () => {
  const spec = specOf(STEPS);
  const old = { ...scoutOf([page({ controls: [control({ name: 'Go' })] })]), version: 1 };
  const loaded = await loadDemo(folder(spec, old), { json: true, skillRoot: SKILL_ROOT });
  assert.ok(loaded, 'loadDemo returned null (it refused)');
  assert.equal(loaded.rows.length, 2);
  assert.equal(planRows(spec, old).errors[0]?.message, 'this scout was made by an older release: run scout again');
});
