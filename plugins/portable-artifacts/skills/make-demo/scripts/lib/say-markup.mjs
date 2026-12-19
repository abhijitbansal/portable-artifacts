// How make-motion reads a `say` line, for the things make-demo must agree with it on: how many sentences the line holds (a walk shot needs one per
// step), whether its last word ends one, and whether its `*` and `_` pair. A mirror of make-motion's parser (engine/script/say.mjs; make-demo imports nothing from a sibling skill), cut down to what those two need: no
// pause lengths, no emphasis flags. test/say-line.test.mjs checks it against make-motion's own `parseSay` on a corpus. Pure.
//
// What make-motion does, and so what this does:
//   - `...` (three or more dots) and the ellipsis character are a pause, never a sentence end: `Wait...` holds no end.
//   - Whitespace splits words. A word ends a sentence when, after trailing closers " ' ) ] and the curly quotes are dropped, it ends in . ? or !.
//     So `"Save."` and `(Done.)` end a sentence, `v2.0`, `3.5` and `example.com` do not, and `e.g.` does (a known limit, make-motion's too).
//   - Sentences are counted as timing.mjs groupSentences does: each word that ends one, plus a trailing run of words after the last end (or a
//     line with no end at all) as one more.
//   - A pause `(0.4)` is not text. Closing punctuation right after a pause joins the word before it (`Really...?` is one word, `Really?`).
//   - A word of closing punctuation alone (`ok . then`) joins the word before it.
//   - `*` and `_` open or close from the characters around them; one inside a word (snake_case, a*b), a doubled one (**bold**), and one that has
//     nothing to close are literal text; a backslash escapes one. An opener left open at the end, or one opened inside its own kind, is the
//     fault `unpairedMark` reports (make-motion refuses the line with a SayError).

const fromCode = (code) => String.fromCharCode(code);
const ELLIPSIS = fromCode(0x2026);
const EN_DASH = fromCode(0x2013);
const EM_DASH = fromCode(0x2014);
const LEFT_DOUBLE = fromCode(0x201c);
const LEFT_SINGLE = fromCode(0x2018);
const RIGHT_DOUBLE = fromCode(0x201d);
const RIGHT_SINGLE = fromCode(0x2019);

const CLOSE_CLASS = `.,;:!?)\\]}"'${RIGHT_DOUBLE}${RIGHT_SINGLE}`;
const ELLIPSIS_RE = new RegExp(`(?:\\.{3,}|${ELLIPSIS})+`, 'y');
const PAUSE_RE = /\((\d+\.\d+|\.\d+)\)/y;
const IPA_RE = /\[([^\][\s]+)\]\(\/([^/)]+)\/\)/y;
const CLOSE_RUN_RE = new RegExp(`[${CLOSE_CLASS}]+`, 'y');
const ORPHAN_RE = new RegExp(`^[${CLOSE_CLASS}]+$`);
const SENTENCE_PUNCT_RE = /^[.,;:!?]+$/;
const WHITESPACE_RE = /\s/;

const DASHES_AND_SLASH = new Set(['-', EN_DASH, EM_DASH, '/']);
const OPENING_CONTEXT = new Set(['(', '[', '{', '"', "'", LEFT_DOUBLE, LEFT_SINGLE, ...DASHES_AND_SLASH]);
const CLOSING_PUNCT = new Set([...CLOSE_CLASS.replace('\\]', ']')]);
const UNAMBIGUOUS_OPENERS = new Set(['(', '[', '{', LEFT_DOUBLE, LEFT_SINGLE]);
const TRAILING_CLOSERS = new Set(['"', "'", ')', ']', RIGHT_DOUBLE, RIGHT_SINGLE]);
const SENTENCE_END_CHARS = new Set(['.', '!', '?']);
const MARK_CHARS = new Set(['*', '_']);
const ESCAPABLE = new Set(['*', '_', '\\']);
const MAX_RUN = 2;

const matchAt = (re, text, index) => {
  re.lastIndex = index;
  return re.exec(text);
};
const isSpaceOrEdge = (ch) => ch === undefined || WHITESPACE_RE.test(ch);

function endsSentence(word) {
  let j = word.length - 1;
  while (j >= 0 && TRAILING_CLOSERS.has(word[j])) j--;
  return j >= 0 && SENTENCE_END_CHARS.has(word[j]);
}

const addText = (st, text) => {
  st.word = (st.word ?? '') + text;
};

function flush(st) {
  if (st.word === null) return;
  st.words.push({ text: st.word, ends: endsSentence(st.word) });
  st.word = null;
}

// Whether mark number `k` of the run text[start, end) can open and can close (make-motion's markContext).
function markContext(text, start, end, st, count, k, prevActed) {
  const isFirst = k === 0;
  const isLast = k === count - 1;
  const prev = text[start - 1];
  const next = text[end];
  const beforeOpens = isFirst
    ? isSpaceOrEdge(prev) || OPENING_CONTEXT.has(prev) || st.pauseEnd === start || st.escaped[start - 1] === 1
    : prevActed;
  const beforeCloses = !isFirst || (start > 0 && !WHITESPACE_RE.test(prev) && !UNAMBIGUOUS_OPENERS.has(prev));
  const afterCloses = !isLast || isSpaceOrEdge(next) || CLOSING_PUNCT.has(next) || DASHES_AND_SLASH.has(next)
    || next === ELLIPSIS || matchAt(PAUSE_RE, text, end) !== null;
  return { opens: beforeOpens && (!isLast || !isSpaceOrEdge(next)), closes: beforeCloses && afterCloses };
}

// Notes that the text [start, end) is not shown as written: markup that goes, or a hint that shows as its word. `plainSay` applies them.
const edit = (st, start, end, shown = '') => st.edits.push({ start, end, shown });

// Closes, opens or writes out one mark at `index`. Returns whether it acted as a mark. An opener of a kind already open is a fault.
function applyMark(mark, ctx, st, index) {
  if (ctx.closes && st.open[mark]) {
    st.open[mark] = false;
    edit(st, index, index + 1);
    return true;
  }
  if (!ctx.opens) {
    addText(st, mark);
    return false;
  }
  if (st.open[mark]) st.faulty = true;
  st.open[mark] = true;
  edit(st, index, index + 1);
  return true;
}

function readMarkRun(text, start, st) {
  let end = start;
  while (MARK_CHARS.has(text[end])) end++;
  const marks = [...text.slice(start, end)];
  const wellFormed = marks.length <= MAX_RUN && new Set(marks).size === marks.length;
  let prevActed = false;
  marks.forEach((mark, k) => {
    const ctx = wellFormed ? markContext(text, start, end, st, marks.length, k, prevActed) : { opens: false, closes: false };
    prevActed = applyMark(mark, ctx, st, start + k);
  });
  return end;
}

// A pause ends at `end`. Closing punctuation right after it joins the current word only when it truly closes it.
function addPause(st, text, end) {
  st.pauseEnd = end;
  const run = matchAt(CLOSE_RUN_RE, text, end);
  const stop = run ? end + run[0].length : end;
  const atBoundary = isSpaceOrEdge(text[stop]);
  if (!run || !(atBoundary || SENTENCE_PUNCT_RE.test(run[0]))) {
    flush(st);
    return end;
  }
  addText(st, run[0]);
  if (!atBoundary) flush(st);
  return stop;
}

// A pause or a pronunciation hint at `i`: the index after it, or 0 when none starts there.
function readSpecial(text, i, st) {
  const ch = text[i];
  if (ch === '.' || ch === ELLIPSIS) {
    const m = matchAt(ELLIPSIS_RE, text, i);
    return m ? addPause(st, text, i + m[0].length) : 0;
  }
  if (ch === '(') {
    const m = matchAt(PAUSE_RE, text, i);
    if (!m) return 0;
    edit(st, i, i + m[0].length);
    return addPause(st, text, i + m[0].length);
  }
  if (ch === '[') {
    const m = matchAt(IPA_RE, text, i);
    if (!m) return 0;
    addText(st, m[1]);
    edit(st, i, i + m[0].length, m[1]);
    return i + m[0].length;
  }
  return 0;
}

function readAt(text, i, st) {
  const ch = text[i];
  if (WHITESPACE_RE.test(ch)) {
    flush(st);
    return i + 1;
  }
  if (ch === '\\' && ESCAPABLE.has(text[i + 1])) {
    addText(st, text[i + 1]);
    edit(st, i, i + 2, text[i + 1]);
    return i + 2;
  }
  if (MARK_CHARS.has(ch)) return readMarkRun(text, i, st);
  const end = readSpecial(text, i, st);
  if (end) return end;
  addText(st, ch);
  return i + 1;
}

// The characters that are the escaped half of a backslash escape: ordinary text, never a mark.
function findEscapes(text) {
  const escaped = new Uint8Array(text.length);
  for (let i = 0; i < text.length - 1; i++) {
    if (text[i] === '\\' && ESCAPABLE.has(text[i + 1])) {
      escaped[i + 1] = 1;
      i++;
    }
  }
  return escaped;
}

// The words of `text` (each { text, ends }) with closing-punctuation words merged into the one before, and whether a mark was left unpaired.
function read(text) {
  const st = { words: [], word: null, pauseEnd: -1, open: { '*': false, _: false }, escaped: findEscapes(text), faulty: false, edits: [] };
  let i = 0;
  while (i < text.length) i = readAt(text, i, st);
  flush(st);
  const words = [];
  for (const word of st.words) {
    const prev = words.at(-1);
    if (prev && ORPHAN_RE.test(word.text)) prev.ends ||= word.ends;
    else words.push({ ...word });
  }
  return { words, edits: st.edits, unpaired: st.faulty || st.open['*'] || st.open._ };
}

/**
 * How many sentences make-motion finds in `text` (engine/script/timing.mjs groupSentences): one for each word that ends one, and one more for a
 * run of words after the last end, or with no end at all. So `Wait...` and `Find it` are one sentence, `Click "Save." now` two, `Wait... go.` one.
 */
export function sentenceCount(text) {
  const { words } = read(String(text));
  return words.filter((w) => w.ends).length + (words.length > 0 && !words.at(-1).ends ? 1 : 0);
}

/** True when the last word of `text` ends a sentence: the line needs no full stop of its own. */
export const endsSentenceLine = (text) => read(String(text)).words.at(-1)?.ends === true;

/**
 * `text` as a reader sees it: the `*` and `_` marks, `(0.5)` pauses and the brackets of a `[word](/ipa/)` hint gone, an escape (`\*`) as its
 * character, the three dots as written, every literal mark kept. A line with an unpaired mark is left as written.
 */
export function plainSay(text) {
  const { edits, unpaired } = read(String(text));
  if (unpaired) return String(text);
  const shown = [...edits].reverse().reduce((out, { start, end, shown: replacement }) => `${out.slice(0, start)}${replacement}${out.slice(end)}`, String(text));
  return shown.replace(/ {2,}/g, ' ').trim();
}

/** True when a `*` or `_` of `text` opens and is never closed (or opens inside its own kind): make-motion refuses such a line. */
export const unpairedMark = (text) => read(String(text)).unpaired;
