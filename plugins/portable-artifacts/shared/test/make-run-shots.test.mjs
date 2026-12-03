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

const SHOTS_ERROR = 'another headless browser is running (123). wait for it';
const shotsFinding = (report) => report.findings.find((f) => f.path === 'shots');

test('a shots failure that exits the check with 2 is a finding with its reason, not "printed no JSON"', async () => {
  const { make, spec, env } = fixture({ check: { status: 2, body: { ok: true, viewports: 4, shots: [], shotsError: SHOTS_ERROR } } });
  const { status, stdout } = await runNode(make, [spec, '--json', '--shots', '/out/shots'], { env });
  const report = oneObject(stdout);
  assert.equal('error' in report, false, `no machine error: ${stdout}`);
  assert.equal(status, 0, stdout);
  assert.equal(report.ok, true, 'the page check passed');
  assert.equal(shotsFinding(report).message, SHOTS_ERROR);
  assert.equal(report.stages.find((s) => s.name === 'check').ok, true);
});

test('a failed page check with a shots failure keeps the page problem as a mechanical finding and exits 1', async () => {
  const body = { ok: false, errors: [{ path: '', message: 'overflow at 390px' }], problems: ['overflow at 390px'], shots: [], shotsError: SHOTS_ERROR };
  const { make, spec, env } = fixture({ check: { status: 2, body } });
  const { status, stdout } = await runNode(make, [spec, '--json', '--shots', '/out/shots'], { env });
  const report = oneObject(stdout);
  assert.equal('error' in report, false, stdout);
  assert.equal(status, 1);
  assert.equal(report.findings.find((f) => f.kind === 'mechanical').message, 'overflow at 390px');
  assert.equal(shotsFinding(report).message, SHOTS_ERROR);
});

test('a shotsError next to some shots is a creative finding at path shots, and the shots are still reported', async () => {
  const { make, spec, env } = fixture({ check: { body: { ok: true, views: 4, errors: [], shots: SHOTS, shotsError: 'one shot timed out' } } });
  const { status, stdout } = await runNode(make, [spec, '--json', '--shots', '/out/shots'], { env });
  const report = oneObject(stdout);
  assert.equal(status, 0, stdout);
  assert.deepEqual(shotsFinding(report), { kind: 'creative', path: 'shots', message: 'one shot timed out' });
  assert.deepEqual(report.shots, SHOTS);
});

test('the text form prints one "shot: <path>" line per picture', async () => {
  const { make, spec, env } = fixture();
  const { status, stdout } = await runNode(make, [spec, '--shots', '/out/shots'], { env });
  assert.equal(status, 0, stdout);
  const lines = stdout.trim().split('\n');
  for (const shot of SHOTS) assert.ok(lines.includes(`shot: ${shot}`), `missing shot line for ${shot}: ${stdout}`);
});

test('--shots with --no-check says no pictures were taken instead of exiting 0 in silence', async () => {
  const { make, spec, env } = fixture();
  const { status, stdout } = await runNode(make, [spec, '--json', '--no-check', '--shots', '/out/shots'], { env });
  const report = oneObject(stdout);
  assert.equal(status, 0, stdout);
  assert.equal('shots' in report, false);
  assert.deepEqual(report.stages.map((s) => s.name), ['doctor', 'validate', 'build']);
  assert.match(shotsFinding(report).message, /--no-check/);
  assert.equal(shotsFinding(report).kind, 'creative');
});

test('a skill that does not opt in refuses --shots as an unknown flag', async () => {
  const { make, spec, env } = fixture({ optIn: false });
  const { status, stdout } = await runNode(make, [spec, '--json', '--shots', '/out/shots'], { env });
  assert.equal(status, 2);
  assert.match(oneObject(stdout).error.message, /shots/);
});
