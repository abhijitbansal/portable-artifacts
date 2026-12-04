# make-demo studio, phase 3: motion blur, studio drafting, 16:9 studio promo, release — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the studio walkthrough. Walk camera moves get motion blur. Takes are captured at 1440x810. `film.mjs` drafts studio films with chapter cards and voice by default. `film.mjs --promo --format 16:9` drafts a voiced studio promo of short walk excerpts. Then the docs, the Fernlane fixture re-record, the gallery rebuild, release 2.7.0 and the PR.

**Architecture:** Motion blur is decided in the pure graph. `buildFilm` gains `blurAt(t)`, which returns the sub-frame times or null. The page averages those sub-frames with the accumulator that smear cuts already use. The make-demo drafting changes are pure functions in `film-draft.mjs` and `promo-draft.mjs`. keynote and desk drafts stay byte-identical. The CLI and its tests change only where the default look moves. The fixture, gallery, release, gate and PR are orchestrator-attended.

**Tech Stack:** Node 20 ESM, `node:test`, the make-motion v2 engine (pure, DOM-free graph and kinds), make-demo's Playwright take (orchestrator only), ffmpeg (the plate loop). No new dependency.

**Spec:** `<repo>/docs/superpowers/specs/2026-12-04-make-demo-studio-design.md` (§8 onward, Phases, Verification, Builder check).
**Index plan:** `<repo>/docs/superpowers/plans/2026-12-04-make-demo-studio.md` (phase 3 outline, Global Constraints, release sync).
**Hand-off:** `<repo>/docs/superpowers/plans/2026-12-04-make-demo-studio-handoff-p3.md`.
**Path conventions:** `<repo>` is the make-demo worktree, `<mm>` is `<repo>/plugins/portable-artifacts/skills/make-motion`, `<md>` is `<repo>/plugins/portable-artifacts/skills/make-demo`, and `<scratchpad>` is the session scratchpad. Commands in this plan use these placeholders. Dispatch prompts replace them with literal absolute paths.

## Global Constraints

- No new dependency, in either skill.
- keynote, desk and the 9:16 promo must not move. A demo.json that names `keynote` or `desk` drafts the same film and promo as at `e8e5017`. Goldens change only for an intended visual change, stated in the commit.
- `studio` stays `experimental: true` (owner decision under the continuous-run order). Every studio draft carries the note that says so, and make-motion prints its experimental info line at render (`scripts/v2/run.mjs:589-592`).
- Motion blur: `motionBlur: { subframes: 4, minSpeed }`. A frame whose walk camera moves faster than `minSpeed` is captured as 4 sub-frames over half a frame (180° shutter, `SMEAR_SHUTTER = 0.5`) and averaged. Other frames are captured once. Only `studio` sets it.
- Capture: the default take viewport is 1440x810 at 3x (4320x2430 stored). `demo.json viewport` overrides it. The 3 GB cap is unchanged. make-motion's example take (`<mm>/references/examples/v2/walk-take`) stays 960x540.
- Voiceover: voice is on by default. `doctor --for voiceover` runs before the first voiced film and asks once. A film with `voice` removed stays valid. A narrated recording stays refused for walk.
- The 16:9 studio promo: a hook statement, then one short directed walk excerpt per use case (at most 2 steps each, push-ins and a spotlight, beat-cut to the bed). Excerpts are separated by a chapter-card line, and the closing card ends it. Length about 15 to 25 s, voiced by default. At most 2 use cases (`PROMO_USES_MAX`).
- SKILL.md budgets (`<repo>/plugins/portable-artifacts/bin/test/skill-budget.test.mjs`): make-motion is at 22,043 of 22,400 bytes and 126 of 129 lines; make-demo is at 16,005 of 16,500 bytes and 110 of 111 lines.
- The samples are studio-only. Notices rows never start with a bare backticked name (`cuts-notices.test.mjs:24`). A new file under `engine/kinds/` needs a `KIND_FILES` owner. No task here adds one.
- One headless browser at a time. Browser suites, renders and the fixture take run only in orchestrator steps, each after `pgrep -fl chrome-headless-shell` shows nothing. Never open a signed-in take's frames. The Fernlane take is a fixture, not signed in, so its frames may be viewed.
- Implementers never commit. The orchestrator commits each task with exactly this trailer and no `Claude-Session:` line: `Co-Authored-By: Claude <noreply@anthropic.com>`.
- In `docs/superpowers` and the gallery READMEs, machine paths are `<repo>` and `<scratchpad>`.
- Version: one bump, 2.6.1 to 2.7.0, in Task 8 only. `plugin-version-guard` stays red until then.

## Review Focus

1. **A frame at a cut window, a shot edge or the first frame of a move.** Three cases:
   - A frame inside a cut window, or one whose sub-frames would cross the shot's start or end, is drawn sharp, never blended with the next shot.
   - A blurred frame never shares a held-frame key with a sharp neighbour, so the worker split cannot copy it sharp.
   Tests: Task 1, `motion-blur.test.mjs` "no blur inside a cut window; every sub-frame inside its shot" and "a blurred frame's camera differs from the frame before it".
2. **A demo.json that names keynote or desk.** The film, the 9:16 promo and the 16:9 promo come out exactly as before (window frame, title, lift, stills). Tests: Task 3, "a demo.json naming keynote or desk drafts the film as before"; Task 4, "a 16:9 promo with look keynote or desk keeps the stills form".
3. **studio, defaulted or named, reaching a stills film.** strictKinds refuses `screen` and `free`, so the 9:16 promo and the recap must use keynote, or desk when named. Test: Task 4, "a 9:16 promo of a studio demo uses keynote and says so".
4. **A use case with no boxed step in the studio promo.** It is left out with a note. A promo with no excerpt at all is refused with `NO_STEPS`, never written empty. Test: Task 4, "a use case with no boxed step is left out of the studio promo; none at all is refused".
5. **A demo.json viewport.** It still wins over 1440x810, for the take and for scout. Test: Task 2, "demo.json viewport wins over the default".

---

## File map

| File | Task | Change |
|---|---|---|
| `<mm>/engine/graph/motion-blur.mjs` | 1 | new, pure: `subframeTimes`, `cameraSpeed`, `MOTION_BLUR_KEYS` |
| `<mm>/engine/graph/film.mjs` | 1 | `expandOne` carries `blurs`; `buildFilm` returns `blurAt(t)` |
| `<mm>/engine/kinds/walk.mjs` | 1 | registration `blursCamera: true` |
| `<mm>/engine/looks/studio.mjs` | 1 | `motionBlur: { subframes: 4, minSpeed: 120 }` |
| `<mm>/engine/looks/index.mjs` | 1 | `motionBlurErrors` in `validateLook`; typedef line |
| `<mm>/engine/page/stage.mjs` | 1 | blurred draw; `__seek` prepares the sub-frame states; `draw` option `blur` |
| `<mm>/engine/page/clip-frames.mjs` | 1 | `prepare(state, more = [])` keeps the union |
| `<mm>/test/v2/motion-blur.test.mjs` | 1 | new |
| `<mm>/test/v2/walk-blur-browser.test.mjs` | 1 | new, orchestrator-run |
| `<mm>/test/v2/helpers/walk-gate.mjs` | 1 | export `loadGateFilm(file, edit)` (today's `loadEdited`) |
| `<md>/scripts/lib/viewport.mjs` | 2 | new, pure: `DEFAULT_VIEWPORT`, `viewportOf` |
| `<md>/scripts/lib/take-run.mjs:52,272` | 2 | use `viewportOf` |
| `<md>/scripts/lib/scout-run.mjs:24,93` | 2 | use `viewportOf` |
| `<md>/test/viewport.test.mjs` | 2 | new |
| `<md>/scripts/lib/schema.mjs:16-17` | 3 | `LOOKS` gains `studio`; `FILM_LOOK`, `stillsLook` |
| `<md>/scripts/lib/film-draft.mjs` | 3 | studio form |
| `<md>/test/film-draft.test.mjs` | 3 | new tests; named edits |
| `<md>/test/film-studio-outline.test.mjs` | 3, 4 | new: make-motion `--outline` on the drafts over make-motion's `walk-take` (no browser) |
| `<md>/test/film-command.test.mjs` | 3, 4 | named edits (browser: orchestrator-run) |
| `<md>/test/spec.test.mjs:232` | 3 | the look loop gains `studio` |
| `<md>/scripts/lib/promo-draft.mjs` | 4 | studio 16:9 form; `stillsLook` for stills |
| `<md>/scripts/film.mjs` | 4 | prints `use <id>: n steps` for the studio promo too (unchanged format) |
| `<md>/test/promo-draft.test.mjs` | 4 | new tests; named edit at :69-73 |
| `<mm>/engine/kinds/walk-review.mjs:32` | 5 | advice says "spot" where the look has no lift |
| `<mm>/test/v2/walk-studio-review.test.mjs` | 5 | new |
| `<mm>/SKILL.md`, `references/schema.md`, `references/walk.md` | 1, 5 | docs |
| `<md>/SKILL.md`, `references/walkthrough.md`, `promo.md`, `limits.md`, `schema.md` | 6 | docs |
| `<repo>/docs/showcase/portable-artifacts/gallery/demo-walkthrough/*`, `demo-promo-studio/*` (new), `demo-guide/*`, `demo-promo/README.md` | 7 | rebuild, new output, rebuild, wording |
| `<repo>/docs/gallery.html`, `docs/index.html`, `docs/media/demo-loop.mp4`, `demo-poster.jpg`, `media/thumbs/demo-promo-studio.jpg`, `media/thumbs/demo-walkthrough.jpg` | 7 | register, plate |
| `<repo>/tests/pytest/test_portable_artifacts_page.py:338` | 7 | `DEMO_GALLERY` gains `demo-promo-studio` |
| `plugin.json`, `CHANGELOG.md`, `README.md`, `USAGE.md`, `docs/index.html` | 8 | release 2.7.0 |

**Parallel runs.** Task 1 (make-motion) and Task 2 (make-demo take and scout) touch disjoint files, so they may run together. Task 3, then Task 4, run serially after Task 2: they share `schema.mjs`, `film-command.test.mjs` and `film-studio-outline.test.mjs`. Task 5 runs after Task 1, because both edit make-motion `SKILL.md` and `schema.md`; it may run beside Task 3 or 4. Task 6 comes after Tasks 2 to 4. Tasks 7 to 10 run serially.

---

### Task 1: Motion blur on walk camera moves (make-motion)

**Files:**
- Create: `<mm>/engine/graph/motion-blur.mjs`, `<mm>/test/v2/motion-blur.test.mjs`, `<mm>/test/v2/walk-blur-browser.test.mjs`
- Modify: `<mm>/engine/graph/film.mjs:295-325` (`expandOne`) and `:362-438` (`buildFilm`, its return at `:424-437`); `<mm>/engine/kinds/walk.mjs:225-235` (registration); `<mm>/engine/looks/studio.mjs:22-24`; `<mm>/engine/looks/index.mjs:40-110` (typedef) and `:467-492` (`validateLook`); `<mm>/engine/page/stage.mjs:246-309`; `<mm>/engine/page/clip-frames.mjs:47-63`; `<mm>/test/v2/helpers/walk-gate.mjs:36-47`
- Docs: `<mm>/references/schema.md` (a `motionBlur` row in the look-data table near `:147`); `<mm>/references/walk.md` (a "Motion blur" paragraph under "Stops", `:94-132`)

**Interfaces:**
- Produces, `engine/graph/motion-blur.mjs` (pure, imports `SMEAR_SHUTTER` from `engine/cuts/smear.mjs` and `pointThroughCamera` from `engine/graph/camera.mjs`):
  - `subframeTimes(t: number, fps: number, subframes: number) -> number[]`, where entry k is `t + ((k + 0.5) / subframes - 0.5) * SMEAR_SHUTTER / fps`.
  - `cameraSpeed(cam: (local: number) => CamState, local: number, fps: number, canvas: { w, h }) -> number`. The largest displacement of the 4 canvas corners through `pointThroughCamera` between `cam(local - 0.5 / fps)` and `cam(local + 0.5 / fps)`, times `fps * 1080 / canvas.h`. Unit: canvas px per second at 1080p, so it does not depend on fps or format. The window is centred, so the speed covers the shutter in both directions: a frame at the start of a move is measured from both sides.
  - `MOTION_BLUR_KEYS = ['subframes', 'minSpeed']`.
- Produces, look data: top-level `motionBlur?: { subframes: integer 2..8, minSpeed: number > 0 }`. Only studio sets it, to `{ subframes: 4, minSpeed: 120 }` (120 px/s is 4 px per frame at 30 fps). `validateLook` throws `look "<name>": motionBlur.subframes must be a whole number from 2 to 8, got <v>`, `look "<name>": motionBlur.minSpeed must be a number above 0, got <v>`, or `look "<name>": motionBlur.<key> is not a field; it takes subframes, minSpeed`.
- Produces, kind registration: `blursCamera: true` on walk. `expandOne` adds `blurs: kind.blursCamera === true` to each shot record.
- Produces, `buildFilm(...).blurAt(t: number) -> number[] | null`. It returns film-second sub-frame times, or null when any of these holds:
  - the look has no `motionBlur`;
  - `t` is inside a cut window (frameAt's `windowOf` is non-null, the opening window included);
  - the shot at `t` has `blurs !== true`;
  - any sub-frame time falls outside `[shot.start, shot.start + shot.duration)`;
  - `cameraSpeed(shot.cam, t - shot.start, timeline.fps, canvas) <= minSpeed`.
- Produces, page: `draw(i, { captions, overlays, progress, blur = true })`.
  - When `blur` and `built.blurAt(i / fps)` is non-null, take the sub-frame states as `times.map(built.frameAt)`, with the captions filter applied to each as to the main state.
  - Then `resetContext(ctx)`, `ctx.drawImage(accumulator.mean((layer, k) => drawShot(layer, { ...subs[k], t: times[k] }), times.length), 0, 0)`, then the overlays at `t`.
  - The main `frameState(i)` stays the unblurred state, so `__snapshot`, `sampleAt` and `stateKeyOf` are unchanged.
  - `frameKeys` (`stage.mjs:92`) gets `blurred: (i) => built.blurAt(i / fps) !== null`. `drawKey(i)` appends `|blur${i}` to a blurred frame's key, so no blurred frame is held as a copy of a neighbour (`render.mjs:128`, `workers.mjs:41`).
  - The async clip `__seek` calls `clipFrames.prepare(frameState(i), subStates)`.
  - `prepare(state, more = [])` loads and keeps, from eviction, the union of the frames that `state` and every state in `more` show.
- Produces, test helper: `loadGateFilm(file, edit) -> { film, prepared, timeline }`, today's `loadEdited`, exported. `gateTour` keeps calling it.

- [ ] **Step 1: Write the failing tests** in `<mm>/test/v2/motion-blur.test.mjs`:
  - `subframeTimes(1, 30, 4)` deep-equals, within 1e-12, `[1 - 3/480, 1 - 1/480, 1 + 1/480, 1 + 3/480]`.
  - `cameraSpeed` with a still camera is `0`.
  - A pan of 10 px per frame on `{ w: 1920, h: 1080 }` at fps 30 is `300`.
  - A pan of 20 px per frame on `{ w: 3840, h: 2160 }` is `300`.
  - A zoom from 1 to 1.01 over one frame on 1920x1080 is about `330.44` (within 0.1). Build camera states with every field `checkCam` (`engine/graph/camera.mjs`) requires.
  - Test "the studio gate film blurs only walk camera moves". Build `buildFilm({ film, timeline, measure, canvas: canvasOf('16:9'), prepared })` from `loadFilm(path.join(EXAMPLES_DIR, 'gate-walk-studio.json'))`, then walk every frame i with `blurAt(i / fps)`. Expect:
    - every non-null frame lies in the `tour` shot;
    - at least 1 non-null frame;
    - none in the `open` chapter card or the `close` card;
    - none in the tour's first 0.5 s (the establish hold).
  - Test "no blur in a look without motionBlur": `gate-walk-keynote.json` gives 0 non-null frames. Also `validateLook` accepts every registered look, and only studio has `motionBlur`.
  - Test "no blur inside a cut window; every sub-frame inside its shot":
    - `loadGateFilm('gate-walk-studio.json', (s) => ({ ...s, cut: 'slide' }))` gives null for every frame inside the slide's window;
    - in both films, every returned time t satisfies `shot.start <= t < shot.start + shot.duration` for the shot at that frame.
  - Test "a blurred frame's camera differs from the frame before it": for every non-null frame i of the gate film, `built.frameAt(i / fps)` and `built.frameAt((i - 1) / fps)` give different `stateKeyOf` values. Import `stateKeyOf` from where `stage.mjs` imports it. If it is page-only, compare the tour camera `shot.cam` at the two local times instead.
  - Test "motionBlur is checked": `validateLook({ ...studio, name: 'x', motionBlur: { subframes: 1, minSpeed: 120 } })` throws the subframes message; `{ subframes: 4, minSpeed: 0 }` throws the minSpeed message; `{ subframes: 4, minSpeed: 120, extra: 1 }` throws the not-a-field message.
  - Test "make-motion's example take stays 960x540": `JSON.parse(readFileSync(path.join(EXAMPLES_DIR, 'walk-take', 'take.json'))).viewport` deep-equals `{ width: 960, height: 540 }`.

- [ ] **Step 2: Run it and see it fail**
  Run: `node --test <mm>/test/v2/motion-blur.test.mjs`
  Expected: FAIL, because `engine/graph/motion-blur.mjs` does not exist.

- [ ] **Step 3: Implement** the Interfaces above.
  - `motion-blur.mjs` first, then `blurAt` in `buildFilm` (reuse the `shotIndexAt` and `windowOf` that `frameAt` uses).
  - Then the walk flag, the studio data, `motionBlurErrors`, and `loadGateFilm`.
  - Then the page: `stage.mjs` and `clip-frames.mjs`.
  - Add one line to the Look typedef in `index.mjs` for `motionBlur`.

- [ ] **Step 4: Write the browser test** `<mm>/test/v2/walk-blur-browser.test.mjs`. Follow `walk-browser.test.mjs` (openSession, `__seek`, its pixel read).
  - Open the studio gate film.
  - Pick the first frame i whose `blurAt` is non-null (computed in Node as in Step 1), and the tour's first frame j.
  - Assert: the mean absolute channel difference between `__seek(i)` and `__seek(i, { blur: false })` is above `0.5`.
  - Assert: the same difference at j is exactly `0`.
  - The implementer writes this file but does not run it.

- [ ] **Step 5: Run the node tests and the neighbours**
  Run: `node --test <mm>/test/v2/motion-blur.test.mjs <mm>/test/v2/look-contract.test.mjs <mm>/test/v2/studio-look.test.mjs <mm>/test/v2/purity.test.mjs <mm>/test/v2/graph.test.mjs <mm>/test/v2/walk-studio-camera.test.mjs <mm>/test/v2/walk-frames.test.mjs <mm>/test/v2/prepare.test.mjs <mm>/test/v2/clip-frames-cache.test.mjs <mm>/test/v2/cuts-smear.test.mjs`
  Expected: PASS, 0 fail.

- [ ] **Step 6: Docs.**
  - `references/schema.md`: one look-data row, `motionBlur`: `{ "subframes", "minSpeed" }`. A frame whose walk camera moves faster than `minSpeed` canvas px per second (at 1080p) is the mean of `subframes` sub-frames over half a frame; studio sets `{ 4, 120 }`.
  - `references/walk.md`: one paragraph saying the same. It also notes that a blurred frame costs about 4x, and that the first and last frame of a walk shot and every cut window stay sharp.

- [ ] **Step 7 (orchestrator): browser test.** Run `pgrep -fl chrome-headless-shell` and expect no output. Then run `node --test --test-concurrency=1 <mm>/test/v2/walk-blur-browser.test.mjs <mm>/test/v2/walk-browser.test.mjs <mm>/test/v2/cuts-smear-browser.test.mjs <mm>/test/v2/held-frames-browser.test.mjs <mm>/test/v2/clips-browser.test.mjs`. Expected: PASS.

- [ ] **Step 8 (orchestrator): commit** the files above with `feat(make-motion): motion blur on studio walk camera moves`, ending with the trailer.

---

### Task 2: Capture at 1440x810 by default (make-demo)

**Files:**
- Create: `<md>/scripts/lib/viewport.mjs`, `<md>/test/viewport.test.mjs`
- Modify: `<md>/scripts/lib/take-run.mjs:52` (delete the local constant) and `:272`; `<md>/scripts/lib/scout-run.mjs:24` (delete the local constant) and `:93`

**Interfaces:**
- Produces: `DEFAULT_VIEWPORT = Object.freeze({ width: 1440, height: 810 })` and `viewportOf(spec) -> { width, height }`, which returns `spec.viewport ?? DEFAULT_VIEWPORT`.
- Scout moves with the take, so the plan's control names and boxes come from the layout the take films. `signin-check.mjs:10` (the session proof, pinned by `signin-check.test.mjs:30`) and `mark-shots.mjs:17` (drawing) stay at 1280x720.
- `schema.mjs:12` `LIMITS.defaultViewport` is unused before and after. Flag it in the report; do not touch it.

- [ ] **Step 1: Write the failing test** `<md>/test/viewport.test.mjs`:
  - "the default take viewport is 1440 by 810": `viewportOf({})` deep-equals `{ width: 1440, height: 810 }`, and `Object.isFrozen(DEFAULT_VIEWPORT)`.
  - "demo.json viewport wins over the default": `viewportOf({ viewport: { width: 960, height: 540 } })` deep-equals `{ width: 960, height: 540 }`.
  - "take and scout read the one default": the sources of `take-run.mjs` and `scout-run.mjs` contain `viewportOf(` and no `width: 1280`.
- [ ] **Step 2: Run it and see it fail.** Run: `node --test <md>/test/viewport.test.mjs`. Expected: FAIL, because the module does not exist.
- [ ] **Step 3: Implement** the module and the two call sites.
- [ ] **Step 4: Run it and the non-browser neighbours.** Run: `node --test <md>/test/viewport.test.mjs <md>/test/take-download.test.mjs <md>/test/scout-fixes.test.mjs <md>/test/signin-check.test.mjs <md>/test/spec.test.mjs <md>/test/plan-rows.test.mjs <md>/test/mark-shots.test.mjs`. Expected: PASS.
- [ ] **Step 5 (orchestrator): browser tests.** Run `pgrep -fl chrome-headless-shell`, then `node --test --test-concurrency=1 <md>/test/scout-browser.test.mjs <md>/test/take-run-browser.test.mjs <md>/test/scout-command.test.mjs`. Expected: PASS. `mark-shots.mjs` draws on its own 1280x720 page from the plan's boxes. Check in `<md>/test/mark-shots.test.mjs` that the marks scale from the scout picture's own size, not a fixed 1280. If they use a fixed 1280, stop: that is a bug for the 1440 scout and needs its own failing test.
- [ ] **Step 6 (orchestrator): commit** with `feat(make-demo): capture takes at 1440x810 by default`, ending with the trailer.

---

### Task 3: Studio film drafting (make-demo)

**Files:**
- Modify: `<md>/scripts/lib/schema.mjs:16-17`; `<md>/scripts/lib/film-draft.mjs:7,18-21,48-60,79-118`
- Create: `<md>/test/film-studio-outline.test.mjs`
- Test edits: `<md>/test/film-draft.test.mjs`; `<md>/test/spec.test.mjs:232`; `<md>/test/film-command.test.mjs:71-86,105-117` (browser: the orchestrator runs it)

**Interfaces:**
- Consumes: make-motion's `studio` (Task 1 not required) and its walk rules: in studio, `lift` is refused (`walk.mjs:145-147`), `stops` follow the steps' order (`:128-143`), and `spot` is allowed.
- Produces, `schema.mjs`:
  - `LOOKS = ['keynote', 'desk', 'studio']`;
  - `DEFAULT_LOOK = 'keynote'`, unchanged (recording draft, recap, stills);
  - `FILM_LOOK = 'studio'`;
  - `stillsLook(spec) -> 'keynote' | 'desk'`, which returns `spec.look === 'desk' ? 'desk' : 'keynote'`;
  - `STUDIO_NOTE = 'look "studio" is experimental: it renders, but it is not one of the listed looks and may change'`.
- Produces, `draftFilm`: the look is `spec.look ?? FILM_LOOK`. When the look is `studio`:
  - root: `{ version: 2, mode: 'pro', look: 'studio', format: '16:9', accent?, cut: 'cut', captions: true, sound: 'on', voice: { name: 'af_heart' }, music: { bed: 'drift' }, shots }`;
  - before the first walk shot of each use case: `{ id: 'ch-<useCase.id>', show: 'statement', say: sayable(useCase.title) }`;
  - walk shots: `{ id, show: 'walk', src, frame: 'bleed', say, steps, spot? }`, with no `title`, no `lift`, no `stops` and no `cut` (the root `cut` makes every seam a hard cut, which also plays the open whoosh into each chapter card);
  - `spot: [{ step }]` goes on the step `liftOf(steps)` picks, the same rule that places today's lift;
  - `notes` gains `STUDIO_NOTE`.
- Unchanged: keynote and desk follow today's path to the byte. A chunked use case (`uc-a-2`) gets no second chapter card.

- [ ] **Step 1: Write the failing tests** in `<md>/test/film-draft.test.mjs`. A spec with no `look` now drafts studio.
  - "with no look the film is studio: chapter card before each use case, bleed walk shots, voice, captions, sound on, one hard cut". Check:
    - `draft(FULL).film.shots.map((s) => s.id)` deep-equals `['hook', 'fact-1', 'ch-a', 'uc-a', 'ch-b', 'uc-b', 'close']`, with the fact ids as FULL gives them;
    - the root has `look: 'studio'`, `cut: 'cut'`, `captions: true`, `sound: 'on'`, `voice: { name: 'af_heart' }`, `music: { bed: 'drift' }`;
    - no shot has its own `cut`;
    - every walk has `frame: 'bleed'` and no `title`, `lift` or `stops`;
    - `ch-a.say` equals `'Buy a thing.'` and `ch-b.say` equals `'Check the cart.'` (`baseSpec`'s titles, through `sayable`, capitalised and ending in one `.` as `sayLine` ends its sentences);
    - `notes` includes `STUDIO_NOTE`.
  - "the studio spot goes on the step the lift rule picks": `walks(draft(FULL).film)[0].spot` deep-equals `[{ step: 'card' }]`. That step is the last boxed hover, show, type or select of use case a in `STEPS`.
  - "a chunked use case gets one chapter card": with `longUseCase(20)`, the ids start with `ch-a`, `uc-a` and `uc-a-2`, and the count of `ch-` ids equals the number of use cases.
  - "a demo.json naming keynote or desk drafts the film as before". For each look: the root has no `cut`, `captions` or `sound`; walks have `frame: 'window'` and `title`; the lift is as today; no id starts with `ch-`; `notes` lacks `STUDIO_NOTE`.
  - "a chapter card's say is one sentence with no markup": a use case titled `Pay *now*. (2) [x](/y/)` gives `ch.say === 'Pay now 2 x y.'` and `sentences(ch.say) === 1`.
- [ ] **Step 2: One edit keeps every existing test on the old form.** `baseSpec` (`film-draft.test.mjs:23-29`) gains `look: 'keynote'` before `...over`. The existing tests at `:44-269` then draft keynote as before. In `:44` the look assertion stays `keynote`, and in `:59` the "look default" branch still means keynote's own cut. The new studio tests drop the key: `const { look, ...STUDIO_FULL } = FULL`, or `baseSpec({ look: undefined })`. `spec.look ?? FILM_LOOK` reads an undefined look as studio. In `spec.test.mjs:232`, the loop becomes `['keynote', 'desk', 'studio']`.
- [ ] **Step 3: Run them and see them fail.** Run: `node --test <md>/test/film-draft.test.mjs <md>/test/spec.test.mjs`. Expected: the new studio tests FAIL; the edited ones PASS.
- [ ] **Step 4: Implement** `schema.mjs` and `film-draft.mjs` as in Interfaces. Import `sayable` from `say-line.mjs`. Keep the keynote and desk path as it is: branch once in `draftFilm` and in `walkShot`.
- [ ] **Step 5: Write the outline acceptance test** `<md>/test/film-studio-outline.test.mjs`, modelled on `promo-recap.test.mjs:164-187`. No browser.
  - Copy `<mm>/references/examples/v2/walk-take` to `take-3` in a temp folder.
  - Draft over rows and take steps that match that take's step ids (`open`, `tab`, `search`, `hover`, `add`), with `viewport` 960x540.
  - Write the film.
  - `make.mjs <file> --outline --json` exits 0 and `ok` is true.
  - The same film with `voice` deleted exits 0 too.
  - The same film with `lift: [{ step: 'hover' }]` added to the walk shot exits 1 (the check is real).
  - `fs.rmSync` the temp folder in `finally`.
  - Test name: "make-motion accepts the studio draft, with and without voice, and refuses a lift in it (outline only)".
- [ ] **Step 6: Run.** `node --test <md>/test/film-draft.test.mjs <md>/test/film-studio-outline.test.mjs <md>/test/spec.test.mjs <md>/test/promo-draft.test.mjs <md>/test/promo-recap.test.mjs <md>/test/recording-draft.test.mjs`. Expected: PASS.
- [ ] **Step 7: Edit `film-command.test.mjs`.** The implementer edits it and does not run it.
  - `:76` becomes `/shots: 5/`.
  - `:81` ids become `['hook', 'fact-1', 'ch-walk', 'uc-walk', 'close']`.
  - `:83` becomes `film.shots[3]`.
  - `:85` becomes `assert.deepEqual(walk.spot, [{ step: 'hover' }], 'the last step with a box is a click, so the hover gets the spot')` plus `assert.equal(walk.lift, undefined)`.
  - Add `assert.match(r.stdout, /note: look "studio" is experimental/)`.
  - `:113-114`: `shots[0].id` is `'ch-walk'` with no `cut`.
- [ ] **Step 8 (orchestrator): browser test.** `pgrep -fl chrome-headless-shell` shows nothing. Then run `node --test --test-concurrency=1 <md>/test/film-command.test.mjs`. Expected: PASS (the `--promo` tests still pass: 9:16 is unchanged; the 16:9 test changes in Task 4).
- [ ] **Step 9 (orchestrator): commit** with `feat(make-demo): draft studio films with chapter cards and voice by default`, ending with the trailer.

---

### Task 4: The 16:9 studio promo (make-demo)

**Files:**
- Modify: `<md>/scripts/lib/promo-draft.mjs:7,129-157`; `<md>/scripts/film.mjs` (only if the `use <id>: n steps` line or `--json` `uses` needs the new source)
- Test: `<md>/test/promo-draft.test.mjs` (new tests; the named edit at `:69-73`); `<md>/test/film-studio-outline.test.mjs` (one more test); `<md>/test/film-command.test.mjs:216-230` (browser: orchestrator-run)

**Interfaces:**
- Consumes: `FILM_LOOK`, `stillsLook`, `STUDIO_NOTE` (Task 3); `choose`, `problems`, `endShot`, `sayLine`.
- Produces, `draftPromo(..., { format = '9:16', uses })`, which returns `{ film, notes, uses }` as today.
  - **Studio form:** when `format === '16:9'` and `(spec.look ?? FILM_LOOK) === 'studio'`.
    - Use `choose(...)` as today (at most 2 use cases).
    - The excerpt of each chosen use case is `usable.slice(0, 2)`, its first 2 usable boxed steps in take order. `share` and `PROMO_STEPS_MAX` do not apply.
    - Shots:
      - `hook` (statement, `spec.opening.hook`), when there is an opening;
      - for each use case k: when k > 0, a chapter card `{ id: 'ch-<id>', show: 'statement', say: sayable(useCase.title) }`; then `{ id: 'uc-<id>', show: 'walk', src: <take folder>, frame: 'bleed', say: <one sayLine per excerpt step, joined by a space>, steps: [{ id }...], spot: [{ step: <last excerpt step id> }] }`;
      - `close` (`endShot(spec)`), when there is an ending or the rights are third-party.
    - No recap.
    - Root: `{ version: 2, mode: 'pro', look: 'studio', format: '16:9', accent?, cut: 'cut', captions: true, sound: 'on', voice: { name: 'af_heart' }, music: { bed: 'pulse' }, shots }`. A bed follows the cuts, which is the beat-cut.
    - `uses` is `[{ id, steps: excerpt.length }]`.
    - `notes`: `STUDIO_NOTE`; each use case with more usable steps than 2 adds `use case <id>: the studio promo plays its first 2 steps`; the facts note and the hook note as today.
  - **Stills form** (every other case): today's code, with `look = stillsLook(spec)`. Only when `spec.look === 'studio'` at 9:16 does `notes` gain `the 9:16 promo is drawn in keynote: studio draws no stills`. With no look there is no note, because keynote is the 9:16 default.
- `NO_STEPS` and the `uses` refusals are unchanged in both forms.

- [ ] **Step 1: Write the failing tests** in `<md>/test/promo-draft.test.mjs`:
  - "a 16:9 promo with no look is the studio promo: hook, walk excerpts of at most 2 steps with a spot, a chapter card between, the close". With `promo(FULL, {}, { format: '16:9' })`, the ROWS fixture's two use cases give these ids: `['hook', 'uc-a', 'ch-b', 'uc-b', 'close']`. Also:
    - each walk has `steps.length <= 2`, `frame: 'bleed'`, and `spot` on its last step;
    - each walk's `say` has as many sentences as steps (count with make-motion `parseSay`, as `film-draft.test.mjs:12` does);
    - the root has `look: 'studio'`, `cut: 'cut'`, `captions: true`, `sound: 'on'`, `voice`, and `music: { bed: 'pulse' }`;
    - no shot has `show: 'screen'` or `show: 'free'`.
  - "a use case with no boxed step is left out of the studio promo; none at all is refused". A use case whose steps are all `goto` gets the `left out: the take has no step of it with a box on screen` note. A take with no boxed step throws a `Refused` whose message is `NO_STEPS`.
  - "a 16:9 promo with look keynote or desk keeps the stills form": `screen` shots exist, there is no walk, and there is no `voice`. `film.look` equals the named look.
  - "a 9:16 promo of a studio demo uses keynote and says so": `promo(baseSpec({ look: 'studio', ...WITH_ENDING }))` gives `film.look === 'keynote'`, the recap uses keynote's paper, and `notes` includes the 9:16 note. With no look there is no such note.
  - "--uses picks the studio excerpts in that order": `{ format: '16:9', uses: ['b', 'a'] }` gives ids `uc-b`, `ch-a`, `uc-a` in that order.
- [ ] **Step 2: Named edits.** Two tests pass FULL, which has no look, at 16:9; give each `{ ...FULL, look: 'keynote' }` so they keep testing stills:
  - `:66` "no screen shot has a title" (its loop over both formats);
  - `:69` "format 16:9 is kept and grows the part to its own minimum".
  `promo-recap.test.mjs` needs no edit: its 16:9 cases call `recapShot` directly or name keynote and desk (`:164-178`).
- [ ] **Step 3: Run them and see them fail.** `node --test <md>/test/promo-draft.test.mjs`. Expected: the new tests FAIL.
- [ ] **Step 4: Implement** as in Interfaces: one branch at the top of `draftPromo` after `choose`, plus a `studioShots(chosen, { spec, rows, take })` helper. Stay under 50 lines a function. The file stays under 400 lines; if it grows past that, move the studio form to `<md>/scripts/lib/promo-studio.mjs`.
- [ ] **Step 5: Outline acceptance.** In `film-studio-outline.test.mjs`, add "make-motion accepts the 16:9 studio promo, with and without voice (outline only)". It uses the same `walk-take` copy, with excerpts from two use cases mapped onto that take's steps: a gets `tab` and `hover`, which are not adjacent; b gets `search` and `add`. This proves that an excerpt which skips the take's first step, or skips a step between its two, validates. If make-motion refuses the non-adjacent pair, stop and report: the rule must then pick adjacent steps.
- [ ] **Step 6: Run.** `node --test <md>/test/promo-draft.test.mjs <md>/test/promo-recap.test.mjs <md>/test/promo-part.test.mjs <md>/test/film-draft.test.mjs <md>/test/film-studio-outline.test.mjs`. Expected: PASS.
- [ ] **Step 7: Edit `film-command.test.mjs:216-230`.** Its spec has no look, so the 16:9 promo is now the studio promo.
  - Assert `promo.look === 'studio'`.
  - Assert `body.uses` deep-equals `[{ id: 'walk', steps: 2 }]`.
  - Assert `promo.shots.some((s) => s.show === 'walk')`.
  - Keep the `--outline` exit 0.
  - Replace `stepsOf(promo)` there with the walk's `steps.length`. The implementer does not run this file.
- [ ] **Step 8 (orchestrator): browser test.** Run `pgrep -fl chrome-headless-shell` first, then `node --test --test-concurrency=1 <md>/test/film-command.test.mjs`. Expected: PASS.
- [ ] **Step 9 (orchestrator): commit** with `feat(make-demo): 16:9 studio promo of directed walk excerpts`, ending with the trailer.

---

### Task 5: Studio review wording and the make-motion docs gaps

**Files:**
- Modify: `<mm>/engine/kinds/walk-review.mjs:32`
- Create: `<mm>/test/v2/walk-studio-review.test.mjs`
- Docs:
  - `<mm>/SKILL.md:100` (stale: "there is none today") and the walk line that calls walk "parked";
  - `<mm>/references/schema.md` look-data rows (`:147-154`) for `kinds.statement.chapter`, `sounds.step`, `sounds.open`, `sounds.peaks`, `sounds.gains`, `sounds.samples`, `sounds.onsetGap`, `sounds.duck` and `kinds.walk.spot`, plus the cue list at `:114` (click, tick, swoosh, whoosh, chime, pop);
  - `<mm>/references/walk.md` findings table (`:209-210`).

**Interfaces:**
- `walk-review.mjs:32`: when the look's walk data has no `lift` (studio), the advice is `` `the take's own resolution stops the push at ${number(s.cap)}x; spot it instead` `` when capped, else `'push closer or spot it'`. Looks with a `lift` keep today's text: `walk-kind.test.mjs:313-324` stays unedited and passing.

- [ ] **Step 1: Write the failing tests** "text size in studio: the message says spot it, never lift it". Copy the two arrangements of `walk-kind.test.mjs:313-324`:
  - the 2x take with `textPx: 5`, boxes `[[40, 40, 120, 60], [400, 200, 120, 60], [700, 400, 120, 60]]`;
  - `bigBoxes` with `textPx: 5`.
  Build the film with `walkFilm(shot, { look: 'studio' })` (`test/v2/helpers/walk.mjs`), with no `stops`: studio stops itself. Bring `reviewOf` and `filmOfWalk` across from `walk-kind.test.mjs`, or import them if they are exported. Assert:
  - capped: one finding matching `/step "s1": page text of 5 px shows at \d+(\.\d)? px at its stop; the take's own resolution stops the push at \d\.\dx; spot it instead$/`;
  - room to push: a finding matching `/; push closer or spot it$/`;
  - neither matches `/lift/`.
  If studio's auto stops give no stop on `s1`, name the step that does from `setup.planned.stops` and assert on that one.
- [ ] **Step 2: Run it and see it fail.** `node --test <mm>/test/v2/walk-studio-review.test.mjs`. Expected: FAIL (the message says "lift it").
- [ ] **Step 3: Implement.** In `textFindings`, `setup.look` is the look's walk data (`walk-layout.mjs:83`). Use `const raise = setup.look.lift === undefined ? 'spot it' : 'lift it'` in both advice strings. Update the comment at `:21-23`.
- [ ] **Step 4: Run.** `node --test <mm>/test/v2/walk-studio-review.test.mjs <mm>/test/v2/walk-kind.test.mjs`. Expected: PASS.
- [ ] **Step 5: Docs.**
  - `SKILL.md:100` names the one experimental look: "`--all` adds the parked kinds and the experimental look `studio`".
  - The walk row says walk ships in studio, and is parked in the listed looks.
  - Stay within the budget (at most 22,400 bytes and 129 lines).
  - `schema.md`: one row per field above, with the values in `engine/looks/studio.mjs`.
  - `walk.md:209-210`: the text-size row says "spot it" in a look with no lift.
- [ ] **Step 6: Run the doc guards.** `node --test "<repo>/plugins/portable-artifacts/bin/test/*.test.mjs"` and `node --test <mm>/test/v2/look-experimental.test.mjs <mm>/test/v2/kinds-list.test.mjs <mm>/test/v2/cuts-notices.test.mjs`. Expected: PASS (`skill-budget` included).
- [ ] **Step 7 (orchestrator): commit** with `fix(make-motion): studio review says spot, not lift; document the chapter card and studio sound`, ending with the trailer.

---

### Task 6: make-demo docs

**Files:** `<md>/SKILL.md`; `<md>/references/walkthrough.md:44,66,70-71,114-115,121-135`; `<md>/references/promo.md`; `<md>/references/limits.md:206-212,214-260,262-298`; `<md>/references/schema.md:13`

**Interfaces:** docs only, no code. Every claim matches Tasks 2 to 4.

- [ ] **Step 1: walkthrough.md.**
  - The default look is `studio` (experimental, with the info line), with chapter cards from each use case's `title`, bleed walk shots, a spot where keynote lifted, voice, captions and sound on, and one hard cut throughout.
  - A named `keynote` or `desk` keeps the window frame, the title and the lift (`:70-71` stays true for those).
  - The voice ask-once flow at `:114-115` names `doctor --for voiceover`.
  - The findings rows at `:121-135`: `:133` names 1440 px, not 1280.
- [ ] **Step 2: promo.md.**
  - 9:16 stays stills in keynote (desk when named; studio falls back to keynote, with a note).
  - 16:9 with no look or `studio` is the studio promo: hook, excerpts of at most 2 steps with a spot, a chapter card between, the close, voiced, captions on, the pulse bed, about 15 to 25 s.
  - 16:9 with keynote or desk keeps stills.
- [ ] **Step 3: limits.md.** Replace the stale lines (`:209` "Walk stops make no sound in this phase"; `:218-231` keynote, whole-view and lift claims; `:262-298` "No voice", "walk stays parked", "No captions") with the current behaviour. Add these lines:
  - the take is captured at 1440x810 by default (3x, 4320x2430);
  - scout reads the same viewport;
  - the sign-in check stays at 1280x720;
  - the 3 GB cap is unchanged.
- [ ] **Step 4: schema.md:13.** The viewport is "Default 1440 by 810, for scout and the take".
- [ ] **Step 5: SKILL.md.** Change the film and promo lines to match, within at most 16,500 bytes and 111 lines.
- [ ] **Step 6: Run.** `node --test "<repo>/plugins/portable-artifacts/bin/test/*.test.mjs"` and `node --test <md>/test/requirements.test.mjs`. Expected: PASS.
- [ ] **Step 7 (orchestrator): commit** with `docs(make-demo): studio film and promo, 1440x810 capture`, ending with the trailer.

---

### Task 7 (orchestrator-attended): Fernlane re-record and gallery rebuild

No implementer. Run one browser at a time, and run `pgrep -fl chrome-headless-shell` before every browser step. These renders are the gate renders of the Fernlane film and the studio promo. Re-render only if a gate fix touches `<mm>/engine/` or the draft scripts.

- [ ] **Step 1: Work folder.**
  - Create `<repo>/.scratch/fernlane-p3/` (git-ignored; a take refuses a tracked folder).
  - Copy the gallery `demo.json` there.
  - Delete its `viewport` (`:10-13`) and `look` (`:19`) keys, so the defaults apply: 1440x810 and studio.
  - Write the fixture server script from the gallery README to `<repo>/.scratch/fernlane-p3/server.mjs`.
  - Run it in the background, then put the printed origin in `source.url`, `origins` and every fact's `from`.
- [ ] **Step 2: Plan and approve.** Run the README's commands one at a time with `env SOURCE_DATE_EPOCH=1795996800 node …`:
  - `validate.mjs`, `scout.mjs`, `make.mjs --json --shots`.
  - Write `plan-answers.json` with a script under `.scratch/fernlane-p3/`. It approves every row (`verdict: approve`, `rows-as-listed: approve`, or `danger-<id>` per danger row) and copies `planKey` and `planHash` from `click-plan.json`.
  - `answers.mjs` must print `valid`.
- [ ] **Step 3: Take.** Run `take.mjs --answers`. Record the take's size with `du -sk <repo>/.scratch/fernlane-p3/take-1` and check it is below 3 GB. Open the contact sheet, which is allowed: Fernlane is a fixture and not signed in.
- [ ] **Step 4: Film.**
  - Run `film.mjs --take take-1` and check that it prints `note: look "studio" is experimental`.
  - Rewrite the words for the ear, as the README says.
  - Run `doctor.mjs --json --for voiceover`. If the model is missing, stop and ask the owner once (about 300 MB, once).
  - Run `make.mjs film.json --outline --json`, then `make.mjs film.json --out <repo>/.scratch/fernlane-p3/film.mp4 --json`.
  - Read the report: findings, `audio.lufs`, cues. Open its sheets.
  - Recheck the swoosh threshold (`MOVE_ZOOM = 0.3`) at 1440x810: count the swoosh cues in the report and write the count in the PR body.
- [ ] **Step 5: Studio promo.**
  - Run `film.mjs --take take-1 --promo --format 16:9 --out <repo>/.scratch/fernlane-p3/promo-studio.json`, then render it as in Step 4.
  - The length must be 15 to 25 s (the report's duration). If it is not, record the measured length and decide with the owner; do not tune silently.
  - Open its sheets.
- [ ] **Step 6: Gallery.**
  - Copy `demo.json`, `film.json`, `video.mp4` (at most 30 MB) and a `poster.jpg` into `demo-walkthrough/`. Copy `film.json` (from `promo-studio.json`), `video.mp4`, `poster.jpg` and a new `README.md` into the new `docs/showcase/portable-artifacts/gallery/demo-promo-studio/`.
  - Update both READMEs: look, length, size, commands, `SOURCE_DATE_EPOCH=1795996800`, `<repo>` paths, and no machine path.
  - Rebuild `demo-guide/`, because it embeds the walkthrough film and the take's frames.
    - Run `pgrep -fl chrome-headless-shell`.
    - Run `guide.mjs <demo>/demo.json --take take-1 --video <demo>/film.mp4` as its README says.
    - Rewrite the captions by hand, as before.
    - Build with make-explainer's `make.mjs`.
    - Run `node <md>/scripts/check.mjs <built page> --shots <repo>/.scratch/fernlane-p3/shots-guide` and open the PNGs.
    - Copy `guide.json`, `index.html`, `index.assets/` and the README (with updated commands).
  - `demo-promo/` (9:16) is not rebuilt: its code path did not change. In its README, "the same take as demo-walkthrough" becomes "the earlier 1280x720 keynote take of demo-walkthrough (before 2.7.0)".
- [ ] **Step 7: Register and plate.**
  - `docs/gallery.html:49`: `Register · 33 plates`.
  - `:114`: `R-06 · 5 plates`.
  - The R-06.1 caption says studio and the new length. A new R-06.x item for the studio promo, with a thumb at `docs/media/thumbs/demo-promo-studio.jpg`; refresh `demo-walkthrough.jpg`.
  - `docs/index.html` make-demo sheet (`:429-480`):
    - the `demo.json · x.y KB` label at `:437`;
    - the excerpt at `:440`, using real lines of the new demo.json (the `look` line is gone);
    - the durations at `:457` and `:460`;
    - the four tag positions at `:464-467`. Tag 1 pointed at the window title, which bleed does not draw, so point it at the chapter card.
  - Cut a new `docs/media/demo-loop.mp4` (muted, under 2 MB) and `demo-poster.jpg` from the new film with ffmpeg.
  - `tests/pytest/test_portable_artifacts_page.py:338`: `DEMO_GALLERY` gains `demo-promo-studio`.
- [ ] **Step 8: Check.**
  - Run `python3 -m pytest <repo>/tests/pytest`. Expected: PASS.
  - Then `pgrep -fl chrome-headless-shell`, then `node <repo>/plugins/portable-artifacts/shared/shot.mjs <repo>/docs/index.html --widths 390,1280 --out <repo>/.scratch/fernlane-p3/shots-index`, then the same for `docs/gallery.html` into `shots-gallery`.
  - Open the PNGs and check the tag positions against the new loop.
- [ ] **Step 9: Stop the fixture server.** Stop the background task you started.
- [ ] **Step 10: Commit** with `docs(gallery): studio walkthrough at 1440x810 and the 16:9 studio promo`, ending with the trailer. Record `SOURCE_DATE_EPOCH=1795996800` for the PR body.

---

### Task 8 (orchestrator, or an executor that does not commit): Release 2.7.0

**Files:**
- `plugins/portable-artifacts/.claude-plugin/plugin.json` (`2.6.1` to `2.7.0`)
- `plugins/portable-artifacts/CHANGELOG.md` (a `## [2.7.0] - <date>` heading under `[Unreleased]`)
- `docs/index.html`: `data-release` at `:69`, both `<b>x.y.z</b>` at `:70` and `:73`, the summary at `:73`, the Revision at `:182`
- `plugins/portable-artifacts/README.md:10` and its make-demo row `:34`
- `plugins/portable-artifacts/USAGE.md` §7 (`:664-693`)

- [ ] **Step 1: CHANGELOG.** "### Behaviour changes to know about" comes first:
  - `film.mjs` drafts studio by default; name `keynote` or `desk` for the old form;
  - takes and scout use 1440x810;
  - `--promo --format 16:9` is the studio promo; 9:16 is unchanged;
  - studio is experimental.
  Then "### Added": motion blur, chapter cards in drafts, the studio promo, studio walk sound and spot. Then "### Fixed": the studio review says "spot". Then "### Known limits", one line each:
  - the duck depth;
  - the onset measured from a cue's start;
  - a chapter card raises `dead-space`;
  - a spot holds about 0.5 s into the next glide;
  - the onset shift has no upper bound;
  - a push that cannot move still drives timing;
  - `pop` has no trigger;
  - the gallery's 9:16 promo comes from the earlier keynote take.
- [ ] **Step 2: Sync the versions:** plugin.json, the four places in index.html (no other x.y.z on the install sheet: `test_portable_artifacts_page.py:124`), and README `Current release: **2.7.0**.`. The summary is one line from the new heading. Update the README make-demo row and USAGE §7 to match Tasks 3 and 4.
- [ ] **Step 3: Run.** `python3 -m pytest <repo>/tests/pytest`, `node --test "<repo>/plugins/portable-artifacts/bin/test/*.test.mjs"`, `claude plugin validate <repo>` and `claude plugin validate <repo>/plugins/portable-artifacts`. Expected: PASS and valid.
- [ ] **Step 4 (orchestrator): commit** with `chore: release portable-artifacts 2.7.0`, ending with the trailer.

---

### Task 9 (orchestrator): Phase 3 gate

- [ ] **Step 1: Full make-motion suite, serially.** Run `pgrep -fl chrome-headless-shell`, then `npm --prefix <mm> run test:serial`. Expected: 0 fail. The 2 todo and 9 skipped of phase 2 may stay; name any new skip.
- [ ] **Step 2: make-demo suite.** Run `pgrep -fl chrome-headless-shell`, then `npm --prefix <md> test`. Its script runs serially. Expected: 0 fail.
- [ ] **Step 3: Gate renders of the studio gate film, voiced and silent.**
  - `pgrep -fl chrome-headless-shell`, then `node <mm>/scripts/make.mjs <mm>/references/examples/v2/gate-walk-studio.json --out <repo>/.scratch/studio-p3/gate-voiced.mp4 --json`.
  - Copy `<mm>/references/examples/v2/walk-take` to `<repo>/.scratch/studio-p3/walk-take` (as phase 2 did: `src` is relative to the film's folder). Write a silent copy of the gate film (no `voice`) with the Write tool to `<repo>/.scratch/studio-p3/gate-silent.json`. Render it to `gate-silent.mp4`.
  - For each, record the frames, `audio.lufs` and cues from the report. The report has no blurred-frame field, so take the count of blurred frames from `motion-blur.test.mjs` (log it once with `t.diagnostic`). Open a sheet frame during a push and look for the blur.
  - Open the sheets.
  - Write a side-by-side with `<repo>/.scratch/spike/directed.mp4` for the owner: `ffmpeg -i <gate-voiced.mp4> -i <directed.mp4> -filter_complex "[0:v]scale=960:540[a];[1:v]scale=960:540[b];[a][b]hstack" -an <repo>/.scratch/studio-p3/side-by-side.mp4`.
  - The 16:9 studio promo was rendered in Task 7 Step 5. Re-render it only if a fix since then touched `<mm>/engine/` or the draft scripts.
- [ ] **Step 4: The walk-frames slice.** `walk-frames.test.mjs` runs in Step 1 on the 960x540 fixture. The Fernlane take has no measured text rectangles, so its slices are checked on the Task 7 sheets. Say so in the PR body.
- [ ] **Step 5: Gate review.** Dispatch one reviewer: reviewer tier, effort high, report only, on `git diff e8e5017...HEAD`.
  - The diff is over the size limit, so give the reviewer the diff path and `git diff --stat`, and tell it to read per file.
  - Paste the verbatim finding-stage paragraph from `rules/ecc/common/code-review.md`.
  - The reviewer writes its full report to `<repo>/.superpowers/sdd/2026-12-04-make-demo-studio-p3/gate-review.md` and returns the path plus at most 2,500 characters, ending `END OF REPORT`.
  - Triage against `<repo>/.superpowers/sdd/2026-12-04-make-demo-studio-p2/progress.md` minors too.
  - Fix CRITICAL and HIGH through an executor (effort high) with a failing test first. Defer MEDIUM and LOW as `fix(phase3):` commits or Known limits.
- [ ] **Step 6: CI-area checks.**
  - `node <repo>/plugins/portable-artifacts/bin/sync-shared.mjs --check`
  - `node --test "<repo>/plugins/portable-artifacts/shared/test/*.test.mjs"`
  - `node --test "<repo>/plugins/portable-artifacts/bin/test/*.test.mjs"`
  - `python3 -m pytest <repo>/tests/pytest`
  - `claude plugin validate <repo>`
  - `claude plugin validate <repo>/plugins/portable-artifacts`
  - `bash <repo>/scripts/check_trailers.sh`, if it runs locally; otherwise CI checks the trailers.
  Expected: all green.
- [ ] **Step 7: Push.** `git fetch origin`, then report ahead and behind against `origin/main`, then `git push -u origin feat/make-demo-studio`.

---

### Task 10 (orchestrator): The PR

- [ ] **Step 1:** `git fetch origin`. Read `git log origin/main..HEAD` and `git diff origin/main...HEAD --stat`. Record ahead and behind.
- [ ] **Step 2: PR body**, in the house style of recent merged PRs.
  - Summary by phase (1: walk push camera and studio look; 2: walk sound, spot, chapter card; 3: motion blur, 1440x810, studio drafting, the 16:9 studio promo, the gallery, 2.7.0).
  - Each bug fix in the branch opens with the four lines: symptom, root cause, fix, and the test that failed before it. In phase 3 that is the studio review's "lift it" advice (`walk-review.mjs:32`, `walk-studio-review.test.mjs`).
  - **Owner decision, stated as such:** "studio stays experimental. Under the owner's continuous-run order the gate did not show otherwise; every studio draft says so and make-motion prints its experimental line at render."
  - Evidence: suite counts (Task 9 Steps 1 and 2); gate film frames, LUFS and cues, voiced and silent; promo length; the take's size against 3 GB; the swoosh count at 1440x810; `SOURCE_DATE_EPOCH=1795996800`; the side-by-side path.
  - Known limits, as in the CHANGELOG.
  - Test plan with TODO boxes for the owner: watch the voiced gate film, the silent film, the Fernlane film and the studio promo; compare the side-by-side; listen to the duck depth.
  - End with the Claude Code generation trailer.
- [ ] **Step 3:** Load `branch-test-checklist` and generate the manual-test checklist into `<repo>/.scratch/`. Offer the extras in one question, as the global rules say; unattended, list them in the report.
- [ ] **Step 4:** Run `gh pr list --head feat/make-demo-studio`. If there is no PR, open one with `gh pr create`; if there is, update its body with `gh pr edit <N>`. Run `gh pr checks <N>` and wait for green; fix red through the normal loop.
- [ ] **Step 5:** End the report with the owner's merge line, ready to paste: `gh pr merge <N> --squash --admin`. The agent never merges. After the merge, the owner or the next session verifies `pages.yml` and the live page.
