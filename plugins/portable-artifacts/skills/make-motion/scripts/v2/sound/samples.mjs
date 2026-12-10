// The vendored CC0 recordings the studio look plays (samples/<cue>.wav, decoded once from the motion-graphics OGGs to
// 16-bit mono 48 kHz PCM; authors, sources and hashes in THIRD_PARTY_NOTICES.md) and a pure-Node reader for them. The
// files are read on first use. synth.mjs voices a cue marked `sample: true` from sampleVoice; the cycle between the two
// modules is only through functions called after both have loaded.
import { readFileSync } from 'node:fs';
import { SAMPLE_RATE, variantRatio } from './cue-synth.mjs';
import { levelled } from './synth.mjs';

/** The cues that have a recording. */
export const SAMPLED_CUES = Object.freeze(['click', 'tick', 'whoosh', 'swoosh', 'chime', 'pop']);

const SAMPLES_DIR = new URL('./samples/', import.meta.url);
const PCM = 1; // the WAV format tag of integer PCM
const BITS = 16;
const CHUNK_HEAD_BYTES = 8; // a chunk's id (4) and size (4)
const BYTES_PER_SAMPLE = 2;
const INT16_SCALE = 32768;

const notPcm = (name, why) => new RangeError(`${name}: not a 16-bit PCM mono 48 kHz WAV (${why})`);

/**
 * The samples of a 16-bit PCM mono 48 kHz WAV as a Float32Array in -1..1. Walks the RIFF chunks (any chunk before
 * `data` is skipped). `name` names the file in an error.
 */
export function readPcmWav(bytes, name) {
  if (bytes.length < 12 || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WAVE') throw notPcm(name, 'no RIFF/WAVE header');
  let format = null;
  for (let at = 12; at + CHUNK_HEAD_BYTES <= bytes.length;) {
    const id = bytes.toString('latin1', at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    const body = at + CHUNK_HEAD_BYTES;
    if (id === 'fmt ' && size >= 16) {
      format = { tag: bytes.readUInt16LE(body), channels: bytes.readUInt16LE(body + 2), rate: bytes.readUInt32LE(body + 4), bits: bytes.readUInt16LE(body + 14) };
    } else if (id === 'data') {
      if (format === null) throw notPcm(name, 'data before fmt');
      const { tag, channels, rate, bits } = format;
      if (tag !== PCM || channels !== 1 || rate !== SAMPLE_RATE || bits !== BITS) throw notPcm(name, `format ${tag}, ${channels} channel(s), ${rate} Hz, ${bits} bits`);
      const count = Math.floor(Math.min(size, bytes.length - body) / BYTES_PER_SAMPLE);
      return Float32Array.from({ length: count }, (_, i) => bytes.readInt16LE(body + i * BYTES_PER_SAMPLE) / INT16_SCALE);
    }
    at = body + size + (size & 1);
  }
  throw notPcm(name, 'no data chunk');
}

const recordings = new Map(); // cue -> the file's samples
const voices = new Map(); // `${cue}#${variant}` -> the levelled take

function recording(cue) {
  if (!recordings.has(cue)) recordings.set(cue, readPcmWav(readFileSync(new URL(`${cue}.wav`, SAMPLES_DIR)), `${cue}.wav`));
  return recordings.get(cue);
}

// `xs` read at `ratio` times the speed (linear interpolation): shorter and higher for a ratio over 1.
function resampled(xs, ratio) {
  if (ratio === 1) return xs;
  const length = Math.round(xs.length / ratio);
  return Float32Array.from({ length }, (_, i) => {
    const pos = i * ratio;
    const lo = Math.floor(pos);
    const hi = Math.min(lo + 1, xs.length - 1);
    return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo);
  });
}

/** Seconds from the start of `cue`'s recording (take 0) to its loudest sample. */
export function peakSeconds(cue) {
  const xs = sampleVoice(cue);
  let at = 0;
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i]) > Math.abs(xs[at])) at = i;
  return at / SAMPLE_RATE;
}

/**
 * The recording of `cue` as take `variant` (variantRatio: pitched and shortened by the take's ratio), peaking at the
 * synth voices' level and faded out at the end (`levelled`). Cached per cue and take: callers must not change it.
 * A cue with no recording is a RangeError.
 */
export function sampleVoice(cue, { variant = 0 } = {}) {
  if (!SAMPLED_CUES.includes(cue)) throw new RangeError(`cue ${JSON.stringify(cue)} has no recorded sample; recorded cues: ${SAMPLED_CUES.join(', ')}`);
  const ratio = variantRatio(variant, 'sampleVoice');
  const key = `${cue}#${variant}`;
  if (!voices.has(key)) voices.set(key, levelled(resampled(recording(cue), ratio)));
  return voices.get(key);
}
