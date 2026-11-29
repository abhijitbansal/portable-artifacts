// A made recording for tests: ffmpeg's lavfi testsrc2 and sine, H.264 and AAC in an MP4, written into a folder the test owns.
//   makeClip(dir, { name, seconds, width, height, audio, audioSeconds, rotate, extraAudio, subtitle }) -> the file's path
//   makeSceneClip(dir, { name, width, height, title }) -> a silent clip of 2 s red, 2 s blue, 2 s red (scene cuts near 2 s and 4 s)
// `rotate` (0, 90, 180, 270) is a display matrix written without re-encoding, as a phone writes one; `extraAudio` adds a second audio stream and
// `subtitle` a subtitle stream, so a test can hand the checks a file they must refuse. `audioSeconds` makes the sound longer or shorter than the
// picture (no -shortest then); `title` is a metadata tag on the scene clip.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const RATE = 25;

const run = (args) => new Promise((resolve, reject) => {
  execFile(FFMPEG, ['-nostdin', '-v', 'error', '-y', ...args], { encoding: 'utf8' }, (err, _out, stderr) => (err ? reject(new Error(`ffmpeg failed: ${stderr}`)) : resolve()));
});

/** Makes the clip and returns its path. */
export async function makeClip(dir, { name = 'rec.mp4', seconds = 6, width = 640, height = 400, audio = true, audioSeconds = seconds, rotate = 0, extraAudio = false, subtitle = false } = {}) {
  const out = path.join(dir, name);
  const made = rotate === 0 ? out : path.join(dir, `unturned-${name}`);
  const inputs = ['-f', 'lavfi', '-i', `testsrc2=size=${width}x${height}:rate=${RATE}:duration=${seconds}`];
  const tones = audio || extraAudio ? 1 + (audio && extraAudio ? 1 : 0) : 0;
  for (let k = 0; k < tones; k++) inputs.push('-f', 'lavfi', '-i', `sine=frequency=${440 + 110 * k}:duration=${audioSeconds}`);
  const maps = ['-map', '0:v', ...Array.from({ length: tones }, (_, k) => ['-map', `${k + 1}:a`]).flat()];
  const subs = [];
  if (subtitle) {
    const srt = path.join(dir, `${name}.srt`);
    fs.writeFileSync(srt, '1\n00:00:00,000 --> 00:00:01,000\nhello\n');
    inputs.push('-i', srt);
    maps.push('-map', `${1 + tones}:s`);
    subs.push('-c:s', 'mov_text');
  }
  await run([...inputs, ...maps, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', ...subs, ...(audioSeconds === seconds ? ['-shortest'] : []), made]);
  if (rotate !== 0) await run(['-display_rotation', String(rotate), '-i', made, '-c', 'copy', out]);
  return out;
}

/** Makes a clip of 2 s red, 2 s blue, 2 s red (no sound), so its scene cuts lie near 2 s and 4 s. */
export async function makeSceneClip(dir, { name = 'scenes.mp4', width = 320, height = 200, title = null } = {}) {
  const out = path.join(dir, name);
  const parts = ['red', 'blue', 'red'].map((c) => ['-f', 'lavfi', '-i', `color=c=${c}:size=${width}x${height}:rate=${RATE}:duration=2`]).flat();
  await run([...parts, '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]', '-map', '[v]', ...(title === null ? [] : ['-metadata', `title=${title}`]), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', out]);
  return out;
}
