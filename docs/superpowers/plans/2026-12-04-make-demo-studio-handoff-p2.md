# make-demo studio: hand-off into phase 2

| | |
|---|---|
| Branch | `feat/make-demo-studio` (pushed, head `6d29e98`) |
| Phase 1 | done 2026-12-04, gate passed (owner ordered a continuous run; the orchestrator reviewed the gate film) |
| Next | phase 2: spotlight, chapter cards, sound |
| Against `origin/main` | 0 behind, 15 ahead (checked 2026-12-04 after `git fetch origin`) |

The owner's order for this branch: run every phase back to back; test, verify, commit and push each phase, then go on;
ask only what cannot be decided. This doc is the resume point if a session ends mid-run.

## Test evidence (phase 1)

- Full make-motion `npm run test:serial` at `f49a7c9`: 5671 tests, 5660 pass, 0 fail, 2 todo (the parked keynote/desk
  "pushed copy" marks).
- After the gate fixes (`9f48fe7`, `6d29e98`): the walk, studio, look and timeline files, 115 pass, 2 todo;
  `bin/sync-shared.mjs --check` in sync; shared tests 611 pass, 0 fail; bin tests 294 pass; `pytest tests/pytest` 55 pass.
- Gate film `references/examples/v2/gate-walk-studio.json` renders valid (633 frames, no cut-text finding).

## Every phase works like this

1. Write the phase's detailed plan with `superpowers:writing-plans` from the code as it stands (planner tier).
2. Build task by task: Sonnet implementer at effort high, never committing; the orchestrator commits each task.
3. A fresh Opus reviewer per task (spec and quality), fix rounds by resuming the implementer, scoped re-reviews.
4. Phase gate: full make-motion suite once, serially; gate render; one Opus reviewer at high on the whole phase diff;
   the CI-area checks; push.

## Rules that are easy to break

- Never view signed-in take frames. The fixture take `references/examples/v2/walk-take` is invented and may be viewed.
- Commit trailer exactly `Co-Authored-By: Claude <noreply@anthropic.com>`; no `Claude-Session:` line.
- One headless browser at a time: `pgrep -fl chrome-headless-shell` before any browser run.
- Goldens change only for an intended visual change. keynote and desk must not move.
- In `docs/superpowers`, machine paths are `<repo>` and `<scratchpad>`.
- No `plugin.json` bump and no `CHANGELOG.md` heading before phase 3's last task.
- SKILL.md byte and line budgets are pinned by `bin/test/skill-budget.test.mjs`.

## What exists (phase 1)

Under `plugins/portable-artifacts/skills/make-motion/`:

- `engine/fields/sheet.mjs`: the paper ground (hairline grid every 48 units at 0.045, two soft lights).
- `engine/looks/studio.mjs`: experimental look, kinds statement, number, walk (unparked), end; `strictKinds` refuses the
  rest (`scripts/v2/spec.mjs`). Walk data: `pushes: true`, `autoStops: true`, `frame: 'bleed'`,
  `timing { move 0.9, establish 1.0, resultHold 0.6, glideWithin 2.0, minRest 0.5 }`, `pushPad 76`, `snap 0.1`,
  `context { width 0.69, height 0.45, boxMargin 1 }`, `cursor { size 0.03, arc 0.14, arcMax 60, sizePower 0.55 }`.
- `engine/kinds/walk-push.mjs`: `walkTiming`, `studioCamera`, roles. `walk-time.mjs`: the studio planner (`cam`, `pull`,
  `stops`, glide, stretch, `held`, scroll rests). `walk-camera.mjs`: `studioStops` (poses and keys; pull-back decided by
  the camera's pose). `walk-layout.mjs`: `walkFrame`, `bleedImage`. `walk-pose.mjs`: `contextRegion(..., boxMargin)`.
  `walk-cursor.mjs`: `arcPoint`, `scaleTrack`, clamp at drawn size.
- `engine/script/timing.mjs`: `withOpeningCut` (exported), used by `minSeconds` and by `scripts/v2/review.mjs`.

## Phase 1 findings that reach phase 2

- On the 960x540 fixture, search shares tab's pose (a 1.5x cap leaves no zoom that frames tab, search and add apart);
  the gate test accepts that. The 1440x810 capture of phase 3 gives more room.
- `walk-kind.test.mjs:31` pins walk's `events` as undefined: phase 2's sound task changes it.
- Deferred (known limits): a push that cannot move still drives timing and stretch (M3); a boxless step can play under
  a push or pull; the not-supported message lists the wrong looks for clipping and free; the gate film glides
  throughout (no mid-shot rest on voiced timings).
- The review now resolves the opening cut for every kind, matching the render.

## Phase 2 outline

See `docs/superpowers/plans/2026-12-04-make-demo-studio.md`, phase 2: step cues from the walk (`click`, `tick`,
`swoosh`), vendored CC0 samples in studio only with notices, cut and end cues, `spot`, the chapter card.

## Left on this machine

`<repo>/.scratch/studio-p1/` (gate renders, side-by-side), `<repo>/.scratch/spike/` (the spike),
`<repo>/.superpowers/sdd/2026-12-04-make-demo-studio-p1/` (ledger, briefs, reports), probe scripts in `<repo>/.scratch/`
and `<scratchpad>`.

## Starter prompt

```
Continue make-demo studio at phase 2 (spotlight, chapter cards, sound), on branch feat/make-demo-studio in the
make-demo worktree. Read first: docs/superpowers/plans/2026-12-04-make-demo-studio-handoff-p2.md, then
docs/superpowers/specs/2026-12-04-make-demo-studio-design.md (sections 5 to 7 and the Builder check), then
docs/superpowers/plans/2026-12-04-make-demo-studio.md (phase 2 outline, Global Constraints, Review Focus).
Write the detailed phase 2 plan with superpowers:writing-plans, build it test first (Sonnet, effort high, one task at a
time), one Opus reviewer per task and at the gate, render the phase 2 gate film, push, then go on to phase 3.
```
