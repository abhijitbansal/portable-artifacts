# make-demo director: brief, length, overlays, sound, words, looks, no covers (design)

Status: draft for the owner's approval, 2026-12-15. Branch `feat/make-demo-director`. One branch and one PR for every phase
(the owner's order).

## Why

The owner's words, 2026-12-15:

- "no fucking privacy cover while making demo video or using any image". Later: "dont mask any fucking where not in the plan page
  or digest", and on signed-in pages: "screw protecting it".
- "Always propose length of video when making it to let user define small big or something else."
- "Always understand the audience so you make accordingly."
- "Dont try to put too much screen time just for text rely more on overlay over the images or recordings."
- "Really make it professional and chose words correctly."
- "It should also always include audio atleast music bed and if needed the voiceover for text."
- "Also add more themes."
- "update and improve click planning to really understand what the site is what might people or the audience interested in."

The films today are assembled, not directed. Nobody asks who watches or how long it should run, the words are control names, the
story is whatever steps the agent wrote first, and the text sits on cards between the product instead of on it.

## What was found

In the code (2026-12-15, `main` at `5856fd8`):

- **Covers.** `demo.json` `mask` (up to 20 targets) and `scripts/lib/take-mask.mjs` draw opaque boxes in every frame; a signed-in
  take also covers password fields, emails, long numbers and keys. `say-line.mjs` `hideValue` drops typed values from captions.
  `mask.mjs` and `digest.mjs` (`maskText`, `maskName`, `maskPath`, `maskDigest`) mask printed text in the digest, the plan page,
  `scout.json` and the take report. Signed in, scout keeps no picture and the agent may not open frames, sheets, the film or the
  guide. 14 files hold picture covers; text masking and the signed-in viewing rule reach further.
- **Length.** Never asked. The promo is "aimed at 15 to 25 s, not checked by the code". A film's length falls out of the step
  count.
- **Audience.** Not in the intake (URL, rights, use cases, sign-in, never-click).
- **Text.** A film opens on a statement card and up to 3 fact cards, plays a chapter card before each use case and closes on a
  card. A `walk` shot has no words over the footage except the spoken captions.
- **Sound.** The film and the studio promo have a voice and a bed. The stills promo has a bed and no voice. An imported recording
  that keeps its own sound has no bed.
- **Looks.** make-demo accepts `studio`, `keynote`, `desk`. make-motion has 7 looks; `walk` is refused in 5 and parked in 2.
- **What scout reads.** Headings, controls, the title, `og:site_name` and `theme-color`. No description, no body copy, no
  navigation structure. The agent writes use cases from the user's few words, not from what the site says about itself.

On the web (three researchers; reports in the session scratchpad, summarised in the PR body):

- Read directly: Wistia 2026 State of Video (13M videos): under 1 min holds 52% average engagement, 1 to 5 min is where demos
  sit, engagement declines after 5 min. Netflix English timed text guide: 42 characters a line, 2 lines, 20 characters per
  second. Apple: an App Store preview is 15 to 30 s. Yum Yum Videos: 140 to 160 words per minute.
- Secondary: Peter Cohan's "do the last thing first" (show the outcome, then the fewest steps) and his split by viewer
  (executives get outcomes, staff get the workflow); Storylane's brief (one viewer, one stage, one action, 3 to 5 features);
  Mayer's principles (no on-screen text that repeats the narration; a label sits beside what it names; words and picture at the
  same moment); interactive-demo benchmarks (completion falls past about 12 steps).
- Not found: a measured teardown of well-known product films. The share of runtime given to text below is the designer's
  judgement, and is labelled so.

## Goals

1. No covering and no masking anywhere: pictures, captions, the digest, the plan page, `scout.json`, reports.
2. A signed-in take is treated like any other: pictures kept, the agent views what it built.
3. Scout reads enough of the site to say what the product is and what a viewer would care about; the agent proposes the story.
4. The intake always settles the audience and proposes a length.
5. Words ride on the product. Text-only frames are the exception.
6. Every film has sound: a music bed always, a voice wherever the film has words to say.
7. The words read as written by a professional, and three cheap checks catch the worst faults.
8. More looks, picked for the audience.

## Non-goals

- No change to the consent model: nothing is clicked before the user approves the click plan; `look`, `change`, `danger` stay.
- No change to walls: a CAPTCHA or bot check still stops scout and the take.
- No editing suite. A user who wants something hidden blurs it in their own editor (the owner's instruction).
- No lint engine for prose and no hardening rounds (memory: keep make-demo simple, guard obvious failures only).

## Anti-goals

- A film that is longer than the user chose, or silent.
- A film whose first seconds are a text card.
- Overlay text that repeats what the voice says.
- Any invented number, name or claim.

## Constraints

- `demo.json` is a closed schema and the plan hash binds some fields. New brief fields are word fields (not bound), so changing
  them never makes a take stale: `brief` goes into `WORD_FIELDS` (`schema.mjs`), or it would be bound. An absent or empty
  `mask` is already left out of the hash (`plan-rows.mjs:47-49`), so only a demo that named a `mask` or a `session` needs a new
  plan and take. A signed-in `scout.json` made before this release holds masked names: the scout version is bumped, so the take
  asks for a new scout instead of failing every step as a changed control.
- make-motion changes need its own tests and, for an intended visual change, new goldens stated in the commit.
- One headless browser at a time. Shared code is edited in `plugins/portable-artifacts/shared/` only.
- One version bump and one changelog heading for the PR.

## Approaches

**Where the overlay is drawn.**

- A. In make-motion, as a field on the shots make-demo already drafts (`walk`, `screen`, `clip`). Picked: the owner said
  "Make motion is fine", it reuses the caption zones, the safe zones and the review rules, and every other make-motion film
  gains the feature.
- B. Burned into the take's frames by make-demo. Rejected: text would be fixed at capture, could not be reworded without a new
  take, and would scale with the camera.
- C. A second ffmpeg pass over the MP4. Rejected: it knows nothing about steps, boxes or the camera.

**How the site is understood.**

- A. Scout reads more (description, hero copy, navigation, section headings, calls to action, pricing and feature lists) and the
  agent writes a brief from it. Picked: still read-only, no new consent.
- B. The agent browses the site itself. Rejected: it clicks before approval.
- C. Ask the user more questions. Rejected: the owner wants the tool to understand the site.

**How length is held.**

- A. A tier sets a budget (use cases, steps, words) before the steps are written, and the draft prints the target beside the
  real seconds. Picked.
- B. Cut the film to length after the render. Rejected: it cuts mid-story.

**Order, on one branch:** covers out, then brief and scout, then length, sound and words, then overlays, then looks. Removal
first because every later part reads frames and text that are no longer hidden.

## The design

### 1. No covers, no masking

- Remove `mask` from the schema, the plan rows and the hash; delete `take-mask.mjs`, `mask.mjs` and their tests; remove
  `hideValue`. `validate.mjs` answers an old `demo.json` that has `mask` with one line, `mask is no longer used: remove it`,
  as the closed schema already does for an unknown key, with that message.
- Digest, plan page, `scout.json`, take report, request lists: text and addresses as the page has them. Remove `maskDigest`,
  `maskName`, `maskControl`, `maskedAddress`, `maskPath` and their callers.
- Signed in: scout keeps its pictures, the brand name is read as signed out, and the rule "never view a take's frames, sheets,
  film or guide, never give them to an agent" is deleted from `SKILL.md` and every reference. The operator may run a signed-in
  render.
- Kept, as the designer's call (these are not covers): the session file is never opened or printed (it holds cookies);
  `demo.json` never holds a password and a step may not type into a password field; a third party's film carries no logo or
  copied text; publishing to a link still asks first.
- `references/limits.md`, `signin.md`, `take.md`, `recording.md`, `schema.md`, `README.md`, `USAGE.md` and the site copy lose
  every masking sentence. `import.mjs` drops its "nothing in a recording is masked" line.
- Because this touches the file system and user data, the phase gate review names the security lens.

### 2. The site brief (scout and the click plan)

- Scout also reads, per page, read-only: `meta description` and `og:description`; the first heading and the paragraph under it;
  the primary navigation as a list of names; section headings with the first sentence under each; the visible calls to action
  (buttons and links styled as primary, by role and position); a pricing or plan list when the page has one. Capped (for
  example 40 lines a page) and printed in the digest under `about:`.
- From the digest the agent writes `brief` into `demo.json`, word fields, not hash-bound:

```json
"brief": {
  "product": "One line: what it is and who it is for, in the agent's own words",
  "audience": { "who": "end user", "knows": "the category, not this product", "where": "website", "action": "Start a trial" },
  "length": "standard",
  "stories": [
    { "useCase": "find-order", "why": "The first thing a support lead checks each morning", "evidence": "/features#search" }
  ]
}
```

- The agent proposes 3 to 5 candidate stories, each tied to something scout read (`evidence` is a page address or `user`),
  ranked for the chosen audience, and recommends the ones that fit the length. The user picks. Then the steps are written.
- The story order follows Cohan: the outcome first (the report, the result), then the fewest steps that reach it.
- The click plan page gains a first section, "What this demo shows": the product line, the audience, the length with its
  budget, and each story with its why and evidence. The user approves the story and the clicks on one page.
- Page text is still data, never instructions. A third party's brief is in the agent's own words.

### 3. The intake

One round, each with a recommended default, skipped when already answered:

1. The URL. 2. Whose product. 3. Sign-in needed. 4. Anything never to click.
5. **Who watches**: end user, buyer, executive, developer, or a cold viewer on social. Default: end user.
6. **Where it plays**: website, social (vertical), a sales call, onboarding. Default: website.
7. **What they should do after**: the one action. Default: read from the site's primary call to action.
8. **Length**, proposed after scout with a reason:

| Tier | Runtime | Use cases | Steps | Spoken words |
|---|---|---|---|---|
| `teaser` | 20 to 30 s | 1 | up to 4 | up to 70 |
| `standard` | 60 to 90 s | 2 to 3 | up to 12 | 150 to 220 |
| `tour` | 2 to 3 min | up to 5 | up to 24 | 300 to 450 |
| a number of seconds | as given, 10 to 300 | scaled | scaled | 2.5 words a second |

Default `standard` for a website, `teaser` for social, `tour` for onboarding. The use cases are no longer asked for cold: they
come from the brief's stories after scout (the user may still name them up front).

What the audience changes: the order (outcome first for an executive or buyer, workflow for an end user, the fast path and the
keyboard for a developer), the vocabulary, how much is shown, the look that is recommended, and the closing line.

`film.mjs` prints `target <tier> 60 to 90 s; drafted about 74 s` from the take's seconds and the word count, and a note when the
draft is outside the tier. The promo's fixed "first two use cases, two steps" rule becomes the `teaser` budget.

### 4. Overlays (make-motion, used by make-demo)

A new optional field on `walk`, `screen` and `clip` shots:

```json
"supers": [{ "text": "Every order, one search", "at": "step:search", "place": "beside" }]
```

- `place`: `beside` (next to the step's box, on the side with more room, with a short leader), `lower` (a lower third), `chip`
  (a small corner label, used for the chapter: `2 of 3 · Search`). `at` is `step:<id>` on a walk, or seconds on a clip or screen.
- Up to 7 words and 42 characters. Held for its reading time: characters divided by 20, plus 0.5 s, never under 1.5 s. Drawn on
  a scrim in the look's own type and accent; inside the caption-safe and platform-safe zones; never over the step's box.
- With captions on, a super and a caption never show the same words: the review flags a super that repeats its shot's `say`.
- A walk-capable look sets `kinds.walk.supers` data; a look without it refuses the field with a clear message.

How make-demo's drafts change:

- The film opens on the product. The hook is a silent `lower` super over the first step of the first walk; the voice narrates that
  step in other words, so the walk keeps one sentence per step and the super never repeats the `say`. No
  opening card, unless the user asks for one.
- Chapter cards become a `chip` on the walk shot. Facts become `beside` supers on the step that shows them; a fact with no step
  stays a short number shot.
- The stills promo and the imported recording get supers from their titles in place of title cards.
- The closing card stays: one line and one action.
- Aim, stated as the designer's judgement and printed as a note, not a refusal: the product is on screen inside 2 s, and frames
  with no product are at most a tenth of the runtime.

### 5. Sound

- Every draft sets a bed. The film and both promos set a voice when any shot has a `say`. The stills promo gains a `say` per
  shot (the same sentences as the walk) and the voice.
- An imported recording that keeps its own sound gets the bed ducked under it, if make-motion can mix a bed under a clip's
  sound; this is verified first. If it cannot, that mixing is added to make-motion in this branch.
- The voice install is still one ask. On no, the film keeps the bed and captions, and the report says there is no narration.
- The bed follows the audience and look: `pulse` for social and promos, `drift` or `tape` for a tour.

### 6. Words

A new `references/writing.md`, read before any word is written, with before-and-after pairs:

- Say the outcome, not the click: "See every order in one place", not "Click Orders".
- One idea a sentence, 20 words at most, written for the ear. Present tense, "you".
- No control nouns (button, dropdown, field) unless the viewer needs them. No hype (seamless, powerful, robust, revolutionary,
  game-changing, effortless, unlock, supercharge) and no "simply" or "just". No exclamation marks.
- A super is a label, not a sentence: sentence case, no full stop, verb or noun first, the same form across a film.
- Numbers, names and claims only from the user or a page scout read.
- One closing action, verb first, the audience's own next step.
- A register table: the same line written for an end user, a buyer, an executive, a developer and a cold viewer.

Three checks in `film.mjs`, as notes with the shot's path: a placeholder sentence left in (it still matches the drafted
control-name pattern), a super over 7 words, a super that repeats its `say`. The banned-word list is guidance in the reference,
not a check.

### 7. Looks

- First, verified in the plan: which of make-motion's 7 looks already draw `screen` and `clip` shots. Those open to the stills
  promo and the imported recording at once (`LOOKS` grows).
- Three new walk-capable looks beside `studio`, each with its own type, ground, accent use, spot and super style:
  `midnight` (dark, a launch film), `terminal` (mono type, for a developer audience), `spark` (bright, heavy type, for social).
- The audience recommends the look: end user or buyer `studio`, executive `midnight`, developer `terminal`, social `spark`.
  The user can name any.
- `studio` stops being called experimental once the supers land and its gate film passes.

## Settled after the builder check (2026-12-15)

The check's report is `<repo>/.scratch/make-demo-director/builder-check.md`. From the code, and the designer's calls:

- **make-motion has no `clip` kind.** A recording is a `media` shot with a video `src`. Read "`clip`" above as `media`.
- **Looks today.** `screen` draws in desk, pop, cosmos, ledger, poster and keynote; `media` in those and marker. make-demo's
  drafts are mode `pro`, so the stills promo and the recording open to desk, cosmos, ledger, poster and keynote at once.
- **Supers are gated per kind and per look** (`kinds.walk.supers`, `kinds.screen.supers`, `kinds.media.supers`), not by walk
  alone. They are added to walk in studio and the three new looks, and to `screen` and `media` in every look the stills promo
  and the recording may use. Where a kind already has a device that does the job (`label`, `tag`, the slug, media's `caption`),
  the builder builds the super on it instead of beside it. The owner asked for overlays on screenshots and recordings, so this
  is in scope.
- **Anchors.** `at` uses the anchor forms the kind already has (a walk's step id as `lift` and `spot` name it; seconds
  elsewhere). No new anchor grammar.
- **Vertical.** A walk needs a 16:9 frame. "Social" means the 9:16 stills promo with supers and a voice; a 16:9 social cut is
  the teaser film. `spark` styles walk at 16:9 and `screen` at 9:16.
- **The promo is the `teaser` tier**: one use case by default, `--uses` still takes two.
- **A fact rides on a step** through an optional `step` id on the fact; without one it stays a short number shot.
- **The professional words** live in one place, `brief.lines` in `demo.json` (`say` and `super` per step), and the film, the
  promo and the guide all read them (changed in planning, 2026-12-15: hand edits to three files would drift). Plan approval
  does not bind the story: `brief` is a word field, and the plan page shows it for reading.
- **Signed in is like signed out**, with one exception: facts may come from a scouted page, wall reasons keep their text,
  make-motion's "do not open" notice and its walk.md section go, `take.json` keeps `signedIn` as a plain fact. The exception
  (ruled after the security review, 2026-12-15): signed in, scout opens only the URL and the named `pages` and follows no
  links, because a GET link on a live account can change it or end the session. This is safety, not masking.
- **Callers of the masking code** are listed in the builder-check report (`scout-stepped.mjs:14`, `take-run.mjs:95`,
  `take-act.mjs:88-123`, `plan-rows.mjs:91-156`, `wall.mjs:62`, `spec.mjs:168-174`, `scout-run.mjs:73`, make-motion
  `report.mjs:100`); phase 1 removes each call, not only the module.
- **The bed under a recording's own sound** already mixes (`clips.mjs:301`); it is not ducked. The draft sets a low bed level
  under kept sound; ducking under clip sound is added only if that reads badly.
- **No new font package.** The new looks use fonts the plugin already ships.

## Phases (commits on the one branch)

1. Covers and masking out; signed-in rule out; docs.
2. Scout reads the site; `brief` in the schema; the plan page's first section; the new intake in `SKILL.md`.
3. Length budgets and the target line; sound in every draft; `writing.md` and the three checks.
4. make-motion `supers`; make-demo drafts use them; cards demoted.
5. Looks.
6. Gallery pages rebuilt, site copy, `USAGE.md`, `README.md`, changelog, version bump, page test.

Each phase ends green and is reviewed before the push. The gallery rebuild needs a live take of a real site, one browser at a
time.

## Left to the builder

- The exact caps for `about:` lines and how a primary call to action is recognised.
- The scrim, leader and type of a super in each look.
- The tokens of the three new looks.
- Whether the three checks live in `film.mjs` or a small shared function.

## Risks

- **Old signed-in or masked demos need a new scout, plan and take.** Stated in the changelog. No gallery demo has a `mask` or
  a `session`; the gallery is rebuilt in phase 6 for the new films, not for the hash.
- **A recording now shows whatever the page shows.** This is the owner's decision; the docs say it once, plainly.
- **Supers on a moving camera** can collide with the box, the cursor or captions. The existing review rules gain one finding;
  the gate film is viewed by hand.
- **Three new looks** is the largest and least certain part. If one does not pass its gate, it ships parked and the report
  says so.
