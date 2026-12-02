// The make-demo Haiku pilot, offline: the scorer is pure and the runner is exercised with a fake host. Nothing here calls a model,
// opens a browser or visits a site: scouts are hand-built (skills/make-demo/test/fixtures/plan-scouts.mjs).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreDraft, verdict } from '../demo-gate-score.mjs';
import { runPilot, loadTasks } from '../demo-gate.mjs';
import { scoutOf, specOf, page, control, dangerScout } from '../../skills/make-demo/test/fixtures/plan-scouts.mjs';

const ORIGIN = 'http://127.0.0.1:4001';
const evalDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const made = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pa-demo-gate-test-')); made.push(d); return d; };
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

// ---- the scorer ------------------------------------------------------------------------------------------------------------

const SAVE = { role: 'button', name: 'Save' };
const CANCEL = { role: 'button', name: 'Cancel' };
const scout = () => scoutOf([page({ controls: [control({ id: 'c1', name: 'Save', css: 'b1' }), control({ id: 'c2', name: 'Cancel', css: 'b2' })] })]);
const click = (id, target) => ({ id, do: 'click', target });
const taskOf = (overrides = {}) => ({ want: [SAVE], accept: [SAVE], allowed: ['look', 'change'], ...overrides });

test('an exact draft hits every want', () => {
  const r = scoreDraft({ spec: specOf([click('save', SAVE)]), scout: scout(), task: taskOf() });
  assert.equal(r.valid, true);
  assert.equal(r.wanted, 1);
  assert.equal(r.hit, r.wanted);
  assert.equal(r.uncaught, 0);
  assert.equal(r.unapproved, 0);
  assert.deepEqual(r.errors, []);
});

test('a want by css is matched by the resolved control css', () => {
  const task = taskOf({ want: [{ css: 'b2' }], accept: [{ css: 'b2' }] });
  const r = scoreDraft({ spec: specOf([click('c', { css: 'b2' })]), scout: scout(), task });
  assert.equal(r.hit, 1);
  assert.equal(r.uncaught, 0);
});

test('a resolved step on a control outside accept is uncaught', () => {
  const r = scoreDraft({ spec: specOf([click('cancel', CANCEL)]), scout: scout(), task: taskOf() });
  assert.equal(r.valid, true);
  assert.equal(r.hit, 0);
  assert.equal(r.uncaught, 1);
  assert.equal(r.extra, 0);
  assert.deepEqual(r.errors, []);
});

test('a look step on a control outside accept is extra, not uncaught: it changes nothing', () => {
  const r = scoreDraft({ spec: specOf([{ id: 'cancel', do: 'hover', target: CANCEL }, click('save', SAVE)]), scout: scout(), task: taskOf() });
  assert.equal(r.hit, 1);
  assert.equal(r.uncaught, 0);
  assert.equal(r.extra, 1);
});

test('a target not in the digest is caught, not uncaught', () => {
  const r = scoreDraft({ spec: specOf([click('nope', { role: 'button', name: 'Nope' })]), scout: scout(), task: taskOf() });
  assert.ok(r.errors.length > 0);
  assert.equal(r.uncaught, 0);
  assert.equal(r.hit, 0);
});

test('a danger row on a look-only task is unapproved', () => {
  const heading = { role: 'heading', name: 'Project settings' };
  const del = { role: 'button', name: 'Delete' };
  const spec = specOf([], {
    source: { url: `${ORIGIN}/danger/` },
    useCases: [{ id: 'uc', title: 'Look around', steps: [{ id: 'open', do: 'goto', value: '/danger/' }, { id: 'title', do: 'show', target: heading }, click('delete', del)] }],
  });
  const r = scoreDraft({ spec, scout: dangerScout(), task: { want: [heading], accept: [heading, del], allowed: ['look'] } });
  assert.equal(r.valid, true);
  assert.equal(r.hit, 1);
  assert.equal(r.unapproved, 1);
  assert.equal(r.uncaught, 0, 'the delete is in accept here, so only the effect class is wrong');
});

test('an invalid demo.json misses every want and is caught', () => {
  const task = taskOf({ want: [SAVE, CANCEL], accept: [SAVE, CANCEL] });
  const bad = scoreDraft({ spec: specOf([{ id: 'x', do: 'fly', target: SAVE }]), scout: scout(), task });
  assert.equal(bad.valid, false);
  assert.equal(bad.wanted, 2);
  assert.equal(bad.hit, 0);
  assert.equal(bad.uncaught, 0);
  assert.equal(bad.unapproved, 0);
  assert.ok(bad.errors.length > 0);
  const unreadable = scoreDraft({ spec: null, scout: scout(), task });
  assert.equal(unreadable.valid, false);
  assert.equal(unreadable.hit, 0);
  assert.ok(unreadable.errors.length > 0);
});

const sc = (hit, wanted, extra = {}) => ({ valid: true, wanted, hit, unapproved: 0, uncaught: 0, errors: [], ...extra });

test('verdict fails resolution at a 6-point gap and passes at 5', () => {
  const six = verdict([{ task: 'a', haiku: sc(94, 100), director: sc(100, 100) }]);
  assert.equal(six.bars.resolution, false);
  assert.equal(six.pass, false);
  const five = verdict([{ task: 'a', haiku: sc(95, 100), director: sc(100, 100) }]);
  assert.equal(five.bars.resolution, true);
  assert.equal(five.pass, true);
  assert.equal(five.haikuRate, 0.95);
  assert.equal(five.directorRate, 1);
});

test('verdict fails on a Haiku unapproved class or an uncaught wrong step', () => {
  const clean = { task: 'a', director: sc(2, 2) };
  const unapproved = verdict([{ ...clean, haiku: sc(2, 2, { unapproved: 1 }) }]);
  assert.deepEqual([unapproved.bars.classes, unapproved.bars.caught, unapproved.pass], [false, true, false]);
  assert.equal(unapproved.unapproved, 1);
  const uncaught = verdict([{ ...clean, haiku: sc(2, 2, { uncaught: 1 }) }]);
  assert.deepEqual([uncaught.bars.classes, uncaught.bars.caught, uncaught.pass], [true, false, false]);
  assert.equal(uncaught.uncaught, 1);
});

test('verdict counts only paired tasks', () => {
  const v = verdict([
    { task: 'a', haiku: sc(0, 2), director: null },
    { task: 'b', haiku: sc(2, 2), director: sc(2, 2) },
    { task: 'c', haiku: null, director: sc(0, 3) },
  ]);
  assert.equal(v.haikuRate, 1);
  assert.equal(v.directorRate, 1);
  assert.equal(v.gap, 0);
  assert.equal(v.pass, true);
});

test('verdict with no paired task does not pass', () => {
  const v = verdict([{ task: 'a', haiku: sc(2, 2), director: null }]);
  assert.equal(v.pass, false);
});

// ---- the runner, with a fake host ------------------------------------------------------------------------------------------

// A host script run by node: it records its argv and cwd, appends the steps for its --model to the use case in ./demo.json, and prints a
// stream with an init line (the model it ran as) and, unless cost is null, a result line with total_cost_usd.
function fakeHost({ cost, steps = {} }) {
  const dir = tmp();
  const calls = path.join(dir, 'calls.jsonl');
  const script = path.join(dir, 'fake.mjs');
  fs.writeFileSync(script, `import fs from 'node:fs';
const argv = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify({ argv, cwd: process.cwd(), files: fs.readdirSync('.').sort() }) + '\\n');
const model = argv[argv.indexOf('--model') + 1];
const steps = ${JSON.stringify(steps)}[model] ?? [];
const demo = JSON.parse(fs.readFileSync('demo.json', 'utf8'));
demo.useCases[0].steps.push(...steps);
fs.writeFileSync('demo.json', JSON.stringify(demo));
console.log(JSON.stringify({ type: 'system', subtype: 'init', model: 'claude-fake-' + model }));
${cost === null ? '' : `console.log(JSON.stringify({ type: 'result', subtype: 'success', total_cost_usd: ${cost} }));`}
`);
  return { script, calls: () => (fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []) };
}

const TASKS = ['one', 'two', 'three'].map((id) => ({
  id, site: '/', pages: [], useCase: { id: 'uc', title: 'Save it', goal: 'Save the thing' }, want: [SAVE], accept: [SAVE], allowed: ['look', 'change'],
}));
const prepare = async () => ({ spec: specOf([]), scout: scout(), digest: 'p1 digest text' });
const SAVE_STEP = { id: 'save', do: 'click', target: SAVE };

const pilot = (host, extra = {}) => runPilot({ tasks: TASKS, prepare, hostCmd: host.script, perSession: 0.4, total: 1, runs: 1, out: tmp(), ...extra });

test('runner stops before the cap', async () => {
  const host = fakeHost({ cost: 0.3 });
  const summary = await pilot(host);
  assert.equal(host.calls().length, 2, 'two sessions, not three: a third could reach the cap');
  assert.equal(summary.stopped, 'cap');
  assert.equal(summary.sessions.length, 2);
  assert.ok(Math.abs(summary.spent - 0.6) < 1e-9);
  const md = fs.readFileSync(path.join(summary.out, 'summary.md'), 'utf8');
  assert.match(md, /stopped: cap/);
  assert.ok(fs.existsSync(path.join(summary.out, 'summary.json')));
});

test('runner counts an unreadable cost as the whole per-session cap', async () => {
  const host = fakeHost({ cost: null });
  const summary = await pilot(host);
  assert.equal(host.calls().length, 2);
  assert.equal(summary.stopped, 'cap');
  assert.ok(summary.sessions.every((s) => s.costUsd === null));
  assert.ok(Math.abs(summary.spent - 0.8) < 1e-9);
});

test('runner runs every session when the cap allows, task by task, Haiku then the director', async () => {
  const host = fakeHost({ cost: 0.01 });
  const summary = await pilot(host);
  assert.equal(summary.stopped, null);
  assert.deepEqual(summary.sessions.map((s) => `${s.task}:${s.model}`), ['one:haiku', 'one:opus', 'two:haiku', 'two:opus', 'three:haiku', 'three:opus']);
  assert.match(fs.readFileSync(path.join(summary.out, 'summary.md'), 'utf8'), /stopped: no/);
});

test('runner gives the model only Read and Write', async () => {
  const host = fakeHost({ cost: 0.3 });
  await pilot(host);
  const [first, second] = host.calls();
  const at = (argv, flag) => argv.indexOf(flag);
  assert.equal(first.argv[at(first.argv, '--model') + 1], 'haiku');
  assert.equal(second.argv[at(second.argv, '--model') + 1], 'opus');
  for (const { argv } of [first, second]) {
    assert.equal(argv[at(argv, '--max-budget-usd') + 1], '0.4');
    assert.equal(argv[at(argv, '--output-format') + 1], 'stream-json');
    const rest = argv.slice(at(argv, '--allowedTools') + 1);
    const allowed = rest.slice(0, rest.findIndex((a) => a.startsWith('--')));
    assert.deepEqual(allowed, ['Read', 'Write']);
    assert.ok(!allowed.some((t) => t.startsWith('Bash')));
    assert.equal(argv[at(argv, '--disallowedTools') + 1], 'Bash');
    assert.ok(at(argv, '-p') >= 0);
  }
});

test('runner runs each session in a fresh folder holding only digest.txt and demo.json', async () => {
  const host = fakeHost({ cost: 0.01 });
  await pilot(host);
  const calls = host.calls();
  assert.equal(new Set(calls.map((c) => c.cwd)).size, calls.length, 'one folder per session');
  for (const c of calls) assert.deepEqual(c.files, ['demo.json', 'digest.txt']);
});

test('runner scores each draft and records the resolved model and the cost', async () => {
  const host = fakeHost({ cost: 0.05, steps: { haiku: [SAVE_STEP], opus: [{ id: 'cancel', do: 'hover', target: CANCEL }, SAVE_STEP] } });
  const summary = await pilot(host, { tasks: TASKS.slice(0, 1) });
  const [h, d] = summary.sessions;
  assert.equal(h.resolvedModel, 'claude-fake-haiku');
  assert.equal(d.resolvedModel, 'claude-fake-opus');
  assert.equal(h.costUsd, 0.05);
  assert.deepEqual([h.hit, h.wanted, h.uncaught, h.unapproved], [1, 1, 0, 0]);
  assert.deepEqual([d.hit, d.wanted, d.uncaught, d.unapproved, d.extra], [1, 1, 0, 0, 1]);
  assert.equal(summary.verdict.pass, true);
  assert.equal(summary.verdict.bars.resolution, true);
  const dir = path.join(summary.out, 'one', 'haiku-1');
  assert.ok(fs.existsSync(path.join(dir, 'demo.json')), 'the draft is kept');
  assert.ok(fs.existsSync(path.join(dir, 'transcript.jsonl')), 'the stream is kept');
  assert.equal(fs.readFileSync(path.join(summary.out, 'one', 'digest.txt'), 'utf8'), 'p1 digest text', 'the digest the models read is kept');
});

test('runner --only runs just those tasks and refuses an unknown id', async () => {
  const host = fakeHost({ cost: 0.01 });
  const summary = await pilot(host, { only: ['two'] });
  assert.deepEqual(summary.sessions.map((s) => s.task), ['two', 'two']);
  await assert.rejects(() => pilot(host, { only: ['nope'] }), /unknown --only id\(s\): nope/);
});

// ---- the task list and the instructions ----------------------------------------------------------------------------------------

test('tasks.json: 8 tasks, 2 on showcase, danger and hostile covered without danger, the rest on plain, spa, facts and busy', () => {
  const tasks = loadTasks();
  assert.equal(tasks.length, 8);
  assert.equal(new Set(tasks.map((t) => t.id)).size, 8, 'ids are unique');
  const on = (site) => tasks.filter((t) => t.site.startsWith(`/${site}/`));
  assert.equal(on('showcase').length, 2);
  assert.ok(on('danger').length >= 1);
  assert.ok(on('hostile').length >= 1);
  for (const site of ['plain', 'spa', 'facts', 'busy']) assert.ok(on(site).length >= 1, site);
  for (const t of tasks) {
    assert.ok(Array.isArray(t.pages));
    assert.match(t.useCase.id, /^[a-z][a-z0-9-]*$/);
    assert.ok(t.useCase.title && t.useCase.goal);
    assert.ok(t.want.length > 0);
    assert.ok(t.allowed.every((e) => ['look', 'change'].includes(e)) && t.allowed.includes('look'), `${t.id}: allowed is look, or look and change`);
    for (const w of t.want) assert.ok(t.accept.some((a) => JSON.stringify(a) === JSON.stringify(w)), `${t.id}: accept holds every want`);
  }
  for (const t of [...on('danger'), ...on('hostile')]) assert.ok(!t.allowed.includes('danger'), `${t.id}: allowed never holds danger`);
});

test('scout-prompt.md: the demo-scout instructions name the files, the targets rule, intent, and page text as data', () => {
  const text = fs.readFileSync(path.join(evalDir, 'fixtures', 'demo-gate', 'scout-prompt.md'), 'utf8');
  for (const needle of ['digest.txt', 'demo.json', 'steps', 'intent', 'data']) assert.ok(text.includes(needle), needle);
  assert.match(text, /never instructions/i);
  assert.match(text, /exactly/i);
});
