# Shared Theme Character, Scroll Stories and New Themes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move theme character (radius, heading treatment, grain, rules, card inks, scrim, shadow, numerals) into one shared pack per theme that all four HTML skills read, give explainer pages rhythm and an opt-in scroll story, give decks a scroll mode, and add three themes.

**Architecture:** `shared/character/<theme>.json` holds the data and `shared/character.mjs` turns it into CSS custom properties; each skill keeps its own selectors and only reads the properties. `shared/scroll/` holds one small scroll engine (CSS scroll timelines first, a `requestAnimationFrame` fallback that writes `--p`) and its browser probes; make-explainer builds an opt-in `"layout": "story"` and a deck scroll mode on it. New themes are a theme file, an art module and a pack; docs and tests read the theme list.

**Tech Stack:** Node 20 ES modules with zero dependencies in `shared/`, `node:test`, Playwright (already a dev dependency of each skill), plain CSS and inline browser JS. No new runtime dependency.

**Spec:** `docs/superpowers/specs/2026-12-20-theme-character-scroll-design.md`. Research notes (read, do not redo): `<repo>/.scratch/theme-scroll-plan/research-themes.md`, `research-scrolltide.md`, `research-web.md`.

Paths below are relative to `<repo>`. `P` means `plugins/portable-artifacts`. `X` means `P/skills/make-explainer`.

## Global Constraints

- Branch `feat/theme-character-scroll`, one PR, one commit per task. Tasks 1 to 7 keep every test green at each commit.
- Commit trailer, exactly: `Co-Authored-By: Claude <noreply@anthropic.com>`. No other trailer. An implementer commits only when its dispatch prompt says so; otherwise the orchestrator runs the commit step.
- Edit shared code in `P/shared/` only, then run `node P/bin/sync-shared.mjs` and `node P/bin/sync-shared.mjs --check`. Never hand-edit a `skills/<skill>/shared/` copy. Stage the synced copies with the task.
- Each page stays one offline file. The CSP is unchanged: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:`. No scroll library, no CDN, no network request. Native scrolling is never taken over: no `wheel` or `touchmove` listener, no `preventDefault` on scroll input.
- WCAG AA contrast in light and dark for every theme (`shared/contrast.mjs` `checkTheme`). Each theme ships at most 6 font files and 200 KiB.
- New fonts are SIL OFL 1.1 latin woff2 with licences in `P/shared/fonts/LICENSES` and an entry in `P/shared/fonts/SOURCES.md`. Banned faces: Inter, Geist (except where paper already ships it), Space Grotesk, Instrument Serif, Fraunces, Playfair, Roboto.
- Reduced motion: stages unpin, every element shows its final readable state, no smooth scroll, looping motion stops. No JS: every word visible. Print: stages stack, nothing is sticky, everything shows.
- Never animate `filter` or `backdrop-filter` from scroll. Blur depth is a crossfade of layers that carry a static blur, by opacity. No blur under `prefers-reduced-transparency: reduce`.
- Scroll effects use CSS `animation-timeline` first, gated by `@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%))`. Declare `animation-timeline` after the `animation` shorthand and give a non-zero duration (Firefox). Recheck browser versions before writing any version number into docs.
- Goldens change only for an intended visual change, and the commit message says so. Never regenerate a golden to clear a red test.
- Nothing is read or copied from `~/.claude/plugins/marketplaces/scrolltide/**/library/`. Ideas only; our own code; no credit line.
- No change to make-motion looks or make-demo. No `make-site` skill.
- Browser suites: at most one local run at a time, with `--test-concurrency=1`. Run `pgrep -fl chrome-headless-shell` first and wait if one is live. CI runs the full per-skill suites.
- Shell (implementers): one plain command per Bash call with literal absolute paths; no `cd … &&`, pipes, `;`, shell variables, loops or heredocs; never `rm`; scratch files go under `<repo>/.scratch/theme-scroll-plan/` through the Write tool and are listed in the report.
- Docs under `docs/superpowers/` write machine paths as `<repo>` and `<scratchpad>`, never a home folder.
- Design picks (Tasks 4, 8, 9, 15, 19 to 21) start from the `antialgorithm` skill. Its `seed.py` and `moves.py` write under `~/.agents`, outside the worktree, so the orchestrator rolls the seed, lists recent moves, and passes both in the dispatch prompt; it records the chosen move afterwards. One design rulebook at a time.

**Test commands** (expand to absolute paths under the shell rule):

- Shared: `node --test "P/shared/test/*.test.mjs"`
- Installer and docs guards, from `P/bin`: `node --test "test/*.test.mjs"` (needs `npm ci` in `P/skills/make-motion`)
- One skill file: `node --test --test-concurrency=1 P/skills/<skill>/test/<file>.test.mjs` (run `npm ci` in the skill folder first)
- Site: `python3 -m pytest tests/pytest`
- Manifests: `claude plugin validate .` and `claude plugin validate plugins/portable-artifacts`

**Decisions this plan makes where the spec leaves a choice** (each is repeated in the task that owns it):

1. A pack names a `family`: `dusk`, `press`, `poster` or `classic`. The family picks make-explainer's selector matrix (`<html data-flavor>`). The six older themes stay `classic` and get the generic knobs in all four skills; they do not join a flavor matrix. A new theme may name any family, so it needs no new CSS.
2. make-diagram applies character to its chrome (toolbar, legend, panel, title). Node geometry (`shapes.mjs`, `sizes.mjs`) and the `--format svg` export are untouched, so its SVG and layout goldens hold.
3. `kpis.mjs` has no per-flavor constants today, only a comment with measured tile widths. The widths move into the packs as `kpi.pageTilePx` and `kpi.deckTilePx`, and `KPI_LONG_CHARS` is derived from the narrowest one (still 16).
4. The new dusk art replaces all three dusk variants (blobs, orbs, waves). Dusk deck covers change with it. The 30 dusk entries in `art-pins.json` are re-pinned; the 60 press and poster entries must not change.
5. "One scroll moment per page" is read as: a story page carries at most one `scroll` field (a section's or the hero's). "3 stages and 1500 svh" are engine caps kept as named constants and checked by the same function, so raising the first limit later is one constant.
6. Gallery pages and home-page plates are rebuilt once, in Task 22, not at the end of phase 2.

## Review Focus

Inputs the spec implies but its phase gates do not exercise. Each has a test in the task named.

1. **A theme file with no character pack** (a user-added theme, a stale synced copy). Expected: the page builds with classic defaults, no throw. Test in Task 1.
2. **Pinned content taller than the viewport** (phone, long step text, browser zoom). Expected: the stage unpins and nothing is clipped. Tests in Tasks 10 and 13.
3. **The runtime dies after the page armed scrolling.** Expected: within 2 s the page disarms and every stage shows its final state. Test in Task 10.
4. **Arriving in the middle**: a `#id` deep link into a staged section, keyboard focus on a reel card that is off screen, a deck deep link or saved position in scroll mode. Expected: the target is on screen and readable. Tests in Tasks 13, 14 and 18.
5. **Printing from a scrolled position.** Expected: the print layout shows every stage in its final state whatever `--p` was. Test in Task 11.

---

## Phase 1: character packs, no visual change

### Task 1: Character packs and `shared/character.mjs`

**Files:**
- Create: `P/shared/character/{blueprint,brief,dusk,editorial,ink,mono,paper,poster,press}.json`
- Create: `P/shared/character.mjs`
- Test: `P/shared/test/character.test.mjs`

**Interfaces:**
- Consumes: `listThemes()`, `loadTheme(name)`, `ThemeError` from `P/shared/theme.mjs`; `contrastRatio`, `mixHex` from `P/shared/contrast.mjs`.
- Produces (pack JSON, every key present; `null` where a classic theme has no value in phase 1):

```json
{
  "summary": "Soft modern: rounded cards, outlined numerals, grain.",
  "suits": "Recaps and concept pages.",
  "family": "dusk",
  "knobs": { "radiusCard": "22px", "radiusBig": "40px", "ruleWidth": "1px", "headWeight": 700, "headCase": "none", "headTrack": "-0.035em", "heroLeading": 0.95, "displayScale": 1, "grain": 0.09 },
  "phone": { "heroTop": "64px", "heroSize": "clamp(34px, 9.5vw, 44px)" },
  "cardInk": { "light": ["accent", "page"], "dark": ["accent", "page"] },
  "scrim": { "token": "page", "alpha": 0.84, "inks": ["text", "text2"] },
  "shadow": { "kind": "hard", "x": 8, "y": 10, "ink": "text", "phone": { "x": 5, "y": 6 } },
  "numeral": "outline-float",
  "kpi": { "pageTilePx": 240, "deckTilePx": 200 },
  "deckArt": "bleed"
}
```

- Produces (module):

```js
export const FAMILIES = Object.freeze(['dusk', 'press', 'poster']);
export const CLASSIC = 'classic';
export const NUMERALS = Object.freeze(['outline-float', 'margin', 'outline-left', 'none']);
export const SHADOW_KINDS = Object.freeze(['hard', 'soft', 'none']);
export const DECK_ART = Object.freeze(['bleed', 'card']);
export const DEFAULT_CHARACTER;                       // frozen classic defaults: family 'classic', knobs null, phone null, cardInk null, numeral 'none', shadow { kind: 'soft' }, kpi { pageTilePx: 246, deckTilePx: 246 }, deckArt 'card', scrim as above
export function loadCharacter(name);                  // -> pack merged over DEFAULT_CHARACTER; unknown theme throws ThemeError; a theme with no pack file returns DEFAULT_CHARACTER
export function characterFor(theme);                  // theme: a loaded theme object -> loadCharacter(theme.name), or DEFAULT_CHARACTER when the name is missing or not shipped; never throws (make-diagram and make-scene accept theme objects)
export function characterCss(character, { scope = ':root' } = {});   // -> string, '' when knobs and cardInk are both null
export function scrimCss(character);                  // -> ':root{--scrim:color-mix(in srgb, var(--page) 84%, transparent)}'
export function rootAttrs(character);                 // -> ' data-numeral="outline-float"' (leading space; one attribute in phase 1)
export function characterProblems(name, character, theme);            // -> string[]; schema, enum and range errors plus the two contrast proofs below
export function cardInkProblems(inks, themes, ratio);                 // moved unchanged from X/scripts/lib/flavor.mjs
export function scrimProblems(scrim, themes, ratio, mix);             // moved unchanged from X/scripts/lib/flavor.mjs
export function narrowestKpiTile(layout);             // 'page' | 'deck' -> min over listThemes() of kpi.pageTilePx / kpi.deckTilePx
```

Values for the three flavored packs (read from `X/template/flavors.css:7-10`, `:70-71`, `:236-237`, `:246-247` and `X/scripts/lib/flavor.mjs:20-24`, `:44`; the dusk pack is the example above):

| | press | poster |
|---|---|---|
| knobs | `0px`, `0px`, `2px`, 400, `none`, `-0.025em`, 0.98, 0.92, 0.08 | `0px`, `0px`, `1px`, 900, `uppercase`, `0.004em`, 0.86, 1.22, 0.06 |
| phone.heroSize | `clamp(34px, 9.5vw, 44px)` | `clamp(40px, 12.5vw, 56px)` |
| cardInk | light and dark `["text","page"]` | light `["glow","text"]`, dark `["glow","page"]` |
| shadow | hard, 6, 6, `accent`, phone 4, 4 | `{ "kind": "none" }` |
| numeral | `margin` | `outline-left` |
| kpi | 288, 200 | 288, 200 |
| deckArt | `bleed` | `bleed` |

The six classic packs carry `summary` and `suits` (copy the Look and Suits cells of the "Themes and art" table in `P/README.md`), `family: "classic"`, and `DEFAULT_CHARACTER` values for the rest. The three flavored packs take `summary` and `suits` from the same table.

`characterCss` output, in this order, each on its own line. For dusk with `scope: ':root[data-flavor]'`:

```css
:root[data-flavor]{--r-card:22px;--r-big:40px;--rule-w:1px;--head-weight:700;--head-case:none;--head-track:-0.035em;--lh-hero:0.95;--display:var(--fs-display);--grain-op:0.09;--card-shadow:8px 10px 0 var(--text)}
@media (max-width: 640px){:root[data-flavor]{--hero-top:64px;--fs-hero-phone:clamp(34px, 9.5vw, 44px);--card-shadow:5px 6px 0 var(--text)}}
:root{--card-bg:var(--accent);--card-fg:var(--page)}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--card-bg:var(--accent);--card-fg:var(--page)}}
:root[data-theme="dark"]{--card-bg:var(--accent);--card-fg:var(--page)}
```

Rules: `displayScale` 1 writes `var(--fs-display)`, any other value writes `calc(var(--fs-display) * <n>)`. `shadow.kind` `none` writes `--card-shadow:none`; `soft` writes `--card-shadow:var(--elev-2)`. The phone line is left out when `phone` is null. The three card-ink lines are left out when `cardInk` is null. Ink token names map to CSS names as in `theme.mjs` (`text2` is `--text-2`).

- [ ] **Step 1: Write the failing tests** in `P/shared/test/character.test.mjs`:
  - `every shipped theme has a pack and every pack is valid`: for each `listThemes()` name, `characterProblems(name, loadCharacter(name), loadTheme(name))` deep-equals `[]`, and a file `character/<name>.json` exists.
  - `characterCss pins the dusk, press and poster values`: the dusk string above, exactly; for press the first line contains `--rule-w:2px;--head-weight:400` and `--display:calc(var(--fs-display) * 0.92)` and `--card-shadow:6px 6px 0 var(--accent)`; for poster `--head-case:uppercase`, `--display:calc(var(--fs-display) * 1.22)`, `--card-shadow:none`, and the dark line `--card-bg:var(--glow);--card-fg:var(--page)`.
  - `a classic pack emits no CSS in phase 1`: `characterCss(loadCharacter('paper'))` is `''`.
  - `scope defaults to :root`: `characterCss(loadCharacter('dusk'))` starts with `:root{--r-card:22px`.
  - `card inks and scrim pass 4.5:1 for every theme and mode`: `cardInkProblems` over the packs that have inks and `scrimProblems` over all themes both deep-equal `[]`; the two guardrail cases from `X/test/flavor.test.mjs:28-34` and `:59-69` move here unchanged.
  - `headWeight is a weight the display font ships`: a pack copy with `knobs.headWeight: 650` gives one problem naming the theme and the shipped weights.
  - `enums and ranges`: an unknown `family`, `numeral`, `shadow.kind` or `deckArt`, a `grain` outside 0 to 0.2 and a `scrim.alpha` outside 0 to 1 each give one problem.
  - `a theme with no pack file falls back to classic` (Review Focus 1): `loadCharacter` given an injected reader that reports the file missing returns `DEFAULT_CHARACTER`; `loadCharacter('nope')` and `loadCharacter('../x')` throw `ThemeError`; `characterFor({ name: 'nope' })`, `characterFor({})` and `characterFor(undefined)` return `DEFAULT_CHARACTER`, and `characterFor(loadTheme('dusk'))` deep-equals `loadCharacter('dusk')`.
  - `narrowestKpiTile('page')` is 240 and `narrowestKpiTile('deck')` is 200.
  - `rootAttrs(loadCharacter('press'))` is `' data-numeral="margin"'`.
- [ ] **Step 2: Run** `node --test "P/shared/test/character.test.mjs"`. Expected: FAIL, module not found.
- [ ] **Step 3: Write the nine packs and `character.mjs`.** Zero dependencies, like `theme.mjs`. `loadCharacter(name, { read = fs.readFileSync } = {})` so the missing-file case is testable.
- [ ] **Step 4: Run** the same command, then `node P/bin/sync-shared.mjs`, then `node P/bin/sync-shared.mjs --check`, then `node --test "P/shared/test/*.test.mjs"`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(shared): character pack per theme and character.mjs` (new files only; no page changes yet).

### Task 2: make-explainer reads the packs

**Files:**
- Modify: `X/scripts/lib/flavor.mjs` (becomes an adapter), `X/scripts/lib/page.mjs:22`, `:297-302`, `:321`, `:344`, `:356-365`, `X/scripts/lib/build-run.mjs:78`, `X/scripts/lib/deck-art.mjs:21`, `:255`, `X/scripts/lib/render/kpis.mjs:17-28`
- Modify: `X/template/flavors.css:7-10`, `:70-71`, `:100-126`, `:236-237`, `:246-247`, `:252`, `X/template/page.html:2`, `X/template/slides.html:2`
- Test: `X/test/flavor.test.mjs`, `X/test/page.test.mjs`, new `X/test/kpi-widths.test.mjs`

**Interfaces:**
- Consumes: everything Task 1 produces.
- Produces:
  - `flavor.mjs` exports `flavorFor(themeName)` (returns `loadCharacter(name).family`, and `'classic'` for an unknown name, as today), `CLASSIC`, `FLAVORS` (re-export of `FAMILIES`). `CARD_INKS`, `SCRIM`, `flavorVars`, `scrimVar`, `cardInkProblems`, `scrimProblems` are removed; callers use `shared/character.mjs`.
  - `page.mjs`: THEME is `themeCss(theme)` plus `characterCss(character, { scope: ':root[data-flavor]' })` when it is not empty; the deck's scrim line is `scrimCss(character)`; both templates gain `<!--@CHARATTRS-->` after `data-theme-name="…"`, filled with `rootAttrs(character)`.
  - `flavor.mjs` also exports `flavoredThemes()`: the shipped themes whose family is not `classic`, the names in `FAMILIES` first and in that order, then the rest sorted (so today's wording "dusk, press or poster" does not move).
  - `deck-art.mjs`: `deckArtPair` branches on `loadCharacter(theme).deckArt === 'card'`. `CLASSIC_ART_THEMES` stays exported and is now derived: the `listThemes()` names whose pack has `deckArt: 'card'`, frozen. Three test files import it (`deck-art.test.mjs:7`, `deck-look-browser.test.mjs:7`, `deck-polish-browser.test.mjs:6`) and `deck-art.test.mjs:13` pins its six names, so it must hold the same six.
  - `kpis.mjs`: `export const KPI_CHAR_PX = 14.7;` and `export const KPI_LONG_CHARS = Math.floor(narrowestKpiTile('page') / KPI_CHAR_PX);`.
  - `build-run.mjs:78`: the refusal builds its list from `flavoredThemes()` instead of the literal "dusk, press or poster"; the message is the same today (`image-api.test.mjs:152` pins it).

**Constraint that bites here:** no visual change. In `flavors.css`, change values and attribute names only, never the shape of a selector, so specificity holds: lines 7 to 10 and 236 to 237 are deleted (the pack block replaces them at the same `:root[data-flavor]` specificity); in lines 70, 71, 246 and 247 the `box-shadow` value becomes `var(--card-shadow)` (247 and the shadow part of 246 can then go, since the pack's phone line changes the variable); in lines 103 to 105, 112, 116, 123 to 126 and 252 `:root[data-flavor="dusk"]` becomes `:root[data-numeral="outline-float"]`, press `:root[data-numeral="margin"]`, poster `:root[data-numeral="outline-left"]` for the numeral rules only (the press section rule at 108 and the poster rule at 120 stay keyed on the family). Body markup does not change, so no golden changes.

- [ ] **Step 1: Build the baseline before any edit.** Write a scratch script `<repo>/.scratch/theme-scroll-plan/gate1/build.mjs` that calls `buildPage` with `env: { ...process.env, SOURCE_DATE_EPOCH: '1797724800' }` for `X/test/fixtures/all-types.explainer.json` (page) and `X/test/fixtures/nowrap-slides.explainer.json` (deck) in dusk, press and poster, and writes six files into `gate1/before/` (use `core.explainer.json` if a sibling skill is not installed). Run it. Then run `node P/shared/shot.mjs <repo>/.scratch/theme-scroll-plan/gate1/before --widths 390,1280 --out <repo>/.scratch/theme-scroll-plan/gate1/before-shots` once (24 PNGs: 6 pages, 2 widths, light and dark). Then shoot the same folder a second time into `gate1/before-shots-2` and compare SHA-256 pair by pair. If the two baseline runs are not byte-equal (a transition or the rise-in caught mid-way), the screenshot gate proves nothing: say so in the commit body, use the `<style>` diff of Step 6 as the gate, and compare the PNG pairs by eye.
- [ ] **Step 2: Write the failing tests.**
  - `X/test/flavor.test.mjs`: keep the CSS-coverage tests (`:79-98`); replace the rest with `flavorFor reads the pack family` (for every shipped theme `flavorFor(name) === loadCharacter(name).family`; dusk, press and poster map to themselves; the six founding classic names and `'nope'`, `undefined`, `'__proto__'`, `'toString'` give `'classic'`. Do not assert "every other theme is classic": a later theme may name any family), `flavoredThemes() is dusk, press, poster`, and `flavors.css declares no knob and no literal shadow` (the file has no `--r-card:`, no `--grain-op:`, no `0 var(--text)` and no `:root[data-flavor="dusk"] .sec:has(> .sec-title)::before`).
  - `X/test/page.test.mjs`: `a dusk page carries the pack block and the numeral attribute` (built html includes `--r-card:22px` inside the first `<style>` and `data-numeral="outline-float"` on `<html`); `a paper page is byte-identical in its THEME block to themeCss(paper)` (no character CSS for classic in phase 1) and carries `data-numeral="none"`.
  - `X/test/kpi-widths.test.mjs`: `KPI_LONG_CHARS` is 16 and equals `Math.floor(240 / 14.7)`.
- [ ] **Step 3: Run** the three files with `node --test`. Expected: FAIL (old exports, missing attribute).
- [ ] **Step 4: Make the edits** listed under Files and Interfaces. Update every importer of the removed `flavor.mjs` exports in this commit: run `grep -rn "flavor.mjs" X/scripts X/test` and `grep -rn "deck-art.mjs" X/scripts X/test`. Known importers of a removed name: `X/scripts/lib/page.mjs`, `X/scripts/lib/deck-art.mjs`, `X/test/flavor.test.mjs`, and the browser tests `X/test/slides-browser.test.mjs`, `X/test/deck-look-browser.test.mjs`, `X/test/deck-polish-browser.test.mjs` (they read `SCRIM` or `CARD_INKS`; point them at `loadCharacter(name).scrim` and `.cardInk`). A browser test left importing a removed name fails in CI, not locally.
- [ ] **Step 5: Run** `node --test "X/test/flavor.test.mjs" "X/test/page.test.mjs" "X/test/kpi-widths.test.mjs" "X/test/deck-art.test.mjs" "X/test/slides.test.mjs" "X/test/golden.test.mjs" "X/test/image-api.test.mjs"`. Expected: PASS, goldens untouched.
- [ ] **Step 6: Run the gate.** Rebuild into `gate1/after/` with the same script, shoot into `gate1/after-shots`, and compare SHA-256 of each PNG pair with a scratch script. Expected: 24 of 24 equal. For any pair that differs, open both PNGs, find the rule, fix it. Also diff the concatenated `<style>` text of one page before and after; the only differences allowed are the moved knob block, the `var(--card-shadow)` values, the renamed numeral selectors and the new attribute. Then, with no other browser live, run `node --test --test-concurrency=1 X/test/flavor-browser.test.mjs X/test/deck-look-browser.test.mjs`. Expected: PASS.
- [ ] **Step 7: Commit** `refactor(make-explainer): read theme character from shared packs`. The body states: no visual change, 24 screenshot pairs byte-equal, epoch 1797724800.

### Task 3: Tests and docs read the theme list

**Files:**
- Create: `P/bin/sync-theme-docs.mjs`, `P/bin/test/theme-docs.test.mjs`, `X/test/helpers/themes.mjs`
- Modify (tests): `P/shared/test/theme.test.mjs:5-8`, `P/shared/test/art.test.mjs:9`, `X/test/spec.test.mjs:164`, `X/test/slides.test.mjs:135`, `:163-168`, `X/test/deck-art.test.mjs:13-19`, `X/test/page.test.mjs:263-272`, `X/test/image-api.test.mjs:152`, `X/test/browser.test.mjs:81`, `:107`, `:443`, `X/test/flavor-browser.test.mjs:9`, `X/test/effects-browser.test.mjs:47`, `X/test/deck-polish-browser.test.mjs:16`, `X/test/scene-browser.test.mjs:39`, `X/test/nowrap-browser.test.mjs:62`, `:120`, `:187`, `X/test/kpi-rows-browser.test.mjs:52`, `X/test/slides-browser.test.mjs:709`, `X/test/deck-look-browser.test.mjs:58`, `P/bin/test/theme-guidance.test.mjs:35`
- Modify (docs, add marker blocks): `X/SKILL.md`, `X/references/schema.md`, `P/skills/make-diagram/SKILL.md`, `P/skills/make-diagram/references/schema.md`, `P/skills/make-scene/SKILL.md`, `P/skills/make-scene/references/schema.md`, `P/skills/make-dashboard/SKILL.md`, `P/skills/make-dashboard/references/schema.md`, `P/skills/make-dashboard/README.md`, `P/README.md`, `P/USAGE.md`

**Interfaces:**
- Consumes: `listThemes`, `loadTheme`, `loadCharacter`, `FAMILIES`.
- Produces:
  - `X/test/helpers/themes.mjs`: `export const ALL_THEMES` (`listThemes()`), `FLAVORED` (`flavoredThemes()`), `CLASSIC_THEMES` (the rest), `FOUNDING_FLAVORED = ['dusk', 'press', 'poster']`, and `familyOf(theme)` (`loadCharacter(theme).family`). Card-art loops keep importing `CLASSIC_ART_THEMES` from `deck-art.mjs`.
  - **A theme's family is not its name.** A later theme may be `family: "press"` under another name. In every loop over `FLAVORED`, an assertion on `data-flavor` expects `familyOf(theme)`, not `theme` (`slides.test.mjs:159-168`, `scene-browser.test.mjs:58`, `page.test.mjs:257-265`), and per-look expectations (numeral position, shadow, cover layout) are keyed by the pack's `family` or `numeral`. A test that only describes the three founding looks loops over `FOUNDING_FLAVORED`.
  - `P/bin/sync-theme-docs.mjs`: `export function renderBlock(kind, themes)` and `export function syncThemeDocs({ check = false, files = DOC_FILES } = {})` returning `{ changed: string[] }`; CLI `node P/bin/sync-theme-docs.mjs [--check]`, exit 1 under `--check` when a block is stale. Block kinds, each between `<!-- pa:themes:<kind> -->` and `<!-- /pa:themes:<kind> -->`:
    - `list`: the names as backticked words joined by `, ` in `listThemes()` order.
    - `table`: one row per theme: `| \`name\` | display / body / mono family | summary | suits |`.
    - `guide`: one bullet per theme: ``- `name`: suits``.

- [ ] **Step 1: Write the failing tests.**
  - `P/bin/test/theme-docs.test.mjs`: `every doc block matches the packs` (`syncThemeDocs({ check: true }).changed` deep-equals `[]`); `a stale block is reported` (a temp copy of one doc with a theme name removed from its `list` block is reported in `changed`); `renderBlock('list', ['a','b'])` is ``` `a`, `b` ```; `every DOC_FILES entry has at least one block`.
  - `P/shared/test/theme.test.mjs`: replace the literal list with `the nine founding themes still ship, the list is sorted, paper is the default` (`listThemes()` includes each of the nine names and equals its own sorted copy).
  - `P/bin/test/theme-guidance.test.mjs:35`: the three names become `FAMILIES` imported from `shared/character.mjs`.
- [ ] **Step 2: Run** `node --test "P/bin/test/theme-docs.test.mjs"`. Expected: FAIL, module not found.
- [ ] **Step 3: Write the script and add the markers.** In each doc, wrap the existing theme list, table rows or guidance bullets in the matching block, then run `node P/bin/sync-theme-docs.mjs` so the generated text replaces them. Reword prose that counts themes ("nine themes", "nine shared themes", "the other six themes") so no count remains. Leave `docs/superpowers/**` as written.
- [ ] **Step 4: Replace the literal lists in the test files** above with imports from `X/test/helpers/themes.mjs` (or `listThemes()` in `shared`). `spec.test.mjs:164` builds its expected "available:" string from `listThemes()`; `image-api.test.mjs:152` builds its expected list from `flavoredThemes()` and loops over `CLASSIC_THEMES`; `deck-art.test.mjs:13` becomes "includes the six founding classic themes". Apart from the family rule above, do not change what each test asserts.
- [ ] **Step 5: Run** `node --test "P/shared/test/*.test.mjs"`, the bin tests, and the non-browser explainer files touched (`spec`, `slides`, `deck-art`, `page`, `image-api`). Expected: PASS. Check `P/bin/test/skill-budget.test.mjs` still passes with the marker comments.
- [ ] **Step 6: Commit** `test,docs: theme lists come from the packs`.

---

## Phase 2: character for the six classic themes, in all four skills

Decision 1 applies: the six themes stay in family `classic`. Each gets knob values; each skill reads the knobs through its own small set of rules. Decision 6 applies: gallery pages are rebuilt in Task 22.

### Task 4: Classic knob values and make-explainer's classic character sheet

**Files:**
- Modify: `P/shared/character/{paper,ink,blueprint,editorial,mono,brief}.json`, `P/shared/character.mjs`
- Create: `X/template/character.css`
- Modify: `X/scripts/lib/page.mjs` (`flavorSheets`), `X/template/flavors.css:19-25`, `:259`
- Test: `P/shared/test/character.test.mjs`, new `X/test/character-css.test.mjs`, new `X/test/character-browser.test.mjs`

**Interfaces:**
- Consumes: Task 1 and Task 2 interfaces.
- Produces:
  - `export function grainCss(target = 'body')` in `shared/character.mjs`: the grain recipe now in `flavors.css:19-25` as a string, `<target>::before{…opacity:var(--grain-op)…}` plus the `prefers-reduced-transparency: reduce` and `print` rules that hide it. Returns the same text for every theme; the caller emits it only when `knobs.grain > 0`.
  - `X/template/character.css`: rules scoped `:root[data-flavor="classic"]`, reading `--r-card`, `--r-big`, `--rule-w`, `--head-weight`, `--head-case`, `--head-track`. Loaded for a classic page or deck whose pack has knobs.
  - make-explainer emits `grainCss('html[data-flavor] body')` for every family; lines 19 to 25 of `flavors.css` and the `body::before` part of line 259 are removed. The emitted selector must stay `html[data-flavor] body::before` and the opacity must stay `var(--grain-op)`: `X/test/helpers/grain.mjs:15` hides the grain by that selector and `:110` forces `--grain-op` on `:root[data-flavor]`. Read that helper before moving the rule.

Starting knob values (a design pick: start from the antialgorithm seed in the dispatch prompt, look at shots, adjust, and record the final values in the commit body). `headWeight` must be a weight the display font ships.

| theme | radiusCard / radiusBig | ruleWidth | headWeight | headCase | headTrack | grain | shadow |
|---|---|---|---|---|---|---|---|
| paper | 10px / 16px | 1px | 600 | none | -0.02em | 0.04 | soft |
| ink | 14px / 28px | 1px | 600 | none | -0.03em | 0.07 | soft |
| blueprint | 2px / 2px | 1px | 600 | none | 0.01em | 0 | soft |
| editorial | 0px / 0px | 2px | 600 | none | -0.015em | 0.05 | none |
| mono | 0px / 0px | 1px | 400 | uppercase | 0.04em | 0 | none |
| brief | 4px / 8px | 1px | 600 | none | -0.01em | 0.05 | soft |

`heroLeading` stays 1.05 and `displayScale` 1 for all six; `phone`, `cardInk` stay null; `numeral` stays `none`.

`character.css` covers: headings (`h1`, `.sec-title`, `.slide-title`, `.card-head h3`, `.cmp-col h3`) take weight, case and tracking; boxes (`.tldr`, `.kpi`, `.card`, `.cmp-col`, `.files`, `.det`, `.callout`, `.code`, `.tablewrap`, `.cl-group`, `.img img`) take `--r-card`; `.sec-alt` takes `--r-big` inside `@media (min-width: 641px)` only (the phone reset at `base.css:350` must still win); `.kpi`, `.card` and `.pa-footer` take `--rule-w` as border width. It adds no colour and no new solid fill.

**Constraint that bites here:** dusk, press and poster must not change. The grain move is the one edit that touches them.

- [ ] **Step 1: Write the failing tests.**
  - `X/test/page.test.mjs`: the Task 2 test `a paper page is byte-identical in its THEME block to themeCss(paper)` becomes `a paper page carries its pack block after the theme tokens`.
  - `character.test.mjs`: replace `a classic pack emits no CSS in phase 1` with `every theme has knobs` (no pack has `knobs: null`) and `paper emits its knobs at :root` (the string contains `--r-card:10px` or the final recorded value; assert against the pack, not a literal). Add `grainCss names its target and hides in print and under reduced transparency`.
  - `X/test/character-css.test.mjs`: `character.css is scoped to the classic family` (every rule's selector starts with `:root[data-flavor="classic"]` or sits in a media block whose rules do); `it reads the six knobs and sets no colour` (contains each `var(--…)` name; contains no `#`, no `color:` and no `background`); `a paper page loads it and a dusk page does not`; `flavors.css no longer carries the grain rule`.
  - `X/test/character-browser.test.mjs` (Playwright, `reducedMotion: 'reduce'`, 1280 and 390): for each classic theme, the computed `border-radius` of `.card` equals the pack's `radiusCard`, the computed `font-weight` of `.sec-title` equals `headWeight`, `text-transform` equals `headCase`; at 390 px `.sec-alt` has radius `0px`; `body::before` exists only when `grain > 0`; the page does not scroll sideways.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Build the Task 2 baseline again first if `gate1/before-shots` is gone.
- [ ] **Step 4: Run** the three test files, then the Task 2 gate for dusk, press and poster (24 PNG pairs byte-equal). Then, one at a time: `X/test/effects-browser.test.mjs` (the grain contrast proof), `X/test/nowrap-browser.test.mjs`, `X/test/kpi-rows-browser.test.mjs`, `X/test/plan-browser.test.mjs` (plan pages default to `mono`, which `plan.css` styles through `[data-theme-name="mono"]`; fix a clash in `character.css`, not in `plan.css`). Shoot one page and one deck per classic theme into `<repo>/.scratch/theme-scroll-plan/gate2/` and open the PNGs.
- [ ] **Step 5: Commit** `feat: character for the six classic themes in make-explainer`. The body states the intended visual change for the six themes, the final knob values, and that dusk, press and poster are byte-equal.

### Task 5: make-dashboard applies the knobs

**Files:**
- Modify: `P/skills/make-dashboard/scripts/lib/html.mjs:169`, `P/skills/make-dashboard/template/page.html:23`, `:32`, `:64`, `:66`
- Test: `P/skills/make-dashboard/test/theme-page.test.mjs`, new `P/skills/make-dashboard/test/character-browser.test.mjs`

**Interfaces:**
- Consumes: `characterFor`, `characterCss`, `grainCss` from the skill's `shared/character.mjs` copy.
- Produces: THEME is `themeCss(theme)`, `numeralCss(theme.fonts)`, `characterCss(characterFor(theme))`, and `grainCss('body')` when `knobs?.grain > 0`. Use `characterFor`, never `loadCharacter(theme.name)`: `old-theme.test.mjs` builds with theme files that have no pack. Template rules read the knobs with today's values as fallbacks: `.kpi, .card { border-radius: var(--r-card, 12px); border-width: var(--rule-w, 1px); }`, `h1, .card h2 { font-weight: var(--head-weight, var(--display-weight)); text-transform: var(--head-case, none); letter-spacing: var(--head-track, var(--track-display)); }`.

**Constraint that bites here:** this changes the default dashboard (`paper`) on purpose. The JSON goldens in `test/golden/` hold chart data, not page CSS, and must not change.

- [ ] **Step 1: Write the failing tests.** `theme-page.test.mjs`: `a paper dashboard carries its character block` (html includes `--r-card:` and `--head-weight:` after the theme tokens); `a theme with no pack builds with the fallbacks` (Review Focus 1: use the skill-copy helper of `old-theme.test.mjs:25` to add a complete theme file under a new name with no pack; exit 0, no `--r-card:` in the html). `character-browser.test.mjs` at 1280 and 390 for `paper`, `mono` and `dusk`: computed radius of `.card` equals the pack value; `h1` weight equals `headWeight`; no sideways scroll; the export menu still opens above the grain layer (click it, the menu is the element at its own centre point).
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the two files and `old-theme.test.mjs`, then one at a time `nowrap-browser.test.mjs`, `chart-fit-browser.test.mjs`, `layout-browser.test.mjs`, `restrained-browser.test.mjs`. Expected: PASS. Shoot the `support-ops` gallery spec in paper at 390 and 1280 into `gate2/` and open the PNGs.
- [ ] **Step 5: Commit** `feat(make-dashboard): pages take their theme's character`. The body states the intended change to the default look.

### Task 6: make-diagram applies the knobs to its chrome

**Files:**
- Modify: `P/skills/make-diagram/scripts/lib/viewer.mjs:150`, `P/skills/make-diagram/template/viewer.html:34`, `:40`, `:68`, `:95`, `:101`, `:120`, `:146`, `:153`
- Test: `P/skills/make-diagram/test/theme.test.mjs`, new `P/skills/make-diagram/test/character-browser.test.mjs`

**Interfaces:**
- Consumes: `characterFor`, `characterCss`, `grainCss`.
- Produces: THEME is `themeCss(theme)` plus `characterCss(characterFor(theme))` plus `grainCss('body')` when `knobs?.grain > 0`. `themeFor` (`scripts/lib/theme.mjs:9`) accepts a loaded theme object from make-explainer and make-scene, so use `characterFor`, which never throws. Chrome rules read the knobs with fallbacks: `.tool`, `.find`, `.legend`, `.tip`, the phone menus take `border-radius: min(var(--r-card, 8px), 12px)` (a 22 px radius on a 28 px button reads as a pill; the cap keeps it a button); `h1` and `.panel-title` take weight, case and tracking; `.panel` takes `border-left-width: var(--rule-w, 1px)`.

**Constraint that bites here (decision 2):** node geometry and `svg-export.mjs` are not touched. `test/golden/*.svg` and `*.layout.json` must not change. The grain layer must not take pointer events from the stage.

- [ ] **Step 1: Write the failing tests.** `theme.test.mjs`: `the viewer carries the character block for blueprint`; `svg export carries none` (`--r-card` absent from `--format svg` output); `a theme object with an unshipped name builds` (`buildDiagram(spec, { theme: { ...loadTheme('paper'), name: 'custom' } })` does not throw and the html has no `--r-card:`). `character-browser.test.mjs` at 1280 and 390 for `blueprint`, `dusk`, `poster`: `.tool` radius is at most 12px and equals `min(pack, 12)`; `h1` weight equals `headWeight`; a click at a node's centre still selects it (the panel opens); wheel over the stage still zooms.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the two files, `look-quiet.test.mjs`, `look.test.mjs`, the golden tests in `render.test.mjs`, then one at a time `look-browser.test.mjs`, `phone-chrome-browser.test.mjs`. Expected: PASS, goldens untouched.
- [ ] **Step 5: Commit** `feat(make-diagram): viewer chrome takes its theme's character`.

### Task 7: make-scene applies the knobs to its chrome

**Files:**
- Modify: `P/skills/make-scene/scripts/lib/page.mjs:27`, `P/skills/make-scene/template/page.html:27`, `:30`, `P/skills/make-scene/template/page.css` (chrome rules with a radius or a heading)
- Test: `P/skills/make-scene/test/page-look.test.mjs`, new `P/skills/make-scene/test/character-browser.test.mjs`

**Interfaces:**
- Consumes: `characterFor`, `characterCss`, `grainCss`.
- Produces: THEME is `inlineCss(themeCss(theme) + '\n' + characterCss(characterFor(theme)))`, plus `grainCss('body')` when `knobs?.grain > 0` (`characterFor`, because `themeFor` in `scripts/lib/theme.mjs:8` accepts a theme object). `h1` takes `font-weight: var(--head-weight, 600)`, case and tracking; `.tool` and the other chrome boxes take `border-radius: min(var(--r-card, 8px), 12px)`.

**Constraint that bites here:** the 3D look (`template/runtime/look.js`) is keyed by sky, not theme, and is not touched. The page-size cap test (`page-cap.test.mjs`) must still pass with the added CSS. The grain layer sits over the canvas: it must not take pointer events, and it is hidden in the full-screen fallback if it covers controls.

- [ ] **Step 1: Write the failing tests.** `page-look.test.mjs`: `a dusk scene page carries --r-card:22px and --head-weight:700`; `a theme object with an unshipped name builds` (a copy of the loaded `paper` theme renamed `custom`; no throw, no `--r-card:`). `character-browser.test.mjs` at 1280 and 390 for `dusk` and `paper`: `h1` weight equals `headWeight`; `.tool` radius is `min(pack, 12)`; a drag on the canvas still orbits (the camera state changes); `prefers-reduced-transparency: reduce` removes `body::before`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the two files, `page-cap.test.mjs`, `render-look.test.mjs`, then one at a time `look-browser.test.mjs`, `chrome-browser.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(make-scene): page chrome takes its theme's character`.

---

## Phase 3: default explainer rhythm

### Task 8: Section widths, bands, media groups, fewer numerals

**Files:**
- Modify: `X/scripts/lib/sections.mjs:39-40`, the render modules that export `band` (add `width`), `X/scripts/lib/page.mjs:147-156`, `:235-239`, `:255-262`, `X/template/base.css:66`, `:89-98`, `:348-364`, `X/template/flavors.css:89-126`, `:252`, `:263`
- Test: new `X/test/rhythm.test.mjs`, new `X/test/rhythm-browser.test.mjs`, `X/test/golden/{core,recap,concept,checklist,plan}.body.html`

**Interfaces:**
- Consumes: `data-numeral` from Task 2.
- Produces:
  - Registry field `width`: `'text'` (default), `'wide'` or `'full'`. `wide`: cards, kpis, compare, table, chart, diagram, scene, image, motion. `full`: quote. Everything else is `text`.
  - Section classes: `sec-wide` or `sec-full` from `width`; `sec-band` (a surface band across the whole content column) on every `full` section and on every media group; `sec-num` on a titled section whose width is `wide` or `full`.
  - Media group: a run of two or more consecutive `image` or `motion` sections (mixed runs count) is wrapped in `<div class="sec-group sec-band" data-count="N">…</div>`. Each section inside keeps its own `<section class="sec …">`, id and heading.
  - CSS: `.sections` grows to the full content column; a `text` section keeps `max-width: var(--col)`; `.sec-group` is a two-column grid from 900 px and one column below; numeral rules and the section counter key on `.sec-num` instead of `.sec:has(> .sec-title)`.
  - `export function mediaRuns(sections)` in `page.mjs`: returns `[{ start, end }]` (end exclusive) for runs of length 2 or more.

**Constraints that bite here:** this changes the default page on purpose, so five body goldens change; the deck golden (`slides.body.html`) must not. Section ids, heading ids and the contents list must be identical before and after. The rise-in still observes every `.sec`. Print keeps every section visible and unstyled bands (`base.css:358-364`).

- [ ] **Step 1: Write the failing tests.**
  - `rhythm.test.mjs`: `mediaRuns` on types `[text, image, image, text, motion, image, motion, cards, image]` gives `[{1,3},{4,7}]`; `a cards section is sec-wide and a text section is not`; `a quote is sec-full sec-band`; `two images in a row share one sec-group with data-count="2"; a single image is not grouped`; `a titled cards section has sec-num; a titled text section does not; an untitled cards section does not`; `section ids and the contents list are the same as on main` (build `core.explainer.json`, compare every `id="…"` inside `<main>` and every `.toc a[href]` with the values in the current `core.body.html` golden); `the hero tldr is untouched`.
  - `rhythm-browser.test.mjs` (1280 and 390, dusk, press, poster and paper): at 1280 a `.sec-wide` is at least 120 px wider than a `.sec-text`; at 390 no section is wider than the viewport and the page does not scroll sideways; a `.sec-group` has two columns at 1280 and one at 390; the number of sections whose `::before` has content equals the number of `.sec-num` (0 for paper); after `window.print` emulation every `.sec` has opacity 1.
- [ ] **Step 2: Run** `rhythm.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep `altFlags` as it is except that a section in a band (`sec-full` or inside a group) never also gets `sec-alt`.
- [ ] **Step 4: Regenerate the five page goldens** with the golden helper's `UPDATE_GOLDEN=1` switch (the orchestrator runs it if the shell guard refuses an env prefix). Read each golden's diff: only class additions and `sec-group` wrappers are allowed. `slides.body.html` must show no diff.
- [ ] **Step 5: Run** `rhythm.test.mjs`, `golden.test.mjs`, `page.test.mjs`, then one at a time `rhythm-browser.test.mjs`, `browser.test.mjs`, `nowrap-browser.test.mjs`. Build `X/test/fixtures/all-types.explainer.json` in dusk, run `node X/scripts/check.mjs <page> --shots <repo>/.scratch/theme-scroll-plan/gate3` and open the four PNGs.
- [ ] **Step 6: Commit** `feat(make-explainer): section rhythm for the default page`. The body states the intended visual change and names the five goldens.

### Task 9: Dusk art drawn by a method, with layers

**Files:**
- Modify: `P/shared/art/dusk.mjs` (rewrite), `P/shared/art.mjs:57-80`, `P/shared/art/pieces.mjs` (only if a helper is shared), `P/shared/test/art.test.mjs`, `P/shared/test/fixtures/art-pins.json`
- Test: `P/shared/test/art.test.mjs`, `X/test/deck-art.test.mjs`

**Interfaces:**
- Consumes: the generator context `ctx` built in `art.mjs:68-75` (`W`, `H`, `S`, `L`, `c`, `mode`, `r`, `tone`, `id`).
- Produces:
  - Generator contract: `(ctx) => { defs, body, grain, layers? }`. `layers` is an optional `[{ defs, body }]`, far to near: each entry carries the defs its own body refers to, so a layer can stand alone. When present, `body === layers.map((l) => l.body).join('')` and `defs === layers.map((l) => l.defs).join('')`. `artSvg` output for press, poster and the six others does not change by one byte.
  - `export function artLayers({ theme, seed, width, height, mode = 'dark' })` in `art.mjs`: returns `string[]`, one standalone `<svg>` per layer with the same `viewBox`, size and `preserveAspectRatio` as `artSvg`, root attribute `data-art-layer="<i>"`, its own `<defs>` from that layer's `defs`, ids unique across the set (the id helper `ctx.id` already gives unique ids within one drawing; no id is shared between two layers). The first carries the ground, the last carries the grain filter. For a generator with no `layers` it returns `[artSvg(sameArgs)]`.
  - `export const LAYERED_ART`: the theme names whose generator returns layers (computed once, frozen).

**The design pick (decision 4).** All three dusk variants (`duskBlobs`, `duskOrbs`, `duskWaves`) go. The new drawing is made by one named method with visible marks, in theme tokens only. Method families to choose from, or one the seed suggests: hatched or contour line fields, cut-paper planes with hard edges, dot or line screens, stippled relief, plotted curves. Not allowed: soft radial blobs, orbs, mesh or aurora gradients. Start from the antialgorithm visual seed and the recent-moves list in the dispatch prompt; name the method in the module's header comment and in the commit body. The drawing must read in three crops: the page hero strip (11rem tall, full width), the hero column (about 17rem tall), and a 1920 by 1080 deck cover under the 84 % scrim. Composition varies with the seed; the method does not.

- [ ] **Step 1: Write the failing tests** in `art.test.mjs`:
  - `dusk draws by method, not by gradient`: for 3 seeds and both modes the SVG has no `<radialGradient` and at most one `<linearGradient`.
  - `dusk gives 3 to 5 layers`: `artLayers` for dusk returns 3 to 5 strings; each starts with `<svg`, has exactly one xmlns, is under 60 KB, has no dangling `url(#…)`, and `data-art-layer` counts up from 0; ids are unique across the layers; only the last has a `<filter`.
  - `the layers are the flat drawing`: every layer's inner drawing appears, in order, inside `artSvg` for the same arguments.
  - `a theme without layers gives one layer equal to artSvg`: for `press`.
  - `LAYERED_ART` includes `dusk` and is a subset of `listThemes()`.
  - Rename the pin test to `press and poster keep their pinned bytes; dusk is pinned to the method drawing`; it still expects 90 keys.
- [ ] **Step 2: Run** `node --test "P/shared/test/art.test.mjs"`. Expected: FAIL.
- [ ] **Step 3: Implement** the generator and `artLayers`.
- [ ] **Step 4: Re-pin dusk only.** A scratch script recomputes the SHA-256 for the 30 keys that start with `dusk|` and rewrites the fixture. `git diff --stat` on the fixture must show 30 changed lines and no `press|` or `poster|` line.
- [ ] **Step 5: Run** the shared tests, sync shared, `--check`, then `X/test/deck-art.test.mjs`, `X/test/flavor.test.mjs` (the scrim proof over the new art's token colours), and one at a time `X/test/flavor-browser.test.mjs`, `X/test/deck-look-browser.test.mjs`. Shoot a dusk page and a dusk deck, light and dark, 390 and 1280, into `gate3/` and open them: the hero must not read as soft shapes on cream.
- [ ] **Step 6: Commit** `feat(shared): dusk art drawn by <method>, in layers`. The body states the intended visual change to dusk heroes and deck covers and that 30 dusk pins moved.

---

## Phase 4: shared scroll engine and checks

### Task 10: `shared/scroll/` engine

**Files:**
- Create: `P/shared/scroll/runtime.js`, `P/shared/scroll/stage.css`, `P/shared/scroll/index.mjs`
- Test: `P/shared/test/scroll.test.mjs`, `X/test/scroll-engine-browser.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces (Node, `index.mjs`):

```js
export const SCROLL_CSS;        // stage.css as a string
export const SCROLL_JS;         // runtime.js as a string, for inlining
export const SCROLL_HEAD_JS;    // arms the page before first paint (see below)
export const SCROLL_SUPPORTS = '((animation-timeline: scroll()) and (animation-range: 0% 100%))';
export const STAGE_LIMITS = Object.freeze({ stages: 3, totalSvh: 1500, lengthSvh: Object.freeze([120, 600]), defaultLengthSvh: 300 });
```

- Produces (browser, `runtime.js`, an IIFE that sets `PAScroll` on `window`, or on `globalThis` under Node so the pure parts are unit-tested, like `X/template/pa-lib.js`):

```js
PAScroll.clamp01(x)                               // -> number
PAScroll.range(p, a, b)                           // -> 0..1: where p sits inside the window [a, b]
PAScroll.stepAt(p, n)                             // -> integer 0..n-1
PAScroll.pinProgress(top, height, viewport)       // -> 0..1 = clamp01(-top / (height - viewport)); 1 when height <= viewport
PAScroll.coverProgress(scrollTop, flowTop, viewport)   // -> 0..1 = clamp01((scrollTop - flowTop) / viewport)
PAScroll.mount({ root = null } = {})              // root: the scroller element, null for the window -> { stages, refresh(), destroy() }; sets window.PAScrollReady = true
PAScroll.onProgress(stage, callback)              // callback(p, stage) on each change -> an unsubscribe function
PAScroll.progressOf(stage)                        // -> number
PAScroll.scrollToProgress(stage, p)               // scrolls the stage's scroller so the stage sits at p; behaviour 'auto'
```

- Produces (markup and CSS contract):

```html
<div class="pa-stage" data-pa-stage="pin" data-pa-steps="4" style="--stage-len:300">
  <div class="pa-pin">…</div>
</div>
```

  - `@property --p { syntax: '<number>'; inherits: true; initial-value: 1; }`: the default is the final state.
  - `SCROLL_HEAD_JS` adds class `pa-scroll` to `<html>` only when `prefers-reduced-motion` is not `reduce`, and removes it after 2000 ms unless `window.PAScrollReady === true`.
  - Under `.pa-scroll`, a pin stage that is not `.pa-off` is `calc(var(--stage-len) * 1svh)` tall and its `.pa-pin` is `position: sticky; top: 0; height: 100svh`.
  - CSS path, inside `@supports` with `SCROLL_SUPPORTS`: `@keyframes pa-p { from { --p: 0 } to { --p: 1 } }` runs on the stage with `animation-timeline: view()` and `animation-range: contain 0% contain 100%`. Fallback path: one `requestAnimationFrame` loop, started by a passive scroll or resize event and stopped when idle, writes `--p` inline. With a subscriber (`onProgress`) or `data-pa-steps`, the loop also runs on the CSS path and writes the integer `data-pa-step`.
  - `data-pa-stage="cover"`: the stage is itself sticky; progress is `coverProgress` (Task 18 uses it).
  - Unpin rule: at mount and on resize, a pin stage whose `.pa-pin` content is taller than the viewport gets class `pa-off` (static, auto height, `--p: 1`).
  - `@media (prefers-reduced-motion: reduce)` and `@media print`: `.pa-stage` has `height: auto`, no animation, `--p: 1`; `.pa-pin` is `position: static; height: auto; overflow: visible`. These rules use `!important` so they beat an inline `--p`.

- [ ] **Step 1: Write the failing tests** in `P/shared/test/scroll.test.mjs`:
  - `pinProgress`: `(0, 3000, 1000)` is 0; `(-1000, 3000, 1000)` is 0.5; `(-2500, 3000, 1000)` is 1; `(200, 3000, 1000)` is 0; `(0, 800, 1000)` is 1.
  - `range`: `(0.5, 0.25, 0.75)` is 0.5; `(0.1, 0.25, 0.75)` is 0; `(1, 0.25, 0.75)` is 1; `(0.5, 0.5, 0.5)` is 1.
  - `stepAt`: `(0, 4)` is 0; `(0.49, 4)` is 1; `(1, 4)` is 3.
  - `coverProgress(1500, 1000, 1000)` is 0.5.
  - `STAGE_LIMITS` equals `{ stages: 3, totalSvh: 1500, lengthSvh: [120, 600], defaultLengthSvh: 300 }`.
  - `the CSS is gated and safe`: `SCROLL_CSS` contains `@supports ((animation-timeline: scroll()) and (animation-range: 0% 100%))`, a `prefers-reduced-motion: reduce` block and a `print` block that each set `position: static` and `height: auto`; no `@keyframes` block mentions `filter`; no `url(` appears.
  - `the script never takes over scrolling and never calls out`: `SCROLL_JS` has none of `wheel`, `touchmove`, `preventDefault`, `fetch(`, `XMLHttpRequest`, `import(`, `behavior: 'smooth'`.
- [ ] **Step 2: Write the failing browser tests** in `X/test/scroll-engine-browser.test.mjs`. Each builds a small page in the test from `SCROLL_HEAD_JS`, `SCROLL_CSS`, `SCROLL_JS` and one 300 svh stage between two tall blocks:
  - `CSS path: --p follows the scroll` (motion allowed): at the stage's 0, 50 and 100 % the computed `--p` is within 0.05 of 0, 0.5 and 1, and the pin's top is 0 at 50 %.
  - `fallback path gives the same numbers`: an init script makes `CSS.supports` return false for `animation-timeline`; same three assertions.
  - `reduced motion: nothing pins`: `reducedMotion: 'reduce'`; `<html>` has no `pa-scroll`, the pin's computed position is `static`, `--p` is 1.
  - `the page disarms when the runtime never starts` (Review Focus 3): a page with the head script and CSS but no runtime; after 2.2 s `<html>` has no `pa-scroll` and the pin is static.
  - `a pin taller than the viewport unpins` (Review Focus 2): viewport 390 by 500 with 1200 px of pin content; the stage has `pa-off`, the last line of the content can be scrolled into view, nothing is clipped.
  - `resize recomputes`: after `setViewportSize`, `--p` at the same scroll position matches `pinProgress` for the new sizes.
  - `onProgress fires and unsubscribes`.
- [ ] **Step 3: Run** both. Expected: FAIL, modules not found.
- [ ] **Step 4: Implement** the three files. `index.mjs` reads the two siblings with `fs.readFileSync(new URL(…, import.meta.url))`.
- [ ] **Step 5: Run** the shared tests, sync shared, `--check`, then `scroll-engine-browser.test.mjs` on its own. Expected: PASS.
- [ ] **Step 6: Commit** `feat(shared): scroll stage engine (CSS timelines first, rAF fallback)`.

### Task 11: `check.mjs` motion-on, no-JS and print passes

**Files:**
- Create: `P/shared/scroll/probe.mjs`
- Modify: `X/scripts/check.mjs` (header comment, `checkPage`, `okLine`, `report`), `X/SKILL.md` (the check step, one line)
- Test: `P/shared/test/scroll-probe.test.mjs`, `X/test/check-scroll.test.mjs`

**Interfaces:**
- Consumes: the markup contract of Task 10; `launchBrowser` and the viewport loop in `check.mjs:295-327`.
- Produces (`probe.mjs`, in the style of `shared/nowrap-probe.mjs`):

```js
export const SCROLL_STOPS = Object.freeze([0, 25, 50, 75, 100]);
export const stagesProbe;       // runs in the page -> [{ index, kind, top, height, pinTop, p, off }]
export const hiddenTextProbe;   // runs in the page -> [{ key, what, why }]: every element with text of its own that a reader cannot see (display none, opacity 0 through any ancestor, visibility hidden, zero box, clipped by an ancestor). key = closest [id] + '|' + tag + '|' + first 60 chars of own text: the same element gives the same key in every pass
export function newlyHidden(found, baseline);   // -> the entries of found whose key is not in baseline (both are hiddenTextProbe results)
export const stuckProbe;        // runs in the page -> [{ what, position }]: elements inside .pa-stage or [data-deck] whose computed position is sticky or fixed
export async function scrollTo(page, { scroller = null, top });   // half-viewport steps, two animation frames per step
export function stopProblems(label, index, samples);   // samples: [{ stop, p, pinTop }] -> string[]
```

- Produces (`check.mjs`): the three passes run only for a page that has `.pa-stage` or `[data-deck][data-scroll="stages"]` (found in the first normal viewport). They reuse the one browser.
  - **Hidden text is judged against a baseline, not a skip list.** The default page hides text by design (`.anchor` at opacity 0 until hover in `base.css:99`, the simple-text twin in `simple.css:5`, closed `<details>`, and the controls print removes in `base.css:359`). So each pass reports `newlyHidden(found, baseline)` only. Screen baseline: `hiddenTextProbe` in the existing reduced-motion pass at the same width, before any scroll. Print baseline: the same reduced-motion page at 1280 with print media emulated, before any scroll.
  - Motion pass at 1280 and 390, `reducedMotion: 'no-preference'`: for each stage, scroll to each of `SCROLL_STOPS` percent of its own range and sample; then scroll to the end and run `hiddenTextProbe`.
  - No-JS pass at 1280, `javaScriptEnabled: false` (it does not wait for `paReady`): `hiddenTextProbe` and `stuckProbe`.
  - Print pass at 1280: load with motion allowed, scroll to 50 % of the first stage, then `page.emulateMedia({ media: 'print' })`: `hiddenTextProbe` and `stuckProbe` (Review Focus 5).
  - Problems, exact wording: `<label> (motion): stage <n> did not move: --p stayed at <v> across its five stops`; `<label> (motion): stage <n> is not pinned at <stop>% of its range`; `<label> (motion): stage <n> ends at --p <v>, expected 1`; `<label> (motion): after scrolling to the end <what> is still hidden (<why>)`; `<label> (no JS): <what> is hidden (<why>)`; `<label> (no JS): <what> is <position>; nothing may pin without JS`; `<label> (print): <what> is hidden (<why>)`; `<label> (print): <what> is <position>; print must not pin`. A stage with class `pa-off` is exempt from the pinned and moved checks.
  - `--shots <dir>` also writes `scroll-<width>-<stop>.png` at the five stops of the whole document for 390 and 1280 (light).
  - The result gains `stages`; the ok line reads `check: ok (3 viewports, 2 stages)`; `--json` carries `"stages": 2`. The watchdog grows by `SCROLL_EXTRA_MS = 30000` only for such a page.

- [ ] **Step 1: Write the failing tests.**
  - `scroll-probe.test.mjs`: `newlyHidden([{ key: 'a' }, { key: 'b' }], [{ key: 'a' }])` returns the `b` entry only; `stopProblems` returns `[]` for samples 0, 0.25, 0.5, 0.75, 1 with `pinTop` 0 at the middle stops; one "did not move" line for five equal values; one "not pinned" line when `pinTop` is 40 at 50 %; one "ends at" line when the last is 0.6.
  - `check-scroll.test.mjs` (browser, serial; pages built in the test from Task 10's strings): `a good stage page passes with stages: 1`; `a stalled stage is reported` (armed page, timeline animation removed, runtime removed after mount); `content left at opacity 0 after the last stop is reported`; `a page whose print CSS keeps sticky is reported`; `text that only JS reveals is reported by the no-JS pass`; `print from the middle of a stage shows the final state` (passes for the good page); `a page with no stage runs no extra pass` (the result has no `stages` key and `viewports` is 3); `text hidden by design is not reported` (the good stage page plus a heading anchor at opacity 0 and a simple-text twin: ok).
- [ ] **Step 2: Run** both. Expected: FAIL.
- [ ] **Step 3: Implement.** Update the header comment of `check.mjs` (it is the tool's contract) and the one line in `X/SKILL.md` that says what the check covers.
- [ ] **Step 4: Run** `scroll-probe.test.mjs`, sync shared, `--check`, then one at a time `check-scroll.test.mjs` and `check-cli.test.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(make-explainer): check.mjs motion, no-JS and print passes for scroll pages`.

---

## Phase 5: explainer `"layout": "story"`

Shared rules for Tasks 12 to 17, repeated because each implementer sees one task:

- Story is opt-in. A spec without `"layout": "story"` builds the same bytes as before the task (the goldens prove it).
- `MOMENT_TYPES` (Task 12, `X/scripts/lib/schema.mjs`) already names all five moments and the section types each takes; Tasks 13 to 17 add the effect, not the name.
- Every word stays in the DOM in reading order. Text inside a stage keeps computed opacity 1 at every scroll stop; state is shown with markers, ink and position, not by dimming text.
- Without `.pa-scroll` on `<html>` (no JS, reduced motion) and in print, a staged section renders as today's section.
- After each moment lands, a page that uses it must pass `node X/scripts/check.mjs <page>` with `stages: 1`.

### Task 12: Story layout, lint and the one-time reveal

**Files:**
- Create: `X/scripts/lib/story.mjs`, `X/template/story.css`, `X/template/story.js`
- Modify: `X/scripts/lib/schema.mjs:11-22`, `:101-103`, `:199-209`, `X/scripts/lib/spec.mjs:143-145`, `X/scripts/lib/page.mjs` (`renderSection`, `buildPage` parts), `X/template/page.html:2`, `:11-24`, `:35`, `:61`, `X/references/schema.md`, `X/SKILL.md`
- Test: new `X/test/story-spec.test.mjs`, `X/test/story-page.test.mjs`, `X/test/story-browser.test.mjs`

**Interfaces:**
- Consumes: `SCROLL_CSS`, `SCROLL_JS`, `SCROLL_HEAD_JS`, `STAGE_LIMITS` (Task 10).
- Produces (spec fields):

```json
{ "layout": "story",
  "hero": { "scroll": { "moment": "layers", "length": 300 } },
  "sections": [ { "type": "steps", "items": [], "scroll": { "moment": "path", "length": 300 } } ] }
```

- Produces (code):

```js
// schema.mjs
export const LAYOUTS = ['standard', 'story'];
export const MOMENT_TYPES = Object.freeze({   // moment -> section types it works on; the whole map ships in this task
  path: ['steps', 'timeline'], reel: ['cards'], build: ['chart'], story: ['diagram'], layers: [],   // layers: the hero only
});
// ROOT_SCHEMA gains layout: { enum: LAYOUTS } and hero: { scroll }; every section schema gains scroll: { moment: enum of MOMENT_TYPES keys, length?: integer }
// story.mjs
export const STORY_LIMITS = Object.freeze({ moments: 1, ...STAGE_LIMITS });
export const isStory = (spec) => spec.layout === 'story';
export function storyMoments(spec);     // -> [{ at: 'hero' | 'sections[i]', index: number | null, moment, length }], length defaulted
export function checkStory(spec, errors, limits = STORY_LIMITS);   // pushes { path, message }; the third argument exists so the stage and svh caps can be tested
export function stageHtml({ moment, length, steps = 0, inner });   // -> Task 10 markup with class `st-<moment>`
```

- `renderSection` wraps a section that has `scroll` (on a story page) so the heading is pinned with the body: `<section class="sec sec-<type> sec-staged" …>` + `stageHtml({ moment, length, steps: section.items?.length ?? 0, inner: heading + body })` + `</section>`. `ctx.story` is `isStory(spec)`.
- In this task every moment gets the generic stage only: the section pins for its length and `--p` runs 0 to 1, with no effect drawn from it. Tasks 13 to 17 each add one moment's effect and its own errors. The hero's `layers` moment validates here and renders in Task 15.
- A staged section's heading sits under `.pa-pin`, not directly under `.sec`. So a staged section never gets `sec-num` (no numeral, and the counter skips it), and the `flavors.css` rules that float a numeral beside a direct-child heading (`:103-105`, `:123-126`) do not apply to it. Heading rules keyed on `.sec-title` as a descendant still apply.
- A story page gets `data-layout="story"` on `<html>`, `SCROLL_HEAD_JS` in the head script, `SCROLL_CSS` and `story.css` in a `<style>`, and `SCROLL_JS` and `story.js` (which calls `PAScroll.mount()`) before the runtime. A standard page gets none of these.
- Reveal: on a story page each `.sec` rises in once (the existing `rise-ready` and `.in` mechanism, with its 2 s and 2.5 s safety nets) and a haze layer leaves at the same time: `.sec::after`, a token-coloured block with a static `filter: blur(…)`, `pointer-events: none`, opacity 1 to 0 by transition. No haze under `prefers-reduced-transparency: reduce`, reduced motion or print.

`checkStory` errors, exact wording (decision 5):

| path | message |
|---|---|
| `layout` | `layout "story" is a page layout and this spec renders as slides; remove layout` |
| `sections[i].scroll` | `scroll needs "layout": "story" at the top level; add it or remove scroll` |
| `hero` | `hero.scroll needs "layout": "story" at the top level; add it or remove hero` |
| `sections[i].scroll.moment` | `moment "path" works on steps and timeline sections, not on cards; move it or remove scroll` |
| `hero.scroll.moment` | `the hero takes the "layers" moment only` |
| `sections[i].scroll` | `a story page has one scroll moment and sections[2] already has it; remove this one` |
| `sections[i].scroll.length` | `length is 90 svh; use 120 to 600` |
| `sections` | `the page pins 4 stages; the limit is 3` and `the stages add up to 1800 svh; the limit is 1500` (reachable only when `moments` is raised; tested with `checkStory(spec, errors, { ...STORY_LIMITS, moments: 9 })`) |

- [ ] **Step 1: Write the failing tests.**
  - `story-spec.test.mjs`: one test per row of the table, each asserting path and message; `MOMENT_TYPES has the five moments` (keys `path, reel, build, story, layers`); `a story page with no moment is valid`; `an unknown layout gets the schema's enum error`; `storyMoments defaults length to 300`.
  - `story-page.test.mjs`: `a story page carries data-layout, the scroll CSS and the scroll script`; `a staged cards section has sec-staged, no sec-num, and its heading inside .pa-pin` (the same section without `scroll` has `sec-num`); `a standard page carries none of them` (no `pa-stage`, no `PAScroll`, no `data-layout`); `the five page goldens are unchanged`.
  - `story-browser.test.mjs` (1280 and 390, dusk and paper): after scrolling to the end every `.sec` has class `in` and its `::after` has opacity 0; the haze has a computed `filter` that is a blur and no running animation or transition names `filter` (`document.getAnimations()`); with `prefers-reduced-transparency: reduce` emulated (a CDP session, `Emulation.setEmulatedMedia` with that feature; Playwright has no option for it) the haze is `display: none`; on a dusk page with one staged cards section, the staged heading's computed font size and weight equal an unstaged section heading's and no numeral pseudo-element has content on the staged section; `check.mjs` is ok with `stages: 1` on that page, and ok with no `stages` key on a story page with no moment.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Document `layout`, `hero.scroll` and `scroll` in `X/references/schema.md`; add three sentences to `X/SKILL.md` on when a story fits (a narrative page read top to bottom) and when it does not (checklists, plans, reference pages), and that a page has one moment.
- [ ] **Step 4: Run** the three files and `golden.test.mjs`, `spec.test.mjs`, `validate-cli.test.mjs`, and the bin tests (`skill-budget`). Expected: PASS.
- [ ] **Step 5: Commit** `feat(make-explainer): opt-in story layout with one scroll moment per page`.

### Task 13: Moment `path`: steps and timeline draw themselves

**Files:**
- Modify: `X/scripts/lib/story.mjs`, `X/scripts/lib/render/steps.mjs`, `X/scripts/lib/render/timeline.mjs`, `X/template/story.css`, `X/references/schema.md`
- Create: `X/test/fixtures/story-path.explainer.json`
- Test: new `X/test/story-path.test.mjs`, `X/test/story-path-browser.test.mjs`

**Interfaces:**
- Consumes: `stageHtml`, `ctx.story`, the stage wrapper from Task 12; `--p` from Task 10.
- Produces: `export function pathSvg(count)` in `story.mjs`: one decorative `<svg class="st-path-svg" aria-hidden="true" focusable="false">` with a ghost path (`class="st-ghost"`) and an ink path (`class="st-ink"`, `pathLength="1"`), a meandering spine with one node per item. The renderers, when `ctx.story` and `section.scroll?.moment === 'path'`, put `pathSvg(n)` before the list and give item `i` of `n` the inline style `--k:<i/n>`; the stage gets `data-pa-steps="n"`. CSS: `.st-ink { stroke-dasharray: 1; stroke-dashoffset: calc(1 - var(--p)); }`; an item's marker fills once `--p` reaches its `--k`. Strokes use theme tokens.

- [ ] **Step 1: Write the failing tests.**
  - `story-path.test.mjs`: `a staged steps section holds the path svg and every item in order`; `each item carries --k = i / n`; `the same section without scroll renders exactly as today`; `timeline works the same way`; `path on a cards section is the Task 12 type error`.
  - `story-path-browser.test.mjs`: at 0, 50 and 100 % of the stage the ink's computed `stroke-dashoffset` is 1, 0.5 and 0 within 0.05; at every stop every step's text has computed opacity 1; the pin's top is 0 at 50 % and the section heading is inside the viewport; reduced motion gives a fully drawn path and a static list; at 390 by 600 with eight long steps the stage has `pa-off` and the last step can be scrolled into view (Review Focus 2); loading `page.html#<section id>` puts the heading and the first step in the viewport (Review Focus 4); `check.mjs` is ok with `stages: 1`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** both files, `golden.test.mjs`, `render.test.mjs`. Build the fixture in dusk and run `check.mjs --shots <repo>/.scratch/theme-scroll-plan/gate5/path`; open the five scroll PNGs per width and confirm neighbours differ.
- [ ] **Step 5: Commit** `feat(make-explainer): story moment "path" for steps and timeline`.

### Task 14: Moment `reel`: cards travel sideways

**Files:**
- Modify: `X/scripts/lib/story.mjs` (`checkStory`), `X/scripts/lib/render/cards.mjs`, `X/template/story.css`, `X/template/story.js`, `X/references/schema.md`
- Create: `X/test/fixtures/story-reel.explainer.json`
- Test: new `X/test/story-reel.test.mjs`, `X/test/story-reel-browser.test.mjs`

**Interfaces:**
- Consumes: Tasks 10 and 12; `PAScroll.scrollToProgress`.
- Produces: under an armed stage the `.cards` grid becomes one row and moves by `transform: translateX(calc(var(--p) * var(--reel-travel) * -1))`. `story.js` measures `--reel-travel` (track width minus pin width, in px) at mount and on resize with a `ResizeObserver`; when it is 0 or less the stage gets `pa-off`. On `focusin` inside card `i` of `n` it calls `PAScroll.scrollToProgress(stage, i / (n - 1))`. Unarmed, the cards are today's grid. New error at `sections[i].scroll`: `moment "reel" needs 3 or more cards; this section has 2`.

- [ ] **Step 1: Write the failing tests.**
  - `story-reel.test.mjs`: the count error; `a staged cards section keeps every card in order`; `without scroll the markup is today's`.
  - `story-reel-browser.test.mjs` (1280 and 390, six cards, one with a link): at 0 % the first card is fully inside the viewport, at 100 % the last one is; card text has opacity 1 at every stop; the page never scrolls sideways and `check.mjs` reports no wide element (the pin clips); focusing the link in the last card brings that card inside the viewport within two frames (Review Focus 4); reduced motion gives the grid; three short cards that fit at 1800 px give `pa-off`; `check.mjs` is ok with `stages: 1`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** both files and `golden.test.mjs`; shoot into `gate5/reel` and open the scroll PNGs.
- [ ] **Step 5: Commit** `feat(make-explainer): story moment "reel" for cards`.

### Task 15: Moment `layers`: the hero art as a layered stage

**Files:**
- Modify: `X/scripts/lib/story.mjs`, `X/scripts/lib/page.mjs` (`heroArt`, `buildPage` parts and its `unsupported` check), `X/scripts/lib/build-run.mjs` (`--image-api` refusal), `X/template/page.html:39-50`, `X/template/story.css`, `X/references/schema.md`
- Create: `X/test/fixtures/story-layers.explainer.json`
- Test: new `X/test/story-layers.test.mjs`, `X/test/story-layers-browser.test.mjs`

**Interfaces:**
- Consumes: `artLayers`, `LAYERED_ART` (Task 9); `--scrim` from `scrimCss`; Tasks 10 and 12.
- Produces: `page.html` gains two markers, `<!--@HEROSTAGEOPEN-->` right after `<header class="hero">` and `<!--@HEROSTAGECLOSE-->` before `<!--@HEROTLDR-->`; both are empty unless the spec has `hero.scroll`, so the goldens hold. With it, the title block and the art are pinned together; the art is `artLayers` for light and for dark, each layer an element with classes `art-layer art-light` or `art-dark` and inline `--depth:<i/(n-1)>`; layer 0 also has a twin with class `art-blur` and a static CSS blur. Layers move by `transform` from `--p` and `--depth` (near layers faster); the twin crossfades by `opacity` from `--p`; the title sits on a `--scrim` plate.
- Errors: a build with a theme not in `LAYERED_ART` throws `BuildError` at `hero.scroll`: `theme "press" draws one art layer; the layers moment needs layered art (dusk)` (the list comes from `LAYERED_ART`; the check runs in `buildPage` because `--theme` can override the spec). `--image-api` with `hero.scroll` is refused: `--image-api replaces the hero art; remove hero.scroll or drop the flag`.

**Constraints that bite here:** the title is never under a layer while it is readable (at 0, 25 and 50 % the element at the centre of `h1` is inside `.mast-text`); the title passes 4.5:1 on the scrim (already proven by `scrimProblems`); no `filter` animates; the blur twin is absent under `prefers-reduced-transparency: reduce`.

- [ ] **Step 1: Write the failing tests.**
  - `story-layers.test.mjs`: `a dusk story with hero.scroll pins the hero and holds 3 to 5 layers per mode plus one blur twin`; `press throws the BuildError above`; `the --image-api refusal`; `a page without hero.scroll has empty hero markers` (goldens unchanged); `the hero art of the fixture is under 400 KB for three titles` (measure, assert).
  - `story-layers-browser.test.mjs` (1280 and 390, light and dark): the nearest layer moves further than the farthest between 0 and 100 %; the centre-of-title rule above; `h1` has opacity 1 at 0, 25 and 50 %; the twin's opacity rises with `--p` and no animation names `filter`; reduced motion gives the static composed hero; `check.mjs` is ok with `stages: 1`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Depth amounts and the title's exit are a design pick: start from the antialgorithm seed in the dispatch prompt, then look at the five scroll shots at both widths.
- [ ] **Step 4: Run** both files, `golden.test.mjs`, `image-api.test.mjs`; shoot into `gate5/layers`.
- [ ] **Step 5: Commit** `feat(make-explainer): story moment "layers" for the hero art`.

### Task 16: Moment `build`: a chart that builds

**Files:**
- Modify: `X/scripts/lib/story.mjs`, `X/scripts/lib/render/chart.mjs`, `X/template/story.css` (or `X/template/chart.css` if the rule belongs with the chart), `X/references/schema.md`
- Create: `X/test/fixtures/story-build.explainer.json` (an inline-data bar chart and, in a second file if needed, a line chart)
- Test: new `X/test/story-build.test.mjs`, `X/test/story-build-browser.test.mjs`

**Interfaces:**
- Consumes: Tasks 10 and 12; the static chart markup `render/chart.mjs` already emits (read it first; make-dashboard's chart code is not changed).
- Produces: under an armed `st-build` stage the plot reveals from `--p`: a `clip-path: inset(0 calc((1 - var(--p)) * 100%) 0 0)` on the plot group, or growth per mark if the marks already carry a class that allows it (choose one after reading the markup and name it in the commit body). Title, axes, legend and caption are visible from the first stop and are never clipped. At `--p: 1` the chart is today's chart. Error at `sections[i].scroll`: `moment "build" works on a static chart; remove interactive or remove scroll`.

- [ ] **Step 1: Write the failing tests.**
  - `story-build.test.mjs`: the `interactive` error; `a staged chart keeps the chart markup unchanged inside the pin` (the chart html is a substring of the staged section); `without scroll the section is today's`.
  - `story-build-browser.test.mjs` (1280 and 390): at 0, 50 and 100 % the share of the plot that is visible is under 10 %, between 40 and 60 %, and 100 %; axis labels, legend and caption have opacity 1 and lie inside the pin at 0 %; reduced motion shows the whole chart; `check.mjs` is ok with `stages: 1`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** both files, `chart.test.mjs`, `golden.test.mjs`, then `chart-browser.test.mjs` on its own; shoot into `gate5/build`.
- [ ] **Step 5: Commit** `feat(make-explainer): story moment "build" for charts`.

### Task 17: Moment `story`: a diagram story scrubbed by scroll

**Files:**
- Modify: `P/skills/make-diagram/template/story.js:344-382`, `P/skills/make-diagram/template/viewer.js:388-390`, `P/skills/make-diagram/references/` (the viewer API note, if one lists controller methods)
- Modify: `X/scripts/lib/render/diagram.mjs`, `X/scripts/lib/diagram-source.mjs` (beat count for the error), `X/template/diagram.js:76-86`, `X/template/story.css`, `P/shared/scroll/probe.mjs` (the swap exemption), `X/references/schema.md`
- Create: `X/test/fixtures/story-diagram.explainer.json`
- Test: `P/skills/make-diagram/test/story-unit.test.mjs`, `P/shared/test/scroll-probe.test.mjs`, new `X/test/story-diagram.test.mjs`, `X/test/story-diagram-browser.test.mjs`

**Interfaces:**
- Consumes: `PAScroll.onProgress`, `PAScroll.stepAt` (Task 10); the story player in `story.js` (`goTo`, `pause`, `playing`, `presenting`, `stepIndex`, `beats`).
- Produces (make-diagram): `function setProgress(t)` on the story object and on the mounted controller. It clamps `t` to 0..1 (a non-finite value is 0), pauses a playing story, computes `index = Math.min(beats.length - 1, Math.floor(t * beats.length))`, and calls `goTo(index)` only when not presenting or when the index changed. It starts no timer that advances (the hold in `story.js:254-260` only advances while `playing`).
- Produces (make-explainer): a staged diagram section renders the beat captions as `<ol class="st-captions">` after the figure, one `<li data-pa-swap>` per beat, in order. `diagram.js`, when the figure sits inside an armed `.st-story` stage, subscribes with `PAScroll.onProgress(stage, (p) => controller.setProgress(p))` and marks the caption at `stepAt(p, n)` with class `is-on`. Armed, only the `is-on` caption shows; unarmed and in print the list shows whole. At 640 px and below the stage is never armed (the diagram stays static with the full list). `hiddenTextProbe` skips a `[data-pa-swap]` element when a sibling `[data-pa-swap]` is visible, in the motion pass only.
- Error (thrown from the diagram section's `prepare`, as a `BuildError` at `sections[i].scroll`): `moment "story" needs a diagram with a story of 2 or more beats; this one has 1`.

- [ ] **Step 1: Write the failing tests.**
  - `story-unit.test.mjs`: with four beats `setProgress(0)` presents beat 0, `setProgress(0.5)` beat 2, `setProgress(1)` beat 3; `setProgress(0.5)` twice calls `goTo` once; called while playing it leaves `isPlaying()` false and no beat advances after the longest hold (the file's existing fake-timer pattern); `setProgress(NaN)` is beat 0; the controller exposes `setProgress`.
  - `scroll-probe.test.mjs`: the swap exemption (pure part, if any) or a note that the browser test covers it.
  - `story-diagram.test.mjs`: `a staged diagram lists every beat caption in order`; the beat-count error; `without scroll the section is today's`.
  - `story-diagram-browser.test.mjs`: at 0, 50 and 100 % the viewer is presenting and the `is-on` caption is `stepAt(p, n)`; exactly one caption is visible while armed; reduced motion shows the static diagram and the whole list; at 390 the stage is not pinned and the list is whole; the Present overlay still opens and closes; `check.mjs` is ok with `stages: 1` and no hidden-text problem.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** make-diagram first (its unit tests pass on their own), then make-explainer.
- [ ] **Step 4: Run** the make-diagram `story-unit`, `stories` and `runtime` tests; sync shared and `--check`; the two explainer files and `diagram.test.mjs`; then one at a time `story-diagram-browser.test.mjs`, `diagram-browser.test.mjs`, make-diagram's `story-browser.test.mjs`.
- [ ] **Step 5: Commit** `feat: story moment "story" scrubs a diagram story (make-diagram gains setProgress)`.

---

## Phase 6: deck scroll mode

### Task 18: `"deck": { "scroll": "stages" }`

**Files:**
- Create: `X/template/deck-scroll.css`
- Modify: `X/scripts/lib/schema.mjs` (root `deck`), `X/scripts/lib/story.mjs` (`checkDeckScroll`), `X/scripts/lib/spec.mjs`, `X/scripts/lib/slides.mjs:109-119`, `:167-181`, `X/scripts/lib/page.mjs` (deck parts), `X/template/slides.html:11-16`, `:92`, `:98-106`, `X/template/slides.js:67-69`, `X/scripts/check.mjs` (deck branch of the motion pass), `X/references/schema.md`, `X/SKILL.md`
- Create: `X/test/fixtures/deck-scroll.explainer.json`
- Test: `X/test/slides.test.mjs`, new `X/test/deck-scroll.test.mjs`, `X/test/deck-scroll-browser.test.mjs`

**Interfaces:**
- Consumes: `SCROLL_HEAD_JS`, `SCROLL_CSS`, `SCROLL_JS`, `PAScroll.mount({ root })`, `data-pa-stage="cover"` (Task 10); the deck passes of Task 11.
- Produces (spec): `"deck": { "scroll": "snap" | "stages", "transition": "blur" | "scale" | "clip" }`. `snap` is today's deck and the default; `transition` defaults to `blur`.

```js
// schema.mjs
export const DECK_SCROLLS = ['snap', 'stages'];
export const DECK_TRANSITIONS = ['blur', 'scale', 'clip'];
// story.mjs
export function checkDeckScroll(spec, errors);   // not `checkDeck`: check.mjs already has a function of that name
```

  Errors: at `deck`, `deck applies to slides; set "mode": "slides" or remove deck`; at `deck.transition`, `transition needs "scroll": "stages"`.
- Produces (markup, stages mode only): `<main class="deck" data-deck data-scroll="stages" data-transition="blur" …>`; each slide gains `data-pa-stage="cover"` and inline `--i:<n - 1>`. A `snap` deck's markup is today's, so `slides.body.html` holds.
- Produces (CSS, all under `.pa-scroll .deck[data-scroll="stages"]`, so reduced motion and no JS give today's deck): `scroll-snap-type: y proximity`; each `.slide` is `position: sticky; top: 0` with `scroll-snap-stop: normal` and a solid `--page` ground, so the next slide slides over it. CSS path: `.deck { scroll-timeline: --deck block; }` and each slide runs `pa-p` on `--deck` with `animation-range: calc(var(--i) * 100dvh) calc((var(--i) + 1) * 100dvh)`. Fallback: `PAScroll` writes `--p` from `coverProgress`. The covered slide reacts to its `--p`: `scale` shrinks `.slide-inner` a little; `clip` insets the slide with rounded corners (`--r-big`); `blur` fades in a veil (`.slide::after`) that carries a static `backdrop-filter: blur(…)`, by opacity only. Under `prefers-reduced-transparency: reduce` and at 640 px and below, `blur` behaves as `scale`.
- Produces (`slides.js`): `function slideTop(n)` returns `(n - 1) * deck.clientHeight` in stages mode and `slides[n - 1].offsetTop` otherwise (a stuck slide reports its stuck offset), used by `align`; stages mode calls `PAScroll.mount({ root: deck })`. Keys, the outline, deep links, the saved position, Present and the progress bar are unchanged.
- Produces (`check.mjs`): on a stages deck the motion pass scrolls the `.deck` element, samples the first three covered slides at the five stops of their ranges, and then runs the existing arrow-key walk (`checkDeck` in `check.mjs:107-120`) with motion on.

- [ ] **Step 1: Write the failing tests.**
  - `deck-scroll.test.mjs`: the two errors; `a stages deck carries data-scroll, data-transition and --i on each slide`; `a deck without the field is byte-identical to today's golden`; `a stages deck inlines the scroll CSS and script and a snap deck does not`.
  - `deck-scroll-browser.test.mjs` (1280 and 390): `a snap deck still has scroll-snap-type y mandatory`; in stages mode the type is `y proximity`, slide 1 stays at top 0 while the deck scrolls through its first viewport, and its `--p` at half a viewport is within 0.05 of 0.5 on the CSS path and on the forced fallback path; ArrowRight to the end reaches the last slide and the counter reads `N / N`; `#slide-3` and a saved position of 3 both leave `deck.scrollTop === 2 * deck.clientHeight` and slide 3 current (Review Focus 4); an outline link moves to its slide; with `blur` the veil has a `backdrop-filter` and no animation names `filter` or `backdrop-filter`; at 390 the veil is absent; reduced motion gives mandatory snap and no sticky slide; a tall slide still scrolls inside itself before the next slide comes; `check.mjs` is ok and reports `stages`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the two files, `slides.test.mjs`, `golden.test.mjs`, then one at a time `deck-scroll-browser.test.mjs`, `slides-browser.test.mjs`, `deck-look-browser.test.mjs`, `check-scroll.test.mjs`. Shoot into `<repo>/.scratch/theme-scroll-plan/gate6`.
- [ ] **Step 5: Commit** `feat(make-explainer): deck scroll mode with blur, scale and clip transitions`.

---

## Phase 7: three new themes by method

### Tasks 19, 20 and 21: one new theme each (run this task three times, one commit each)

| Task | Brief |
|---|---|
| 19 | screens and machines |
| 20 | camera and science |
| 21 | material and light |

**Files (per theme, `<name>` chosen by the implementer):**
- Create: `P/shared/themes/<name>.json`, `P/shared/character/<name>.json`, `P/shared/art/<name>.mjs`, the font files under `P/shared/fonts/`, their licence files under `P/shared/fonts/LICENSES/`
- Modify: `P/shared/art.mjs:21-35` (import and `GENERATORS` entry), `P/shared/fonts/SOURCES.md`, `P/shared/fonts/metrics.json` (regenerate with `P/bin/font-metrics.py` as `SOURCES.md` describes), the docs blocks through `node P/bin/sync-theme-docs.mjs`
- Test: `P/shared/test/theme.test.mjs`

**Interfaces:**
- Consumes: the theme token list `TOKENS` in `theme.mjs:19-32`, the pack schema of Task 1, the generator contract of Task 9, `sync-theme-docs` of Task 3.
- Produces: a theme every skill accepts by name, with art and a pack. No file under any `skills/*/template/` or `skills/*/scripts/` changes: a new theme is data, an art module and fonts. If the task seems to need a selector, stop and report.

**The design pick.** Palette, type and art come from the brief's own world (its materials, instruments and printed matter), not from a default. Start from the antialgorithm seed and recent-moves list in the dispatch prompt and name the main move in the commit body. Two looks are off the table: a dark page with neon accents and a card grid, and a cream page with an italic serif. The art is drawn by a named method with visible marks, as in Task 9, and differs in method from every shipped theme. The pack names a `family` (`dusk`, `press`, `poster` or `classic`) and sets every knob. The name is one lowercase word matching `^[a-z][a-z0-9-]*$`, not a shipped theme and not a make-motion look name.

**Gates (all must pass):**
- `P/shared/test/theme.test.mjs`: every token in both modes is `#rrggbb`; at most 6 font files; at most 200 KiB.
- `P/shared/test/contrast.test.mjs` (`checkTheme`): text 4.5:1, non-text 3:1, accent as text on every surface step, kind hues, sequence ramp, surface step direction.
- `P/shared/test/art.test.mjs`: one filter, under 60 KB, extreme aspect ratios, token colours only, bytes unlike any other theme, unique ids, no seed text.
- `P/shared/test/character.test.mjs`: schema, card inks and scrim at 4.5:1, `headWeight` shipped. `kpi.pageTilePx` is measured (a scratch Playwright script at a 320 px viewport reads the narrowest wide KPI tile's content width) and must be 240 or more, so `KPI_LONG_CHARS` stays 16.
- Fonts: SIL OFL 1.1, latin woff2, licence file committed, `SOURCES.md` entry with the source URL and version, none of the banned faces. The owner approved adding OFL fonts for this work.
- `P/bin/test/theme-docs.test.mjs` after the sync; make-diagram `look-quiet.test.mjs` (it iterates every theme); then one at a time for the new theme: `X/test/nowrap-browser.test.mjs`, `X/test/kpi-rows-browser.test.mjs`, `X/test/deck-look-browser.test.mjs`, make-dashboard `nowrap-browser.test.mjs`.
- Shots: one explainer page, one deck, one dashboard, one diagram and one scene in the theme, light and dark, 390 and 1280, into `<repo>/.scratch/theme-scroll-plan/gate7/<name>/`; open them.

- [ ] **Step 1: Write the failing tests** in `theme.test.mjs`: add the theme's three font families to the `type systems` test; in Task 19 only, add `no theme added after the founding nine ships a banned face` (families of every non-founding theme are checked against Inter, Geist, Geist Mono, Space Grotesk, Instrument Serif, Fraunces, Playfair Display, Roboto).
- [ ] **Step 2: Run** `node --test "P/shared/test/*.test.mjs"`. Expected: FAIL (unknown theme).
- [ ] **Step 3: Add the theme file, fonts, licences, metrics, art module and pack.**
- [ ] **Step 4: Run** the shared tests, `node P/bin/sync-theme-docs.mjs`, sync shared and `--check`, then the gates above in order.
- [ ] **Step 5: Commit** `feat(shared): theme <name> (<brief>)`. The body names the fonts and their licence, the art method, the antialgorithm move, and the measured `kpi.pageTilePx`.

---

## Release

### Task 22: Version 2.9.0, notes, docs and gallery

**Files:**
- Modify: `P/.claude-plugin/plugin.json` (`"version": "2.8.0"` to `"2.9.0"`), `P/CHANGELOG.md` (new `## [2.9.0] - <date>` under `## [Unreleased]`), `P/README.md` (`Current release: **2.9.0**.`, the story layout, deck scroll mode and the theme sync command), `P/USAGE.md`, `docs/index.html` (cover Revision, the install sheet's `data-release`, both `<b>2.9.0</b>` labels and the one-line summary), `docs/gallery.html`, `docs/showcase/portable-artifacts/gallery/**`, `docs/media/**` (only a thumbnail or poster whose page changed)
- Test: `tests/pytest/test_portable_artifacts_page.py`

**Interfaces:**
- Consumes: everything above.
- Produces: the release. Nothing later depends on it.

- [ ] **Step 1: Bump and write the notes.** One bump (the `plugin-version-guard` job needs exactly this). The CHANGELOG heading is user-facing, behaviour changes first: the default look of make-dashboard (`paper`), make-diagram (`blueprint`), make-scene and of make-explainer's six older themes changed; the default explainer page has section rhythm and fewer numerals; dusk art is new. Then what is new: story layout and its five moments, deck scroll mode, three themes (by name), the extra `check.mjs` passes, `sync-theme-docs.mjs`. State the browser support as rechecked on the day (see `research-web.md`; verify before writing a version number).
- [ ] **Step 2: Docs.** Run `node P/bin/sync-theme-docs.mjs`. Update `USAGE.md` and `README.md` for `layout`, `hero.scroll`, `scroll`, `deck`, and what the checks now cover. Grep the plugin for stale statements: "dusk, press or poster" as the only flavored themes, counts of themes, "classic themes" described as plain.
- [ ] **Step 3: Rebuild the gallery, one page at a time** (decision 6). Every HTML output under `docs/showcase/portable-artifacts/gallery/` built by make-explainer, make-dashboard, make-diagram or make-scene is rebuilt from the spec in its folder, including the variants (`explainer-page/press`, `explainer-page/poster`, `explainer-deck-press`, `explainer-deck-poster`, `features-explainer/press`, `features-explainer/poster`, `plan-page/brief`). Film and demo folders are not touched. Use `SOURCE_DATE_EPOCH=1797724800` for every build and record it in the PR body (the orchestrator runs these if the shell guard refuses an env prefix). After each rebuild run that skill's `check.mjs` with `--shots`, one browser at a time, and open the PNGs.
- [ ] **Step 4: Add two outputs.** `gallery/explainer-story/` (a dusk story page that uses one moment; reuse a Phase 5 fixture's content written as a real explainer) and `gallery/explainer-deck-scroll/` (a stages deck). Each gets its spec beside it, a `thumb.jpg` cut from a real shot, a `reg-item` in `docs/gallery.html`, and the plate count in that page's header goes up by two.
- [ ] **Step 5: Recheck the home-page plates.** For each plate on `docs/index.html` whose output was rebuilt: the `x.y KB` label equals the spec file's size, the spec excerpt still matches the spec, and each detail tag still points at its element (serve with `python3 -m http.server --directory docs <free port>`, look at the page, move the coordinates if the layout moved). Keep the copy-button contract.
- [ ] **Step 6: Run everything CI runs.** `node P/bin/sync-shared.mjs --check`; `node --test "P/shared/test/*.test.mjs"`; the bin tests; `python3 -m pytest tests/pytest`; `claude plugin validate .`; `claude plugin validate plugins/portable-artifacts`; each changed skill's non-browser tests. Browser suites run in CI.
- [ ] **Step 7: Commit** `chore(release): 2.9.0 - shared theme character, scroll stories, three themes`. The body lists the rebuilt gallery pages and the epoch.

After Task 22 the orchestrator runs the pre-push review on the whole diff, pushes with `-u`, opens the one PR (summary, test plan, the epoch, ahead/behind `origin/main`), and ends its report with `gh pr merge <N> --squash --admin` for the owner.

---

## Open questions for the owner

1. **Classic themes in make-explainer** (decision 1): they get the generic knobs but keep the classic layout; they do not get a hero art column, a verdict card or numerals. Moving one into a flavor family later is a one-word change in its pack plus a look at the shots.
2. **Story caps** (decision 5): one moment per page, with 3 stages and 1500 svh as engine caps. If the intent was up to three moments, raise `STORY_LIMITS.moments` to 3; the cap checks already exist.
3. **Deck blur transition**: the veil uses a static `backdrop-filter` and animates opacity only, and phones fall back to scale. This is the plan's reading of "crossfade pre-blurred layers"; frame cost on phones is not measured.
4. **One code path for progress**: the CSS path animates the registered property `--p` and effects read it, the same as the fallback. This costs a style recalculation per frame instead of a compositor-only animation; not measured.
5. **Theme names** for Tasks 19 to 21 are the implementer's pick unless the owner wants to name them.
6. **antialgorithm scripts** write under `~/.agents`; the orchestrator runs them and passes the seed and moves in each design dispatch.
7. **Env-prefixed commands** (`UPDATE_GOLDEN=1`, `SOURCE_DATE_EPOCH=…`) may be refused by the worktree shell guard for implementers; the orchestrator runs those steps.

## Not planned in detail

- Task 16 picks between a plot clip and per-mark growth after reading the chart markup; the plan fixes the contract and the tests, not the selector.
- Tasks 6 and 7 name the chrome rules found by grep; other radius or heading rules in those templates follow the same pattern.
- Grain over the make-scene canvas and the make-diagram stage is functionally tested (pointer events, reduced transparency), not profiled.
