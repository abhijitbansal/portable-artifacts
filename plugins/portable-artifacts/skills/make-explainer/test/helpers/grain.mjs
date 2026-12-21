// Text contrast as the eye gets it on an explainer page: under the fixed film-grain overlay (shared/character.mjs
// grainCss, html[data-flavor] body::before), which the token pairs cannot see. The measuring is shared/grain-probe.mjs
// (also used by the dashboard test); this file only gives it the explainer's browser and selectors.
import { openPage } from './browser.mjs';
import { grainContrast as probe, PERCENTILE } from '../../shared/grain-probe.mjs';

export { PERCENTILE };

/** See shared/grain-probe.mjs: { results: [{ what, card, ratio, ... }], skipped, page } for the page at `url`. */
export function grainContrast(url, options = {}) {
  return probe(openPage, url, { root: ':root[data-flavor]', grainOff: 'html[data-flavor] body::before { display: none !important; }', ...options });
}
