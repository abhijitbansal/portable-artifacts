// A take folder read for the film: only what the draft needs from take.json (the ids, verbs, boxes, frame numbers and text sizes of the finished steps, the
// viewport, whether it was signed in, which plan it was of, where it stopped, which use cases it skipped and why). Nothing else is read; make-motion's own readTake checks the frames at render.
// A take folder that links out of the demo folder, a take.json over 8 MiB (refused by size, before it is read) or one that is not what
// take.md says is refused with { path, message }.
import fs from 'node:fs';
import path from 'node:path';
import { agentJson, agentText } from '../../shared/agent-text.mjs';
import { ID_PATTERN, VERBS } from './schema.mjs';
import { Refused, isInside } from './demo-out.mjs';

const NAME = /^take-[0-9]{1,4}$/;
const ID = new RegExp(ID_PATTERN);
const FRAME = /^[0-9a-f]{16}\.(jpg|png)$/;
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_STEPS = 200;
const ECHO_MAX = 40;
const VIEWPORT_WIDTH = [320, 1920];
const VIEWPORT_HEIGHT = [320, 1200];
const BOX_SIZE_MAX = 16384;
const BOX_POS_MAX = 16384;
const TEXT_PX_MAX = 4096;

const refuse = (field, message) => new Refused({ path: `take.${field}`, message });

function realFolder(demoDir, name) {
  if (typeof name !== 'string' || !NAME.test(name)) throw refuse('name', `${agentJson(name, { max: ECHO_MAX })} is not a take folder name such as take-1`);
  const root = fs.realpathSync(demoDir);
  let dir;
  try {
    dir = fs.realpathSync(path.join(demoDir, name));
  } catch {
    throw refuse('name', `${name} is not a folder in ${demoDir}`);
  }
  if (!isInside(root, dir) || dir === root || !fs.statSync(dir).isDirectory()) throw refuse('name', `${name} is not a folder inside the demo folder`);
  return { root, dir };
}

function readTakeJson({ root, dir }) {
  let file;
  try {
    file = fs.realpathSync(path.join(dir, 'take.json'));
  } catch {
    throw refuse('json', 'take.json is missing');
  }
  if (!isInside(root, file)) throw refuse('json', 'take.json is a link out of the demo folder');
  const stat = fs.statSync(file);
  if (!stat.isFile()) throw refuse('json', 'take.json is not a regular file');
  if (stat.size > MAX_BYTES) throw refuse('json', `take.json is ${stat.size} bytes; the limit is ${MAX_BYTES}`);
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw refuse('json', 'take.json is not valid JSON');
  }
}

function framesOf(raw) {
  if (!Array.isArray(raw)) throw refuse('frames', 'is not a list of frame names');
  raw.forEach((name, i) => {
    if (typeof name !== 'string' || !FRAME.test(name)) throw refuse(`frames[${i}]`, `${agentJson(name, { max: ECHO_MAX })} is not a frame name (16 hex characters, then .jpg or .png)`);
  });
  return raw;
}

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

function viewportOf(raw) {
  if (raw === null || typeof raw !== 'object') throw refuse('viewport', `${agentJson(raw, { max: ECHO_MAX })} is not a viewport object`);
  const side = (key, [min, max]) => {
    const v = raw[key];
    if (!Number.isInteger(v) || v < min || v > max) throw refuse(`viewport.${key}`, `${agentJson(v, { max: ECHO_MAX })} is not an integer from ${min} to ${max}`);
    return v;
  };
  return { width: side('width', VIEWPORT_WIDTH), height: side('height', VIEWPORT_HEIGHT) };
}

function boxOf(raw, where) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'object') throw refuse(where, `${agentJson(raw, { max: ECHO_MAX })} is not a box object or null`);
  const part = (key, lo, hi, isSize) => {
    const v = raw[key];
    if (!isNumber(v) || (isSize ? v <= 0 : v < lo) || v > hi) throw refuse(`${where}.${key}`, `${agentJson(v, { max: ECHO_MAX })} is not a number ${isSize ? 'above 0' : `from ${lo}`} to ${hi}`);
    return v;
  };
  return { x: part('x', -BOX_POS_MAX, BOX_POS_MAX), y: part('y', -BOX_POS_MAX, BOX_POS_MAX), width: part('width', 0, BOX_SIZE_MAX, true), height: part('height', 0, BOX_SIZE_MAX, true) };
}

function textPxOf(raw, where) {
  if (raw === null || raw === undefined) return null;
  if (!isNumber(raw) || raw <= 0 || raw > TEXT_PX_MAX) throw refuse(where, `${agentJson(raw, { max: ECHO_MAX })} is not a number above 0 and at most ${TEXT_PX_MAX}`);
  return raw;
}

// A film frame number: 0 (before the first picture, as a page load starts) to the frame count. Frame k is the picture frames[k - 1].
function frameNumberOf(raw, field, i, frameCount) {
  const v = raw[field];
  if (!Number.isInteger(v) || v < 0 || v > frameCount) throw refuse(`steps[${i}].${field}`, `${agentJson(v, { max: ECHO_MAX })} is not a frame number from 0 to the ${frameCount} frames`);
  return v;
}

function boxMovedOf(raw, i) {
  if (raw === undefined) return false;
  if (typeof raw !== 'boolean') throw refuse(`steps[${i}].boxMoved`, `${agentJson(raw, { max: ECHO_MAX })} is not true or false`);
  return raw;
}

const stepOf = (frameCount) => (raw, i) => {
  if (raw === null || typeof raw !== 'object') throw refuse(`steps[${i}]`, 'is not an object');
  if (typeof raw.id !== 'string' || !ID.test(raw.id)) throw refuse(`steps[${i}].id`, `${agentJson(raw.id, { max: ECHO_MAX })} is not a step id`);
  if (!VERBS.includes(raw.do)) throw refuse(`steps[${i}].do`, `${agentJson(raw.do, { max: ECHO_MAX })} is not a step verb`);
  if (!Number.isInteger(raw.settledIndex) || raw.settledIndex < 0 || raw.settledIndex >= frameCount) throw refuse(`steps[${i}].settledIndex`, `${agentJson(raw.settledIndex, { max: ECHO_MAX })} is not an index into the ${frameCount} frames`);
  const box = boxOf(raw.box, `steps[${i}].box`);
  const startFrame = frameNumberOf(raw, 'startFrame', i, frameCount);
  const actFrame = frameNumberOf(raw, 'actFrame', i, frameCount);
  return { id: raw.id, do: raw.do, hasBox: box !== null, settledIndex: raw.settledIndex, startFrame, actFrame, boxMoved: boxMovedOf(raw.boxMoved, i), box, textPx: textPxOf(raw.textPx, `steps[${i}].textPx`) };
};

function stoppedOf(stopped) {
  if (stopped === null) return null;
  if (typeof stopped !== 'object' || typeof stopped?.row !== 'string' || !ID.test(stopped.row)) throw refuse('stopped.row', 'is not a step id');
  return stopped.row;
}

const SKIPPED_MAX = 200;
const REASON_MAX = 200;

/** `skipped`: absent (a take from before skips) reads []; else a list of { useCase, row, reason }, the ids checked and the reason written out through agentText. */
function skippedOf(raw) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > SKIPPED_MAX) throw refuse('skipped', `is not a list of at most ${SKIPPED_MAX} entries`);
  return raw.map((entry, i) => {
    if (entry === null || typeof entry !== 'object') throw refuse(`skipped[${i}]`, 'is not an object');
    for (const field of ['useCase', 'row']) {
      if (typeof entry[field] !== 'string' || !ID.test(entry[field])) throw refuse(`skipped[${i}].${field}`, `${agentJson(entry[field], { max: ECHO_MAX })} is not an id`);
    }
    return { useCase: entry.useCase, row: entry.row, reason: agentText(String(entry.reason ?? ''), { max: REASON_MAX }) };
  });
}

/**
 * { dir, signedIn, planKey, stoppedAt, skipped: [{ useCase, row, reason }], frames, viewport: { width, height }, steps: [{ id, do, hasBox, settledIndex, startFrame, actFrame, boxMoved, box, textPx }] } of `<demoDir>/<name>`; a Refused (with { path, message })
 * when it is not a take of this folder. `frames` are file names under `<dir>/frames`; `settledIndex` is the step's own picture in them.
 * `startFrame` and `actFrame` are film frame numbers (0 to frames.length; frame k is the picture frames[k - 1], as settledIndex is settleFrame - 1; 0 is a page load before the first picture),
 * `boxMoved` whether the control had moved when the pointer arrived (absent reads false). `box` is { x, y, width, height } in CSS px (where the control was when the act began) or null; `textPx` is a number or null. Every number is range-checked and refused, never clamped.
 */
export function readDemoTake(demoDir, name) {
  const folder = realFolder(demoDir, name);
  const raw = readTakeJson(folder);
  if (raw === null || typeof raw !== 'object' || raw.version !== 1) throw refuse('version', 'take.json is not a version 1 file');
  if (!Array.isArray(raw.steps) || raw.steps.length < 1 || raw.steps.length > MAX_STEPS) throw refuse('steps', `needs 1 to ${MAX_STEPS} steps`);
  if (typeof raw.signedIn !== 'boolean') throw refuse('signedIn', 'is not true or false');
  if (typeof raw.planKey !== 'string') throw refuse('planKey', 'is not a string');
  const stoppedAt = stoppedOf(raw.stopped ?? null);
  const skipped = skippedOf(raw.skipped);
  const frames = framesOf(raw.frames);
  const viewport = viewportOf(raw.viewport);
  return { dir: path.join(demoDir, name), signedIn: raw.signedIn, planKey: raw.planKey, stoppedAt, skipped, frames, viewport, steps: raw.steps.map(stepOf(frames.length)) };
}
