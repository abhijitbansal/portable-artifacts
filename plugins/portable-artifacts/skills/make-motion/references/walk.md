# The walk shot

`walk` plays a take from make-demo as a shot: the real frames of a scripted walk through a product, in a browser frame, with the
steps timed to your words (full-bleed in the `studio` look). It is for showing a real product, not a drawing of one. Every picture of the product is a frame of the
take, drawn as stored. It is never redrawn and never enlarged past the take's own pixels.

**Parked.** `walk` is parked in `keynote` and `desk` until its look gate passes. A film that names it renders, with a note, and
the report's `kinds` lists it. `--list kinds` does not show it; `--list kinds --all` does. The experimental `studio` look draws
it without parking it, and so do `midnight`, `terminal` and `spark` (Looks built on the studio walk). Every other look refuses it. While it is parked the refusal ends "the looks that support it: none".

## The take folder

make-demo writes a take as `take-<n>/` with `take.json` and `frames/` (make-demo's `take.md` says what is in them). Put a copy
of that folder inside the film's folder, and name it in `src`. A signed-out fixture take sits beside the examples:
`references/examples/v2/walk-take` (five steps: `open`, `tab`, `search`, `hover`, `add`; 960 x 540 at 3x).

The take is untrusted input. make-motion reads it in Node before the page opens and refuses anything that breaks a rule. Nothing
is clamped or repaired. The error is at `shots[<i>].src` and names the take field that broke:

- `src` is a relative path to a folder inside the film's folder, after links are followed. Else: `src "../x" is not a folder inside the film's folder`.
- `take.json` is a regular file of at most 8 MiB, with `version` 1, `fps` 30, `mode` "stepped", a whole `scale` from 1 to 3, a
  `viewport` (320 to 1920 wide, 320 to 1200 tall) and `signedIn` true or false.
- `frames` lists 1 to 6,000 names of the form `<16 hex digits>.jpg` or `.png`. `steps` lists 1 to 200 steps with unique ids.
  Each step's `startFrame`, `actFrame` and `settleFrame` are in order and in range, and a step does not start before the one
  before it settles.
- Each frame is a regular file inside `frames/` (a link that leaves the folder is refused), at most 16 MiB, 3 GiB for the
  distinct frames together. Its first bytes and its header say the type its name says, and its header size is the viewport times
  the scale. The reader does not decode the picture.
- A film uses at most 4 different takes.

## Fields

| Field | Type | Meaning |
|---|---|---|
| `show` | `"walk"` | Required |
| `src` | string | Required. The take folder, relative to the film's folder |
| `steps` | 1 to 40 of `{ id, at? }` | Required. The take steps this shot plays, in the take's order. `id` is a take step id; `at` an anchor |
| `frame` | `browser` (default), `window`, `none`, `bleed` | The frame the picture is drawn in. `bleed` fills the canvas with no window, chrome or shadow; it is the default in the experimental `studio` look (Limits) |
| `stops` | 0 to 12 of `{ to, at? }` | Camera stops. `to` is `whole` or `step:<id>`; a step stop is refused in `keynote` and `desk` (Stops). `studio` allows step stops, times its own moves and refuses `at` on a stop |
| `lift` | 0 to 4 of `{ step, at? }` | Lift the step's box out of the picture |
| `spot` | 0 to 6 of `{ step, box?, at? }` | Hold the step's box sharp while the rest of the picture is blurred and washed (`studio` and the looks built on it; Spot). `box` is `self` (default) or `row` |
| `supers` | 0 to 8 of `{ text, step, place? }` | Short text laid over the moving picture, so the product stays on screen (`studio` and the looks built on it; Supers; `screen` and `media` shots take them too, without `step`). `text` is 1 to 42 characters, `step` a step of the shot, `place` `lower` (default), `chip` or `beside` |
| `title` | string, 1 to 40 characters | The browser frame's title. A `bleed` or `none` frame (`bleed` is the studio default) draws no title; the review says so |
| `on` | as every shot | Marks. Targets are `screen` and `step:<id>`; the default is `screen` |

The shot has no `url` field. Other fields as every shot (`say`, `cut`, and the rest: `references/schema.md`).

Example, on the fixture take:

```json
{
  "id": "tour",
  "show": "walk",
  "src": "walk-take",
  "title": "Harbor",
  "say": "Open the page. Open the activity tab. Type a number. Point at a card. Add a project.",
  "steps": [{ "id": "open" }, { "id": "tab" }, { "id": "search" }, { "id": "hover" }, { "id": "add" }],
  "stops": [{ "to": "whole" }],
  "lift": [{ "step": "hover" }, { "step": "add" }],
  "on": [{ "at": "sentence:2", "do": "circle", "target": "step:search" }]
}
```

The example circles the search field on its sentence: `sentence:<n>` counts from 0, so the third sentence is `sentence:2`.

## Timing

- Step n plays on sentence n. Give a step `at` to play it on an anchor instead (`references/schema.md`, Anchors). `at` in the
  `end` form is refused: the shot stretches to its steps, so its end is not known. In a shot with a `say`, the steps and the
  sentences must be the same number unless every step has an `at`. Else: `2 steps, 5 sentences: give each step a sentence or an at`.
- A step plays at the take's real speed (30 frames a second). Idle stretches are cut: where more than 15 frames in a row are the
  same file, the first 6 stay. The 10 frames before the step's click stay whatever they are (the cursor's travel starts earlier than that: Cursor and lift).
- A step's last frame holds until the next step starts, at least 0.5 s.
- If the step before it, with its hold, ends later than its sentence starts, the step starts then. An action longer than its
  words stretches the shot. The shot lasts until the last step's hold ends.
- A shot with no `say` plays its steps one after the other.
- A shot whose last stop is `whole` lasts until that stop has landed and the whole picture has held 1.5 s (see Stops). The shot stretches to fit.
- The last step's settled frame holds at least 2.0 s before the shot ends (the result is the walk's payoff), whatever the stops and
  lifts ask. The shot stretches to fit; no other kind's timing changes.
- A shot may play fewer steps than the take has, in the take's order. A take step skipped between two played ones is a finding
  (below). A step id the take lacks, or steps out of the take's order, is refused: `step "nope" is not a step of the take (it
  has: open, tab, search, hover, add)`, and `step "tab" comes after "add" in the shot but before "add" in the take: steps follow
  the take's order`.
- **In the `studio` look the camera times the steps (experimental).** A look whose walk data has `timing` (studio: move 0.9 s,
  establish 1.0 s, result hold 0.6 s, glide within 2.0 s) pushes in to each step that has a box and a pointer and is not a
  `scroll`. The whole picture holds 1.0 s after the incoming cut, then the push takes 0.9 s and lands on the step's start. A push
  that cannot land before the step's act starts the step later (the step stretches), so the act always happens in the push's
  close-up. A step's last frame holds 0.6 s; if the next push starts within 2.0 s of it, the camera glides from push to push,
  and it also glides when a pull-back would leave under 0.5 s at zoom 1 before the next push (`minRest`), so in practice a gap
  up to about 2.9 s glides. Otherwise it pulls back to the whole picture (0.9 s) and rests until the next push. `minRest`
  applies between two pushed steps only. A `scroll` step plays under a camera at rest.
  The last step's pull-back lands, then the whole picture holds 1.5 s before the shot ends. Keynote and desk have no `timing`:
  their timing is as above.

## Stops

A stop moves the camera over 0.8 s, eased in and out.

**A stop onto a step is refused for now.** `{ "to": "step:tab" }` gives, at `stops[<n>].to`: `a stop onto a step is parked: a push
can cut the page's rows. Use "whole" and a lift`. A push crops the picture, and the crop can cut through a row of the page. Keep
the whole picture, which is `{ "to": "whole" }` or no stop at all, and lift the step you want read: a lift crops the step's own
box and shows it whole. A look turns pushes back on with `kinds.walk.pushes: true`; only the `studio` look (experimental)
sets it, and keynote and desk keep pushes parked. The rest of this section says how a push behaves once one does.

- **The whole picture comes first.** No stop's move starts until the shot has shown the whole picture for 2.0 s after its incoming cut
  ends (the shot's own `cut`; with none, from the shot's start). The steps still play on their sentences; only the camera waits.
- `step:<id>` frames a *context region*, not the bare box: the step's box grown to at least 45% of the picture's width and height
  (keynote and desk use 70% wide and 45% high; studio's context is width .69, height .45 with `boxMargin` 1: the box plus one box
  height above and below it. In keynote and desk only, the shot's last step is 99% by 80% with no pad, since the result of the last
  click can appear anywhere: the page's width fills the frame, as large as the page's own margins allow, so the card the click adds is
  in frame whole and its text still reads; studio has no such rule and frames its last step like any other),
  centred on the box and kept inside the picture. The camera zooms to fit that region inside the look's title-safe pad (`pushPad`),
  never past the take's own pixels. It lands when the step starts, or at its `at`. A step with no box of its own counts as `whole`.
- Once the zoom fills the frame the pan is clamped so no ground shows beside the picture. A frame edge that would fall within 10%
  of the picture's own edge (the `snap` of the look) goes onto that edge: a page keeps its margin there, so no word is sliced. The
  fixture's gate films slice no word at any film frame of any stop hold or lift hold (`test/v2/walk-frames.test.mjs`; a mid-move frame
  may slice for a moment); another take's layout may still put an edge through text, so look at the sheets.
- `whole` goes back to the whole picture. With no `at`, the camera stays on the previous stop's step until its result has held
  1.0 s, then the move takes 0.8 s. A first `whole` stop with no `at` is the start of the shot and moves nothing. When the last stop
  is a `whole`, the shot holds the whole picture at least 1.5 s before it ends.
- A move never starts while a step's last frame holds (the 0.5 s after it ends), during a `scroll` step, or while a lift is up (until
  its card starts back). It starts later.
- A stop that cannot land before the next one starts moving is dropped, and is a finding.
- A stop or lift that names a step not in the shot is refused: `no step "serch" in this shot; did you mean "search"? (steps: open, tab, search, hover, add)`.
- **In the `studio` look the stops are made for you (experimental).** Leave `stops` out: the camera pushes to every step with a
  box and a pointer and pulls back after the ones that do not glide to the next push (Timing: it glides when the next push starts
  within 2.0 s of the step's last frame, or when the rest at zoom 1 would be under `minRest`). Name `stops`
  to choose: a step stop followed by another step stop glides, one followed by `whole` pulls back, the last one rests. The look
  times its own moves, so four things are refused: `stops.<i>.at`: `look "studio" times its own camera moves: leave out at`;
  `stops.<i>.to`: `stops follow the steps' order: "s0" comes before "s1" in the shot`; a step named by two stops, at the later one:
  `a step gets one stop: "s1" is named twice (stops.0.to and stops.2.to)`; and `lift.<i>.step`: `look "studio" draws no
  lift: leave lift out` (any look whose walk data has no `lift`). A step stop on a step with no box, or one that moves the
  camera nowhere, is a finding when you named it, and never for a stop the camera made. A text finding on a made stop is at
  `steps[<n>]`.
- **Motion blur (`studio`).** A look with `motionBlur` draws a walk frame whose camera moves faster than `minSpeed` canvas px per
  second (at 1080p) as the mean of `subframes` sub-frames over half a frame (studio: 4 sub-frames over 120 px/s, which is 4 px a frame at
  30 fps), so a push or a pull-back streaks instead of stepping. A blurred frame draws 4 sub-frames, so it costs several times a sharp one (estimated from the 4 draws, not timed). The first
  frame of a walk shot stays sharp (its sub-frames would start before the shot), and so does every frame in a cut window and every
  frame whose sub-frames would cross into one. Keynote and desk set no `motionBlur` and draw as before.

## Cursor and lift

- The cursor is drawn, an arrow in the look's ink with a paper keyline and a soft shadow so it reads on white, 5% of the canvas high
  (measured on the arrow's own path). It is on from the shot's first frame, at rest 62% across and 70% down the page until it travels to
  the first step that has a pointer and a box (a take with no pointer at all has no cursor); a rest point that lands inside a step's
  box goes just under that box. Each travel to a click takes at least
  0.6 s, ending on the step's act: it starts early, borrowing from the previous step's hold, but never before that step's act and never
  while a lift holds its card up (it waits until the card starts back down). A step that acts within 0.6 s of the previous one's act
  travels for as long as that gap allows. Every look dips the cursor to 0.9 of its size as it clicks (in keynote and desk never under 4% of the canvas height, also in the whole-picture
  pull-back); studio's arrow is 3% at zoom 1 and scales with zoom^0.55, and its dip scales with it. A `click` also draws a ripple: an outline ring (the look's `ripple`, ink on a wider paper keyline; 0.08 of the cursor's
  size thick, about 4 px at 1080p) that starts 1.6 times the cursor's size and grows outward to 2.6 times over 0.45 s, fully opaque
  for its first 0.15 s and then fading, so it is seen, and the clicked label stays readable inside it. After a click the cursor
  stays exactly on the clicked spot until the step's result is on screen (the step's last kept frame) and 0.3 s more, so the click
  reads as a click, then eases over 0.3 s to a point one cursor size down and right of it (kept inside the picture), so the label it
  clicked reads during the hold; when the next travel must set off before that ease can finish, the cursor goes straight from the
  click into that travel, with no ease. After a hover it stays on the card (a lift needs it there). A step with no box leaves the cursor
  where it was. It never leaves the frame.
- In the `studio` look (experimental) the cursor is made for a camera that pushes in (the look's `kinds.walk.cursor`). It is 3% of
  the canvas high at zoom 1, and grows with the camera's zoom to the power 0.55, so a push to 1.6 draws it 1.3 times larger, not
  1.6: it stays readable without growing as fast as the page. Its travels bow on a gentle arc instead of the keynote curve: sideways
  by sin(pi k) times 14% of the distance, at most 60 page px at the middle of the leg, and none at either end, so the pointer still
  starts and lands exactly on the take's own points. A move off a clicked label stays straight. Looks without `cursor` data keep
  the 5% arrow, the keynote curve and a scale that never rises above 1.
- A lift crops the step's settled frame at the step's box grown by 3 page px on each side (clamped to the frame, so the card's own
  border comes along), drawn through a rounded rectangle of the look's `lift.radius` plus 3 (page px; the page's own card corner, kept
  concentric), so no square corner shows; the crop never shows a pixel outside that box. It comes up over 0.4 s from `at`
  (default 0.5 s after the step ends), scales to 1.08x (1.04x at the whole view, with the camera at zoom 1: the look's `wholeScale`, so
  the raised card keeps 10 px off its neighbours), rises (the look's `rise`, `wholeRise` at the whole view, held to 60% of the card's
  own growth so the raised card still covers its slot), holds for the look's hold (1.2 s), and goes back over 0.4 s. It carries a clear
  shadow of the look's own. The whole framed window, title bar included (not the ground round it), dims under a scrim of 0.3 with no
  hole, rising with the card and leaving as it returns: the card's own slot is dimmed too and the raised card covers it, so no
  outline of the slot shows (`keynote` and `desk`: `kinds.walk.lift`).
- The camera eases its zoom down with the card so the card can scale within the take's own pixels (camera zoom at most the native zoom
  over the card's scale), and keeps the whole card inside the title-safe pad. At every frame the card's scale is held to the native
  zoom over the camera's, so a lift never draws past the take's own pixels; a take with no room to zoom keeps the camera and the card
  at 1x. The lift's seconds count in the step's hold. A lift on a step the take has no box for is refused:
  `lift on step open: the take has no box for it`.

## Spot

A spot is the `studio` look's way to point at a step (`kinds.walk.spot`; `keynote` and `desk` lift instead). From the step's act
(or `at`) the whole picture blurs by 7 px and washes in the paper colour at 0.6, except the step's box, which stays sharp inside a
2 px accent outline (alpha 0.55) with a 14 px corner (blur, corner and line are canvas px at 1080p, scaled by the canvas height). The box
is the step's box grown by 3 page px a side; `"box": "row"` widens it to the picture's width less 16 page px a side, at the box's height.
The spot fades in over 0.5 s, holds until the next step starts or 2.5 s (whichever is sooner, never under the fade), and fades out
over 0.5 s. A spot's end counts in the shot's length, as a lift's does, so the shot stretches and the spot is never cut.

```json
"spot": [{ "step": "hover" }, { "step": "add", "box": "row", "at": "sentence:5" }]
```

Refused: a spot in a look that draws none (`look "keynote" draws no spot: leave spot out`); a lift and a spot on one step (`step
"hover" has a lift and a spot; keep one`); a step not in the shot (with a did-you-mean, as for stops and lifts); a spot on a step the
take has no box for (`spot on step open: the take has no box for it`); more than 6 spots.

## Supers

A super is a few words on the picture itself (`kinds.walk.supers`, `studio` and the looks built on it), in place of a text card between shots. It starts
when its step acts and shows for `max(1.5, characters / 20 + 0.5)` seconds, fading in and out
over 0.3 s. A super longer than its step's hold stretches the hold, as a lift does: the next step waits, and the shot lasts until the
last super is gone. One super shows at a time in each place; a later one waits for the earlier one's end plus 0.2 s.

| `place` | Where it stands |
|---|---|
| `lower` (default) | A lower-third line at the left margin, in the safe area and above the caption band, so a caption and a lower super never share a band. The caption zone steps round it |
| `chip` | A pill in the top left corner of the safe area, 60 units in (`kinds.walk.supers.chipCorner`, opposite the logo's corner) |
| `beside` | Next to the step's box on the side with more room, kept inside the safe area, with a leader line to the box's edge. It follows the box through the camera |

Every place is the look's display face at weight 700 (`studio`) on a solid plate in the colour opposite the page's (an ink plate, card-coloured text), so the text reads on any picture. The size is the look's own type scale step times the unit (the short side over 1080): a `lower` is step 2 (48 units in `studio`), a `chip` and a `beside` step 1 (34), so a super is bigger than the caption's label. A lower and a chip are pinned to the frame, not the picture, so the walk's push and pan never move them; a text longer than the safe width wraps. A super is drawn
over the spot and under the cursor.

```json
"supers": [{ "text": "Every order, one search", "step": "search" }, { "text": "New", "step": "tab", "place": "chip" }, { "text": "One click to add", "step": "hover", "place": "beside" }]
```

Refused: a look that draws no supers (`look "keynote" draws no supers on walk: leave supers out`); more than 8 supers; a text over 42
characters; a step not in the shot (with a did-you-mean); a `place` that is not `beside`, `lower` or `chip`; two supers on one step in
one place; a `beside` super on a step the take has no box for (`beside super on step open: the take has no box for it`).

The review's `super-covers` (creative: it never fails a build) says a `beside` super's plate lies over its step's box, or that a
spoken caption could find no place clear of a super. Shorten the text, put it on another step, or give it another place.

### Supers on `screen` and `media`

The `screen` kind (a screenshot) and the `media` kind (a photo or a video clip) take `supers` too, in `desk`, `cosmos`, `ledger`,
`poster`, `keynote`, `midnight`, `terminal` and `spark` (`kinds.screen.supers`, `kinds.media.supers`; `pop`, `marker` and `studio` refuse them: `look "pop" draws no
supers on media: leave supers out`). The plate, the type scale and the safe area are the walk's. The shape is `{ text, at?, place? }`, up to 8, `text` 1 to 42
characters, `place` `lower` (default) or `chip`; there are no steps, so `beside` is refused (`beside needs a walk step`) and so is `step`.
`at` is the second of the shot the super starts on (a number, 0 or more). A super without `at` plays in its place's order from 0.4 s in,
each for the hold above, a later one waiting 0.2 s for the earlier. Two supers of one place may not overlap in time (the later one's `at`
is refused, naming the seconds).

```json
{ "show": "screen", "src": "assets/report.png", "say": "The total sits at the bottom.", "supers": [{ "text": "Every order, one search" }, { "text": "New", "at": 3, "place": "chip" }] }
```

A screenshot or a photo stretches to its last super, as a walk does (a `hold` or the narration may make it longer). A clip is never
stretched: a super that would end after the clip's `out` (or after the shot, or the decoded clip) is refused, naming the seconds. A
film narrated by one recording refuses supers (a shot cannot stretch to them). On a `media` shot with a caption, a `lower` super stands
above the caption card. The review's `super-covers` also says a super lies over a mark of its shot (a highlight or circle from `on`).

## Looks built on the studio walk

Three experimental looks take `studio`'s walk (the full-bleed take, the camera that pushes to each step with motion blur, the spot and the
supers) and dress it for one audience. Each is hidden like `studio` (`--list looks --all` shows them) and draws `statement`, `number`,
`end`, `walk`, `screen`, `media` and `free`; each has a gate film in `references/examples/v2/` that reuses the `walk-take` fixture.

| Look | Modes | For | Ground and type | Accent | Gate film |
|---|---|---|---|---|---|
| `midnight` | `pro` | An executive or launch film | Near-black cool ground (`#0b0f1a`), off-white text, Geist Variable as in `keynote`; the spot's glow is the accent at low alpha | One cool blue | `gate-midnight.json` |
| `terminal` | `pro` | A developer audience | Dark slate ground (`#14181d`), JetBrains Mono at 400 for every role, a faint grid, square corners | One amber | `gate-terminal.json` |
| `spark` | `pro`, `viral` | A social film | One flat yellow ground (`#ffd60a`), near-black type in `pop`'s heavy extra-condensed caps, large supers, `pop`'s springy entrances; draws `screen` at 9:16 | One blue | `gate-spark.json`, `gate-spark-tall.json` (9:16) |

Limits: no look has a block caret after a super's text (write the character in the film's text, as `gate-terminal.json` does with `█`); a
`chip` is always a full pill, and a screen frame's corners come from the engine, so `terminal` is square in its plates, spot and cards
but not in those two.

## Marks

`on` works as on any shot, with the target `step:<id>`: the device aims at that step's whole box. A step with no box of its own is
the whole picture. The default target is `screen` (the frame). Devices: `--list devices`. A mark is on a step's box, not on one
number inside it.

A mark aimed at a step is cleared: it fades out when the next played step starts, or 2.0 s after it is drawn if that is sooner, and it
is never left up over a lift (it clears as the lift starts). A mark never starts to draw before its step acts: its landing moves
later, so its first stroke is on the step's act. The look styles it as an overlay (`kinds.walk.mark`): a `circle` on a step is an ink
ellipse drawn on by the circle device (in `keynote` a clean ellipse; in `desk` the hand circle), centred on the step box with radii of
1.25 times half the box, and at least 8 units past each side. On a wide, short box (a search field) the ellipse crosses the box
near its two ends: mark a small control, or lift the field instead. Both keep out of the title-safe pad of the frame while the
camera rests (on the old step stops, parked, a wide ellipse can reach past the frame's edge). A mark aimed at `screen` is the device as built. The draw-on lands on `at`, so aim the mark at the sentence of its step
(`sentence:<n>` counts from 0).

## Findings

The review reports these. They are advice, never errors. Each says what to change.

| Finding | What to do |
|---|---|
| `step "<id>": page text of <n> px shows at <m> px at its stop; push closer or lift it` | The page's text shows under 26 px (on a 1080 px tall canvas) at that stop. Push onto a smaller box, or add a `lift`. In `studio`, which has no lift, the message ends `push closer or spot it`: add a `spot` |
| `step "<id>": page text of <n> px shows at <m> px at its stop; the take's own resolution stops the push at <z>x; lift it instead` | The push cannot go further. Add a `lift` of that step (in `studio`, the message ends `spot it instead`: add a `spot`) |
| `step "<id>"'s action leaves the frame` | The step's box, or the pointer at its click, is outside the camera's view while it runs. Move or drop the stop before it |
| `a <frame> frame has no title row, so the title is not drawn; use frame "browser" or "window", or remove it` | The shot sets `title` on a `bleed` or `none` frame (`<frame>` is that name; the studio default is `bleed`). Set `frame` to `browser` or `window`, or drop the title |
| `super-covers` (creative; the review's rule id, with the shot named) | A `beside` super's plate lies over its step's box, or a spoken caption found no place clear of a super. Shorten the text, put the super on another step or another place, or turn captions off |
| `take step "<id>" is not in this shot's steps: the film jumps across it` | Add that step, or accept the jump |
| `stop <n> has no room to move` | The stop leaves the camera where it was. Remove it, or aim it at another step |
| `stop <n> cannot land before stop <n+1> starts moving, so it is dropped: give the stops more time apart, or remove one` | Give the stops an `at` further apart, or remove one |

The text finding needs the step's `textPx` from the take (make-demo records it). A step with no `textPx` gets none. On a 3x take
the push is capped where the text already shows at three times its page size, so the finding fires only for text under about
9 px; for small text on such a take use a `lift` (a `spot` in `studio`).

## Refusals

- A canvas that is not wide: `walk needs a wide frame (16:9) for now` (at `show`). A tall film (`9:16`) is refused.
- A film narrated by one recording: `walk cannot play in a film narrated by one recording: its shots cannot stretch to their steps; use a made voice, or no voice`.
- A look that has no `walk` data: `kind "walk" is not supported by look "pop"; the looks that support it: none`.

## Limits

16:9 only. Not in a film narrated by one recording. A stop onto a step is refused in `keynote` and `desk` (Stops): the whole
picture and lifts only; `studio` pushes to every step by itself.
No captured parts: a lift is a crop and no sharper than the frame. Idle
means identical frame files, so a blinking caret or a spinner plays at real speed. Keynote and desk walk shots make no sound; in `studio` with `sound: "on"` a walk sounds its clicks, hovers
and camera moves. The longer list: make-demo's `limits.md`, "The walk shot".

The window is as large as fits the room at the look's `wideShare` (0.88 of the room's width): for a 16:9 take on the gate films the room's
height (the look's grid margin) is what limits it, at 63% of the frame's width in `keynote` and 67% in `desk`, so a wider `wideShare`
changes nothing until the take is wider than 16:9.

`frame: "bleed"` is the default in `studio` and may be set on a shot in any look with a still camera. The take is scaled to cover the
canvas, centred across and anchored at its top, so a take of another shape than the film is cropped from its top: a 4:3 take in a
16:9 film loses the bottom 25% of its height. The review says so (`the take is 960x720 page px, not the film's shape: ...`);
record the take at the film's shape to lose nothing. A look whose camera drifts (`keynote`, `desk`) refuses it:
`frame "bleed" needs a still camera; look "<name>" drifts`, at `frame`. The picture is as large as the canvas, so `wideShare` does not apply.

A studio push keeps its box and one box height above and below it (`context.boxMargin` 1, in box heights; `contextRegion`'s fifth
argument), so a line of text beside the box is not cut by the frame's edge. The values were tuned on the studio gate film
(`gate-walk-studio.json`, on the fixture take at 960x540, 3x): `context` width 0.69, height 0.45, `boxMargin` 1, `pushPad` 76 and `snap` 0.1.
With them no frame of any push hold or rest cuts a word of the fixture page (`test/v2/walk-frames.test.mjs`). On the fixture the
Activity tab, search and add push to the same zoom (a 1.5x cap leaves none that frames tab, search and add apart), so the search push
shares the tab's pose and moves nothing; its box stays whole in the held frame. On takes other than the fixture's, a push hold can
slice a line of text at the frame's edge: the take holds no text positions. `timing.minRest` (studio 0.5 s) turns a pull-back into a
glide when it would leave the camera under that long at zoom 1 before the next push.

Known limits the engine cannot fix (the take or the product decides them):

- The take's viewport can crop the page's last row at the bottom edge of the window: record at a height that holds the list's end.
- A tab that changes only a subtitle (the fixture's Activity tab) shows little change at the whole view: name the change in the words, or pick a step that changes the page.
- Small product text (card sublines, list times, about 10 to 12 px at 1080p) stays small at the whole view, and is unreadable at phone size: lift the step you want read.
