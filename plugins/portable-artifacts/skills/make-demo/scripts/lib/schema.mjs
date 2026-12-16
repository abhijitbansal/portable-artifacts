// demo.json: the closed ajv schema (additionalProperties false everywhere) and the limits the semantic checks in spec.mjs use.
import { GENERATED_BY_SCHEMA } from '../../shared/provenance.mjs';

export const RIGHTS = ['own', 'permitted', 'third-party'];
export const VERBS = ['goto', 'click', 'hover', 'show', 'type', 'select', 'press', 'scroll', 'wait'];

export const LIMITS = {
  origins: 5, pages: 5, useCases: 5, steps: 20,
  viewportWidth: [320, 1920], viewportHeight: [320, 1200],
  waitSeconds: [0.1, 10],
  typedValue: 300, // characters in a `type` or `select` value: the plan page shows it whole
  hook: 120, facts: 3, factText: 80, ask: 60, say: 120, brandName: 40, // characters, or a count for facts
  briefProduct: 160, briefKnows: 120, briefAction: 60, briefWhy: 160, briefSay: 200, briefSuper: 42, // characters
  briefStories: 5,
  briefSeconds: [10, 300],
};

export const AUDIENCES = ['end-user', 'buyer', 'executive', 'developer', 'social'];
export const PLACES = ['website', 'social', 'sales', 'onboarding'];
export const LENGTH_TIERS = ['teaser', 'standard', 'tour'];

// The looks a draft may use: the film (a `walk` drawn full-bleed or in a window), and the stills promo and the recording (stills and clips).
// `midnight`, `terminal` and `spark` are in both, and are drawn as `studio` is: they are the studio family.
export const FILM_LOOKS = ['studio', 'keynote', 'desk', 'midnight', 'terminal', 'spark'];
export const STILLS_LOOKS = ['keynote', 'desk', 'cosmos', 'ledger', 'poster', 'midnight', 'terminal', 'spark'];
export const LOOKS = [...new Set([...FILM_LOOKS, ...STILLS_LOOKS])];
// The stills promo at 9:16: `midnight` and `terminal` have never been rendered tall, so they are kept out of it until they are (the 16:9 stills promo and the recording keep them).
export const TALL_LOOKS = STILLS_LOOKS.filter((look) => look !== 'midnight' && look !== 'terminal');
export const DEFAULT_LOOK = 'keynote'; // the recording draft, the recap and stills; the one listed look every form takes (in make-motion's look list)
export const FILM_LOOK = 'studio'; // the 16:9 film draft, when demo.json names no look
export const STUDIO_FAMILY = ['studio', 'midnight', 'terminal', 'spark']; // drawn with studio's walk: pushes, a spot, supers, one root cut
export const EXPERIMENTAL_LOOKS = ['midnight', 'terminal', 'spark']; // registered experimental in make-motion; `studio` has its own note
/** Whether a draft gives a look studio's walk and words (the one predicate every drafter branches on). */
export const isStudioFamily = (look) => STUDIO_FAMILY.includes(look);
/** The look the recap and stills use: a look `looks` (the stills looks) does not draw, such as studio, still gets keynote there. */
export const stillsLook = (spec, looks = STILLS_LOOKS) => (looks.includes(spec.look) ? spec.look : DEFAULT_LOOK);
/** The looks `--look` takes: a film the film looks; a promo at 16:9 every look (the studio family draws a walk, the rest stills); a promo at 9:16 the tall looks. */
export const looksFor = ({ promo, format = '9:16' }) => {
  if (!promo) return FILM_LOOKS;
  return format === '16:9' ? LOOKS : TALL_LOOKS;
};
// The look an audience suits, used only when neither `--look` nor demo.json names one. An end user and a buyer get the form's own default.
const LOOK_BY_AUDIENCE = new Map([['executive', 'midnight'], ['developer', 'terminal'], ['social', 'spark']]);
/** The look the brief's audience suggests, or undefined (no brief, no `who`, an audience the default suits, or at 9:16 a look that form does not draw). */
export const recommendedLook = (spec, { format = '16:9' } = {}) => {
  const look = LOOK_BY_AUDIENCE.get(spec.brief?.audience?.who);
  return format === '9:16' && !TALL_LOOKS.includes(look) ? undefined : look;
};
export const STUDIO_NOTE = 'look "studio" is experimental: it is not in make-motion\'s look list and may change';
/** The note on an experimental look (not studio): keynote is in make-motion's look list and in every form's list. */
export const experimentalNote = (look) => `look "${look}" is experimental: pass --look ${DEFAULT_LOOK} for a listed look`;
/** The note a draft carries for its look: studio's, an experimental look's, or null. */
export function lookNote(look) {
  if (look === 'studio') return STUDIO_NOTE;
  return EXPERIMENTAL_LOOKS.includes(look) ? experimentalNote(look) : null;
}
export const ACCENT_PATTERN = '^#[0-9a-f]{6}$';

// 40 characters, as make-motion's take.mjs and walk.mjs accept (a test compares the two): a longer id would pass here and fail at the film.
export const ID_PATTERN = '^[a-z][a-z0-9-]{0,39}$';
export const SESSION_PATTERN = '^[a-z0-9][a-z0-9-]{0,40}$';

const word = { type: 'string', minLength: 1 };
const id = { type: 'string', pattern: ID_PATTERN, description: 'lower-case letters, digits and hyphens, starting with a letter, up to 40 characters' };

// A control named as the digest lists it ({ role, name }) or by a css selector copied from the digest.
const TARGET_SCHEMA = {
  anyOf: [
    { type: 'object', additionalProperties: false, required: ['role', 'name'], properties: { role: word, name: word } },
    { type: 'object', additionalProperties: false, required: ['css'], properties: { css: word } },
  ],
};

const STEP_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'do'],
  properties: {
    id,
    do: { enum: VERBS },
    target: TARGET_SCHEMA,
    value: { type: ['string', 'number'] },
    intent: word,
  },
};

const USE_CASE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'title', 'steps'],
  properties: {
    id,
    title: word,
    goal: word,
    steps: { type: 'array', minItems: 1, maxItems: LIMITS.steps, items: STEP_SCHEMA },
  },
};

const text = (max) => ({ type: 'string', minLength: 1, maxLength: max });

// A fact for the film's opening: its words, an optional number to show big, and where it came from (the user, or a page of the site).
const FACT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['text', 'from'],
  properties: {
    text: text(LIMITS.factText),
    value: { type: 'number' },
    from: { type: 'string', pattern: '^(user|https?://.+)$', description: '"user", or an http or https address on an allowed origin' },
    step: { ...word, description: 'the id of the step this fact is about' },
  },
};

const OPENING_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['hook'],
  properties: {
    hook: text(LIMITS.hook),
    facts: { type: 'array', minItems: 1, maxItems: LIMITS.facts, items: FACT_SCHEMA },
  },
};

const ENDING_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['ask'],
  properties: { ask: text(LIMITS.ask), say: text(LIMITS.say) },
};

const BRAND_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  properties: {
    name: text(LIMITS.brandName),
    accent: { type: 'string', pattern: ACCENT_PATTERN, description: 'six lower-case hex digits after #' },
  },
};

// The brief: who the film is for, how long, which stories and the written lines. A word field, so every key is optional and none is bound by the plan hash.
// Which use case, step and origin a value names is checked in spec.mjs, and so is a story's required `useCase` and `why`.
const AUDIENCE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    who: { enum: AUDIENCES },
    knows: text(LIMITS.briefKnows),
    where: { enum: PLACES },
    action: text(LIMITS.briefAction),
  },
};

const STORY_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    useCase: word,
    why: text(LIMITS.briefWhy),
    evidence: { ...word, description: '"user", a path such as /features#waitlist, or an https address on an allowed origin' },
  },
};

const LINE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: { say: text(LIMITS.briefSay), super: text(LIMITS.briefSuper) },
};

const BRIEF_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    product: text(LIMITS.briefProduct),
    audience: AUDIENCE_SCHEMA,
    length: {
      anyOf: [
        { enum: LENGTH_TIERS },
        { type: 'integer', minimum: LIMITS.briefSeconds[0], maximum: LIMITS.briefSeconds[1] },
      ],
    },
    stories: { type: 'array', maxItems: LIMITS.briefStories, items: STORY_SCHEMA },
    // The keys are step ids; any key is read here, and one that is no step is a problem in spec.mjs.
    lines: { type: 'object', additionalProperties: LINE_SCHEMA },
  },
};

export const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['version', 'source', 'rights', 'useCases'],
  properties: {
    version: { const: 1 },
    source: { type: 'object', additionalProperties: false, required: ['url'], properties: { url: word } },
    origins: { type: 'array', minItems: 1, maxItems: LIMITS.origins, items: word },
    rights: { enum: RIGHTS },
    viewport: {
      type: 'object',
      additionalProperties: false,
      required: ['width', 'height'],
      properties: {
        width: { type: 'integer', minimum: LIMITS.viewportWidth[0], maximum: LIMITS.viewportWidth[1] },
        height: { type: 'integer', minimum: LIMITS.viewportHeight[0], maximum: LIMITS.viewportHeight[1] },
      },
    },
    session: { type: 'string', pattern: SESSION_PATTERN, description: 'lower-case letters, digits and hyphens, starting with a letter or digit, up to 41 characters' },
    pages: { type: 'array', maxItems: LIMITS.pages, items: word },
    useCases: { type: 'array', minItems: 1, maxItems: LIMITS.useCases, items: USE_CASE_SCHEMA },
    look: { enum: LOOKS },
    opening: OPENING_SCHEMA,
    ending: ENDING_SCHEMA,
    brand: BRAND_SCHEMA,
    brief: BRIEF_SCHEMA,
    generatedBy: GENERATED_BY_SCHEMA,
  },
};
