// parseCues (scripts/lib/recording-words.mjs): .srt and .vtt to cues, tags and control characters gone, a bad time refused with its line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCues, CAPTION_MAX, CUES_MAX } from '../scripts/lib/recording-words.mjs';
import { Refused } from '../scripts/lib/demo-out.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SRT = [
  '1', '00:00:01,000 --> 00:00:02,500', 'Open the board.', '',
  '2', '00:00:03,000 --> 00:00:04,000', 'Drag a card', 'to Done.', '',
  '3', '01:00:05,250 --> 01:00:06,000', 'Ship it.', '',
].join('\n');
const VTT = [
  'WEBVTT', '', 'NOTE a comment', 'over two lines', '', 'STYLE', '::cue { color: red }', '', 'REGION', 'id:r1', '',
  '00:01.000 --> 00:02.500 align:start position:10%', 'Open the board.', '',
  'second', '00:00:03.000 --> 00:00:04.000', 'Drag a card', 'to Done.', '',
  '01:00:05.250 --> 01:00:06.000', 'Ship it.', '',
].join('\n');
const EXPECTED = [
  { start: 1, end: 2.5, text: 'Open the board.' },
  { start: 3, end: 4, text: 'Drag a card to Done.' },
  { start: 3605.25, end: 3606, text: 'Ship it.' },
];

test('an SRT and a VTT of the same three cues give equal cues', () => {
  assert.deepEqual(parseCues(SRT, 'srt').cues, EXPECTED);
  assert.deepEqual(parseCues(VTT, 'vtt').cues, EXPECTED);
  assert.deepEqual(parseCues(SRT, 'srt').notes, []);
});

test('tags, {...} overrides, control characters and bidi controls are removed, and whitespace is collapsed', () => {
  const text = '1\n00:00:00,000 --> 00:00:01,000\n<i>x</i> {\\an8}y\u{202E}z\x07\x85w\u{2066}v\n  spaced \t out\n';
  assert.deepEqual(parseCues(text, 'srt').cues, [{ start: 0, end: 1, text: 'x yzwv spaced out' }]);
});

test('a tag made of the pieces of another is gone too: no raw tag reaches a caption', () => {
  const text = '1\n00:00:00,000 --> 00:00:01,000\n<<b>script>alert<</b>/script> {{x}y}ok\n';
  const [cue] = parseCues(text, 'srt').cues;
  assert.doesNotMatch(cue.text, /[<>{}]/);
});

test('a cue left empty is dropped', () => {
  const text = '1\n00:00:00,000 --> 00:00:01,000\n<i></i> {\\an8}\n\n2\n00:00:02,000 --> 00:00:03,000\nkept\n';
  assert.deepEqual(parseCues(text, 'srt').cues, [{ start: 2, end: 3, text: 'kept' }]);
});

test('an end before its start is refused with the line number', () => {
  const text = '1\n00:00:00,000 --> 00:00:01,000\nfine\n\n2\n00:00:01,000 --> 00:00:00,500\nbad\n';
  assert.throws(() => parseCues(text, 'srt'), (e) => e instanceof Refused && e.errors[0].path === 'words line 6');
});

test('a malformed time, or minutes or seconds of 60 or more, is refused with the line number', () => {
  for (const time of ['00:61:00,000 --> 00:62:00,000', '00:00:61,000 --> 00:01:00,000', '0:00:01,000 --> 00:00:02,000', '00:00:01.000 --> 00:00:02.000', 'soon --> later']) {
    assert.throws(() => parseCues(`1\n${time}\nx\n`, 'srt'), (e) => e instanceof Refused && e.errors[0].path === 'words line 2', time);
  }
  assert.throws(() => parseCues('WEBVTT\n\n00:00:01,000 --> 00:00:02.000\nx\n', 'vtt'), (e) => e.errors[0].path === 'words line 3');
});

test('a VTT time may leave out the hours; an SRT time may not', () => {
  assert.equal(parseCues('WEBVTT\n\n00:01.500 --> 00:02.000\nx\n', 'vtt').cues[0].start, 1.5);
  assert.throws(() => parseCues('1\n00:01,500 --> 00:02,000\nx\n', 'srt'), (e) => e instanceof Refused);
});

test('a block with no time line is refused with the line number', () => {
  assert.throws(() => parseCues('1\n00:00:00,000 --> 00:00:01,000\nok\n\njust words\n', 'srt'), (e) => e instanceof Refused && e.errors[0].path === 'words line 5');
});

test('a 500-character cue becomes at most CAPTION_MAX characters at a word boundary, with one note', () => {
  const long = Array.from({ length: 101 }, () => 'word').join(' ');
  const text = `1\n00:00:00,000 --> 00:00:01,000\n${long}\n\n2\n00:00:02,000 --> 00:00:03,000\n${long}\n\n3\n00:00:04,000 --> 00:00:05,000\nshort\n`;
  const { cues, notes } = parseCues(text, 'srt');
  assert.ok(long.length >= 500);
  for (const cue of cues.slice(0, 2)) {
    assert.ok([...cue.text].length <= CAPTION_MAX && [...cue.text].length > CAPTION_MAX - 5, cue.text);
    assert.match(cue.text, /^(word )*word$/, 'cut between words');
  }
  assert.equal(cues[2].text, 'short');
  assert.equal(notes.length, 1);
  assert.match(notes[0], /2 subtitle cues cut to 60 characters/);
});

test('a single word longer than the cap is cut hard, counting characters not bytes', () => {
  const { cues } = parseCues(`1\n00:00:00,000 --> 00:00:01,000\n${'\xe9'.repeat(100)}\n`, 'srt');
  assert.equal([...cues[0].text].length, CAPTION_MAX);
});

test('more than CUES_MAX cues is refused', () => {
  const cue = (i) => `${i}\n00:00:00,000 --> 00:00:01,000\nx\n`;
  const many = (n) => Array.from({ length: n }, (_, i) => cue(i + 1)).join('\n');
  assert.equal(parseCues(many(CUES_MAX), 'srt').cues.length, CUES_MAX);
  assert.throws(() => parseCues(many(CUES_MAX + 1), 'srt'), (e) => e instanceof Refused && e.errors[0].path === 'words');
});

test('a byte order mark and CRLF line ends read the same', () => {
  assert.deepEqual(parseCues(`\u{FEFF}${SRT.replaceAll('\n', '\r\n')}`, 'srt').cues, EXPECTED);
});

// make-motion keeps CAPTION_MAX as an unexported constant (engine/kinds/media.mjs), so the test reads it from the source rather than copy a number.
test('CAPTION_MAX equals the caption cap in make-motion media.mjs', () => {
  const source = fs.readFileSync(path.join(SKILL, '..', 'make-motion', 'engine', 'kinds', 'media.mjs'), 'utf8');
  assert.equal(CAPTION_MAX, Number(/const CAPTION_MAX = (\d+);/.exec(source)[1]));
});
