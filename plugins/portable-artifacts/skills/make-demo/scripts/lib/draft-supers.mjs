// Where the drafts put words that used to sit on cards: as `supers`, a few words over the product picture (make-motion references/walk.md, Supers).
// One table says which look takes supers on which kind of shot, so a draft emits none that make-motion would refuse; the rest is the walk shot's
// placement (the hook, the chapter chip, a fact with a step, a written line's super) and the hold rule the recording draft needs. Pure.
import { plainSay } from './say-markup.mjs';
import { cutAtWord } from './film-end.mjs';
import { superOf } from './say-line.mjs';
import { STILLS_LOOKS, STUDIO_FAMILY } from './schema.mjs';

export const SUPER_MAX = 42; // make-motion's text cap on a super
export const SUPERS_MAX = 8; // and its cap on the supers of one shot
// Which looks take supers on which kind of shot (make-motion's look data: the studio family on its walk; every stills look, `midnight`, `terminal` and
// `spark` included, on `kinds.screen.supers` and `kinds.media.supers`; `pop`, `marker` and the film's `studio` on screen and media none). A draft emits supers only
// where this table says so. Widen it with the looks a draft may pick (schema.mjs).
const LOOKS_BY_KIND = { walk: STUDIO_FAMILY, screen: STILLS_LOOKS, media: STILLS_LOOKS };
const CHIP_SEPARATOR = '·';
const HOLD_MIN = 1.5; // s: make-motion's hold of a super is max(1.5, characters / 20 + 0.5)
const CHARS_PER_SECOND = 20;
const HOLD_PAD = 0.5;
const MEDIA_SUPER_AT = 0.4; // s: a title super on a clip starts this far in (make-motion's own start for a super with no `at`)

export const takesSupers = (look, kind) => LOOKS_BY_KIND[kind]?.includes(look) === true;
export const noSupersNote = (look) => `look "${look}" takes no supers: the words stay on cards`;
export const HOOK_NOTE = `hook is over ${SUPER_MAX} characters: it stays a card`;

/** The note for written supers a look with no supers cannot show (they have no card to fall back to); `n` is how many. */
export const leftOutSupersNote = (look, n) => `look "${look}" takes no supers: ${n === 1 ? '1 written super is' : `${n} written supers are`} left out; use --look studio to show them`;

/** The note for written supers over the length make-motion takes (they have no card to fall back to); `n` is how many. */
export const overLengthNote = (n) => `${n === 1 ? '1 written super is' : `${n} written supers are`} over ${SUPER_MAX} characters and ${n === 1 ? 'is' : 'are'} left out: shorten ${n === 1 ? 'it' : 'them'}`;

/**
 * The one note a draft prints for the written supers it shows nowhere: `texts` are those of the steps the draft shows. A look that takes none leaves them
 * all out (`takes` false); else the ones over 42 characters are. [] when nothing is left out.
 */
export function writtenSupersNotes(texts, { look, takes }) {
  if (texts.length === 0) return [];
  if (!takes) return [leftOutSupersNote(look, texts.length)];
  const tooLong = texts.filter((text) => !fitsSuper(text)).length;
  return tooLong === 0 ? [] : [overLengthNote(tooLong)];
}

/** How long make-motion shows a super of this text, in seconds. */
export const holdSeconds = (text) => Math.max(HOLD_MIN, text.length / CHARS_PER_SECOND + HOLD_PAD);

// make-motion counts `text.length` (UTF-16 units: engine/kinds/supers.mjs), so a character outside the basic plane counts twice.
export const fitsSuper = (text) => text !== '' && text.length <= SUPER_MAX;

/** The hook as a super: its words as a reader sees them (no markup), or undefined when it is empty or over 42 characters (it stays a card). */
export function hookSuper(hook) {
  if (hook === undefined) return undefined;
  const text = plainSay(hook);
  return fitsSuper(text) ? text : undefined;
}

/** `1 of 3 · Title`, cut at a word to 42 characters; a title with no letter or digit gives the use case id. */
export function chapterChip(n, total, useCase) {
  const named = /[\p{L}\p{N}]/u.test(useCase.title) ? useCase.title : useCase.id;
  const text = `${n} of ${total} ${CHIP_SEPARATOR} ${named}`;
  let max = SUPER_MAX; // cutAtWord counts characters; a longer cut is tried again for each astral character in it
  let chip = cutAtWord(text, max);
  while (chip.length > SUPER_MAX && max > 1) chip = cutAtWord(text, (max -= 1));
  return chip;
}

// A fact's words as a super: its value, then its text (the same in `placeFacts`).
const factSuper = (fact) => (fact.value === undefined ? plainSay(fact.text) : `${fact.value} ${plainSay(fact.text)}`);

/**
 * Whether a film in a look with no supers kept a card that a look with supers would have placed on the product: a hook that fits as a super, or a
 * fact whose step has a box on screen (`drawn`, step ids) and whose words fit. The film then says so. A fact with no step, a hook or fact over 42
 * characters, and a written super (it has no card) are not counted; the use case chip is not a card either (the walk's own title names the use case).
 */
export const keptCards = ({ opening }, drawn) => {
  if (opening === undefined) return false;
  if (hookSuper(opening.hook) !== undefined) return true;
  return (opening.facts ?? []).some((fact) => fact.step !== undefined && drawn.has(fact.step) && fitsSuper(factSuper(fact)));
};

/**
 * A title as a super on a `media` shot (a clip is never stretched, so the super must end before it does): at 0.4 s, for as long as make-motion
 * holds it. -> { shot } with the super added, or { why }, the end of a note that begins with the title's name: the text is over 42 characters
 * or the clip is too short.
 */
export function titleOnMedia(shot, { text, place }) {
  const plain = plainSay(text);
  if (!fitsSuper(plain)) return { why: `is over ${SUPER_MAX} characters: it stays a card` };
  if (shot?.show !== 'media') return { why: 'stays a card: a card or a still comes before the first clip' };
  if (MEDIA_SUPER_AT + holdSeconds(plain) >= shot.hold) return { why: `stays a card: its first clip plays ${shot.hold} s, too short for a super` };
  return { shot: { ...shot, supers: [...(shot.supers ?? []), { text: plain, at: MEDIA_SUPER_AT, place }] } };
}

/**
 * The supers wanted on one walk shot, before the cap: the hook (lower) and the chapter chip on its first step, then each step's written super,
 * beside its box, or lower when the step has none (`drawn` is the set of step ids with a box on screen). One super a step and place: a later
 * one that would share them is left out, with a note. A written super over 42 characters is left out and counted in `tooLong` (the draft prints one note
 * for them all, `overLengthNote`). -> { wants: [{ text, step, place }], notes, tooLong }.
 */
export function walkSupers({ steps, drawn, lines, chip, hook }) {
  const wants = [];
  const notes = [];
  let tooLong = 0;
  const add = (text, step, place) => {
    if (wants.some((w) => w.step === step && w.place === place)) return false;
    wants.push({ text, step, place });
    return true;
  };
  if (hook !== undefined) add(hook, steps[0].id, 'lower');
  if (chip !== undefined) add(chip, steps[0].id, 'chip');
  for (const step of steps) {
    const text = superOf(step, { lines });
    const place = drawn.has(step.id) ? 'beside' : 'lower';
    if (text === undefined) continue;
    if (!fitsSuper(text)) tooLong += 1;
    else if (!add(text, step.id, place)) notes.push(`step ${step.id} super left out: its ${place} place is taken`);
  }
  return { wants, notes, tooLong };
}

/**
 * Facts with a `step` as `beside` supers on the walk shot that holds the step. `held` is [{ steps: [ids], wants }] and is changed. A fact stays a card
 * when it has no step, its text (`<value> <text>`) is over 42 characters, or its step is not in the film, has no box on screen or already has a
 * beside super. -> { stay: Set of fact indexes that stay cards, notes }.
 */
export function placeFacts(facts, held, drawn) {
  const stay = new Set();
  const notes = [];
  facts.forEach((fact, i) => {
    const text = factSuper(fact);
    const shot = held.find((h) => h.steps.includes(fact.step));
    let why = null;
    if (fact.step === undefined || !fitsSuper(text)) why = '';
    else if (shot === undefined) why = `step ${fact.step} is not in the film`;
    else if (!drawn.has(fact.step)) why = `step ${fact.step} has no box on screen to stand beside`;
    else if (shot.wants.some((w) => w.step === fact.step && w.place === 'beside')) why = `step ${fact.step} already has a beside super`;
    if (why === null) {
      shot.wants.push({ text, step: fact.step, place: 'beside', fact: i });
      return;
    }
    stay.add(i);
    if (why !== '') notes.push(`fact ${i + 1} stays a card: ${why}`);
  });
  return { stay, notes };
}

/**
 * One shot's supers in step order (a stable sort, so a step's own keep their order), at most 8. -> { supers, back, notes }: `back` is the indexes of facts
 * whose super fell past the cap (they go back to their cards), and the notes count what was left out.
 */
export function limitSupers({ id, steps, wants }) {
  const order = new Map(steps.map((step, i) => [step, i]));
  const sorted = [...wants].sort((a, b) => order.get(a.step) - order.get(b.step));
  const over = sorted.slice(SUPERS_MAX);
  const notes = over.length > 0 ? [`${id}: left out ${over.length} supers: a walk shot takes at most ${SUPERS_MAX}`] : [];
  const back = over.filter((w) => w.fact !== undefined).map((w) => w.fact);
  notes.push(...back.map((i) => `fact ${i + 1} stays a card: its super is past the cap of ${SUPERS_MAX} on ${id}`));
  return { supers: sorted.slice(0, SUPERS_MAX).map(({ fact: _fact, ...super_ }) => super_), back, notes };
}
