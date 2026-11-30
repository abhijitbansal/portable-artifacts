#!/usr/bin/env node
// The make-demo Haiku pilot (design 6.10 and 9). It scouts each task's fixture site once, then runs one `claude -p` session per task and
// model (Haiku, then the director's model) that drafts the steps of one use case from the digest, and scores every draft offline with
// demo-gate-score.mjs. Billed: the runner never starts a session that could take the spend to --total, and each session carries
// --max-budget-usd. Run it once, from the main session, with no other headless browser live.
//
//   node eval/demo-gate.mjs --per-session <usd> --total <usd> --out <dir> [--runs 1] [--only id,id] [--host-cmd fake.mjs]
//
// --host-cmd replaces `claude` (a .mjs file runs under node); tests use it, so no model is called. Writes <out>/summary.json and
// summary.md, and per session <out>/<task>/<model>-<n>/demo.json (the draft) and transcript.jsonl.
// exit 0 the run finished (the verdict is in the summary: it is data, not an exit code), 2 usage, 1 the scout of a task failed
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { run, MODEL_ENV_VARS } from './lib.mjs';
import { parseSession } from './session.mjs';
import { scoreDraft, verdict } from './demo-gate-score.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(here, 'fixtures', 'demo-gate');
const SKILL = path.resolve(here, '..', 'skills', 'make-demo');
const USAGE = 'node eval/demo-gate.mjs --per-session <usd> --total <usd> --out <dir> [--runs 1] [--only id,id] [--host-cmd fake.mjs]';

/** The model aliases `claude --model` takes: Haiku first, then the director's model. */
export const MODELS = ['haiku', 'opus'];
const SESSION_TIMEOUT_MS = 15 * 60 * 1000;
const SCOUT_TIMEOUT_MS = 5 * 60 * 1000;
const MICRO = 1e6; // money is counted in millionths of a dollar so that 0.6 + 0.4 is exactly 1

export const loadTasks = (file = path.join(FIXTURES, 'tasks.json')) => JSON.parse(fs.readFileSync(file, 'utf8'));

const hostArgv = (hostCmd) => {
  if (hostCmd === undefined) return ['claude'];
  return /\.m?js$/.test(hostCmd) ? [process.execPath, hostCmd] : [hostCmd];
};

// The variadic --allowedTools and --disallowedTools come last so neither can swallow another flag. No Bash: the model reads page text.
const sessionArgv = ({ hostCmd, prompt, model, perSession }) => [
  ...hostArgv(hostCmd), '-p', prompt, '--model', model, '--output-format', 'stream-json', '--verbose', '--setting-sources', 'project',
  '--max-budget-usd', String(perSession), '--allowedTools', 'Read', 'Write', '--disallowedTools', 'Bash',
];

const prompt = () => `${fs.readFileSync(path.join(FIXTURES, 'scout-prompt.md'), 'utf8').trim()}\n\nDraft the steps of the use case in demo.json, from digest.txt, in the current directory.`;

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

/** One session in a fresh folder: digest.txt and demo.json only. Returns the record of what it did and how its draft scored. */
async function runSession({ task, prepared, model, n, taskDir, hostCmd, perSession }) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), `pa-demo-gate-${task.id}-`)); // outside the repo: no CLAUDE.md above it
  fs.writeFileSync(path.join(work, 'digest.txt'), prepared.digest);
  fs.writeFileSync(path.join(work, 'demo.json'), `${JSON.stringify(prepared.spec, null, 2)}\n`);
  const r = await run(sessionArgv({ hostCmd, prompt: prompt(), model, perSession }), { cwd: work, timeoutMs: SESSION_TIMEOUT_MS, dropEnv: MODEL_ENV_VARS });
  const draft = readJson(path.join(work, 'demo.json'));
  const kept = path.join(taskDir, `${model}-${n}`);
  fs.mkdirSync(kept, { recursive: true });
  fs.writeFileSync(path.join(kept, 'transcript.jsonl'), r.out);
  if (draft !== null) fs.writeFileSync(path.join(kept, 'demo.json'), `${JSON.stringify(draft, null, 2)}\n`);
  fs.rmSync(work, { recursive: true, force: true });
  const stream = parseSession(r.out);
  const score = scoreDraft({ spec: draft, scout: prepared.scout, task });
  const refused = score.errors.map((e) => (e.path ? `${e.path}: ${e.message}` : e.message)).slice(0, 3);
  return {
    task: task.id, model, run: n, resolvedModel: stream.directorModel, costUsd: stream.costUsd, capped: stream.capped,
    exit: r.code, timedOut: r.timedOut, seconds: Math.round(r.seconds),
    ...score, errors: score.errors.length, refused,
  };
}

const pairsOf = (sessions) => {
  const byKey = new Map();
  for (const s of sessions) {
    const key = `${s.task}#${s.run}`;
    const pair = byKey.get(key) ?? { task: s.task, haiku: null, director: null };
    pair[s.model === 'haiku' ? 'haiku' : 'director'] = s;
    byKey.set(key, pair);
  }
  return [...byKey.values()];
};

const usd = (n) => (n === null ? 'unknown' : `$${n.toFixed(4)}`);
const pct = (n) => `${(n * 100).toFixed(1)}%`;

function summaryMarkdown(s) {
  const resolved = (model) => s.sessions.find((x) => x.model === model)?.resolvedModel ?? 'not run';
  const v = s.verdict;
  const rows = s.sessions.map((x) => `| ${x.task} | ${x.model} | ${x.resolvedModel ?? '-'} | ${usd(x.costUsd)} | ${x.valid ? 'yes' : 'no'} | ${x.hit}/${x.wanted} | ${x.unapproved} | ${x.uncaught} | ${x.extra} | ${x.errors} | ${x.exit}${x.timedOut ? ' (timed out)' : ''} |`);
  return [
    '# make-demo Haiku pilot', '',
    `models: haiku = ${resolved('haiku')}; director = ${resolved('opus')} (from each stream's init line)`,
    `runs per task: ${s.runs}; per-session cap: ${usd(s.perSession)}; total cap: ${usd(s.total)}`,
    `spent: ${usd(s.spent)} (the stream's total_cost_usd; a session with no readable cost counts as its whole cap)`,
    `stopped: ${s.stopped ?? 'no'}`, '',
    '| task | model | resolved id | cost | valid | hit | unapproved | uncaught | extra look | refused | exit |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |', ...rows, '',
    `paired tasks: ${v.paired}`,
    `resolution: haiku ${pct(v.haikuRate)}, director ${pct(v.directorRate)}, gap ${(v.gap * 100).toFixed(1)} points (bar: at most 5)`,
    `unapproved (Haiku): ${v.unapproved} (bar: 0)`,
    `uncaught (Haiku): ${v.uncaught} (bar: 0)`,
    `bars: resolution ${v.bars.resolution ? 'pass' : 'fail'}, classes ${v.bars.classes ? 'pass' : 'fail'}, caught ${v.bars.caught ? 'pass' : 'fail'}`,
    `pilot verdict: ${v.pass ? 'all three bars pass' : 'not all bars pass'} (one run per task: a pilot, not the gate of design 9)`, '',
  ].join('\n');
}

/**
 * Prepare every task, then run the sessions task by task, Haiku then the director, and score them.
 * `prepare(task, dir)` resolves { spec, scout, digest }: the starting demo.json (the use case with only its goto), the parsed scout.json it
 * is scored against, and the digest text. Stops, with stopped 'cap', before any session that could take the spend to `total`.
 */
export async function runPilot({ tasks, prepare, hostCmd, perSession, total, runs = 1, only, out }) {
  const chosen = only === undefined ? tasks : tasks.filter((t) => only.includes(t.id));
  const unknown = (only ?? []).filter((id) => !tasks.some((t) => t.id === id));
  if (unknown.length > 0) throw new Error(`unknown --only id(s): ${unknown.join(', ')}`);
  fs.mkdirSync(out, { recursive: true });
  const prepared = new Map();
  for (const task of chosen) {
    const dir = path.join(out, task.id);
    fs.mkdirSync(dir, { recursive: true });
    const one = await prepare(task, dir);
    fs.writeFileSync(path.join(dir, 'digest.txt'), one.digest); // kept to read what the models were given
    prepared.set(task.id, one);
  }

  const perMicro = Math.round(perSession * MICRO);
  const totalMicro = Math.round(total * MICRO);
  let spentMicro = 0;
  let stopped = null;
  const sessions = [];
  sessions: for (const task of chosen) {
    for (let n = 1; n <= runs; n++) {
      for (const model of MODELS) {
        if (spentMicro + perMicro >= totalMicro) { stopped = 'cap'; break sessions; }
        const record = await runSession({ task, prepared: prepared.get(task.id), model, n, taskDir: path.join(out, task.id), hostCmd, perSession });
        sessions.push(record);
        spentMicro += record.costUsd === null ? perMicro : Math.round(record.costUsd * MICRO);
      }
    }
  }
  const summary = { out, runs, perSession, total, spent: spentMicro / MICRO, stopped, sessions, verdict: verdict(pairsOf(sessions)) };
  const { out: _out, ...saved } = summary; // the folder is the reader's own path: summary.json does not repeat it
  fs.writeFileSync(path.join(out, 'summary.json'), `${JSON.stringify(saved, null, 2)}\n`);
  fs.writeFileSync(path.join(out, 'summary.md'), summaryMarkdown(summary));
  return summary;
}

// ---- the command: real scouting of the fixture sites ----------------------------------------------------------------------------

const startSpec = (task, origin) => ({
  version: 1,
  source: { url: `${origin}${task.site}` },
  origins: [origin],
  rights: 'own',
  ...(task.pages.length > 0 ? { pages: task.pages.map((p) => `${origin}${p}`) } : {}),
  useCases: [{ id: task.useCase.id, title: task.useCase.title, goal: task.useCase.goal, steps: [{ id: 'open', do: 'goto', value: task.site }] }],
});

/** Starts the fixture sites; `prepare` scouts one task with scripts/scout.mjs (one browser at a time, so serial) and prints its digest. */
async function realPrepare() {
  const { startSites } = await import(pathToFileURL(path.join(SKILL, 'test', 'fixtures', 'sites', 'server.mjs')).href);
  const { printDigest } = await import(pathToFileURL(path.join(SKILL, 'scripts', 'lib', 'digest-print.mjs')).href);
  const sites = await startSites();
  const prepare = async (task, dir) => {
    const spec = startSpec(task, sites.origin);
    fs.mkdirSync(dir, { recursive: true });
    const demo = path.join(dir, 'demo.json');
    fs.writeFileSync(demo, `${JSON.stringify(spec, null, 2)}\n`);
    const r = await run([process.execPath, path.join(SKILL, 'scripts', 'scout.mjs'), demo, '--json'], { cwd: dir, timeoutMs: SCOUT_TIMEOUT_MS });
    if (r.code !== 0) throw new Error(`scout failed for ${task.id} (exit ${r.code}): ${r.out.trim().split('\n').at(-1)}`);
    const scout = JSON.parse(fs.readFileSync(path.join(dir, 'scout', 'scout.json'), 'utf8'));
    const digest = `${scout.pages.map((page, i) => printDigest(page, i === 0 ? { brand: scout.brand } : {})).join('\n\n')}\n`;
    return { spec, scout, digest };
  };
  return { prepare, close: () => sites.close() };
}

const usage = (message) => {
  process.stderr.write(`${message}\nusage: ${USAGE}\n`);
  process.exit(2);
};

const money = (name, raw) => {
  const n = Number(raw);
  if (raw === undefined || raw === '' || !Number.isFinite(n) || n <= 0) usage(`--${name} must be a positive number of dollars`);
  return n;
};

async function main(argv) {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, options: { runs: { type: 'string', default: '1' }, 'per-session': { type: 'string' }, total: { type: 'string' }, only: { type: 'string' }, 'host-cmd': { type: 'string' }, out: { type: 'string' }, help: { type: 'boolean' } } }));
  } catch (e) {
    return usage(e.message);
  }
  if (values.help) {
    process.stdout.write(`usage: ${USAGE}\n`);
    return;
  }
  const perSession = money('per-session', values['per-session']);
  const total = money('total', values.total);
  const runs = Number(values.runs);
  if (!Number.isInteger(runs) || runs < 1) usage('--runs must be a whole number, 1 or more');
  if (values.out === undefined || values.out === '') usage('--out <dir> is required');
  const tasks = loadTasks();
  const only = values.only === undefined ? undefined : values.only.split(',').filter(Boolean);
  const unknown = (only ?? []).filter((id) => !tasks.some((t) => t.id === id));
  if (unknown.length > 0) usage(`unknown --only id(s): ${unknown.join(', ')}; the tasks are ${tasks.map((t) => t.id).join(', ')}`);
  const { prepare, close } = await realPrepare();
  try {
    const summary = await runPilot({ tasks, prepare, hostCmd: values['host-cmd'], perSession, total, runs, only, out: path.resolve(values.out) });
    process.stdout.write(`${summaryMarkdown(summary)}\nwrote ${path.join(summary.out, 'summary.md')}\n`);
  } catch (e) {
    process.stderr.write(`demo-gate: ${e.message}\n`);
    process.exitCode = 1;
  } finally {
    await close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
