#!/usr/bin/env node
// node scripts/import.mjs <cuts.json> [--look <name>] [--json]
// node scripts/import.mjs --scenes <recording> [--json]
// node scripts/import.mjs <import-<n>/film.json> --compare <film.mp4> [--json]
// A draft film over an existing screen recording, by fixed rules and with no model (references/recording.md). The first form reads the cut list, checks it and
// the recording (scripts/lib/recording-check.mjs) before anything is decoded, then writes a NEW import-<n>/ folder beside the cut list: each range re-encoded
// as clip-<k>.mp4, a still per zoom in stills/, the checked cut list as cuts.json, and film.json (scripts/lib/recording-draft.mjs), which make-motion then
// validates (make.mjs film.json --outline --json) so a film it would refuse is never handed on. --look names the film's look (one of the stills looks,
// scripts/lib/schema.mjs; a 9:16 recording takes the six TALL_LOOKS, not midnight or terminal) over the cut list's own `look`, which is then not checked; cuts.json keeps the list as checked. A clip's `to` never passes the length the cut measured at.
// It never overwrites a file and writes only inside that folder. A failure partway leaves the folder it made, says so, and the next run takes import-<n+1>/. --scenes prints times where the picture changes, to
// help name ranges, and writes nothing. --compare writes compare.json beside film.json (a make-explainer spec: a timing sheet, the film, each range as
// recorded) and prints the command that builds the page; it reads the import folder's own cuts.json (the list the import used) and takes the shot times from make-motion's --outline.
// exit 0 written, 1 refused (cut list, recording, subtitle, film or video errors, an ffmpeg failure, a folder git would track), 2 usage or a missing
// make-motion or make-explainer
//
// Imports only built-ins and shared/ up here: ajv loads after preflight has found node_modules.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { UsageError, parseCli, exitUsage } from '../shared/cli.mjs';
import { agentJson, agentText, escapeJsonInvisible } from '../shared/agent-text.mjs';
import { quoteArg } from '../shared/doctor.mjs';
import { preflight } from '../shared/preflight.mjs';
import { exitInternal } from './lib/internal-error.mjs';
import { STILLS_LOOKS } from './lib/schema.mjs'; // plain data: it loads no ajv

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'node scripts/import.mjs <cuts.json> [--look <name>] [--json] | --scenes <recording> [--json] | <import-<n>/film.json> --compare <film.mp4> [--json]';
const OPTIONS = { scenes: { type: 'boolean' }, compare: { type: 'string' }, look: { type: 'string' }, json: { type: 'boolean' } };
const LOOK_ECHO_MAX = 40;
const IMPORT_FOLDER = /^import-(\d+)$/;
const OUTLINE_MAX_BYTES = 8 * 1024 * 1024;
const OUTLINE_TIMEOUT_MS = 60_000;
const MS = 1000; // a clip's length is floored to a millisecond, so its film `out` rounds to no more than the cut holds
const MESSAGE_MAX = 200;
const KB = 1024;
const say = (line) => process.stdout.write(`${line}\n`);
const emit = (body) => say(escapeJsonInvisible(JSON.stringify({ ok: true, ...body })));

// An ffmpeg message can hold what the recording's tags said: the first line, invisible characters written out, capped.
const cleanLine = (message) => agentText(String(message).split('\n')[0], { max: MESSAGE_MAX });
const size = (bytes) => (bytes >= KB * KB ? `${(bytes / (KB * KB)).toFixed(1)} MB` : `${(bytes / KB).toFixed(1)} KB`);

// make-motion's modules and the binaries, found as promo-recap.mjs finds them; a missing ffmpeg or ffprobe is usage (the doctor names the fix).
async function motion(rel) {
  const { siblingDir } = await import('./lib/siblings.mjs');
  return import(pathToFileURL(path.join(siblingDir('make-motion'), rel)).href);
}

async function binaries() {
  const { findFfmpeg, findFfprobe } = await motion('scripts/v2/render.mjs');
  let ffmpeg;
  try {
    ffmpeg = await findFfmpeg();
  } catch (error) {
    throw new UsageError(error.message);
  }
  const ffprobe = findFfprobe({ ffmpeg });
  if (ffprobe === null) throw new UsageError('ffprobe not found: it is needed to check a recording before ffmpeg opens it; install ffmpeg (it brings ffprobe)');
  return { ffmpeg, ffprobe };
}

// ---- import ---------------------------------------------------------------------------------------------------------------------------------------

// The next import-<n>/ (one past the highest beside the cut list) and its stills/ folder. mkdir without recursive: a race is refused, never shared.
// Refused when git would track what that folder will hold (checkCuts checks import-1/ only, before n is known).
async function makeImportFolder(dir) {
  const { Refused } = await import('./lib/demo-out.mjs');
  const { assertContained } = await import('../shared/write-file.mjs');
  assertContained(dir); // a folder reached through a link out of its repository is refused
  const highest = fs.readdirSync(dir).reduce((top, name) => Math.max(top, Number(IMPORT_FOLDER.exec(name)?.[1] ?? 0)), 0);
  const n = highest + 1;
  const out = path.join(dir, `import-${n}`);
  const { gitWouldTrack } = await import('./lib/take-folder.mjs');
  if (gitWouldTrack(dir, ['clip-1.mp4', 'stills/still-1.png', 'film.json'].map((f) => `import-${n}/${f}`))) {
    throw new Refused({ path: 'out', message: `git would track import-${n}/ (your recording's frames); add the line import-*/ to a .gitignore` });
  }
  try {
    fs.mkdirSync(out);
  } catch (error) {
    if (error.code === 'EEXIST') throw new Refused({ path: 'out', message: `import-${n}/ appeared while this import ran; run it again` });
    throw error;
  }
  fs.mkdirSync(path.join(out, 'stills'));
  return { n, out };
}

// A new file of JSON text (invisible characters written out); an existing file is never overwritten.
function writeNew(file, body) {
  fs.writeFileSync(file, `${escapeJsonInvisible(JSON.stringify(body, null, 2))}\n`, { flag: 'wx' });
}

// make-motion's own check of the film as written: a film it would refuse is refused here, naming the file and its first problem.
function refuseUnlessValid(filmFile, makeScript, Refused) {
  const result = runOutline(makeScript, filmFile);
  if (result.outline !== undefined) return;
  throw new Refused({ path: 'film', message: `make-motion refused ${filmFile} as written: ${cleanLine(problemOf(result))}; edit film.json or the cut list` });
}

// Every range into its clip-<k>.mp4 and every zoom into stills/still-<n>.png: the only places the recording is decoded.
async function cutFiles({ cuts, recording, probe }, out, { ffmpeg, ffprobe }) {
  const { cutRange, grabStill } = await import('./lib/recording-ffmpeg.mjs');
  const { RANGE_MIN_SECONDS } = await import('./lib/recording-check.mjs');
  const clips = [];
  for (const [i, range] of cuts.ranges.entries()) {
    const src = `clip-${i + 1}.mp4`;
    const made = await cutRange({ ffmpeg, ffprobe, file: recording, probe, from: range.from, to: range.to, muted: range.muted === true, out: path.join(out, src) });
    if (made.duration < RANGE_MIN_SECONDS) throw new Error(`range ${i + 1} came out ${made.duration.toFixed(2)} s long, under ${RANGE_MIN_SECONDS} s: the recording ends before the range does`);
    const length = Math.min(range.to - range.from, Math.floor(made.duration * MS) / MS); // a range may end up to 0.05 s past the recording's end
    clips.push({ src, from: range.from, to: range.from + length, audio: made.audio, bytes: made.bytes });
  }
  const stills = [];
  for (const [i, zoom] of (cuts.zooms ?? []).entries()) {
    const src = `stills/still-${i + 1}.png`;
    await grabStill({ ffmpeg, file: recording, probe, at: zoom.at, out: path.join(out, src) });
    stills.push({ src, at: zoom.at, box: zoom.box });
  }
  return { clips, stills };
}

async function cuesOf(wordsFile) {
  if (wordsFile === null) return { cues: [], notes: [] };
  const { parseCues } = await import('./lib/recording-words.mjs');
  return parseCues(fs.readFileSync(wordsFile, 'utf8'), path.extname(wordsFile).slice(1).toLowerCase());
}

function printImport(body, json) {
  if (json) return emit(body);
  say(`wrote ${body.file}`);
  say(`folder: ${body.folder}`);
  for (const clip of body.clips) say(`${clip.src}: ${size(clip.bytes)}`);
  say(`shots: ${body.shots}`);
  for (const note of body.notes) say(`note: ${note}`);
  say(`next: ${body.next}`);
  return undefined;
}

async function importCuts(file, { json, makeScript, tools, look }) {
  const { Refused } = await import('./lib/demo-out.mjs');
  const { checkCuts } = await import('./lib/recording-check.mjs');
  const checked = await checkCuts(file, { look });
  const { cues, notes: wordNotes } = await cuesOf(checked.wordsFile); // a bad subtitle file is refused before any folder is made
  const { n, out } = await makeImportFolder(checked.dir);
  writeNew(path.join(out, 'cuts.json'), checked.cuts); // --compare reads this copy, not a file beside the folder that anyone may have changed since
  let made;
  try {
    made = await cutFiles(checked, out, tools);
  } catch (error) {
    if (error instanceof Refused) throw error;
    throw new Refused({ path: 'recording', message: `${cleanLine(error.message)}; import-${n}/ was left as it stands, and the next run takes import-${n + 1}/` });
  }
  const { draftRecordingFilm } = await import('./lib/recording-draft.mjs');
  const drafted = draftRecordingFilm({ cuts: checked.cuts, probe: checked.probe, clips: made.clips, stills: made.stills, cues, look });
  const target = path.join(out, 'film.json');
  writeNew(target, drafted.film);
  refuseUnlessValid(target, makeScript, Refused);
  const next = `node ${quoteArg(makeScript)} ${quoteArg(target)} --json`;
  printImport({ file: target, folder: out, clips: made.clips.map(({ src, bytes }) => ({ src, bytes })), shots: drafted.film.shots.length, notes: [...wordNotes, ...drafted.notes], next }, json);
}

// ---- scenes ---------------------------------------------------------------------------------------------------------------------------------------

async function scenes(file, { json, tools }) {
  const { Refused } = await import('./lib/demo-out.mjs');
  const { recordingFile, readRecording } = await import('./lib/recording-check.mjs');
  const { sceneTimes } = await import('./lib/recording-ffmpeg.mjs');
  const real = recordingFile(process.cwd(), file);
  const probe = await readRecording(real, file);
  let found;
  try {
    found = await sceneTimes({ ffmpeg: tools.ffmpeg, file: real, duration: probe.duration });
  } catch (error) {
    throw new Refused({ path: 'recording', message: cleanLine(error.message) });
  }
  const body = { duration: Number(probe.duration.toFixed(1)), width: probe.width, height: probe.height, codec: probe.codec, sound: probe.audio, times: found.times, more: found.more };
  if (json) return emit(body);
  say(`duration: ${body.duration.toFixed(1)} s`);
  say(`size: ${body.width} x ${body.height} px as shown`);
  say(`codec: ${body.codec}`);
  say(`sound: ${body.sound ? 'yes' : 'no'}`);
  say(`scenes: ${found.times.length === 0 ? 'none' : found.times.join(', ')}`);
  if (found.more) say(`note: more cuts were found than are shown; these are the first ${found.times.length}`);
  return undefined;
}

// ---- compare --------------------------------------------------------------------------------------------------------------------------------------

function readJson(file, field, Refused) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Refused({ path: field, message: `${path.basename(file)} cannot be read as JSON (${error.code ?? error.message})` });
  }
}

// make.mjs <film> --outline --json is validation and a timeline in Node alone, no browser, with a timeout: { outline } when make-motion accepts the film,
// else { status, finding, timedOut } (finding is its first problem, { path, message }, when it printed one).
function runOutline(makeScript, filmFile) {
  const run = spawnSync(process.execPath, [makeScript, filmFile, '--outline', '--json'], { encoding: 'utf8', maxBuffer: OUTLINE_MAX_BYTES, timeout: OUTLINE_TIMEOUT_MS, killSignal: 'SIGKILL' });
  if (run.error?.code === 'ETIMEDOUT') return { status: null, timedOut: true };
  if (run.error) throw run.error;
  let body = null;
  try {
    body = JSON.parse(run.stdout.trim().split('\n').at(-1));
  } catch {
    body = null;
  }
  if (run.status === 0 && Array.isArray(body?.outline)) return { outline: body.outline };
  return { status: run.status, finding: body?.findings?.[0], timedOut: false };
}

function problemOf({ status, finding, timedOut }) {
  if (timedOut) return `it did not finish within ${OUTLINE_TIMEOUT_MS / MS} s`;
  if (finding !== undefined) return `${finding.path ?? 'film'}: ${finding.message}`;
  return `exit ${status ?? 'none'} and no problem printed`;
}

// The shots' times as make-motion draws them.
function outlineOf(makeScript, filmFile, Refused) {
  const result = runOutline(makeScript, filmFile);
  if (result.outline !== undefined) return result.outline;
  const how = result.timedOut ? 'it did not finish in time' : `exit ${result.status ?? 'none'}`;
  throw new Refused({ path: 'film', message: `make-motion could not draw the film's timeline (${how}); run it on ${filmFile} to see why` });
}

async function compare(filmArg, videoArg, { json, makeScript, buildScript }) {
  const { Refused } = await import('./lib/demo-out.mjs');
  const { readCuts } = await import('./lib/recording-check.mjs');
  const { videoRef } = await import('./lib/guide-video.mjs');
  const { compareSpec } = await import('./lib/recording-compare.mjs');
  const refuse = (field, message) => new Refused({ path: field, message });
  let filmFile;
  try {
    filmFile = fs.realpathSync(filmArg);
  } catch {
    throw refuse('film', `${filmArg} cannot be found`);
  }
  const dir = path.dirname(filmFile);
  if (!IMPORT_FOLDER.test(path.basename(dir))) throw refuse('film', `the film sits in ${path.basename(dir)}/, not in an import-<n>/ folder that an import wrote`);
  const film = readJson(filmFile, 'film', Refused);
  const cutsFile = path.join(dir, 'cuts.json');
  if (!fs.existsSync(cutsFile)) throw refuse('cuts', `${cutsFile} not found: the cut list is read from the import folder itself, where the import wrote it`);
  const cuts = readCuts(cutsFile, { checkLook: false }); // the import accepted this list, and --look may have won over its look
  const video = videoRef(dir, videoArg);
  const outline = outlineOf(makeScript, filmFile, Refused);
  const clips = cuts.ranges.map((range, i) => ({ src: `clip-${i + 1}.mp4`, from: range.from, to: range.to }));
  const sizes = {};
  for (const { src } of clips) {
    try {
      sizes[src] = fs.statSync(path.join(dir, src)).size;
    } catch {
      throw refuse('clips', `${src} is missing from ${dir}`);
    }
  }
  const { spec, notes } = compareSpec({ cuts, film, outline, video, clips, sizes });
  const target = path.join(dir, 'compare.json');
  try {
    fs.writeFileSync(target, `${escapeJsonInvisible(JSON.stringify(spec, null, 2))}\n`, { flag: 'wx' });
  } catch (error) {
    if (error.code === 'EEXIST') throw refuse('out', `${target} exists; move it away first, the compare page is never overwritten`);
    throw error;
  }
  const next = `node ${quoteArg(buildScript)} ${quoteArg(target)} --out ${quoteArg(path.join(dir, 'compare.html'))}`;
  if (json) return emit({ file: target, sections: spec.sections.length, notes, next });
  say(`wrote ${target}`);
  say(`sections: ${spec.sections.length}`);
  for (const note of notes) say(`note: ${note}`);
  say(`next: ${next}`);
  return undefined;
}

// ---- command --------------------------------------------------------------------------------------------------------------------------------------

async function main(file, values) {
  const json = values.json === true;
  const { siblingScript } = await import('./lib/siblings.mjs');
  const makeScript = siblingScript('make-motion', 'scripts/make.mjs'); // a missing make-motion is usage, before any recording-*.mjs module imports it
  const buildScript = values.compare === undefined ? null : (await import('./lib/explainer.mjs')).explainerScript('build'); // the page's next command
  const { Refused } = await import('./lib/demo-out.mjs');
  const { stop } = await import('./lib/demo-load.mjs');
  const tools = values.compare === undefined ? await binaries() : null; // found first: the checks probe with ffprobe, and a missing one is usage
  try {
    if (values.scenes) await scenes(file, { json, tools });
    else if (values.compare !== undefined) await compare(file, values.compare, { json, makeScript, buildScript });
    else await importCuts(file, { json, makeScript, tools, look: values.look });
  } catch (error) {
    if (error instanceof Refused) return stop(error.errors, { json, demo: file, skillRoot: SKILL_ROOT });
    throw error;
  }
  return undefined;
}

const argv = process.argv.slice(2);
let json = argv.includes('--json');
try {
  const { values, positionals } = parseCli(argv, OPTIONS, USAGE);
  json = values.json === true;
  if (positionals.length !== 1) throw new UsageError(`expected one file (a cut list, a recording with --scenes, or a film.json with --compare); usage: ${USAGE}`);
  if (values.scenes === true && values.compare !== undefined) throw new UsageError(`--scenes and --compare are two commands; give one; usage: ${USAGE}`);
  if (values.look !== undefined && (values.scenes === true || values.compare !== undefined)) throw new UsageError(`--look draws the film of a cut list; it has no meaning with --scenes or --compare; usage: ${USAGE}`);
  if (values.look !== undefined && !STILLS_LOOKS.includes(values.look)) {
    throw new UsageError(`--look ${agentJson(values.look, { max: LOOK_ECHO_MAX })} is not a look for a recording; use ${STILLS_LOOKS.join(', ')}; usage: ${USAGE}`);
  }
  if (preflight(SKILL_ROOT, { argv })) await main(positionals[0], values);
} catch (e) {
  if (e instanceof UsageError || e?.name === 'SiblingError') exitUsage(e, { json });
  else exitInternal(e, { json });
}
