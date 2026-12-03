// make-run: an option routed to the check stage (stages: ['check']) reaches the check script's argv, and the `shots` the
// check prints reach the report. Every stage is a stub (PA_MAKE_TEST_SCRIPTS), so no browser starts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpDir, runNode, oneObject, stub } from './helpers/make-suite.mjs';

const SHARED = path.resolve(import.meta.dirname, '..');
const RUN_URL = pathToFileURL(path.join(SHARED, 'make-run.mjs')).href;
const SHOTS = ['/abs/shots/a.png', '/abs/shots/b.png'];

// A make.mjs whose config opts in to --shots (routed to check) and a set of stubs; `check` overrides the check stub.
function fixture({ optIn = true, check = {} } = {}) {
  const dir = tmpDir('make-shots-');
  const make = path.join(dir, 'make.mjs');
  const extra = optIn ? [{ name: 'shots', type: 'string', value: 'dir', stages: ['check'] }] : [];
  fs.writeFileSync(make, `import { makeMain } from ${JSON.stringify(RUN_URL)};\nawait makeMain(process.argv.slice(2), { skill: 'make-x', scriptsDir: ${JSON.stringify(dir)}, extra: ${JSON.stringify(extra)} });\n`);
  const spec = path.join(dir, 'spec.json');
  fs.writeFileSync(spec, '{}');
  const page = path.join(dir, 'out', 'index.html');
  const scripts = {
    doctor: stub(dir, 'doctor', { body: { ok: true, missing: [] } }),
    validate: stub(dir, 'validate'),
    build: stub(dir, 'build', { body: { ok: true, out: page }, page }),
    check: stub(dir, 'check', { body: { ok: true, views: 4, errors: [], shots: SHOTS }, ...check }),
  };
  const record = path.join(dir, 'record.jsonl');
  const env = { PA_MAKE_TEST_SCRIPTS: JSON.stringify(scripts), NODE_ENV: 'test', STUB_RECORD: record };
  const argvOf = (stage) => fs.readFileSync(record, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).find((c) => c.stage === stage)?.argv;
  return { make, spec, page, env, argvOf };
}

test('a check-routed option reaches the check argv and the stub shots reach the report', async () => {
  const { make, spec, page, env, argvOf } = fixture();
  const { status, stdout } = await runNode(make, [spec, '--json', '--shots', '/out/shots'], { env });
  const report = oneObject(stdout);
  assert.equal(status, 0, stdout);
  assert.deepEqual(argvOf('check'), [page, '--json', '--shots', '/out/shots']);
  assert.deepEqual(report.shots, SHOTS);
  assert.deepEqual(argvOf('build').filter((a) => a === '--shots'), [], 'a check-routed option does not reach build');
  assert.deepEqual(argvOf('validate').filter((a) => a === '--shots'), [], 'nor validate');
});

test('without --shots the check argv is unchanged and the report has no shots key', async () => {
  const { make, spec, page, env, argvOf } = fixture({ check: { body: { ok: true, views: 4, errors: [] } } });
  const { status, stdout } = await runNode(make, [spec, '--json'], { env });
  const report = oneObject(stdout);
  assert.equal(status, 0, stdout);
  assert.deepEqual(argvOf('check'), [page, '--json']);
  assert.equal('shots' in report, false);
});

test('a skipped check (no browser) leaves out shots', async () => {
  const { make, spec, env } = fixture({ check: { body: { ok: true, skipped: true, reason: 'no browser', hint: 'run doctor' } } });
  const { status, stdout } = await runNode(make, [spec, '--json', '--shots', '/out/shots'], { env });
  const report = oneObject(stdout);
  assert.equal(status, 0, stdout);
  assert.equal('shots' in report, false);
  assert.equal(report.stages.find((s) => s.name === 'check').skipped, true);
});

test('a skill that does not opt in refuses --shots as an unknown flag', async () => {
  const { make, spec, env } = fixture({ optIn: false });
  const { status, stdout } = await runNode(make, [spec, '--json', '--shots', '/out/shots'], { env });
  assert.equal(status, 2);
  assert.match(oneObject(stdout).error.message, /shots/);
});
