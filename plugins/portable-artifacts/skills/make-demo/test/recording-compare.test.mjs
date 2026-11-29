// compareSpec: the make-explainer spec of the compare page (a timing sheet, the film, each range as recorded). The spec is pure data; the last test
// writes it with real small clips and has make-explainer's own validate.mjs read it, through runExplainerJson.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compareSpec } from '../scripts/lib/recording-compare.mjs';
import { VIDEO_MAX_BYTES } from '../scripts/lib/guide-video.mjs';
import { runExplainerJson } from '../scripts/lib/explainer.mjs';
import { makeClip } from './helpers/make-clip.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-compare-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const DASH = '—';
const cuts = {
  recording: 'rec.mp4',
  title: 'Checkout, before and after',
  ranges: [{ from: 10, to: 20 }, { from: 30, to: 38 }],
  zooms: [{ at: 15, box: [10, 10, 100, 60] }],
};
const film = {
  version: 2,
  shots: [
    { id: 'title', show: 'statement', say: 'Checkout, before and after' },
    { id: 'range-1-1', show: 'media', src: 'clip-1.mp4', in: 0, out: 5, hold: 5, caption: 'Open the cart' },
    { id: 'zoom-1', show: 'screen', src: 'stills/still-1.png', zoom: 'part', hold: 2.5 },
    { id: 'range-1-2', show: 'media', src: 'clip-1.mp4', in: 5, out: 10, hold: 5 },
    { id: 'range-2-1', show: 'media', src: 'clip-2.mp4', in: 0, out: 8, hold: 8 },
    { id: 'close', show: 'end', say: 'Try it today' },
  ],
};
const outline = [
  { id: 'title', start: 0, end: 2.4 },
  { id: 'range-1-1', start: 2.4, end: 7.4 },
  { id: 'zoom-1', start: 7.4, end: 9.9 },
  { id: 'range-1-2', start: 9.9, end: 14.9 },
  { id: 'range-2-1', start: 14.9, end: 22.9 },
  { id: 'close', start: 22.9, end: 25 },
];
const clips = [
  { src: 'clip-1.mp4', from: 10, to: 20, audio: true },
  { src: 'clip-2.mp4', from: 30, to: 38, audio: true },
];
const base = { cuts, film, outline, video: 'film.mp4', clips, sizes: { 'clip-1.mp4': 1000, 'clip-2.mp4': 2000 } };

test('the timing sheet has one row per shot in film order, with the film times and the recording times', () => {
  const { spec, notes } = compareSpec(base);
  assert.equal(spec.title, 'Checkout, before and after');
  const table = spec.sections[0];
  assert.equal(table.type, 'table');
  assert.deepEqual(table.columns, ['Shot', 'In the recording', 'In the film', 'Words']);
  assert.deepEqual(table.rows, [
    ['title', DASH, '0:00.0 to 0:02.4', 'Checkout, before and after'],
    ['range-1-1', '0:10.0 to 0:15.0', '0:02.4 to 0:07.4', 'Open the cart'],
    ['zoom-1', '0:15.0', '0:07.4 to 0:09.9', DASH],
    ['range-1-2', '0:15.0 to 0:20.0', '0:09.9 to 0:14.9', DASH],
    ['range-2-1', '0:30.0 to 0:38.0', '0:14.9 to 0:22.9', DASH],
    ['close', DASH, '0:22.9 to 0:25.0', 'Try it today'],
  ]);
  assert.deepEqual(notes, []);
});

test('the film comes next, then one section per clip titled with its range as recorded', () => {
  const { spec } = compareSpec(base);
  assert.deepEqual(spec.sections.slice(1), [
    { type: 'motion', title: 'The film', video: 'film.mp4' },
    { type: 'motion', title: 'Range 1 as recorded (0:10.0 to 0:20.0)', video: 'clip-1.mp4' },
    { type: 'motion', title: 'Range 2 as recorded (0:30.0 to 0:38.0)', video: 'clip-2.mp4' },
  ]);
});

test('times read m:ss.s: a minute rolls over and a rounded-up second does not show 60.0', () => {
  const rows = compareSpec({ ...base, outline: outline.map((o) => (o.id === 'title' ? { ...o, start: 65.5, end: 119.96 } : o)) }).spec.sections[0].rows;
  assert.equal(rows[0][2], '1:05.5 to 2:00.0');
});

test('the title falls back when the cut list has none', () => {
  assert.equal(compareSpec({ ...base, cuts: { ...cuts, title: undefined } }).spec.title, 'The recording and the film');
});

test('a clip over 50 MB is left out, with a note, and the other stays', () => {
  const sizes = { 'clip-1.mp4': VIDEO_MAX_BYTES + 1, 'clip-2.mp4': VIDEO_MAX_BYTES };
  const { spec, notes } = compareSpec({ ...base, sizes });
  assert.deepEqual(spec.sections.filter((s) => s.type === 'motion').map((s) => s.video), ['film.mp4', 'clip-2.mp4']);
  assert.equal(notes.length, 1);
  assert.match(notes[0], /clip-1\.mp4.*50 MB/);
});

test('more shots than a table holds are cut to 60 rows, with a note', () => {
  const many = Array.from({ length: 70 }, (_, i) => ({ id: `range-1-${i + 1}`, show: 'media', src: 'clip-1.mp4', in: 0, out: 1, hold: 1 }));
  const outlines = many.map((s, i) => ({ id: s.id, start: i, end: i + 1 }));
  const { spec, notes } = compareSpec({ ...base, film: { ...film, shots: many }, outline: outlines });
  assert.equal(spec.sections[0].rows.length, 60);
  assert.equal(notes.length, 1);
  assert.match(notes[0], /60/);
});

test("make-explainer's validate.mjs accepts the spec beside real videos, and refuses it with one video gone", async () => {
  const folder = path.join(dir, 'import-1');
  fs.mkdirSync(folder);
  for (const name of ['film.mp4', 'clip-1.mp4', 'clip-2.mp4']) await makeClip(folder, { name, seconds: 1, width: 160, height: 100, audio: false });
  const file = path.join(folder, 'compare.json');
  fs.writeFileSync(file, JSON.stringify(compareSpec(base).spec));
  const checked = runExplainerJson('validate', [file, '--json']);
  assert.equal(checked.status, 0, JSON.stringify(checked.result));
  assert.equal(checked.result.ok, true);
  fs.rmSync(path.join(folder, 'clip-2.mp4'));
  assert.equal(runExplainerJson('validate', [file, '--json']).status, 1, 'a missing video is refused, so the validation is real');
});
