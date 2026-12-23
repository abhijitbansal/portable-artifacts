// Does an embedded diagram fit the column it is drawn in at its floor scale? The slot never draws a diagram below
// --dg-min-scale (template/diagram.css), so a wider one scrolls sideways inside its slot. That is by design, but a
// reader at desktop width then sees a cut-off drawing; this says so at validate time, so the spec can choose a
// top-down layout. The numbers mirror template/diagram.css, base.css, flavors.css, slides.html and the deck sheets.
import { specTheme } from './default-theme.mjs';
import { flavorFor } from './flavor.mjs';
import { SECTIONS } from './sections.mjs';
import { isSlides } from './slides.mjs';

/** --dg-pad, the viewer's fit margin on both sides, in diagram units. */
export const DG_PAD = 32;
/** --dg-min-scale: the smallest the slot draws a diagram, so 14-unit labels stay about 10.5 px. */
export const DG_MIN_SCALE = 0.75;

// The widths in px in a desktop window. 1280 and 1800 give a page the same figures: both are past .layout's cap.
/** A page: .layout's 76rem less 24px of padding each side. A diagram section is `wide`, so it fills that. */
const PAGE_PX = 1168;
/** Beside a contents list: less --toc-w (13.5rem) and --toc-gap (56px). */
const PAGE_TOC_PX = 896;
/** .slide-inner's max-width, 60rem. */
const DECK_PX = 960;
/** The last slide carries the closing art, which pads the slide's content by up to 44px each side (deck-art.css). */
const DECK_ART_PX = 872;
/** The press family keeps a margin column for its numeral: 5.5rem of a page section, 6.5rem of a slide without art. */
const PRESS_PAGE_INDENT_PX = 88;
const PRESS_DECK_INDENT_PX = 104;
/** page.mjs shows a contents list from this many titled sections (a type with its own heading is not listed). */
const TOC_MIN = 4;

/** The width in px `section` (one of spec.sections) gives its diagram on a desktop. */
export function diagramColumnPx(spec, section) {
  const press = flavorFor(specTheme(spec)) === 'press';
  if (isSlides(spec)) {
    if (section === spec.sections.at(-1)) return DECK_ART_PX;
    return DECK_PX - (press ? PRESS_DECK_INDENT_PX : 0);
  }
  const listed = spec.sections.filter((s) => s.title !== undefined && !SECTIONS[s.type]?.ownHeading).length;
  return (listed >= TOC_MIN ? PAGE_TOC_PX : PAGE_PX) - (press ? PRESS_PAGE_INDENT_PX : 0);
}

/** The width in px the slot needs to show a diagram `width` units wide whole, at the floor scale. */
export const floorWidthPx = (width) => Math.round((width + DG_PAD) * DG_MIN_SCALE);

/** True when that width is more than a column of `columnPx` holds. */
export const exceedsColumn = (width, columnPx) => Number.isFinite(width) && floorWidthPx(width) > columnPx;

/** A check warning (never an error) for a diagram too wide for its column at its floor scale, else []. `path` is the section's diagram path. */
export function wideDiagramWarnings(width, path, columnPx) {
  if (!exceedsColumn(width, columnPx)) return [];
  return [{
    path,
    message: `the diagram needs ${floorWidthPx(width)} px at its smallest readable size, more than the ${columnPx} px column, so on a desktop page it scrolls sideways inside its frame; set direction "down" (a top-down layout), use fewer nodes in a row, or split it into two diagrams`,
    warning: true,
  }];
}
