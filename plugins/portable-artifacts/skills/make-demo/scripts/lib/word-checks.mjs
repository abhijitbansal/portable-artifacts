// Cheap checks on the words of a drafted film or promo, as notes the agent fixes in `brief.lines`. Pure: no file, no clock.
// Three faults: placeholder sentences left in (one note per shot; the drafter knows which: it passes them in, the film file is not marked), a super over
// SUPER_WORDS_MAX words, and a super that repeats the narration; a `chip` super is exempt from both. (A written line of more than one sentence is a spec problem, not a note: spec.mjs.)
// Each note starts with the shot's path, in the bracket form the rest of make-demo's problems use: `shots[<i>].say: ...`.

const SUPER_WORDS_MAX = 7;
const REPEAT_MIN_WORDS = 3; // a super of one or two words never counts as a repeat
const CHIP_PLACE = 'chip'; // chips are skipped by both super checks
const NOT_WORD = /[^\p{L}\p{N}\s]+/gu;

// Lower-case, everything but letters, digits and spaces stripped, spaces collapsed, as a word list.
const wordsOf = (text) => String(text).toLowerCase().replace(NOT_WORD, '').split(/\s+/).filter((w) => w !== '');

// Whether `needle` appears in `hay` as one unbroken run of words.
function hasRun(hay, needle) {
  for (let at = 0; at + needle.length <= hay.length; at += 1) {
    if (needle.every((word, k) => hay[at + k] === word)) return true;
  }
  return false;
}

const sayText = (say) => (Array.isArray(say) ? say.join(' ') : say);

// One note per shot, however many of its sentences are placeholders: a demo with no written lines would otherwise print one per sentence.
const placeholderNote = (path, count) => (count === 1
  ? `${path}.say: 1 placeholder sentence: write it for the viewer`
  : `${path}.say: ${count} placeholder sentences: write them for the viewer`);

function superNotes(shot, path) {
  const spoken = typeof shot.say === 'string' || Array.isArray(shot.say) ? wordsOf(sayText(shot.say)) : [];
  const notes = [];
  (shot.supers ?? []).forEach((one, j) => {
    if (typeof one?.text !== 'string') return;
    if (one.place === CHIP_PLACE) return; // a chip is a label the drafter made ("2 of 3 · title"), not copy the agent wrote
    const count = one.text.trim().split(/\s+/).filter((w) => w !== '').length;
    if (count > SUPER_WORDS_MAX) notes.push(`${path}.supers[${j}]: ${count} words; keep a super to ${SUPER_WORDS_MAX}`);
    const words = wordsOf(one.text);
    if (words.length >= REPEAT_MIN_WORDS && hasRun(spoken, words)) notes.push(`${path}.supers[${j}]: repeats the narration`);
  });
  return notes;
}

/**
 * -> string[]: one note per fault, in shot order. `shots` is a film's shot list; `placeholders` is [{ shot, sentence }] from the drafter (the shot's
 * index, the sentence's number from 1).
 */
export function wordNotes({ shots, placeholders = [] } = {}) {
  return shots.flatMap((shot, i) => {
    const marks = placeholders.filter((m) => m.shot === i);
    const path = `shots[${i}]`;
    return [...(marks.length === 0 ? [] : [placeholderNote(path, marks.length)]), ...superNotes(shot, path)];
  });
}
