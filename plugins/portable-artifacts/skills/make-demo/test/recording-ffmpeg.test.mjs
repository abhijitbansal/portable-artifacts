// The ffmpeg runs of an import (scripts/lib/recording-ffmpeg.mjs): cut, still and scene times, on clips ffmpeg's lavfi sources make in a temp folder.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { siblingDir } from '../scripts/lib/siblings.mjs';
import { cutRange, grabStill, sceneTimes } from '../scripts/lib/recording-ffmpeg.mjs';
import { makeClip, makeSceneClip } from './helpers/make-clip.mjs';

const motion = (rel) => import(pathToFileURL(path.join(siblingDir('make-motion'), rel)).href);
const { probeClip, clipProblem } = await motion('scripts/v2/clips.mjs');
const { findFfmpeg, findFfprobe } = await motion('scripts/v2/render.mjs');
const ffmpeg = await findFfmpeg();
const ffprobe = findFfprobe({ ffmpeg });
const FRAME = 1 / 25;

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-ffmpeg-'));
const files = {};
const probeOf = (file) => probeClip({ file, ffprobe });
// A PNG's size from its header: the signature, then the IHDR chunk's width and height.
const pngSize = (file) => {
  const head = fs.readFileSync(file).subarray(0, 24);
  assert.equal(head.subarray(1, 4).toString('latin1'), 'PNG');
  return [head.readUInt32BE(16), head.readUInt32BE(20)];
};

before(async () => {
  files.plain = await makeClip(root, { name: 'plain.mp4' });
  files.silent = await makeClip(root, { name: 'silent.mp4', audio: false });
  files.turned = await makeClip(root, { name: 'turned.mp4', rotate: 90 });
  files.scenes = await makeSceneClip(root);
  files.titled = await makeSceneClip(root, { name: 'titled.mp4', title: 'pts_time:7' });
});
after(() => fs.rmSync(root, { recursive: true, force: true }));

test('cutRange 1 to 3 s gives an H.264 file of 2 s with AAC sound', async () => {
  const out = path.join(root, 'cut.mp4');
  const probe = await probeOf(files.plain);
  const result = await cutRange({ ffmpeg, ffprobe, file: files.plain, probe, from: 1, to: 3, muted: false, out });
  const made = await probeOf(out);
  assert.equal(clipProblem(made), null);
  assert.equal(made.codec, 'h264');
  assert.equal(made.audioCodec, 'aac');
  assert.ok(Math.abs(made.duration - 2) <= FRAME, `duration ${made.duration}`);
  assert.deepEqual({ out: result.out, audio: result.audio, bytes: result.bytes }, { out, audio: true, bytes: fs.statSync(out).size });
  assert.equal(result.duration, made.duration, 'the cut reports the length it measured');
});

test('cutRange from 1e-7 s works: times reach ffmpeg in plain decimals, never as 1e-7', async () => {
  const out = path.join(root, 'tiny.mp4');
  const probe = await probeOf(files.plain);
  const result = await cutRange({ ffmpeg, ffprobe, file: files.plain, probe, from: 1e-7, to: 2, muted: false, out });
  assert.ok(Math.abs(result.duration - 2) <= FRAME, `duration ${result.duration}`);
});

test('cutRange of a muted range has no audio stream', async () => {
  const out = path.join(root, 'muted.mp4');
  const probe = await probeOf(files.plain);
  const result = await cutRange({ ffmpeg, ffprobe, file: files.plain, probe, from: 0, to: 2, muted: true, out });
  assert.equal(result.audio, false);
  assert.equal((await probeOf(out)).audio, false);
});

test('cutRange of a recording with no sound has no audio stream', async () => {
  const out = path.join(root, 'quiet.mp4');
  const probe = await probeOf(files.silent);
  const result = await cutRange({ ffmpeg, ffprobe, file: files.silent, probe, from: 0, to: 2, muted: false, out });
  assert.equal(result.audio, false);
});

test('cutRange refuses an out that exists, and the file keeps its bytes', async () => {
  const out = path.join(root, 'again.mp4');
  fs.writeFileSync(out, 'keep me');
  const probe = await probeOf(files.plain);
  await assert.rejects(cutRange({ ffmpeg, ffprobe, file: files.plain, probe, from: 0, to: 2, muted: false, out }), /already exists/);
  assert.equal(fs.readFileSync(out, 'utf8'), 'keep me');
});

test('cutRange twice to the same out: the second call is refused and the first file is unchanged', async () => {
  const out = path.join(root, 'twice.mp4');
  const probe = await probeOf(files.plain);
  await cutRange({ ffmpeg, ffprobe, file: files.plain, probe, from: 0, to: 2, muted: false, out });
  const before = fs.readFileSync(out);
  await assert.rejects(cutRange({ ffmpeg, ffprobe, file: files.plain, probe, from: 2, to: 4, muted: false, out }), /already exists/);
  assert.ok(fs.readFileSync(out).equals(before));
});

test('grabStill gives a PNG of the clip size', async () => {
  const out = path.join(root, 'still.png');
  const probe = await probeOf(files.plain);
  assert.equal(await grabStill({ ffmpeg, file: files.plain, probe, at: 2, out }), out);
  assert.deepEqual(pngSize(out), [640, 400]);
});

test('grabStill of a clip turned 90 degrees has its sides swapped', async () => {
  const out = path.join(root, 'turned.png');
  const probe = await probeOf(files.turned);
  assert.equal(probe.width, 400);
  await grabStill({ ffmpeg, file: files.turned, probe, at: 2, out });
  assert.deepEqual(pngSize(out), [400, 640]);
});

test('grabStill does not overwrite an existing file', async () => {
  const out = path.join(root, 'kept.png');
  fs.writeFileSync(out, 'keep me');
  const probe = await probeOf(files.plain);
  await assert.rejects(grabStill({ ffmpeg, file: files.plain, probe, at: 1, out }), /already exists/);
  assert.equal(fs.readFileSync(out, 'utf8'), 'keep me');
});

// A clip of 3 s of picture with 6 s of sound: a still at 4.5 s lies past the last frame, and ffmpeg exits 0 without writing it.
test('grabStill throws when ffmpeg exits 0 but wrote no file', async () => {
  const long = await makeClip(root, { name: 'long-sound.mp4', seconds: 3, audioSeconds: 6 });
  const out = path.join(root, 'past.png');
  const probe = await probeOf(long);
  await assert.rejects(grabStill({ ffmpeg, file: long, probe, at: 4.5, out }), /no picture/);
  assert.ok(!fs.existsSync(out));
});

test('sceneTimes of red, blue, red finds the cuts near 2 s and 4 s', async () => {
  const { times, more } = await sceneTimes({ ffmpeg, file: files.scenes });
  assert.equal(more, false);
  assert.equal(times.length, 2);
  assert.ok(Math.abs(times[0] - 2) <= 0.2 && Math.abs(times[1] - 4) <= 0.2, `times ${times}`);
});

test('sceneTimes with max 1 gives one time and more: true', async () => {
  const { times, more } = await sceneTimes({ ffmpeg, file: files.scenes, max: 1 });
  assert.equal(times.length, 1);
  assert.equal(more, true);
});

test('sceneTimes reads times from showinfo lines only: a title tag holding pts_time:7 gives no time 7', async () => {
  const { times } = await sceneTimes({ ffmpeg, file: files.titled, duration: 6 });
  assert.equal(times.length, 2);
  assert.ok(!times.includes(7), `times ${times}`);
});

test('sceneTimes drops a time past the recording\'s duration', async () => {
  const { times } = await sceneTimes({ ffmpeg, file: files.scenes, duration: 3 });
  assert.equal(times.length, 1);
  assert.ok(Math.abs(times[0] - 2) <= 0.2, `times ${times}`);
});

test('sceneTimes refuses a threshold that is not a number from 0 to 1', async () => {
  await assert.rejects(sceneTimes({ ffmpeg, file: files.scenes, threshold: '0.3,scale' }), /threshold/);
});
