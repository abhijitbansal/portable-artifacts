# make-demo studio: directed walkthrough films — Implementation Plan (index)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** make-demo's walkthrough films fill the frame with the product. The camera pushes in to each step and rests between
pushes, on a light paper look. The cursor curves, a spotlight marks the step, and chapter cards, step sounds, motion blur and
a made voiceover come with it. Everything is computed from the take's data, so a signed-in take works unchanged. It ships as
portable-artifacts 2.7.0.

**Architecture:**
- **Rendering** stays in make-motion. A new experimental look, `studio`, turns the existing `walk` shot into a directed shot.
  Each new behaviour is look data whose absence means today's behaviour, so `keynote` and `desk` do not move.
- **Seconds and poses.** In studio, `walkPlan` owns every second: steps, pushes, pull-backs, glides and the stretch.
  `planStops` adds the poses.
- **Phases 2 and 3** add the spotlight compositor, the chapter-card statement and step cues with vendored CC0 samples, then
  motion blur.
- **Drafting.** make-demo drafts studio films and a 16:9 studio promo (`film-draft.mjs`, `promo-draft.mjs`) and captures
  at 1440x810.

**Tech Stack:** Node 20 ESM, `node:test`, the make-motion v2 engine, Playwright 1.64.0 (pinned, no new dependency), ffmpeg
(already required), make-motion's made voice (Kokoro, installed on demand).

**Spec:** `docs/superpowers/specs/2026-12-04-make-demo-studio-design.md` (approved 2026-12-04; its Builder check and every
"Builder's call" are settled)

**Phase plans:**
- Phase 1, detailed: `docs/superpowers/plans/2026-12-04-make-demo-studio-p1.md`.
- Phases 2 and 3 are outlined here. Each gets its own detailed plan at the start of its session, written from the code the
  phase before left, since their signatures depend on it.
- Each phase is one session on `feat/make-demo-studio`. It ends with a hand-off doc and a starter prompt
  (`docs/superpowers/plans/<date>-make-demo-studio-handoff-p<next>.md`).

Paths are relative to `plugins/portable-artifacts/` unless they start with `docs/` or `<repo>`. `<repo>` is the worktree root.

## Global Constraints

**From the spec, verbatim values:**
- `studio` is an experimental look carrying data for `statement`, `number`, `walk` and the end card only. Every other kind
  is refused with the existing "not supported by look" error. `walk` is unparked in `studio` only once the owner has watched
  the gate film and said yes. `keynote` and `desk` keep the window frame as they are.
- `frame: "bleed"` is the default in `studio`. A 16:9 take on a 16:9 film is not cropped. A take of another shape is cropped
  to fill, from its top, and that is noted.
- Studio timing:
  - a move takes 0.9 s;
  - the whole picture is established for 1.0 s;
  - a pull-back starts 0.6 s after the step's last frame;
  - a glide happens when the next pushed step starts within 2.0 s of the current step's end;
  - during a `scroll` step the camera rests at zoom 1;
  - the shot stretches only when even a glide cannot land before the step acts.
- Auto stops: one push per step with a box and a pointer, plus a `whole` between steps. A shot that names `stops` keeps
  them.
- Text-safe:
  - the crop edge snaps to the picture's edge within `snap`;
  - the context region keeps the whole box plus a margin of the box's own height above and below;
  - the bar is the fixture's gate films, with a known limit elsewhere in `limits.md`;
  - the take gains no new field.
- Cursor: the bow is `sin(pi*k)`, up to 14% of the distance and at most 60 page px. The positions are the take's pointers.
  The size scales with zoom to the power 0.55.
- Spotlight `spot` is 0 to 6 items of `{ step, box?: "row" | "self", at? }`:
  - blur up to 7 px at 1080p;
  - the ground-colour wash at 0.6;
  - a thin accent outline with a 14 px corner;
  - a 0.5 s fade-in, held until the next step starts or for 2.5 s;
  - `row` takes the full width less the page margin snap;
  - a lift and a spot on the same step are refused.
- Chapter card:
  - the line is set small;
  - the camera pushes until the text block spans about 74% of the width, over the first 72% of the shot;
  - the emphasis is an accent wash at 20%, sweeping left to right over 0.55 s from 45% of the shot;
  - an optional mono kicker comes from the shot's `label`.
- Sound, with `sound: "on"`, in `studio` only: `click` on a click act, `tick` (a new cue) on a hover arrival, `swoosh` at
  reduced gain on a push or pull of more than 0.4 zoom, `whoosh` on chapter-card cuts and `chime` on the closing card.
  - The samples are CC0, vendored from motion-graphics `sound-effects/sfx/` (click, tick, whoosh, swoosh, chime, pop) and
    credited per file in `THIRD_PARTY_NOTICES.md`.
  - The voice ducks the cues. Cues stay at least 80 ms off word onsets, shifted later if needed.
  - Every other look keeps its synthesised cues.
  - Loudness is −16 LUFS integrated.
- Motion blur: `motionBlur: { subframes: 4, minSpeed }`. 4 sub-frames over half a frame (a 180-degree shutter), averaged, on
  frames whose walk camera moves faster than `minSpeed` only.
- Voice is on by default:
  - `doctor --for voiceover` runs before the first voiced film, names the download (about 300 MB, once) and asks once;
  - on no, the film has no `voice` and keeps the music, cues and captions;
  - one `say` sentence per played step, with captions on;
  - a narrated recording stays refused for walk.
- Capture: the default take viewport is 1440x810 at 3x (4320x2430 stored), and `demo.json` `viewport` still overrides it.
  The 3 GB size cap is unchanged.
- Add no new runtime dependency. Copy no text from opuscar's CC-BY-NC docs or style prompts. motion-graphics code is MIT:
  credit it where adapted.

**Repo rules:**
- Keep make-demo simple: guard obvious failures only, no hardening rounds.
- Build agents run on the executor tier: Sonnet at `effort: high`, one task at a time. A reviewer (Opus, `effort: medium`,
  report only) runs at each phase gate before the push. Escalation follows AGENTS.md: effort first, then tier, with the
  cause written down.
- Implementers do not commit. The orchestrator commits each task:
  - the trailer is exactly `Co-Authored-By: Claude <noreply@anthropic.com>`, with no `Claude-Session:` line;
  - conventional commits, phases as commits on `feat/make-demo-studio`;
  - never commit to `main`.
- One `plugin.json` bump (2.6.1 to 2.7.0) and one `CHANGELOG.md` heading for the whole PR, in phase 3's last task, with
  the AGENTS.md "Shipping" sync: the `docs/index.html` cover Revision, `data-release`, both `<b>x.y.z</b>` labels and the
  release summary, plus `Current release:` in the plugin `README.md`. `plugin-version-guard` stays red until then, which is
  expected.
- Shared code is edited only in `plugins/portable-artifacts/shared/`, then run
  `node plugins/portable-artifacts/bin/sync-shared.mjs` and `--check`.
- Goldens change only for an intended visual change, stated in the commit. `studio` is a new look: existing looks' goldens
  and tests do not move.
- One headless browser at a time: run `pgrep -fl chrome-headless-shell` before any browser-heavy run, and use
  `--test-concurrency=1`.
- Never view signed-in take frames. The camera, spotlight and sound are computed from take data (boxes, pointers) only.
- Gallery rebuilds set `SOURCE_DATE_EPOCH`. Run `check.mjs` on one page at a time.
- In `docs/superpowers`, machine paths are written as `<repo>` and `<scratchpad>`, never a home folder.
- COMMAND LIMITS for every implementer:
  - one plain command per Bash call, with literal absolute paths;
  - no `cd … &&`, pipes, `;`, variables, loops or heredocs;
  - never `rm`;
  - run noisy commands bare.

## Review Focus

These are the five inputs the spec implies that are most likely to bite. Each line names the task and test that pin it.

1. **A take that is not 16:9 under `bleed`** (a 4:3 desktop take, or a tall one). A push onto a box in the cropped-off band
   must frame picture, never ground, and the crop is noted. P1 Task 3,
   `a 4:3 take: a push onto a box below the fold frames picture, never ground`.
2. **A studio walk after a slide or crossfade cut.** The stretch is computed twice, in `minSeconds` for the timeline and in
   `walkSetup` for the picture. The picture's plan must still end within the shot. P1 Task 4,
   `after a slide cut the stretched plan ends within the timeline's shot`.
3. **Boxed steps back to back with no say,** as a promo excerpt or a silent film has them. Glides chain and each may
   stretch. Every push must land by its act, and steps stay in order. P1 Task 4,
   `five boxed steps back to back glide push to push, each landing by its act`.
4. **A take where no step has a box** (gotos and scrolls only, or a signed-in page whose boxes were not recorded). There is
   no push, no stretch and no cursor, and the film still plays. P1 Task 4,
   `a take with no boxed step: no push, no stretch, the plan as without the camera`.
5. **A shot that names its own stops in studio,** including a step stop on a step with no box. The stops are kept, the
   boxless one moves nothing, and nothing stretches for it. P1 Task 4,
   `named stops are kept; a step stop on a boxless step moves nothing and stretches nothing`.

---

## Phase 1: Look and frame (detailed plan: `2026-12-04-make-demo-studio-p1.md`)

| Task | Files | Deliverable | Proving test |
|---|---|---|---|
| 1. `sheet` field | `skills/make-motion/engine/fields/sheet.mjs` (new), `fields/index.mjs` | paper ground, 48-unit hairline grid at 0.045, two soft lights | `test/v2/studio-field.test.mjs` |
| 2. `studio` look | `engine/looks/studio.mjs` (new), `looks/index.mjs`, `scripts/v2/spec.mjs` (`strictKinds`), `test/v2/look-experimental.test.mjs` lists | experimental look, four kinds, other kinds refused, walk parked | `test/v2/studio-look.test.mjs` (look contract a to k) |
| 3. `frame: "bleed"` | `engine/kinds/walk.mjs`, `walk-layout.mjs`, `walk-review.mjs` | the take covers the canvas at zoom 1, cropped from its top, noted | `test/v2/walk-bleed.test.mjs` |
| 4. Studio camera | `engine/kinds/walk-push.mjs` (new), `walk-time.mjs`, `walk-camera.mjs`, `walk-layout.mjs`, `walk.mjs`, `engine/script/timing.mjs:193` | auto stops, studio timing, glide, stretch, refusals | `test/v2/walk-studio-camera.test.mjs` |
| 5. Text-safe and gate film | `engine/kinds/walk-pose.mjs`, `walk-camera.mjs`, `references/examples/v2/gate-walk-studio.json` (new), timeline fixture, `skills/make-demo/references/limits.md` | region keeps the box plus one box height above and below; four real pushes, no word cut at rest; no stop or leave finding | `test/v2/walk-pose.test.mjs`, `test/v2/walk-frames.test.mjs` (studio block) |
| 6. Cursor curve | `engine/kinds/walk-cursor.mjs` | `sin(pi*k)` arc, at most 14% and 60 page px; size from look data, times zoom^0.55 | `test/v2/walk-cursor.test.mjs` (new tests) |
| 7. Gate | orchestrator | full suite, gate render (voiced and silent), side-by-side with the spike, review, push, owner's yes, walk unparked | owner watches |
| 8. Hand-off | `docs/superpowers/plans/<date>-make-demo-studio-handoff-p2.md` | hand-off and starter prompt | none |

**Phase 1 gate:**
- Every phase 1 test passes. The existing walk, look and timeline tests pass unedited, but for the named list edits and the
  fixture regeneration.
- The full make-motion suite passes once, serially.
- The owner watches `gate-walk-studio.json` on the make-motion fixture take (`references/examples/v2/walk-take`, 960x540,
  invented, so its sheets may be viewed), voiced and silent, plus the side-by-side with `.scratch/spike/directed.mp4`, and
  says yes.
- Walk is then unparked in studio.
- No CRITICAL or HIGH review finding is open.

## Phase 2: Spotlight, chapter cards, sound (outline; detailed plan at the session's start)

| Task | Files (expected) | Deliverable | Proving test (to be named in the p2 plan) |
|---|---|---|---|
| 1. The sound plan sees the walk | `skills/make-motion/engine/kinds/walk.mjs:188` (today: no `events` hook, "walk stops are silent"; `test/v2/walk-kind.test.mjs:31` pins `events` undefined and changes here), `scripts/v2/sound/events.mjs`, `cues.mjs` | an `events` hook fed the prepared take and the studio plan: `click` on click acts, `tick` on hover arrivals, `swoosh` on a push or pull of more than 0.4 zoom | step-cue placement: times, names, and none in keynote or desk |
| 2. Vendored CC0 samples | sample files under `skills/make-motion/` (folder chosen in p2), `scripts/v2/sound/cue-synth.mjs`, `skills/make-motion/THIRD_PARTY_NOTICES.md` | sample variants of click, tick, whoosh, swoosh, chime and pop in studio only, the new `tick` cue, voice ducking, cues 80 ms or more off word onsets | onset offset test; the existing `sound-*.test.mjs` unedited; a notices entry per file |
| 3. Cut and end cues | `engine/looks/studio.mjs` `sounds` | `whoosh` on chapter-card cuts, `chime` on the closing card; gains to −16 LUFS | sound-plan test on the studio gate film |
| 4. `spot` | `engine/kinds/walk.mjs` schema, a new `walk-spot.mjs`, the shared compositor with `walk-lift.mjs` (builder's call) | blur up to 7 px at 1080p, a 0.6 ground wash, a 14 px accent outline, a 0.5 s fade, held to the next step or 2.5 s, `row`, refusals (lift and spot on one step, a step with no box) | spot timing and refusals |
| 5. Chapter card | `engine/kinds/statement.mjs`, `engine/kinds/emphasis.mjs` (a new accent-wash sweep), `engine/looks/studio.mjs` `kinds.statement` | small line, push to 74% of the width over the first 72%, a 20% wash sweep over 0.55 s from 45%, kicker from `label` | statement geometry and timing at those values |

**Phase 2 gate:**
- The studio gate film gains a `spot`, a chapter card and `sound: "on"`, and the slice test still passes.
- Its loudness is −16 LUFS, measured by the render's own loudnorm report.
- Every notices entry is present.
- The owner watches it and says yes.
- Review and hand-off as in phase 1.

## Phase 3: Motion blur, drafting, release (outline; detailed plan at the session's start)

| Task | Files (expected) | Deliverable | Proving test (to be named in the p3 plan) |
|---|---|---|---|
| 1. Motion blur | look flag in `engine/looks/studio.mjs`; frame selection in the engine; averaging in the page or ffmpeg (builder's call) | 4 sub-frames over half a frame on frames faster than `minSpeed` only | motion-blur frame selection (pure) |
| 2. Capture 1440x810 | `skills/make-demo/scripts/lib/take-run.mjs:52` (`DEFAULT_VIEWPORT`) | the default viewport is 1440x810 at 3x, and a typical take still fits the 3 GB cap | take-run default test; size check on the re-recorded fixture take |
| 3. Studio film drafting | `skills/make-demo/scripts/lib/film-draft.mjs` (`draftFilm`, `DEFAULT_LOOK`), `film-end.mjs` | `look: "studio"`, bleed and auto stops (no `stops` or `lift` drafted), a chapter card per use case from `title` or `goal`, `voice`, `music.bed`, `captions`, `sound: "on"`, one `say` per played step | `test/film-draft.test.mjs` |
| 4. 16:9 studio promo | `skills/make-demo/scripts/lib/promo-draft.mjs` (`DEFAULT_LOOK` at :151 is shared with the 9:16 promo, which uses `screen` and `free` and must stay on keynote) | hook, at most 2 steps per use case with pushes and a spot, beat-cut, chapter lines, closing card, 15 to 25 s, voiced; the 9:16 promo unchanged | `test/promo-draft.test.mjs` |
| 5. Docs | `skills/make-demo/references/walkthrough.md`, `promo.md`, `limits.md`; `skills/make-motion/references/walk.md`, `schema.md`; SKILL.md lines only within `bin/test/skill-budget.test.mjs` budgets | the voice ask once, studio defaults, limits | skill-budget and the install-command guards |
| 6. Fixture and gallery | the Fernlane fixture (`skills/make-demo/test/fixtures/sites/showcase`), `docs/showcase/portable-artifacts/gallery/demo-walkthrough/`, a new studio promo entry, `docs/gallery.html` `reg-item` and plate count | the take re-recorded at 1440x810 with the gallery's scripted approval; `demo-walkthrough` rebuilt with `SOURCE_DATE_EPOCH`; the promo added; `check.mjs` one page at a time | `python3 -m pytest tests/pytest` |
| 7. Release | `.claude-plugin/plugin.json` 2.7.0, `CHANGELOG.md`, `docs/index.html` (Revision, `data-release`, labels, summary), plugin `README.md` "Current release" | one bump and one heading | the page test; `plugin-version-guard` green |

**Phase 3 gate:**
- The owner watches the re-recorded Fernlane fixture take in `studio`, silent and voiced, the studio promo, and a
  side-by-side with the spike, and says yes.
- The make-demo and make-motion suites pass serially. The shared, bin and pytest suites pass, and `sync-shared --check` is
  clean.
- The PR opens with the four-line body rule where it applies, then CI goes green.
- The owner decides whether `studio` stops being experimental in this release. If it stays experimental, every drafted
  film prints the experimental info line.

## Phase 4: optional 9:16 (only if the owner asks after phase 3)

A tall walk: the 16:9 take cropped to a column that follows the camera target, for Reels and Shorts. It gets its own plan,
if asked.
