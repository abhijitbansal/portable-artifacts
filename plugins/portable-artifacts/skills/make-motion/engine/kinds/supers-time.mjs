// The seconds of supers (supers.mjs draws them): how long one shows, and when each starts when several share a place. Pure, with
// no imports, so the walk's plan (walk-time.mjs) can count a super into a shot's length without loading the drawing.

/** The places a super may stand: next to its step's box, as a lower-third line, or as a small pill in a corner. */
export const PLACES = Object.freeze(['beside', 'lower', 'chip']);
/** The place of a super that names none. */
export const DEFAULT_PLACE = 'lower';
const SUPER_ID = /\.super\d+$/;
/** Is `id` the id of a super's card (`<shot>.super<k>`, the group holding its paper and text)? */
export const isSuperCard = (id) => SUPER_ID.test(id);
/** The longest text of one super, in characters, and the most supers a shot may carry. */
export const TEXT_MAX = 42;
export const SUPERS_MAX = 8;
/** Seconds a super takes to fade in, and to fade out (both inside its span). */
export const FADE = 0.3;
/** Seconds a super waits after the one before it in its place has gone. */
export const WAIT = 0.2;

const HOLD_MIN = 1.5; // s: the least a super shows
const READ_CHARS_PER_SECOND = 20;
const READ_LEAD = 0.5; // s added to the reading time

/** The place a super stands in: its own, else DEFAULT_PLACE. */
export const placeOf = (s) => s.place ?? DEFAULT_PLACE;

/** Seconds a super of `text` shows, fades included: the longer of 1.5 s and a twentieth of a second a character plus 0.5 s. */
export const holdSeconds = (text) => Math.max(HOLD_MIN, text.length / READ_CHARS_PER_SECOND + READ_LEAD);

/**
 * `supers` with the second each shows from and to: [{ ...super, place, from, to }], in the order given. A super starts at
 * `startOf(super)`; one shows at a time in each place, so a later one waits for the earlier one's `to` plus WAIT. Supers in
 * different places do not wait for each other.
 */
export function scheduleSupers(supers, startOf) {
  const order = supers.map((s, k) => ({ s, k, start: startOf(s) })).sort((a, b) => a.start - b.start || a.k - b.k);
  const free = new Map(); // place -> the earliest second the next super there may start
  const out = new Array(supers.length);
  for (const { s, k, start } of order) {
    const place = placeOf(s);
    const from = Math.max(start, free.get(place) ?? 0);
    const to = from + holdSeconds(s.text);
    free.set(place, to + WAIT);
    out[k] = { ...s, place, from, to };
  }
  return out;
}

/** Seconds into a still's shot (`screen`, `media`) that its first super without an `at` shows from. */
export const STILL_START = 0.4;

/**
 * The seconds each of a screen or media shot's `supers` ({ text, at?, place? }) shows, as [{ ...super, place, from, to }] in the
 * order given. A super with `at` starts on that second of the shot. One without starts STILL_START s into the shot, or, when an
 * earlier super stands in its place, WAIT after that one's end: these kinds time their own supers, so nothing is delayed past a
 * given `at` (supers that then share a place and a second are for stillOverlaps to name).
 */
export function stillSpans(supers) {
  const free = new Map(); // place -> the earliest second the next super without an `at` may start there
  return supers.map((s) => {
    const place = placeOf(s);
    const from = s.at ?? Math.max(STILL_START, free.get(place) ?? 0);
    const to = from + holdSeconds(s.text);
    free.set(place, to + WAIT);
    return { ...s, place, from, to };
  });
}

/** The second the last of a still's supers ends (0 for none): the least the shot may last. */
export const stillEnd = (supers) => Math.max(0, ...stillSpans(supers).map((s) => s.to));

/** [{ index, other }] for each super (by index in `spans`) that starts while an earlier one in its place is still up. */
export function stillOverlaps(spans) {
  return spans.flatMap((s, index) => {
    const other = spans.findIndex((o, i) => i < index && o.place === s.place && s.from < o.to && o.from < s.to);
    return other < 0 ? [] : [{ index, other }];
  });
}
