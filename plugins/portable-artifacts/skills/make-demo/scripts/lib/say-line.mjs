// The placeholder sentence of one finished step, built from the row's verb, its target name and its value. Pure.
// Page text (a control name, a typed value) goes into a film's `say`, which make-motion reads as markup: a `.` ends a sentence, `*` and `_`
// emphasise, `(0.5)` pauses, `[x](/ipa/)` sets a sound. So every piece goes through `sayable`, which keeps only letters, digits, spaces and
// , ' - and turns anything else into a space. One line is then exactly one sentence, whatever the page called its control.

const PIECE_MAX = 60;
const FALLBACK = 'this step';
const UNSAFE = /[^\p{L}\p{N} ,'-]+/gu;
const HAS_WORD = /[\p{L}\p{N}]/u;

/** `text` reduced to letters, digits, spaces and , ' -, spaces collapsed, cut at 60 characters on a word; `this step` when nothing is left. */
export function sayable(text) {
  const plain = String(text ?? '').replace(UNSAFE, ' ').replace(/ +/g, ' ').trim();
  if (!HAS_WORD.test(plain)) return FALLBACK;
  const chars = [...plain];
  if (chars.length <= PIECE_MAX) return plain;
  const cut = chars.slice(0, PIECE_MAX).join('');
  const space = cut.lastIndexOf(' ');
  return (space > 0 ? cut.slice(0, space) : cut).trim();
}

const nameOf = (row) => sayable(row.target?.name);

function pathOf(address) {
  try {
    const { pathname, hash } = new URL(address);
    const route = hash.startsWith('#/') ? `${pathname}${hash}` : pathname;
    return route === '/' ? 'the start page' : sayable(route);
  } catch {
    return FALLBACK;
  }
}

const LINES = {
  goto: (row) => `Open ${pathOf(row.address)}`,
  click: (row) => `Click ${nameOf(row)}`,
  hover: (row) => `Point at ${nameOf(row)}`,
  type: (row) => `Type ${sayable(row.value)} into ${nameOf(row)}`,
  select: (row) => `Choose ${sayable(row.value)} in ${nameOf(row)}`,
  press: (row) => `Press ${sayable(row.value)}`,
  scroll: (row) => (row.target ? `Scroll to ${nameOf(row)}` : 'Scroll down'),
  wait: () => 'Wait a moment',
  show: (row) => `Here is ${nameOf(row)}`,
};

/**
 * One sentence for a plan row: capitalised, ending in exactly one `.`, with nothing from the page that make-motion would read as markup.
 */
export function sayLine(row) {
  const body = row.intent !== null && row.intent !== undefined ? sayable(row.intent) : (LINES[row.do] ?? (() => FALLBACK))(row);
  return `${body.charAt(0).toUpperCase()}${body.slice(1)}.`;
}

// A sentence ends at . ? or ! followed by a space or the end of the text (make-motion's reading); `...` ends once, `3.5` not at all.
const SENTENCE_END = /[.?!](?=\s|$)/g;

/** How many sentence ends `text` holds. */
export const sentenceCount = (text) => (String(text).match(SENTENCE_END) ?? []).length;

const lineFor = (step, lines) => (lines !== undefined && Object.hasOwn(lines, step.id) ? lines[step.id] : undefined);

/**
 * The words of one finished step: `brief.lines[step.id].say` as written (trimmed; a full stop added when it holds no sentence end), else the
 * placeholder `sayLine(row)`. -> { say, written }; `written` is false for the placeholder. `lines` is `spec.brief?.lines`.
 */
export function lineOf(step, row, { lines } = {}) {
  const text = lineFor(step, lines)?.say;
  const say = typeof text === 'string' ? text.trim() : '';
  if (say === '') return { say: sayLine(row), written: false };
  return { say: sentenceCount(say) === 0 ? `${say}.` : say, written: true };
}

/** The step's written super (trimmed), or undefined when it has none. */
export function superOf(step, { lines } = {}) {
  const text = lineFor(step, lines)?.super;
  const label = typeof text === 'string' ? text.trim() : '';
  return label === '' ? undefined : label;
}
