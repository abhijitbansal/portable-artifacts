// scout.mjs for a demo with a session, in a git work tree that would track a file scout or build writes into the demo folder: refused before a
// browser starts or anything is written. No browser runs here: the refusal comes first. That scout does not ask git for a signed-out demo is
// not tested anywhere (scout would go on and start a browser); mark-shots.test.mjs covers it for build's side only.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const COMMAND = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'scripts', 'scout.mjs');
const ORIGIN = 'http://127.0.0.1:4001';

const made = [];
after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }); });

function demoIn(ignore, extra) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-scout-git-'));
  made.push(dir);
  assert.equal(spawnSync('git', ['init', '-q'], { cwd: dir, encoding: 'utf8' }).status, 0);
  if (ignore !== undefined) fs.writeFileSync(path.join(dir, '.gitignore'), ignore);
  const file = path.join(dir, 'demo.json');
  fs.writeFileSync(file, JSON.stringify({
    version: 1, source: { url: `${ORIGIN}/home` }, origins: [ORIGIN], rights: 'own',
    useCases: [{ id: 'uc', title: 'A use case', steps: [{ id: 's1', do: 'goto', value: '/home' }] }],
    ...extra,
  }));
  return file;
}

const run = (args) => spawnSync('node', [COMMAND, ...args], { encoding: 'utf8', cwd: os.tmpdir() });

test('with a session, git would track the demo folder: exit 1, one line saying to keep the whole folder out of git, nothing written', () => {
  const file = demoIn(undefined, { session: 'work' });
  const r = run([file]);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /git would track what the demo folder holds/);
  assert.match(r.stderr, /keep the whole demo folder out of git/);
  assert.match(r.stderr, /\.gitignore/);
  assert.equal(r.stderr.trimEnd().split('\n').length, 1);
  assert.equal(fs.existsSync(path.join(path.dirname(file), 'scout')), false);
});

test('ignoring only scout/ and click-plan/ is not enough: the plan files scout and build write beside demo.json are checked too', () => {
  const r = run([demoIn('scout/\nclick-plan/\n', { session: 'work' })]);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /git would track what the demo folder holds/);
});

test('ignoring the four paths of the old list is still refused: shots/ and the take folders would be tracked', () => {
  const r = run([demoIn('scout/\nclick-plan/\nclick-plan.json\nclick-plan.html\n', { session: 'work' })]);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /git would track what the demo folder holds/);
});

test('the same refusal as one JSON line with --json', () => {
  const r = run([demoIn(undefined, { session: 'work' }), '--json']);
  assert.equal(r.status, 1, r.stderr);
  const body = JSON.parse(r.stdout);
  assert.equal(body.ok, false);
  assert.match(body.errors[0].message, /git would track what the demo folder holds/);
});
