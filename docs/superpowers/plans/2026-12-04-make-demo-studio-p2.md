# make-demo studio, phase 2: spotlight, chapter cards, sound — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the `studio` look, a walk shot plays `click`, `tick` and `swoosh` cues on its own steps and camera moves. It
also gains a `spot` field that holds a step's box sharp in a blurred, washed picture. A statement plays as a chapter card,
with a whoosh into it and a chime on the closing card. Studio cues use vendored CC0 recordings, duck under the voice and
keep 80 ms off word onsets. keynote, desk and every other look sound and draw exactly as before.

**Architecture:**
- **Look data gates everything new.** keynote and desk carry none of it, so their events, cue lists and pictures do not
  change. The new data:
  - `sounds.step`, `open`, `gains`, `samples`, `onsetGap` and `duck`;
  - `kinds.walk.spot`;
  - `kinds.statement.chapter`.
- **Walk sounds.** Walk gets a new kind hook, `stepEvents`. It is not `events`/`eventDevices`: those would force a sound
  entry into every look's device table. The sound plan is now given the prepared takes.
- **Recordings.** Six recordings are committed as 16-bit mono 48 kHz WAVs and read by a small pure-Node reader. The cue
  plan marks a studio cue `sample: true`, and the renderer then voices the recording instead of the synth.
- **Ducking.** The cue track ducks in the master's filter graph, with the same envelope the bed uses. This happens only
  when the plan says the look ducks cues.
- **Spot.** A new compositor, `walk-spot.mjs`, reuses the lift's crop helpers.
- **Chapter card.** A new `chapter.mjs`, entered from `expandStatement` when the look has chapter data.

**Tech Stack:** Node 20 ESM, `node:test`, the make-motion v2 engine (pure, DOM-free kinds), ffmpeg (once, to decode the
samples, and in the orchestrator's gate render), Playwright 1.64.0 (pinned) for the gate render only.

**Spec:** `docs/superpowers/specs/2026-12-04-make-demo-studio-design.md` (sections 5 to 7, Phases, Verification, Builder check)

**Index plan:** `docs/superpowers/plans/2026-12-04-make-demo-studio.md` (Global Constraints and the phase 2 outline).

**Hand-off read first:** `docs/superpowers/plans/2026-12-04-make-demo-studio-handoff-p2.md`.

**Path conventions:**
- Paths are relative to `plugins/portable-artifacts/skills/make-motion/` unless they start with `plugins/` or `docs/`.
- `<repo>` is the worktree root (`.claude/worktrees/make-demo`). Commands name it; the implementer substitutes the literal
  absolute path.
- Run `npm ci --prefix <repo>/plugins/portable-artifacts/skills/make-motion` once before the first test.
- `EXAMPLES_DIR` is `test/v2/helpers/walk.mjs`'s; `gateTour` is `test/v2/helpers/walk-gate.mjs`'s.

## Global Constraints (phase 2 subset; the index plan has the full list)

- **Other looks do not move.** keynote, desk and every other look keep their synthesised cues and their pictures. Proof:
  every existing `sound-*.test.mjs`, `walk-*.test.mjs`, `look*.test.mjs`, `kinds-statement.test.mjs`,
  `cuts-notices.test.mjs` and the frozen timeline fixture pass **unedited**. The only exceptions:
  - the `KNOWN_CUES` pins named in Task 1 (`sound-synth.test.mjs:48`, `sound-variants.test.mjs:135`);
  - the fixture regeneration in Task 4, if its digest moves.

  A golden changes only for an intended visual change, stated in the commit.
- **Spec values, verbatim.**
  - Spot: `spot` holds 0 to 6 items of `{ step, box?: "row" | "self", at? }`. The rest of the picture is blurred by up to
    7 px at 1080p and washed in the ground colour at 0.6. A thin accent outline has a 14 px corner. The spot fades in over
    0.5 s, holds until the next step starts or for 2.5 s, then fades. `row` grows the box to the picture's full width
    minus the page margin. A lift and a spot on the same step are refused. The spot works from the box alone.
  - Chapter card: the line is set small. The camera pushes in until the text block spans about 74% of the width, over the
    first 72% of the shot. The `*emphasis*` words get an accent wash at 20% that sweeps left to right over 0.55 s from 45%
    of the shot. An optional kicker sits above, in a small mono face.
  - Sound: `click` on each click act, `tick` on each hover arrival, and `swoosh` at reduced gain on a push or pull of more
    than 0.4 zoom. `whoosh` plays on the chapter-card cuts and `chime` on the closing card. Samples (click, tick, whoosh,
    swoosh, chime, pop) are CC0, credited per file, and play only in `studio`. `tick` is a new cue name. The voice ducks
    the cues the same way it ducks music. Cues stay at least 80 ms off word onsets, shifted later if needed.
- **Never view signed-in take frames.** The fixture take `references/examples/v2/walk-take` is invented and may be viewed.
- **Keep make-demo simple:** guard obvious failures only, with no hardening rounds.
- **Commits.** Implementers (executor tier, Sonnet at `effort: high`) do not commit. The orchestrator commits each task
  with the trailer below, and pushes after the phase-gate review.
- **Commit trailer, exactly:** `Co-Authored-By: Claude <noreply@anthropic.com>`. No `Claude-Session:` line.
- **No version bump.** No `plugin.json` bump and no `CHANGELOG.md` heading in phase 2. The bump is phase 3's last task.
- **SKILL.md budget.** `bin/test/skill-budget.test.mjs` pins make-motion's SKILL.md at 22,400 bytes and 129 lines. On
  2026-12-04 it measured 22,037 bytes and 126 lines.
- **COMMAND LIMITS for implementers:**
  - one plain command per Bash call, with literal absolute paths;
  - no `cd … &&`, pipes, `;`, variables, loops or heredocs;
  - never `rm`;
  - run noisy commands bare;
  - name test files explicitly, never a glob that reaches a `*-browser.test.mjs` file;
  - no browser runs (the gate render is the orchestrator's).

## Review Focus (phase 2 owners)

The index plan lists no phase-2 lines. These five are the inputs phase 2 meets that are most likely to bite. Each line's
test is in the task named.

1. **A studio walk in a film with no voice.** Step cues still play on their events. Nothing shifts off onsets and nothing
   ducks. Task 3, `a silent studio film keeps its cues on their events and does not duck them`.
2. **A cue the 80 ms rule pushes onto another cue.** After the shift, the `MIN_CUE_GAP` choice still keeps one, and no
   kept cue sits within 80 ms of an onset. Task 3, `on the voiced gate film every planned cue is at least 80 ms off every
   heard word onset, and no two are closer than MIN_CUE_GAP`.
3. **A spot on a step the take has no box for** (a `goto`, or a signed-in page whose box was not recorded). It is refused
   at its path, never drawn round nothing. Task 4, `a spot on a step the take has no box for is refused`.
4. **A spot whose `at` falls after the next step starts, or a spot on the last step.** The spot still fades in and out,
   never ends before it starts, and the last step holds 2.5 s. Task 4, `a spot at past the next step's start fades in and
   straight out; the last step's spot holds 2.5 s`.
5. **A sound plan with no take.** This covers any `planCues` caller that passes no `prepared`, and a walk shot whose take
   is missing. The plan gets no step cues and does not throw. A keynote walk with `sound: "on"` sends no step events at
   all. Task 1, `no prepared take: no step events and no throw; keynote sends none`.

---

## File map

| File | Responsibility | Task |
|---|---|---|
| `engine/kinds/walk-sound.mjs` (new) | `walkStepEvents`: click acts, hover acts, camera moves over 0.3 zoom (ruling: 0.4 in the spec; studio pushes cap at about 1.45x), in shot seconds | 1 |
| `engine/kinds/walk.mjs` | register `stepEvents`; the `spot` schema, `steeringFields` and refusals | 1, 4 |
| `scripts/v2/sound/events.mjs` | the `step` events (walk hook) and `open` events (shot after a cut, by its kind), each only for a look whose sounds name them; `prepared` option | 1, 3 |
| `scripts/v2/sound/cues.mjs` | `TIE_RANK` step and open, `cueFor`, sounds checks, `prepared`, sample marks, gains, `clearOfOnsets`, `ducksCues` | 1, 2, 3 |
| `scripts/v2/sound/synth.mjs` | the `tick` voice; `cueSamples(..., { sample })`; `renderCues` voices a marked cue from its recording | 1, 2 |
| `scripts/v2/sound/samples.mjs` (new) | `SAMPLED_CUES`, `readPcmWav`, `sampleVoice` | 2 |
| `scripts/v2/sound/samples/*.wav` (new, 6 files) | the CC0 recordings, decoded once | 2 |
| `scripts/v2/voice/master.mjs` | `mixGraph`: the cue chain ducks when `cues.duck` has breakpoints | 3 |
| `scripts/v2/run.mjs` | `planCues(..., { prepared })` at :406; `soundSteps` exports `ducksCues`; `soundFiles` gives the cue track its duck | 1, 3 |
| `engine/looks/studio.mjs` | `sounds` (step, open, gains, samples, onsetGap, duck); `kinds.walk.spot`; `kinds.statement.chapter` | 1, 2, 3, 4, 5 |
| `engine/kinds/walk-lift.mjs` | export `windowTrack`, `clipOf`, `grownBox` (no behaviour change) | 4 |
| `engine/kinds/walk-spot.mjs` (new) | `spotSpans`, `rowBox`, `holePath`, `spotNodes` | 4 |
| `engine/kinds/walk-time.mjs` | `walkProblems`: a spot on a step with no box | 4 |
| `engine/kinds/highlighter.mjs` | export `bandBox` (no behaviour change) | 5 |
| `engine/kinds/chapter.mjs` (new) | `expandChapter`, `chapterZoom`, `blockInkWidth`, `washTrack` | 5 |
| `engine/kinds/statement.mjs` | enter `expandChapter` for a look with chapter data; refuse `on` on a chapter card | 5 |
| `THIRD_PARTY_NOTICES.md`, `plugins/portable-artifacts/README.md` | one notices row per sample file; a licence-table row | 2 |
| `SKILL.md:54`, `references/schema.md:114`, `references/migrating.md:39` | `tick` in the cue lists the docs tests compare with `KNOWN_CUES` | 1 |
| `references/examples/v2/gate-walk-studio.json`, `test/v2/fixtures/timeline-examples.json` | the gate film gains a `spot`; the fixture regenerated only if its digest moves | 4 |
| `test/v2/sound-walk.test.mjs`, `sound-samples.test.mjs`, `sound-studio.test.mjs`, `walk-spot.test.mjs`, `statement-chapter.test.mjs` (new) | the phase 2 tests | 1 to 5 |

---

### Task 1: The sound plan sees the walk

**Files:**
- Create: `engine/kinds/walk-sound.mjs`, `test/v2/sound-walk.test.mjs`
- Modify:
  - `engine/kinds/walk.mjs:189-222`: register the hook; rewrite the comment at :217;
  - `scripts/v2/sound/events.mjs:80-95`;
  - `scripts/v2/sound/cues.mjs:19,38-49,64-71,131-135,160-166`;
  - `scripts/v2/sound/synth.mjs:89-175`;
  - `scripts/v2/run.mjs:406`;
  - `engine/looks/studio.mjs`;
  - `SKILL.md:54`, `references/schema.md:114`, `references/migrating.md:39`.
- Named test edits:
  - `test/v2/sound-synth.test.mjs:48`: the pinned list becomes
    `['pop', 'click', 'whoosh', 'chime', 'impact', 'riser', 'swoosh', 'drop', 'ding', 'tick', 'sub', 'paper', 'marker', 'erase']`;
  - `test/v2/sound-variants.test.mjs:135`: `13` becomes `14`.

**Interfaces:**
- Produces:
  - `walkStepEvents(shot, ctx) -> Array<{ t: number, step: 'click' | 'hover' | 'move' }>`, in `walk-sound.mjs`. It is
    sorted by `t`, in shot seconds. `ctx` is `{ look, mode, timing, at, canvas, viralInsets, prepared }`, where
    `prepared` is the shot's take data. The function returns `[]` when `ctx.prepared?.steps` is not an array.
  - `MOVE_ZOOM = 0.3` (orchestrator ruling during Task 1: the spec says 0.4, but studio's context width 0.69 caps every push at 1/0.69, about 1.45x, so 0.4 never fires).
  - Walk's registration gains `stepEvents: walkStepEvents`.
  - `soundEvents(film, timeline, { kinds, prepared = {} })`, where `prepared` maps shot id to take data. It adds events
    `{ kind: 'step', t, shot, step }`, in film seconds.
  - `planCues(film, timeline, { looks, modes, kinds, prepared = {} })`.
  - The `tick` cue.
  - Studio `sounds.step = { click: 'click', hover: 'tick', move: 'swoosh' }`.
- Consumes:
  - `walkSetup(shot, ctx) -> { data, look, geo, plan, lifts, planned }` (`walk-layout.mjs:76`);
  - `plan.steps[i] = { id, start, act, end, until, cam?, pull? }`;
  - `planned.stops[j] = { to, start, land, zoom, noRoom, ... }` (`walk-camera.mjs:132-170`).

- [ ] **Step 1: Write the failing tests** in `test/v2/sound-walk.test.mjs`.

  Load the gate film with `loadFilm(path.join(EXAMPLES_DIR, 'gate-walk-studio.json'))`, which gives
  `{ film, timeline, prepared }`. `gateTour('gate-walk-studio.json')` gives `tour.setup` and `tour.ctx.timing` (the walk's
  entry, with `start`). Compare times within 1e-9.

  - `a studio walk sends a click on each click act and a tick on each hover act, in film seconds`. Take
    `steps = soundEvents(film, timeline, { prepared }).filter((e) => e.kind === 'step')`.
    - The clicks are at `start + plan.steps[1].act` and `start + plan.steps[4].act` (tab and add are the take's `click`
      steps).
    - The only hover is at `start + plan.steps[3].act`.
    - `open` (a goto) and `search` (a type) send nothing.
    - Every event has `shot === 'tour'`.
  - `a move cue for each camera move of more than 0.4 zoom, at the move's start`. Use a hand take on a 1440x810 viewport
    with three tiny boxes: `handTake([12, 12, 12], [[100, 100, 40, 16], [700, 400, 40, 16], [1200, 700, 40, 16]],
    { viewport: { width: 1440, height: 810 } })`. Put it in a studio `handShot` and expand it with `expandWalk`, then
    call `walkSetup(shot, out.ctx)`.
    - Walk `setup.planned.stops` in order, starting from zoom 1. Each stop with `noRoom === false` and
      `Math.abs(zoom - previous) > 0.4` is a move at its `start`.
    - Assert `walkStepEvents(shot, { look: ctx.look, mode: ctx.mode, timing: ctx.timing, at: ctx.at, canvas: ctx.canvas,
      viralInsets: null, prepared: data })` gives exactly those `move` times.
    - Assert there is at least one move. Studio's context width of 0.69 puts a push onto a tiny box at about 1.45x. If no
      move passes 0.4, shrink the boxes to 20x10. If there is still none, stop and report.
  - `the 960x540 gate film has no move over 0.4 zoom, so it sends no move`. Its pushes reach about 1.34x (probed on
    2026-12-04: tab 1.335, hover 1.27, add 1.335; a pull from 1.335 to 1 is 0.335).
  - `no prepared take: no step events and no throw; keynote sends none` (Review Focus 5):
    - `soundEvents(film, timeline)` with no `prepared` has no `step` event and does not throw;
    - `planCues(film, timeline)` with no `prepared` does not throw;
    - the same film with `look: 'keynote'`, `sound: 'on'` and the prepared take has no `step` event.
  - `a step event the hook names wrongly is an error naming the kind`. Pass a fake kinds registry whose walk hook returns
    `[{ t: 1, step: 'drag' }]`. Expected message:
    `kind "walk" sent the step event "drag"; step events are click, hover, move`.
  - `planCues voices the studio walk's steps`. Run `planCues(film, timeline, { prepared })` on the gate film.
    - It holds two `click` and one `tick`, exactly at the event times of the first test. They are over 3 s apart, so
      `MIN_CUE_GAP` drops none.
    - It holds no `swoosh`.
  - `tick is a known cue: short, finite, peaking at the limit, the same for a seed, and take 1 differs from take 0`. Use
    `cueSamples('tick', { seed: 3 })`. Its length is at most `0.04 * 48000` samples, every value is finite, and the peak is
    above 0 and at or under the limit, as `cuts-erase.test.mjs:63` asserts for `erase`. Take 1 is not deep-equal to
    take 0.

- [ ] **Step 2: Run, expect FAIL.**

  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-walk.test.mjs` fails with
  `unknown cue "tick"`, or with no `step` events.

- [ ] **Step 3: Implement.**
  - **`walk-sound.mjs`.** Call `walkSetup(shot, { ...ctx, unit: unitOf(ctx.canvas), captions: false })`, as
    `walk-review.mjs:85-88` does. No `measure` is needed in bleed.
    - A click is the act of each shot step whose take step has `do === 'click'`.
    - A hover is the act of each `do === 'hover'` step.
    - A move is as the test defines it.
  - **`events.mjs`.** Add `stepEvents(shot, entry, { kinds, look, canvas, prepared })`. It returns `[]` when:
    - `look.sounds?.step` is not a plain object;
    - the kind has no `stepEvents` function;
    - `prepared[shot.id]` is missing.

    Otherwise it passes `{ look, mode, timing: entry, at: (ref) => resolveAnchor(ref, entry), canvas, viralInsets: null,
    prepared: prepared[shot.id] }`. It checks each `step` against `['click', 'hover', 'move']` and each `t` is finite.
    Place it after `kindEvents` in the per-shot list (:92), and update the header comment (:4-11).
  - **`cues.mjs`.**
    - `TIE_RANK` gains `step: 2`.
    - `cueFor` gains `if (ev.kind === 'step') return entryOf(sounds.step, ev.step);`.
    - `soundsOf` checks each non-null `sounds.step` value with `checkCue`, at `look "<name>": sounds.step.<key>`.
    - `plannedCues` and `planCues` pass `prepared` through.
  - **`run.mjs:406`.** Use `steps.planCues(film, drawn, { prepared: loaded.prepared })`.
  - **`synth.mjs`.** Add a `tick` voice: band-passed noise, written as `paper` is. Use
    `TICK = { seconds: 0.03, hz: 3200, q: 4, attack: 0.0005, tau: 0.006 }`. Put it **first** in
    `NEW_VOICES = { tick, sub, paper, marker, erase: eraser }`, so that `spec.test.mjs:1004` (`…"marker", "erase"; did you
    mean`) passes unedited.
  - **`studio.mjs`.** Set `sounds: { ...keynote.sounds, step: { click: 'click', hover: 'tick', move: 'swoosh' } }`.
  - **Docs.** Add `tick` to the cue list at `SKILL.md:54`, `references/schema.md:114` (keep it inside
    `The cue is one of …`) and `references/migrating.md:39` (before the closing ` |`).
    - In `SKILL.md:54`, put `tick` before `sub`, so the list still ends `erase)`. `intake.test.mjs:172` replaces the
      literal `erase)`.
    - In `migrating.md:39`, put it before `sub` as well.

- [ ] **Step 4: Run, expect PASS.** Each is one command:
  - the new and changed sound files:
    `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-walk.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-synth.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-variants.test.mjs`;
  - the sound and spec files that must pass unedited:
    `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-cues.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/cue-synth.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/cuts-erase.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/spec.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-kind.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/looks.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/look-contract.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/keynote-look.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/studio-look.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/purity.test.mjs`;
  - the docs tests:
    `node --test <repo>/plugins/portable-artifacts/bin/test/make-motion-docs.test.mjs <repo>/plugins/portable-artifacts/bin/test/intake.test.mjs <repo>/plugins/portable-artifacts/bin/test/skill-budget.test.mjs`.

  `walk-kind.test.mjs:31` stays unedited. Walk's `events` and `eventDevices` stay undefined, because the hook is
  `stepEvents`.

- [ ] **Step 5: Commit (orchestrator).** Stage the files named above, then commit
  `feat: studio walk cues on click, hover and camera moves; the tick cue`, with the trailer.

---

### Task 2: Vendored CC0 samples, studio only

**Files:**
- Create:
  - `scripts/v2/sound/samples.mjs`;
  - `scripts/v2/sound/samples/{click,tick,whoosh,swoosh,chime,pop}.wav`;
  - `test/v2/sound-samples.test.mjs`.
- Modify:
  - `scripts/v2/sound/synth.mjs:191-298` (`rawSamples`, `cueSamples`, `checkCue`, `renderCues`);
  - `scripts/v2/sound/cues.mjs:160-166`;
  - `engine/looks/studio.mjs`;
  - `THIRD_PARTY_NOTICES.md` (a new section before `## MIT`);
  - `plugins/portable-artifacts/README.md:417` (a new row after it).

**Interfaces:**
- Produces:
  - `SAMPLED_CUES = Object.freeze(['click', 'tick', 'whoosh', 'swoosh', 'chime', 'pop'])`;
  - `readPcmWav(bytes: Buffer, name: string) -> Float32Array` (mono, -1 to 1);
  - `sampleVoice(cue, { variant = 0 } = {}) -> Float32Array`, levelled as the new voices are (`levelled`), cached per cue
    and take. Take k is resampled by `variantRatio(k)` with linear interpolation.
  - `cueSamples(cue, { seed, variant, sample = false })`. With `sample: true` it returns
    `withOnset(sampleVoice(cue, { variant }))`.
  - `renderCues` accepts an optional `sample: true` on a cue. Its voice key becomes `${cue}#${variant}#sample`.
  - `planCues` adds `sample: true` to each cue when the look's `sounds.samples === true` and
    `SAMPLED_CUES.includes(cue)`. This applies to planned and explicit cues alike. The key is absent in every other case,
    never `false`, because existing tests deep-equal cue lists.
  - Studio `sounds.samples: true`.

**Sources** (verified 2026-12-04):
- The six OGGs in `<repo>/.scratch/spike/sfx/` are byte-identical to motion-graphics
  `Barty-Bart/motion-graphics@3d83d987d658601d8a1269eb691622bdcd427335`, `skills/sound-effects/sfx/`
  (https://github.com/Barty-Bart/motion-graphics).
- All are CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/).
- motion-graphics' own changes, from its `LICENSES.md`: trimmed, peak-normalised to -3 dBFS, 48 kHz, OGG q4. The
  Freesound files are its HQ previews.

| Cue | Upstream file | Author | Source | SHA-256 of the upstream OGG |
|---|---|---|---|---|
| click | `sfx/click/kenney-interface-click-001.ogg` | Kenney (kenney.nl), Interface Sounds, `Audio/click_001.ogg` | https://kenney.nl/assets/interface-sounds | `2dada4dfa34e6c47a37599f1f94c8f77b6223d34e803ced0ac84e6f25cbf0431` |
| tick | `sfx/tick/fs528561.ogg` | Jummit, "Soft UI Button Click" | https://freesound.org/people/Jummit/sounds/528561/ | `38526c0acaf627d311ab5c043ebb8cfef4b0919d9ea3418b5796108cfc605230` |
| whoosh | `sfx/whoosh/fs-683101-quick-woosh.ogg` | florianreichelt | https://freesound.org/people/florianreichelt/sounds/683101/ | `070f08d451b5d60886505b871cda40cd718561d422e8cad560429f135e60248c` |
| swoosh | `sfx/whoosh/fs-169867-swoosh.ogg` | Halgrimm | https://freesound.org/people/Halgrimm/sounds/169867/ | `07ccb23fb559531c429aacf113b2e81000c6585a7daf0d61aea596c16cbd59e9` |
| chime | `sfx/ding/kenney-interface-confirmation-001.ogg` | Kenney (kenney.nl), Interface Sounds, `Audio/confirmation_001.ogg` | https://kenney.nl/assets/interface-sounds | `111b82177bc58f2dd7d60625d2686f4d057c18b0dcc09c94514939c46234071e` |
| pop | `sfx/pop/kenney-interface-pluck-001.ogg` | Kenney (kenney.nl), Interface Sounds, `Audio/pluck_001.ogg` | https://kenney.nl/assets/interface-sounds | `b33fe09929922956aae31ec6e191303e09437636e90cb10237090972bafb595f` |

- [ ] **Step 1: Decode the six files** (implementer, one ffmpeg call each).

  First run `mkdir -p <repo>/plugins/portable-artifacts/skills/make-motion/scripts/v2/sound/samples`; ffmpeg does not
  create the folder. Then, for each file:

  `ffmpeg -v error -i <repo>/.scratch/spike/sfx/<upstream name>.ogg -ac 1 -ar 48000 -c:a pcm_s16le -map_metadata -1 -fflags +bitexact -flags:a +bitexact <repo>/plugins/portable-artifacts/skills/make-motion/scripts/v2/sound/samples/<cue>.wav`

  `whoosh` is stereo upstream, and `-ac 1` downmixes it. Keep the full lengths (about 290 KB in all). Run
  `shasum -a 256` on each source OGG first, and stop if any hash differs from the table.

- [ ] **Step 2: Write the failing tests** in `test/v2/sound-samples.test.mjs`.
  - `every sampled cue has a 16-bit PCM mono 48 kHz WAV, and the six weigh under 300,000 bytes`. Each file reads with
    `readPcmWav` to more than 0 samples.
  - `readPcmWav refuses a stereo, a 44.1 kHz and an 8-bit file, naming the file`. Build the bytes by editing the header
    of a valid mono buffer at offsets 22 (channels), 24 (rate) and 34 (bits). The message starts
    `<name>: not a 16-bit PCM mono 48 kHz WAV`.
  - `readPcmWav skips a chunk before data`. A `LIST` chunk between `fmt ` and `data` reads the same samples.
  - `sampleVoice peaks at the new voices' level, and take 1 is shorter by its ratio`. The take-1 length equals
    `Math.round(len0 / variantRatio(1))` ± 1. `cueSamples('click', { seed: 3, sample: true })[0] === 0`: the onset ramp
    applies.
  - `cueSamples plays the recording with sample: true and the synth without, unchanged`:
    - `cueSamples('click', { seed: 3, sample: true }).length === sampleVoice('click').length`;
    - `cueSamples('click', { seed: 3 })` is not that length;
    - `cueSamples('sub', { seed: 3, sample: true })` throws `cue "sub" has no recorded sample`.
  - `renderCues refuses sample: true on a cue with no recording`. The message names `cues[0].sample` and `"sub"`.
  - `a studio film's cues are marked sample: true where a recording exists, and a keynote film's never carry the key`. Use
    a studio statement film and a keynote one, each with `cues: [{ at: 1, cue: 'click' }, { at: 2, cue: 'sub' }]` and
    `sound: 'on'`.
    - Studio gives `[{ …click, sample: true }, { …sub }]`, where `'sample' in sub` is false.
    - In keynote no cue has the key.
  - `every sample file has one notices row: its path, cue, author, CC0-1.0, an https source and a 64-hex SHA-256`. The
    rows match `/^\| `scripts\/v2\/sound\/samples\/[a-z]+\.wav` \|/`. That first cell has `/` and `.`, so
    `cuts-notices.test.mjs:24`'s shader-row pattern does not pick these rows up. Assert that file still passes in Step 4.

- [ ] **Step 3: Run, expect FAIL** (no `samples.mjs`).

- [ ] **Step 4: Implement.**
  - **`samples.mjs`.** It walks RIFF chunks: `fmt ` must be PCM (1), 1 channel, 48000 Hz, 16 bits; then it reads `data`.
    Files are read with `readFileSync` from `new URL('./samples/', import.meta.url)` on first use.
  - **`synth.mjs`.** `checkCue` accepts `sample` only as `true` on a cue in `SAMPLED_CUES`.
  - **`cues.mjs`.** Mark the cues in `planCues`' final map.
  - **`studio.mjs`.** Set `samples: true` in `sounds`.
  - **Notices.** Add a section `## Sound samples (CC0-1.0)`. It names the motion-graphics repository and its commit, and
    has one table:

    `| File | Cue | Upstream file | Author | Licence | Source | SHA-256 of the upstream OGG | Changes |`

    Each Changes cell reads: `trimmed, peak-normalised to -3 dBFS, 48 kHz OGG (motion-graphics); decoded to 16-bit PCM mono
    48 kHz WAV (make-motion)`.
  - **README.** Add the licence row: `| CC0 sound samples from [motion-graphics](https://github.com/Barty-Bart/motion-graphics)
    (click, tick, whoosh, swoosh, chime and pop, played in make-motion's studio look; authors, sources and hashes in
    `skills/make-motion/THIRD_PARTY_NOTICES.md`) | CC0-1.0 |`. It does not contain `gl-transitions`, so
    `cuts-notices.test.mjs:72` still finds its own row.

- [ ] **Step 5: Run, expect PASS.**

  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-samples.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-walk.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-cues.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-synth.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-variants.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/cuts-notices.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/make-sound.test.mjs`

  In `sound-walk.test.mjs`, the `planCues` test now sees `sample: true` on its click and tick. Match them with
  `assert.partialDeepStrictEqual`, or compare `t` and `cue` only. That test is Task 1's own, so this is not an edit of an
  existing file.

- [ ] **Step 6: Commit (orchestrator).** Stage the six WAVs, the code, the test, the notices and the README, then commit
  `feat: studio plays vendored CC0 recordings for click, tick, whoosh, swoosh, chime and pop`, with the trailer.

---

### Task 3: Chapter whoosh, closing chime, gains, onset offset and ducking

**Files:**
- Create: `test/v2/sound-studio.test.mjs`
- Modify:
  - `scripts/v2/sound/events.mjs`: open events;
  - `scripts/v2/sound/cues.mjs`: rank, cue, checks, gains, onsets, `ducksCues`;
  - `scripts/v2/voice/master.mjs:446-459` (`mixGraph`) and its doc comment at :477-484;
  - `scripts/v2/run.mjs:263-272` (`soundSteps`) and `:344-362` (`soundFiles`);
  - `engine/looks/studio.mjs`;
  - `test/v2/make-sound.test.mjs`: one new test appended (no existing test edited).

**Interfaces:**
- Produces:
  - Events `{ kind: 'open', t, shot, show }`, for each shot after the first whose kind has an entry in `sounds.open`. The
    time is `t = entry.start - (lead ?? 0) + (share ?? 0) * entry.duration`.
  - `TIE_RANK.open = 0`.
  - `cueFor` maps an open event to `sounds.open[ev.show].cue`.
  - The gain becomes `gainDb = CUE_GAIN_DB + (sounds.gains?.[cue] ?? 0)`.
  - `export function clearOfOnsets(cues, onsets, gap) -> cues` (new objects). The rule: while any onset `o` has
    `|t - o| < gap - 1e-9`, set `t = o + gap`.
  - In `planCues`, planned cues only, and only when `film.voice !== undefined` and `typeof sounds.onsetGap === 'number'`:
    apply `clearOfOnsets(cues, heardWordSpans(timeline).map((s) => s.start), sounds.onsetGap)` before `placed()`. The
    author's own `cues` list is never moved: an anchor on a word is meant.
  - `export function ducksCues(film, { looks, modes }) -> boolean`: `film.voice !== undefined` and the look's
    `sounds.duck === true`.
  - `mixGraph`: when `cues.duck?.length > 0`, the `[c]` chain appends
    `asetnsamples=n=${SHAPING_FRAME_SAMPLES}:p=0` and `...duckFilters(cues.duck)` after its volume. Without it, the chain
    is byte-identical to today's.
  - `soundFiles`: `cueTrack` gains `duck` (the bed's envelope, `duckEnvelope(heardWordSpans(timeline), { seconds })`)
    when `steps.ducksCues(film)` is true.
  - Studio sounds, final:

    ```js
    sounds: {
      ...keynote.sounds,
      cut: Object.fromEntries(Object.keys(keynote.sounds.cut).map((name) => [name, null])), // the open whoosh is the only cut sound: no second whoosh on a zoom, blur or cross-zoom cut
      step: { click: 'click', hover: 'tick', move: 'swoosh' },
      open: { statement: { cue: 'whoosh', lead: 0.2 }, end: { cue: 'chime', share: 0.45 } },
      gains: { tick: -6, whoosh: -7.4, swoosh: -13.4, chime: -4.9, pop: -6 }, // dB on CUE_GAIN_DB: the spike's linear gains against click's 0.7
      samples: true, onsetGap: 0.08, duck: true,
    },
    ```

  - `soundsOf` checks:
    - each `open` entry is `{ cue, lead?, share? }` with a known cue, and finite `lead` and `share`;
    - each `gains` key is a known cue with a finite value.

    Messages name `look "<name>": sounds.open.<kind>` or `sounds.gains.<cue>`.

- [ ] **Step 1: Write the failing tests** in `test/v2/sound-studio.test.mjs`.
  - `a studio film whooshes 0.2 s before each chapter-card cut and chimes at 45% of the closing card`. Use a studio film,
    `sound: 'on'`, no voice, with shots:
    - `a`, a statement, `hold: 2`, `text: 'One'`;
    - `b`, a statement, `hold: 2`, `text: 'Two'`;
    - `close`, an end shot, `say: 'Try it.'`, `ask: 'harbor.example/board'`, `mark: 'Harbor'`.

    Build the timeline with `buildTimeline(withFilmDefaults(film, registries), { fps: 30, modes: registries.modes, kinds:
    registries.kinds })`. The cues hold:
    - `{ cue: 'whoosh', t: b.start - 0.2, gainDb: -19.4, pan: 0, sample: true }`;
    - `{ cue: 'chime', t: close.start + 0.45 * close.duration, gainDb: -16.9, pan: 0, sample: true }`.

    Shot `a` has no whoosh: it opens the film.
  - `a zoom cut into a chapter card plays one whoosh, not two`. Use the same film with `b.cut = 'zoom'`: exactly one
    `whoosh` lies within 0.5 s of `b.start`. Studio's `sounds.cut` keeps every registered cut's key, each null
    (`look-contract.mjs:102`).
  - `keynote sends no open event and no step event`. Take the same film in keynote: `soundEvents` has no `open` event.
  - `each studio cue sits at CUE_GAIN_DB plus the look's trim`. On the gate film, click is -12, tick -18 and chime -16.9.
  - `clearOfOnsets`:
    - `(1.00, [1.03], 0.08)` gives 1.11;
    - `(1.00, [1.03, 1.15], 0.08)` gives 1.23;
    - `(1.00, [0.90], 0.08)` is unchanged;
    - `(1.08, [1.03], 0.08)` gives 1.11;
    - the input array is not mutated.
  - `on the voiced gate film every planned cue is at least 80 ms off every heard word onset, and no two are closer than
    MIN_CUE_GAP` (Review Focus 2). Use `planCues(film, timeline, { prepared })` on the gate film, with its voice. Then:
    - every kept cue is ≥ `0.08 - 1e-9` from every onset in `heardWordSpans(timeline)`;
    - consecutive cues are ≥ `MIN_CUE_GAP - 1e-9` apart;
    - every kept `click` and `tick` is at or after its step event's time.
  - `a silent studio film keeps its cues on their events and does not duck them` (Review Focus 1). Take the gate film with
    `voice` deleted:
    - each click and tick is exactly at its step event's time;
    - `ducksCues(film)` is false.
  - `ducksCues: studio with a voice, not keynote with a voice, not studio without one`.
  - `the cue chain ducks when the cue track carries breakpoints, and is unchanged without them`. Call
    `mixArgs({ cues: { file: 'c.wav', duck: [{ t: 0, gainDb: 0 }, { t: 1, gainDb: -9 }, { t: 2, gainDb: 0 }] }, duration:
    3, loudness: { lufs: -16, truePeakDb: -1.5, lra: 11 } })`.
    - Its `-filter_complex` value matches `/\[0:a\]aformat=[^;]*volume=0dB,asetnsamples=n=\d+:p=0,[^;]*\[c\]/`.
    - The same call with `cues: { file: 'c.wav' }` contains `volume=0dB[c]`.
  - In `make-sound.test.mjs`, append
    `makeSound gives a studio voiced film a ducked cue track and a keynote one an unducked track`.
    - Load the gate film with `loadFilm`, then pass `{ ...loaded, film: { ...loaded.film, music: undefined, cues: [{ at:
      1, cue: 'click' }] } }`. The explicit cue makes a cue track in both looks.
    - Call `makeSound(that, loaded.timeline, {}, { log: () => {} }, work)`, where `work` is a `mkdtempSync` folder made as
      the file's other tests make theirs.
    - The result's `sound.cues.duck.length > 0`.
    - With `look: 'keynote'` in the same film object, set without revalidating, `sound.cues` has no `duck` key.

- [ ] **Step 2: Run, expect FAIL.**

- [ ] **Step 3: Implement**, as the Interfaces block says.
  - `cues.mjs` imports `heardWordSpans` from `./duck.mjs`, which is pure.
  - `run.mjs`'s `soundSteps` exports `ducksCues: cues.ducksCues`.
  - `ducksCues` reads the look as `planCues` does: `looks.get(film.look ?? mode.defaultLook)`.

- [ ] **Step 4: Run, expect PASS.**

  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-studio.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-walk.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-samples.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-cues.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-mix.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/voice-master.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-audio.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/make-sound.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/looks.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/look-contract.test.mjs`

  - The existing sound and master files pass unedited.
  - Task 1's `planCues` test still asserts exact times. It runs on the voiced gate film, so if the onset rule moved a
    cue, relax that one test to "at or after its event". It is this phase's own test, not an existing one.

- [ ] **Step 5: Commit (orchestrator).** Commit
  `feat: studio whoosh into chapter cards, closing chime, cue gains, 80 ms off onsets, cues duck under the voice`, with
  the trailer.

---

### Task 4: `spot`

**Files:**
- Create: `engine/kinds/walk-spot.mjs`, `test/v2/walk-spot.test.mjs`
- Modify:
  - `engine/kinds/walk.mjs`:
    - schema at :196-206, with `SPOTS_MAX = 6`;
    - `steeringFields` at :208;
    - `nameProblems` :68-79, `farProblems` :93-101 and `anchorProblems` :103-109, which gain the `spot` paths;
    - a new `spotProblems`, added to `shotProblems` at :143-145;
    - `expandWalk` at :173: spot nodes after `laid.nodes`, before `liftNodes`.
  - `engine/kinds/walk-time.mjs:62-89` (`walkProblems`).
  - `engine/kinds/walk-lift.mjs:33,42,101`: `export` only.
  - `engine/looks/studio.mjs` (`kinds.walk.spot`).
  - `references/examples/v2/gate-walk-studio.json`.
  - `test/v2/fixtures/timeline-examples.json`: regenerated only if `narration-shift.test.mjs` fails on the gate film's
    digest.

**Interfaces:**
- Consumes:
  - `walkSetup`'s `{ geo: { image, picture, viewport, stepBoxes }, data, plan }`;
  - `walkFrameTrack(plan, data)` (`walk-time.mjs:265`);
  - `anchorOf(shot, timing)` (`walk-time.mjs:97`);
  - `roundedRect(x, y, w, h, r)` (`devices/shared.mjs:191`, clockwise);
  - from `walk-lift.mjs`: `clipOf`, `grownBox`, `windowTrack`.
- Produces:
  - Studio `kinds.walk.spot = { blur: 7, wash: 0.6, radius: 14, line: 2, lineAlpha: 0.55, fade: 0.5, hold: 2.5,
    rowMargin: 16 }`. Blur, radius and line are canvas px at 1080p, scaled by `canvas.h / 1080`. `rowMargin` is page px.
    `lineAlpha` is the spike's 0.55.
  - `spotSpans(shot, timing, plan, spotData) -> [{ k, step, index, box: 'self' | 'row', start, held, end }]`:
    - `start` is `anchorOf(shot, timing)(at)`, else `plan.steps[index].act`;
    - `next` is `plan.steps[index + 1]?.start ?? Infinity`;
    - `held = Math.max(start + fade, Math.min(start + hold, next))`;
    - `end = held + fade`.
  - `rowBox([x, y, w, h], geo, rowMargin) -> [image[0] + m, y, image[2] - 2m, h]`, where
    `m = rowMargin * image[2] / viewport.width`.
  - `holePath([x, y, w, h], r) -> string`: a rounded rectangle wound counter-clockwise, so the nonzero fill leaves it
    clear inside a clockwise outline.
  - `spotNodes(shot, ctx, setup) -> node[]`. For spot k, a group `<shot>.spot<k>` with props `{ layer: true }` and an
    opacity track of 0 at `start`, 1 at `start + fade`, 1 at `held` and 0 at `end`. Its children, in order:
    1. `.blur`: an `image` of the whole picture at `geo.image`, on the take's frames (`walkFrameTrack`), with a constant
       `blur` track of `blur * s`;
    2. `.wash`: a `path` whose `d` is the picture's rectangle (clockwise) plus `holePath(box, radius * s)`, with
       `fill: look.palette.paper` and `opacity: wash`;
    3. `.crop`: an `image` at the box, on the same frames, with `clip: clipOf(box, geo.image, geo.picture)` and
       `round: radius * s`;
    4. `.line`: a `path` `roundedRect(...box, radius * s)` with `stroke: look.palette.accent`, `strokeWidth: line * s`
       and `opacity: lineAlpha`.

    `box` is `grownBox(stepBox, geo)`, widened by `rowBox` for `box: "row"`. `s = ctx.canvas.h / 1080`. The nodes ride the
    camera like the picture, so the hole, corner and line scale with a push. The blur is the node's `ctx.filter`
    (`engine/page/draw.mjs:355`).
  - Refusals, each `{ path, message }`:
    - a look whose walk data has no `spot`: `spot.<i>.step`,
      ``look "<name>" draws no spot: leave spot out``;
    - a step named by both a lift and a spot: `spot.<i>.step`, ``step "<id>" has a lift and a spot; keep one``;
    - an unknown step: the existing `nameProblems` message, at `spot.<i>.step`;
    - in `walkProblems`, a spot on a step with no drawn box: `spot[<i>].step`,
      ``spot on step <id>: the take has no box for it``.

- [ ] **Step 1: Write the failing tests** in `test/v2/walk-spot.test.mjs`. Use `expandWalk`, a `walkShot` with `spot`,
  and `walkFilm(…, { look: 'studio' })`.
  - `a spot fades in over 0.5 s from its step's act and holds until the next step starts or 2.5 s`. Put the spot on
    `hover`. Expected `start = plan.steps[3].act`, `held = Math.min(start + 2.5, plan.steps[4].start)`, `end = held + 0.5`.
    Sample the group's opacity: 0 at `start`, 1 at `start + 0.5`, 1 at `held`, 0 at `end`.
  - `a spot at past the next step's start fades in and straight out; the last step's spot holds 2.5 s` (Review Focus 4).
    - Put `at` 0.5 s after `plan.steps[4].start` on step `search`: `held === start + 0.5` and `end === start + 1`.
    - Put a spot on `add` with no `at`: `held === start + 2.5`.
    - For every span, `end > start`.
  - `the spot holds the box sharp in a blurred picture washed in paper at 0.6, outlined in accent with a 14 px corner at
    1080p`, on a 16:9 canvas where `s = 1`:
    - `.blur` has blur 7 and the picture's box, on the same frame track as `<shot>.screen.image`;
    - `.wash` has `fill === '#edeae4'` and opacity 0.6;
    - `.crop` has `round === 14` and the clip of the grown box;
    - `.line` has stroke `#c8412f`, width 2 and opacity 0.55.
  - `the wash's hole winds against its outline`. The shoelace area over the `M`/`L`/`Q` end points of `holePath` has the
    opposite sign to the outline's.
  - `box "row" spans the picture's width less 16 page px a side, at the step box's height`.
  - `a spot on a step the take has no box for is refused` (Review Focus 3).
    `walkProblems({ …walkShot(), spot: [{ step: 'open' }] }, {}, committed())` holds
    `{ path: 'spot[0].step', message: 'spot on step open: the take has no box for it' }`.
  - `spot in keynote is refused; a lift and a spot on one step is refused; a misspelt step gets did-you-mean`. Run the
    validator through `registries.kinds.get('walk').validate(shot, { look })`:
    - keynote with `spot: [{ step: 'hover' }]`;
    - studio with `lift` and `spot` both on `hover`; the lift's own studio refusal stays alongside;
    - studio with `spot: [{ step: 'hovr' }]`.
  - `seven spots are refused by the schema` (`maxItems: 6`), via `validateFilm`.
  - `the studio gate film's spot on hover expands and the slice tests still pass`. The test calls
    `gateTour('gate-walk-studio.json')`, finds `tour.spot0`, and checks its span against `plan.steps[3]`.

- [ ] **Step 2: Run, expect FAIL.**

- [ ] **Step 3: Implement.**
  - Write `walk-spot.mjs`.
  - Add the exports in `walk-lift.mjs`.
  - Add the schema entry:
    `spot: { type: 'array', maxItems: SPOTS_MAX, items: { type: 'object', additionalProperties: false, required: ['step'],
    properties: { step: { type: 'string', pattern: ID_PATTERN }, box: { enum: ['row', 'self'] }, at: ANCHOR } } }`.
  - Add `'spot'` to `steeringFields`.
  - Add the refusals.
  - Wire `spotNodes` into `expandWalk`. A spot whose step has no box draws nothing, as a lift does.
  - Set studio's `spot` data.
  - Add `"spot": [{ "step": "hover" }]` to the gate film's tour shot.
  - Run `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/narration-shift.test.mjs`. Only if it
    fails on the gate film's digest, regenerate the fixture with
    `node <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/helpers/example-timelines.mjs`, and say so in the
    report.

- [ ] **Step 4: Run, expect PASS**, with the walk files unedited:

  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-spot.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-frames.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-studio-camera.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-lift.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-lift-look.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-lift-overlay.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-kind.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-time.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-bleed.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/narration-shift.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/studio-look.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/purity.test.mjs`

- [ ] **Step 5: Commit (orchestrator).** Commit
  `feat: walk spot in studio: the step's box sharp in a blurred, washed picture`, with the trailer. If the fixture was
  regenerated, the commit says why.

---

### Task 5: The chapter card

**Files:**
- Create: `engine/kinds/chapter.mjs`, `test/v2/statement-chapter.test.mjs`
- Modify:
  - `engine/kinds/statement.mjs:55` (`statementProblems` gains `(shot, { look } = {})`) and `:419-423` (the chapter
    branch, after the blank check and before `compose`);
  - `engine/kinds/highlighter.mjs:27`: export `bandBox` only;
  - `engine/looks/studio.mjs`: `kinds.statement`.

**Interfaces:**
- Produces:
  - Studio `kinds.statement = { ...keynote.kinds.statement, chapter: { step: 3, span: 0.74, push: 0.72, maxZoom: 3,
    wash: { alpha: 0.2, from: 0.45, dur: 0.55 } } }`.
  - `chapterZoom(inkWidth, canvasW, data) -> number`, equal to
    `Math.min(data.maxZoom, Math.max(1, data.span * canvasW / inkWidth))`.
  - `blockInkWidth(layout, font, measure) -> number`: the widest line's ink, from `runInk` over its first to last word.
  - `washTrack(duration, wash) -> Track`: a reveal of 0 until `wash.from * duration`, then 1 at
    `wash.from * duration + wash.dur` (ease `outCubic`).
  - `expandChapter(shot, ctx, text) -> { nodes, camera, boxes, hero, background }`:
    - **Text.** `layoutText` sets the line centred in the display face at `sizeAt(look, data.step, unit)`, with
      `maxWidth = data.span * canvas.w`. The ink is centred on the canvas. The whole line shows from frame 0: no word
      tracks.
    - **Kicker.** `shot.kicker`, when given, sits above in the label face (mono in studio) at `sizeAt(look, 1, unit)` in
      `ink2`, centred, 28 units above the cap line.
    - **Wash.** For each `emphasisRuns` run, a `path` `<shot>.wash<k>` over `bandBox(...)`, with
      `fill: look.palette.accent`, `opacity: wash.alpha` and a reveal track of `washTrack`. It sits before the text node.
    - **Camera.** One layer, `[{ t: 0, x: 0, y: 0, zoom: 1 }, { t: data.push * duration, x: 0, y: 0, zoom: chapterZoom(...),
      ease: 'inOutCubic' }]`.
    - **Boxes.** `{ text: <ink box> }`.
  - A refusal: an `on` list on a statement in a look with chapter data gives `{ path: 'on', message: 'a chapter card
    (look "studio") draws no devices: leave on out' }`.
- Consumes: `sourceText` (statement.mjs, passed in as `text`), `emphasisRuns` and `bandBox` (highlighter.mjs),
  `wordTimes` (words.mjs), and `fontFor`, `sizeAt`, `fieldNode` and `heroId` (shared.mjs).

- [ ] **Step 1: Write the failing tests** in `test/v2/statement-chapter.test.mjs`. Use `expandShot(shot, 'studio')` and
  `expandIn` from `helpers/kinds.mjs`, with the fake `measure`.
  - `a studio statement is a chapter card: the whole line from frame 0, at scale step 3, centred`:
    - the hero text node's font size equals `sizeAt(look, 3, unitOf(canvas))`;
    - it has no word tracks hiding a word at t = 0;
    - its ink box's centre is within 1 px of the canvas centre.
  - `the camera pushes from 1 at 0 s until the text spans 0.74 of the width at 72% of the shot`. For
    `say: 'Every project, on one *board*.'`:
    - the layer's last key has `t === 0.72 * duration` and ease `inOutCubic`;
    - `zoom * blockInkWidth(...)` is within 1 px of `0.74 * 1920`;
    - `zoom > 1.3`, so the line is set small.

    If step 3 leaves the zoom at 1.3 or under, change studio's `chapter.step` to 2. Record it in the report; do not loosen
    the assertion.
  - `the emphasis gets an accent wash at 0.2, revealed left to right from 45% of the shot over 0.55 s, under the text`.
    `<shot>.wash0` has `fill === '#c8412f'` and opacity 0.2. Its reveal samples:
    - 0 at `0.45 * duration - 0.01`;
    - between 0 and 1 at `0.45 * duration + 0.275`;
    - 1 at `0.45 * duration + 0.55`.

    Its index in the node list is before the hero text's.
  - `no emphasis, no wash; two separate runs, two washes`.
  - `the kicker is mono, in ink2, above the line`. Its font family is `JetBrains Mono`, its fill `#5e594f`, and its y is
    above the text's cap line.
  - `a long line wraps inside 74% of the width and never zooms out`. Use a 180-character text: every line's width is ≤
    `0.74 * 1920` and the zoom is ≥ 1.
  - `on is refused on a chapter card`. The statement validator with `look` studio and an `on` entry gives the refusal
    above. Keynote with the same shot gives no such refusal.
  - `keynote's statement does not move`. `expandShot(shot, 'keynote')` has no `.wash0` node and no chapter camera layer.
    The full proof is the unedited files in Step 4.

- [ ] **Step 2: Run, expect FAIL.**

- [ ] **Step 3: Implement** `chapter.mjs`, the branch and the refusal in `statement.mjs`, the `bandBox` export and
  studio's data. `chapter.mjs` stays pure. `statement.mjs` grows by the branch and the refusal only, about 6 lines.

- [ ] **Step 4: Run, expect PASS.**

  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/statement-chapter.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/kinds-statement.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/statement-entrance.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/emphasis.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/keynote-kinds.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/studio-look.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/look-contract.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/walk-frames.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/narration-shift.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/purity.test.mjs`

  The gate film's `open` shot is a studio statement, so it becomes a chapter card. Its timeline does not change, because
  timing reads the say, not the picture.

- [ ] **Step 5: Commit (orchestrator).** Commit
  `feat: chapter card in studio: a small line the camera pushes to 74% of the width, an accent wash on the emphasis`,
  with the trailer.

---

### Task 6: Phase 2 gate (orchestrator, attended)

Not dispatched to an implementer. The render and the full suite are browser runs, and only one may run at a time.

- [ ] **Step 1: Fresh base.** Run `git fetch origin`. Note how far ahead of and behind `origin/main` the branch is.
- [ ] **Step 2: Full make-motion suite, once, serially, in the background.** Run `pgrep -fl chrome-headless-shell` first,
  and start only when it prints nothing. Then run
  `npm --prefix <repo>/plugins/portable-artifacts/skills/make-motion run test:serial`.
  Everything must pass except the 2 known `todo`s. A red test outside this phase's files means another look moved: stop
  and fix it.
- [ ] **Step 3: Render the gate film**, after the suite is done and `pgrep` is empty:

  `node <repo>/plugins/portable-artifacts/skills/make-motion/scripts/make.mjs <repo>/plugins/portable-artifacts/skills/make-motion/references/examples/v2/gate-walk-studio.json --out <repo>/.scratch/studio-p2/gate-walk-studio.mp4 --json`

  The film already has `sound: "on"`, its chapter card (shot `open`) and, from Task 4, `spot` on `hover`. Check:
  - **Loudness.** The JSON report's `audio.lufs` is within `LOUDNESS_TOLERANCE_LU` (1, `voice/master.mjs:44`) of -16. The
    master measures with ebur128 and applies one static gain; there is no loudnorm pass (`voice/master.mjs:12`). Record
    `audio.lufs`, `audio.truePeakDb` and `audio.cues`.
  - **Cues.** `audio.cues` is at least 3: two clicks, the hover tick, two swooshes (the first push and the last pull, about 0.335
    zoom each, over the 0.3 threshold) and the closing chime, less any that `MIN_CUE_GAP` dropped. This film plays no
    whoosh, because its chapter card opens the film and so has no cut. Task 3 tests the whoosh.
  - **Picture.** No finding about cut text. Read any creative composition finding on the chapter card (`dead-space`,
    `scale-contrast`; `engine/review/frame.mjs:617`); these record, they do not block. View the sheets (the fixture take is invented, so viewing is allowed):
    - the spot on hover is sharp inside a blurred, washed picture, and its outline has round corners;
    - the chapter card pushes in, and the wash sweeps under `board`.
  - **Silent copy.** Render one as well, from `<repo>/.scratch/studio-p2/gate-walk-studio-silent.json`: the same film with
    no `voice`.
- [ ] **Step 4: Notices present.** Run
  `node --test <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/sound-samples.test.mjs <repo>/plugins/portable-artifacts/skills/make-motion/test/v2/cuts-notices.test.mjs`.
- [ ] **Step 5: Review.** Dispatch one fresh reviewer (Opus, `effort: high`, report only) on the phase 2 commits:
  `git diff 470b850...HEAD`, where `470b850` is the branch head before phase 2.
  - Name the security lens for the WAV reader: it parses committed files only, so the lens is malformed-header handling.
  - Use the finding-stage sentence from `rules/ecc/common/code-review.md` verbatim.
  - Fix every CRITICAL and HIGH finding in one round (Sonnet, `effort: high`), each with a test that failed first.
  - List MEDIUM and LOW findings as known limits.
- [ ] **Step 6: Run what CI runs for the other areas, then push.** Each is one plain command:
  - `node <repo>/plugins/portable-artifacts/bin/sync-shared.mjs --check`;
  - `node --test "<repo>/plugins/portable-artifacts/shared/test/*.test.mjs"`;
  - `node --test "<repo>/plugins/portable-artifacts/bin/test/*.test.mjs"`;
  - `python3 -m pytest <repo>/tests/pytest`.

  When all are green, run `git push -u origin feat/make-demo-studio`. `plugin-version-guard` stays red until phase 3's
  bump, which is expected.
- [ ] **Step 7: The owner watches** the voiced and the silent gate film, and says yes or names what to change. A change
  goes back to the owning task, with a failing test first where a test can catch it. (The owner's standing order for this
  branch is a continuous run. If it still stands, the orchestrator reviews the film in the owner's place and says so in
  the hand-off.)

**Phase 2 is done when:**
- every task's tests pass, and the existing sound, walk, look, statement and notices tests pass unedited, except the two
  `KNOWN_CUES` pins in Task 1 and the fixture regeneration in Task 4, if any;
- the gate film renders at -16 ± 1 LUFS (report `audio.lufs`), with no cut-text finding;
- the reviewer leaves no open CRITICAL or HIGH finding;
- the owner (or, under the continuous-run order, the orchestrator) has accepted the gate film.

---

### Task 7: Hand-off into phase 3 (orchestrator)

- [ ] **Step 1: Write the hand-off** at `docs/superpowers/plans/<date>-make-demo-studio-handoff-p3.md`. Use the shape of
  `2026-12-04-make-demo-studio-handoff-p2.md`:
  - the status table, with the branch head and ahead/behind against `origin/main` after `git fetch origin`;
  - the test counts, with the commands and the commit;
  - "Every phase works like this";
  - "Rules that are easy to break", carried over, plus:
    - the samples are studio-only;
    - the notices rows must not start with a bare backticked name (`cuts-notices.test.mjs:24`);
  - "What exists", including the final studio `sounds`, `kinds.walk.spot` and `kinds.statement.chapter` values;
  - "Phase 2 findings that reach phase 3". At least:
    - the swoosh threshold is 0.3 zoom (ruling), so the 960x540 fixture sounds two swooshes; recheck on the 1440x810 capture;
    - `pop` is vendored with no trigger;
    - the kicker comes from `kicker`, not `label`;
    - docs for `spot`, the chapter card and studio sound are phase 3 Task 5's;
  - the phase 3 outline from the index plan;
  - "Left on this machine": `.scratch/studio-p2/`;
  - a starter prompt.

  Write machine paths as `<repo>` and `<scratchpad>`.
- [ ] **Step 2: Starter prompt** (in the hand-off, fenced):
  ```
  Continue make-demo studio at phase 3 (motion blur, drafting, release), on branch feat/make-demo-studio in the
  make-demo worktree. Read first: docs/superpowers/plans/<date>-make-demo-studio-handoff-p3.md, then
  docs/superpowers/specs/2026-12-04-make-demo-studio-design.md (sections 8 onward, Phases, Builder check), then
  docs/superpowers/plans/2026-12-04-make-demo-studio.md (phase 3 outline, Global Constraints). Write the detailed phase 3
  plan with superpowers:writing-plans from the code as it stands, build it test first (Sonnet, effort high, one task at a
  time), one Opus reviewer per task and at the gate, and finish with the release task and the PR.
  ```
- [ ] **Step 3: Commit (orchestrator):** `docs: make-demo studio hand-off into phase 3`, with the trailer. Push.
