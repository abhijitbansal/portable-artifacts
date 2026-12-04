# make-demo studio, phase 1: look and frame — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A walk shot in a new experimental `studio` look fills the frame with the take (`frame: "bleed"`), pushes in to each
boxed step and rests at zoom 1 between pushes, on studio timing, without cutting the fixture page's text at rest, and its
cursor travels on a gentle curve and scales with zoom.

**Architecture:** All of phase 1 is in make-motion. `studio` is look data (most of it keynote's) plus a new `sheet` field.
Everything studio changes is look data whose absence means today's behaviour: `kinds.walk.frame`, `timing`, `autoStops`,
`context.boxMargin` and `cursor`. keynote and desk set none of them, so their films and tests do not move. In studio,
`walkPlan` owns every second: step times, the camera's push and pull times, the glide decision and the stretch. The
effective stops are built in the same pass. `planStops` adds only the poses.

**Tech Stack:** Node 20 ESM, `node:test`, the make-motion v2 engine (pure, DOM-free kinds), Playwright 1.64.0 (pinned) for
the orchestrator's gate render only.

**Spec:** `docs/superpowers/specs/2026-12-04-make-demo-studio-design.md` (sections 1 to 4, Phases, Verification, Builder check)

**Index plan:** `docs/superpowers/plans/2026-12-04-make-demo-studio.md` (Global Constraints and Review Focus apply here).

Paths are relative to `plugins/portable-artifacts/skills/make-motion/` unless they start with `plugins/` or `docs/`.
`<repo>` is the worktree root (`.claude/worktrees/make-demo`). Commands name it; an implementer substitutes the literal
absolute path. Run `npm ci --prefix <repo>/plugins/portable-artifacts/skills/make-motion` once before the first test.

## Global Constraints (phase 1 subset; the index plan has the full list)

- `studio` is registered with `experimental: true`. Its `kinds.walk` stays `experimental: true` until the owner watches the gate
  film and says yes (Task 7).
- `studio` carries data for `statement`, `number`, `walk` and `end` only. Every other kind is refused with the existing
  message: `kind "<kind>" is not supported by look "studio"; the looks that support it: …`.
- keynote and desk do not move. The proof: every existing `test/v2/walk-*.test.mjs`, `look*.test.mjs` and the frozen
  timeline fixture pass **unedited**, except the named list edits in Task 2 and the fixture regeneration in Task 5.
  A golden changes only for an intended visual change, stated in the commit.
- Spec values, verbatim. Studio timing: a move takes 0.9 s; the whole picture is established for 1.0 s; a pull-back starts
  0.6 s after the step's last frame; a glide happens when the next pushed step starts within 2.0 s of the current step's
  end; a `scroll` step plays under a camera at zoom 1. Text-safe: the context region keeps the whole box plus one box height
  above and below; the crop edge snaps to the picture's edge within `snap`. Cursor: the bow is `sin(pi*k)`, up to 14% of
  the distance and at most 60 page px; the size scales with zoom to the power 0.55.
- Never view signed-in take frames. The camera is computed from take data only. The phase 1 fixture take is invented, so
  its sheets may be viewed.
- Keep make-demo simple: guard obvious failures only.
- Implementers (executor tier, Sonnet at `effort: high`) do not commit. The orchestrator commits each task with the
  trailer below and pushes after the phase-gate review.
- Commit trailer, exactly: `Co-Authored-By: Claude <noreply@anthropic.com>`. No `Claude-Session:` line.
- COMMAND LIMITS for implementers:
  - one plain command per Bash call, with literal absolute paths;
  - no `cd … &&`, pipes, `;`, variables, loops or heredocs;
  - never `rm`;
  - run noisy commands bare;
  - no browser runs (the gate render is the orchestrator's).

## Review Focus (phase 1 owners)

These are the index plan's lines. Each one's test is in the task named.

1. A take that is not 16:9 under `bleed`. A push onto a box in the cropped-off band frames picture, never ground. Task 3,
   `a 4:3 take: a push onto a box below the fold frames picture, never ground`.
2. A studio walk after a slide or crossfade cut. The setup's stretched plan must fit the timeline's shot length. Task 4,
   `after a slide cut the stretched plan ends within the timeline's shot`.
3. Boxed steps back to back with no say. Glides chain and each may stretch. Every push lands by its act and every step
   starts after the one before it. Task 4, `five boxed steps back to back glide push to push, each landing by its act`.
4. A take where no step has a box. No push, no stretch, no cursor. Task 4,
   `a take with no boxed step: no push, no stretch, the plan as without the camera`.
5. A shot that names its own stops in studio, including a step stop on a step with no box. The stops are kept, the boxless
   one moves nothing and nothing stretches for it. Task 4,
   `named stops are kept; a step stop on a boxless step moves nothing and stretches nothing`.

---

## File map

| File | Responsibility | Task |
|---|---|---|
| `engine/fields/sheet.mjs` (new) | the paper ground: a square hairline grid and two soft lights | 1 |
| `engine/looks/studio.mjs` (new) | the look's data: keynote's, with the studio overrides | 2 |
| `engine/looks/index.mjs:21-27,525` | import and register `studio` | 2 |
| `scripts/v2/spec.mjs:523-545` (`checkShot`) | `strictKinds`: refuse a kind the look has no `kinds` entry for | 2 |
| `engine/kinds/walk.mjs` | `frame` enum `bleed`; studio refusals; `minSeconds` with the camera | 3, 4 |
| `engine/kinds/walk-layout.mjs:19,38-51,58-65,80-87` | the frame default from look data; the bleed geometry; `walkSetup` with the camera | 3, 4 |
| `engine/kinds/walk-review.mjs` | the bleed crop note; the path for an auto stop's finding | 3, 4 |
| `engine/kinds/walk-push.mjs` (new) | studio timing, eligibility, named roles, `studioCamera` | 4 |
| `engine/kinds/walk-time.mjs:133-148,211-216` | `walkPlan` and `walkMinSeconds` take the camera: times, glide, stretch, stops | 4 |
| `engine/kinds/walk-camera.mjs:18,77-80,133-159` | `ESTABLISH` from the defaults; studio poses (`studioStops`); `boxMargin` | 4, 5 |
| `engine/script/timing.mjs:193` | `kindMinSeconds` passes the shot's `index` | 4 |
| `engine/kinds/walk-pose.mjs:22-25,73-80` | `contextRegion` and `stepPose` take `boxMargin` | 5 |
| `references/examples/v2/gate-walk-studio.json` (new) | the phase 1 gate film | 5 |
| `engine/kinds/walk-cursor.mjs` | the arc travel, the size from look data, the zoom-scaled size | 6 |
| `references/walk.md`, `references/schema.md`, `plugins/portable-artifacts/skills/make-demo/references/limits.md` | docs per task | 3-6 |

---

### Task 1: The `sheet` field

**Files:**
- Create: `engine/fields/sheet.mjs`
- Modify: `engine/fields/index.mjs` (add `import './sheet.mjs';`)
- Test: `test/v2/studio-field.test.mjs` (new)

**Interfaces:**
- Produces: field `sheet` in `registries.fields`, `{ summary, animated: false, plan, paint }`.
  - `plan({ w, h, unit, seed, palette, params }) -> SheetPlan`, frozen. `SheetPlan` is
    `{ field: 'sheet', w, h, unit, tint, line, alpha, cell, xs: number[], ys: number[], lights: Light[] }`, where
    `Light` is `{ x, y, r, color, alpha }` in field pixels.
  - `params`: `cell` (units, 8 to 400), `alpha` (0 to 1) and `warm` (0 to 1, the accent light's alpha). All three are
    required, read with `resolveParams('sheet', params, RULES)` as `flat.mjs` does.
  - `paint(ctx, plan, t)`: fill the tint, then draw each light as a radial gradient from `color` at `alpha` to transparent,
    then the hairlines. Build once into the cached offscreen canvas (`blitCached`), as `flat.mjs:118-123` does.

The values, from the spike (`.scratch/spike/director.html:94-106`):
- `tint` is `palette.paper` and `line` is `palette.ink`. The hairlines are 1 unit wide, every `cell` units, starting on the
  canvas's own origin. The origin is found with `canvasSide` from `grid.mjs`, as `flat.mjs:91-95` finds `x0`, `y0`.
- Light 1: `#ffffff` at alpha 0.55, centred at 0.3 and 0.2 of the canvas's width and height, radius 0.9 of the width.
- Light 2: `palette.accent` at alpha `warm`, centred at 0.85 and 0.95, radius 0.6 of the width.

- [ ] **Step 1: Write the failing tests** in `test/v2/studio-field.test.mjs`. Import `../../engine/fields/index.mjs` and plan
  at 1920x1080, `unit` 1, with `params { cell: 48, alpha: 0.045, warm: 0.07 }`:
  - `sheet plan: hairlines every 48 units from the canvas origin in the ink at 0.045`. Assert `plan.line === palette.ink`,
    `plan.alpha === 0.045`, `plan.xs[1] - plan.xs[0] === 48`, and that `plan.xs` and `plan.ys` cover the canvas.
  - `sheet plan: a white light at (0.3, 0.2) of radius 0.9 of the width at 0.55, and the accent at (0.85, 0.95) of radius 0.6 at warm`.
    Use `deepEqual` on `plan.lights`, with the canvas origin offset added.
  - `sheet plan is frozen, still, and refuses a missing param`. Assert `Object.isFrozen(plan)` and
    `registries.fields.get('sheet').animated === false`. Assert `plan({ …, params: { cell: 48 } })` throws `/needs params/`.
- [ ] **Step 2: Run, expect FAIL** (`unknown field "sheet"`).
  Run: `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/studio-field.test.mjs`
- [ ] **Step 3: Implement** `engine/fields/sheet.mjs` and the import.
- [ ] **Step 4: Run, expect PASS.** Also run `test/v2/fields.test.mjs` and `test/v2/fields-color.test.mjs` unedited:
  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/fields.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/fields-color.test.mjs`
- [ ] **Step 5: Commit (orchestrator).** `git add` the three files, then
  `git commit -m "feat: sheet field, a paper ground with a hairline grid and two soft lights" -m "Co-Authored-By: Claude <noreply@anthropic.com>"`

---

### Task 2: The `studio` look, experimental, four kinds

**Files:**
- Create: `engine/looks/studio.mjs`
- Modify: `engine/looks/index.mjs`: import `studio` at :27; add it at the end of the registration list at :525.
  Mention `strictKinds` in the Look typedef at :71-73.
- Modify: `scripts/v2/spec.mjs`, `checkShot` (:523-545): add `strictKindProblems`.
- Modify: `test/v2/look-experimental.test.mjs:49,54-55`. `allLookNames()` and `--list looks --all` now hold `'studio'`
  before `PARKED`, and the `experimental` flags list gains a `true` for it. These are the only edits to an existing test.
- Test: `test/v2/studio-look.test.mjs` (new)

**Interfaces:**
- Consumes: field `sheet` (Task 1).
- Produces: look `studio`. Later tasks read these `kinds.walk` keys: `frame`, `timing`, `autoStops`, `context.boxMargin`
  and `cursor`.
- Produces: the look-level flag `strictKinds: true`. With it, `checkShot` refuses a shot whose kind is not `lookData` and has
  no `look.kinds` entry. It reuses `kindSupportProblems(kind, look)` from `engine/looks/index.mjs:445`, at path
  `shots.<i>.show`. A `lookData` kind already refuses itself, so it gets no second finding.

`studio.mjs` spreads keynote (`import { keynote } from './keynote.mjs'`) and overrides only what follows. The palette,
grid and type values are the builder's call, within "airy paper, one accent". These are starting values, and the contract
test decides:

```js
const { product, ...end } = keynote.kinds.end;
const { lift, experimental, ...walk } = keynote.kinds.walk;
export const studio = {
  ...keynote,
  name: 'studio',
  experimental: true,
  summary: 'Product walkthrough film: the take fills the frame on airy paper, the camera pushes in to each step and rests between, one accent.',
  fonts: { display: { family: 'Geist Variable', weight: 700, width: 'normal' }, text: { family: 'Geist Variable', weight: 400, width: 'normal' }, label: { family: 'JetBrains Mono', weight: 400, width: 'normal' } },
  palette: { ...keynote.palette, paper: '#edeae4', ink: '#141414', ink2: '#5e594f', accent: '#c8412f', accent2: '#5e594f', rule: '#d6d1c7', card: '#faf9f6' },
  field: { field: 'sheet', params: { cell: 48, alpha: 0.045, warm: 0.07 } },
  camera: { drift: 0, style: 'locked' }, // at zoom 1 the take is exactly canvas-wide: any drift shows ground
  strictKinds: true,
  post: { grain: 0, halftone: 0, bloom: 0 },
  kinds: {
    statement: keynote.kinds.statement,
    number: { labelFace: 'text' },
    end: { ...end, sweep: false },
    walk: { ...walk, experimental: true, pushes: true, autoStops: true, frame: 'bleed',
      timing: { move: 0.9, establish: 1.0, resultHold: 0.6, glideWithin: 2.0 },
      pushPad: 60, snap: 0.1,
      context: { width: 0.55, height: 0.45, boxMargin: 1 }, // no `last`: in bleed, keynote's 0.99 width is zoom ~1.01, a push that moves nothing
      cursor: { size: 0.03, arc: 0.14, arcMax: 60, sizePower: 0.55 } },
  },
};
```

`resultHold` 0.6 is the spec's "a pull-back starts 0.6 s after the step's last frame": it plays the part `RESULT_HOLD` plays
today. Studio has no `context.last`. The last boxed step gets a real push, as the spec's "one push per step that has a box
and a pointer" asks, and `sharesOf` falls back to the step context (Task 5).

- [ ] **Step 1: Write the failing tests** in `test/v2/studio-look.test.mjs`. First the contract:
  ```js
  lookContract('studio', { modes: ['pro'], grounds: ['#edeae4'],
    pairs: [['ink', 'paper', 4.5], ['ink2', 'paper', 4.5], ['accent', 'paper', 3]], banned: [['rule', 'paper']],
    kinds: ['statement', 'number', 'end', 'walk'], parked: { walk: true }, listed: false });
  ```
  Then:
  - `studio carries data for statement, number, end and walk only`. Assert
    `deepEqual(Object.keys(look.kinds).sort(), ['end', 'number', 'statement', 'walk'])`.
  - `a clipping shot and a free shot in studio are refused with the not-supported message`. Run `validateFilm` on a one-shot
    studio film. `errors` must hold a message matching `/^kind "clipping" is not supported by look "studio"/` at path
    `shots[0].show`, and the same for `free`.
  - `a list shot in studio is refused once` (the lookData path). Exactly one error has that message.
  - `a statement in studio validates; the same clipping film in keynote still validates` (`strictKinds` is studio's alone).
  - `studio rests: camera drift 0, locked; the sheet field with cell 48, alpha 0.045, warm 0.07`.
- [ ] **Step 2: Run, expect FAIL** (`unknown look "studio"`).
  Run: `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/studio-look.test.mjs`
- [ ] **Step 3: Implement** `studio.mjs`, the registration, the typedef line and `strictKindProblems`. Edit the three list
  assertions in `look-experimental.test.mjs`.
- [ ] **Step 4: Run, expect PASS**, together with every test that loops over all looks (unedited but for
  look-experimental). Use one command:
  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/studio-look.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/look-experimental.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/looks.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/look-contract.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/cuts-origin.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/overlays.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/optional-fields.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/cuts-erase.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/devices-b.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/moves.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/cosmos-look.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/spec.test.mjs`
  Expected: all pass. If a loop test fails on studio, fix the look's data, never the loop.
- [ ] **Step 5: Commit (orchestrator):** `feat: studio look, experimental, statement number walk and end only`, with the
  trailer.

---

### Task 3: Full-bleed walk (`frame: "bleed"`)

**Files:**
- Modify: `engine/kinds/walk.mjs:31` (`WALK_FRAMES` gains `'bleed'`) and `:117-119` (`bleedProblems` added to
  `shotProblems`).
- Modify: `engine/kinds/walk-layout.mjs:19` (`walkFrame`), `:38-51` (`walkGeometry`) and `:80-87` (`walkLayout`).
- Modify: `engine/kinds/walk-review.mjs:72-77` (`cropFindings`).
- Modify: `test/v2/helpers/walk.mjs:31-40`. `handTake` takes `{ viewport }`, default `{ width: 960, height: 540 }`;
  `width` and `height` become 3 times it. Existing callers are unchanged.
- Docs: `references/walk.md` "Fields" (`frame`) and "Limits" (:193-); `references/schema.md`, the walk `frame` enum.
- Test: `test/v2/walk-bleed.test.mjs` (new)

**Interfaces:**
- Consumes: `kinds.walk.frame` (Task 2).
- Produces: `walkFrame(shot, data) -> 'browser'|'window'|'none'|'bleed'`, which is `shot.frame ?? data?.frame ?? 'browser'`.
- Produces: `bleedImage(picture, canvas) -> [x, y, w, h]`. The scale is `s = max(canvas.w / picture.width, canvas.h / picture.height)`.
  The image is `[(canvas.w - picture.width * s) / 2, 0, picture.width * s, picture.height * s]`: it covers the canvas,
  centred across and anchored at its top.
- In bleed, `walkGeometry` skips `roomOf`, `wideShare` and `fitFramed` and sets `outer` to `image`. `walkLayout` puts
  only the image node in the `${shot.id}.screen` group: no `frameNodes`, no shadow, no chrome fade. `boxes.screen` is
  `image`. `chromeOf` and `FRAMES` in `screen-frame.mjs` stay untouched, since the screen kind shares them.
- Produces: the refusal `{ path: 'frame', message: 'frame "bleed" needs a still camera; look "<name>" drifts' }`. It fires
  only when `shot.frame === 'bleed'` and `driftReach(look, 1) > 0` (`engine/kinds/camera.mjs:15`).
- Produces: a review finding when the take's aspect differs from the canvas's by more than 1%:
  `{ path: 'frame', at: 0, message: 'the take is <W>x<H> page px, not the film\'s shape: frame "bleed" fills the frame from the take\'s top, so <N>% of its <height|width> is out of frame' }`.

- [ ] **Step 1: Write the failing tests** in `test/v2/walk-bleed.test.mjs`. Use `expandWalk`, `walkFilm(…, { look: 'studio' })`,
  `committed()` and `handTake` from `helpers/walk.mjs`:
  - `bleed in studio: a 16:9 take covers the 1920x1080 canvas at zoom 1, with no frame, chrome or shadow`. On the committed
    take, `out.boxes.image` deepEquals `[0, 0, 1920, 1080]`. The `w.screen` group's only child is `w.screen.image`. No
    node id matches `/^w\.(title|url|dot\d|pill|frame)/`.
  - `a 4:3 take is cropped to fill from its top`. `handTake([30], [[40, 40, 120, 60]], { viewport: { width: 960, height: 720 } })`
    gives `boxes.image` `[0, 0, 1920, 1440]`.
  - `a 4:3 take: a push onto a box below the fold frames picture, never ground` (Review Focus 1). Use a 4:3 hand take with
    a step box at page y 620 and `stops: [{ to: 'step:s0' }]`. Run it in a test-only look registered in this file: keynote
    with `camera: { drift: 0, style: 'locked' }` and `kinds.walk` `{ …, pushes: true, frame: 'bleed' }`. That keeps the
    test on today's generic camera, before Task 4. At the stop's landing, the camera window (mapped as `walk-gate.mjs`
    maps it) lies inside `[0, 0, 1920, 1440]` in drawn px.
  - `the review notes the crop`. `walkReview` on the 4:3 film holds one finding at path `frame` matching
    `/25% of its height is out of frame/`.
  - `frame "bleed" in a drifting look is refused` (keynote, `frame: 'bleed'`). `validate` holds path `frame`.
  - `keynote and desk keep the browser frame by default`. Assert `walkFrame({}, keynote.kinds.walk) === 'browser'`.
- [ ] **Step 2: Run, expect FAIL.**
  Run: `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-bleed.test.mjs`
- [ ] **Step 3: Implement.** Write the docs lines: `frame: "bleed"` is the default in `studio`; a take of another shape is
  cropped from its top, and the review says so.
- [ ] **Step 4: Run, expect PASS**, with the pure walk files unedited. Name them, and never use a glob that reaches
  `walk-browser.test.mjs`:
  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-bleed.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-kind.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-camera.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-pose.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-frames.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-overlay.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-lift.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-lift-overlay.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-marks.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-cursor.test.mjs`
- [ ] **Step 5: Commit (orchestrator):** `feat: walk frame bleed, the take fills the frame with no window`, with the trailer.

---

### Task 4: Studio camera: timing, auto stops, glide and stretch

**Files:**
- Create: `engine/kinds/walk-push.mjs`
- Modify: `engine/kinds/walk-time.mjs`: `walkPlan` (:133-148) and `walkMinSeconds` (:211-216).
- Modify: `engine/kinds/walk-camera.mjs:18`. `export const ESTABLISH = DEFAULT_TIMING.establish`, which is still 2.
  `planStops` (:133-159) branches to `studioStops` when `plan.stops` is present.
- Modify: `engine/kinds/walk-layout.mjs:58-65` (`walkSetup`).
- Modify: `engine/kinds/walk.mjs:122-129` (`minSeconds`) and `:117-119` (`studioProblems`, `liftProblems`).
- Modify: `engine/script/timing.mjs:193`. The hook context gains `index`, so the call becomes
  `hook(shot, { sentences, words, seconds: natural, prepared, look, index })`.
- Modify: `engine/kinds/walk-review.mjs:26-33`. For a stop with `auto: true`, the text finding's path is
  `steps[<step index>]`.
- Docs: `references/walk.md` "Timing" (:64-82) and "Stops" (:83-112), a studio paragraph each.
- Test: `test/v2/walk-studio-camera.test.mjs` (new)

**Interfaces:**
- Consumes: `kinds.walk.timing`, `autoStops` and `pushes` (Task 2).
- Produces, in `walk-push.mjs`:
  - `DEFAULT_TIMING = Object.freeze({ move: MOVE_SECONDS, establish: 2, resultHold: RESULT_HOLD, glideWithin: 0 })`.
  - `walkTiming(data) -> { move, establish, resultHold, glideWithin }`: `DEFAULT_TIMING` overlaid with `data.timing`.
  - `isEligible(take) -> boolean`: `take.box` and `take.pointer` are set, and `take.do !== 'scroll'`.
  - `namedRoles(stops) -> Map<stepId, 'whole'|'glide'|null>`. Each step stop maps to what follows it: `'whole'` when a
    whole stop comes next, `'glide'` when a step stop comes next, `null` when it is last.
  - `studioCamera(shot, timing, prepared, data) -> Camera | null`. It returns `null` when `data.timing` is undefined.
    `Camera` is `{ timing, from, auto, roles, eligible: Set<id>, scrolls: Set<id> }`:
    - `from` is `cutEnd(shot, timing) + T.establish`;
    - `auto` is `shot.stops === undefined && data.autoStops === true`;
    - `roles` is `namedRoles(shot.stops)` when not `auto`.
- Produces, in `walk-time.mjs`: `walkPlan(shot, timing, data, { lifts, camera })`. Without `camera`, it behaves exactly
  as today. With one:
  - each pushed step gains `cam: { start, land }`;
  - a step that pulls back gains `pull: { start, land }`;
  - the plan gains `stops: [{ to, auto?, step }]`, where `step` is the shot step index the stop belongs to.
- Produces: `walkMinSeconds(shot, ctx, { lifts, camera })`, passed through to `walkPlan`.
- Produces, in `walk-camera.mjs`: `planStops` returns today's shape `{ layer, stops, lifts }`. In studio, `lifts` is `[]`,
  and each stop is `{ index, to, id?, auto?, start, land, zoom, wanted, cap, dropped: false, noRoom, flagged }`.
- Produces, in `walk.mjs`: three refusals, under `studioProblems` for a look whose walk data has `timing` and under
  `liftProblems` for any look:
  - `stops.<i>.at`: `look "<name>" times its own camera moves: leave out at`;
  - `stops.<i>.to`: `stops follow the steps' order: "<id>" comes before "<prev>" in the shot`;
  - `lift.<i>.step`: `look "<name>" draws no lift: leave lift out` (any look whose walk data has no `lift`).

**The scheduling algorithm (studio only; the tests below pin it).** In `walkPlan`'s step loop, carry `free`: the second the
camera may set off, which starts at `camera.from`. Also carry the previous step's record.

```js
// before `start` is used for this step (ref, take, kept as today):
let start = Math.max(wanted, until);                        // today's rule
const prev = steps.at(-1);
if (prev?.pushed) {                                           // decide what the previous push does next
  const glide = isPushed(ref) && (camera.auto ? start - prev.end < T.glideWithin : camera.roles.get(prev.id) === 'glide');
  const release = prev.end + T.resultHold;
  if (glide) free = release;
  else if (camera.auto || camera.roles.get(prev.id) === 'whole') { prev.pull = { start: release, land: release + T.move }; free = prev.pull.land; }
  else free = release;
}
if (camera.scrolls.has(ref.id)) start = Math.max(start, free); // a scroll plays under a camera at rest
const lead = kept.filter((k) => k < take.actIndex).length / data.fps;
if (isPushed(ref)) {
  const land = Math.max(start, free + T.move);                // land on the step's start, or as soon as the camera can
  if (land > start + lead + EPSILON) start = land - lead;     // stretch: the act waits for the push
  const at = Math.max(start, free + T.move);
  cam = { start: at - T.move, land: at };
}
// end, until and act as today, from the (possibly later) start
```

- `isPushed(ref)` is `eligible.has(ref.id)` and, when not `auto`, `roles.has(ref.id)`.
- After the loop, the last pushed step pulls back when `auto` or its role is `'whole'`. In studio, the plan's `end` is
  `max(until, lastPull ? lastPull.land + WHOLE_HOLD : 0, lastEnd + FINAL_HOLD)`. It does not call `closingEnd`.
- Each step record carries an internal `pushed` flag for the next step's decision.
- Auto mode: `stops` lists, in step order, `step:<id>` for each pushed step and `whole` after each step with a `pull`. Each
  carries `auto: true`.
- Named mode: `stops` is `shot.stops` in order, each with its step index. A whole stop that follows no pushed step is kept
  as `noRoom`; a leading whole stop is the shot's start. A step stop on a step that is not eligible is kept as `noRoom` and
  does not push or stretch.

`studioStops(shot, ctx, { geo, plan })` walks `plan.steps`:
- For each `cam`, compute the pose:
  `stepPose(ctx, geo, box, { ...sharesOf(look, isLast, unit), snap: look.snap, at: cam.land })`.
- If it is `samePose` as the pose the camera is at, record the stop as `noRoom` and add no keys for it or for its `pull`.
  It is `flagged` (the review's "has no room to move") only for a named stop. An auto stop the author never wrote is never
  a finding.
- Otherwise add the keys `{ t: cam.start, …was }` and `{ t: cam.land, …pose, ease: 'inOutCubic' }`.
- For a `pull`, add `{ t: pull.start, …pose }` and `{ t: pull.land, …WHOLE, ease: 'inOutCubic' }`.
- A glide is simply the next `cam.start` keyed from the current pose.

`walkSetup` calls `const camera = studioCamera(shot, ctx.timing, prepared, data)`, then passes it into `walkPlan`. walk's
`minSeconds` builds the same camera from `{ sentences, words, duration: seconds, index }`.

- [ ] **Step 1: Write the failing tests** in `test/v2/walk-studio-camera.test.mjs`. Use hand takes in studio:
  `walkFilm(shot, { look: 'studio' })` and `expandWalk`. Read every plan as `walkSetup(shot, out.ctx).plan`:
  `helpers/walk.mjs:51` calls `walkPlan` without the camera, so `out.plan` has no `stops` or `cam`. Leave the helper as it
  is. Use `near()` to 1e-9. The test take is
  `THREE = handTake([30, 30, 30], [[40, 40, 120, 60], [400, 200, 120, 60], [760, 420, 120, 60]])`: each step is 1 s and
  acts on its third frame, so the lead is 2/30 s. The shot is
  `handShot(THREE, { steps: [{ id: 's0' }, { id: 's1', at: 4 }, { id: 's2', at: 8 }] })`, with no stops (auto).
  - `studio auto stops: a push per boxed step, a glide when the next push starts within 2.0 s, a whole otherwise and at the end`.
    `plan.stops.map((s) => s.to)` deepEquals `['step:s0', 'step:s1', 'whole', 'step:s2', 'whole']`.
  - `the whole picture holds 1.0 s and a move takes 0.9 s; a push that cannot land before its act stretches the step`.
    For s0: `cam` is `{ start: 1.0, land: 1.9 }`, `start` is `1.9 - 2/30` and `act` is 1.9.
  - `a glide sets off 0.6 s after the step's last frame`. For s1: `cam.start` is `(1.9 - 2/30 + 1) + 0.6`, `cam.land` is
    that plus 0.9, and `act === cam.land`.
  - `a pull-back starts 0.6 s after the step's last frame and lands 0.9 s later; the camera rests at zoom 1 until the next push`.
    s1's `pull.start` is `s1.end + 0.6` and its `land` is `+ 0.9`. `walkCamera(ctx, planned)(7.0).zoom === 1`.
  - `a push that can land in time does not stretch`. s2 has `start` 8 and `cam.land` 8.
  - `the shot ends 1.5 s after the last pull-back lands`. `plan.end` is `9 + 0.6 + 0.9 + 1.5`, which is 12.
  - `a scroll step plays under a camera at rest, and a boxless step stays whole`. In THREE, set step 1 to
    `{ do: 'scroll', box: null, pointer: null }`, with steps at 3, 4 and 9. s1 starts at `4 + 0.6 + 0.9`, which is 5.5,
    and the stops are `['step:s0', 'whole', 'step:s2', 'whole']`.
  - `five boxed steps back to back glide push to push, each landing by its act` (Review Focus 3): five 1 s steps, no say.
    Every `cam.land <= act + 1e-9`, every `start` is at least the previous `until`, there is no `pull` before the last
    step, and `plan.end <= 180`.
  - `a take with no boxed step: no push, no stretch, the plan as without the camera` (Review Focus 4). Set every box and
    pointer to null. The studio plan's step times equal `walkPlan(shot, timing, data)` without the camera, `plan.stops`
    is `[]`, and `cursorNodes` gives `[]`.
  - `named stops are kept; a step stop on a boxless step moves nothing and stretches nothing` (Review Focus 5). Use
    `stops: [{ to: 'whole' }, { to: 'step:s1' }, { to: 'whole' }]` with s1 boxless. The planned stops have three entries;
    the step stop has `noRoom` true; s1's `start` equals its no-camera start.
  - `after a slide cut the stretched plan ends within the timeline's shot` (Review Focus 2). Build a two-shot studio film
    (a statement, then the walk with `cut: { type: 'slide', direction: 'left' }`) with `buildTimeline` and `shotContext`
    at index 1. Assert `walkSetup(shot, ctx).plan.end <= ctx.timing.duration + 1 / 30`.
  - `studio refusals: a stop with at, stops out of step order, a lift`. `validate` holds paths `stops.0.at`, `stops.1.to`
    and `lift.0.step`, with the messages above.
  - `keynote and desk: no camera, so the plan is today's`. `studioCamera(shot, timing, take, keynote.kinds.walk) === null`.
- [ ] **Step 2: Run, expect FAIL.**
  Run: `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-studio-camera.test.mjs`
- [ ] **Step 3: Implement** in the order: `walk-push.mjs`, `walkPlan`, `studioStops`, `walkSetup`, `minSeconds` with
  `timing.mjs`, the refusals, the review path, then the docs.
- [ ] **Step 4: Run, expect PASS**, plus the unedited walk and timing files:
  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-studio-camera.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-camera.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-establish.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-time.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-kind.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-closing.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-frames.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-lift.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-pose.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/timing.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/narration-shift.test.mjs`
- [ ] **Step 5: Commit (orchestrator):** `feat: studio walk camera, auto stops, glides and stretch on studio timing`, with the
  trailer.

---

### Task 5: Never cut text at rest: the region margin and the studio gate film

**Files:**
- Modify: `engine/kinds/walk-pose.mjs:22-25`. `contextRegion(image, box, share, heightShare = share, boxMargin = 0)` sets
  `h = min(ih, max(bh * (1 + 2 * boxMargin), heightShare * ih))`; everything else is as today.
- Modify: `engine/kinds/walk-pose.mjs:73-80`. `stepPose` takes `boxMargin` in its options and passes it on.
- Modify: `engine/kinds/walk-camera.mjs:77-80`. `sharesOf` returns `boxMargin: context.boxMargin ?? 0`. It uses the step
  context for the last step too when `context.last` is absent (studio). Today it dereferences `context.last` with no check.
- Create: `references/examples/v2/gate-walk-studio.json`. Copy `gate-walk-keynote.json` with `"look": "studio"`, and drop
  the tour shot's `frame`, `stops`, `lift` and `on`. Keep the voice, `sound: "on"`, the music, the seed, the say and the
  five steps.
- Regenerate: `test/v2/fixtures/timeline-examples.json`, an intended addition of one example film. Run
  `node <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/helpers/example-timelines.mjs`, and check in the diff
  that only the new key was added.
- Modify: `test/v2/walk-frames.test.mjs`. Add a separate studio block after the `FILMS` loop, not inside it: the loop expects
  an `on0` mark.
- Test: `test/v2/walk-pose.test.mjs` gains one test.
- Docs: `references/walk.md` "Limits"; `plugins/portable-artifacts/skills/make-demo/references/limits.md` gains one line, the
  spec's known limit: "On takes other than the fixture's, a push hold can slice a line of text at the frame's edge: the take
  holds no text positions."

**Interfaces:**
- Consumes: Task 4's studio camera and `kinds.walk.context.boxMargin` (Task 2).
- Produces: `contextRegion(image, box, share, heightShare?, boxMargin?)`. Today's four-argument calls are unchanged.

- [ ] **Step 1: Write the failing tests.**
  - In `walk-pose.test.mjs`: `contextRegion keeps the box and one box height above and below when boxMargin is 1`.
    `contextRegion([0, 0, 1920, 1080], [800, 500, 200, 40], 0.1, 0.05, 1)` deepEquals `[800, 460, 200, 120]`. With
    `boxMargin` 0, the result is `[800, 493, 200, 54]`, today's.
  - In `walk-frames.test.mjs`, for `const STUDIO = 'gate-walk-studio.json'`:
    - `gate-walk-studio.json: no word is cut by a frame edge at any film frame of any push hold or rest` uses
      `noWordCut(STUDIO, false, 4)`:
      - the holds are the pushes on tab, search, hover and add (each a real move, none `noRoom`), plus the whole rests;
      - first assert that the planned stops hold 4 step stops with `noRoom` false;
      - `ADDED_TEXT` joins the checked text from `addAct + 0.5`, as in the keynote block. The card may be wholly out of
        frame during the add push, but never cut.
    - `gate-walk-studio.json: the open step plays whole, and the camera is at zoom 1 before the first push and after the last pull-back`.
    - `gate-walk-studio.json: the review finds no stop and no leave finding on the studio tour`. Call `walkReview(tour.shot, …)`
      with the review ctx built from `tour.ctx` as `helpers/walk.mjs:56-59` builds it. No finding matches
      `/no room to move|cannot land|leaves the frame/`. `leaveFindings` samples from `step.start`, and a stretched push lands
      as late as `act`, so this test checks that the two agree.
- [ ] **Step 2: Run, expect FAIL**: there is no region margin, and the gate file is missing.
  Run: `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-pose.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-frames.test.mjs`
- [ ] **Step 3: Implement**, then write the gate film and regenerate the fixture.
- [ ] **Step 4: Run, expect PASS.** If a slice test stays red, tune only studio's `kinds.walk.context`, `pushPad` and
  `snap`:
  - Never edit `PAGE_TEXT`, `ADDED_CARD` or the test.
  - Name the final values in the commit body and in `walk.md`.
  - If no single set of values passes all four holds, stop and report it to the orchestrator. It is a spec-level question
    (the bar is "the rule must pass on the fixture's gate films").

  The walk-take is 960x540 at 3x. In bleed its native cap is 1.5x, and a 1.5x push shows 360 page px of height, which crosses
  the card text at y 288 to 386. Expect the fit to land between 1.29x and 1.40x for a push near the top. The add push sits
  beside the card the click brings (`ADDED_TEXT`, x 732 to 874): its window must end either left of 732 or right of 874.
  Run it together with every test that reads the examples folder (`exampleFiles` and `readdirSync` hits in `test/v2`):
  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-pose.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-frames.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/narration-shift.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/timing.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/review-outline.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-studio-camera.test.mjs`
- [ ] **Step 5: Commit (orchestrator):** `feat: studio push keeps its box and a box height round it; studio gate film`, with the
  trailer. If tuned, the body names the final context values.

---

### Task 6: Cursor on a curve, sized for zoom

**Files:**
- Modify: `engine/kinds/walk-cursor.mjs`:
  - `SIZE_SHARE` (:21) becomes the default of `cursor.size`;
  - `pathOf` (:104-114) takes `{ arc, arcPx }` and uses `arcPoint` on travel legs when `arc` is set;
  - `cursorNode` (:169-175) takes the scale track from `scaleTrack`;
  - `cursorNodes` (:206-215) reads `kinds.walk.cursor`.
- Docs: `references/walk.md` "Cursor and lift" (:113-), a studio paragraph.
- Test: `test/v2/walk-cursor.test.mjs` gains tests. Its existing four stay unedited.

**Interfaces:**
- Consumes: `kinds.walk.cursor` `{ size?, arc?, arcMax?, sizePower? }` (Task 2) and the studio camera (Task 4).
- Produces: `export function arcPoint(a, b, k, arc, maxPx) -> [x, y]`. Today's quadratic `bowOf` stays for every look
  without `cursor.arc`.
- Produces: `scaleTrack(times, targets, cam, power) -> Track`, the dip times `cam(t).zoom ** power` at every key time.
  Without `power`, it is today's `dipTrack(targets)`.

The arc, from the spike (`.scratch/spike/director.html:116-127`). `k` is the eased progress of the leg (`GLIDE_EASE`):

```js
export function arcPoint(a, b, k, arc, maxPx) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const d = Math.hypot(dx, dy);
  if (d < EPSILON) return [b[0], b[1]];
  const bow = Math.sin(Math.PI * k) * Math.min(maxPx, d * arc);
  return [a[0] + dx * k - (dy / d) * bow, a[1] + dy * k + (dx / d) * bow];
}
```

`arcPx = cursor.arcMax * geo.image[2] / geo.viewport.width`, which converts 60 page px to drawn px. A move off a clicked
label (`withParking`) stays straight. The pointer positions stay the take's own: only the path between them bows.

- [ ] **Step 1: Write the failing tests** in `walk-cursor.test.mjs`:
  - `arcPoint bows sideways by sin(pi k): none at the ends, 14% of the distance at the middle`. Assert that
    `arcPoint([0, 0], [100, 0], 0.5, 0.14, 60)` is `[50, 14]`, that `k` 0 gives `[0, 0]` and that `k` 1 gives `[100, 0]`.
  - `the bow is at most 60 page px`. Assert that `arcPoint([0, 0], [1000, 0], 0.5, 0.14, 60)` is `[500, 60]`.
  - `studio cursor sits on the take's pointer at every act`. Expand the committed take in studio. For each step with a
    pointer, `sample(cursor.tracks.x, act)` and `sample(cursor.tracks.y, act)` equal
    `pointThroughCamera(geo.mapPoint(pointer), cam(act), canvas)` within 0.5 px.
  - `studio cursor is 3% of the canvas high at zoom 1 and scales with zoom to the power 0.55`. The arrow's path height is
    `0.03 * canvas.h` within 0.02. At a push landing `t` away from any act, the scale is `cam(t).zoom ** 0.55` within 1e-3.
    Take `t` from `walkSetup(shot, out.ctx).plan.steps[i].cam.land`, since `out.plan` carries no camera.
  - `keynote keeps today's cursor: 5% high, scale never above 1`.
- [ ] **Step 2: Run, expect FAIL.**
  Run: `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-cursor.test.mjs`
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS**, with `walk-overlay.test.mjs` and the gate block of `walk-frames.test.mjs` unedited:
  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-cursor.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-overlay.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-frames.test.mjs`
- [ ] **Step 5: Commit (orchestrator):** `feat: studio cursor travels on a gentle arc and scales with zoom`, with the trailer.

---

### Task 7: Phase 1 gate (orchestrator, attended)

Not dispatched to an implementer. The render and the full suite are browser runs, and only one may run at a time.

- [ ] **Step 1: Fresh base.** Run `git fetch origin`. Note how far ahead of and behind `origin/main` the branch is.
- [ ] **Step 2: Full make-motion suite, once, serially, in the background.** Run `pgrep -fl chrome-headless-shell` first,
  and start only when it prints nothing. Then run
  `npm --prefix <repo>/plugins/portable-artifacts/skills/make-motion run test:serial`.
  Expected: everything passes but known `todo`s. A red test outside the studio files means keynote or desk moved: stop and
  fix it.
- [ ] **Step 3: Render the gate film**, after the suite is done and `pgrep` is empty:
  `node <repo>/plugins/portable-artifacts/skills/make-motion/scripts/make.mjs <repo>/plugins/portable-artifacts/skills/make-motion/references/examples/v2/gate-walk-studio.json --out <repo>/.scratch/studio-p1/gate-walk-studio.mp4`
  - Run `doctor --for voiceover` first. If the voice model is not installed, ask the owner once before the download (about
    300 MB).
  - Render a silent copy as well: `.scratch/studio-p1/gate-walk-studio-silent.json`, the same film with no `voice`.
  - Read the report's findings. View the sheets: the fixture take is invented, so viewing them is allowed.
- [ ] **Step 4: Side-by-side for the owner.** Use ffmpeg `hstack` on the gate film and `.scratch/spike/directed.mp4`, both
  scaled to 960x540, written to `.scratch/studio-p1/side-by-side.mp4`. One plain command.
- [ ] **Step 5: Review.** Dispatch one fresh reviewer (Opus, `effort: medium`, report only) on the phase 1 commits
  (`git diff origin/main...HEAD`). Use the finding-stage sentence from `rules/ecc/common/code-review.md` verbatim. Fix every
  CRITICAL and HIGH finding in one round (Sonnet, `effort: high`), each with a test that failed first. List MEDIUM and LOW
  findings as known limits.
- [ ] **Step 6: Run what CI runs for the other areas, then push.** Each is one plain command:
  - `node <repo>/plugins/portable-artifacts/bin/sync-shared.mjs --check`;
  - `node --test "<repo>/plugins/portable-artifacts/shared/test/*.test.mjs"`;
  - the bin tests, `node --test "<repo>/plugins/portable-artifacts/bin/test/*.test.mjs"`, which need make-motion's `npm ci`;
  - `python3 -m pytest <repo>/tests/pytest`.

  All green, then `git push -u origin feat/make-demo-studio`. `plugin-version-guard` is red until phase 3's bump, which is
  expected; there is no PR before then.
- [ ] **Step 7: The owner watches** the voiced film, the silent film and the side-by-side, and says yes or names what to
  change. Changes go back to the owning task with a failing test first where a test can catch them.
- [ ] **Step 8: On the owner's yes, unpark walk in studio.** Remove `experimental: true` from `studio.kinds.walk`. Set
  `parked: {}` in `studio-look.test.mjs`. Run that test, `walk-studio-camera.test.mjs`, `walk-kind.test.mjs` and
  `kinds-parked.test.mjs`. `walk-kind.test.mjs:26-29` must still pass: `listedKinds()` reads listed looks only, and studio
  is hidden. Commit
  `feat: unpark walk in studio after the phase 1 gate`, with the trailer, and push. The look itself stays
  `experimental: true`; when it comes off is an owner decision for phase 3.

**Phase 1 is done when:**
- every task's tests pass, and the existing walk, look and timeline tests pass unedited, but for the list edits named in
  Task 2 and the fixture regeneration in Task 5;
- the gate film renders with no finding about cut text;
- the reviewer leaves no open CRITICAL or HIGH finding;
- the owner has said yes to the gate film, and walk is unparked in studio.

---

### Task 8: Hand-off into phase 2 (orchestrator)

- [ ] **Step 1: Write the hand-off.** The file is `docs/superpowers/plans/<date>-make-demo-studio-handoff-p2.md`. Its shape
  is `2026-11-28-make-demo-handoff-p6.md`:
  - a status table (branch `feat/make-demo-studio`, phase 1 accepted on `<date>`, next phase 2);
  - the test counts run, with commands and the commit;
  - ahead and behind against `origin/main`;
  - "Every phase works like this";
  - "Rules that are easy to break". Carry: never view signed-in frames, the trailer, one browser, goldens, the
    `docs/superpowers` path rule, no version bump before phase 3, and the SKILL.md budgets from
    `bin/test/skill-budget.test.mjs` as measured that day;
  - "What exists": the phase 1 files and the final studio data values;
  - "Phase 1 findings that reach phase 2", including any context values tuned in Task 5;
  - the phase 2 outline from the index plan;
  - "Left on this machine" (`.scratch/studio-p1/`);
  - a starter prompt.

  Write machine paths as `<repo>` and `<scratchpad>`.
- [ ] **Step 2: Starter prompt** (in the hand-off, fenced):
  ```
  Continue make-demo studio at phase 2 (spotlight, chapter cards, sound), on branch feat/make-demo-studio in the
  make-demo worktree. Read first: docs/superpowers/plans/<date>-make-demo-studio-handoff-p2.md, then
  docs/superpowers/specs/2026-12-04-make-demo-studio-design.md (sections 5 to 7 and the Builder check), then
  docs/superpowers/plans/2026-12-04-make-demo-studio.md (phase 2 outline, Global Constraints, Review Focus).
  Check the branch is clean, up to date with its remote, and how far it is behind origin/main. Write the detailed
  phase 2 plan with superpowers:writing-plans from the phase 1 code as it stands; ask me in one batch only what changes
  what gets built; wait for my yes. Then build test first (Sonnet, effort high, one task at a time), one Opus reviewer
  at the gate, render the phase 2 gate film for me, and on my yes write the phase 3 hand-off and starter prompt, commit,
  push, and stop.
  ```
- [ ] **Step 3: Commit (orchestrator):** `docs: make-demo studio hand-off into phase 2`, with the trailer. Push, then give the
  owner the starter prompt and stop.
