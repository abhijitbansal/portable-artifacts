// The draft film, by rule, from demo.json, its rows, scout.json and one take. Pure: no file, no clock, no model.
// It writes a make-motion film (version 2) with a made voice and a music bed: an opening (a statement, then a statement or number per fact), one `walk` shot per use case with
// one sentence per finished step, and a closing `end` card. In a look whose walk takes supers (the studio family: studio, midnight, terminal, spark) the words ride on the walk instead of cards
// (draft-supers.mjs): the hook, a `<n> of <N> · <title>` chip on each use case's first step, a fact with a `step`, and each written `brief.lines[step].super`;
// a hook over 42 characters and a fact that cannot ride keep their cards. A step's sentence is its written `say` from `brief.lines` (`lineOf`), else the
// placeholder; the words from the page (control names, typed values) pass through `sayLine`, so they add no sentence and no markup. The take must be of this plan: its `planKey` is `demo-<hash>` of the rows, and a demo.json whose bound
// fields (a step, origins, session, brand) changed after the take gives another hash and is refused.
import { asSentence, lineOf, sentenceCount, superOf } from './say-line.mjs';
import { FILM_LOOK, FILM_LOOKS, isStudioFamily, lookNote, recommendedLook } from './schema.mjs';
import { Refused } from './demo-out.mjs';
import { planProblems, skippedNotes } from './take-plan.mjs';
import { HARD, endShot } from './film-end.mjs';
import { HOOK_NOTE, chapterChip, hookSuper, keptCards, leftOutSupersNote, limitSupers, noSupersNote, overLengthNote, placeFacts, takesSupers, walkSupers } from './draft-supers.mjs';

const TITLE_MAX = 40;
const LABEL_MAX = 40;
// make-motion's cap (scripts/v2/spec.mjs SAY_MAX on every shot's say); unexported there, and test/film-draft.test.mjs reads the source to keep this
// equal to it. The end card's MARK_MAX lives in film-end.mjs.
const SAY_MAX = 400;
const LIFTABLE = new Set(['hover', 'show', 'type', 'select']); // a card, a field or a panel; a raised button reads badly
// The default sound (owner's phase 4 trial): a made voice reads each shot's say and a calm bed sits under it; no synthesised cues. A walk
// shot plays with a made voice, never with one recording (make-motion references/walk.md).
export const VOICE = { name: 'af_heart' };
// The bed by place of play: a film for social plays the promo's pulse; every other film, an onboarding one and a tour included, the calm drift.
// (Every promo is pulse: promo-draft.mjs.) The place wins over the length when a brief names both.
const CALM_BED = 'drift';
const LIVELY_BED = 'pulse';
const bedOf = (spec) => (spec.brief?.audience?.where === 'social' ? LIVELY_BED : CALM_BED);

const cut = (text, max) => [...text].slice(0, max).join('').trim();
export const withoutCut = ({ cut: _seam, ...shot }) => shot; // studio's seams come from the film's `cut`

/** The plan and fact problems of a draft ({ path, message } list); the promo reuses them. */
export function problems({ spec, rows, scout, take }) {
  const errors = planProblems({ spec, rows, take });
  const pages = new Set((scout.pages ?? []).map((p) => p.url));
  (spec.opening?.facts ?? []).forEach((fact, i) => {
    if (fact.from !== 'user' && !pages.has(fact.from)) errors.push({ path: `opening.facts[${i}].from`, message: 'is an address scout did not read; use a page of scout.json, or "user"' });
  });
  return errors;
}

// The opening's cards: the hook unless it rides the first walk shot as a super, and each fact unless its index is not in `keep` (it became a super).
function openingShots(opening, { hookCard, keep }) {
  if (opening === undefined) return [];
  const facts = (opening.facts ?? []).flatMap((fact, i) => {
    const id = `fact-${i + 1}`;
    if (!keep.has(i)) return [];
    // make-motion times a number card's label by its say: the label alone ends the shot before the label settles, so the say reads the value, then the text.
    if (fact.value === undefined) return [{ id, show: 'statement', say: asSentence(fact.text) }];
    return [{ id, show: 'number', value: fact.value, label: cut(fact.text, LABEL_MAX), say: asSentence(`${fact.value} ${fact.text}`) }];
  });
  return [...(hookCard ? [{ id: 'hook', show: 'statement', say: opening.hook }] : []), ...facts];
}

// make-motion's drawn-box rule (engine/kinds/walk-time.mjs hasDrawnBox): it refuses a lift or a spot on a step whose box has no area or lies wholly off the
// viewport. take-act records the box before any scroll, so a step below the fold has one outside the viewport.
export const isDrawn = (box, viewport) => box !== null && box.width > 0 && box.height > 0
  && box.x + box.width > 0 && box.x < viewport.width && box.y + box.height > 0 && box.y < viewport.height;

// The last finished step of the use case that has a drawn box and shows a card, a field or a panel; else none.
export const liftOf = (steps, viewport) => steps.findLast((s) => LIFTABLE.has(s.do) && isDrawn(s.box, viewport));

// The studio form: a full-bleed shot, no title (with two or more use cases a chip on the first step names each; with one, nothing does), and a spot where
// the keynote form has a lift (the studio look refuses a lift). The seam cuts come from the film's own `cut`, so the shot has none.
function studioWalkShot({ id, steps, lines, src, viewport }) {
  const spot = liftOf(steps, viewport);
  return {
    id,
    show: 'walk',
    src,
    frame: 'bleed',
    say: lines.join(' '),
    steps: steps.map((s) => ({ id: s.id })),
    ...(spot ? { spot: [{ step: spot.id }] } : {}),
  };
}

function walkShot({ id, useCase, steps, lines, src, viewport }) {
  const lift = liftOf(steps, viewport);
  return {
    id,
    show: 'walk',
    src,
    frame: 'window',
    title: cut(useCase.title, TITLE_MAX),
    say: lines.join(' '),
    steps: steps.map((s) => ({ id: s.id })),
    ...(lift ? { lift: [{ step: lift.id }] } : {}),
  };
}

// The steps in take order, grouped so each group's sentences joined by a space fit in make-motion's say cap; a sentence is never split.
// `picks` is one lineOf result per step; a chunk keeps each line's `written` flag beside it.
function chunksOf(steps, picks) {
  const chunks = [];
  let now = null;
  steps.forEach((step, i) => {
    if (now === null || now.lines.join(' ').length + 1 + picks[i].say.length > SAY_MAX) {
      now = { steps: [], lines: [], written: [] };
      chunks.push(now);
    }
    now.steps.push(step);
    now.lines.push(picks[i].say);
    now.written.push(picks[i].written);
  });
  return chunks;
}

/** The numbers (from 1) of the placeholder sentences in a shot's lines, which a written line may hold several of before the next. */
export function placeholderSentences(lines, written) {
  let seen = 0;
  const marks = [];
  lines.forEach((line, i) => {
    if (!written[i]) marks.push(seen + 1);
    seen += written[i] ? sentenceCount(line) : 1;
  });
  return marks;
}

// The cut into the first walk shot, when a shot comes before it (a film's first shot takes no cut). A use case too long for one say is several
// consecutive walk shots, uc-<id>, uc-<id>-2, ...; a number is skipped when it would be another use case's shot id. In studio no shot carries a cut and
// the words ride on the walk: `held` is, for each walk shot, its step ids and the supers wanted on it (before facts and the cap: `studioWords`). The
// chapter chip stands on the first shot of each use case when two or more play; `hook` on the first shot of the film.
function walkShots({ spec, rows, take }, { hasOpening, isStudio, onProduct, hook, drawn }) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const rowUseCase = new Map(rows.map((r) => [r.id, r.useCase]));
  const src = take.dir.split(/[\\/]/).at(-1);
  const reserved = new Set(spec.useCases.map((u) => `uc-${u.id}`));
  const stepsOf = (useCase) => take.steps.filter((s) => rowUseCase.get(s.id) === useCase.id);
  const played = spec.useCases.filter((u) => stepsOf(u).length > 0);
  const left = [];
  const notes = [];
  const shots = [];
  const held = [];
  const placeholders = []; // { shot: index in `shots`, sentence }: draftFilm moves the index past the opening
  let tooLong = 0; // written supers over 42 characters, left out: the draft prints one note for them
  for (const useCase of spec.useCases) {
    const steps = stepsOf(useCase);
    if (steps.length === 0) left.push(`use case ${useCase.id} left out: the take finished none of its steps`);
    let number = 1;
    for (const chunk of chunksOf(steps, steps.map((s) => lineOf(s, byId.get(s.id), { lines: spec.brief?.lines })))) {
      const first = number === 1;
      let id = first ? `uc-${useCase.id}` : `uc-${useCase.id}-${number}`;
      while (number > 1 && reserved.has(id)) id = `uc-${useCase.id}-${(number += 1)}`;
      number += 1;
      const make = isStudio ? studioWalkShot : walkShot;
      placeholders.push(...placeholderSentences(chunk.lines, chunk.written).map((sentence) => ({ shot: shots.length, sentence })));
      if (onProduct) {
        const chip = first && played.length > 1 ? chapterChip(played.indexOf(useCase) + 1, played.length, useCase) : undefined;
        const { wants, notes: dropped, tooLong: long } = walkSupers({ steps: chunk.steps, drawn, lines: spec.brief?.lines, chip, hook: shots.length === 0 ? hook : undefined });
        held.push({ id, steps: chunk.steps.map((s) => s.id), wants });
        notes.push(...dropped);
        tooLong += long;
      }
      shots.push(make({ id, useCase, steps: chunk.steps, lines: chunk.lines, src, viewport: take.viewport }));
    }
  }
  if (!isStudio && shots.length > 0 && hasOpening) shots[0] = { ...shots[0], cut: HARD };
  return { shots, left, placeholders, held, notes, tooLong };
}

// The studio walk's words: the facts that ride on a step join `held`, then each shot gets its supers, in step order and at most 8.
// -> { shots, keep: the fact indexes that stay cards, notes }.
function studioWords({ spec, walked, drawn }) {
  const { stay, notes } = placeFacts(spec.opening?.facts ?? [], walked.held, drawn);
  const shots = walked.shots.map((shot, i) => {
    const { supers, back, notes: capped } = limitSupers({ id: shot.id, steps: walked.held[i].steps, wants: walked.held[i].wants });
    notes.push(...capped);
    back.forEach((fact) => stay.add(fact));
    return supers.length === 0 ? shot : { ...shot, supers };
  });
  return { shots, keep: stay, notes };
}

/**
 * -> { film, notes, placeholders }. `spec` is a valid demo.json, `rows` its planRows rows, `scout` the parsed scout.json, `take` a readDemoTake result.
 * `placeholders` is [{ shot, sentence }]: the sentences that came from the placeholder, not from `brief.lines`, by index into `film.shots` and
 * number from 1 in the shot's say (the film file is not marked; `wordNotes` reads this list).
 * Throws a Refused (with { path, message } errors) for a take of another plan, a take step the plan lacks, or a fact from a page scout did not read.
 */
export function draftFilm({ spec, rows, scout, take }, { look: asked } = {}) {
  const errors = problems({ spec, rows, scout, take });
  if (errors.length > 0) throw new Refused(errors);
  const wanted = asked ?? spec.look ?? recommendedLook(spec) ?? FILM_LOOK; // `--look`, then demo.json's look, then the audience's look
  const look = FILM_LOOKS.includes(wanted) ? wanted : FILM_LOOK; // a look that draws no walk (a stills look) gives the studio film
  const isStudio = isStudioFamily(look);
  const onProduct = takesSupers(look, 'walk'); // the hook, chapters, facts and written supers ride on the walk; else they stay cards
  const drawn = new Set(take.steps.filter((s) => isDrawn(s.box, take.viewport)).map((s) => s.id));
  const hook = onProduct ? hookSuper(spec.opening?.hook) : undefined;
  const walked = walkShots({ spec, rows, take }, { hasOpening: spec.opening !== undefined, isStudio, onProduct, hook, drawn });
  const words = onProduct ? studioWords({ spec, walked, drawn }) : { shots: walked.shots, keep: new Set((spec.opening?.facts ?? []).keys()), notes: [] };
  const closes = spec.ending !== undefined || spec.rights === 'third-party';
  const end = closes ? [isStudio ? withoutCut(endShot(spec)) : endShot(spec)] : [];
  const hookCard = !(hook !== undefined && walked.held.length > 0);
  const opening = openingShots(spec.opening, { hookCard, keep: words.keep });
  const shots = [...opening, ...words.shots, ...end];
  const accent = spec.rights === 'third-party' ? undefined : spec.brand?.accent;
  const root = { version: 2, mode: 'pro', look, format: '16:9', ...(accent === undefined ? {} : { accent }) };
  // Studio: every seam is a hard cut (the root `cut`), captions on, sound on.
  const studioRoot = isStudio ? { cut: HARD, captions: true, sound: 'on' } : {};
  const film = { ...root, ...studioRoot, voice: { ...VOICE }, music: { bed: bedOf(spec) }, shots };
  const notes = [...walked.left, ...skippedNotes(take), ...walked.notes, ...words.notes];
  if (onProduct && spec.opening !== undefined && hook === undefined) notes.push(HOOK_NOTE);
  if (!onProduct && keptCards(spec, drawn)) notes.push(noSupersNote(look));
  const leftOut = onProduct ? 0 : take.steps.filter((s) => superOf(s, { lines: spec.brief?.lines }) !== undefined).length;
  if (leftOut > 0) notes.push(leftOutSupersNote(look, leftOut));
  if (walked.tooLong > 0) notes.push(overLengthNote(walked.tooLong));
  if (look !== wanted) notes.push(`look "${wanted}" draws no walk: the film uses ${FILM_LOOK}`);
  const note = lookNote(look);
  if (note !== null) notes.push(note);
  if (take.stoppedAt !== null) notes.push(`the take stopped at row ${take.stoppedAt}: the film plays the steps it finished`);
  if (spec.ending === undefined) notes.push(closes ? 'demo.json has no ending: the closing card carries only the source credit' : 'demo.json has no ending: the film has no closing card');
  const placeholders = walked.placeholders.map((p) => ({ ...p, shot: p.shot + opening.length }));
  return { film, notes, placeholders };
}
