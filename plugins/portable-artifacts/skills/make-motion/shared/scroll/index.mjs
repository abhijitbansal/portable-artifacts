// The scroll stage engine as strings a page build inlines. Nothing here touches a browser; the pure parts of
// runtime.js are unit-tested by loading it into a bare context, the rest in a real browser (make-explainer's tests).
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(name, import.meta.url), 'utf8');

/** The gate for every scroll-timeline rule. Declare animation-timeline after the animation shorthand, with a non-zero duration (Firefox). */
export const SCROLL_SUPPORTS = '((animation-timeline: scroll()) and (animation-range: 0% 100%))';

/** Stage caps, kept as constants so raising one later is a one-line change. Lengths are svh. */
export const STAGE_LIMITS = Object.freeze({ stages: 3, totalSvh: 1500, lengthSvh: Object.freeze([120, 600]), defaultLengthSvh: 300 });

export const SCROLL_CSS = read('./stage.css');
export const SCROLL_JS = read('./runtime.js');

/**
 * Inline in <head>, before first paint: arms the page (html.pa-scroll) unless the reader asked for reduced motion,
 * marks a browser without scroll timelines (html.pa-fallback), and disarms again after 2000 ms unless the runtime
 * reported in with window.PAScrollReady, so a runtime that never started leaves plain, readable blocks.
 */
export const SCROLL_HEAD_JS = `(function(){try{var d=document.documentElement;`
  + `if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;`
  + `d.classList.add('pa-scroll');`
  + `if(!(window.CSS&&CSS.supports&&CSS.supports(${JSON.stringify(SCROLL_SUPPORTS)})))d.classList.add('pa-fallback');`
  + `setTimeout(function(){if(window.PAScrollReady!==true)d.classList.remove('pa-scroll','pa-fallback');},2000);`
  + `}catch(e){}})();`;
