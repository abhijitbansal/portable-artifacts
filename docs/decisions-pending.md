# Decisions pending

Owner calls an agent parked instead of asking. Each lists the options and the
default the code ships with; change the code if you pick another.

These are the portable-artifacts entries of claude-skills' `docs/decisions-pending.md`, moved here
when the plugin got its own repository (2.1.0). Plugin text and the make-motion review notes
point at this file. Entries keep the branch and PR names of the repository they were written in.

## make-diagram page: legend overlay vs the fit, and the legend in Play on phones (PR #39, 2026-10-14)

The standalone page shows the key as an HTML overlay in the stage's top-right
corner (the drawn legend is hidden there).

- **A (default, shipped):** keep the overlay on the stage. The camera fits the
  drawing (`data.drawing`, no legend band, no widening) into the stage below the
  overlay's measured height, on first paint, resize, `0`, Fit and double-click.
  Costs a full-width top band, up to about 90 px on a phone when the key wraps.
  On a phone in Play the overlay is hidden, so the stage keeps its height.
- **B:** put the legend in normal flow, a band above the stage. No camera
  reserve, never overlaps, but the band stays in Play too and takes the same
  height on a phone; the overlay's blurred-glass look goes.
- **C:** collapse the key behind a "Key" button on phones. Smallest footprint,
  one more control; the key is no longer visible at a glance.

## make-diagram legend word for a dashed graph edge (PR #39, 2026-10-14)

The key prints one word per edge style. The word for `dashed` was "optional", a
meaning no author doc gives a dashed line (the shipped examples use it for a
reply, a "no" branch, a transition and a two-way link). Sequence diagrams print
"reply" and are unaffected.

- **A (default, shipped):** "secondary". Neutral: it says the line matters less
  than the solid ones without claiming a meaning. SKILL.md and schema.md now
  state the words (`call`, `secondary`, `event`) so authors pick a style knowing
  the key. The word is about 11 px wider than "optional" in the legend row.
- **B:** "alternate". Fits a "no" branch or a fallback, less so a reply.
- **C:** "dashed". Describes the line, not a meaning; the most literal and the
  least informative.

Change `STYLE_WORD` in `scripts/lib/legend.mjs`, the pinned legend tests, the
goldens and the two docs if you pick another.

## make-motion: the two unused `@fontsource` npm deps (branch feat/portable-artifacts-design-refresh, 2026-10-17)

`skills/make-motion/package.json` still pins `@fontsource/inter` and
`@fontsource/jetbrains-mono` (5.3.0). make-motion no longer reads either since
`dusk` became its default look: every theme now loads its faces from the
bundled `shared/fonts/` (which still carries JetBrains Mono for the `press`
theme). The deps only cost install size; nothing imports them.

- **A (was the default):** keep both in `package.json` and
  `package-lock.json`. Installs stay byte-identical to before the branch.
- **B (recommended):** remove both and regenerate `package-lock.json`.
  Smaller installs; nothing in the skill reads them.

**Resolved 2026-11-15: B.** The security pins change (docs/superpowers/plans/2026-11-15-pa2-security-pins.md, Task 1)
removed both packages from `skills/make-motion/package.json` and its lockfile, and the Inter row from the plugin
README's licence table.

## make-motion 2: look findings left after the gate (branch worktree-New-Motion, 2026-11-15)

The look gate closed on the owner's choice of one targeted fix pass and no fourth review
(`docs/superpowers/plans/2026-11-15-pa2-gate-report.md`). These were left; each has a default the work proceeds on.

- **Motion smear on slide and punch cuts.** Two builds read as echoes, not blur.
  - **A (default, shipped):** off in `desk` and `pop`, opt-in by look data; films use hard cuts.
  - **B:** build a real blur in the WebGL post pass (velocity along the cut direction) in the showreel plan.
- **`pop` stack lines of unequal size ("NO ACCOUNT." smaller than its neighbours, wider gap in "NO CLOUD.").** Review 1
  disliked three equal centred lines; reviews 2 and 3 disliked the unequal ones.
  - **A (default, shipped):** each line fitted to the safe width, flush left.
  - **B:** one size for the block, ragged right, with only the emphasised line larger.
- **`desk` push slices content at the frame edge** (a "459" tile reads "59", faint under the paper scrim).
  - **A (default, shipped):** paper scrim at 0.8 over everything outside the region.
  - **B:** an author field for the push window, as `crop` is for the establishing window.
- **Statement shots share one layout in both looks; no end card or lockup.** Default: left for the showreel plan,
  with the remaining shot kinds and looks.
- **Sheet labels and slug text are about 5 px tall at phone size in `desk`.** Default: accepted as furniture; nothing
  essential is set in them.

## make-motion 2 voice and sound: where the build differs from the design (2026-11-16)

Each has a default the work proceeds on; all are one-value changes in mode data unless noted.

- **Captions in the viral mode.** The design (section 7) says on by default.
  - **A (default, shipped):** opt-in in every mode (`"captions": true`). On by default they changed the approved `pop`
    test film (a smaller picture, spoken-word captions beside the author's own caption line), which would have
    bypassed the look gate.
  - **B:** on by default in viral, after the `pop` clipping composition is revised to make room and re-reviewed.
- **Pause before an emphasised word.** The design (6.2, 9.2) asks for a short pause before it.
  - **A (default, shipped):** no pause and no call split; emphasis is stress promotion, a 2 dB lift and the picture's
    own emphasis. Each split restarts the voice's prosody.
  - **B:** `emphasisPause` above 0 in mode data (built, off). Decide after listening.
- **Voice pace.** The design says 1.08 in viral and 0.96 in pro. Shipped: 1.1 and 1.0 (`voiceSpeed`). Decide after
  listening.
- **Music duck depth.** The design says 8 dB in viral and 10 dB in pro. Shipped: 9 dB in both, one constant. Default:
  keep until the listening pass; then move it into mode data if the two modes should differ.
- **Loudness true-peak ceilings.** As designed (-1 and -1.5 dBTP). No decision needed.
- **Motion of a music bed against cuts.** The design says cuts land on beats. For a voiced film the cuts are fixed by
  the narration, so the bed's tempo and phase are fitted to them and the report says how many cuts landed (3 of 4 in
  both example films). Default: keep; the alternative is to let a bed nudge shot tails, which changes film length.
- **Word-timing claim for the README.** The only sentence the measurement supports is in the gate record's Voice
  section. Default: use it verbatim, or say nothing.

## Parked from the same branch (2026-11-15)

- **Docs site typography lint findings** ("single font", "flat type hierarchy" on feature pages) come from the shared
  stylesheet. Default: untouched; fix once in the stylesheet in the visual refresh of the other skills.
- **Unpinned `npx skills`, `npx playwright install chromium` and `npm install -g cartoon-wrap` in docs.** Default:
  allowed in docs only by the dependency rule tests; pin if the owner wants docs commands reproducible.
- **Workflow actions pinned to tags, not commit SHAs.** Default: left; SHA pinning is a repo-wide choice.
  **Resolved (checked 2026-11-21):** every action in `.github/workflows/` is pinned to a commit SHA (AGENTS.md, CI).
- **session-compass: old stored goals are not re-stripped of control characters on display**, and the hover reveal is
  not built (`/compass more` expands instead). Default: left.
  **Not this repo (2026-11-21):** session-compass is not part of portable-artifacts; the entry came across from claude-skills.
- **make-motion 2 cut-outs with alpha (people) are not supported yet.** Default: later plan, with the optional
  cut-out package.
- **cache-clock keep-warm ceiling is per session and resets if the ledger file is deleted.** Default: documented;
  a machine-wide ceiling would need a shared ledger.
  **Not this repo (2026-11-21):** cache-clock is not part of portable-artifacts.

## Shot kinds, first wave: look review 3 leftovers (2026-11-16)

Both all-kinds films got "ship after fixes" from the third independent reviewer; no kind failed. The two allowed revision rounds are used, so these are open. Default: ship the kinds as they are and fix the first group in the next fix wave; the owner may ask for more.

- Fix in the next wave (defects, not taste): the last shot of a film holds its final state for under half a second (hold 1.5 to 2 s); a number under 10 opens on a bare grey 0 and the digit jitters sideways as it counts (land on the value, or count with fixed advances); desk chart plot is about 20 percent of the frame height (make it about twice as tall, drop the axis and gridlines when marks are labelled directly, no olive frame in the colour change); desk compare arrow tail meets the left card; desk quote text nearly touches the card edge; pop quote breaks "FALLS / SHORT" and sets the last line smaller; pop list items come out at different sizes; a pop clipping caption sits under the picture shadow; several first frames show half-entered parts.
- Owner taste: pop on tall frames leaves the lower 35 to 55 percent empty in most shots (type is width-limited; options: allow word-per-line breaks for short hooks, or centre the block lower); every statement, quote and end card uses the same grey-to-ink word reveal; desk mono labels are small at phone size (raising them breaks the 3x hero rule on some frames).
- Copy of the example films (mine): "nine kinds of shot" over a film that shows eight; "every stage added tests" over running totals; a quote attributed to the product; asks that name no destination.

## Cut-over timing (2026-11-16)

The cut-over plan (docs/superpowers/plans/2026-11-16-pa2-cutover.md) deletes the version 1 engine. Version 2 today has 9 of 16 designed shot kinds and 3 of 7 looks, and no counterpart for: preview, vars and --batch, --poster, --workers, storyboard, footage, maps, code, .srt captions, the hand-drawn style, themes, the beats command. The design puts the remaining kinds and looks before the cut-over.

- Default taken for the unattended run: do the parts that remove nothing a user has (Task 1: version 2 stands on its own files; the voice half of Task 4: drop kokoro-js and @huggingface/transformers from optional/voice, which version 2 no longer imports). Do NOT delete version 1 (Tasks 2, 3, 5, 6) until the owner says so or the remaining kinds and looks exist.
- Options for the owner: (a) wait for the remaining kinds and looks, then cut over (the design order); (b) cut over now and list every dropped feature in migrating.md and the CHANGELOG; (c) ship version 2 beside version 1 behind the spec version field for one release.
- The plan lists 12 smaller decisions with defaults (shiki and atlas packages, optional/cutout, the sketch template, version number timing, site clips).

**Resolved 2026-11-18: (b), cut over now.** Version 1 is deleted on branch worktree-New-Motion (cut-over Tasks 1 to 6), and every dropped feature is named with what replaces it in `skills/make-motion/references/migrating.md` and in the CHANGELOG `[Unreleased]`. Outcomes of the plan's smaller decisions:

- **Decision 2 (shiki and the atlas packages):** kept. All five (`shiki` 4.5.0, `us-atlas` 3.0.1, `world-atlas` 2.0.2, `d3-geo` 3.1.1, `topojson-client` 3.1.0) are imported by version 2, and their licence rows stay.
- **Decision 3 (`optional/cutout`):** kept, with `scripts/cutout.mjs`, its tests and its doctor target. The `cutout` device takes a picture with transparency. A cut-out clip in a film is not claimed.
- **Decision 4 (`template/sketch/`):** deleted with version 1, with the vendor script and its test. Caveat now ships from `engine/fonts/`.
- **Decision 5 (version 2.0.0):** not bumped. The bump happens once, with step 9, before the pull request.
- **Decision 8 (site and gallery):** a minimum-truth pass only. The version 1 clips stay and are labelled as made with make-motion 1.x. Step 9 replaces the films and re-measures the claims.
- **Decisions 10 and 11 (old files, voice detection):** the CHANGELOG names the folders to delete and says an old voice install still works.

Still open, default is to leave as is:

- **Decision 1's removed features.** Lottie, themes, the 38 blocks, scenes and keyframes, colour grades, caption files as input, the recorded `kenney:` cues, `"beat:<n>"` times, `voice.mjs` as its own command, the sketch icons, and the flags `--contact-sheet`, `--quality`, `--fps`, `--size`, `--loudness` and `--true-peak`. A user may ask for one again; each is a port, not a fix.
- **Decision 6.** The folders `scripts/v2`, `test/v2` and `references/examples/v2` keep their names. A rename is a separate, mechanical change with its own guard edits.
- **Decision 9.** `--list` has eight names; the design also names `captions`. Default: document the eight; add `--list captions` first if wanted.
- **Decision 13.** CI sets `PA_REQUIRE_BROWSER` beside `PA_REQUIRE_RENDER`; the two version 2 test helpers still read only the first. Default: keep both set; make the helpers read either if one is dropped.
- **Decision 15.** The doctor's ffmpeg 5.1 note was written for version 1's `--loudness`. Whether 5.1 is the right floor for version 2's mastering options was not checked.
- **The poster of a marker film.** A `marker` film opens on a nearly empty board, so make-explainer's poster (second 0 of the rendered film) is sparse. Default: leave it; a fuller poster is a follow-up.
- **The installed-size figure.** The README requirements table gives make-motion as about 58 MB, the doctor's `INSTALL_SIZES` figure, from before the six packages left. A `du -sk node_modules` of a clean install measured 55,304 KiB (cut-over Task 5). Default: re-measure with the doctor's own method and update `INSTALL_SIZES` and the table together. **Resolved 2026-11-18 (release Task 6):** re-measured 55,304 KiB (56.6 MB) from a clean copy; `INSTALL_SIZES` and the table now say ≈57 MB.

## The cosmos look is parked (2026-11-16)

Three independent reviewers said "not yet" for both gate films; the last after both allowed revision rounds. The look is on the branch as experimental (not listed, not documented). Record: docs/superpowers/plans/2026-11-15-pa2-gate-report.md.
**Resolved (checked 2026-11-21):** cosmos was finished and ships; `--list looks` lists it with the other six.

- Default: leave it parked; the other four looks (ledger, keynote, poster, marker) are not started.
- If the owner wants it finished, the shortest path from review 3: put the sun at the orbit centre (or draw a Sun to Earth line instead of an orbit), give the to-scale compare a reveal and one alignment axis, draw the sun one way everywhere, keep gold off orbit strokes, drop the quote card. The reviewers agree the films already hold together and that gold-only-for-light is the idea to keep.
- Copy of the vertical gate film (mine): "Now look up." beside a sun reads as advice to look at the Sun; change it before the film is shown to anyone.

## Code review of the cosmos look: items left with the parked look (2026-11-16)

A code review of the cosmos work (branch-review-C.md in the session folder: 1 critical, 11 important, 17 minor) is fixed only where it touches the shipped looks or test honesty. Left for whoever finishes the look:

- The contrast check does not see the sun, its bloom or any glow, so text over them is judged against the plain field (an end title over the sun disc could pass at about 1.05:1, by the reviewer geometry, not rendered).
- A film accent override changes the accent but not the glow and sun colours.
- Canvas shadowBlur is used at 7 sites (22 to 64 units), redrawn every frame; the plan asked for no blur filters and the guard test only checks a blur property.
- The end wordmark is marked furniture, so the 3x hero rule does not judge it.
- Open for the shipped looks too, in a file another fix owns: the hook-word review rule now counts only lines in the hero role (engine/review/frame.mjs); the plan says no review rule is loosened. To settle in the fix wave.

## Look regressions accepted in the code-review fix wave (2026-11-16)

The fix wave made three texts obey the 3x hero rule honestly instead of through a size-class or tag exemption. Two frames changed for the worse to the controller eye and have had no independent look review:

- Pop chart: the claim is now set at the hero size inside its lime plate, so it is a three-line lime block that competes with the highlighted numeral (kinds-pop, shot tests). Suggested redesign: the claim as a white headline in the stack face with no plate, the numeral as the only accent.
- Pop end ask: now usually one or two steps smaller than the 1.5x the second look review asked for.
- Desk compare (16:9): points are smaller or fewer so the title is 3x them.
- Default: ship as is; redesign the pop chart claim in the next look pass.

## Second-wave kinds: look review 2 leftovers (2026-11-17)

The second independent review of kinds-b-desk and kinds-b-pop gave ship after fixes for both, no shot failing, so the second-wave kinds pass their gate (the cosmos precedent). The race counter lag is a defect and is fixed next. Open fix items, default: fix in the next kinds pass: payoff holds of about 1 s or less; desk uses three yellows (amber in the dashboard picture) and unsystematic title sizes; the lower 35 to 45 percent empty in four desk shots; pop drifts between two display faces and lets some elements reach 76 to 77 percent of the height (keep text above about 72); ghost-grey first frames in pop; the full screenshot holds 2 s before the panel instead of pushing in; the map small and high in desk, low land contrast in pop; a scatter label at the origin collides; pop halftone turns the photo into a grey dot field; pop price title in the wide face crushes the chart. Report: .superpowers/sdd/2026-11-16-pa2-run2/gate-kinds-b-2.md.

## Transitions: final look review leftovers (2026-11-17)

Third independent review of cuts-desk and cuts-pop: desk ship after fixes, pop not yet because of one fail (ripple shows no rings); ripple is parked in pop after the two allowed revision rounds. Every direction now matches its narration. Open fix items, default: fix in the next cuts pass: several cuts fade while they move and ghost both shots mid-cut (curl, slide, match, warp, iris in desk; only dissolve and dip should); ripple, polka dots and glitch in pop pass through a near-black empty frame at 39 to 56 percent and read as two moves; wipe and cover edges vanish when both shots share a ground (give the moving edge a line or shadow from look data); push and slide double outlines (too few smear samples); match travels only about 35 px and blanks at 80 percent; wind mostly fades with edge streaks; window slices interleave letters; cross warp shows no warp in desk; the cube inner turns need their own strip; race rows now swap in one step after the label-lag fix (restore a glide when values cross). Report: .superpowers/sdd/2026-11-16-pa2-run2/gate-cuts-3.md.

## Refresh: final look review leftovers (2026-11-17)

Third review: dashboard ship after fixes; diagram ship after fixes with two desktop fails caused by the strict reading-floor opening rule, so that rule is reverted at desktop widths (fit whole, legibility warning unchanged) while the new styling stays. Open, default: fix in a later refresh pass: phone story pages open on the second node instead of the start (G3) and the pan arrows cover labels (G7); a dashed return line shows as a stray full-width rule at 390 (G6); a live click test that every More-menu control and folded legend key is reachable at 390 (G8, goes on the manual checklist); legend dots imply colour some nodes lack; press light nodes blend into the region; diagram colours ignore the theme; ink heading Q reads as underlined; thin stacked segments in three greys are hard to tell apart; West claimed but not marked; sparkline on one tile only; overview equals paper and brief equals editorial; dusk greys purple-tinted; line end points half-clipped; peak label tight under the top gridline. Report: .superpowers/sdd/2026-11-16-pa2-run2/gate-refresh-3.md.

## pop clipping example fires region-off-frame (2026-11-17)

The new region-off-frame finding (engine/review/regions.mjs) fires on pop's clipping example (81 units off at 16:9, 12.3 at 9:16); desk, cosmos and the reference films are clean. Default: fix pop's close-up framing in the cut-over pass, moving the affected pop frozen entries as an intended change listed in the commit.

## Page modules import only served paths (2026-11-17)

A render caught poster's flat.mjs importing shared/contrast.mjs, a path the page server does not serve; no test guards it. Default: add a test that every module under engine/ reachable from the page imports only paths the v2 server serves, in the cut-over pass.

## cosmos second-wave kinds: leftovers (2026-11-18)

The new cosmos kinds passed their look review (ship after fixes on both films). Open, default: fix in the release polish pass: the viral giants source line now sits at 1613 px, below the 1245 px platform line where app chrome may cover it (raise the band or shorten the rows); feed messages do not pop in and carry no sender structure; the list does not use the disc motif; the map's land contrast, label size, Antarctica strip and tall crop; code wraps one statement and its highlight boxes differ in size; the screen zoom leaves sliced pieces and a grey wash; the 16:9 timeline band does not fill; cosmos cuts are hard; the measured tall fill for eight shots. The tall photo keeps its sun only through the film's focus field, and its stair-stepped edges come from the 960x540 test photo, not the engine. Reports: .superpowers/sdd/2026-11-16-pa2-run2/gate-cosmos-b-1.md, c5-report.md, c6-report.md.

## Kinds parked in the four new looks (2026-11-18)

ledger, poster, keynote and marker are listed. Each parks the kinds below: they validate and render in that look, and the look does not list them (`experimental: true` on the kind in `engine/looks/<look>.mjs`). Default: leave them parked. The shortest path to finish each is given; every path ends the same way: drop `experimental`, add the kind to that look's gate films, review once, record it in the gate report.

- **ledger, number.** On 9:16 the desk number composition leaves 76 percent of the height empty (the 35 percent rule). Path: a tall number composition for ledger (figure, label and delta spread down the band).
- **keynote, number.** Same cause: 75 percent of the height empty on 9:16 (`keynote-kinds.test.mjs`). Path: the same tall number composition as ledger, with keynote's data.
- **poster, number.** On 9:16 in viral the digits do not fit at poster's numeral floor and the suffix leaves the platform safe zone. Path: a ruling on the bleeding numeral against ban 10, then a tall composition that keeps the suffix inside the safe zone.
- **poster, feed.** The tall reply card stood blank 1.3 to 2.2 s in the final gate review, the one 9:16 shot that failed. Path: put the reply plate and its first words on screen from the start of the shot, then re-review the 9:16 chat.
- **keynote, clipping.** On 9:16 the author caption enters ghosted on frame 0, the push runs past the picture's top into an empty paper band, and the caption card sits over a bar label inside the ringed region (ban 10). Path: a keynote clipping composition that fixes those three.
- **marker, feed.** The hand speed is 5243 units a second at 16:9 and 8892 at 9:16 against the 2600 cap: speech bubbles are many strokes in one sentence each. Path: fewer strokes per bubble (a plain box or a rule), or one bubble per sentence of narration.
- **marker, chart.** Race is parked in it as well, since a board can only change ranks by erasing. Hand speed is over the cap at both formats (9:16: 10948 units a second against 2600; 16:9: no time left): about 20 strokes in two sentences, and chart-draw gives no element a lesser form the hand can set at once. Path: give chart-draw a lesser "set at once" form for the elements the story does not need drawn, so the hand spends its time on the rest.
- **marker, number.** The review is clean, but at 9:16 the settled board uses 35 percent of the height where `marker-tall.test.mjs` wants 65. Path: a tall number composition (the same one as ledger and keynote can be the start).
- **marker, timeline.** At 16:9 three dates at three times the 60-unit minimum do not fit side by side. 9:16 is clean. Path: a stacked or two-row 16:9 layout for marker.
- **marker, free.** The review is clean at 16:9. The example's bar runs off the right of a 9:16 frame (the stroke-edge audit finds it), and free is author-placed. Path: give the example its own tall layout.
- **marker, screen and code** are excluded, not parked: a film asking for one is refused with the looks that support it. No path planned.

Records: the four look sections of `docs/superpowers/plans/2026-11-15-pa2-gate-report.md` and the comments in `engine/looks/<look>.mjs`.

## Cut-over security review: LOW findings not fixed (2026-11-18)

The security-lens review of the make-motion 2 cut-over (`.superpowers/sdd/2026-11-16-pa2-run2/rev-co7.md`) had no CRITICAL or HIGH finding. The two MEDIUM ones (F1, F2) and F3, F4, F5, F9, F11, F12 and the `hand-spike.json` move are fixed (report: `co8-report.md`). These are left open. Each default is what happens unless the owner says otherwise.

- **F6, "file-only protocol whitelist on every input" is broader than the code.** `fileInput` in `scripts/lib/ffmpeg.mjs` allows `file,pipe` and no demuxer list (beats, cutout, video-probe; the render pipe and accuracy tool are our own data). Default: leave the code; reword the claim to "file and pipe protocols, no URLs" in the next docs pass; add a `-format_whitelist` per tool in a later hardening pass.
- **F7, symlink race between the containment check and the open** (`server.mjs`, `clips.mjs`). Needs write access to the film folder, which is the user's own account. Default: leave; open with `O_NOFOLLOW`, or open then `fstat` and compare dev and ino, in a later hardening pass.
- **F8, the clip cache.** (a) `pruneCache` keeps only the caller's key, so a render can delete the entry a running preview serves; (b) a stray non-directory file in `.clips` makes `readdirSync` throw ENOTDIR. Default: leave; skip non-directories and keep entries used in the last 10 minutes the next time the cache code is touched.
- **F10, the operator restriction is prose only.** `agents/artifact-builder.md` has `tools: Read, Edit, Bash`, and Bash can write a file or start another CLI. Default: leave the tools; say in the file that "never create a spec, never delegate" is an instruction, not enforcement.
- **F13, make-explainer builds a motion section in a temp folder.** Any finding fails the section, and each build loses the voice and clip caches. Default: keep the fail-on-finding rule (a stated choice); pass a stable `--out` folder under the explainer's cache dir so the caches survive.
- **F14, the explainer poster is the first frame** (`POSTER_SECONDS = 0`). Default: leave; `sections.md` discloses it; a poster time per section is a feature for a later release.
- **F15, stale example and doc claims.** (a) `make-explainer/references/examples/slides.explainer.json` shows `clip.mp4`, a version 1 render, captioned as made by make-motion; (b) the `viewer-run.mjs` comment on where clips are decoded is wrong (they go to `clipCacheDir`); (c) `eval/README.md` says every `validate.mjs` call adds an EVAL_LOG line, which make-motion 2 does not write; (d) `eval/README.md` still says "the five `validate.mjs` scripts". Default: fix all four in the release polish pass; re-render the clip from `clip.motion.json` with the gallery.
- **F17, the Playwright context does not block service workers** (`session.mjs`). The CSP still stops off-origin fetches and no page registers a worker. Default: add `serviceWorkers: 'block'` to `newContext` the next time `session.mjs` is touched.
- **Also left, from the F12 sweep.** The runtime hints in `make-dashboard` (`pipeline.mjs`), `make-explainer` and `make-scene` (`siblings.mjs`, `checks.mjs`) and the stale-copy warning still print `npm ci --omit=dev --prefix …` or a bare `npm ci`, and the plans under `docs/superpowers/plans/` still name `references/examples/v2/hand-spike.json`. Default: change the hints with their tests when a skill next ships; leave the plans as history.
  **Resolved in 2.2.0:** the hints now say `npm ci --ignore-scripts` (CHANGELOG 2.2.0, Diagnostics).

## make-explainer deck art: confirm-review leftovers (2026-11-18)

The explainer refresh look passed: review 1 SHIP AFTER FIXES, review 2 SHIP AFTER FIXES, the confirm review of round 2 SHIP (`.superpowers/sdd/2026-11-16-pa2-run2/gate-explainer-1.md` to `-3.md`). Two revision rounds were used, so these low items stay open. Default for all: leave until the deck art is next touched.

- **N6:** mono's dark-mode art shows a faint panel edge on the closing slide.
- **F1, F8:** the fade above the colophon shows as a faint oval halo (editorial, mono, paper closing-tldr; 1280 light) with faint bands inside it on editorial.
- **F2, F3:** the fade line cuts mono's last row of squares into dashes, and stops ink's art on one flat line.
- **F4, F5:** brief's FILED stamp sits flush right at 1280; ink's title splatter touches the progress bar.
- **F6, F11:** editorial's masthead stops 14 px from the edge at 1280 but runs to the edge at 390; a paper crease stub shows at the left edge (1280 light).
- **F7, F9, F10:** taste calls: editorial's fleuron reads as clip-art; ink's 390 title art is flat blobs; blueprint's arcs start 15 px below the meta row.
- **N11, N13 (by choice):** the slashed zero is Atkinson Hyperlegible's own glyph; blueprint's 390 art needs a new composition.

## make-scene look: confirm-review leftovers (2026-11-18)

The make-scene refresh look passed: review 1 NOT YET, review 2 SHIP AFTER FIXES, the confirm review of round 2 SHIP (`.superpowers/sdd/2026-11-16-pa2-run2/gate-scene-1.md` to `-3.md`). Two revision rounds were used, so these stay open. Default for all: leave until the scene look is next touched.

- **Box-face sheen:** flat box faces show no material difference (curved masses do); it needs an environment map. Default: leave; an environment map is a feature for a later release.
- **Side panel (first reviewed this round):** P1 in dark its edge relies on fill contrast alone, with no border or shadow; P2 no 390 panel shot exists (no URL opens the panel; it is on the manual checklist); P3 the "4" count has no unit; P4 the panel repeats the legend.
- **Dark colour:** N1 the lifted dashboard's dark front faces are near-black and lose their orange; N2 lifted diagram nodes look duller than the legend and the one-orange glow reads as bloom; N3 dark city docs read khaki and api dusty rose; N7 paper dark web towers separate their faces only modestly.
- **Terrain:** N4 a faint lilac cast on the right peak in dark, and a soft interior at 390.
- **Labels:** N5 city row names sit 35 to 100 px from their rows at 390, with no colour cue tying a name to its row; N6 forest, galaxy and terrain caps are at the 11 px floor (MOBILE about 11 px), smaller than the original.
- **Pre-existing, parked in the rounds:** window speckle on lower tower faces; lift-diagram at 390 drops its group and Event bus labels, and Warehouse touches the legend; 9 px node labels in the lifted diagram; the footer clipped at 390.
- **Test gap:** one mutation survived round 2: the night fill and sky white changed alone is not caught by any test. Default: add a guard the next time `runtime/look.js` is touched.

## Old-token themes in make-dashboard: warn, not refuse (2026-11-18)

A theme written outside the repo before the refresh lacks `surface2`, `surface3` and `shadow`. Since 5b0485db those tokens fall back (a small mix of `surface` toward `text`; `#000000`) and `checkTheme` names each missing one. make-dashboard used to fail the build on any `checkTheme` entry, so it refused such a theme although it now renders. Chosen default: a missing token that has a fallback is a warning and the build succeeds; a failed contrast pair still fails the build. Option not taken: keep refusing, so the theme's author must add the three tokens. Say if you want the stricter rule.

## showreel-pro: no hero object (2026-11-18)

Design section 14 asks for "the five skills as pieces on a desk with one hero object that becomes each artifact". The film shows each skill as a separate print with its own slug (01 to 05), joined by plain cuts. Look gate 2 flagged it (P3, `.superpowers/sdd/2026-11-16-pa2-run2/gate-showreel-2.md`). Owner decision, 2026-11-18: park it for this release, so the last revision round fixed only the failing shots; gate 3 was told not to count it. Default: the next showreel revision either builds one card carried by `match` cuts or changes the brief to separate prints.

## showreel-pro: look gate 3 leftovers (2026-11-18)

The pro showreel passed look gate 3 with SHIP AFTER FIXES and no failing shot (`.superpowers/sdd/2026-11-16-pa2-run2/gate-showreel-3.md`). Both revision rounds were used, so these stay open. Default for all: fix them the next time the film is revised.

- **V-P1:** the video frame carries its own "04 IN NUMBERS" note beside the film's "05 VIDEO" note, so it reads as a numbering error. Use a frame without the chapter tag, or crop it out.
- **V-P2, V-P3:** the "A RECAP, ON ONE PAGE" note covers the explainer page title, and the push boxes only the embedded flowchart. Move the note, and box a header with prose or the checklist.
- **V-P4:** "10 of 10 films built valid" is accurate (claims row 8) but opaque to a viewer. Say what was built and checked.
- **V-P5:** the problem question is tiny title-bar text over the product's own dashboard, with its Query toggles visible. Make the question the large line, and show a dashboard without provenance.
- **LOW (V-P6 to V-P15):** the scene is a still; all five capability shots share one shape; the idea holds about 1.4 s; the wide diagram print is unreadable for about 1 s; the dashboard box strikes through "Data table"; cut types vary without meaning; the "COMMITS PER FOLDER" caption describes data; brief crossfade artefacts; the close shows no install command.

## showreel-viral: look gate 4 leftovers (2026-11-18)

The viral showreel passed look gate 4 with SHIP AFTER FIXES and no failing shot (`.superpowers/sdd/2026-11-16-pa2-run2/gate-showreel-4.md`), after an owner-authorised third round limited to gate 3's two fails. These stay open. Default for all: fix them the next time the film is revised.

- **F1:** the video skill is a still frame where only a shimmer moves. Show a few seconds of a real film playing (a `media` clip).
- **F2:** the explainer page's headline is "Diagram sections: make-diagram figures inside an explainer", right after the DIAGRAM shot. Use an explainer page whose title is not about diagrams.
- **F3 to F7:** the five skill shots share one composition; the labels change size because each is fit to width; the scene card is small and its legend unreadable on a phone; the scene-to-video wipe shows garbled labels for about 4 frames; card tops sit on the 14% safe line.
- **LOW (F8 to F14):** dim hook words at frame 0; the video card's letterbox bars and missing lime shadow; the close mirrors the hook; unmotivated cover and wipe cuts; the "04 IN NUMBERS" sticker; branch and repo metadata on the explainer page; an asymmetric spec highlight bar.

## look-cosmos: figures from NASA, not the Ridgeline data (2026-11-18)

The release plan (Task 3 Step 2) lets a new look film use figures only from the bundled Ridgeline Prints data or the showreel claims. The first look-cosmos.json did that, and its look review (`.superpowers/sdd/2026-11-16-pa2-run2/gate-looks-1.md`) failed it: cosmos suits a science explainer, the same order data is already gate-ledger's, and the diameter-scaled circles showed a 3.1x gap as about 9.5x by area. Lead decision: look-cosmos becomes a short cut of gate-cosmos's science subject with every figure taken from NASA's Planetary Fact Sheet, its sources listed in `.scratch/pa2-release/looks/qualify.md` and the review notes. Option not taken: keep order data and change the circles to scale by area. Say if you want the Ridgeline-only rule kept.

## Look examples: review 2 leftovers (2026-11-18)

look-cosmos.json and look-poster.json passed look review 2 with SHIP AFTER FIXES and no failing shot (`.superpowers/sdd/2026-11-16-pa2-run2/gate-looks-2.md`). These stay open. Default for all: fix them the next time either film is revised.

- **look-cosmos:** "The sky is bigger." has no referent after the chart (C1); the starred "eleven times" (11.2x, honest) never appears on screen (C2); Uranus is left out, so Neptune reads as third-widest (C3); 149.6 million km is the mean distance and the label does not say so (C4); the end mark reads as a placeholder (C5); LOW: small source text, plain cuts, the chart is the least cosmos-like shot, the schematic is not to scale, a fast count-up.
- **look-poster:** the held highlight stresses "NOT A TIMELINE" over the starred "IS A SCRIPT" (P1); all three cuts are plain cuts (P2); a highlight in every shot (P3); the diagram shows Script, Voice, Review, Render, while the real stages are validate, voice, timeline, sound, review, render (P4); RENDER sits about 20 px from the right edge (P6); make.mjs is never named on screen (P8); LOW: small kicker and CTA at phone width, a corner wedge artefact, "one file away" leaves out the install.

## Site hero: a 26 MB showreel (2026-11-18)

Release Task 4 made the site hero (`site/index.html`) and the page's films section play the pro showreel, a 26 MB 1080p MP4 with autoplay, loop, `preload="metadata"` and controls; the old hero was a 12 s clip. The file has its index (`moov`) before the data, so it streams rather than loading whole, but a looping autoplay still downloads it all over time. Default: keep it, since the film is voiced and the caption invites unmuting. Option: a short, silent, lighter hero cut (for example the first 12 s at a higher CRF) with the full film one click away.
**Resolved (checked 2026-11-21):** the cover now plays a 0.56 MB muted loop (`docs/media/hero-loop.mp4`) with the full film one click away, and the reel band above it a 0.68 MB loop.

## make-dashboard mono on hinted Linux browsers (2026-11-19)

Linux headless Chromium rounds each glyph advance to a whole pixel by default; JetBrains Mono at 11 px then measures 7 px per character instead of 6.6. Vega picks month ticks from those widths, so in the `mono` theme at 390 px a chart can show 2 month labels (Jan, Sep) instead of 3. The test browser now launches with `--font-render-hinting=none` (e758c5ba), so the test measures like macOS; a Linux reader's own browser may still show 2 labels. They do not collide and step evenly. Default: accept it. Option: a tick rule that does not depend on a fraction of a pixel of label width, or the same flag in make-dashboard's own check browser (`scripts/lib/browser.mjs`).

## make-scene: slower page opens since the redraw (2026-11-19)

CI round 5 (`.superpowers/sdd/2026-11-16-pa2-run2/ci-report.md`) measured the branch's make-scene against main's on the same machine: steady frame rate and the tour light are the same (58.5 fps, 1.8-1.9 s), but each page open and its first draws cost 40 to 75% more on macOS (hover 391 to 690 ms, reduced-motion open 464 to 678 ms), and 1.2x to 2.7x on CI. Candidates are the refresh's first-draw shader work (fresnel patches, `render.js`, `look.js`); not bisected. It broke nothing on its own once the tests waited on the light's progress and the check got a 15 s screenshot budget. Default: ship, and bisect the open cost in the next make-scene change. Option: bisect before the release.

**Update, 2026-11-19: bisected and mostly fixed before the release** (a third CI timing failure, scene-browser:65, made it worth it; `.superpowers/sdd/2026-11-16-pa2-run2/scene-open-report.md`). The cost was shader compile at first draw: f5eecfb5 and 5bb4c6d4 took the story scene from 2 GPU programs to 4, about 50-70 ms each on software GL. `render.js` now shares one patched program for every lit material and draws the pool in the ground's program; 19 of 20 canvas images are byte-identical to before (the 20th differs from itself between runs). Median settled open, main / before / after (ms, macOS software GL, 15 runs): story 285 / 484 / 298, forest 297 / 401 / 305, city 250 / 368 / 320. Two things stay open:
- **City is still about 28-37% slower than main** with the same 2 programs: about 20 ms of edge code, the rest look code in every program plus the rim light. Default: leave it.
- **Forest in light mode draws 25.3 fps on software GL** (27.3 before the fix, 28.9 on main), because the pool is now a second lit pass. Default: keep the faster open; the 4-line revert to a basic pool disc (in the report) gives the fps back for about +50 ms of open in city and forest. Real GPUs are not affected at these frame rates.

## whats-new film: look gate 3 leftovers (2026-11-19)

The what's new film (`plugins/portable-artifacts/skills/make-motion/references/examples/v2/whats-new.json`) passed look gates 1, 2 and 3 with SHIP AFTER FIXES and no failing shot (`.superpowers/sdd/2026-11-16-pa2-run2/gate-whats-new-1.md` to `-3.md`). Both revision rounds were used, so these stay open. Default for all: fix them the next time the film is revised. Nobody has listened to it.

- **Holds and marker:** the hook holds about 0.8-1.0 s and redrawn-dashboard about 1.0 s, under the 1.6 s and 1.2 s rulings; "New" still has several treatments (slug tag, "NEW:" prefix, window title), and the slug numbers start at 02.
- **Other tools:** keep-warm and session-compass carry "12 ALSO" and "13 ALSO" in the release numbering; only the hook says they are separate. The compass shot never shows the band or says what session-compass is; it is the fourth text-only shot in a row.
- **Picture:** redrawn-diagram is a thin strip with unreadable nodes; the scene sticker covers the bars and the explainer sticker the verdict; map, diagram and look-tile text is unreadable at phone size; the local voice, the bed and pro against viral are barely shown in picture; LOW: "VS" frames Director and operator as opponents, the ask names no command, the ledger tile shows a fictional "Source:" line, and the v1/v2 counts can read as fewer features.

## Open-repo cleanup left for the owner (branch chore/repo-hardening-site-redesign, 2026-11-20)

Found by the whole-repo review (`.scratch/review/repo-review.md`, local only). Each is parked with its default.

- **make-motion 1.x archive in `docs/showcase/portable-artifacts/gallery/`** (`motion-1-4/`, `motion-showcase/`,
  `launch-announcement/`, `sql-guard-explainer/`, `quarterly-highlights-square/`, `relay-teaser/`, the root
  `prompt-to-dashboard*`, `press/`, `poster/`, `voice/`). The new site no longer links them and their v1 specs no
  longer build. Options: delete; move to a release asset or an `archive` branch; keep. **Default: keep** (another
  session has a `feat/gallery-source-downloads` worktree that may touch these).
  **Resolved 2026-11-21: delete** (owner's choice, branch `feat/showcase-reel`). Git history keeps them.
- **`eval/test/helpers/real-stream-pilot-2026-11-18.jsonl`** is a real session capture with the owner's home path, a
  session id and harness plugin names. Options: scrub (fake home path and id, drop unread keys, rerun eval tests); keep.
  **Default: keep.** Recommended: scrub. **Resolved 2026-11-21: scrubbed** (home path, session id, temp folder id and plugin names replaced in the
  stream and its test; history keeps the old file).
- **`docs/superpowers/` (8 plans carry `/Users/` paths) and this file** are public on GitHub. Options: move to
  `.github/plans/`; scrub paths; keep. **Default: keep** (AGENTS.md says leave plan text as written). **Resolved
  2026-11-21: scrub paths** (owner's choice; `<repo>` and `<scratchpad>` placeholders, noted in AGENTS.md).
- **Release.** No tags or releases exist. Options: cut a release for the current version (2.2.1 after `feat/showcase-reel`) with the CHANGELOG entry and the 1080p films attached;
  wait. **Default: wait** (publishing is the owner's call).
- **Branch protection `strict`** (require branches to be up to date). **Default: off**, to avoid rebase churn with 13
  required checks.
- ~~**`checklist.explainer.json` example** still prints `npx skills add abhijitbansal/claude-skills`.~~ Fixed on
  `fix/deep-review` (2.2.0).
- **Narrow-screen sheet index** on the site was not re-checked visually below 531 px (the Chrome window will not go
  narrower). **Default: ship**; check on a phone.

## Deep review fixes (branch fix/deep-review, 2026-11-21)

From `.scratch/review/deep-review-2026-11-20.md` (local only). Each is shipped on its default; change it if you disagree.

- **Dashboard env-name rule.** `sources.<n>.env` must end in `_URL`/`_DSN` or start with `PA_`. Options: this rule; an
  explicit `--allow-env NAME` flag; no rule. **Default: the rule** (breaking for specs using other names; in the
  CHANGELOG).
- **Dashboard credential scrubbing per token.** The verifier's hint to also scrub each token of a multi-word env value
  was not done. **Default: not done** (the name rule closes the main path).
- **make-explainer `*` rule** is stricter than CommonMark: a `*` after a digit, `)`/`]`/`}`, `/` or `\` never opens,
  one followed by `.` never opens, one after `/` or `\` never closes. Keeps globs literal. **Default: keep.**
- **Interrupted `--batch` manifest** lists only finished rows; the interrupted row is left out. **Default: keep.**
- **125 LOW findings** (87 confirmed, 38 plausible) were not fixed. **Default: defer**; pick from the report's index.
- **Pre-push review LOWs not fixed** (`.scratch/review/gate.json`): theme variants of the rebuilt gallery pages
  (`plan-page/brief`, `explainer-page/press|poster`, `explainer-deck-press|poster`) and the recap/plan/slides examples
  still say claude-skills; the env-name rule passes secrets like `SLACK_WEBHOOK_URL`; generated-column detection is a
  text match on the table SQL; `--format svg --out x.png` still makes a folder; cutout's own probe ignores rotation;
  number kind has no shows-as-zero refusal; no guard test for `npm ci` without `--ignore-scripts`. **Default: defer.**
- **Repair-commit review LOWs not fixed:** a letter-adjacent `*` can still italicise word-internal globs
  (`foo*bar and baz*qux`); `***x***` renders unbalanced (from before this branch); a hand-written `.md` whose first line
  matches the page title counts as an older twin; a concurrent install of the same skill can lose its stage folder to
  the leftover sweep; a failed restore rename does not name the backup path; "folder exists" stands in for "model
  complete" in the model cache. **Default: defer.**

## make-motion 2 reel (branch feat/showcase-reel, 2026-11-21)

The owner chose the reel's scope (everything new in make-motion 2, tagged on screen), its audio (voice, beds and cues)
and its place (a band above the cover). Judgment calls taken while building it, each shipped on its default:

- **One look per film, so nine films joined with ffmpeg.** `showcase/.../showreel/reel/join.mjs` dips through black
  for 0.6 s between films and crossfades the sound. Option: a make-motion film that mixes looks per shot (an engine
  feature, not built).
- **A music bed per chapter**, restarting at each seam under the crossfade. Option: render the films silent of music
  and lay one bed under the joined reel. Nobody has listened to it.
- **Marker is labelled "redrawn", not new**, because 1.2.0 had a hand-drawn style it replaces.
- **12 of 16 kinds are on screen** (`quote`, `free`, `timeline` and `media` are not); the narration states the count.
- **The old hero stays.** The cover's Plate 00 still plays the pro showreel; the reel band sits above it. Option: drop
  Plate 00's video and keep only the reel.
- **Merged local branches** (`chore/standalone-plugin`, `ci/faster-tests`, `chore/repo-hardening-site-redesign`,
  `fix/deep-review`, `fix/port-claude-skills-pr51-52`, `feat/gallery-source-downloads`) were not deleted: the
  bash-guard hook blocks `git branch -D` for agents. Their tips equal the merged PR heads; the one remote left
  (`chore/standalone-plugin`) is deleted.
- **Docs review, one finding left** (`.scratch/review/docs-review-2026-11-21.md`, local only, #9): make-explainer's
  `references/examples/slides.explainer.json` still shows `clip.mp4`, a make-motion 1 render (cut-over F15(a)).
  Default: re-render it with make-motion 2 the next time the explainer examples change. The make-motion SKILL.md byte
  budget went from 20,900 to 21,150 for this review's fixes (`bin/test/skill-budget.test.mjs`); trim SKILL.md instead if
  you prefer.

## make-motion second reviewer: how strong the proof is (branch feat/motion-steals, 2026-11-22)

The billed proof of the `motion-reviewer` agent passed: the pilot found 4 of 4 defects for 1.74 USD, and the full run
found 12 of 12 with no false fail for 4.83 USD, measured from the session streams (`eval/results/summary-motion-reviewer-2026-11-22.md`).
The W5 wave review then found that each planted defect can be read from the film's JSON alone (`value: 24`,
`highlight: "May"`, `region: blue`, the shot id `aside`), and that the score never checks which sheets the agent
opened. So the proof shows the agent finds defects the spec and its narration state, not that it reads pictures.

- **A (default, shipped):** `reviewing.md`, the summary and the INDEX row claim only what was measured, and the agent
  stays listed as optional.
- **B:** a second billed proof with defects that exist only in the pixels (for example a highlight drawn on the wrong
  region with a neutral region name, or a chart mark coloured against its label), scored on `looked` too. Estimated
  6 to 15 USD for 15 sessions at the first proof's cost; needs the owner's yes.

## make-motion overlays: where the progress bar sits on a viral short (branch feat/motion-steals, 2026-11-22)

On a 9:16 viral short the bar sits at the top of the platform safe zone (about y=290), which is also the top edge of
the text band in pop, cosmos and poster, so the two touch. The bottom of the safe zone is worse: every band runs past
1245 px, so the bar would cross the lower text.

- **A (default, shipped):** keep the bar inside the safe zone at its top edge, touching the band; schema.md and the
  `overlay-covers` row say so.
- **B:** end the bar on the safe-zone line (`y = insets.top - h`, about 284 to 290 px): it shares no pixel with any band
  but sits 6 px inside the area the platform may cover.
- **C:** let `overlay-covers` also judge the bar's box (about 5 lines), so a text under the bar is flagged.

## make-motion letter entrances: decided by how the browser draws a word (branch feat/motion-steals, 2026-11-22)

A `letters` entrance draws a word glyph by glyph only when that matches the whole word pixel for pixel on a scratch
canvas; otherwise the word arrives as one block. The check runs in the browser at render time, so on another system
(macOS against Linux CI) or after a Chromium or font update a borderline word can switch between the two.

- **A (default, shipped):** keep the pixel check; the docs scope "two renders give the same frames" to the same machine,
  browser build and fonts, as frame hashes already are.
- **B:** decide from shaping data instead (no ligature or mark sequences, no kern pairs the per-glyph advance misses),
  so the choice is the same on every system, at the cost of more words arriving as one block.
- **C:** pin a per-look table of the words the example films use and assert it on each platform in CI.

## make-motion statement kicker: timed from the old entrance length (branch feat/motion-steals, 2026-11-22)

A centred statement's kicker is timed from the look's `enter` move (0.5 s) even when the look now brings the title in by
`letters` or `lines` (cosmos letters: 0.18 s a letter). The two only differ when the first word is spoken late, which
the estimated timeline never produces, so no shipped film or test shows it.

- **A (default, shipped):** leave the kicker on `enter.dur`; the lead is cosmetic.
- **B:** time it from the entrance actually used (`letters.dur` or `lines.dur` when present), with a test on a film
  whose first word is spoken late, and regenerate the cosmos statement frozen entries it moves.

## make-motion text boxes while letters or lines arrive (branch feat/motion-steals, 2026-11-22)

The review's word boxes (ink, off-frame and overlap checks, `--inspect` and the poster read) use each word's own place,
not the offset its letters or line still carry mid-entrance. A box drawn on an arriving frame can sit up to the
entrance distance away from the ink; at rest the two agree, and landing already waits for rest.

- **A (default, shipped):** keep word-level boxes; only frames at rest are judged for placement.
- **B:** offset each box by its line's and the mean of its letters' x and y while arriving, so `--inspect` mid-entrance
  shows where the ink is.

## Skills security pass: items left out of the scanner fix (fix/skills-security-scan, 2026-11-23)

The 2026-11-23 audit (prompt injection plus what the skills.sh scanners Gen Agent Trust Hub, Socket and Snyk may flag)
shipped the real risks and the cheap scanner fixes. These were held back:

- **Page CSP `base-uri 'none'; form-action 'none'`.** The four page templates (make-explainer `page.mjs`, make-diagram
  `viewer.html`, make-dashboard and make-scene `page.html`) lack both; make-motion's preview server has them.
  - **A (default, shipped):** leave as is. The CSP string is pinned in unit tests and in every gallery page, so the
    change means rebuilding the gallery with browser checks, for an info-level hardening.
  - **B:** add both directives in a gallery-rebuild release.
- **Pushier skill descriptions.** Anthropic's skill-creator says Claude under-triggers skills and suggests slightly
  pushy descriptions ("use this even if they don't say dashboard").
  - **A (default, shipped):** keep the current "Use when … Not for …" descriptions. Changing them without a trigger eval
    risks stealing near-miss prompts from sibling skills.
  - **B:** write a 20-query trigger set per skill (half near-misses between the five siblings) and run skill-creator's
    description loop (`claude -p`, billed usage) before changing any description.
- **`new Function(src)` in make-diagram unit tests** (route, story-unit, transport-unit, camera-hold, camera-ease-unit,
  runtime, api) to load the page runtime. Scanners may score it as dynamic execution.
  - **A (default, shipped):** keep; it runs first-party template code in tests only.
  - **B:** load the runtime through `node:vm` or an ES module export.
- **onnxruntime-node versions.** make-motion `optional/voice` and `optional/cutout` both pin 1.31.1 (voice moved from 1.21.0 in 2.5.1).
  - **A (default, shipped):** keep both; each stack is tested at its pin.
  - **B:** unify on one version after regression checks of voice and cutout.

## Builder agent files from before 2.4.0: how they get the new text (fix/skills-security-scan, 2026-11-23)

2.4.0 adds a data-never-instructions line to the artifact-builder agent and changes `CURRENT_MARKER`, so the doctor
reports an older file as outdated. The doctor never overwrites the file; the manual route is the installer's `--force`,
which replaces it without a backup, so a user's own edits to that file are lost.

- **A (default, shipped):** keep it: the file is generated, and the doctor's note names the `--force` command.
- **B:** make `install --force` keep a `.bak` of the replaced file, or have the doctor rewrite only a file whose bytes
  match a known earlier version.

## gather and history rows: the new refusals (fix/skills-security-scan, 2026-11-23)

2.4.0 makes make-explainer `gather` and make-scene `rows.mjs git` fail closed on repo config they cannot trust. Each
refusal blocks something legitimate:

- **Partial clones** (`--filter=blob:none`, promisor remotes) are refused outright, because a lazy fetch runs the
  repo's own remote config. **A (shipped):** refuse, say "use a full clone". **B:** allow when every promisor remote
  URL matches an allow-list the user sets.
- **git older than 2.26** is refused (the config check needs `--show-scope`). **A (shipped):** refuse. **B:** fall back
  to `--local`/`--worktree` reads on older git.
- **A `.lfsconfig` in the tree** skips the uncommitted-changes check, though git-lfs is believed not to read extension
  commands from it (unverified). **A (shipped):** skip. **B:** read `.lfsconfig` with `git config -f` and skip only when
  it defines `lfs.extension.*`.
- **The 60 s git limit** has no override. **A (shipped):** fixed. **B:** a `PA_GIT_TIMEOUT` variable.
