// Subtitle words for a recording film: .srt and .vtt text to cues, by rule. Pure: no file, no clock. The words are data: tags and {...} overrides are removed,
// control and bidi-control characters dropped, whitespace collapsed, and the text cut to make-motion's caption cap. A bad time is refused with its line.
//   parseCues(text, 'srt' | 'vtt') -> { cues: [{ start, end, text }], notes }   (seconds; throws Refused with { path: 'words line <n>', message })
import { agentText } from '../../shared/agent-text.mjs';
import { Refused } from './demo-out.mjs';

// make-motion's cap (engine/kinds/media.mjs CAPTION_MAX on a media shot's caption); unexported there, and test/recording-words.test.mjs reads the source to
// keep this equal to it.
export const CAPTION_MAX = 60;
export const CUES_MAX = 5000;
const ECHO_MAX = 40;
const SKIPPED_BLOCKS = /^(NOTE|STYLE|REGION)(\s|$)/;
const CONTROLS = /[\x00-\x1f\x7f-\x9f\u{202A}-\u{202E}\u{2066}-\u{2069}]/gu;
const TIME_LINE = /^\s*(\S+)\s+-->\s+(\S+)/;
const TIMES = {
  srt: { re: /^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/, shape: 'HH:MM:SS,mmm' },
  vtt: { re: /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)\.(\d{3})$/, shape: 'HH:MM:SS.mmm or MM:SS.mmm' },
};

const refuse = (line, message) => new Refused({ path: `words line ${line}`, message });

/** Seconds from one time, or null when it is not in the kind's shape. */
function secondsOf(time, kind) {
  const m = TIMES[kind].re.exec(time);
  if (m === null) return null;
  const [h, min, s, ms] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3]), Number(m[4])];
  return ((h * 3600 + min * 60 + s) * 1000 + ms) / 1000;
}

/** `text` cut to at most `max` characters at a word (a single long word is cut hard). */
function cutAtWord(text, max) {
  const chars = [...text];
  if (chars.length <= max) return text;
  let head = chars.slice(0, max).join('');
  const space = head.lastIndexOf(' ');
  if (chars[max] !== ' ' && space > 0) head = head.slice(0, space);
  return head.trim();
}

// Markup out, then any bracket left over (a tag made of the pieces of another leaves one), controls out, whitespace collapsed.
const cleaned = (text) => text
  .replace(/<[^>]*>/g, '')
  .replace(/{[^}]*}/g, '')
  .replace(/[<>{}]/g, '')
  .replace(/\s+/g, ' ')
  .replace(CONTROLS, '')
  .replace(/\s+/g, ' ')
  .trim();

// The blocks (runs of non-blank lines) with the 1-based number of each one's first line.
function blocksOf(text) {
  const blocks = [];
  let now = null;
  text.replace(/^\u{FEFF}/u, '').split(/\r\n|\r|\n/).forEach((line, i) => {
    if (line.trim() === '') { now = null; return; }
    if (now === null) { now = { start: i + 1, lines: [] }; blocks.push(now); }
    now.lines.push(line);
  });
  return blocks;
}

function cueOf(block, kind) {
  const at = block.lines.findIndex((l) => l.includes('-->'));
  if (at < 0) throw refuse(block.start, 'has no time line (HH:MM:SS --> HH:MM:SS)');
  const line = block.start + at;
  const found = TIME_LINE.exec(block.lines[at]);
  const [start, end] = found === null ? [null, null] : [secondsOf(found[1], kind), secondsOf(found[2], kind)];
  if (start === null || end === null) {
    throw refuse(line, `has a time that is not ${TIMES[kind].shape}: ${agentText(block.lines[at], { max: ECHO_MAX })}`);
  }
  if (end <= start) throw refuse(line, `ends at ${end} s, not after its start (${start} s)`);
  return { start, end, text: cleaned(block.lines.slice(at + 1).join(' ')) };
}

/** The cues of an SRT or VTT file's text, in file order; one note names how many were cut to CAPTION_MAX. */
export function parseCues(text, kind) {
  const cues = [];
  let count = 0;
  let cut = 0;
  blocksOf(text).forEach((block, i) => {
    const first = block.lines[0].trim();
    if (kind === 'vtt' && ((i === 0 && first.startsWith('WEBVTT')) || SKIPPED_BLOCKS.test(first))) return;
    if ((count += 1) > CUES_MAX) throw new Refused({ path: 'words', message: `has more than ${CUES_MAX} cues` });
    const cue = cueOf(block, kind);
    if (cue.text === '') return;
    const shown = cutAtWord(cue.text, CAPTION_MAX);
    if (shown !== cue.text) cut += 1;
    cues.push({ ...cue, text: shown });
  });
  return { cues, notes: cut === 0 ? [] : [`${cut} subtitle cue${cut === 1 ? '' : 's'} cut to ${CAPTION_MAX} characters`] };
}
