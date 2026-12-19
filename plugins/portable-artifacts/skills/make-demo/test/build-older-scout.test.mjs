// build.mjs (the stage make.mjs runs) refuses a scout.json made by a release before 2.8.0, signed in or out: exit 1, the one older-release
// message, nothing written. planRows refuses before any picture is drawn, so no browser starts here. A hand-built demo folder, no fixture site.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { control, page, scoutOf, specOf } from './fixtures/plan-scouts.mjs';

const BUILD = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'scripts', 'build.mjs');
const MESSAGE = 'this scout was made by an older release: run scout again';

const made = [];
after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }); });

function folder(spec, scout) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-build-old-'));
  made.push(dir);
  fs.mkdirSync(path.join(dir, 'scout'));
  fs.writeFileSync(path.join(dir, 'demo.json'), JSON.stringify(spec));
  fs.writeFileSync(path.join(dir, 'scout', 'scout.json'), JSON.stringify(scout));
  return dir;
}

const steps = [{ id: 'go', do: 'hover', target: { role: 'button', name: 'Go' } }];
const pages = () => [page({ controls: [control({ name: 'Go' })] })];

test('a signed-out version 1 scout.json is refused by build: exit 1, the older-release message, no click-plan.json', () => {
  const dir = folder(specOf(steps), { ...scoutOf(pages()), version: 1 });
  const r = spawnSync(process.execPath, [BUILD, path.join(dir, 'demo.json'), '--json'], { encoding: 'utf8', cwd: os.tmpdir() });
  assert.equal(r.status, 1, r.stderr);
  assert.equal(JSON.parse(r.stdout).errors[0].message, MESSAGE);
  assert.equal(fs.existsSync(path.join(dir, 'click-plan.json')), false);
});

test('a signed-in version 1 scout.json is refused the same way', () => {
  const dir = folder(specOf(steps, { session: 'work' }), { ...scoutOf(pages(), { session: 'work' }), version: 1 });
  const r = spawnSync(process.execPath, [BUILD, path.join(dir, 'demo.json'), '--json'], { encoding: 'utf8', cwd: os.tmpdir() });
  assert.equal(r.status, 1, r.stderr);
  assert.equal(JSON.parse(r.stdout).errors[0].message, MESSAGE);
});
