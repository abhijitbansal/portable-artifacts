// The ffmpeg runs of an import (import.mjs): cut a range into its own file, grab one still, find scene cuts. These are the only places the recording is
// decoded. Every call opens it through make-motion's clipInput (file protocol, clip demuxers and accepted decoders only), runs ffmpeg with execFile and no
// shell, with -nostdin, a timeout that ends in SIGKILL and a bounded output buffer. The binaries are passed in (make-motion's findFfmpeg and findFfprobe).
//   cutRange({ ffmpeg, ffprobe, file, probe, from, to, muted, out }) -> { out, bytes, audio, duration }   (re-encoded libx264 CRF 18; duration is the cut's own, measured; refuses an existing out)
//   grabStill({ ffmpeg, file, probe, at, out })                      -> out                      (one PNG frame, turned the way the clip shows; throws when none was written)
//   sceneTimes({ ffmpeg, file, threshold, max, duration })           -> { times, more }          (seconds to 0.1, ascending, from 0 to `duration`)
// Every time given to ffmpeg is written with three decimals, never in exponent form (1e-7 is not a time to ffmpeg).
// make-motion's clips module is a sibling skill, found as promo-recap.mjs finds make-motion's modules.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { siblingDir } from './siblings.mjs';

const motion = (rel) => import(pathToFileURL(path.join(siblingDir('make-motion'), rel)).href);
const { probeClip, clipProblem, clipInput } = await motion('scripts/v2/clips.mjs');

export const CUT_TIMEOUT_MS = 300_000;
export const STILL_TIMEOUT_MS = 60_000;
export const SCENE_TIMEOUT_MS = 300_000;
export const SCENE_THRESHOLD = 0.3;
export const SCENE_MAX = 200;
const OUT_BUFFER = 1024 * 1024;
const SCENE_BUFFER = 8 * 1024 ** 2;
const TIME_PLACES = 10; // scene times are rounded to 0.1 s
const SCENE_TIME = /pts_time:(-?[0-9.]+)/;
const SHOWINFO = 'Parsed_showinfo'; // only showinfo's own lines hold scene times: a title tag in the recording's metadata may say "pts_time:7"
const SECOND_PLACES = 3;

const seconds = (value) => Number(value).toFixed(SECOND_PLACES);

const lastLine = (text) => text.trim().split('\n').filter(Boolean).at(-1) ?? '';

// ffmpeg's stderr is the result of a scene run (showinfo logs there), so it comes back with the run; a failure throws with its last line.
function run(ffmpeg, args, { timeout, maxBuffer }) {
  return new Promise((resolve, reject) => {
    execFile(ffmpeg, args, { encoding: 'utf8', timeout, killSignal: 'SIGKILL', maxBuffer }, (err, _stdout, stderr) => {
      if (err?.killed) return reject(new Error(`ffmpeg did not finish within ${timeout / 1000} s`));
      if (err) return reject(new Error(`ffmpeg failed: ${lastLine(stderr) || err.message}`));
      return resolve(stderr);
    });
  });
}

/** Cuts [from, to] of the recording into `out` (an MP4 with H.264, and AAC unless the range is muted or the recording has no sound). */
export async function cutRange({ ffmpeg, ffprobe, file, probe, from, to, muted = false, out }) {
  if (fs.existsSync(out)) throw new Error(`${path.basename(out)} already exists; an import never overwrites a file`);
  const audio = probe.audio === true && !muted;
  const args = ['-nostdin', '-v', 'error', '-n', '-ss', seconds(from), '-t', seconds(to - from), ...clipInput(file), '-map', `0:${probe.videoIndex}`];
  if (audio) args.push('-map', '0:a:0');
  args.push('-sn', '-dn', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p');
  args.push(...(audio ? ['-c:a', 'aac', '-b:a', '192k'] : ['-an']), '-movflags', '+faststart', out);
  await run(ffmpeg, args, { timeout: CUT_TIMEOUT_MS, maxBuffer: OUT_BUFFER });
  const made = await probeClip({ file: out, ffprobe });
  const why = clipProblem(made);
  if (why !== null) throw new Error(`the cut ${path.basename(out)} ${why}`);
  return { out, bytes: fs.statSync(out).size, audio: made.audio, duration: made.duration };
}

/** One PNG frame at `at` seconds. ffmpeg turns a quarter-turned clip when it decodes, so the still has the sides the clip shows. */
export async function grabStill({ ffmpeg, file, probe, at, out }) {
  if (fs.existsSync(out)) throw new Error(`${path.basename(out)} already exists; an import never overwrites a file`);
  const args = ['-nostdin', '-v', 'error', '-n', '-ss', seconds(at), ...clipInput(file), '-map', `0:${probe.videoIndex}`, '-an', '-sn', '-dn', '-frames:v', '1', '-update', '1', out];
  await run(ffmpeg, args, { timeout: STILL_TIMEOUT_MS, maxBuffer: OUT_BUFFER });
  if (!fs.existsSync(out)) throw new Error(`ffmpeg wrote no picture at ${seconds(at)} s: the recording's picture ends before it`); // exit 0 past the last frame
  return out;
}

/** The times where the picture changes by more than `threshold` (ffmpeg's scene score), the first `max` of them. */
export async function sceneTimes({ ffmpeg, file, threshold = SCENE_THRESHOLD, max = SCENE_MAX, duration = Infinity }) {
  if (!(Number(threshold) >= 0 && Number(threshold) <= 1)) throw new Error('the scene threshold is a number from 0 to 1');
  const filter = `select='gt(scene,${Number(threshold)})',showinfo`;
  const stderr = await run(ffmpeg, ['-nostdin', '-hide_banner', '-v', 'info', '-n', ...clipInput(file), '-an', '-sn', '-dn', '-vf', filter, '-f', 'null', '-'], { timeout: SCENE_TIMEOUT_MS, maxBuffer: SCENE_BUFFER });
  const found = stderr.split('\n').filter((line) => line.includes(SHOWINFO)).map((line) => SCENE_TIME.exec(line))
    .filter(Boolean).map((m) => Number(m[1])).filter((t) => t >= 0 && t <= duration)
    .map((t) => Math.round(t * TIME_PLACES) / TIME_PLACES).sort((a, b) => a - b);
  return { times: found.slice(0, max), more: found.length > max };
}
