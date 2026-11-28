// The promo by rule, from demo.json, its rows, scout.json and one take. Pure: no file, no clock, no model.
// It writes a make-motion film (version 2) of: the hook (a statement), one `screen` still per chosen step (the step's settled frame, its box grown to a
// readable part), the recap board (a `free` shot of the frames on one grid, from 2 steps up), and the closing `end` card, over the drift bed with no voice. The first two use cases that have a usable step are used (or the
// ones --uses names), at most 6 steps in all. Page text reaches it only through the fields the draft film passes (hook, ending, brand); no control name or
// typed value is written. Every number comes from readDemoTake, which has range-checked it.
import { agentJson } from '../../shared/agent-text.mjs';
import { DEFAULT_LOOK } from './schema.mjs';
import { Refused } from './demo-out.mjs';
import { problems } from './film-draft.mjs';
import { HARD, endShot } from './film-end.mjs';
import { PART_MIN_CSS, partOf, textNote } from './promo-part.mjs';
import { recapShot } from './promo-recap.mjs';

export const PROMO_STEPS_MAX = 6;
export const PROMO_USES_MAX = 2;
const ECHO_MAX = 40;
const STEP_HOLD = 2.5;
const MUSIC = { bed: 'drift' };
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
  const usable = [];
  const notes = [];
  for (const step of take.steps.filter((s) => rowUseCase.get(s.id) === useCase.id)) {
    if (step.do === 'goto' && step.box === null) continue; // a page load has no box to show: not a step left out
    const part = step.box === null ? null : partOf(step.box, take.viewport, format);
    if (part !== null) usable.push({ step, part });
    else notes.push(step.box === null ? `step ${step.id} left out: it has no box` : `step ${step.id} left out: most of its box is off screen`);
  }
  return { useCase, usable, notes };
}

/** -> { chosen: [{ useCase, usable }], notes }: the named use cases, or the first two that have a usable step; the notes of the chosen ones only. */
function choose({ spec, rows, take, format, uses }) {
  const notes = [];
  const scanned = (useCase) => scan({ useCase, rows, take, format });
  const chosen = [];
  if (uses !== undefined) {
    for (const id of uses) chosen.push(scanned(spec.useCases.find((u) => u.id === id)));
    const empty = chosen.find((c) => c.usable.length === 0);
    if (empty) throw refuse('uses', `use case ${empty.useCase.id} has no step with a box on screen`);
  } else {
    for (const useCase of spec.useCases) {
      const found = scanned(useCase);
      if (found.usable.length === 0) notes.push(`use case ${useCase.id} left out: the take has no step of it with a box on screen`);
      else if (chosen.length >= PROMO_USES_MAX) notes.push(`use case ${useCase.id} left out: a promo holds at most ${PROMO_USES_MAX} use cases`);
      else chosen.push(found);
    }
  }
  return { chosen, notes: [...notes, ...chosen.flatMap((c) => c.notes)] };
}

/** -> [{ id, steps }]: how many of the kept steps each chosen use case holds (the cap drops the later steps). */
function usesHeld(chosen, kept) {
  let left = kept;
  return chosen.map((c) => {
    const steps = Math.min(c.usable.length, left);
    left -= steps;
    return { id: c.useCase.id, steps };
  });
}

function screenShots(steps, { take, hasHook }) {
  const folder = take.dir.split(/[\\/]/).at(-1);
  return steps.map(({ step, part }, k) => ({
    id: `step-${k + 1}`,
    show: 'screen',
    src: `${folder}/frames/${take.frames[step.settledIndex]}`,
    frame: 'window',
    regions: { part },
    zoom: 'part',
    hold: STEP_HOLD,
    ...(hasHook || k > 0 ? { cut: HARD } : {}),
  }));
}

/**
 * -> { film, notes, uses }; `uses` is [{ id, steps }], the steps the promo holds of each chosen use case. `spec` is a valid demo.json, `rows` its planRows rows, `scout` the parsed scout.json, `take` a readDemoTake result;
 * `options.format` is '9:16' (default) or '16:9', `options.uses` 1 or 2 use case ids. Throws a Refused (with { path, message } errors) for a take of
 * another plan, a fact from a page scout did not read, a bad option, or when no chosen use case has a step with a box on screen.
 */
export function draftPromo({ spec, rows, scout, take }, { format = '9:16', uses } = {}) {
  const errors = [...optionProblems(spec, format, uses), ...problems({ spec, rows, scout, take })];
  if (errors.length > 0) throw new Refused(errors);
  const { chosen, notes: choiceNotes } = choose({ spec, rows, take, format, uses });
  const all = chosen.flatMap((c) => c.usable);
  if (all.length === 0) throw refuse('take.steps', NO_STEPS);
  const steps = all.slice(0, PROMO_STEPS_MAX);
  const notes = [...choiceNotes];
  if (all.length > steps.length) notes.push(`the promo holds at most ${PROMO_STEPS_MAX} steps: left out ${all.slice(PROMO_STEPS_MAX).map((s) => s.step.id).join(', ')}`);
  for (const { step, part } of steps) {
    const note = textNote(step, part, take.viewport, format);
    if (note !== null) notes.push(note);
  }
  const hasHook = spec.opening !== undefined;
  if (!hasHook) notes.push('demo.json has no opening: the promo has no hook');
  else if ((spec.opening.facts ?? []).length > 0) notes.push("the opening's facts are left out of the promo: it keeps the hook only");
  if (take.stoppedAt !== null) notes.push(`the take stopped at row ${take.stoppedAt}: the promo uses the steps it finished`);
  const closes = spec.ending !== undefined || spec.rights === 'third-party';
  if (spec.ending === undefined) notes.push(closes ? 'demo.json has no ending: the closing card carries only the source credit' : 'demo.json has no ending: the promo has no closing card');
  const accent = spec.rights === 'third-party' ? undefined : spec.brand?.accent;
  const look = spec.look ?? DEFAULT_LOOK;
  const screens = screenShots(steps, { take, hasHook });
  const recap = recapShot(screens, { format, viewport: take.viewport, look, accent });
  const shots = [...(hasHook ? [{ id: 'hook', show: 'statement', say: spec.opening.hook }] : []), ...screens, ...(recap === null ? [] : [recap]), ...(closes ? [endShot(spec)] : [])];
  const film = { version: 2, mode: 'pro', look, format, ...(accent === undefined ? {} : { accent }), music: { ...MUSIC }, shots };
  return { film, notes, uses: usesHeld(chosen, steps.length) };
}
