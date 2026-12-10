# make-demo studio: directed walkthrough films (design)

Status: draft for the owner's approval, 2026-12-04, after the builder check. Branch `feat/make-demo-studio`.

## Why

The owner compared make-demo's films with two open-source video skills and found them worse:
[Barty-Bart/motion-graphics](https://github.com/Barty-Bart/motion-graphics) (MIT, CC0 sound effects) and
[lemomo-ai/lemo-opuscar](https://github.com/lemomo-ai/lemo-opuscar) (code MIT, docs and style prompts CC-BY-NC-4.0). Their words:
"this is worse than" those two. They asked for screenshots shown "full screen, not inside a browser tab", "better zooming and
quality", the references' features and design style, built better, with the sign-in option kept. After the spike they added:
"should have support for voice over using the make motion thingy".

## What was found (2026-12-04)

- **Neither reference captures the product.** motion-graphics `explainer-default` and opuscar `living-screencast` both rebuild
  the product's UI in HTML/CSS from its website. Then Playwright screenshots their own `seek(t)` page frame by frame (DPR 1,
  JPEG 95). motion-graphics adds motion blur with 4 sub-frames per frame and ffmpeg `tmix`. Their UI is invented, there is no
  sign-in, and copying a third party's text breaks make-demo's rules.
- **make-demo's pictures are not the problem.** A take is captured at 3x (`take-run.mjs:48`; 1280x720 is stored as 3840x2160,
  JPEG q90). A full-size frame of `docs/showcase/portable-artifacts/gallery/demo-walkthrough/video.mp4` (1920x1080) shows sharp
  text.
- **The loss is in the direction.** In both looks the take is drawn in a browser window that takes 63-67% of the frame's width
  (`references/walk.md`, Limits). There is a large title bar. Pushes onto a step are parked (`kinds.walk.pushes`, no look sets
  it). The camera never moves in, walk stops make no sound, and nothing gets motion blur.
- **The take already records what a camera needs.** Each step has `box`, `pointer`, `textPx` and its start, act and settle
  frames, on a 30 fps timeline (`references/take.md`). A camera driven by those works signed in, because nobody has to view the
  frames.
- **make-motion's `walk` shot already has the hard parts:** voice timing (step n plays on sentence n of a made voice), the drawn
  cursor and click ripple, lifts, marks, a camera with a context-region push (written but parked), the text-size finding and the
  signed-in notices (`engine/kinds/walk*.mjs`, 1263 lines).
- **Spike (throwaway, `.scratch/spike/`).** One hand-tuned page re-directed the owner's own `abhijitbansal.com` take:
  - the page fills the frame, with no window;
  - the camera pushes in to boxes, rides the scrolls and pulls back;
  - the cursor moves on gentle curves and dips with a ripple on click;
  - a spotlight on the paper ground: everything else blurred and washed out, the target outlined in the accent;
  - chapter cards on an airy paper ground, with a highlight sweeping across the key phrase;
  - CC0 clicks, ticks, whooshes and a chime, with 4-sub-frame motion blur.

  The owner: "looks good". The render was 32 s, 1920x1080, 42 s to render on 4 workers. Lessons:
  - Push in only on a step's target, and rest at zoom 1. A mid zoom at rest cut through headings.
  - A push onto a nav link must keep the hero's text whole, or crop clear of it.
  - The cursor stays on the take's real pointer. A camera that wants a tighter crop than the pointer allows frames the whole
    row instead.
  - A spotlight of a full row works at zoom 1.06. The ground wash must be the paper colour, not a dark dim.
  - The last frame of a step is `settleFrame - 1`. Frame `settleFrame` already belongs to the next step.

## Goals

1. A walk film fills the frame with the product. No browser window, no title bar.
2. The camera pushes in to each step's target, rides the action, and pulls back to zoom 1 between targets, from the take's data
   alone. Text is never cut by the crop at rest.
3. The cursor travels on a gentle curve, from the take's real pointer positions.
4. Spotlight: the one element that matters stays sharp, the rest is softly blurred and washed in the ground colour, and a thin
   accent outline marks it.
5. Chapter cards between use cases: one short line on an airy ground. The camera pushes into it until it spans about 75% of the
   width, and the key phrase gets a highlight sweep.
6. Every walk step has sound: a click on a click, a soft tick on a hover, a short whoosh on a large camera move, a chime on the
   end card. The samples are CC0, vendored from motion-graphics with credits.
7. Motion blur on fast camera moves, and only there.
8. Voiceover with make-motion's made voice: one sentence per step, the step timed to its sentence, captions on. The film also
   works silent or with a music bed, as today.
9. Signed-in takes work unchanged: the camera, the spotlight and the sound are computed from the take's boxes and pointers,
   never from looking at frames.

## Non-goals

- Redrawing the product's UI (the references' method).
- Mascots, characters, the 99 opuscar styles, 3D.
- Re-rendering saved DOM snapshots for vector-sharp zoom (approach C, below).
- Real-time screencast capture.
- New sign-in work. The current saved-session, `from-chrome` and `login` paths stay as they are.
- Hardening against hostile pages (the owner's standing rule: keep make-demo simple, guard obvious failures only).

## Anti-goals (a failure even if it works)

- Text cut by the crop's edge while the camera rests.
- Zoom past the take's own pixels (blurry upscale).
- A cursor that teleports, or sits where the take's pointer was not.
- A dark, muddy dim over the page.
- Any copied text from opuscar's CC-BY-NC docs or style prompts.
- A film that needs the agent to view signed-in frames to be directed.

## Constraints

- make-motion owns rendering. make-demo drafts `film.json` (`film.mjs`, `promo-draft.mjs`).
- Plugin rules: one `plugin.json` bump and one `CHANGELOG.md` heading per PR, the cover Revision and install sheet on
  `docs/index.html`, the README and USAGE. Gallery pages are rebuilt from their specs with `SOURCE_DATE_EPOCH`.
- TDD: each behaviour change gets a test that fails first. Goldens change only for an intended visual change, stated in the
  commit.
- One headless browser at a time. The per-skill browser suites run in CI.
- Playwright 1.64.0 is pinned. Add no new runtime dependency. The sound samples are files; ffmpeg is already required for a
  render.
- Third-party sound files carry their licences: CC0 only, credited in `THIRD_PARTY_NOTICES.md`, the way motion-graphics's
  `LICENSES.md` credits them.

## Approaches considered

### Pixel source (owner picked A)

- **A. Real capture, new direction (picked).** Keep the click plan, take and sign-in, and change the film. It works signed in,
  invents nothing and keeps the rules. Zoom is limited by the take's pixels: about 2x on a 1280-wide 3x take into 1920.
- **B. Redraw the UI.** The sharpest result and the freest camera, but it invents the UI, cannot run signed in, and breaks the
  no-copied-text rule for third-party sites.
- **C. A plus a DOM snapshot per step**, re-rendered so a zoom stays sharp at any scale. Needs a feasibility spike on Chromium
  snapshot fidelity. A larger build, so it is deferred.

### Where the direction lives (picked: inside make-motion)

- **A new look in make-motion that turns the walk shot into a directed shot (picked).** The voice, music, captions, cues,
  review, findings and signed-in rules come free. The walk engine already has pushes, a cursor, lifts and timing.
- **A standalone director page in make-demo, like the spike.** It would duplicate the timeline, voice, music, captions and
  review, and fork the sound and review code. Rejected.

## The design

### 1. A new look: `studio`

A light, airy look for product films, in the spirit of motion-graphics's explainer-default:

- a paper ground with a faint grid and a soft warm light;
- one accent from `brand.accent`, or ink when there is none;
- Inter or Geist (already bundled) for statements;
- calm cubic eases, no bounce.

`studio` is an **experimental** look that carries data only for the kinds a make-demo film drafts: `statement`, `number`,
`walk` and the end card. Every other kind is refused in `studio` with the existing "not supported by look" error. `walk` is
unparked in `studio` only once the owner has watched the gate film and said yes. `keynote` and `desk` keep the window frame as
they are. *(Builder's call: limits the look's size.)*

### 2. Full-bleed walk (`frame: "bleed"`)

A new `frame` value, and the default in `studio`. The take's picture covers the whole canvas at zoom 1. On a 16:9 take on a
16:9 film nothing is cropped. A take of another shape is cropped to fill, from its top, and that is noted. No title bar and no
window.

### 3. Pushes, unparked, with a text-safe rule

`studio` sets `kinds.walk.pushes: true`. A step's camera target is the context region that already exists (`walk-pose.mjs`).
Three changes from the spike:

- **Rest at zoom 1.** Between pushes the camera returns to the whole picture. A push is held for the step's act and settle, then
  released.
- **Studio timing.** These constants replace the parked push rules in `studio`:
  - a move takes 0.9 s;
  - the whole picture is established for 1.0 s, not 2.0 s;
  - a pull-back starts 0.6 s after the step's last frame;
  - when the next pushed step starts within 2.0 s of the current step's end, the camera glides from push to push without
    resting at zoom 1;
  - during a `scroll` step the camera rests at zoom 1 and the page scrolls under it;
  - the shot stretches only when even a glide cannot land before the step acts.

  *(Builder's call, from the spike's pacing.)*
- **Auto stops.** In `studio`, a walk shot with no `stops` gets one push per step that has a box and a pointer, plus a `whole`
  between steps. Steps with no box (goto, scroll, wait) stay whole. A shot that names `stops` keeps them.
- **Never cut text at rest.** The take does not hold text positions, so the rule works on what it has. The crop edge snaps to
  the picture's edge when it is within `snap` of it (exists today). The context region is grown to keep the whole box plus a
  margin of the box's own height above and below. The existing `walk-frames` slice test extends to the `studio` gate films, and
  `textPx` still drives the "push closer or lift it" finding.
- **The bar.** The rule must pass on the fixture's gate films. On other takes a slice during a push hold is a known limit,
  stated in `limits.md`. The take gains no new field. *(Builder's call: keep make-demo simple.)*

### 4. Cursor on a curve

The travel keeps its timing rules (`walk-cursor.mjs`). The path bows sideways by `sin(pi*k)`, up to 14% of the distance and at
most 60 page px, so it never moves in a straight robot line. The positions stay the take's pointers. The cursor's size scales
with zoom to the power 0.55, so it reads as a cursor and not a giant arrow at 2x.

### 5. Spotlight

A new walk field `spot`, 0 to 6 items of `{ step, box?: "row" | "self", at? }`.

- It holds the step's box sharp and blurs the rest of the picture by up to 7 px at 1080p.
- It washes the rest in the ground colour at 0.6.
- It draws a thin accent outline round the box, with a 14 px corner.
- It fades in over 0.5 s and holds until the next step starts or 2.5 s, then fades.
- `box: "row"` grows the box to the picture's full width (minus the page margin snap), for a list or table row like the spike's
  Cubby row.

It is the `studio` alternative to `lift`. A lift and a spot on the same step is refused. Signed in, it works from the box alone.

### 6. Chapter cards

A statement in `studio` plays as a chapter card:

- the line set small on the ground;
- the camera pushes in until the text block spans about 74% of the width, over the first 72% of the shot;
- the `*emphasis*` words get the look's emphasis mark, an accent wash at 20% that sweeps left to right over 0.55 s from 45% of
  the shot;
- an optional kicker above it, in a small mono face, read from the shot's `label`.

`film.mjs` drafts one chapter card before each use case, from the use case's `title` or `goal`.

### 7. Sound on steps

When `sound` is `on`, a `studio` walk plays cues on its own events:

- `click` on each click act;
- `tick` on each hover arrival;
- `swoosh` at reduced gain on a push or pull of more than 0.4 zoom;
- `whoosh` on the chapter-card cuts;
- `chime` on the closing card.

The existing cue names gain sample variants: CC0 files vendored from motion-graphics `sound-effects/sfx/` (click, tick, whoosh,
swoosh, chime and pop), credited per file. A new cue name, `tick`, is added. The samples play only in `studio`. Every other
look keeps its synthesised cues, so existing films and sound tests do not change. *(Builder's call.)* The voice ducks the cues the same way it ducks music today. Cues stay off word
onsets by at least 80 ms, shifted later if needed.

### 8. Motion blur

A look flag `motionBlur: { subframes: 4, minSpeed }`.

- A frame whose walk camera moves faster than `minSpeed` is captured as 4 sub-frames over half a frame (a 180-degree shutter)
  and averaged.
- Other frames are captured once.
- The cost is about 4x on moving frames only.

The builder picks where the averaging happens: in the page, as a canvas accumulate, or in ffmpeg on a marked range.

### 9. Voiceover

No new voice code. Voice is **on by default** (owner's choice, 2026-12-04). Before the first voiced film, the director runs
`doctor --for voiceover`, names the download (about 300 MB, once) and asks once. On no, the film is drafted with no `voice`,
keeping the music, the sound cues and captions. `film.mjs` in studio mode:

- drafts `voice` (the default made voice) and `music.bed`;
- drafts one `say` sentence per played step from the step's `intent` or its label, which the director rewrites for the ear (as
  `walkthrough.md` already says);
- turns `captions` on.

The film stays valid with `voice` removed. A narrated recording stays refused for walk, as today.

### 10. Capture

The default take viewport becomes 1440x810 at 3x (16:9; 4320x2430 stored). That is about 2.25x of push headroom into 1920
instead of 2.0x, and more of a page per frame. `demo.json` `viewport` still overrides it. The size cap (3 GB) is unchanged; the
builder checks that a typical take still fits.

### 11. make-demo drafting

- `film.mjs` drafts `look: "studio"` by default, `frame: "bleed"`, auto stops, chapter cards, voice, captions and sound `on`.
- **A new 16:9 studio promo** (owner's choice, 2026-12-04). `promo-draft.mjs` gains a 16:9 studio form:
  - a hook statement;
  - one short directed walk excerpt per use case, at most 2 steps each with push-ins and a spotlight, beat-cut to the bed;
  - a chapter-card line between excerpts;
  - the closing card;
  - about 15 to 25 s, voiced by default.

  The existing 9:16 promo of still screenshots stays as it is. A 9:16 walk stays the optional phase 4.
- `walkthrough.md` and `promo.md` change to match.

## Phases

Each phase is one session on `feat/make-demo-studio`, ending with a hand-off doc (`make-demo-phase-handoff` memory).

1. **Look and frame.** The `studio` look, `frame: "bleed"`, pushes unparked with auto stops and the text-safe rule, and the
   cursor curve. Gate film: the fixture take in `studio`.
2. **Spotlight, chapter cards, sound.** `spot`, the chapter-card statement, step cues with the vendored CC0 samples and their
   notices.
3. **Motion blur and drafting.** Motion blur; the `film.mjs` studio defaults with voice and captions; the 16:9 studio promo
   in `promo-draft.mjs`; the 1440x810 viewport; the docs. Re-record the Fernlane fixture take at 1440x810, with the same
   scripted approval of every row the gallery has always used for this invented fixture site. Rebuild the gallery
   `demo-walkthrough` and add the studio promo. The plugin bump and the changelog.
4. **Optional: 9:16.** A tall walk: the 16:9 take cropped to a column that follows the camera target, for Reels and Shorts.
   Only if the owner asks after phase 3.

## Verification

- Unit tests: auto stops, text-safe region growth, cursor curve bounds, spot timing and refusals, step-cue placement and the
  onset offset, the motion-blur frame selection.
- Gate films: a new 1440x810 Fernlane fixture take in `studio`, silent and voiced. The make-motion example take stays
  960x540 for its existing tests. The `walk-frames` slice test runs on the studio gate films.
- A side-by-side of the gate film against the spike (`.scratch/spike/directed.mp4`) for the owner.
- The page test after the gallery rebuild.

## Left to the builder

- The exact `studio` palette, grid and type values, within "airy paper, one accent".
- Where motion-blur averaging happens.
- How the existing `kinds.walk.lift` and `spot` share the compositor code.
- The sample gains and the ducking amounts, to measured loudness (−16 LUFS integrated, as today).

## Builder check (2026-12-04)

A fresh planner read the draft and asked six questions.

**The owner answered two:**

- **The promo:** a new 16:9 promo with walk clips; the 9:16 still promo is unchanged.
- **Voice:** on by default, asking once for the download.

**I settled four, marked "Builder's call" above:**

- the studio timing constants;
- the text-safe bar (the fixture gate films, plus a known limit elsewhere);
- the size of the `studio` look (experimental, four kinds, unparked on the owner's yes to the gate film);
- the CC0 samples in `studio` only, plus the new `tick` cue.

The re-recorded fixture take uses the scripted approval that the gallery's fixture outputs already use.
