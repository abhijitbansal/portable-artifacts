// The size of the page a take (and the scout before it) films: the spec's own `viewport`, else 1440x810. Scout and take read it from
// here so the plan's control names and boxes come from the layout the take films. The sign-in check (signin-check.mjs) and the mark
// drawing (mark-shots.mjs) keep their own 1280x720 pages.
export const DEFAULT_VIEWPORT = Object.freeze({ width: 1440, height: 810 });

/** The viewport to film: `spec.viewport` when the demo sets one, else DEFAULT_VIEWPORT. */
export function viewportOf(spec) {
  return spec.viewport ?? DEFAULT_VIEWPORT;
}
