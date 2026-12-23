# Shared theme character, scroll stories and new themes: design

Date: 2026-12-20. Branch: `feat/theme-character-scroll`. One PR, phases as commits, one plugin version bump.

## Intent

Colours, fonts and art are already shared across the HTML skills (`shared/themes/*.json`, `shared/art/`). The character beyond colour is not:

- radius, heading weight, case and tracking;
- grain, rule width, card inks and scrim;
- numeral style and shadow style.

It lives only in make-explainer (`scripts/lib/flavor.mjs`, `template/flavors.css`, `template/deck-flavors.css`), and only for dusk, press and poster. The other six themes are "classic".

The default explainer page reads as a document:
- the same label, title, outlined number and block repeat about 14 times;
- the column is narrow;
- similar video blocks stack one after another;
- the dusk hero is soft orbs on cream.

The owner wants three things:
- theme character shared by every HTML skill;
- explainer pages and decks that tell a story on scroll, with depth, blur and other effects;
- more themes.

Inspiration comes from Scrolltide's scroll patterns and from the antialgorithm skill. We write our own code.

## Goals

- One character pack per theme in `shared/`. make-explainer, make-dashboard, make-diagram and make-scene all read it.
- All six classic themes get character in all four skills. This is an owner decision: the default output of dashboard (`paper`), diagram (`blueprint`) and scene changes on purpose.
- A default explainer page with rhythm. The dusk hero orbs are replaced by art drawn by a method.
- A shared scroll engine and an opt-in explainer story layout with one scroll moment per page.
- A deck scroll mode.
- Three new themes, picked by method.
- Adding a theme touches data, not prose lists or hard-coded test arrays.

## Non-goals

- No `make-site` skill (deferred).
- No change to make-motion looks: they replaced themes on 2026-11-15.
- No scroll library, no CDN, no network request, and native scrolling is never taken over.
- No code, assets or text from Scrolltide's `library/` builds.

## Constraints

- Each page stays one offline file. The CSP is unchanged: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:`.
- WCAG AA contrast in light and dark for every theme. `shared/contrast.mjs` `checkTheme` gates it.
- Each theme ships at most 6 font files and 200 KiB (`shared/test/theme.test.mjs`).
- New fonts are SIL OFL 1.1 latin woff2, with licences in `shared/fonts/LICENSES` and `SOURCES.md`. These faces stay banned: Inter, Geist (except where paper already ships it), Space Grotesk, Instrument Serif, Fraunces, Playfair and Roboto.
- Reduced motion:
  - stages unpin and every element shows its final readable state;
  - no smooth scroll;
  - looping motion stops.
- No JS: every word visible. Print: stages stack, nothing is sticky, everything shows.
- Never animate `filter` or `backdrop-filter` from scroll. Do blur depth by crossfading pre-blurred layers with opacity. No blur under `prefers-reduced-transparency`.
- Scroll effects use CSS `animation-timeline: view()/scroll()` first, gated by `@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%))`, with a small sticky plus `requestAnimationFrame` fallback that writes `--p`. Recheck browser versions before pinning any.
- Shared code is edited in `plugins/portable-artifacts/shared/` only, then `node plugins/portable-artifacts/bin/sync-shared.mjs`.
- Goldens change only for intended visual changes, and the commit says so.
- At most five headless browsers at a time. Run browser suites with `--test-concurrency=1`.

## Approach (chosen: shared packs first, then scroll)

We considered three orders:
- scroll in explainer only first, which leaves character stuck in one skill;
- new themes first, where each theme costs about 12 prose files and 20 tests;
- shared packs first, which is chosen.

## Phases

1. **Character packs, no visual change.**
   - Add `shared/character/<theme>.json` (knobs, card inks, scrim, shadow, numeral) and `shared/character.mjs` (load, CSS, ink and scrim checks).
   - Explainer reads the packs instead of `flavor.mjs` constants; the per-flavor KPI widths in `kpis.mjs` move into the packs.
   - Docs and tests read the theme list.
   - Gate: diff the built CSS and screenshots before and after for dusk, press and poster, in light and dark, at 390 and 1280 px. Goldens hold markup only.
2. **Character for the six classic themes, in all four skills.**
   - Dashboard, diagram and scene apply the generic knobs (radius, heading treatment, grain, rules).
   - Rebuild the gallery pages and home-page plates, and recheck the plate tags.
3. **Default explainer rhythm.**
   - Vary section width, add full-width bands, group consecutive media, and stop repeating the outlined numbers on every section.
   - Replace the dusk hero orbs with method-drawn art; use antialgorithm's seed and moves check for the method.
4. **Shared scroll engine and checks.**
   - `shared/scroll/` holds the runtime and CSS strings.
   - `check.mjs` gets a motion-on pass (screenshots at scroll stops 0, 25, 50, 75 and 100 %, plus a stalled-stage flag), a no-JS pass and a print pass.
5. **Explainer `"layout": "story"`.**
   - Opt-in, with one scroll moment per page, enforced by lint. Caps: 3 stages and 1500 svh.
   - First moment: steps and timeline become a path that draws itself.
   - Then one commit each: cards as a sideways reel, hero art as a layered stage, a chart that builds, and a diagram story scrubbed by scroll (make-diagram gains `setProgress`).
   - Other sections reveal once by crossfading a pre-blurred layer.
6. **Deck scroll mode.**
   - Opt-in. In scroll mode the `.deck` scroller drops mandatory snap, and slides become pinned stages with blur (crossfade), scale or clip transitions.
   - Present mode, keys and the outline stay as they are.
7. **Three new themes by method:** screens and machines; camera and science; material and light.
   - Each passes `checkTheme`, the font caps and the art tests, and gets art and a character pack.

## Shipping

- One `plugin.json` bump with one `CHANGELOG.md` heading.
- Update the cover Revision, the install sheet (`data-release`, both version labels and the summary) and the README's `Current release:`.
- Update USAGE and README theme lists, and the gallery register for any new output.
