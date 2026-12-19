// The closing card of a film or a promo, by rule, and the hard cut both use at the seams into the product and out of it. Moved out of film-draft.mjs
// unchanged so the promo reuses it. Pure: no file, no clock, no model.
import { hostOf } from './take-plan.mjs';

// make-motion's cap (engine/kinds/end.mjs MARK_MAX on the end card's mark); unexported there, and test/film-draft.test.mjs reads the source to keep
// this equal to it.
const MARK_MAX = 32;
const SOURCE_LABEL = 'Source: ';
// The seams into the product and out of it are hard cuts: in the walk look gate a dissolve laid the opening's type over the page and a fade
// dipped through a blank frame (phase 4 gate record).
export const HARD = 'cut';

const sayName = (text) => text.replace(/[^\p{L}\p{N} ,'-]+/gu, ' ').replace(/ +/g, ' ').trim();
const HALF_ESCAPE = /\\(?:u(?:\{[0-9a-f]*)?)?$/i; // the stub of a \u{202e} escape that a cut left at the end

/** `text` cut to at most `max` characters at a word (a single long word is cut hard), with no trailing space and no half escape. */
export function cutAtWord(text, max) {
  const chars = [...text.replace(/\s+/g, ' ').trim()];
  if (chars.length <= max) return chars.join('');
  let head = chars.slice(0, max).join('');
  const space = head.lastIndexOf(' ');
  if (chars[max] !== ' ' && space > 0) head = head.slice(0, space);
  return head.replace(HALF_ESCAPE, '').trim();
}

// The end card's mark, cut to make-motion's cap: the source credit for a third party (the host part is cut, "Source: " stays), else the brand
// name; none when the name has no letter or digit. Never an empty string.
function markOf(spec) {
  if (spec.rights === 'third-party') return `${SOURCE_LABEL}${cutAtWord(hostOf(spec), MARK_MAX - SOURCE_LABEL.length).replace(/[.:-]+$/, '')}`;
  const name = spec.brand?.name;
  if (name === undefined || sayName(name) === '') return undefined;
  return cutAtWord(name, MARK_MAX) || undefined;
}

/** The closing `end` card: a third-party demo always closes on the credit, with no ending too (then no ask: the end card takes none). */
export function endShot(spec) {
  const { ending, brand } = spec;
  const thirdParty = spec.rights === 'third-party';
  const name = brand?.name === undefined ? hostOf(spec) : sayName(brand.name) || hostOf(spec);
  const mark = markOf(spec);
  const say = ending?.say ?? (ending === undefined ? `Shown from ${hostOf(spec)}.` : `That is ${thirdParty ? hostOf(spec) : name}.`);
  return { id: 'close', show: 'end', cut: HARD, say, ...(ending?.ask === undefined ? {} : { ask: ending.ask }), ...(mark === undefined ? {} : { mark }) };
}
