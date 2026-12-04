// The studio look's vendored CC0 recordings (samples.mjs): six 16-bit mono 48 kHz WAVs read by a pure-Node reader, voiced
// through cueSamples/renderCues when a cue is marked `sample: true` (planCues does it for a look whose sounds.samples is
// true), and one notices row each in THIRD_PARTY_NOTICES.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registries } from '../../engine/registry.mjs';
import '../../engine/looks/index.mjs';
import '../../engine/modes/index.mjs';
import { variantRatio } from '../../scripts/v2/sound/cue-synth.mjs';
import { SAMPLED_CUES, readPcmWav, sampleVoice } from '../../scripts/v2/sound/samples.mjs';
import { cueSamples, renderCues } from '../../scripts/v2/sound/synth.mjs';
import { planCues } from '../../scripts/v2/sound/cues.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SAMPLES = path.join(SKILL, 'scripts/v2/sound/samples');
const NOTICES = readFileSync(path.join(SKILL, 'THIRD_PARTY_NOTICES.md'), 'utf8');
const wavBytes = (cue) => readFileSync(path.join(SAMPLES, `${cue}.wav`));
const peakOf = (xs) => xs.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

test('every sampled cue has a 16-bit PCM mono 48 kHz WAV, and the six weigh under 300,000 bytes', () => {
  assert.deepEqual([...SAMPLED_CUES], ['click', 'tick', 'whoosh', 'swoosh', 'chime', 'pop']);
  let total = 0;
  for (const cue of SAMPLED_CUES) {
    total += statSync(path.join(SAMPLES, `${cue}.wav`)).size;
    assert.ok(readPcmWav(wavBytes(cue), `${cue}.wav`).length > 0, cue);
  }
  assert.ok(total < 300000, `${total} bytes`);
});

test('readPcmWav refuses a stereo, a 44.1 kHz and an 8-bit file, naming the file', () => {
  const edits = [['stereo', 22, (b) => b.writeUInt16LE(2, 22)], ['44.1 kHz', 24, (b) => b.writeUInt32LE(44100, 24)], ['8-bit', 34, (b) => b.writeUInt16LE(8, 34)]];
  for (const [label, , edit] of edits) {
    const bytes = Buffer.from(wavBytes('click'));
    edit(bytes);
    assert.throws(() => readPcmWav(bytes, 'odd.wav'), /^RangeError: odd\.wav: not a 16-bit PCM mono 48 kHz WAV/, label);
  }
});

test('readPcmWav skips a chunk before data', () => {
  const bytes = wavBytes('tick');
  const dataAt = bytes.indexOf('data');
  const list = Buffer.concat([Buffer.from('LIST'), Buffer.from([4, 0, 0, 0]), Buffer.from('INFO')]);
  const withList = Buffer.concat([bytes.subarray(0, dataAt), list, bytes.subarray(dataAt)]);
  assert.deepEqual(readPcmWav(withList, 'list.wav'), readPcmWav(bytes, 'tick.wav'));
});

test('sampleVoice peaks at the new voices\' level, and take 1 is shorter by its ratio', () => {
  for (const cue of SAMPLED_CUES) assert.ok(Math.abs(peakOf(sampleVoice(cue)) - 0.5) < 1e-6, cue);
  const len0 = sampleVoice('click').length;
  assert.ok(Math.abs(sampleVoice('click', { variant: 1 }).length - Math.round(len0 / variantRatio(1))) <= 1);
  assert.equal(sampleVoice('click'), sampleVoice('click'), 'cached per cue and take');
  assert.equal(cueSamples('click', { seed: 3, sample: true })[0], 0, 'the onset ramp applies');
});

test('cueSamples plays the recording with sample: true and the synth without, unchanged', () => {
  assert.equal(cueSamples('click', { seed: 3, sample: true }).length, sampleVoice('click').length);
  assert.notEqual(cueSamples('click', { seed: 3 }).length, sampleVoice('click').length);
  assert.throws(() => cueSamples('sub', { seed: 3, sample: true }), /cue "sub" has no recorded sample/);
});

const scratch = () => mkdtempSync(path.join(os.tmpdir(), 'sound-samples-'));

test('renderCues refuses sample: true on a cue with no recording', async () => {
  const cues = [{ t: 0, cue: 'sub', gainDb: -12, pan: 0, sample: true }];
  await assert.rejects(renderCues(cues, { seconds: 1, seed: 3, out: path.join(scratch(), 'never-written.wav') }), /cues\[0\]\.sample.*"sub"/);
});

test('renderCues voices a sample: true cue from its recording, not the synth', async () => {
  const dir = scratch();
  const cue = { t: 0, cue: 'click', gainDb: 0, pan: 0 };
  const synthOut = path.join(dir, 'synth.wav');
  const sampledOut = path.join(dir, 'sampled.wav');
  await renderCues([cue], { seconds: 1, seed: 3, out: synthOut });
  await renderCues([{ ...cue, sample: true }], { seconds: 1, seed: 3, out: sampledOut });
  const synthBytes = readFileSync(synthOut);
  const sampledBytes = readFileSync(sampledOut);
  assert.notDeepEqual(sampledBytes, synthBytes, 'the two renders differ');
  // centred at 0 dB the left channel is the voice itself, written as round(x * 32767) at 44 + 4 i; every sample of the
  // recording matches to one step
  const want = cueSamples('click', { seed: 3, sample: true });
  assert.ok(want.length > 4000);
  for (let i = 0; i < want.length; i++) {
    const got = sampledBytes.readInt16LE(44 + 4 * i);
    assert.ok(Math.abs(got - want[i] * 32767) <= 1, `sample ${i}: ${got} against ${want[i] * 32767}`);
  }
});

test('a studio film\'s cues are marked sample: true where a recording exists, and a keynote film\'s never carry the key', () => {
  const timeline = { fps: 30, duration: 4, frameCount: 120, timed: 'estimated', shots: [{ id: 'a', index: 0, start: 0, end: 4, duration: 4, words: [], sentences: [] }] };
  const film = (look) => ({ version: 2, mode: 'pro', look, sound: 'on', cues: [{ at: 1, cue: 'click' }, { at: 2, cue: 'sub' }], shots: [{ id: 'a', show: 'statement' }] });
  const plan = (look) => planCues(film(look), timeline, { looks: registries.looks, modes: registries.modes });
  const studio = plan('studio');
  assert.deepEqual(studio.map(({ t, cue, sample }) => [t, cue, sample]), [[1, 'click', true], [2, 'sub', undefined]]);
  assert.equal('sample' in studio[1], false);
  assert.ok(plan('keynote').every((c) => !('sample' in c)));
});

test('every sample file has one notices row: its path, cue, author, CC0-1.0, an https source and a 64-hex SHA-256', () => {
  const rows = NOTICES.split('\n').filter((line) => /^\| `scripts\/v2\/sound\/samples\/[a-z]+\.wav` \|/.test(line));
  assert.equal(rows.length, SAMPLED_CUES.length);
  for (const cue of SAMPLED_CUES) {
    const row = rows.filter((r) => r.startsWith(`| \`scripts/v2/sound/samples/${cue}.wav\` |`));
    assert.equal(row.length, 1, cue);
    const [file, rowCue, upstream, author, licence, source, sha] = row[0].split('|').slice(1, -1).map((c) => c.trim());
    assert.equal(file, `\`scripts/v2/sound/samples/${cue}.wav\``);
    assert.equal(rowCue, `\`${cue}\``);
    assert.ok(upstream.length > 0 && author.length > 0, cue);
    assert.equal(licence, 'CC0-1.0', cue);
    assert.match(source, /^https:\/\//, cue);
    assert.match(sha, /^`?[0-9a-f]{64}`?$/, cue);
  }
});
