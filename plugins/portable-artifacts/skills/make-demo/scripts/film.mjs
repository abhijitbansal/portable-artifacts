#!/usr/bin/env node
// node scripts/film.mjs <demo.json> --take take-<n> [--promo [--format 9:16|16:9] [--uses <id>[,<id>]]] [--look <name>] [--out <file>] [--json]
// Writes the draft film, by fixed rules and with no model, from demo.json, scout/scout.json and one take: <demo>/film.json by default. With --promo it
// writes the promo instead (scripts/lib/promo-draft.mjs, references/promo.md): <demo>/promo.json, 9:16 unless --format says 16:9, from one use
// case (the first story's, else the first that has a step with a box on screen) or from the one or two --uses names. --format and --uses without --promo, and a format of another name, are usage.
// --look names the art direction: the film takes the film looks, a 16:9 promo any look, a 9:16 promo six of the stills looks (midnight and terminal have not been drawn tall; scripts/lib/schema.mjs `looksFor`); another name is usage and the message names the list. Without
// it the look is demo.json's, else the one the brief's audience suggests, else the default (studio for a film and a 16:9 promo, keynote at 9:16). It
// refuses a take of another plan (the plan's hash is recomputed from demo.json and scout.json), never overwrites a file (the agent may
// have edited it) and never writes outside the demo folder. It prints the path, the shots, every note, the make-motion command to run and the target line (scripts/lib/length.mjs:
// the brief's length; a one-use-case promo the teaser tier; a promo of two use cases the brief's length, else none; beside an estimate of the draft; also `target` in --json) and then the word notes
// (scripts/lib/word-checks.mjs: a placeholder sentence left in, a super over 7 words, a super that repeats the narration; in --json they end `notes`).
// A film (not a promo) whose cards, the closing card not counted, fill over a tenth of its estimated seconds also gets the note `<n>% of the film has no product on screen; aim for a tenth`.
// exit 0 written, 1 refused (spec, scout, take or plan errors, an --out that is taken or outside the folder), 2 usage or a missing make-motion
//
// Imports only built-ins and shared/ up here: ajv loads after preflight has found node_modules.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UsageError, parseCli, exitUsage } from '../shared/cli.mjs';
import { agentJson, escapeJsonInvisible } from '../shared/agent-text.mjs';
import { quoteArg } from '../shared/doctor.mjs';
import { preflight } from '../shared/preflight.mjs';
import { exitInternal } from './lib/internal-error.mjs';
import { looksFor } from './lib/schema.mjs'; // plain data: it loads no ajv

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'node scripts/film.mjs <demo.json> --take take-<n> [--promo [--format 9:16|16:9] [--uses <id>[,<id>]]] [--look <name>] [--out <file>] [--json]';
const OPTIONS = { take: { type: 'string' }, promo: { type: 'boolean' }, format: { type: 'string' }, uses: { type: 'string' }, look: { type: 'string' }, out: { type: 'string' }, json: { type: 'boolean' } };
const FORMATS = ['9:16', '16:9'];
const LOOK_ECHO_MAX = 40;
const say = (line) => process.stdout.write(`${line}\n`);

// `words` are the word notes (scripts/lib/word-checks.mjs). In --json they join `notes`; as text they print after the target line.
function report({ file, film, notes, words, makeScript, target }) {
  const walks = film.shots.filter((s) => s.show === 'walk').map((s) => ({ id: s.id, steps: s.steps.length }));
  const next = `node ${quoteArg(makeScript)} ${quoteArg(file)} --json`;
  return { file, shots: film.shots.length, walks, notes, next, target, words };
}

function promoReport({ file, film, uses, notes, words, makeScript, target }) {
  const next = `node ${quoteArg(makeScript)} ${quoteArg(file)} --json`;
  return { file, format: film.format, shots: film.shots.length, uses, notes, next, target, words };
}

function printJson({ words, ...body }) {
  say(escapeJsonInvisible(JSON.stringify({ ok: true, ...body, notes: [...body.notes, ...words] })));
}

function printTail(body) {
  for (const note of body.notes) say(`note: ${note}`);
  say(`next: ${body.next}`);
  say(body.target);
  for (const note of body.words) say(`note: ${note}`);
}

function printPromoReport(body, json) {
  if (json) return printJson(body);
  say(`wrote ${body.file}`);
  say(`format: ${body.format}`);
  say(`shots: ${body.shots}`);
  for (const u of body.uses) say(`use ${u.id}: ${u.steps} steps`);
  printTail(body);
  return undefined;
}

function printReport(body, json) {
  if (json) return printJson(body);
  say(`wrote ${body.file}`);
  say(`shots: ${body.shots}`);
  for (const w of body.walks) say(`walk ${w.id}: ${w.steps} steps`);
  printTail(body);
  return undefined;
}

/** The target line of the draft: the film's against the brief's length, a promo's as `promoLength` says (`uses` is the promo's use cases). */
async function targetOf({ film, take, spec, uses }) {
  const { targetLine, stepSecondsOf, promoLength } = await import('./lib/length.mjs');
  const length = uses === undefined ? spec.brief?.length : promoLength(spec.brief?.length, uses.length);
  return targetLine(length, film, { stepSeconds: stepSecondsOf(film, take) });
}

/** The notes on how much of a film (not a promo) is cards: `<n>% of the film has no product on screen; aim for a tenth` when over a tenth, else none. */
async function productNotes({ film, take }) {
  const { productShare, productNote, stepSecondsOf } = await import('./lib/length.mjs');
  const note = productNote(productShare(film, { stepSeconds: stepSecondsOf(film, take) }));
  return note === null ? [] : [note];
}

async function film(file, values) {
  const json = values.json === true;
  const { siblingScript } = await import('./lib/siblings.mjs');
  const makeScript = siblingScript('make-motion', 'scripts/make.mjs'); // a missing make-motion is usage, before anything is read
  const { loadDemo, stop } = await import('./lib/demo-load.mjs');
  const demo = await loadDemo(file, { json, skillRoot: SKILL_ROOT });
  if (demo === null) return undefined;
  const { spec, dir, scout, rows } = demo;
  const { Refused, outPath, besideDemo } = await import('./lib/demo-out.mjs');
  try {
    const { readDemoTake } = await import('./lib/take-read.mjs');
    const take = readDemoTake(dir, values.take);
    const promo = values.promo === true;
    const drafted = promo
      ? (await import('./lib/promo-draft.mjs')).draftPromo({ spec, rows, scout, take }, { format: values.format, uses: values.uses?.split(','), look: values.look })
      : (await import('./lib/film-draft.mjs')).draftFilm({ spec, rows, scout, take }, { look: values.look });
    const target = outPath(dir, values.out, path.join(dir, promo ? 'promo.json' : 'film.json'));
    besideDemo(dir, target); // a shot's `src` is the take folder's name, relative to the folder that holds the file
    fs.writeFileSync(target, `${escapeJsonInvisible(JSON.stringify(drafted.film, null, 2))}\n`, { flag: 'wx' });
    const { wordNotes } = await import('./lib/word-checks.mjs');
    const words = wordNotes({ shots: drafted.film.shots, placeholders: drafted.placeholders });
    const notes = promo ? drafted.notes : [...drafted.notes, ...(await productNotes({ film: drafted.film, take }))];
    const base = { file: target, film: drafted.film, notes, words, makeScript, target: await targetOf({ film: drafted.film, take, spec, uses: drafted.uses }) };
    if (promo) printPromoReport(promoReport({ ...base, uses: drafted.uses }), json);
    else printReport(report(base), json);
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
  if (positionals.length !== 1) throw new UsageError(`expected one demo file; usage: ${USAGE}`);
  if (values.take === undefined) throw new UsageError(`--take take-<n> is required: the take folder beside demo.json; usage: ${USAGE}`);
  for (const name of ['format', 'uses']) {
    if (values[name] !== undefined && values.promo !== true) throw new UsageError(`--${name} needs --promo; usage: ${USAGE}`);
  }
  if (values.format !== undefined && !FORMATS.includes(values.format)) throw new UsageError(`--format is ${FORMATS.join(' or ')}; usage: ${USAGE}`);
  if (values.look !== undefined) {
    const promo = values.promo === true;
    const choices = looksFor({ promo, format: values.format });
    const form = promo ? `a ${values.format ?? FORMATS[0]} promo` : 'a film';
    if (!choices.includes(values.look)) throw new UsageError(`--look ${agentJson(values.look, { max: LOOK_ECHO_MAX })} is not a look for ${form}; use ${choices.join(', ')}; usage: ${USAGE}`);
  }
  if (preflight(SKILL_ROOT, { argv })) await film(positionals[0], values);
} catch (e) {
  if (e instanceof UsageError || e?.name === 'SiblingError') exitUsage(e, { json });
  else exitInternal(e, { json });
}
