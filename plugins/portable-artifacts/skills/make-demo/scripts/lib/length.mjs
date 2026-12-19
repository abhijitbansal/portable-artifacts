// The length a brief chooses and what it means: the budget of a tier or a number of seconds, the notes on a plan that is over it, the
// estimate of how long a drafted film plays and the target line film.mjs prints. Pure: no file, no clock, no model. Notes only, never a refusal.
// The tier figures are this skill's choices (references/brief.md says where the numbers come from).

export const BUDGETS = Object.freeze({
  teaser: Object.freeze({ seconds: Object.freeze([20, 30]), useCases: 1, steps: 4, words: 70 }),
  standard: Object.freeze({ seconds: Object.freeze([60, 90]), useCases: 3, steps: 12, words: 220 }),
  tour: Object.freeze({ seconds: Object.freeze([120, 180]), useCases: 5, steps: 24, words: 450 }),
});

const SECONDS_BAND = 0.15; // a number of seconds n plays n - 15% to n + 15%
const WORDS_PER_SECOND = 2.5; // the working figure for spoken pace (references/brief.md)
const SECONDS_PER_STEP = 7;
const SECONDS_PER_USE_CASE = 30;
const MIN_STEPS = 2;
const MIN_USE_CASES = 1;
const MAX_USE_CASES = 5;
const WALK_PAD = 2.5; // a walk shot's seconds on top of its steps or its words: the lead-in and the hold
const SHOT_MIN = 2.5;
const SHOT_PAD = 1; // any other shot: the words, then a beat
const TAKE_FPS = 30; // a take is stepped at this many frames a second (take-run.mjs FPS; take.json carries it, readDemoTake does not)
const PROMO_TIER = 'teaser';
const NO_BRIEF = 'no brief: words are placeholders';
const ESTIMATE = '(an estimate: make.mjs --outline gives the real length)';
const NO_LENGTH = 'no length chosen';
const RANGE_PAST = { over: ' — over', under: ' — under' };

/** The budget of a tier name or of a number of seconds: { seconds: [min, max], useCases, steps, words }; null for no length or one that is not known. */
export function budgetOf(length) {
  if (typeof length === 'string') return Object.hasOwn(BUDGETS, length) ? BUDGETS[length] : null;
  if (typeof length !== 'number' || !Number.isFinite(length)) return null;
  return {
    seconds: [Math.round(length * (1 - SECONDS_BAND)), Math.round(length * (1 + SECONDS_BAND))],
    useCases: Math.min(MAX_USE_CASES, Math.max(MIN_USE_CASES, Math.round(length / SECONDS_PER_USE_CASE))),
    steps: Math.max(MIN_STEPS, Math.round(length / SECONDS_PER_STEP)),
    words: Math.round(length * WORDS_PER_SECOND),
  };
}

/**
 * The length a promo is measured against: a promo of one use case aims at the teaser tier, whatever the brief chose for the film; a promo of two
 * is budgeted by no tier, so it is measured against the brief's length when there is one, else none (undefined).
 */
export const promoLength = (briefLength, useCount) => (useCount > 1 ? briefLength : PROMO_TIER);

/** `teaser`, or `45 s` for a number of seconds. */
export const lengthLabel = (length) => (typeof length === 'number' ? `${length} s` : String(length));

/** The notes on a plan: it has no brief, or it plans more steps or use cases than the chosen length's budget. [] when nothing is to say. */
export function planNotes(spec) {
  if (spec.brief === undefined) return [NO_BRIEF];
  const budget = budgetOf(spec.brief.length);
  if (budget === null) return [];
  const label = `length ${lengthLabel(spec.brief.length)}`;
  const steps = spec.useCases.reduce((sum, useCase) => sum + useCase.steps.length, 0);
  const notes = [];
  if (steps > budget.steps) notes.push(`${label}: ${steps} steps planned, the budget is ${budget.steps}`);
  if (spec.useCases.length > budget.useCases) notes.push(`${label}: ${spec.useCases.length} use cases planned, the budget is ${budget.useCases}`);
  return notes;
}

function wordsOf(say) {
  if (say === undefined) return 0;
  const text = Array.isArray(say) ? say.join(' ') : String(say);
  return text.split(/\s+/).filter(Boolean).length;
}

/**
 * { [walk shot id]: seconds } of a drafted film: the seconds of the take's steps in that shot, each from the frame the step began at to its
 * settled frame (`settledIndex + 1`) at TAKE_FPS. A step the take does not have adds nothing.
 */
export function stepSecondsOf(film, take) {
  const byId = new Map(take.steps.map((s) => [s.id, s]));
  const seconds = (step) => Math.max(0, step.settledIndex + 1 - step.startFrame) / TAKE_FPS;
  const entries = film.shots
    .filter((shot) => shot.show === 'walk')
    .map((shot) => [shot.id, shot.steps.reduce((sum, { id }) => sum + (byId.has(id) ? seconds(byId.get(id)) : 0), 0)]);
  return Object.fromEntries(entries);
}

function shotSeconds(shot, stepSeconds) {
  const spoken = wordsOf(shot.say) / WORDS_PER_SECOND;
  if (shot.show === 'walk') return Math.max(stepSeconds[shot.id] ?? 0, spoken) + WALK_PAD;
  if (shot.say === undefined && typeof shot.hold === 'number' && shot.hold > 0) return shot.hold; // a shot with no words plays as long as it is held
  return Math.max(SHOT_MIN, spoken + SHOT_PAD);
}

/** How long a drafted film plays, about, in whole seconds. `options.stepSeconds` maps a walk shot's id to the take's seconds of its steps; a walk shot missing from it counts its words only. */
export function estimateSeconds(film, { stepSeconds = {} } = {}) {
  return Math.round(film.shots.reduce((sum, shot) => sum + shotSeconds(shot, stepSeconds), 0));
}

const PRODUCT_KINDS = new Set(['walk', 'screen', 'media']); // the shots that show the product picture
const CLOSING_KIND = 'end'; // the closing card stays whatever the film does, so it is not counted as "no product"
const PRODUCT_SHARE_MAX = 0.1; // a tenth of the film may be cards

/**
 * The share (0 to 1) of a drafted film's estimated seconds that is in cards: shots that are neither a product kind (walk, screen, media) nor the closing
 * `end` card, over the film's seconds (the end card included). Same estimate as `estimateSeconds`, before it is rounded; `options.stepSeconds` as there.
 * 0 for a film with no seconds.
 */
export function productShare(film, { stepSeconds = {} } = {}) {
  let total = 0;
  let cards = 0;
  for (const shot of film.shots) {
    const seconds = shotSeconds(shot, stepSeconds);
    total += seconds;
    if (!PRODUCT_KINDS.has(shot.show) && shot.show !== CLOSING_KIND) cards += seconds;
  }
  return total === 0 ? 0 : cards / total;
}

/** The note film.mjs prints when more than a tenth of the film has no product on screen; null when the share is within it. */
export const productNote = (share) => (share > PRODUCT_SHARE_MAX ? `${Math.round(share * 100)}% of the film has no product on screen; aim for a tenth` : null);

/** The line film.mjs prints after a draft: the target of the chosen length beside the estimate, with over or under when the draft is outside it. */
export function targetLine(length, film, options = {}) {
  const drafted = estimateSeconds(film, options);
  const budget = budgetOf(length);
  const about = `drafted about ${drafted} s ${ESTIMATE}`;
  if (budget === null) return `${NO_LENGTH}; ${about}`;
  const [min, max] = budget.seconds;
  const target = typeof length === 'number' ? `target ${length} s (${min} to ${max} s)` : `target ${length} ${min} to ${max} s`;
  if (drafted > max) return `${target}; ${about}${RANGE_PAST.over}`;
  if (drafted < min) return `${target}; ${about}${RANGE_PAST.under}`;
  return `${target}; ${about}`;
}
