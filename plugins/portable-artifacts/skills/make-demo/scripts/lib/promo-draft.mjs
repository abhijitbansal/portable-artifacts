// The promo by rule, from demo.json, its rows, scout.json and one take. Pure: no file, no clock, no model.
// The look is `options.look` (--look), else demo.json's, else the one the brief's audience suggests (schema.mjs). At 16:9 with a studio-family look (studio, the default
// there, midnight, terminal, spark) it is the studio promo instead: a directed `walk` of the first 2 usable steps of each chosen use case
// (the hook a lower super on the first, a chapter chip on each of two, and the written supers of the steps it keeps, placed as the film places them), the close, with the made voice and the pulse bed (see studioPromo). The studio form writes page text into its walk `say`, so
// control names and typed values are spoken and, with captions on, burned on screen. Everything below is the stills form: every other format and look,
// drawn in one of the stills looks (a look that draws no stills, studio, is drawn in keynote, and so are midnight and terminal at 9:16, where they have not been drawn); the stills are narrated too, with captions off.
// It writes a make-motion film (version 2) of: the hook (a lower super on the first screen, or a statement when it is over 42 characters), one `screen` still per chosen step (the frame where its box is: the start frame if the box moved, the act's frame for a click or press on a link or form control, else the settled frame; its box grown to a
// readable part; narrated with the step's sentence, which sets its length), the recap board (a `free` shot of the frames on one grid, from 2 steps up, no sentence), and the closing `end` card, with the made voice over the pulse bed. A step whose picture and part are the same as the step before it is left out. One use case is used (the teaser tier's budget): the first story's when it has a usable step, else the first
// that has one, or the one or two --uses names. At most 4 steps for one use case, 6 for two (up to 3 each, then the free slots go to whichever has more). In the stills form page text reaches the film through the fields the draft film passes (hook, ending, brand) and through each
// screen's `say` (the step's sentence: written in brief.lines, else the placeholder with its control name and typed value, as `sayLine` makes it safe); captions are off, so it is heard and not shown. Every number comes from readDemoTake, which has range-checked it.
import { agentJson } from '../../shared/agent-text.mjs';
import { FILM_LOOK, STILLS_LOOKS, TALL_LOOKS, isStudioFamily, lookNote, recommendedLook, stillsLook } from './schema.mjs';
import { BUDGETS } from './length.mjs';
import { Refused } from './demo-out.mjs';
import { lineOf, superOf } from './say-line.mjs';
import { HOOK_NOTE, chapterChip, fitsSuper, hookSuper, limitSupers, noSupersNote, overLengthNote, takesSupers, walkSupers, writtenSupersNotes } from './draft-supers.mjs';
import { VOICE, isDrawn, liftOf, placeholderSentences, problems, withoutCut } from './film-draft.mjs';
import { skippedNotes } from './take-plan.mjs';
import { HARD, endShot } from './film-end.mjs';
import { PART_MIN_CSS, partOf, textNote } from './promo-part.mjs';
import { recapShot } from './promo-recap.mjs';

export const PROMO_STEPS_MAX = 6; // two named use cases
export const PROMO_STEPS_DEFAULT = BUDGETS.teaser.steps; // one use case: the default, or one named
export const PROMO_USES_MAX = 2;
const ECHO_MAX = 40;
const MUSIC = { bed: 'pulse' }; // drift's open-fifth pad reads as ominous under a short promo; pulse is a light kick and tick
const STUDIO_STEPS = 2; // the studio promo plays the first 2 usable steps of each use case
// The 9:16 promo falls back to keynote for a look it does not draw: studio draws no stills; midnight and terminal have not been drawn tall.
const keynoteStillsNote = (look) => `the 9:16 promo is drawn in keynote: ${look === 'studio' ? 'studio draws no stills' : `look "${look}" is not drawn at 9:16`}`;
const NO_STEPS = 'a promo needs at least one step with a box on screen; the chosen use cases have none';

const refuse = (path, message) => new Refused({ path, message });

function optionProblems(spec, format, uses) {
  const errors = [];
  if (!Object.hasOwn(PART_MIN_CSS, format)) errors.push({ path: 'format', message: `${agentJson(format, { max: ECHO_MAX })} is not a promo format; use ${Object.keys(PART_MIN_CSS).join(' or ')}` });
  if (uses === undefined) return errors;
  const ids = spec.useCases.map((u) => u.id);
  const own = `this demo's use cases are: ${ids.join(', ')}`;
  if (!Array.isArray(uses) || uses.length < 1 || uses.length > PROMO_USES_MAX) errors.push({ path: 'uses', message: `name 1 or ${PROMO_USES_MAX} use cases; ${own}` });
  else if (new Set(uses).size !== uses.length) errors.push({ path: 'uses', message: `name each use case once; ${own}` });
  else uses.forEach((id) => { if (!ids.includes(id)) errors.push({ path: 'uses', message: `use case ${agentJson(id, { max: ECHO_MAX })} is not in this demo; ${own}` }); });
  return errors;
}

/** The use case's usable steps, in take order, each with its part; `notes` are the lines for the steps left out. */
function scan({ useCase, rows, take, format }) {
  const rowUseCase = new Map(rows.map((r) => [r.id, r.useCase]));
  const rowOf = new Map(rows.map((r) => [r.id, r]));
  const usable = [];
  const notes = [];
  for (const step of take.steps.filter((s) => rowUseCase.get(s.id) === useCase.id)) {
    if (step.do === 'goto' && step.box === null) continue; // a page load has no box to show: not a step left out
    const part = step.box === null ? null : partOf(step.box, take.viewport, format);
    if (part === null) {
      notes.push(step.box === null ? `step ${step.id} left out: it has no box` : `step ${step.id} left out: most of its box is off screen`);
      continue;
    }
    const row = rowOf.get(step.id);
    const before = usable.at(-1);
    // A hover settled on a link, then the click on it (shown at its act frame), give the same still twice.
    if (before !== undefined && pictureOf(before.step, before.row, take) === pictureOf(step, row, take) && before.part.join() === part.join()) {
      notes.push(`step ${step.id} left out: it shows the same picture as step ${before.step.id}`);
      continue;
    }
    usable.push({ step, part, row });
  }
  return { useCase, usable, notes };
}

/**
 * -> { chosen: [{ useCase, usable }], notes }: the named use cases, or one: the first story's when it has a usable step, else the first use case
 * that has one (the teaser budget is one use case). The notes are those of the chosen ones, and for the others why they are left out.
 */
function choose({ spec, rows, take, format, uses }) {
  const notes = [];
  const scanned = (useCase) => scan({ useCase, rows, take, format });
  if (uses !== undefined) {
    const chosen = uses.map((id) => scanned(spec.useCases.find((u) => u.id === id)));
    const empty = chosen.find((c) => c.usable.length === 0);
    if (empty) throw refuse('uses', `use case ${empty.useCase.id} has no step with a box on screen`);
    return { chosen, notes: chosen.flatMap((c) => c.notes) };
  }
  const found = spec.useCases.map(scanned);
  const storyId = spec.brief?.stories?.[0]?.useCase;
  const usable = found.filter((f) => f.usable.length > 0);
  const pick = usable.find((f) => f.useCase.id === storyId) ?? usable[0];
  for (const f of found) {
    if (f.usable.length === 0) notes.push(`use case ${f.useCase.id} left out: the take has no step of it with a box on screen`);
    else if (f !== pick) notes.push(`use case ${f.useCase.id} left out: a promo holds one use case by default; --uses names up to ${PROMO_USES_MAX}`);
  }
  return { chosen: pick === undefined ? [] : [pick], notes: [...notes, ...(pick?.notes ?? [])] };
}

const stepCap = (chosen) => (chosen.length > 1 ? PROMO_STEPS_MAX : PROMO_STEPS_DEFAULT);

/**
 * -> [{ id, kept, left }]: the slots shared by the chosen use cases: PROMO_STEPS_MAX for two, PROMO_STEPS_DEFAULT for one. Each takes up to ceil(max / count) of its steps, then the slots
 * still free go to the remaining steps of the use cases in order, so a chosen use case with a usable step is never held at 0. Order is kept.
 */
function share(chosen) {
  const cap = stepCap(chosen);
  const each = Math.ceil(cap / chosen.length);
  const counts = chosen.map((c) => Math.min(c.usable.length, each));
  let spare = cap - counts.reduce((sum, n) => sum + n, 0);
  chosen.forEach((c, i) => {
    const more = Math.min(c.usable.length - counts[i], spare);
    counts[i] += more;
    spare -= more;
  });
  return chosen.map((c, i) => ({ id: c.useCase.id, kept: c.usable.slice(0, counts[i]), left: c.usable.slice(counts[i]) }));
}

// A click or press on a link or a form control may leave the page: its settled frame may show the next page, where the box is not.
const mayLeave = (step, row) => (step.do === 'click' || step.do === 'press') && (row?.control?.kind === 'link' || (row?.control?.formAction ?? null) !== null);

/** The frame number of the step's picture: where the box was when it moved, the act's frame when it may leave the page, else the settled result. */
function pictureFrame(step, row) {
  if (step.boxMoved) return step.startFrame;
  if (mayLeave(step, row)) return step.actFrame;
  return step.settledIndex + 1;
}

/** The file name of the step's picture in the take's frames: frame k is frames[k - 1]; frame 0 is before the first picture. */
const pictureOf = (step, row, take) => take.frames[Math.max(pictureFrame(step, row), 1) - 1];

// The screen's supers, all `lower`, in the order they play: the hook on the first screen when it rides as a super, then the step's written super.
function screenSupers({ step, k, hook, lines, onScreen }) {
  if (!onScreen) return {};
  const texts = [...(k === 0 && hook !== undefined ? [hook] : []), ...[superOf(step, { lines })].filter((t) => t !== undefined && fitsSuper(t))];
  return texts.length === 0 ? {} : { supers: texts.map((text) => ({ text, place: 'lower' })) };
}

// One `screen` still per step, narrated with the step's sentence (its length is the sentence's: a shot takes `say` or `hold`, never both).
// -> { screens, placeholders }: the placeholder sentences by index into the film's shots (the hook card, when there is one, comes first).
function screenShots(steps, { take, hookCard, hook, lines, onScreen }) {
  const folder = take.dir.split(/[\\/]/).at(-1);
  const picks = steps.map(({ step, row }) => lineOf(step, row, { lines }));
  const screens = steps.map(({ step, part, row }, k) => ({
    id: `step-${k + 1}`,
    show: 'screen',
    src: `${folder}/frames/${pictureOf(step, row, take)}`,
    frame: 'window',
    regions: { part },
    zoom: 'part',
    say: picks[k].say,
    ...screenSupers({ step, k, hook, lines, onScreen }),
    ...(hookCard || k > 0 ? { cut: HARD } : {}),
  }));
  const first = hookCard ? 1 : 0;
  const placeholders = picks.flatMap((p, k) => (p.written ? [] : [{ shot: first + k, sentence: 1 }]));
  return { screens, placeholders };
}

/** The hook, opening-facts, take-stopped and ending notes, the same in both forms. */
function closingNotes({ spec, take, hasHook, closes }) {
  const notes = [];
  if (!hasHook) notes.push('demo.json has no opening: the promo has no hook');
  else if ((spec.opening.facts ?? []).length > 0) notes.push("the opening's facts are left out of the promo: it keeps the hook only");
  if (take.stoppedAt !== null) notes.push(`the take stopped at row ${take.stoppedAt}: the promo uses the steps it finished`);
  if (spec.ending === undefined) notes.push(closes ? 'demo.json has no ending: the closing card carries only the source credit' : 'demo.json has no ending: the promo has no closing card');
  return notes;
}

// The walk shot's supers, placed as the film places them (draft-supers.mjs walkSupers and limitSupers): the hook (lower) on the first walk's first step, with two use
// cases the chapter chip (`1 of 2 · Title`) on each walk's first step, then the written super of each step the excerpt keeps (beside its box, else lower).
// -> { words: { supers } or {}, notes, tooLong }: `tooLong` counts the written supers over 42 characters, which the promo reports in one note.
function walkWords({ id, excerpt, useCase }, { k, total, hook, drawn, lines }) {
  const steps = excerpt.map(({ step }) => step);
  const chip = total > 1 ? chapterChip(k + 1, total, useCase) : undefined;
  const { wants, notes, tooLong } = walkSupers({ steps, drawn, lines, chip, hook: k === 0 ? hook : undefined });
  const { supers, notes: capped } = limitSupers({ id, steps: steps.map((s) => s.id), wants });
  return { words: supers.length === 0 ? {} : { supers }, notes: [...notes, ...capped], tooLong };
}

// The studio form: per chosen use case, a walk of its first STUDIO_STEPS usable steps. The hook rides on the first walk as a super (a statement card
// only when it is over 42 characters) and each use case's chapter is a chip on its walk, none for one use case.
// The spot goes on the excerpt's last hover, show, type or select step (the film's lift rule), else none. The seams come from the film's `cut`, so no shot has one.
// -> { shots, placeholders, notes }: the placeholder sentences by index into `shots` and number from 1 (the same list draftFilm returns), and the notes on the supers left out.
function studioShots(excerpts, { rows, take, hookCard, hook, closes, spec }) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const src = take.dir.split(/[\\/]/).at(-1);
  const head = hookCard ? [{ id: 'hook', show: 'statement', say: spec.opening.hook }] : [];
  const drawn = new Set(excerpts.flatMap(({ excerpt }) => excerpt.filter(({ step }) => isDrawn(step.box, take.viewport)).map(({ step }) => step.id)));
  const placeholders = [];
  const notes = [];
  let tooLong = 0;
  const walks = excerpts.map((one, k) => {
    const { useCase, excerpt } = one;
    const spot = liftOf(excerpt.map(({ step }) => step), take.viewport);
    const picks = excerpt.map(({ step }) => lineOf(step, byId.get(step.id), { lines: spec.brief?.lines }));
    const at = head.length + k; // the hook card, when there is one, then each earlier walk
    placeholders.push(...placeholderSentences(picks.map((p) => p.say), picks.map((p) => p.written)).map((sentence) => ({ shot: at, sentence })));
    const id = `uc-${useCase.id}`;
    const placed = walkWords({ id, ...one }, { k, total: excerpts.length, hook, drawn, lines: spec.brief?.lines });
    notes.push(...placed.notes);
    tooLong += placed.tooLong;
    return {
      id,
      show: 'walk',
      src,
      frame: 'bleed',
      say: picks.map((p) => p.say).join(' '),
      steps: excerpt.map(({ step }) => ({ id: step.id })),
      ...(spot ? { spot: [{ step: spot.id }] } : {}),
      ...placed.words,
    };
  });
  if (tooLong > 0) notes.push(overLengthNote(tooLong));
  return { shots: [...head, ...walks, ...(closes ? [withoutCut(endShot(spec))] : [])], placeholders, notes };
}

function studioPromo({ spec, rows, take, chosen, choiceNotes, hasHook, closes, accent, look }) {
  const excerpts = chosen.map(({ useCase, usable }) => ({ useCase, usable, excerpt: usable.slice(0, STUDIO_STEPS) }));
  const notes = [lookNote(look), ...choiceNotes, ...skippedNotes(take)];
  for (const { useCase, usable } of excerpts) {
    if (usable.length > STUDIO_STEPS) notes.push(`use case ${useCase.id}: the studio promo plays its first ${STUDIO_STEPS} steps`);
  }
  notes.push(...closingNotes({ spec, take, hasHook, closes }));
  const hook = hookSuper(spec.opening?.hook);
  const hookCard = hasHook && hook === undefined;
  if (hookCard) notes.push(HOOK_NOTE);
  const { shots, placeholders, notes: supersNotes } = studioShots(excerpts, { rows, take, hookCard, hook, closes, spec });
  notes.push(...supersNotes);
  const film = {
    version: 2, mode: 'pro', look, format: '16:9', ...(accent === undefined ? {} : { accent }), cut: HARD, captions: true, sound: 'on', voice: { ...VOICE }, music: { ...MUSIC }, shots,
  };
  return { film, notes, uses: excerpts.map(({ useCase, excerpt }) => ({ id: useCase.id, steps: excerpt.length })), placeholders };
}

/**
 * -> { film, notes, uses, placeholders }; `uses` is [{ id, steps }], the steps the promo holds of each chosen use case; `placeholders` is the
 * film's own list ([{ shot, sentence }], film-draft.mjs), empty for the stills form. `spec` is a valid demo.json, `rows` its planRows rows, `scout` the parsed scout.json, `take` a readDemoTake result;
 * `options.format` is '9:16' (default) or '16:9', `options.uses` 1 or 2 use case ids. Throws a Refused (with { path, message } errors) for a take of
 * another plan, a fact from a page scout did not read, a bad option, or when no chosen use case has a step with a box on screen.
 */
export function draftPromo({ spec, rows, scout, take }, { format = '9:16', uses, look: asked } = {}) {
  const errors = [...optionProblems(spec, format, uses), ...problems({ spec, rows, scout, take })];
  if (errors.length > 0) throw new Refused(errors);
  const { chosen, notes: choiceNotes } = choose({ spec, rows, take, format, uses });
  const all = chosen.flatMap((c) => c.usable);
  if (all.length === 0) throw refuse('take.steps', NO_STEPS);
  const hasHook = spec.opening !== undefined;
  const closes = spec.ending !== undefined || spec.rights === 'third-party';
  const accent = spec.rights === 'third-party' ? undefined : spec.brand?.accent;
  const wanted = asked ?? spec.look ?? recommendedLook(spec, { format }); // `--look`, then demo.json's look, then the audience's look; none means the form's own default
  if (format === '16:9' && (wanted === undefined || isStudioFamily(wanted))) return studioPromo({ spec, rows, take, chosen, choiceNotes, hasHook, closes, accent, look: wanted ?? FILM_LOOK });
  const shared = share(chosen);
  const steps = shared.flatMap((u) => u.kept);
  const left = shared.flatMap((u) => u.left);
  const notes = [...choiceNotes, ...skippedNotes(take)];
  if (left.length > 0) notes.push(`the promo holds at most ${stepCap(chosen)} steps: left out ${left.map((s) => s.step.id).join(', ')}`);
  for (const { step, part } of steps) {
    const note = textNote(step, part, take.viewport, format);
    if (note !== null) notes.push(note);
  }
  const look = stillsLook({ look: wanted }, format === '9:16' ? TALL_LOOKS : STILLS_LOOKS);
  if (wanted !== undefined && look !== wanted) notes.push(keynoteStillsNote(wanted));
  const note = lookNote(look);
  if (note !== null) notes.push(note);
  notes.push(...closingNotes({ spec, take, hasHook, closes }));
  // The hook rides on the first screen as a super, unless it is over 42 characters or the look takes no supers on a screen (every stills look does
  // today: that fallback to cards is for a look that does not, see draft-supers.mjs).
  const onScreen = takesSupers(look, 'screen');
  const hook = onScreen ? hookSuper(spec.opening?.hook) : undefined;
  const hookCard = hasHook && hook === undefined;
  if (hookCard) notes.push(onScreen ? HOOK_NOTE : noSupersNote(look));
  const written = steps.map(({ step }) => superOf(step, { lines: spec.brief?.lines })).filter((t) => t !== undefined); // only the steps the promo shows
  notes.push(...writtenSupersNotes(written, { look, takes: onScreen }));
  const { screens, placeholders } = screenShots(steps, { take, hookCard, hook, lines: spec.brief?.lines, onScreen });
  const recap = recapShot(screens, { format, viewport: take.viewport, look, accent });
  const shots = [...(hookCard ? [{ id: 'hook', show: 'statement', say: spec.opening.hook }] : []), ...screens, ...(recap === null ? [] : [recap]), ...(closes ? [endShot(spec)] : [])];
  const film = { version: 2, mode: 'pro', look, format, ...(accent === undefined ? {} : { accent }), voice: { ...VOICE }, music: { ...MUSIC }, shots };
  return { film, notes, uses: shared.map((u) => ({ id: u.id, steps: u.kept.length })), placeholders };
}
