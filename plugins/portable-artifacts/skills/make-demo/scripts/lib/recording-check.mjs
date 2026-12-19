// The cut list and the recording, checked before anything decodes (import.mjs). cuts.json is a closed ajv schema; the recording is untrusted input:
// a regular file under a size cap with a clip extension, then make-motion's own probeClip and clipProblem (one video stream, at most one audio stream, an
// accepted container and codec) before ffmpeg opens it. Every number is checked and a bad one is refused with its path, never clamped.
//   checkCuts(cutsFile, { maxBytes, probe }) -> { dir, cuts, recording, probe, wordsFile }; throws Refused ({ path, message } errors)
//   readCuts(file) -> cuts (the schema only), recordingFile(dir, name, maxBytes) -> the real path, readRecording(file, name, probe) -> the probe: the pieces
//   import.mjs also runs alone (--compare reads a cut list again, --scenes checks a recording with no cut list)
// `probe` replaces probeClip (a test gives a long recording without a long file). make-motion's lists and limits are imported, never copied.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import Ajv from 'ajv';
import { formatAjvErrors } from '../../shared/errors.mjs';
import { agentText } from '../../shared/agent-text.mjs';
import { Refused } from './demo-out.mjs';
import { gitWouldTrack } from './take-folder.mjs';
import { siblingDir } from './siblings.mjs';
import { STILLS_LOOKS, TALL_LOOKS } from './schema.mjs'; // plain data: it loads no ajv
import { formatOf } from './recording-draft.mjs'; // pure: no file, no ffmpeg

const motion = (rel) => import(pathToFileURL(path.join(siblingDir('make-motion'), rel)).href);
const { probeClip, clipProblem, isClipSrc, MAX_CLIP_SECONDS, MAX_CLIPS } = await motion('scripts/v2/clips.mjs');

export const RECORDING_MAX_BYTES = 4 * 1024 ** 3;
export const RECORDING_MAX_SECONDS = 600;
export const RANGES_MAX_SECONDS = 180;
export const RANGE_MIN_SECONDS = 1;
export const WORDS_MAX_BYTES = 1024 ** 2;
export const ZOOMS_MAX = 8;
export const ZOOM_EDGE_SECONDS = 1; // a zoom lies this far inside its range, on each side
const END_TOLERANCE = 0.05; // s: a `to` this close past the recording's end is its end (as make-motion's clips)
const ECHO_MAX = 40;
const WORDS_EXTENSIONS = ['.srt', '.vtt'];
const CLIP_LABEL = 'MP4, MOV, M4V, WebM or MKV';
const GIT_MESSAGE = "git would track import-*/ (your recording's frames); add the line import-*/ to a .gitignore";

const text = (max) => ({ type: 'string', minLength: 1, maxLength: max });
const seconds = { type: 'number' };

const CUTS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['recording', 'ranges'],
  properties: {
    recording: { type: 'string', minLength: 1 },
    look: { type: 'string', minLength: 1 },
    format: { enum: ['16:9', '9:16'] },
    title: text(200),
    ranges: {
      type: 'array', minItems: 1, maxItems: MAX_CLIPS,
      items: { type: 'object', additionalProperties: false, required: ['from', 'to'], properties: { from: { type: 'number', minimum: 0 }, to: seconds, title: text(200), muted: { type: 'boolean' } } },
    },
    zooms: {
      type: 'array', maxItems: ZOOMS_MAX,
      items: {
        type: 'object', additionalProperties: false, required: ['at', 'box'],
        properties: { at: seconds, box: { type: 'array', minItems: 4, maxItems: 4, items: { type: 'number' } }, hold: { type: 'number', minimum: 1, maximum: 5 } },
      },
    },
    words: { type: 'string', minLength: 1 },
    end: { type: 'object', additionalProperties: false, required: ['say'], properties: { say: text(200), ask: text(40), mark: text(32) } },
  },
};

const validateSchema = new Ajv({ allErrors: true, strict: true, verbose: true }).compile(CUTS_SCHEMA);
const echo = (value) => agentText(String(value), { max: ECHO_MAX });
const problem = (field, message) => ({ path: field, message });
const refuseAll = (errors) => { if (errors.length > 0) throw new Refused(errors); };

/**
 * The cut list read and checked against the closed schema; throws Refused. `checkLook: false` skips the check of the list's own `look`: `--look` wins over it
 * (import.mjs), and --compare reads a list an import already accepted.
 */
export function readCuts(file, { checkLook = true } = {}) {
  let cuts;
  try {
    cuts = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Refused(problem(path.basename(file), `cannot be read as JSON (${error.code ?? error.message})`));
  }
  if (!validateSchema(cuts)) throw new Refused(formatAjvErrors(validateSchema.errors));
  if (checkLook && cuts.look !== undefined && !STILLS_LOOKS.includes(cuts.look)) {
    throw new Refused(problem('look', `${echo(cuts.look)} is not a look for a recording; use ${STILLS_LOOKS.join(', ')}`));
  }
  return cuts;
}

// The real path of a file the cut list names: it must exist, be a regular file (a folder, or a link to one, is not), have an allowed extension and fit `maxBytes`.
function namedFile(dir, name, field, { extensionOk, extensionLabel, maxBytes }) {
  let real;
  try {
    real = fs.realpathSync(path.resolve(dir, name));
  } catch {
    throw new Refused(problem(field, `${echo(name)} cannot be found`));
  }
  const stat = fs.statSync(real);
  if (!stat.isFile()) throw new Refused(problem(field, `${echo(name)} is not a regular file (a folder, or a link to one, is not a ${field === 'words' ? 'subtitle file' : 'recording'})`));
  if (!extensionOk(real)) throw new Refused(problem(field, `${echo(name)} must be ${extensionLabel} by its extension`));
  if (stat.size > maxBytes) throw new Refused(problem(field, `${echo(name)} is ${stat.size} bytes, over the cap of ${maxBytes} bytes`));
  return real;
}

// The recording as make-motion reads it (throws for what a clip may not be), and the shape a film must follow.
export async function readRecording(file, name, probe = probeClip) {
  const probed = await probe({ file });
  const why = clipProblem(probed);
  if (why !== null) throw new Refused(problem('recording', `${echo(name)} ${why}`));
  if (probed.duration > RECORDING_MAX_SECONDS) throw new Refused(problem('recording', `${echo(name)} is ${probed.duration.toFixed(1)} s long; at most ${RECORDING_MAX_SECONDS} s`));
  return probed;
}

function formatProblem(format, probed) {
  const wide = probed.width > probed.height;
  if (format === '9:16' && wide) return problem('format', 'make-motion crops a wide clip to a tall slice; use 16:9 for a landscape recording');
  if (format === '16:9' && !wide) return problem('format', 'make-motion crops a tall clip to a wide slice; use 9:16 for a portrait recording');
  return null;
}

// One problem at most per range: each in order, no overlap, 1 to MAX_CLIP_SECONDS long, inside the recording; then the total.
function rangeProblems(ranges, duration) {
  const errors = [];
  let end = 0;
  ranges.forEach(({ from, to }, k) => {
    const at = `ranges[${k}]`;
    const length = to - from;
    if (from < end) errors.push(problem(`${at}.from`, `starts at ${from} s, before the previous range ends (${end} s); ranges are in order and do not overlap`));
    else if (length < RANGE_MIN_SECONDS) errors.push(problem(`${at}.to`, `ends at ${to} s, ${from} s in: a range lasts at least ${RANGE_MIN_SECONDS} s and ends after it starts`));
    else if (length > MAX_CLIP_SECONDS) errors.push(problem(`${at}.to`, `lasts ${length} s; a range lasts at most ${MAX_CLIP_SECONDS} s`));
    else if (to > duration + END_TOLERANCE) errors.push(problem(`${at}.to`, `ends at ${to} s, past the recording's end (${duration.toFixed(1)} s)`));
    end = Math.max(end, to);
  });
  const total = ranges.reduce((sum, r) => sum + (r.to - r.from), 0);
  if (errors.length === 0 && total > RANGES_MAX_SECONDS) errors.push(problem('ranges', `the ranges total ${total} s; at most ${RANGES_MAX_SECONDS} s in all`));
  return errors;
}

// A zoom: its `at` inside a range with ZOOM_EDGE_SECONDS on each side and as far from any other zoom (the clip between two zooms is a shot, and a shot
// lasts at least 1 s), its box inside the picture as shown (probeClip has swapped a turned file's sides).
function zoomProblems(zooms, ranges, { width, height }) {
  const errors = [];
  zooms.forEach(({ at, box }, k) => {
    if (!ranges.some((r) => at >= r.from + ZOOM_EDGE_SECONDS && at <= r.to - ZOOM_EDGE_SECONDS)) {
      errors.push(problem(`zooms[${k}].at`, `${at} s is not inside a range with ${ZOOM_EDGE_SECONDS} s to spare on each side`));
      return;
    }
    if (zooms.some((other, j) => j < k && Math.abs(other.at - at) < ZOOM_EDGE_SECONDS)) {
      errors.push(problem(`zooms[${k}].at`, `${at} s is under ${ZOOM_EDGE_SECONDS} s from another zoom; zooms stand at least ${ZOOM_EDGE_SECONDS} s apart`));
      return;
    }
    const [x, y, w, h] = box;
    if (!(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= width && y + h <= height)) {
      errors.push(problem(`zooms[${k}].box`, `[${box.join(', ')}] is not a box inside the picture as shown (${width} x ${height} px)`));
    }
  });
  return errors;
}

// A 9:16 recording takes the six looks a 9:16 promo takes: midnight and terminal have not been drawn tall. The look in force is `--look`, else the list's.
function tallLookProblem(look, format) {
  if (format !== '9:16' || look === undefined || TALL_LOOKS.includes(look)) return null;
  return problem('look', `${echo(look)} is not a look for a 9:16 recording; use ${TALL_LOOKS.join(', ')}`);
}

/** The real path of a recording: a regular file with a clip extension, under `maxBytes`; nothing is decoded. */
export const recordingFile = (dir, name, maxBytes = RECORDING_MAX_BYTES) => namedFile(dir, name, 'recording', { extensionOk: isClipSrc, extensionLabel: CLIP_LABEL, maxBytes });

/** Reads and checks the cut list and the recording it names; see the header. `look` is `--look`: it wins over the list's own, which is then not checked. */
export async function checkCuts(cutsFile, { maxBytes = RECORDING_MAX_BYTES, probe = probeClip, look } = {}) {
  const file = path.resolve(cutsFile);
  const cuts = readCuts(file, { checkLook: look === undefined });
  const dir = fs.realpathSync(path.dirname(file));
  const recording = recordingFile(dir, cuts.recording, maxBytes);
  const wordsFile = cuts.words === undefined ? null
    : namedFile(dir, cuts.words, 'words', { extensionOk: (f) => WORDS_EXTENSIONS.includes(path.extname(f).toLowerCase()), extensionLabel: 'a .srt or .vtt file', maxBytes: WORDS_MAX_BYTES });
  const probed = await readRecording(recording, cuts.recording, probe);
  refuseAll([formatProblem(cuts.format, probed), tallLookProblem(look ?? cuts.look, formatOf(cuts, probed))].filter(Boolean));
  refuseAll(rangeProblems(cuts.ranges, probed.duration));
  refuseAll(zoomProblems(cuts.zooms ?? [], cuts.ranges, probed));
  if (gitWouldTrack(dir, ['import-1/clip-1.mp4', 'import-1/film.json'])) throw new Refused(problem('out', GIT_MESSAGE));
  return { dir, cuts, recording, probe: probed, wordsFile };
}
