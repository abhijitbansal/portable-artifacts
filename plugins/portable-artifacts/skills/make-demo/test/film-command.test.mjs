// scripts/film.mjs as a command, on a real demo folder made by the fixture take (one headless browser, closed before any command runs).
// The written film is checked by make-motion itself: `make.mjs <film> --outline --json` validates the film and builds its timeline with no
// browser (--no-render would still open one for the review sheets).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startSites } from './fixtures/sites/server.mjs';
import { launchBrowser, liveBrowsers } from '../scripts/lib/browser.mjs';
import { recordDemoFolder } from './helpers/fixture-take.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILM = path.join(SKILL, 'scripts', 'film.mjs');
const MAKE = path.join(SKILL, '..', 'make-motion', 'scripts', 'make.mjs');
const T = { timeout: 300000 };
const WAIT_MS = 15000;
const EXTRA = {
  brand: { name: 'Harbor', accent: '#1f6feb' },
  opening: { hook: 'Every project, on one *board*.', facts: [{ text: 'Five steps', value: 5, from: 'user' }] },
  ending: { ask: 'harbor.example/board' },
};

let work;
let demo;
let sites;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function quiet() {
  for (let waited = 0; liveBrowsers().length > 0 && waited < WAIT_MS; waited += 100) await sleep(100);
  assert.deepEqual(liveBrowsers(), [], 'a headless browser is still running');
}

const run = (file, args) => new Promise((resolve) => {
  const child = spawn(process.execPath, [file, ...args], { cwd: os.tmpdir() });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('close', (code) => resolve({ code, stdout, stderr }));
});

const copyOf = (name) => {
  const dir = path.join(work, name);
  fs.cpSync(demo.dir, dir, { recursive: true });
  fs.rmSync(path.join(dir, 'film.json'), { force: true });
  fs.rmSync(path.join(dir, 'promo.json'), { force: true });
  return dir;
};

before(async () => {
  assert.deepEqual(liveBrowsers(), [], 'another headless browser is running: wait for it, never run two');
  work = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-film-cmd-'));
  sites = await startSites();
  const browser = await launchBrowser();
  try {
    const dir = path.join(work, 'demo');
    demo = { ...(await recordDemoFolder({ browser, sites, dir, extra: EXTRA })), dir };
  } finally {
    await browser.close();
  }
  await quiet();
});
after(async () => {
  await sites?.close();
  if (work) fs.rmSync(work, { recursive: true, force: true });
});

test('a take of the approved plan: exit 0, film.json beside demo.json, the shots, the notes and the next command printed', T, async () => {
  const r = await run(FILM, [demo.file, '--take', 'take-1']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const file = path.join(demo.dir, 'film.json');
  assert.ok(r.stdout.includes(`wrote ${file}`), r.stdout);
  assert.match(r.stdout, /shots: 3/);
  assert.match(r.stdout, /walk uc-walk: 5 steps/);
  assert.ok(r.stdout.includes(`next: node ${MAKE} ${file} --json`), r.stdout);
  assert.doesNotMatch(r.stdout, /notice:/, 'no notice');
  assert.match(r.stdout, /note: look "studio" is experimental/);
  assert.match(r.stdout, /^no length chosen; drafted about \d+ s \(an estimate: make\.mjs --outline gives the real length\)$/m, 'the demo has no brief.length: the target line says so');
  const film = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(film.shots.map((s) => s.id), ['fact-1', 'uc-walk', 'close'], 'the hook rides the walk as a super; the fact has no step, so it stays a card');
  assert.equal(film.accent, '#1f6feb');
  const walk = film.shots[1];
  assert.deepEqual(walk.supers, [{ text: 'Every project, on one board.', step: walk.steps[0].id, place: 'lower' }]);
  assert.equal(walk.src, 'take-1');
  assert.deepEqual(walk.spot, [{ step: 'hover' }], 'the last step with a box is a click, so the hover gets the spot');
  assert.equal(walk.lift, undefined);
});

// The word notes (scripts/lib/word-checks.mjs): the fixture demo has no brief.lines, so every sentence of its walk is a placeholder, and they make one note for the shot.
test('the word notes come after the target line, one per shot, and end `notes` in --json', T, async () => {
  const placeholders = ['note: shots[1].say: 5 placeholder sentences: write them for the viewer'];
  const dir = copyOf('words');
  const demoFile = path.join(dir, 'demo.json');
  const text = await run(FILM, [demoFile, '--take', 'take-1']);
  assert.equal(text.code, 0, text.stdout + text.stderr);
  const lines = text.stdout.trimEnd().split('\n');
  assert.deepEqual(lines.slice(-placeholders.length), placeholders, text.stdout);
  assert.match(lines.at(-placeholders.length - 1), /^no length chosen; /, 'the target line comes just before the word notes');
  const json = await run(FILM, [demoFile, '--take', 'take-1', '--out', path.join(dir, 'film-again.json'), '--json']);
  assert.equal(json.code, 0, json.stdout + json.stderr);
  const { notes } = JSON.parse(json.stdout);
  assert.deepEqual(notes.slice(-placeholders.length), placeholders.map((n) => n.slice('note: '.length)));
});

// make-motion's own validation of the written film: `--outline` validates the spec (the take folder and its frames included) and builds the
// timeline in Node alone. (`--no-render` would still open a browser session for the review sheets.)
test('make-motion accepts the written film, and refuses the same film with a sentence missing', T, async () => {
  const file = path.join(demo.dir, 'film.json');
  const ok = await run(MAKE, [file, '--outline', '--json']);
  assert.equal(ok.code, 0, ok.stdout + ok.stderr);
  assert.equal(JSON.parse(ok.stdout).ok, true, ok.stdout);
  const film = JSON.parse(fs.readFileSync(file, 'utf8'));
  const walk = film.shots.find((s) => s.show === 'walk');
  walk.say = walk.say.replace(/ [^.]*\.$/, '');
  const broken = path.join(demo.dir, 'broken.json');
  fs.writeFileSync(broken, JSON.stringify(film));
  const bad = await run(MAKE, [broken, '--outline', '--json']);
  assert.equal(bad.code, 1, 'the check is real: a film with fewer sentences than steps is refused');
  assert.match(bad.stdout, /sentences/);
});

test('a demo with no opening gives a film that starts on the walk shot, and make-motion accepts it', T, async () => {
  const dir = copyOf('no-opening');
  const file = path.join(dir, 'demo.json');
  const { opening, ...rest } = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify(rest));
  const r = await run(FILM, [file, '--take', 'take-1']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const film = JSON.parse(fs.readFileSync(path.join(dir, 'film.json'), 'utf8'));
  assert.equal(film.shots[0].id, 'uc-walk');
  assert.equal(film.shots[0].cut, undefined);
  const made = await run(MAKE, [path.join(dir, 'film.json'), '--outline', '--json']);
  assert.equal(made.code, 0, made.stdout + made.stderr);
});

test('a second run without --out exits 1 and leaves the first file as it was', T, async () => {
  const file = path.join(demo.dir, 'film.json');
  const before = fs.readFileSync(file);
  const r = await run(FILM, [demo.file, '--take', 'take-1']);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /film\.json exists; pass --out with a new name/);
  assert.deepEqual(fs.readFileSync(file), before);
  const second = await run(FILM, [demo.file, '--take', 'take-1', '--out', path.join(demo.dir, 'film-2.json')]);
  assert.equal(second.code, 0, second.stdout + second.stderr);
  assert.ok(fs.existsSync(path.join(demo.dir, 'film-2.json')));
});

test('--out outside the demo folder, or not .json, exits 1 and writes nothing', T, async () => {
  const outside = path.join(work, 'elsewhere.json');
  const r = await run(FILM, [demo.file, '--take', 'take-1', '--out', outside]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.ok(!fs.existsSync(outside));
  const text = await run(FILM, [demo.file, '--take', 'take-1', '--out', path.join(demo.dir, 'film.txt')]);
  assert.equal(text.code, 1);
  assert.ok(!fs.existsSync(path.join(demo.dir, 'film.txt')));
  fs.mkdirSync(path.join(demo.dir, 'sub'));
  const sub = await run(FILM, [demo.file, '--take', 'take-1', '--out', path.join(demo.dir, 'sub', 'film.json')]);
  assert.equal(sub.code, 1, 'the walk shot\'s src is relative to the film\'s own folder, so it sits beside demo.json');
  assert.match(sub.stdout, /pass --out with a name there/);
  assert.ok(!fs.existsSync(path.join(demo.dir, 'sub', 'film.json')));
});

test('a demo.json whose brand changed after the take exits 1 and names the command to plan again; an edited opening is accepted', T, async () => {
  const dir = copyOf('brand-changed');
  const file = path.join(dir, 'demo.json');
  const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, JSON.stringify({ ...spec, brand: { ...spec.brand, accent: '#ff0000' } }));
  const r = await run(FILM, [file, '--take', 'take-1', '--json']);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  const body = JSON.parse(r.stdout);
  assert.equal(body.ok, false);
  assert.ok(body.errors.some((e) => e.path === 'take.planKey' && /another plan/.test(e.message)));
  assert.ok(body.errors.some((e) => /to plan again: node .*make\.mjs.* --json$/.test(e.message)), 'the command to plan again');
  assert.ok(!fs.existsSync(path.join(dir, 'film.json')));
  const moved = JSON.parse(JSON.stringify(spec));
  moved.useCases[0].steps[1].target.name = 'Another tab';
  fs.writeFileSync(file, JSON.stringify(moved));
  const stepChanged = await run(FILM, [file, '--take', 'take-1']);
  assert.equal(stepChanged.code, 1, 'a changed step makes another plan (or a scout that no longer finds it)');
  assert.ok(!fs.existsSync(path.join(dir, 'film.json')));
  fs.writeFileSync(file, JSON.stringify({ ...spec, opening: { hook: 'A new hook' }, look: 'desk' }));
  const ok = await run(FILM, [file, '--take', 'take-1']);
  assert.equal(ok.code, 0, ok.stdout + ok.stderr);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'film.json'), 'utf8')).shots[0].say, 'A new hook');
});

test('a signed-in take prints no notice; a missing take, a missing --take and a bad name are refused', T, async () => {
  const dir = copyOf('signed');
  const takeFile = path.join(dir, 'take-1', 'take.json');
  fs.writeFileSync(takeFile, JSON.stringify({ ...JSON.parse(fs.readFileSync(takeFile, 'utf8')), signedIn: true }));
  const signed = await run(FILM, [path.join(dir, 'demo.json'), '--take', 'take-1']);
  assert.equal(signed.code, 0, signed.stdout + signed.stderr);
  assert.doesNotMatch(signed.stdout, /notice:|do not open/);
  const json = await run(FILM, [path.join(dir, 'demo.json'), '--take', 'take-1', '--json', '--out', path.join(dir, 'again.json')]);
  assert.equal('notice' in JSON.parse(json.stdout), false);
  const none = await run(FILM, [demo.file]);
  assert.equal(none.code, 2);
  assert.match(none.stderr, /--take/);
  const missing = await run(FILM, [demo.file, '--take', 'take-9', '--out', path.join(demo.dir, 'x.json')]);
  assert.equal(missing.code, 1);
  const bad = await run(FILM, [demo.file, '--take', '../take-1', '--out', path.join(demo.dir, 'y.json')]);
  assert.equal(bad.code, 1);
  const help = await run(FILM, ['--help']);
  assert.equal(help.code, 0);
  assert.match(help.stdout, /usage: node scripts\/film\.mjs <demo\.json> --take take-<n> \[--promo \[--format 9:16\|16:9\] \[--uses <id>\[,<id>\]\]\] \[--look <name>\] \[--out <file>\] \[--json\]/);
});

// ---- --look: the film's art direction (references/walkthrough.md, promo.md) ----------------------------------------------------

test('--look: a film in desk, a 9:16 promo in ledger and a 16:9 promo in desk are drafted in that look and make-motion accepts them; a name the form does not take exits 2', T, async () => {
  const film = path.join(demo.dir, 'film-desk.json');
  const f = await run(FILM, [demo.file, '--take', 'take-1', '--look', 'desk', '--out', film]);
  assert.equal(f.code, 0, f.stdout + f.stderr);
  assert.equal(JSON.parse(fs.readFileSync(film, 'utf8')).look, 'desk');
  const stills = path.join(demo.dir, 'promo-ledger.json');
  const s = await run(FILM, [demo.file, '--take', 'take-1', '--promo', '--look', 'ledger', '--out', stills]);
  assert.equal(s.code, 0, s.stdout + s.stderr);
  assert.equal(JSON.parse(fs.readFileSync(stills, 'utf8')).look, 'ledger');
  const ok = await run(MAKE, [stills, '--outline', '--json']);
  assert.equal(ok.code, 0, ok.stdout + ok.stderr);
  const wide = path.join(demo.dir, 'promo-wide-desk.json');
  const w = await run(FILM, [demo.file, '--take', 'take-1', '--promo', '--format', '16:9', '--look', 'desk', '--out', wide]);
  assert.equal(w.code, 0, w.stdout + w.stderr);
  assert.equal(JSON.parse(fs.readFileSync(wide, 'utf8')).look, 'desk');
  const refused = await run(FILM, [demo.file, '--take', 'take-1', '--look', 'ledger', '--out', path.join(demo.dir, 'never.json')]);
  assert.equal(refused.code, 2, 'ledger draws no walk: a film does not take it');
  assert.ok(!fs.existsSync(path.join(demo.dir, 'never.json')));
});

// ---- --promo: the same command, the promo by rule (references/promo.md) --------------------------------------------------------

const outline = (file) => run(MAKE, [file, '--outline', '--json']);
const stepsOf = (promo) => promo.shots.filter((s) => s.show === 'screen').length;

test('--promo: exit 0, promo.json beside demo.json, the format, shots, steps per use case and the next command printed; make-motion accepts it', T, async () => {
  const r = await run(FILM, [demo.file, '--take', 'take-1', '--promo']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const file = path.join(demo.dir, 'promo.json');
  const promo = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(r.stdout.includes(`wrote ${file}`), r.stdout);
  assert.match(r.stdout, /format: 9:16/);
  assert.ok(r.stdout.includes(`shots: ${promo.shots.length}`), r.stdout);
  assert.ok(r.stdout.includes(`use walk: ${stepsOf(promo)} steps`), r.stdout);
  assert.match(r.stdout, /note: the opening's facts are left out of the promo/);
  assert.ok(r.stdout.includes(`next: node ${MAKE} ${file} --json`), r.stdout);
  assert.match(r.stdout, /^target teaser 20 to 30 s; drafted about \d+ s \(an estimate: make\.mjs --outline gives the real length\)( — (over|under))?$/m, 'a promo is measured against the teaser tier');
  assert.doesNotMatch(r.stdout, /notice:/, 'signed out: no notice');
  assert.equal(promo.format, '9:16');
  assert.ok(stepsOf(promo) >= 2, 'the fixture take gives a few boxed steps');
  assert.deepEqual(promo.music, { bed: 'pulse' });
  const ok = await outline(file);
  assert.equal(ok.code, 0, ok.stdout + ok.stderr);
  assert.equal(JSON.parse(ok.stdout).ok, true, ok.stdout);
});

test('--promo --format 16:9 --out: a wide promo under a new name, accepted by make-motion; --json prints the same facts', T, async () => {
  const out = path.join(demo.dir, 'promo-wide.json');
  const r = await run(FILM, [demo.file, '--take', 'take-1', '--promo', '--format', '16:9', '--out', out, '--json']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const body = JSON.parse(r.stdout);
  const promo = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.equal(promo.format, '16:9');
  assert.equal(promo.look, 'studio', 'the demo names no look, so the wide promo is the studio promo');
  const walk = promo.shots.find((s) => s.show === 'walk');
  assert.ok(walk, 'the studio promo plays walk clips');
  assert.deepEqual({ ok: body.ok, file: body.file, format: body.format, shots: body.shots }, { ok: true, file: out, format: '16:9', shots: promo.shots.length });
  assert.deepEqual(body.uses, [{ id: 'walk', steps: 2 }]);
  assert.equal(walk.steps.length, 2);
  assert.ok(Array.isArray(body.notes));
  assert.match(body.target, /^target teaser 20 to 30 s; drafted about \d+ s \(an estimate: /);
  assert.equal(body.next, `node ${MAKE} ${out} --json`);
  assert.equal('notice' in body, false);
  const ok = await outline(out);
  assert.equal(ok.code, 0, ok.stdout + ok.stderr);
});

test('--promo: a second run exits 1 and leaves the first promo.json as it was', T, async () => {
  const file = path.join(demo.dir, 'promo.json');
  const before = fs.readFileSync(file);
  const r = await run(FILM, [demo.file, '--take', 'take-1', '--promo']);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /promo\.json exists; pass --out with a new name/);
  assert.deepEqual(fs.readFileSync(file), before);
});

test('--format other than 9:16 or 16:9, and --format or --uses without --promo, exit 2 and write nothing', T, async () => {
  const dir = copyOf('promo-usage');
  const demoFile = path.join(dir, 'demo.json');
  const bad = await run(FILM, [demoFile, '--take', 'take-1', '--promo', '--format', '4:5']);
  assert.equal(bad.code, 2, bad.stdout + bad.stderr);
  assert.match(bad.stderr, /9:16/);
  const noPromoFormat = await run(FILM, [demoFile, '--take', 'take-1', '--format', '9:16']);
  assert.equal(noPromoFormat.code, 2);
  assert.match(noPromoFormat.stderr, /--promo/);
  const noPromoUses = await run(FILM, [demoFile, '--take', 'take-1', '--uses', 'walk']);
  assert.equal(noPromoUses.code, 2);
  assert.match(noPromoUses.stderr, /--promo/);
  for (const name of ['promo.json', 'film.json']) assert.ok(!fs.existsSync(path.join(dir, name)), `${name} was not written`);
});

test('--uses naming an unknown use case or three use cases exits 1 with the ids the demo has, and writes nothing', T, async () => {
  const dir = copyOf('promo-uses');
  const demoFile = path.join(dir, 'demo.json');
  const unknown = await run(FILM, [demoFile, '--take', 'take-1', '--promo', '--uses', 'zz']);
  assert.equal(unknown.code, 1, unknown.stdout + unknown.stderr);
  assert.match(unknown.stdout, /use case "zz" is not in this demo; this demo's use cases are: walk/);
  const three = await run(FILM, [demoFile, '--take', 'take-1', '--promo', '--uses', 'walk,b,c', '--json']);
  assert.equal(three.code, 1);
  assert.ok(JSON.parse(three.stdout).errors.some((e) => e.path === 'uses' && /walk/.test(e.message)));
  const named = await run(FILM, [demoFile, '--take', 'take-1', '--promo', '--uses', 'walk']);
  assert.equal(named.code, 0, named.stdout + named.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'promo.json')));
});

test('--promo on a signed-in take prints no notice, in the text or in --json', T, async () => {
  const dir = copyOf('promo-signed');
  const takeFile = path.join(dir, 'take-1', 'take.json');
  fs.writeFileSync(takeFile, JSON.stringify({ ...JSON.parse(fs.readFileSync(takeFile, 'utf8')), signedIn: true }));
  const signed = await run(FILM, [path.join(dir, 'demo.json'), '--take', 'take-1', '--promo']);
  assert.equal(signed.code, 0, signed.stdout + signed.stderr);
  assert.doesNotMatch(signed.stdout, /notice:|do not open/);
  const json = await run(FILM, [path.join(dir, 'demo.json'), '--take', 'take-1', '--promo', '--json', '--out', path.join(dir, 'again.json')]);
  assert.equal('notice' in JSON.parse(json.stdout), false);
});

test('--promo: a frame that is a link out of the demo folder is written, and make-motion refuses that shot\'s src', T, async () => {
  const dir = copyOf('promo-link');
  const r = await run(FILM, [path.join(dir, 'demo.json'), '--take', 'take-1', '--promo']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const file = path.join(dir, 'promo.json');
  const promo = JSON.parse(fs.readFileSync(file, 'utf8'));
  const index = promo.shots.findIndex((s) => s.show === 'screen');
  const frame = path.join(dir, promo.shots[index].src);
  const outside = path.join(work, 'outside-frame.png');
  fs.copyFileSync(frame, outside);
  fs.rmSync(frame);
  fs.symlinkSync(outside, frame);
  const bad = await outline(file);
  assert.equal(bad.code, 1, 'make-motion refuses a link out of the folder: ' + bad.stdout + bad.stderr);
  assert.ok(bad.stdout.includes(`shots[${index}].src`), bad.stdout);
});
