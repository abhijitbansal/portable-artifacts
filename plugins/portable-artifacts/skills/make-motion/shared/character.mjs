// Theme character: the parts of a theme's look that are not colour or type, read from shared/character/<theme>.json
// and turned into CSS custom properties. Each skill keeps its own selectors and only reads the properties.
// Zero dependencies: skills with different lockfiles import this file from their own shared/ copy.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listThemes, loadTheme, ThemeError } from './theme.mjs';
import { contrastRatio, mixHex } from './contrast.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CHARACTER = path.join(HERE, 'character');
const NAME = /^[a-z][a-z0-9-]*$/;

export const FAMILIES = Object.freeze(['dusk', 'press', 'poster']);
export const CLASSIC = 'classic';
export const NUMERALS = Object.freeze(['outline-float', 'margin', 'outline-left', 'none']);
export const SHADOW_KINDS = Object.freeze(['hard', 'soft', 'none']);
export const DECK_ART = Object.freeze(['bleed', 'card']);
const HEAD_CASES = Object.freeze(['none', 'uppercase', 'lowercase', 'capitalize']);

// Theme token -> CSS custom property, for the tokens a pack may name (card inks, scrim, shadow ink).
const CSS_NAME = Object.freeze({ page: '--page', surface: '--surface', text: '--text', text2: '--text-2', text3: '--text-3', accent: '--accent', glow: '--glow' });

const deepFreeze = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
};

export const DEFAULT_CHARACTER = deepFreeze({
  summary: '',
  suits: '',
  family: CLASSIC,
  knobs: null,
  phone: null,
  cardInk: null,
  scrim: { token: 'page', alpha: 0.84, inks: ['text', 'text2'] },
  shadow: { kind: 'soft' },
  numeral: 'none',
  kpi: { pageTilePx: 246, deckTilePx: 246 },
  deckArt: 'card',
});

/** A pack that fails validation: the message names the pack and each field, `problems` lists them. */
export class CharacterError extends Error {
  constructor(name, problems) {
    super(`character pack "${name}" is invalid:\n  ${problems.join('\n  ')}`);
    this.name = 'CharacterError';
    this.problems = problems;
  }
}

/**
 * The pack of a shipped theme, merged over DEFAULT_CHARACTER and validated (schema, enums, ranges and the family, numeral
 * and shadow combinations the CSS can draw), so a bad pack stops here with a CharacterError instead of writing
 * `undefined` or NaN into a page. An unknown theme name throws ThemeError (like loadTheme); a shipped theme with no pack
 * file (a user-added theme, a stale copy) is plain classic: DEFAULT_CHARACTER. `read` is injectable so the missing-file
 * case is testable.
 */
export function loadCharacter(name, { read = fs.readFileSync } = {}) {
  const available = listThemes();
  if (!NAME.test(String(name)) || !available.includes(name)) throw new ThemeError(name, available);
  let raw;
  try {
    raw = read(path.join(CHARACTER, `${name}.json`), 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') return DEFAULT_CHARACTER;
    throw err;
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new CharacterError(name, [`${name}: the pack file is not valid JSON (${err.message})`]);
  }
  const character = { ...DEFAULT_CHARACTER, ...(parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}) };
  const problems = schemaProblems(name, character, loadTheme(name));
  if (problems.length > 0) throw new CharacterError(name, problems);
  return deepFreeze(character);
}

/** The character of a loaded theme object; DEFAULT_CHARACTER when the name is missing or not shipped. Never throws on a name. */
export function characterFor(theme) {
  const name = theme?.name;
  if (typeof name !== 'string' || !listThemes().includes(name)) return DEFAULT_CHARACTER;
  return loadCharacter(name);
}

const inkVar = (ink) => `var(${CSS_NAME[ink]})`;

function shadowValue(shadow) {
  if (shadow.kind === 'none') return 'none';
  if (shadow.kind === 'soft') return 'var(--elev-1)'; // the level the page's cards already carry: soft is the classic look
  return `${shadow.x}px ${shadow.y}px 0 ${inkVar(shadow.ink)}`;
}

const inkPair = ([bg, fg]) => `--card-bg:${inkVar(bg)};--card-fg:${inkVar(fg)}`;

/**
 * The pack's custom properties, one block per line: the knobs (and the card shadow) at `scope`, the phone step-down in a
 * max-width 640px media query, then the card inks on the same selectors themeCss() uses for its modes.
 * '' when knobs and cardInk are both null (a pack with no character, DEFAULT_CHARACTER).
 * `elevation: true` is for skills that draw soft elevation only (dashboard, diagram, scene): a hard shadow is written as
 * the card level (`var(--elev-1)`) and the phone step-down is left out; `none` still removes the shadow. It also writes
 * `--float-shadow` (the popover level, `var(--elev-2)`, or `none`) for floating panels that carry a border of their own.
 */
export function characterCss(character, { scope = ':root', elevation = false } = {}) {
  const { knobs, phone, cardInk, shadow } = character;
  const lines = [];
  if (knobs) {
    const display = knobs.displayScale === 1 ? 'var(--fs-display)' : `calc(var(--fs-display) * ${knobs.displayScale})`;
    const cardShadow = elevation && shadow.kind === 'hard' ? 'var(--elev-1)' : shadowValue(shadow);
    const floatShadow = elevation ? `;--float-shadow:${shadow.kind === 'none' ? 'none' : 'var(--elev-2)'}` : '';
    // a hard shadow also gives the one-step-smaller one that small tags use (a sheet reads it instead of a literal)
    const smallShadow = !elevation && shadow.kind === 'hard' ? `;--card-shadow-sm:${shadow.x - 1}px ${shadow.y - 1}px 0 ${inkVar(shadow.ink)}` : '';
    lines.push(`${scope}{--r-card:${knobs.radiusCard};--r-big:${knobs.radiusBig};--rule-w:${knobs.ruleWidth};--head-weight:${knobs.headWeight};--head-case:${knobs.headCase};--head-track:${knobs.headTrack};--lh-hero:${knobs.heroLeading};--display:${display};--grain-op:${knobs.grain};--card-shadow:${cardShadow}${smallShadow}${floatShadow}}`);
    if (phone) {
      const step = !elevation && shadow.kind === 'hard' && shadow.phone ? `;--card-shadow:${shadow.phone.x}px ${shadow.phone.y}px 0 ${inkVar(shadow.ink)}` : '';
      lines.push(`@media (max-width: 640px){${scope}{--hero-top:${phone.heroTop};--fs-hero-phone:${phone.heroSize}${step}}}`);
    }
  }
  if (cardInk) {
    lines.push(
      `:root{${inkPair(cardInk.light)}}`,
      `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${inkPair(cardInk.dark)}}}`,
      `:root[data-theme="dark"]{${inkPair(cardInk.dark)}}`,
    );
  }
  return lines.join('\n');
}

// Film grain: a noise tile used as a mask over the text colour, so the grain is a token, not a literal. It never takes
// pointer events and sits under dialogs (z-index 60). It lies over the whole page, so only a skin whose content is text
// and cards takes it (explainer, dashboard); a skin that draws data on a stage (diagram, scene) emits none.
const GRAIN_MASK = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.6 -.45'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;

/**
 * The grain layer as CSS, on `<target>::before`, with the rules that hide it under prefers-reduced-transparency, under
 * prefers-contrast: more and forced-colors (Firefox and Safari have no reduced-transparency), and in print. The same
 * text for every theme; the opacity is the pack's `--grain-op`, so the caller emits it only for a pack with
 * `knobs.grain > 0`.
 */
export function grainCss(target = 'body') {
  return [
    `${target}::before {`,
    `  content: ""; position: fixed; inset: 0; z-index: 60; pointer-events: none; background: var(--text); opacity: var(--grain-op);`,
    `  -webkit-mask-image: ${GRAIN_MASK};`,
    `  mask-image: ${GRAIN_MASK};`,
    `  -webkit-mask-size: 220px 220px; mask-size: 220px 220px;`,
    `}`,
    `@media (prefers-reduced-transparency: reduce) { ${target}::before { display: none; } }`,
    `@media (prefers-contrast: more), (forced-colors: active) { ${target}::before { display: none; } }`,
    `@media print { ${target}::before { display: none !important; } }`,
  ].join('\n');
}

/** The deck's scrim as one custom property: color-mix keeps it a token, so it follows the mode. */
export function scrimCss(character) {
  const { token, alpha } = character.scrim;
  return `:root{--scrim:color-mix(in srgb, var(${CSS_NAME[token]}) ${Math.round(alpha * 100)}%, transparent)}`;
}

/** Attributes for <html> (leading space): the numeral treatment. */
export function rootAttrs(character) {
  return ` data-numeral="${character.numeral}"`;
}

/**
 * Every ink pair below 4.5:1, as "<theme> <mode>: <fg> on <bg> is N:1" lines ([] when all pass).
 * `themes` maps a name to its loaded theme JSON; `ratio` is contrastRatio from shared/contrast.mjs.
 */
export function cardInkProblems(inks, themes, ratio) {
  const problems = [];
  for (const [flavor, modes] of Object.entries(inks)) {
    for (const [mode, [bg, fg]] of Object.entries(modes)) {
      const tokens = themes[flavor]?.[mode];
      const value = tokens ? ratio(tokens[bg], tokens[fg]) : 0;
      if (!(value >= 4.5)) problems.push(`${flavor} ${mode}: ${fg} on ${bg} is ${value.toFixed(2)}:1`);
    }
  }
  return problems;
}

// The deck's title slide sets its text on a scrim: --page at `alpha` over the full-bleed art. Only the `inks` may sit
// directly on it; the proof takes the worst art pixel: every token of the theme, pure black and pure white.
/**
 * Every scrim ink below 4.5:1 over some art pixel, as "<theme> <mode>: <ink> on the scrim over <hex> is N:1" lines.
 * `mix` is mixHex from shared/contrast.mjs.
 */
export function scrimProblems(scrim, themes, ratio, mix) {
  const problems = [];
  for (const [flavor, theme] of Object.entries(themes)) {
    for (const mode of ['light', 'dark']) {
      const tokens = theme[mode];
      const pixels = ['#000000', '#ffffff', ...Object.values(tokens).filter((v) => /^#[0-9a-f]{6}$/i.test(v))];
      for (const ink of scrim.inks) {
        const worst = pixels
          .map((px) => ({ px, value: ratio(tokens[ink], mix(tokens[scrim.token], px, scrim.alpha)) }))
          .reduce((a, b) => (b.value < a.value ? b : a));
        if (!(worst.value >= 4.5)) problems.push(`${flavor} ${mode}: ${ink} on the scrim over ${worst.px} is ${worst.value.toFixed(2)}:1`);
      }
    }
  }
  return problems;
}

const PX = /^\d+(\.\d+)?px$/;
const EM = /^-?\d*\.?\d+em$/;
const CSS_SAFE = /^[a-z0-9.,() +*/-]+$/;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isInk = (v) => Object.hasOwn(CSS_NAME, v);

function knobProblems(name, knobs, theme) {
  const out = [];
  const px = (key) => { if (!PX.test(String(knobs[key]))) out.push(`${name}: knobs.${key} ${JSON.stringify(knobs[key])} is not a px length`); };
  px('radiusCard');
  px('radiusBig');
  px('ruleWidth');
  const shipped = Object.keys(theme.fonts.display.weights).map(Number);
  if (!shipped.includes(knobs.headWeight)) out.push(`${name}: knobs.headWeight ${knobs.headWeight} is not a weight the display font ships (${shipped.join(', ')})`);
  if (!HEAD_CASES.includes(knobs.headCase)) out.push(`${name}: knobs.headCase ${JSON.stringify(knobs.headCase)} is not one of ${HEAD_CASES.join(', ')}`);
  if (!EM.test(String(knobs.headTrack))) out.push(`${name}: knobs.headTrack ${JSON.stringify(knobs.headTrack)} is not an em length`);
  if (!isNum(knobs.heroLeading) || knobs.heroLeading < 0.5 || knobs.heroLeading > 2) out.push(`${name}: knobs.heroLeading ${knobs.heroLeading} is outside 0.5 to 2`);
  if (!isNum(knobs.displayScale) || knobs.displayScale < 0.5 || knobs.displayScale > 2) out.push(`${name}: knobs.displayScale ${knobs.displayScale} is outside 0.5 to 2`);
  if (!isNum(knobs.grain) || knobs.grain < 0 || knobs.grain > 0.2) out.push(`${name}: knobs.grain ${knobs.grain} is outside 0 to 0.2`);
  return out;
}

function shadowProblems(name, shadow) {
  if (!SHADOW_KINDS.includes(shadow?.kind)) return [`${name}: shadow.kind ${JSON.stringify(shadow?.kind)} is not one of ${SHADOW_KINDS.join(', ')}`];
  if (shadow.kind !== 'hard') return [];
  const out = [];
  if (!isNum(shadow.x) || !isNum(shadow.y)) out.push(`${name}: shadow.x and shadow.y must be numbers`);
  if (!isInk(shadow.ink)) out.push(`${name}: shadow.ink ${JSON.stringify(shadow.ink)} is not a token`);
  if (shadow.phone && (!isNum(shadow.phone.x) || !isNum(shadow.phone.y))) out.push(`${name}: shadow.phone.x and shadow.phone.y must be numbers`);
  return out;
}

// Combinations the explainer CSS cannot draw (skipped while the field is not a known value; that has its own message).
function comboProblems(name, c) {
  const out = [];
  const family = [...FAMILIES, CLASSIC].includes(c.family) ? c.family : null;
  if (family === CLASSIC && NUMERALS.includes(c.numeral) && c.numeral !== 'none') out.push(`${name}: numeral ${JSON.stringify(c.numeral)} is not drawn on a classic page (flavors.css is not loaded there); a classic pack uses "none"`);
  else if (family && c.numeral === 'margin' && family !== 'press') out.push(`${name}: numeral "margin" needs the press family (the room for it is the press section padding), not ${family}`);
  if (family === 'poster' && c.shadow?.kind === 'hard') out.push(`${name}: shadow.kind "hard" is not drawn by the poster family (it draws a border); use "none" or "soft"`);
  return out;
}

function schemaProblems(name, c, theme) {
  const out = [];
  if (![...FAMILIES, CLASSIC].includes(c.family)) out.push(`${name}: family ${JSON.stringify(c.family)} is not one of ${[...FAMILIES, CLASSIC].join(', ')}`);
  if (!NUMERALS.includes(c.numeral)) out.push(`${name}: numeral ${JSON.stringify(c.numeral)} is not one of ${NUMERALS.join(', ')}`);
  if (!DECK_ART.includes(c.deckArt)) out.push(`${name}: deckArt ${JSON.stringify(c.deckArt)} is not one of ${DECK_ART.join(', ')}`);
  if (typeof c.summary !== 'string' || typeof c.suits !== 'string') out.push(`${name}: summary and suits must be strings`);
  out.push(...comboProblems(name, c));
  if (c.knobs !== null) out.push(...knobProblems(name, c.knobs, theme));
  if (c.phone !== null && (!PX.test(String(c.phone.heroTop)) || !CSS_SAFE.test(String(c.phone.heroSize)))) out.push(`${name}: phone.heroTop or phone.heroSize is not a plain CSS length`);
  out.push(...shadowProblems(name, c.shadow));
  if (c.cardInk !== null) {
    for (const mode of ['light', 'dark']) {
      const pair = c.cardInk[mode];
      if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(isInk)) out.push(`${name}: cardInk.${mode} must be two theme tokens`);
    }
  }
  if (!isNum(c.scrim?.alpha) || c.scrim.alpha < 0 || c.scrim.alpha > 1) out.push(`${name}: scrim.alpha ${c.scrim?.alpha} is outside 0 to 1`);
  else if (!isInk(c.scrim.token) || !Array.isArray(c.scrim.inks) || !c.scrim.inks.every(isInk)) out.push(`${name}: scrim.token and scrim.inks must be theme tokens`);
  if (!Number.isInteger(c.kpi?.pageTilePx) || !Number.isInteger(c.kpi?.deckTilePx) || c.kpi.pageTilePx <= 0 || c.kpi.deckTilePx <= 0) out.push(`${name}: kpi.pageTilePx and kpi.deckTilePx must be positive integers`);
  return out;
}

/**
 * Every problem with a pack: schema, enum and range errors, then the two contrast proofs (card inks and scrim, 4.5:1,
 * both modes). The proofs only run on a pack that passed the schema, since they read its tokens and alpha.
 */
export function characterProblems(name, character, theme) {
  const problems = schemaProblems(name, character, theme);
  if (problems.length > 0) return problems;
  const themes = { [name]: theme };
  if (character.cardInk) problems.push(...cardInkProblems({ [name]: character.cardInk }, themes, contrastRatio));
  problems.push(...scrimProblems(character.scrim, themes, contrastRatio, mixHex));
  return problems;
}

/**
 * The narrowest KPI tile in px over every shipped theme, for 'page' or 'deck'. A pack that fails validation is left out:
 * it stops a page that uses its theme (loadCharacter), not every page that asks for this. `options` go to loadCharacter.
 */
export function narrowestKpiTile(layout, options) {
  const key = layout === 'deck' ? 'deckTilePx' : 'pageTilePx';
  const tiles = listThemes().flatMap((name) => {
    try {
      return [loadCharacter(name, options).kpi[key]];
    } catch (err) {
      if (err instanceof CharacterError) return [];
      throw err;
    }
  });
  return Math.min(...tiles);
}
