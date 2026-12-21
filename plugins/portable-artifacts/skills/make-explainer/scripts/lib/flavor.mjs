// Theme character beyond colour tokens. A page's <html data-flavor> selects the
// layout and type treatment its theme was drawn with: dusk (soft, tilted card,
// outlined numerals), press (print: drop caps, marginal numerals), poster
// (condensed caps, hard rules, registration marks). The other themes are
// `classic`: they get no flavor stylesheet but their own character (template/character.css reads the pack's radius,
// rule width, heading case and shadow); the page still carries data-flavor="classic" and the footer theme line.
// The family of a theme is read from its character pack (shared/character/<theme>.json); the knobs, card inks and
// scrim live there too (shared/character.mjs). This file is the explainer's adapter over the packs.
// The deck (slides.html) uses the same function so both layouts agree.
import { FAMILIES, CLASSIC, loadCharacter } from '../../shared/character.mjs';
import { listThemes, ThemeError } from '../../shared/theme.mjs';

export const FLAVORS = FAMILIES;
export { CLASSIC };

/** Theme name -> its pack's family ('dusk' | 'press' | 'poster' | 'classic'); 'classic' for a name no theme has. */
export function flavorFor(themeName) {
  try {
    return loadCharacter(themeName).family;
  } catch (err) {
    if (err instanceof ThemeError) return CLASSIC;
    throw err;
  }
}

/** The shipped themes whose family is not classic: the families in their own order first, then the rest sorted. */
export function flavoredThemes() {
  const flavored = listThemes().filter((name) => flavorFor(name) !== CLASSIC);
  const rank = (name) => (FAMILIES.includes(name) ? FAMILIES.indexOf(name) : FAMILIES.length);
  return flavored.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
}
