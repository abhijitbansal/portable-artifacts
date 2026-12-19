// Supers on the stills: the `screen` kind (a screenshot) and the `media` kind (a photo or a video clip). A super here is
// { text, at?, place? }: `at` is seconds from the shot's start (a super without it plays in its place's order, from 0.4 s in:
// supers-time.mjs stillSpans), `place` is `lower` (default) or `chip`; `beside` and `step` belong to a walk's steps. The look's data
// is the walk's (`kinds.<kind>.supers`, supers.mjs), the drawing supers.mjs's own (superNodes), so the three kinds share one plate,
// one type scale and one safe area. A still stretches to its last super (stillMinSeconds, the kind's `minSeconds`); a clip never
// stretches, so a super past its end is refused. Pure and DOM-free.
import { kindData, supportsKind } from '../looks/index.mjs';
import { SUPERS_MAX, TEXT_MAX, stillEnd, stillOverlaps, stillSpans } from './supers-time.mjs';
import { NOT_BLANK } from './shared.mjs';
import { superArea, superNodes } from './supers.mjs';

/** The places a super may stand on a screen or media shot. */
export const STILL_PLACES = Object.freeze(['lower', 'chip']);
const BESIDE_REFUSED = 'beside needs a walk step';
const RECORDED = 'supers need the shot to stretch to them, which a film narrated by one recording cannot do: use a made voice, or no voice';
const SUPER_TEXT = /\.super(\d+)\.text$/;
const SECOND_DECIMALS = 2;
const END_SLACK = 1e-9; // s: a super that ends this close past the clip's end still fits

/**
 * The schema of a still's `supers`. The count, the text length and the place are the kind's own refusals (stillSuperProblems), so
 * their messages reach the author; `step` is accepted by the schema only so that refusal can say what it is for.
 */
export const STILL_SUPERS_SCHEMA = Object.freeze({
  type: 'array',
  items: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string', minLength: 1, pattern: NOT_BLANK }, at: { type: 'number', minimum: 0 }, place: { type: 'string', pattern: NOT_BLANK }, step: {} } },
});

const secs = (t) => `${Number(t.toFixed(SECOND_DECIMALS))} s`;

// Supers with a text and, where given, a numeric `at` (the validator names any other; timing reads only these).
const isReadable = (supers) => supers.every((s) => typeof s?.text === 'string' && (s.at === undefined || typeof s.at === 'number'));

function itemProblems(s, i) {
  const found = [];
  if (typeof s.text === 'string' && s.text.length > TEXT_MAX) found.push({ path: `supers[${i}].text`, message: `text is ${s.text.length} characters; at most ${TEXT_MAX}: shorten it` });
  if (s.step !== undefined) found.push({ path: `supers[${i}].step`, message: 'step is a walk field: time a super on this shot with at, the seconds from its start' });
  if (s.place === 'beside') found.push({ path: `supers[${i}].place`, message: BESIDE_REFUSED });
  else if (s.place !== undefined && !STILL_PLACES.includes(s.place)) found.push({ path: `supers[${i}].place`, message: `place ${JSON.stringify(s.place)} is not one of ${STILL_PLACES.join(', ')}` });
  return found;
}

// Supers that share a place and a second: the later one is refused at its `at`.
function overlapProblems(spans) {
  return stillOverlaps(spans).map(({ index, other }) => ({
    path: `supers[${index}].at`,
    message: `starts at ${secs(spans[index].from)} while supers[${other}] is still up in ${spans[index].place} until ${secs(spans[other].to)}: start it from ${secs(spans[other].to)}, or give it the other place`,
  }));
}

// A clip's end (`limit`, seconds from the shot's start): a super that ends after it is refused, naming the seconds.
const clipProblems = (spans, limit) => (limit === undefined ? [] : spans.flatMap((s, i) => (s.to > limit + 1e-9
  ? [{ path: `supers[${i}].at`, message: `ends at ${secs(s.to)}, after the clip ends at ${secs(limit)}; a clip shot is never stretched: start it sooner or shorten its text` }] : [])));

/**
 * What stops `shot.supers` from being drawn on a screen or media shot, as { path, message } with paths from the shot: a look that
 * draws none on this kind (`look`, the kind `kind`), a film narrated by one recording (`recording`), more than SUPERS_MAX, a text
 * over TEXT_MAX characters, a `step`, a place that is `beside` ("beside needs a walk step") or not lower or chip, two supers in
 * one place at one time, and, for a clip whose length the shot gives (`clipSeconds`, its out less its in), a super that ends
 * after it. A shot with no supers is never judged.
 */
export function stillSuperProblems(shot, { look, kind, recording, clipSeconds }) {
  const supers = shot.supers ?? [];
  if (supers.length === 0 || !look || !supportsKind(look, kind)) return [];
  if (kindData(look, kind).supers === undefined) return [{ path: 'supers', message: `look "${look.name}" draws no supers on ${kind}: leave supers out` }];
  if (recording === true) return [{ path: 'supers', message: RECORDED }];
  const count = supers.length > SUPERS_MAX ? [{ path: 'supers', message: `${supers.length} supers; at most ${SUPERS_MAX}` }] : [];
  const items = supers.flatMap(itemProblems);
  const spans = isReadable(supers) ? stillSpans(supers) : [];
  return [...count, ...items, ...overlapProblems(spans), ...clipProblems(spans, clipSeconds)];
}

/**
 * The supers of a clip shot that end after the clip's decoded length or after the shot itself, as { path: 'supers[k]', message }
 * with paths from the shot. The clip's length is known only once it is decoded (scripts/v2/clips.mjs prepareClips): `from`,
 * `count` and `fps` are the decode's (its first second in the file, its frame count, its rate), so the clip lasts to the sooner of
 * the last frame and the shot's `out`, from its `in`. `shotSeconds` is the shot's length on the timeline, when that is final: a
 * clip is never stretched, so a super still up when the shot ends is refused too (the message names the shorter of the two). The
 * same lengths the page draws the supers against (media.mjs clipLimit), so what passes here never throws there.
 */
export function clipSuperProblems(shot, { from, count, fps, shotSeconds = Infinity }) {
  const supers = shot.supers ?? [];
  if (supers.length === 0 || !isReadable(supers)) return [];
  const clipLasts = Math.min(from + count / fps, shot.out ?? Infinity) - (shot.in ?? 0);
  const [lasts, what, fix] = shotSeconds < clipLasts ? [shotSeconds, 'shot', 'hold the shot longer'] : [clipLasts, 'clip', 'trim less'];
  return stillSpans(supers).flatMap((s, k) => (s.to > lasts + END_SLACK
    ? [{ path: `supers[${k}]`, message: `ends at ${secs(s.to)} but the ${what} lasts ${secs(lasts)}; shorten the text, move it earlier or ${fix}` }] : []));
}

/** The least seconds a still shot lasts for its supers (the kind's `minSeconds`): the second the last one ends; 0 for none. */
export const stillMinSeconds = (shot) => (isReadable(shot.supers ?? []) ? stillEnd(shot.supers ?? []) : 0);

/**
 * The nodes of a screen or media shot's supers: superNodes over the shot's stillSpans, in the safe area above the caption band
 * (superArea of `ctx`), a lower kept above `avoid` (the boxes of the kind's own caption card). `limit` is the second the picture
 * ends at, for a clip, and an error is thrown for a super that ends after it (the validator says so first where the shot gives
 * the clip's length). It is a plain Error, not a RangeError: the session reports only `page.evaluate: Error: ` as a finding
 * (scripts/v2/session.mjs PAGE_THROWN), any other name as a machine fault. None for a shot with no supers.
 */
export function stillSuperNodes(shot, ctx, { kind, avoid = [], limit }) {
  if ((shot.supers ?? []).length === 0) return [];
  const spans = stillSpans(shot.supers);
  const late = limit === undefined ? -1 : spans.findIndex((s) => s.to > limit + 1e-9);
  if (late >= 0) throw new Error(`supers[${late}]: ends at ${secs(spans[late].to)}, after the clip's shot ends at ${secs(limit)}; a clip shot is never stretched: start it sooner, shorten its text or lengthen the shot`);
  const { look, unit, canvas, measure, seed, fps } = ctx;
  return superNodes(spans, { id: shot.id, style: kindData(look, kind).supers, look, unit, canvas, measure, seed, fps, area: superArea(ctx), avoid });
}

/** The field of the shot a super's text node shows (`supers[k].text`), for the kind's nodeField; undefined for any other node. */
export function superField(shot, id) {
  const found = id.startsWith(`${shot.id}.`) ? SUPER_TEXT.exec(id.slice(shot.id.length)) : null;
  return found === null ? undefined : `supers[${found[1]}].text`;
}
