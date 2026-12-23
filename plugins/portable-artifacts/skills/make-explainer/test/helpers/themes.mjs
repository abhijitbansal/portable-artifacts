// The theme lists the explainer's tests loop over, read from the shipped themes and their character packs, so a new
// theme is covered by every loop without a test edit. A theme's family is not its name: a later theme may be family
// "press" under another name, so a test that asserts <html data-flavor> expects familyOf(theme), not the theme.
import { listThemes } from '../../shared/theme.mjs';
import { loadCharacter, CLASSIC } from '../../shared/character.mjs';
import { flavoredThemes } from '../../scripts/lib/flavor.mjs';

/** Every shipped theme. */
export const ALL_THEMES = Object.freeze(listThemes());
/** The themes whose family is dusk, press or poster: the families first, in their order, then the rest sorted. */
export const FLAVORED = Object.freeze(flavoredThemes());
/** Every other theme. */
export const CLASSIC_THEMES = Object.freeze(ALL_THEMES.filter((name) => !FLAVORED.includes(name)));
/** The three themes the first looks were drawn for; use these for a test that only describes those looks. */
export const FOUNDING_FLAVORED = Object.freeze(['dusk', 'press', 'poster']);
/** The six themes that shipped before the families: classic, and kept as a floor in a few tests. */
export const FOUNDING_CLASSIC = Object.freeze(['blueprint', 'brief', 'editorial', 'ink', 'mono', 'paper']);

/** The family a theme was drawn in: what <html data-flavor> carries. */
export const familyOf = (theme) => loadCharacter(theme).family;

export { CLASSIC };
