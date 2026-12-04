# make-demo studio: hand-off into phase 3

| | |
|---|---|
| Branch | `feat/make-demo-studio` (pushed, head `da2daee` before this doc) |
| Phase 1 | done 2026-12-04 |
| Phase 2 | done 2026-12-04, gate passed (owner ordered a continuous run; the orchestrator reviewed the gate films) |
| Next | phase 3: motion blur, 1440x810 capture, studio drafting, 16:9 studio promo, docs, Fernlane re-record, release 2.7.0 |
| Against `origin/main` | 0 behind, 29 ahead (checked 2026-12-04 after `git fetch origin`) |

The owner's order for this branch: run every phase back to back; test, verify, commit and push each phase, then go on;
ask only what cannot be decided. This doc is the resume point if a session ends mid-run.

## Test evidence (phase 2)

- Full make-motion `npm run test:serial` at `85d96cd`: 5724 tests, 5712 pass, 1 fail, 2 todo, 9 skipped. The fail was the
  kind-file ownership test (`chapter.mjs` had no owner), fixed in `9859671`.
- After the gate fixes (`86437a6`, `da2daee`): sound-walk, sound-studio, sound-samples, sound-cues, sound-synth,
  sound-variants, make-sound, cuts-notices and narration-shift 169 pass; studio-look and sound-studio 27 pass.
- CI-area checks at `9859671`: `bin/sync-shared.mjs --check` in sync; shared tests 611 pass, 0 fail; bin tests 294 pass;
  `pytest tests/pytest` 55 pass.
- Gate film `references/examples/v2/gate-walk-studio.json` at `86437a6`: 633 frames, `audio.lufs` -16, true peak -4.7 dB,
  6 cues (two clicks, the hover tick, two swooshes, the closing chime); one creative finding (`dead-space` on the chapter
  card); no cut-text finding. Silent copy (no voice): 669 frames, -16 LUFS, 6 cues.

## Every phase works like this

1. Write the phase's detailed plan with `superpowers:writing-plans` from the code as it stands (planner tier).
2. Build task by task: Sonnet implementer at effort high, never committing; the orchestrator commits each task.
   Independent tasks with disjoint files may run two at a time.
3. A fresh Opus reviewer per task (spec and quality), fix rounds by resuming the implementer, scoped re-reviews.
4. Phase gate: full make-motion suite once, serially; gate render; one Opus reviewer at high on the whole phase diff;
   the CI-area checks; push.

## Rules that are easy to break

- Never view signed-in take frames. The fixture take `references/examples/v2/walk-take` is invented and may be viewed.
- Commit trailer exactly `Co-Authored-By: Claude <noreply@anthropic.com>`; no `Claude-Session:` line.
- One headless browser at a time: `pgrep -fl chrome-headless-shell` before any browser run.
- Goldens change only for an intended visual change. keynote and desk must not move.
- In `docs/superpowers`, machine paths are `<repo>` and `<scratchpad>`.
- The version bump (`plugin.json`, `CHANGELOG.md`, `docs/index.html` Revision, `data-release`, labels and summary, README
  "Current release") is phase 3's last task, once. `plugin-version-guard` is red until then.
- SKILL.md byte and line budgets are pinned by `bin/test/skill-budget.test.mjs`.
- The samples are studio-only: no other look gets `sounds.samples` or `sounds.peaks`.
- Notices rows must not start with a bare backticked name (`cuts-notices.test.mjs:24`).
- A new file under `engine/kinds/` needs an owner in `KIND_FILES` (`test/v2/kinds-shared-helpers.test.mjs:46`) or a
  `<kind>-` prefix.

## What exists (phases 1 and 2)

Under `plugins/portable-artifacts/skills/make-motion/`, phase 1 as in `2026-12-04-make-demo-studio-handoff-p2.md`, plus:

- **Walk sound** (`engine/kinds/walk-sound.mjs`, the `stepEvents` hook): `click` on click acts, `tick` on hover
  arrivals, `swoosh` on camera moves over `MOVE_ZOOM = 0.3` (ruling: the spec said 0.4, but studio pushes cap at about
  1.45x). `scripts/v2/sound/events.mjs` resolves the shot with `withOpeningCut` first.
- **Samples** (`scripts/v2/sound/samples.mjs`, `samples/*.wav`, 285 KB): six CC0 recordings, 16-bit mono 48 kHz,
  credited in `THIRD_PARTY_NOTICES.md` and the plugin README licence table.
- **Studio sounds** (`engine/looks/studio.mjs`): `step { click: 'click', hover: 'tick', move: 'swoosh' }`; every `cut`
  sound null; `open { statement: { cue: 'whoosh' }, end: { cue: 'chime', share: 0.45 } }`;
  `peaks { whoosh: 0, swoosh: 0.45 }` (a sampled cue starts so its recording's peak lands on event + peak);
  `gains { tick: -6, whoosh: -7.4, swoosh: -13.4, chime: -4.9, pop: -6 }`; `samples: true`, `onsetGap: 0.08`, `duck: true`
  (cues duck under the voice in the master's filter graph).
- **Spot** (`engine/kinds/walk-spot.mjs`, `spotSpans` in `walk-time.mjs`): `kinds.walk.spot { blur: 7, wash: 0.6,
  radius: 14, line: 2, lineAlpha: 0.55, fade: 0.5, hold: 2.5, rowMargin: 16 }`; a spot's end stretches the walk plan.
  Documented in `references/walk.md`.
- **Chapter card** (`engine/kinds/chapter.mjs`, entered from `statement.mjs`): `kinds.statement.chapter { step: 2,
  span: 0.74, push: 0.72, maxZoom: 3, wash: { alpha: 0.2, from: 0.45, dur: 0.55 } }`; the kicker is `furniture`;
  `on` is refused on a chapter card.

## Phase 2 findings that reach phase 3

- The swoosh threshold is 0.3 zoom, so the 960x540 fixture sounds two swooshes; recheck on the 1440x810 capture.
- The gate film plays no whoosh: its chapter card opens the film, so no cut leads into it. The promo or a second chapter
  card would show it.
- `pop` is vendored with no trigger.
- The kicker comes from the statement's `kicker` field (there is no `label`).
- Docs for `spot` are in `references/walk.md`; SKILL.md, `references/schema.md` and the look summaries do not yet describe
  the chapter card or studio sound: phase 3's docs task.
- Known limits (parked at the gate, not fixed):
  - every gate cue sits in the voice duck (about -9 dB): listen to the voiced film before tuning the duck depth;
  - the 80 ms onset rule and the minimum cue gap measure from a cue's start, not its recording's peak;
  - a chapter card raises the `dead-space` creative finding by construction;
  - a spot holds until the next step starts, about 0.5 s into the camera's next glide; a spot on a click step outlines the
    box from before the click;
  - the onset shift has no upper bound; a cue the shift moves can merge with a kept cue;
  - the review's text-size message says "lift it" in studio, which refuses lifts;
  - a push that cannot move still drives timing and stretch (phase 1 M3).
- Per-task minors are listed in `<repo>/.superpowers/sdd/2026-12-04-make-demo-studio-p2/progress.md` for the final
  review's triage.

## Phase 3 outline

See `docs/superpowers/plans/2026-12-04-make-demo-studio.md`, phase 3: motion blur (4 subframes, minSpeed); `take-run.mjs`
DEFAULT_VIEWPORT 1440x810; `film-draft.mjs` studio drafting; `promo-draft.mjs` 16:9 studio promo (the 9:16 promo keeps
keynote); docs; Fernlane fixture re-record and gallery rebuild (`SOURCE_DATE_EPOCH`); release 2.7.0; the PR.

## Left on this machine

`<repo>/.scratch/studio-p1/` and `<repo>/.scratch/studio-p2/` (gate renders, sheets, silent specs, `walk-take` copies),
`<repo>/.scratch/spike/`, `<repo>/.superpowers/sdd/2026-12-04-make-demo-studio-p1/` and `-p2/` (ledgers, briefs,
reports, reviews), probe scripts in `<repo>/.scratch/` and `<scratchpad>`.

## Starter prompt

```
Continue make-demo studio at phase 3 (motion blur, drafting, release), on branch feat/make-demo-studio in the
make-demo worktree. Read first: docs/superpowers/plans/2026-12-04-make-demo-studio-handoff-p3.md, then
docs/superpowers/specs/2026-12-04-make-demo-studio-design.md (sections 8 onward, Phases, Builder check), then
docs/superpowers/plans/2026-12-04-make-demo-studio.md (phase 3 outline, Global Constraints). Write the detailed phase 3
plan with superpowers:writing-plans from the code as it stands, build it test first (Sonnet, effort high, one task at a
time), one Opus reviewer per task and at the gate, and finish with the release task and the PR.
```
