// demo.json: loading and the layered validation (closed schema, then origins, pages, ids, and what each verb needs).
// Nothing here reads a page: a step is checked against the file alone.
import fs from 'node:fs';
import path from 'node:path';
import Ajv from 'ajv';
import { formatAjvErrors, makeResult } from '../../shared/errors.mjs';
import { UsageError } from '../../shared/cli.mjs';
import { agentJson, agentText } from '../../shared/agent-text.mjs';
import { SCHEMA, LIMITS } from './schema.mjs';
import { sentenceCount, unpairedMark } from './say-markup.mjs';

export { UsageError };

const ajv = new Ajv({ allErrors: true, strict: true, verbose: true, allowUnionTypes: true });
const validateSchema = ajv.compile(SCHEMA);
const MASK_REMOVED = 'mask is no longer used: remove it';
const ECHO_MAX = 80; // the longest user text an error message echoes (see agent-text.mjs)
const echo = (value) => agentJson(value, { max: ECHO_MAX });

export function loadSpec(file) {
  const abs = path.resolve(file);
  let text;
  try {
    text = fs.readFileSync(abs, 'utf8');
  } catch (e) {
    throw new UsageError(`cannot read ${file}: ${e.code ?? e.message}`);
  }
  try {
    return { spec: JSON.parse(text), dir: path.dirname(abs) };
  } catch (e) {
    throw new UsageError(`${file} is not valid JSON: ${e.message}`);
  }
}

function parseHttp(address, base) {
  try {
    const url = new URL(address, base);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** True for a bare http(s) origin such as "https://example.test": no path, no trailing slash. */
export const isBareOrigin = (origin) => typeof origin === 'string' && parseHttp(origin)?.origin === origin;

/** The origins the demo may visit: `origins` as written, else the origin of `source.url`; [] when neither is usable. */
export function originsOf(spec) {
  if (Array.isArray(spec?.origins)) return spec.origins.filter((o) => typeof o === 'string');
  const own = typeof spec?.source?.url === 'string' ? parseHttp(spec.source.url) : null;
  return own ? [own.origin] : [];
}

// An address (absolute, or a path on the start URL) that must sit on an allowed origin.
function insideOrigins(address, spec) {
  const url = typeof address === 'string' ? parseHttp(address, spec.source.url) : null;
  return url !== null && originsOf(spec).includes(url.origin);
}

// True for an address that carries a user name or password: demo.json never holds one, and an error never echoes it.
const hasUserinfo = (address, base) => {
  const url = typeof address === 'string' ? parseHttp(address, base) : null;
  return url !== null && (url.username !== '' || url.password !== '');
};
const USERINFO_MESSAGE = 'must not hold a user name or password; sign in with session.mjs instead';

function checkOrigins(errors, spec) {
  const own = parseHttp(spec.source.url);
  if (hasUserinfo(spec.source.url, spec.source.url)) errors.push({ path: 'source.url', message: USERINFO_MESSAGE });
  else if (!own) errors.push({ path: 'source.url', message: `must be an http or https address, got ${echo(spec.source.url)}` });
  (spec.origins ?? []).forEach((origin, i) => {
    if (!isBareOrigin(origin)) errors.push({ path: `origins[${i}]`, message: `must be a bare http or https origin such as "https://example.test" (no path, no trailing slash), got ${echo(origin)}` });
  });
  if (own && !originsOf(spec).includes(own.origin)) errors.push({ path: 'origins', message: `must include the origin of source.url, ${own.origin}` });
}

function checkPages(errors, spec) {
  (spec.pages ?? []).forEach((page, i) => {
    if (hasUserinfo(page, spec.source.url)) errors.push({ path: `pages[${i}]`, message: USERINFO_MESSAGE });
    else if (!insideOrigins(page, spec)) errors.push({ path: `pages[${i}]`, message: `${echo(page)} is not on an allowed origin; allowed: ${originsOf(spec).join(', ')}` });
  });
}

// ---- steps -----------------------------------------------------------------------------------------------------------

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const isText = (v) => typeof v === 'string' && v.length > 0;

// A `press` value: Control, Meta, Alt or Shift prefixes joined with +, then one key name. Anything else is text, and text goes in `type`.
const NAMED_KEYS = new Set(['Enter', 'Tab', 'Escape', 'Space', 'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const MODIFIERS = new Set(['Control', 'Meta', 'Alt', 'Shift']);
const SUBMIT_KEYS = new Set(['Enter', 'Space']);
const isKeyName = (key) => NAMED_KEYS.has(key) || /^F(?:[1-9]|1[0-2])$/.test(key) || /^[A-Za-z0-9]$/.test(key);

/** The key of a chord such as "Control+a" ("a"), or null when the value is not a key or chord name. */
function keyOf(value) {
  const parts = String(value).split('+');
  const key = parts.pop();
  return isKeyName(key) && parts.every((p) => MODIFIERS.has(p)) ? key : null;
}

// What each verb needs of target, value and intent. `at` is the step's path.
const NEEDS = {
  goto: (step, at, errors, spec) => {
    if (!isText(step.value)) errors.push({ path: `${at}.value`, message: 'goto needs a value: an address or a path on an allowed origin' });
    else if (hasUserinfo(step.value, spec.source.url)) errors.push({ path: `${at}.value`, message: USERINFO_MESSAGE });
    else if (!insideOrigins(step.value, spec)) errors.push({ path: `${at}.value`, message: `${echo(step.value)} is not on an allowed origin; allowed: ${originsOf(spec).join(', ')}` });
  },
  click: (step, at, errors) => needTargetOrIntent(step, at, errors),
  hover: (step, at, errors) => needTargetOrIntent(step, at, errors),
  show: (step, at, errors) => needTargetOrIntent(step, at, errors),
  type: (step, at, errors) => needTargetAndValue(step, at, errors),
  select: (step, at, errors) => needTargetAndValue(step, at, errors),
  press: (step, at, errors) => {
    if (!isText(step.value)) return errors.push({ path: `${at}.value`, message: 'press needs a value: the key, such as "Tab"' });
    const key = keyOf(step.value);
    if (key === null) errors.push({ path: `${at}.value`, message: `press takes a key or chord name (Tab, Escape, Control+a, ...), not text to type` });
    else if (SUBMIT_KEYS.has(key) && step.target === undefined) errors.push({ path: `${at}.target`, message: `${key} needs a target: it may submit a form, so the plan must say which control` });
  },
  scroll: (step, at, errors) => {
    if (step.value !== undefined && !isNumber(step.value)) errors.push({ path: `${at}.value`, message: 'scroll takes a number of pixels' });
    else if (step.target === undefined && step.value === undefined) errors.push({ path: at, message: 'scroll needs a target, or a value in pixels' });
  },
  wait: (step, at, errors) => {
    const [min, max] = LIMITS.waitSeconds;
    if (!isNumber(step.value) || step.value < min || step.value > max) errors.push({ path: `${at}.value`, message: `wait needs a value in seconds, ${min} to ${max}` });
  },
};

function needTargetOrIntent(step, at, errors) {
  if (step.target === undefined && step.intent === undefined) errors.push({ path: at, message: `${step.do} needs a target, or an intent for a screen not seen yet` });
}

function needTargetAndValue(step, at, errors) {
  if (step.intent !== undefined) return;
  if (step.target === undefined) errors.push({ path: `${at}.target`, message: `${step.do} needs a target (or an intent alone)` });
  if (!isText(step.value)) errors.push({ path: `${at}.value`, message: `${step.do} needs a value (or an intent alone)` });
  else if (/\p{Cc}/u.test(step.value)) errors.push({ path: `${at}.value`, message: `${step.do} takes no control character (a newline or tab could submit or move on)` });
  else if ([...step.value].length > LIMITS.typedValue) errors.push({ path: `${at}.value`, message: `${step.do} takes at most ${LIMITS.typedValue} characters, so the plan page can show the whole value` });
}

function checkStep(errors, spec, step, at) {
  if (step.intent !== undefined && (step.target !== undefined || step.value !== undefined)) {
    errors.push({ path: `${at}.intent`, message: 'an intent stands alone: remove the target and the value, or remove the intent' });
    return;
  }
  if (Object.hasOwn(NEEDS, step.do)) NEEDS[step.do](step, at, errors, spec);
}

function checkUseCases(errors, spec) {
  const seen = new Set();
  const claim = (id, at) => {
    if (seen.has(id)) errors.push({ path: at, message: `the id ${echo(id)} is used twice; ids are unique across the file` });
    seen.add(id);
  };
  spec.useCases.forEach((useCase, i) => {
    const base = `useCases[${i}]`;
    claim(useCase.id, `${base}.id`);
    useCase.steps.forEach((step, j) => {
      const at = `${base}.steps[${j}]`;
      claim(step.id, `${at}.id`);
      if (j === 0 && step.do !== 'goto') errors.push({ path: at, message: 'each use case starts with a goto' });
      checkStep(errors, spec, step, at);
    });
  });
}

// ---- brand and opening facts ---------------------------------------------------------------------------------------------

// A fact's `from` is "user" or an address on an allowed origin, signed in or out.
// Whether the address is a page scout read is checked where scout.json is read.
function checkFacts(errors, spec, stepIds) {
  (spec.opening?.facts ?? []).forEach((fact, i) => {
    if (fact.step !== undefined && !stepIds.has(fact.step)) errors.push({ path: `opening.facts[${i}].step`, message: `no step ${echo(fact.step)}` });
    const at = `opening.facts[${i}].from`;
    if (fact.from === 'user') return;
    if (hasUserinfo(fact.from, spec.source.url)) errors.push({ path: at, message: USERINFO_MESSAGE });
    else if (!insideOrigins(fact.from, spec)) errors.push({ path: at, message: `${echo(fact.from)} is not on an allowed origin; allowed: ${originsOf(spec).join(', ')}` });
  });
}

// ---- brief ---------------------------------------------------------------------------------------------------------------

// A story's evidence is "user", a path on the start URL's origin, or a full http(s) address whose origin is one of the allowed origins (the
// scheme is part of the origin, so a demo on http://localhost:4000 cites http://localhost:4000/pricing); anything else is not on the origins.
function checkEvidence(errors, spec, evidence, at) {
  if (evidence === 'user') return;
  const isAddress = evidence.startsWith('/') || /^https?:\/\//.test(evidence);
  if (isAddress && hasUserinfo(evidence, spec.source.url)) errors.push({ path: at, message: USERINFO_MESSAGE });
  else if (!isAddress || !insideOrigins(evidence, spec)) errors.push({ path: at, message: "not on this demo's origins" });
}

function checkBrief(errors, spec, stepIds) {
  const useCaseIds = new Set(spec.useCases.map((u) => u.id));
  (spec.brief?.stories ?? []).forEach((story, i) => {
    if (story.useCase === undefined) errors.push({ path: `brief.stories[${i}].useCase`, message: 'a story needs a use case: the id of a use case in this file' });
    else if (!useCaseIds.has(story.useCase)) errors.push({ path: `brief.stories[${i}].useCase`, message: `no use case ${echo(story.useCase)}` });
    if (story.why === undefined) errors.push({ path: `brief.stories[${i}].why`, message: 'a story needs a why: one line on why this viewer cares' });
    if (story.evidence !== undefined) checkEvidence(errors, spec, story.evidence, `brief.stories[${i}].evidence`);
  });
  for (const [key, line] of Object.entries(spec.brief?.lines ?? {})) {
    const at = `brief.lines.${agentText(key, { max: ECHO_MAX })}`;
    if (!stepIds.has(key)) errors.push({ path: at, message: `no step ${echo(key)}` });
    if (line.say !== undefined) checkSay(errors, line.say, `${at}.say`);
    if (line.super !== undefined) checkSuper(errors, line.super, `${at}.super`);
  }
}

// make-motion counts a super's text as `text.length` (UTF-16 units: engine/kinds/supers.mjs TEXT_MAX) and ajv's maxLength counts characters, so an
// astral character (an emoji) is one to the schema and two to make-motion: the same cap is checked again here in make-motion's unit.
function checkSuper(errors, text, at) {
  if (text.trim().length > LIMITS.briefSuper) errors.push({ path: at, message: `is ${text.trim().length} characters as make-motion counts them (an emoji is two); at most ${LIMITS.briefSuper}: shorten it` });
}

// A written `say` is make-motion narration markup, and a walk shot speaks one sentence per step: it holds one sentence as make-motion counts them (none
// is fine: the drafter adds the full stop), and its * and _ pair. Otherwise make-motion refuses the drafted film.
function checkSay(errors, say, at) {
  const count = sentenceCount(say.trim());
  if (count > 1) errors.push({ path: at, message: `${count} sentences; write one sentence a step` });
  if (unpairedMark(say)) errors.push({ path: at, message: 'an unpaired * or _' });
}

function checkBrand(errors, spec) {
  if (spec.brand !== undefined && spec.rights === 'third-party') errors.push({ path: 'brand', message: "a third party's brand is not taken: remove brand" });
}

/**
 * Validate a parsed demo.json. Returns { ok, errors: [{ path, message }] }, plus `warnings` when there are any.
 * Never throws on bad input: a spec that is not an object is a list of errors.
 */
export function validateSpec(input) {
  const errors = [];
  let spec = input;
  if (input !== null && typeof input === 'object' && Object.hasOwn(input, 'mask')) {
    const { mask: _removed, ...rest } = input; // the one message stands for the key: the schema no longer knows it
    errors.push({ path: 'mask', message: MASK_REMOVED });
    spec = rest;
  }
  if (!validateSchema(spec)) return makeResult([...errors, ...formatAjvErrors(validateSchema.errors)]);
  checkOrigins(errors, spec);
  checkPages(errors, spec);
  checkUseCases(errors, spec);
  const stepIds = new Set(spec.useCases.flatMap((u) => u.steps.map((s) => s.id)));
  checkFacts(errors, spec, stepIds);
  checkBrief(errors, spec, stepIds);
  checkBrand(errors, spec);
  return makeResult(errors);
}
