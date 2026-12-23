// Page assembly: one self-contained HTML file around a built scene. Theme CSS and fonts, the scene CSS,
// the embeddable fragment, the runtime inlined once, the theme toggle and the provenance footer.
// No network, no LLM. Every string from the spec goes through esc().
import fs from 'node:fs';
import { themeCss } from '../../shared/theme.mjs';
import { characterFor, characterCss } from '../../shared/character.mjs';
import { faviconLink } from '../../shared/icons.mjs';
import { generatorMeta, provenanceHtml, buildDate } from '../../shared/provenance.mjs';
import { toggleIcons, TOGGLE_CSS, TOGGLE_JS } from '../../shared/theme-toggle.mjs';
import { esc, inlineCode, inlineCss } from './markup.mjs';

const TEMPLATE = new URL('../../template/page.html', import.meta.url);

// The theme tokens, then the theme's character (radius, heading treatment) and its grain layer. `theme` may be a loaded
// theme object whose name is not shipped (themeFor accepts one): characterFor never throws, and the page then builds
// with the template's own fallbacks.
function themeStyle(theme) {
  const character = characterFor(theme);
  // No film grain here: a fixed overlay at z-index 60 would lie over the 3D canvas (the default theme, dusk, has .09).
  // The scene takes the character of its chrome (radius, rule, weight, shadow) only.
  return [themeCss(theme), characterCss(character, { elevation: true })].filter((p) => p !== '').join('\n');
}

/**
 * The finished page for `spec`. `built` is buildScene's (or sceneFromGraph's) result and `theme` the loaded
 * theme the page uses.
 */
export function renderPage(spec, built, { theme, env = process.env }) {
  const parts = {
    TITLE: esc(spec.title),
    SUBTITLE: spec.subtitle ? `<p class="sub">${esc(spec.subtitle)}</p>` : '',
    PROVENANCE: provenanceHtml('make-scene', spec.generatedBy, buildDate(env)),
    FAVICON: faviconLink('make-scene', theme),
    GENERATOR: generatorMeta('make-scene', spec.generatedBy),
    TOGGLE_ICONS: toggleIcons(),
    TOGGLE_CSS,
    TOGGLE_JS: inlineCode(TOGGLE_JS),
    THEME: inlineCss(themeStyle(theme)),
    SCENE_CSS: inlineCss(built.css),
    SCENE: built.html,
    RUNTIME: inlineCode(built.runtime),
  };
  return fs.readFileSync(TEMPLATE, 'utf8').replace(/<!--@(\w+)-->/g, (_, key) => parts[key] ?? '');
}
