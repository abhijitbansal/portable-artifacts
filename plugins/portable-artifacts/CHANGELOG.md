# Changelog

All notable changes to the `portable-artifacts` plugin. Newest first; the version is the one in
[`.claude-plugin/plugin.json`](.claude-plugin/plugin.json). Dates are the commit dates in this repository's history.
Entries for 0.4.0 to 0.7.0 name only what the commit subject of that release says.

## [Unreleased]

## [2.9.3] - 2026-12-31

Slide decks keep their place on a slow machine, and a scroll story's diagram comes back after printing. A page you built before
keeps the old behaviour until you build it again.

### Fixed

- **make-explainer slide decks: the keys go on from the slide you asked for.** On a slow machine a deck could take a slide it was
  only passing for the current one. The counter then showed that slide, and the next arrow key went on from there.
- **make-explainer slide decks: a resized window keeps its slide.** A deck resized just after it scrolled could move to the next
  slide.
- **make-explainer scroll stories with a diagram:** the diagram returns to its step after printing, also when the browser
  reports the end of printing before it is back in screen mode.

## [2.9.2] - 2026-12-30

Clearer rules for the agent on secrets and on changes to your machine, after the skills.sh scanner Snyk marked make-dashboard
HIGH. No scripts changed: the skills build the same pages and films.

### Behaviour changes to know about

- **You handle database passwords, not the agent.** In make-dashboard, the agent is told never to ask for a Postgres or MySQL
  connection string, and never to read or print it. For a scheduled page, you write the env file that holds it.
- **A schedule is installed only after you say yes.** The agent shows you the crontab line or launchd plist first,
  and keeps the crontab entries you already have.

### Changed

- make-demo's sign-in guide says that you type your own sign-in, and that the agent never asks for a password, a code or a cookie.
- make-explainer says that you set `PA_IMAGE_API_KEY` yourself and that the agent never asks for it or prints it.
- All six skills say that the optional agent files in your home folder are written or updated only if you agree.

### Security

- make-dashboard's lockfile moves `semver` from 7.8.5 to 7.8.6, which fixes a slow-pattern denial of service in version range
  parsing (GHSA-rfgr-cjwv-66j6). Run `npm ci` in the skill folder again to get it.

## [2.9.1] - 2026-12-22

The skills and what they build are unchanged. This release moves two folders so that the plugin can be listed in Claude's plugin
directory.

### Behaviour changes to know about

- **The installer moved from `bin/` to `tools/`.** `node plugins/portable-artifacts/bin/install.mjs` is now
  `node plugins/portable-artifacts/tools/install.mjs`, with the same arguments. `/plugin install` and `npx skills add` are
  unchanged. The doctor in an older copy still prints the old path: update the skills first. claude.ai refuses a plugin that has a `bin/` folder, and Claude Code listed four developer scripts from it.
- **The gallery is in its own repository,**
  [portable-artifacts-gallery](https://github.com/abhijitbansal/portable-artifacts-gallery). Its 207 MB of films, pages and specs left
  `docs/showcase/` here (git history keeps them, so clone with `--depth 1` for a small download). An old site address opened in
  a browser goes to the new one; links to the files on github.com do not.

### Added

- A plugin icon (`.claude-plugin/icon.png`).

## [2.9.0] - 2026-12-21

Pages and decks you rebuild after updating look different, with no change to your spec: make-explainer's default page has a rhythm
of widths and bands, the six older themes have a character of their own in all four page skills, and `dusk` has new art. New in
this release: opt-in scroll stories for explainer pages, a scroll mode for decks, three themes (`depot`, `exposure` and `copper`),
a scroll setting for make-diagram stories, and extra `check.mjs` passes for scroll pages.

### Behaviour changes to know about

- **The default look of your pages and decks changed.** Nothing in a spec has to change, and a rebuilt page keeps its words and
  data. Open a page you built before and one you build now side by side if the look matters to you: the changes below apply to
  every page and deck built with 2.9.0.
- **make-explainer's default page has a rhythm.** Text sections keep a reading width of 46rem (736 px, down from 832 px). Wide
  sections (numbers, cards, comparisons, tables, risks, charts, diagrams, scenes, images and clips) fill the column. A quote runs
  full width as an inverted band. Two or more clips or images in a row become one band with their pictures aligned in pairs. The
  large section numeral now sits only on a titled wide section (a quote has none), so a page with 14 sections shows about 7 numerals, not 14
  (in `dusk`, `press`, `poster`, `depot` and `copper`, the themes that draw one).
- **`dusk` art is new.** The soft orbs, blobs and waves are gone. The hero and a deck's title and closing slides carry a crayon
  drawing in warm wax: a hatched sky, a burning horizon, dark land in long pressed strokes, paper showing through and a few
  embers. The same title still gives the same picture, nothing is fetched, and each drawing is about 31 to 33 KB (a page inlines a
  light and a dark one). `press` and `poster` art is unchanged.
- **The six older themes have character in all four skills.** `paper`, `ink`, `blueprint`, `editorial`, `mono` and `brief` used to
  change only colour and type. They now also set corner radius, rule width, heading weight, case and tracking, film grain and
  shadow, in make-explainer, make-dashboard, make-diagram and make-scene: `paper` has soft 10px corners, `ink` round 14px cards
  with a faint grain, `blueprint` square 2px corners, `editorial` flat print columns with a 2px rule and no shadow, `mono`
  uppercase tracked headings in regular weight, and `brief` 4px corners with a light grain. This is why make-dashboard's default
  (`paper`) and make-diagram's default (`blueprint`) look different.
- **The page chrome of make-dashboard, make-diagram and make-scene follows the theme's character in every theme**, `dusk`,
  `press` and `poster` included: the toolbar, legend, tips, panels and title take its corner radius (capped so a button stays a
  button), heading treatment, rule width and shadow. A diagram's nodes and `--format svg` export are unchanged. make-diagram and
  make-scene draw no grain over the stage, so the picture and the 3D canvas stay clean.
- **`--image-api` takes more themes and refuses one more case.** It now works on a page in `copper` or `depot` as well as `dusk`,
  `press` and `poster` (the themes that draw hero art), and is refused, before anything is sent, together with a `layers` hero.

### New

- **`"layout": "story"` (make-explainer pages).** Sections rise in once as they arrive, behind a haze that clears. One section, or
  the hero, may carry `"scroll": { "moment": "<name>", "length": <svh> }` and pin for `length` screen heights (120 to 600, default
  300) while the reader scrolls through it. A page carries one scroll moment. The moments:
  - `path` on `steps` or a `timeline`: a line draws itself through the items and each marker lights as the reader reaches it. On
    a wide window the line winds down the page with items on both sides.
  - `reel` on `cards` (three or more): the cards travel sideways, each wholly in view at its own point, with a counter and a
    progress rule.
  - `build` on a static `chart`: bars grow from the baseline (sideways bars, lines and areas wipe in from the left), and the axes
    and legend are there from the start. A mark never ends more solid than the chart draws it.
  - `story` on a `diagram` with a story of two or more beats: the diagram stays large and the scroll plays its beats, one caption
    at a time under the drawing. The last stretch and print show the whole diagram (print it with Present closed), and a copy
    saved with Save as HTML starts afresh.
  - `layers` on the hero (`"hero": { "scroll": { "moment": "layers" } }`), `dusk` theme only: the crayon art is drawn in five
    layers, the land rises and the sky deepens as you scroll, and the title stays still.
  Scrolling stays the browser's own: no scroll library, no wheel handler. Without JavaScript, under reduced motion and in print a
  staged section is the ordinary section and every word shows. Text is fully opaque at every stop. Details and the main
  error messages: `skills/make-explainer/references/schema.md`, "Story layout".
- **`"deck": { "scroll": "stages", "transition": "blur" | "scale" | "clip" }` (slides).** Each slide stays pinned while the next
  one slides over it, and the covered slide gives way by the transition: `blur` (the default) softens it under a veil that changes
  only its opacity, `scale` steps it back, `clip` shrinks it into a rounded card. Keys, the outline, links, the saved position and
  Present work as before. Reduced motion, print and a page without JavaScript give the plain deck, and a deck without the field
  keeps its markup. `deck` on a page is an error (`deck applies to slides; set "mode": "slides" or remove deck`), and so is
  `transition` without `"scroll": "stages"`.
- **Three themes.** `depot` is a bus-depot destination sign: dulled sign yellow with navy ink, transit blue with lit yellow at
  night, Barlow Semi Condensed, Barlow and Courier Prime, and a split-flap board with one row mid-turn for art. `exposure` is a
  colour negative and its print: a grey card with teal ink and a safelight red, the orange-brown film mask with lit cyan at night,
  IBM Plex Sans and Share Tech Mono, and a long-exposure light trace for art. `copper` is sheet copper and what weather does to it:
  pale verdigris with copper brown, oxidised green with bright copper at night, Zilla Slab, Work Sans and Red Hat Mono, and folded
  copper sheets with patina for art. All three pass the contrast check in light and dark, and every font is SIL OFL 1.1 and
  bundled. The agent uses one when you name it, or when the subject clearly matches (`depot`: operations, schedules, status boards,
  transport; `exposure`: research, imaging, measurement, before and after; `copper`: craft, materials, hardware, things that age),
  and says which and why in one line. There are now 12 themes.
- **make-diagram: `setProgress(t)`.** The story player and the mounted controller can be set to a share of the story (0 to 1): it
  pauses a playing story and shows the beat at that share, with no timers. A page can drive a diagram story from scroll, as the
  `story` moment does. `fitNow(anySize)` shows the whole drawing at once, without the glide `fit()` makes; with `anySize` it stays
  whole in a box of any shape, which is what print needs. make-explainer works with an older make-diagram that has neither: the
  diagram rests whole and only the captions follow the scroll.
- **`check.mjs` for scroll pages.** On any story page (with a scroll moment or without one) or a stages deck, `check.mjs` also
  scrolls each pinned stage at 1280 and 390 px with motion on (five stops: it fails a page that never arms, a stage that stalls,
  has no height or whose progress does not start near 0, and text, a caption, a link or a button that is hidden, faded below 95 %
  opacity (a diagram's dimmed labels and a slide of a stages deck that the next slide is covering are the exceptions; the first
  three slides are also judged at their own 0 % stop) or out
  of reach at a stop, or a stage heading with another element over it), loads the page with JavaScript off (every
  word must show, nothing may stick) and prints it (nothing may pin). A story page with no moment has no stage to scroll, so
  these passes judge its sections and its haze. A 3D scene that runs is judged as one thing (the view must show, or its table), and
  a scene that fell back to its table is judged by that table. `--shots` adds `scroll-<width>-<stop>.png`. These passes judge the progress and
  the pin. They do not judge the effect itself: whether a path draws, a reel slides or a veil blurs well is for you to see in
  the PNGs. The cover test looks at one point per heading and sees only what takes pointer events, so a decorative layer with
  `pointer-events: none` over the text is not caught. A page that is not a story page and has no stages pays one extra probe per
  width; a story page runs all the passes, so its check takes longer (the time cap grows by 30 s for it).
- **Reduced motion can be switched while a page is open.** A story page or stages deck that is open when you turn the system
  setting on or off changes at once and measures its layout again for the window it is in. A page opened with reduced motion and
  then switched to motion ends in the same layout as one that loaded with motion, and so does the reverse. The page remembers
  where you are as content, not as a scroll offset: inside a staged section, the stage and how far through it you are; anywhere
  else, the block at the top of the window and how far down it sits (a deck: the slide you are on). After a switch you are back
  at that content, on the second and third switch too, and when something above the stage changed height first (a details
  opened, Simple English pressed). A stage that pins is much taller than its plain version, so inside a stage you land in the
  same stage at about the same share of it, not on the same card. Tested in headless Chromium only.
- **`validate.mjs` refuses a layers hero on a flat-art theme.** A spec that names a theme other than `dusk` and sets
  `hero.scroll` fails validation with the same message the build gives, so you hear it before you build. Validation judges the
  theme named in the spec; a `--theme` given to the build is judged by the build.
- **make-motion: code colours no longer depend on the machine's speed.** The highlighter gave up on a line of a code shot that
  took more than half a second, which the first line can on a slow machine, and the rest of that line got the wrong colours. It
  now always finishes the line. A film rendered with right colours looks the same.
- **`bin/sync-theme-docs.mjs`.** `node bin/sync-theme-docs.mjs` rewrites the theme lists in the plugin and skill docs from the
  theme files (`--check` only reports), so a new theme touches data, not prose.

### Known limits

- A story page has one scroll moment. The engine's own caps are 3 stages and 1500 svh in all; a second moment per page is one
  constant away, not shipped.
- The layered hero (`layers`) is `dusk` only. `copper` has art in separate sheets but flat, so it does not take the moment.
- On a phone (640 px or narrower) the `story` diagram is not pinned: you get the diagram, then every beat in order. On a phone,
  and under reduced transparency, the `blur` deck transition is a wash in the page colour, not a blur.
- Where a deck comes to rest after a free scroll (the soft snap) has been seen in no real browser yet: headless Chromium does not
  snap, so the tests turn it off.
- Firefox and Safari were not run. Every scroll test ran in headless Chromium. Scroll effects use CSS scroll timelines in the
  browsers that have them, with a small script for the others; where the browser lacks `overflow-clip-margin`, a reel's card edge
  clips hard (not tested).
- When reduced motion is switched, a stage that fits the window in its plain form has no length to say how far through it you
  are. You go back to the share you had when the stage was last pinned, or to its start if you had none or had left the stage
  since. If more than half of it had gone past the top of the window, you land at the end of the pinned stage, with what
  follows it where it was.
- In the middle of a `story` beat the diagram's camera frames the lit hop and can crop neighbouring nodes and the legend at the card
  edge.

### Docs and gallery

- `README.md` and `USAGE.md` describe the character packs, the story layout, the deck scroll mode, the new themes, the extra checks
  and `sync-theme-docs.mjs`; the stale statements that only `dusk`, `press` and `poster` draw hero art or take `--image-api` are
  corrected.
- Every gallery page of make-explainer, make-dashboard, make-diagram and make-scene is rebuilt from its own spec with
  `SOURCE_DATE_EPOCH=1797724800`. Two outputs are new: a `dusk` story page and a `depot` stages deck. The explainer page also
  has `exposure` and `copper` variants. The films and demo folders are untouched.

## [2.8.0] - 2026-12-16

make-demo now asks who watches and how long the film runs before it plans, shows the page as it is in every take, film and guide, and
puts the words over the product with a sound bed under every draft. make-motion adds `supers` to `walk`, `screen` and `media` shots and three
experimental looks, `midnight`, `terminal` and `spark`.

### Behaviour changes to know about

- **make-demo: nothing is covered or masked, signed in or out.** The `mask` field is gone and `demo.json` refuses it with `mask is no
  longer used: remove it`. Takes, films, guides, the plan page, the digest and `scout.json` show the page as it is, the agent views a
  signed-in take, film and guide like any other, and make-motion prints no signed-in notice on `--preview`. What stays: signed in, scout
  opens only the start address and the pages you name in `pages`, and follows no links; a signed-in demo must sit in a git-ignored folder,
  the whole demo folder; the session file is never opened; no step types into a password field; and a wall still stops a run. A site that
  writes a session id into its own links or text will show it in `scout.json`, the digest and the plan page, and in a take's failure text
  in `take.json` and the take report, so do not share those.
- **make-demo: migration.** Remove `mask` from a `demo.json`. A `scout.json` made by an older release is refused for a new plan or take
  with `this scout was made by an older release: run scout again`. Films, guides and promos of a take you already have still work only
  when its demo had no `mask` (an empty one counts as none) and was not signed in. A demo that had a non-empty `mask` must scout, plan and take again, because removing `mask`
  changes the plan and the old take is then refused as another plan. A signed-in demo should do the same: its older scout was built from
  covered names and addresses, which the plan now reads as they are, so the old take may be refused as another plan too.
- **make-demo: the intake always settles the audience and proposes a length.** It asks in two rounds: who watches, where it plays and the
  action after, before scout; then the stories, a length and a look, after scout. The length is `teaser`, `standard`, `tour` or a number
  of seconds. The answers go in `brief` in `demo.json`.
- **make-demo: scout reads what the site says about itself.** Each page's digest has an `about:` block with the description, the hero
  heading, the navigation, the section headings, the calls to action and the plans, or `about: nothing found`.
- **make-demo: the plan page opens with "What this demo shows".** It holds the product, the audience, the length and each story. Your
  approval still binds the steps, not the story.
- **make-demo: a chosen length is a budget.** `make.mjs` notes a plan over its budget, and `film.mjs` prints the target and an estimate of
  the draft. A promo shows one use case by default.
- **make-demo: the words live in `brief.lines`.** Each step has one `say` sentence and an optional `super` label; `validate.mjs` refuses a
  line of more than one sentence or with an unpaired mark. `film.mjs` notes a placeholder sentence, a super over 7 words and a super that
  repeats its sentence. The film, the promo and the guide read the same lines.
- **make-demo: every draft has sound.** A film has a bed (`drift`, or `pulse` when it plays on social), a promo has `pulse`, and the stills promo
  now has a voice that reads each step's sentence. A recording import keeps the recording's own sound where a range has it and the
  bed ducks under that sound.
- **make-motion: `supers` on `walk`, `screen` and `media` shots.** A super is a short label over the product picture, in a `lower`,
  `chip` or (on a walk) `beside` place. The review gains a `super-covers` note, creative only, for a super that lies over its step's box
  or a mark of its shot.
- **make-demo: the drafts put the words over the product.** In studio the hook, the chapter chip, the opening's facts that have a step
  and a step's written `super` are supers on the walk; a card stays only where a super cannot fit. A film whose cards fill over a tenth of
  its time, the closing card not counted, gets the note `<n>% of the film has no product on screen; aim for a tenth`. A hook or a fact
  placed as a super is shown, not spoken. A written `super` is never dropped without a word, in a film or a promo: the 16:9 studio promo
  places those of its steps as the film does, and a draft that leaves some out (a look that takes none, or `<n> written supers are over
  42 characters and are left out: shorten them`) prints one note with the count. A super's length is counted as make-motion counts it,
  in UTF-16 units, so an emoji is two; `validate.mjs` refuses one that is over.
- **make-demo: `--look` and three new looks.** `film.mjs --look <name>` and `import.mjs --look <name>` pick the look. A film takes
  `studio`, `keynote`, `desk`, `midnight`, `terminal` or `spark`; a 16:9 recording takes `keynote`, `desk`, `cosmos`, `ledger`, `poster`,
  `midnight`, `terminal` or `spark`; a 16:9 promo takes any of the nine; a 9:16 stills promo and a 9:16 recording take six (`keynote`,
  `desk`, `cosmos`, `ledger`, `poster`, `spark`), because `midnight` and `terminal` have not been drawn tall (a recording is 9:16 when
  it is a portrait one or the cut list says so; `import.mjs` refuses either look there, naming the six). With no `--look`, the brief's audience picks
  one: `executive` `midnight`, `developer` `terminal`, `social` `spark`, and `end-user` or `buyer` the default (a 9:16 promo takes only
  the `social` suggestion, and `executive` and `developer` keep `keynote`). `midnight`, `terminal` and `spark` are experimental and the
  draft says so in a note, `look "<name>" is experimental: pass --look keynote for a listed look`. `studio` stays experimental. A cut
  list's `look` is checked against the recording's looks when the list is read, unless `--look` is given: that wins over it.

### Docs

- New `skills/make-demo/references/brief.md` (the intake, the audience and length tables, the stories) and `references/writing.md` (the
  word rules). `references/limits.md` and the make-demo `SKILL.md` lose their masking rules.
- `skills/make-motion/references/walk.md` has the supers and the looks built on the studio walk.

## [2.7.1] - 2026-12-09

make-demo can film a site that turns its browser away, in the user's own browser, when the user says so.

### Behaviour changes to know about

- **make-demo: a refusal by status is a question, not only a stop.** When scout or the take is refused by status (`the start
  page: status 403`), the agent still never tries to get past it in the skill's own browser. It now tells you, warns that the
  site turns automated browsers away and that no click plan, approval gate or masking applies outside the skill, and asks once
  per demo whether to record in your own browser instead. On yes it browses the use cases signed out in your browser (in Claude
  Code, Claude in Chrome) with steps that change nothing on the site, records the page area with the system screen recorder and
  cuts the film with `import.mjs`. A bot check, a challenge frame, a CAPTCHA or an empty page stays a stop in every browser.

### Fixes

- **make-motion: a film with several long clips no longer fails with `ENOENT ... .clips/<key>`.** The frame cache keeps
  itself under 2 GiB by removing the entries least recently used, and it spared only the clip being decoded. A film whose clips
  together passed the bound lost the frames of its own first clips before the render read them (seen on a 5-clip import of a
  240-second screen recording). Pruning now keeps every clip of the film being made; the cache may pass the bound during that
  run and is cut back on the next.

### Docs

- `references/recording.md` has a new section, "After a wall: the user's own browser": signed out and Do Not Disturb, cookies
  and location before recording, recording the page area only, letting `screencapture -v -V` end on its own timer (an
  interrupt writes no file), and making the recording a constant frame rate before import. Measured on one macOS
  `screencapture` file: a 28 s range imported as recorded gave a 14.4 s clip, and from a constant 30 fps copy gave 28.0 s. The
  import's own cut does not force a constant rate; "The steps" now point at the conversion for any variable-rate recording.

## [2.7.0] - 2026-12-05

make-demo drafts a studio film by default: a full-frame take with a camera that pushes to each step and blurs as it moves, a
spot on one step, a chapter card for each use case, a made voice, captions and sound. `film.mjs --promo --format 16:9` makes
a studio promo of short walk excerpts. The `studio` look is new in this release and experimental. The changes outside
make-demo are in make-motion: the `studio` look itself, and motion blur on walk camera moves.

### Behaviour changes to know about

- **make-demo: `film.mjs` drafts a studio film by default.** With no `look` in `demo.json` the draft was a keynote film; it
  is now `studio`, and the draft carries a note that the look is experimental. Name `keynote` or `desk` in `demo.json` for the
  old form: the window frame, the use case title and the lift. A film that must not change under an upgrade names its look.
  A studio draft has, for each use case that plays, a chapter card and one full-frame `walk` shot with a spot on one step
  where keynote has a lift, hard cuts at every seam, a made voice (`af_heart`) over the `drift` bed, captions and sound on.
- **make-demo: takes and scout use 1440 by 810.** The default viewport was 1280 by 720. A frame is 4320 by 2430 pixels at 3x,
  so a long take reaches the 3 GB cap on distinct frames sooner. A `demo.json` with its own `viewport` is not affected.
  Re-run scout after upgrading: `scout.json` now records the viewport it was made at. One made before 2.7.0 counts at the
  demo's own `viewport`, else at 1280 by 720, and the plan and the take refuse a scout made at another size with `was made for
  other viewport; run scout again`. Run `scout.mjs` again, then `make.mjs`; if the plan changed, the take's gate refuses the old
  answers and you answer the new page. A take you already have still drafts its film and guide: draft them before you scout
  again, since a new scout can change the plan the take was made from.
- **make-demo: `film.mjs --promo --format 16:9` is the studio promo.** A 16:9 promo with no `look`, or with `look: "studio"`,
  is a studio promo: a hook when `demo.json` has an `opening`, a walk excerpt of the first 2 usable steps of each of the first
  two use cases, a spot, a chapter card between them, a voice, captions and the `pulse` bed, and a closing card when it has an
  `ending`. It is aimed at 15 to 25 s, which the code does not check. A 9:16 promo, or a 16:9 one with a named `keynote` or
  `desk`, is unchanged: stills, with no voice. At 9:16 a `studio` look falls back to `keynote`, with a note.
- **The studio look is new and experimental.** It is not in make-motion's look list and may change. It is the default of a
  make-demo film draft in 2.7.0.
- **The studio voice needs make-motion's voiceover install.** The draft speaks, so the doctor reports the install when it is
  missing: about 313 MB, plus a 93 MB model on first use. Remove `voice` from `film.json` for a film with no narration; the
  captions, the bed and the sound cues stay.

### Added

- **make-motion: the `studio` look (experimental).** A product walkthrough film: the take fills the frame (`frame: "bleed"`)
  on paper with the `sheet` field (a hairline grid with two soft lights), the camera pushes to each step by itself and rests
  between, a spot holds one step's box sharp inside an accent outline and washes the rest, a `statement` shot is a chapter card
  (`kinds.statement.chapter`: a small line the camera pushes in on), a walk has sound (a `click`, a `tick` on a hover arrival
  and a `swoosh` on a camera move, and a whoosh into each chapter card, from vendored CC0 recordings, ducked under the voice),
  and there is one accent. It is strict about kinds: `statement`, `number`, `walk` and `end` only (`strictKinds`), so a shot of
  any other kind is refused. The number's label clears the comma of a figure like 12,000 or 1,200 (`kinds.number.underGap` 90,
  as marker). The review says "spot" where keynote says "lift": a look that draws a spot gets text-size findings ending
  `push closer or spot it`. `references/walk.md` and `references/schema.md` describe the look; make-demo's draft picks a spot in
  studio and a lift in keynote and desk by the look's name.
- **make-motion: motion blur on walk camera moves.** A look with `motionBlur` draws a walk frame whose camera moves faster than
  `minSpeed` as the mean of 4 sub-frames over half a frame, so a push or a pull-back streaks instead of stepping. `studio` sets
  4 sub-frames over 120 px/s (at 1080p). A blurred frame draws 4 sub-frames, so it costs several times a sharp one (estimated
  from the 4 draws, not timed). The first frame of a walk shot and every frame in a cut window, or whose sub-frames would cross
  into one, stay sharp. Keynote and desk draw as before.
- **make-demo: chapter cards in drafts.** A studio film draft puts a `statement` shot `ch-<use case id>` before each use case's
  walk shot, saying the use case's title as one sentence. Rewrite it as a short title: captions show the spoken words.
- **make-demo: the studio promo.** See Behaviour changes above. Its chapter cards say the film's line, and its spot skips click
  steps.
- **Gallery.** The walkthrough is a 1440 by 810 studio film of 35.5 s, and a new entry, the 16:9 studio promo, is 21.4 s.
  Both were built with `SOURCE_DATE_EPOCH=1795996800`.

### Known limits

- Every studio cue sits in the voice's duck, which is as deep as the music bed's (9 dB), on top of the cue's own gain. On the
  gate film the cues end 21 to 34 dB under the voice (click 21, tick 27, chime 26, swoosh 34; measured from the mix plan, not
  by ear), so under narration they are hard to hear. A shallower duck for the cue track, tuned by ear, is the follow-up.
- A swoosh sounds on a camera move of more than 0.3 zoom, a threshold set for a 1.45x push. The bleed frame pushes at most
  about 1.335x, so a push onto a box taller than about 178 px or wider than about 1,020 px (in a 1080p frame) is silent. In a
  `browser` or `window` frame with captions on, the sound plan lays the picture out as if captions were off, so it can plan
  fewer swooshes than the camera makes.
- The 80 ms rule that keeps a cue off a word's onset, and the minimum gap between cues, measure from a cue's start, not from
  its recording's peak.
- A chapter card raises the `dead-space` creative finding by construction.
- A spot holds until the next step starts, about 0.5 s into the camera's next glide.
- The shift that moves a cue off a word's onset has no upper bound, and a cue it moves can merge with a kept cue.
- A push that cannot move the camera still drives a step's timing and stretch.
- A spot on a click step outlines the box as the take recorded it, before the click. A draft never spots a click, but a spot
  written by hand can.
- When two cues fall within 0.12 s, a more specific event wins, and cues of equal rank (a click, a hover, a camera move) keep the
  earlier one: a swoosh just before a click can drop the click's cue.
- The `pop` cue is vendored with no trigger.
- In the studio look at 9:16, a five-digit figure such as 12,000 does not fit even at the smallest size, and the render fails
  with a safe-area finding. make-demo drafts studio at 16:9 only.
- The bleed frame crops the page: on a take that is not 16:9 the review reports `frame "bleed" fills the frame from the
  take's top`, with the share of height out of frame (keep the default 1440 by 810 or another 16:9 viewport, or name
  `keynote` or `desk`), and a frame in the middle of a camera move, or a push hold on a take other than the fixture's, can
  slice a line of text at the frame's edge.
- The studio promo's excerpt uses the stills filter, so it drops a step whose picture matches the one before it (a click after
  a hover on the same picture, a key press after typing), a step with no box and a step mostly outside the crop. The walk jumps
  across the dropped step, make-motion's review says so, and the draft's note gives the stills reason.
- On the fastest frames of a camera move the 4 sub-frames of the motion blur sit several pixels apart, so a paused frame shows
  3 or 4 copies of the text rather than one streak. At speed it reads as blur; a sub-frame count that grows with the speed
  would fix it.
- Studio burns its captions into the film, so the words said about a typed or chosen value (`Type <value> into <name>`) show
  on screen. When the demo has a `mask` or the take is signed in, the draft leaves the value out (`Type into <name>`,
  `Choose an option in <name>`), in every look, so a keynote or desk draft of such a demo words those lines this way too;
  otherwise put nothing private in a `type` or `select` value. The guide's captions still say the value, and a click on an
  option (a custom dropdown or typeahead) says the option's name: rewrite that `say` line in the drafted `film.json`.
- The gallery's 9:16 promo comes from the earlier 1280 by 720 keynote take of the walkthrough (before 2.7.0), not the new
  studio take.

## [2.6.1] - 2026-12-03

make-demo's sign-in commands no longer report an expired sign-in as saved, and `from-chrome` names the real cause when it
cannot read Chrome's port file. Fixes [#21](https://github.com/abhijitbansal/portable-artifacts/issues/21) and
[#22](https://github.com/abhijitbansal/portable-artifacts/issues/22).

### Behaviour changes to know about

- **make-demo: `session.mjs from-chrome` and `login` check the sign-in before they save it.** Until now any cookie of the
  site counted as a sign-in, so analytics cookies on a parent domain made an expired session look saved, and the failure
  only showed up later when scout said `not signed in`. After copying, both commands now open the start address once in the
  bundled headless browser, signed in, through scout's own page visit, and print only the kind of result:
  - The page asks for a sign-in: nothing is saved, and a session of that name is left alone.
  - The page goes to another origin (an expired single sign-on bouncing to its identity provider): nothing is saved.
  - The check cannot tell (the page did not load, a bot check, an error status, the check could not run): the session is
    saved, with the line `saved, but could not confirm the sign-in: <kind>`.
  - The check is skipped when the address is itself a sign-in page, as before.
  The check is a full page load, as scout's is: the page's subresources and its own requests (non-GET ones included) run
  as for any visitor; scout's guards refuse a move of the page itself off the origins or not a GET, downloads and popups. For `from-chrome` it is a
  new visit to the site; the tab it opens in Chrome still sends none. A site that does not accept copied cookies (device-
  bound sessions) is now refused at import instead of at scout: use `login` for it.
- **make-demo: an unreadable `DevToolsActivePort` gets its own message.** `from-chrome` printed "Chrome is not open" when
  this process was denied reading Chrome's port file (reported from an agent host on a managed Mac, `EPERM`). It now says
  so (for `EPERM` and `EACCES`) and names the fix: ask for the port shown at `chrome://inspect/#remote-debugging` (usually 9222) and run
  again with `--endpoint ws://127.0.0.1:<port>/devtools/browser`. `signin.md` documents `--endpoint`.

### Fixed

- The repository's bug and feature issue forms list make-demo, and the version box no longer suggests 2.1.0. A test now
  fails when a skill folder is missing from either form.

## [2.6.0] - 2026-12-03

make-demo takes fewer stops and fewer questions: a page with a looping background is filmed instead of refused, a stopped
use case no longer ends the take, a saved sign-in is reused, and the sign-in can be borrowed from the Chrome you already
use. Outside make-demo only the shared `make-run` changes: it can pass `--shots` to a skill's check (only make-demo uses it),
its doctor hint is a full path, and `--shots` with `--no-check` is a finding.

### Behaviour changes to know about

- **make-demo: background animation no longer refuses a take.** Scout and the take now open pages with reduced motion, hold
  an infinitely repeating CSS animation at the first frame it reached, and call a step settled when the picture still
  moves but nothing else does for 30 frames in a row (no DOM change, no request started or ended, no counted open request,
  no timer due within 2 s). A request that was already open when the step began and has been open 2 s or more (a stream or
  long poll) is background too; one the step caused always counts until it ends, and so does one a newly opened page
  starts, until it has its reply headers and has been open 2 s. A page with a CSS loop or a canvas loop (no DOM change) is
  therefore filmed at about 1 s per row, not the 8 s frame cap; a script animation that changes the DOM, a timer or a polling
  request still runs to the cap, with a note. The take refuses only for a playing video, a stuck page (a step deadline closed
  it), a scout from before this release whose check said `did not settle (time)` or a missing check. Any other cause that kept
  the first page from going still (a loop, open requests, timers, an error) is a note in the take report, and rows may run
  to the settle cap. Two costs to know: an infinite spinner shows frozen in the film, and a step's own transition longer
  than 1 s with no DOM change is cut at 1 s. That cut covers a canvas or `requestAnimationFrame` draw and a CSS entrance
  too: a chart that draws in over 2 s is pictured half drawn in the step's settled frame, which the contact sheet and
  guide use, and the promo where a step's still is that frame.
- **make-demo: a scout whose check said `did not settle (time)` asks for a new scout.** Only that 2.5.0 verdict has no
  cause, so the take says `scout again: this scout predates the frame-by-frame causes`. Run `scout.mjs` again and rebuild the
  plan. Older scouts that said `still` or `(frames)` still take.
- **make-demo: you see the frame-by-frame verdict before you approve.** The scout digest prints `frame by frame: still` or
  `frame by frame: note` with the cause, `make.mjs` adds a `creative` finding when the first page did not go still, and the
  plan page says `Frame by frame: still` or that the take records it anyway.
- **make-demo: a stopped use case is skipped and the take goes on.** An unseen screen (an `intent` step) or a control that
  changed since the scout now skips the rest of that use case and continues at the next one, which starts with its own
  `goto`. `take.json` gains `skipped` (use case, row, reason), the report prints a `skipped:` line for each, and the film,
  promo and guide drafts add a note for each skipped use case. Every other stop still ends the take: a cap, a stuck page, a
  refused move, a move to another site or a write a `look` step did not approve.
- **make-demo: a saved sign-in is reused.** Before asking you to sign in, the agent lists the saved sessions that cover the
  demo's origins (`session.mjs list` with one `--origin` for each origin of the demo) and uses the one it finds, asking only when
  several match, and says it stays saved until you ask to forget it. It no longer offers to delete a session after every
  demo; `session.mjs forget <name>` stays for when you ask.
- **make-demo: `session.mjs login` closed with no sign-in saves nothing.** It used to store an empty session over one of
  the same name with exit 0; now it says `no sign-in of <origin> when the window closed; nothing saved` and exits 1.
  "No sign-in" means no cookie, localStorage entry or IndexedDB database of the origins: a sign-in kept only in IndexedDB
  still counts, and so does a consent or CSRF cookie the page set before you signed in, which still replaces the session.
  A window closed before `login` began watching it no longer waits out
  the 15 minutes.
- **make-demo: `session.mjs from-chrome` borrows the sign-in from your running Chrome.**
  `session.mjs from-chrome <url> --name <name>` needs Chrome 144 or later with the remote-debugging toggle on
  (`chrome://inspect/#remote-debugging`) and a click on Chrome's Allow dialog each time (it waits 60 s). Turn the toggle
  off again when the import is done. It connects over a loopback address only and opens one new tab, which it closes
  again. Every request that tab makes is answered with an empty page, so no request reaches the site and no frame or
  script of the site runs, with one exception: a service worker the site already installed in your Chrome can answer
  that tab itself, as it does when you open the site. It visits each listed origin in that tab and reads its
  localStorage there (IndexedDB is not copied). It closes no other tab, changes none of your browser's settings, gives
  up after 30 s of reading and disconnects without closing Chrome. It saves only the cookies and localStorage of the demo's
  origins (a domain cookie when its domain covers a listed host, a host-only cookie only for that exact host) and prints
  counts, never a cookie value. When Chrome holds no cookie and no localStorage of those origins it saves nothing,
  says `not signed in to <origin> in Chrome?` and exits 1, so a saved session of the same name stays as it was. The
  whole profile's cookies pass through memory while it filters. Recording still runs in
  the bundled headless browser; `login` stays as the second choice. It refuses while a headless browser is live.
- **`make.mjs --json --shots <dir>` returns the PNG paths.** The shared `make-run` passes `--shots` to the check stage
  for a skill that lists it, and the report carries them under `shots`; a check that ran but could not take them is a
  `creative` finding at path `shots`, a check that skipped (no browser) returns no `shots` and shows only as skipped in
  `stages`, and `--shots` with `--no-check` says no screenshots were taken. make-demo opts in and no other
  skill changes, so the agent builds and views the plan page in one command.
- **make-demo: a click plan needs no ffmpeg.** The doctor has three targets: `plan` (Node, the packages, the bundled Chromium
  and make-explainer), `film` (adds make-motion: `doctor.mjs --for film`) and `import` (adds ffmpeg:
  `doctor.mjs --for import`). `make.mjs` asks for `plan`.
- **Hints name `make.mjs` with its full path.** The retired `build.mjs` and the relative `node scripts/session.mjs` are
  gone from error hints, and `make-run`'s doctor hint names the skill's doctor by full path.
- **make-demo: SKILL.md has fewer round trips.** The page's approval is the yes to record, so the separate "record?" question
  is gone; the director runs `make.mjs --shots` itself (never handed to `artifact-builder`) and views the PNGs it lists; the answers step no longer reruns
  `make.mjs` (the take's own gate recomputes the plan and refuses a changed one); `approve-with-changes` returns to the
  steps, scouting again if the address, origins, session or pages changed. The sign-in detail moved to
  `skills/make-demo/references/signin.md`.

### Docs and tests

- `skills/make-demo/references/take.md` and `limits.md` list what refuses and what is a note, the skip, the reduced-motion
  and frozen-spinner costs and the 1 s transition cut; `limits.md` also says a download still arriving after 2 s on a newly
  opened page is treated as a stream, so the page may be filmed half loaded; `references/signin.md` is new.
- The make-demo `SKILL.md` budget in `bin/test/skill-budget.test.mjs` is 15,900 bytes (the file is 15,893, measured with `wc -c`).
- New tests: the stepper's quiet outcome and request aging, scout causes, the skip, `list --origin`, `from-chrome` (unit, and
  a real-Chromium run over a loopback debugging port with no cookie value in stdout or stderr), the shots passthrough in
  `make-run`, and the doctor targets. Playwright stays pinned at 1.64.0; no dependency was added.

## [2.5.1] - 2026-12-02

A security patch for what the tools read and write, rolled up from the 2.4.1 and 2.4.2 patches, with the review-answer storage fix and an update of make-motion's on-demand voice package (`onnxruntime-node` 1.31.1, which removes `tar` from the tree). The tools no longer run commands from a repository's own git config or git PATH, and they no longer write through a symlink a repository ships. If you run a page builder, make-explainer `gather`, make-scene `rows.mjs git`, make-motion or `bin/install.mjs --project` on a repository you did not make yourself (a download, an unpacked archive, a shared checkout, a pull-request branch), upgrade. This lowers the risk; it does not make a hostile repository safe, and a sandbox is still the right place for a repository you expect to be hostile. make-demo (2.5.0) is touched by both halves: the git check it makes before a take or an import now runs as hardened as the page builders' (it ran the repository's own `core.fsmonitor` command), and the folders and files it writes beside `demo.json` follow the rule below. Its other behaviour and the rest of 2.5.0 are unchanged.

### Behaviour changes to know about

#### make-motion voiceover install: onnxruntime-node 1.31.1

- **The voiceover package moves from `onnxruntime-node` 1.21.0 to 1.31.1, and the `tar` pin of 2.5.0 is gone.** 1.31.1 has no `tar`
  dependency, so `optional/voice/package.json` drops the `tar` override (the `global-agent` 4.1.3 pin stays) and the lockfile holds
  no `tar` at all; `npm audit` reports 0 vulnerabilities there. The one new package is `adm-zip` 0.6.1, which only the package's
  install script uses, and the install still skips scripts (`--ignore-scripts`). `onnxruntime-node` 1.31.1 declares no `engines`
  field, so the Node 22 engine warning that `tar` 8 printed on Node 20 and 21 is gone; it was run here on Node v24.7.0 only. The package
  measures about 313 MB installed (it was about 227 MB), plus the 93 MB model on first use, unchanged. An install made before this
  version still holds 1.21.0: the doctor reports it as needing a reinstall (the reason names `onnxruntime-node` as pinned in
  `optional/voice/package.json`), and `doctor.mjs --fix kokoro` reinstalls it. Checked on macOS by running both: an install at 1.21.0 was
  reported, the fix moved it to 1.31.1, and one short voiced film then rendered with audio.

#### Plan pages keep review answers and checklist ticks when browser storage is full

- **Plan pages show saved answers when browser storage is full.** Answers, comments, the reviewer name and verdict
  still appear and can be exported. A change that cannot be saved stays on the page, and the next save that works
  carries it and clears the warning. A tab that loaded saved answers from a full store receives answers another tab
  saves, except for items you changed there and have not saved yet.
- **Saved HTML reviews keep answers when another tab saves.** A partial review preserves answers carried only
  in the file. Clearing a field in another tab also clears it in the opened review, even when a newer file
  brought back a previously cleared answer. A failed first save protects edits made here while other items
  can still receive updates.
- **The "plan changed" note goes after a save.** When a plan was edited after answers were saved, the first new
  answer saved in that tab replaces the old entry, and the note in that tab now disappears with it.
- **Checklists keep saved ticks when browser storage is full.** With ticks saved and a full store, a checklist
  used to show none, and the next tick that fit replaced the page's saved ticks. Now saved ticks show, a tick that
  cannot be saved waits for that checklist's next save that works, and its "won't be saved" note clears after that
  save. Another tab's ticks still arrive, except for ticks you changed here and have not saved yet.
- **Rebuild to get the fix.** A page carries its runtime inside the file, so pages built with an earlier version
  keep the old behaviour until you build them again from the same spec. A page already downloaded with Save as HTML
  also keeps its old runtime. To carry its answers into a rebuilt page, open the rebuilt page at the same address in
  the browser that still holds those answers for the same plan; otherwise enter them again.

#### What the tools write: symlinks, output folders and temp files

- **make-demo's own folders and files.** make-demo (2.5.0) came after this work and made its folders with a bare `mkdirSync`. Now `scout/`,
  `click-plan/`, a take's `frames/` and `downloads/`, and the demo folder itself (for `take.mjs` and `import.mjs`) are checked as any other
  output folder: one that leads out of its repository is refused in one line. A `click-plan/` or `scout/` that is itself a link is refused
  before any old `p<n>.jpg` is deleted in it (a repository could ship `click-plan -> ~/Pictures`). `scout.json`, the scout and click-plan
  pictures and `click-plan.json` are written to a temp file and renamed over their name, so a link planted there is replaced, not followed
  (`scout.json` used a temp name made from the process id). Guarded by `shared/test/no-bare-mkdir.test.mjs`, which fails a skill script that
  makes an output folder with a bare recursive `mkdirSync` (it failed on make-demo's four calls), and by `write-contain.test.mjs` and
  `take-folder-git.test.mjs` in make-demo.
- **A build wrote through, or into, a symlink that a repository shipped.** A repository can ship a symlink where a tool
  writes: the page (`.scratch/<slug>.html`), a default folder (`.scratch`, make-dashboard's `dist`, a `--shots` folder, make-motion's
  `<name>.sheets`, `out`, `.voice`, `.clips`) or a name another tool picks (the `--md` twin, `scene-rows.json`, a `locate` picture, a
  cutout, `.gemini/commands/<skill>.toml`). A build then overwrote the file the link points at, put its output outside the
  repository, and in make-motion's sheets step deleted the PNGs in the target of a linked `<name>.sheets`. By reading the code,
  make-explainer's old temp name `<page>.html.tmp` was also guessable. Now the tools
  that write files, except those named under "Not covered" below, make one check before they create, write or delete anything: when the folder is inside a git repository
  (a `.git` folder or file on its path, so a linked work tree and a submodule count; every such ancestor is checked, a home
  folder that is itself a repository included), the real path of the folder, or of its deepest part that exists, must lie
  inside that repository. A symlink that leads outside stops the tool with one line naming the link and the repository; a link
  that stays inside is allowed; a link that leads nowhere is refused. It covers the default folders and your own `--out`,
  `--shots` and `$PA_OUTPUT_DIR` alike, a spec reached through a linked folder that is itself a repository, the `--world`
  rewrite of a scene spec, and `bin/install.mjs --project`. What changes for you:
  - an explicit `--out` (or `--shots`) through a link in the repository that leads outside it is now refused; pass the folder's
    real path instead;
  - an `--out` that names a symlinked file now replaces the link (before, the file behind it was overwritten, except in
    make-explainer, where that was deliberate); a link to a folder there is an error, as a folder is;
  - the writers below write a temp file `.pa-<hex>.tmp` beside the path (owner-only until the text is in) and rename it over it:
    the page builders, the `--out` file of `scaffold`, `gather` and `rows.mjs`, the `--md` twin, make-explainer's assets and
    manifest, `shot.mjs` and the scene check shots, make-motion's sheets, `locate` pictures and cutout picture, and the
    installer's TOML files. There, an `--out` that names a named pipe, socket or device is refused in one line (2.4.0 opened it and
    wrote into it), and exactly `/dev/stdout`, `/dev/stderr`, `/dev/null`, `/dev/tty`, `/dev/fd/N`, `/proc/self/fd/N` and
    `/proc/<pid>/fd/N` are written in place as before (`/dev/shm` is an ordinary folder). An existing regular file keeps its
    mode and, when you may give it, its group (otherwise the group bits are dropped; a mount that refuses the chmod leaves an
    owner-only file); one that is not writable is an error, as a plain write reports it (make-explainer replaced such a page
    before). Screenshots are taken to memory and written the same way. If the file system cannot do the rename, the tool
    reports the error and does not write in place;
  - the other make-motion writers (the MP4, its poster, subtitles, the beats file, the inspect files, the batch manifest and the
    storyboard plan) keep their own partial file and rename it into place: a rename replaces a named pipe or a read-only file at
    the name without opening it, the replaced file's mode is not kept, and a path under `/dev/` is not written in place. They
    make and check their folder as the writers above do. The clip cutout and the render write into a private folder beside the
    output;
  - make-explainer's `.pa-assets.json` is no longer opened when it is not a regular file (a named pipe there hung the build), and its
    assets folder and make-motion's sheets folder sweep a `.pa-<hex>.tmp` that a killed build left;
  - a backslash in a folder or file name is one letter of the name on macOS and Linux, as it is to the system. The check read it
    as a separator, so a link in such a folder was not seen, and a repository below a folder with a backslash in its name was
    refused for no reason. Both are fixed;
  - the path is folded once (`..` is text) and the folded path is the one that is checked, made and written; `--out l/../x` no
    longer lets the check and the write look at two places. A path in the repository's own `.git` is refused as an output;
  - a folder the tool cannot read, a name over the limit, a link loop or a null byte in `--out` is a one-line usage error (exit
    2, valid `--json`), not a stack trace, in every command;
  - make-motion's sheets folder that is itself a link is refused even when it stays inside the repository, and the sheets step
    deletes only the names it writes (a shot id and `.png`), not every picture in the folder;
  - make-motion's sweep of what a killed render left removes a private work folder only when a marker in it (the render's pid,
    host and a random token) names a process that has ended, the folder is yours and holds only the two video files and the
    marker, and nothing in it was written for an hour. It skips, and never fails on, a folder it cannot read or that another run
    removes meanwhile. It removes the `.<name>.partial-<pid>.mp4` file of an older run after an hour, if it is a plain file. A
    clip-frame cache entry that is a link is replaced, not read, and its target's times are no longer set;
  - make-dashboard's DuckDB spills to a private folder in the system temp folder (removed at close), where it used `.tmp` under
    the working folder;
  - `agents.mjs write` and `write-reviewer` (also run by the doctor's fix) check a project agents folder like any other output
    folder; `~/.claude/agents`, `~/.copilot/agents` and `~/.codex/agents` under your home stay unchecked;
  - `bin/install.mjs --project` ran npm in a folder inside the repository, and npm looks upward from its folder for the root it
    works on, so a repository's own workspace settings could make npm treat the repository as that root. npm now runs with
    `--prefix` set to its own folder and workspaces off. Checked offline with an empty-dependency fixture, npm 11.5.1 on macOS;
    other npm versions were not run.

#### What git is allowed to run: config, PATH and environment

- **The page builders ran the repository's own `core.fsmonitor` command.** When a page is built into
  `<git root>/.scratch` (the default whenever the spec sits in a git repository), `build.mjs` and `make.mjs` of make-diagram,
  make-explainer and make-scene ask git whether that folder is ignored, to print a one-line note. They asked with the
  repository's own config in force, so its `core.fsmonitor` command ran, a missing `.gitignore` blob in a partial clone
  could start a lazy fetch through the repository's remote settings, and a named pipe at `.gitignore` hung the build. By
  reading the code, this has been so since 2.1.0 (not run on earlier versions). It was also the next step of the documented
  recap flow, after `gather`. Now the question is asked with `--no-index`, `core.fsmonitor=false`, the repository's hooks off,
  no lazy fetch, and a 5 second limit; a repository that cannot answer in time, or at all, gets no note.
- **On macOS and Linux, a relative PATH entry could pick a `git` inside the repository.** git is started with the
  repository as its folder, so a PATH entry such as `.`, an empty one (a leading or trailing `:`) or `node_modules/.bin`
  finds a program of the repository's before the real one (run on macOS). By reading the code, 2.4.0 started git the same
  way. The git environment of `gather`, `rows.mjs git` and the page builders now keeps only the absolute PATH entries
  outside the repository (so the `<repo>/node_modules/.bin` that `npm run` puts on PATH is dropped too, by its real path).
  The repository here is the folder with the nearest `.git`; see the limits below for what that leaves open.
  A work tree that holds your own tools (a dotfiles repository at your home folder) loses those entries; if git is then not
  found, it is reported as not found, instead of being looked up in the repository. The Windows spelling
  (`Path`) and the `;` delimiter are handled and unit-tested through a platform option, not run on Windows; see the
  Windows limit below.
- **A relative `HOME`, `XDG_CONFIG_HOME`, `GIT_CONFIG_GLOBAL`, `GIT_CONFIG_SYSTEM` or `GIT_EXEC_PATH`** named a place inside
  the repository, which git used as your own config or programs. These variables now reach git only with an absolute value.
- **`gather` counted untracked files only if the config let it.** `status.showUntrackedFiles=no`, in the repository's config
  or in yours, made new files read as clean. `git status` now runs with `--untracked-files=normal`. Ignore rules still count, and a
  repository's config can name an ignore file of its own (`core.excludesFile`).
- **`gather` refuses a repository whose work tree does not contain the folder you gave it.** `core.worktree` can name any
  folder, and `gather` then reported that other folder's history. Linked worktrees, submodule checkouts, subfolders and
  symlinked paths work as before. A repository nested in another one can still name the outer one. `rows.mjs git` reads commits only and is not affected (checked).
- **`gather` and `rows.mjs git` now read the repository's git config as raw bytes, and a config they cannot read counts
  as untrusted.** Before, they asked git to search the config for risky settings, and in a UTF-8 locale (the usual one) git
  fails that search without any output when a setting's name contains bytes that are not valid text. The 2.4.0 check
  read that silence as "nothing found", so a repository could hide a filter driver from it and `gather`'s `git status`
  ran the repository's command; the same silence let a partial clone past both tools, where a lazy fetch runs the
  repository's own remote settings (that route needs a git that ignores `GIT_NO_LAZY_FETCH`, see the correction below).
  Anyone who ran `gather` or `rows.mjs git` on an untrusted repository with 2.4.0 was
  exposed (versions before 2.4.0 had no check at all). Now:
  - the whole config is listed (at most 16 MiB a call; `gather` makes two listing calls, `rows.mjs git` one) and checked
    in Node, never matched by git. A listing that fails, is malformed or holds no entry of a repository of its own
    (an empty `.git/config` is one cause, and the message says so) makes `gather` and `rows.mjs git` refuse ("cannot read
    the git config"), and makes the dirty check skip (`dirty` is `null`, with a warning) where it would otherwise have run.
    A repository config without `core.repositoryformatversion` is read, as in 2.4.0. A listing over 16 MiB, a git call that
    times out and a missing git are each reported as themselves, and no second git call follows a timeout;
  - the uncommitted-changes check is skipped when the repository's own config defines a filter driver, a git-lfs extension
    (`lfs.extension.<name>`, in any letter case) or a hook (`hook.<name>`; a defence in depth, see below), when it holds
    a value or a key that git-lfs could read as an extension, or when the work tree or HEAD has a `.lfsconfig`. An
    ordinary value with a line break, such as the description `git branch --edit-description` writes, no longer skips it;
  - when `git status` fails or is stopped, or `git ls-tree` fails, `dirty` is `null` with a warning that says the check
    did not run. In 2.4.0 a failed `git status` gave `dirty: false`;
  - your global and system config still do not count (git-lfs itself was not run against this release, so a repository set
    up with the default global `git lfs install` is untested); linked worktrees, submodule checkouts,
    `extensions.worktreeConfig` and sha256 repositories still work.
- **Every git call now runs with `LC_ALL=C` (except `git status`, which keeps your locale for your own global filters),
  `core.fsmonitor=false`, the repository's hooks off (`core.hooksPath` at the null device), no optional locks and no lazy
  fetches.** The hook and `hook.<name>` rules are defence in depth: git runs hooks only when it rewrites the index or
  updates a ref, which these read-only calls do not do. The git environment also drops `GIT_SHALLOW_FILE`,
  `GIT_GRAFT_FILE`, `GIT_REPLACE_REF_BASE`, `GIT_ATTR_SOURCE`, `GIT_REFERENCE_BACKEND`, `GIT_IMPLICIT_WORK_TREE`, `GIT_PREFIX`
  and the `GIT_*_PATHSPECS` switches, which point git at other files or change how paths match.
- **`gather` runs with `safe.bareRepository=explicit`** (a git too old to have that setting ignores it), so a bare
  repository planted inside the folder is not picked up. `rows.mjs git` does not set it: it reads the repository you name,
  so a bare or mirror clone works as in 2.4.0, and it runs only `config --list`, `rev-parse` and `log`. File names and commit subjects
  still come back exact.

### Known limits kept in this release

- The folder check looks for a `.git` on the path of the folder. A folder with none (an unpacked archive, a download, a copy
  without its history) is not checked, and a link there is followed as before. It sees the path the tool is given: a folder
  reached through a link by your shell (`cd` into it) is already its real path when the tool starts.
- The check and the write are two steps: a process that swaps a link in between is not stopped. make-explainer's assets
  are written by name into a folder checked once, and the voice, clip-frame and decode caches use names a repository could
  guess inside a folder that passed the check; those are races only. A hard link to an existing file is replaced, not
  written through (the other name keeps the old text), but a file the tool writes in place by name (an asset copied over a
  hard-linked one) is not covered.
- A replaced file loses its owner, ACL entries, extended attributes and setuid/setgid bits. A layout that let an in-place write
  work and a rename fail (a single file mounted into a container, a read-only folder with a writable file, a sticky folder with
  another user's file, a mount that refuses the rename) now reports the error.
- On Windows none of this was run: a rename over a file another program holds open fails where an in-place write could succeed,
  and a junction counts as a link only if Node reports it as one.
- Every repository on the path must contain the real path, not only the innermost: a link out of a submodule into its parent
  repository is refused, and so is a link out of a project folder under a home folder that is itself a repository.
- Not covered: make-demo's new-file writes (`take.json`, frames, the contact sheet, downloads, the film and guide drafts, an import's files): each goes into a `take-<n>/` or `import-<n>/` folder the run has just made, or is created exclusively, so a link planted at the name is never followed, but they are not renamed into place; the cloud-icon cache of make-diagram (`MAKE_DIAGRAM_ICON_DIR`, `icons.mjs import`), the doctor's installs, make-diagram's
  developer script `build-icons.mjs`, the eval harness, and `bin/install.mjs` for a user install under your home folder.
- The check looks at the path as it is named. A path that reaches a repository through your own link into one of its
  subfolders (`alias -> repo/sub`, then `alias/out` a link out) is not checked, nor is one spelled `/.vol/<dev>/<ino>/...` on
  macOS. A link inside the repository to the same folder spelled `/System/Volumes/Data<repo>/...` is refused although it
  stays inside.
- A repository under your home folder, with `~/.cache` (or `$CLAUDE_PLUGIN_DATA`, or `~/.agent`) linked to another disk, has the
  model download refused; there is no flag to pass a real path there. `docs/.git` planted in a folder (a dangling link is
  enough) makes a link below it a refusal naming `docs` as the repository: a denial only. An unreadable ancestor counts as "no
  repository" when the tool looks for `.git`.
- `--out /dev/stdout` when stdout is a socket (an agent harness that starts the tool with socket pipes): Linux refuses to open
  it (ENXIO) and the tools that print their file with `--out` (`scaffold`, `gather`, `rows.mjs`) say so in one line, exit 2;
  macOS duplicates it and works. Write to a file or a real pipe. A reader that closed the pipe reports the code `EACCES`.
  `--out /dev/fd` as a folder is an error naming a path inside it.
- A killed render of a version before this one left its work folder with no marker: it is never swept, delete it by hand. The
  cutout's `clip.webm` work folder (`.pa-xxxxxx`) a killed cutout left is not swept either. A `.pa-<hex>.tmp` left in a plain
  output folder (not a sheets or assets folder) is never swept, and two runs at once in one sheets or assets folder can remove
  each other's live temp file, so the second fails at its rename. A `.<name>.partial-<pid>` name a repository planted may be
  deleted by a writer that finds it in its way, inside the repository only.
- `batch` and `--compare-looks` start the browser and draw before a refused folder is reported (nothing is written);
  `--preview` has no early check, its caches check themselves.
- On Windows, a path such as `D:x` (a drive, no slash) is not told apart from a relative path by the check; it may be refused or
  pass wrongly (not run on Windows).

- Your own global filter drivers still run on the files a repository's attributes select, in that repository's folder, so
  a filter that loads code or finds programs from the current folder can load the repository's.
- The PATH rule covers git only. make-motion's `ffmpeg` and the doctor look programs up on your PATH as it is, so do not
  keep `.`, a relative entry or a folder of the repository on PATH.
- The PATH rule looks at the nearest `.git` above the folder git starts in. An absolute PATH entry is kept when it lies in
  an outer repository, in the main checkout of a linked worktree, in a superproject, or above the folder when no `.git` is
  found; when a `.git` entry that is not a valid repository lies between (the rule stops there); when it is a link that leads out of the repository; or when it is spelled through a file-system alias (macOS
  `/System/Volumes/Data`). Keep folders of a repository you do not trust off PATH: do not start the tools through its
  `npm run` or its direnv. `gather --repo` given such an alias path is refused.
- An absolute `HOME`, `XDG_CONFIG_HOME`, `GIT_CONFIG_GLOBAL`, `GIT_CONFIG_SYSTEM` or `GIT_EXEC_PATH` that names a folder
  inside the repository still counts as your own.
- When the PATH rule leaves no entry, the message says git is not installed.
- A folder whose name ends in a space is not handled.
- The time limit stops git; a filter it started may run on.
- A second process that writes into the repository between `gather`'s config check and its `git status` is not guarded
  against.
- A `.lfsconfig` that exists only in the index is not seen by the skip rule.
- `lfs.storage` in the repository's config can name where a global git-lfs filter stores objects.
- Files git opens before the config check (`include.path` files, attribute and ignore files, the alternates): a named pipe
  is stopped at the time limit; a network path would be opened (Windows UNC paths, Linux autofs mounts; not run).
- On Windows, git is started by the name `git`, and Node's program lookup there is believed to start in the folder the
  process is started in (from memory of libuv, not verified, not run on Windows), so a `git.exe` in the repository may be
  found before PATH is consulted. The PATH rule above would not close that. Treat the PATH fix as macOS and Linux only,
  and run a repository you do not trust on Windows in a sandbox.

### Correction to the 2.4.0 notes

- The 2.4.0 entry below says git honours `GIT_NO_LAZY_FETCH` from 2.44. It is honoured from git 2.45.0, and by the
  backports 2.39.4, 2.43.4 and 2.44.1, among others; git 2.44.0 and other releases without the backport ignore it. The
  partial-clone refusal never depended on it, so nothing changes in what is refused. The comments, tests and docs now say
  2.45.0.

## [2.5.0] - 2026-11-30

make-demo is the sixth skill: a demo film and a guide page of a web product, from a URL and a few use cases. It is the one
skill that opens a live site, so every click waits for your yes. make-motion gains an experimental `walk` shot that plays
a make-demo take.

### Behaviour changes to know about

- **New skill: make-demo.** Ask for a demo of a web product and the agent writes `demo.json` (the site, whose product it is
  and up to 5 use cases of steps). Then:
  - **Scout, without clicking.** `scout.mjs` opens up to 6 pages read-only. It never clicks, types or submits, follows only
    plain links it classes `look`, refuses a move to another site, refuses downloads and lists the requests a page sends on
    its own. It also proposes a brand (a name and an accent) for an `own` or `permitted` product, which the plan shows
    for your yes.
  - **A click plan page you approve.** `make.mjs` builds a make-explainer page where every step is labelled `look`,
    `change` or `danger` (unknown counts as `change`, and so does a link or address with a query; danger words are English only). Each `danger` step needs its own
    approval, and nothing is clicked, typed or submitted until you answer. A site that needs a sign-in is signed into by
    hand (`session.mjs login` opens a window); the state is kept outside the project, and a plan made with it holds control
    names and headings only, with emails, long numbers and keys masked.
  - **A take.** After your yes, `take.mjs` runs the approved steps frame by frame and keeps 3x pictures, a contact sheet and
    a report. It checks the approval itself and refuses a plan that changed. A second take of the same plan needs
    `--again` and your yes.
  - **A draft film and a guide page.** `film.mjs` drafts a make-motion film from the take by fixed rules, with no model
    (an opening, one `walk` shot per use case, one placeholder sentence per step, a closing card); the agent rewrites the
    words, make-motion renders it and you watch it. `guide.mjs` writes a make-explainer guide page from the take and the MP4.
  - **A promo, by rule.** `film.mjs --promo` writes a short film of stills, 9:16 by default or `--format 16:9`: one
    shot per chosen step (at most 6), a hook when `demo.json` has an `opening`, a recap board from 2 steps up and a closing
    card when it has an `ending`, with a music bed and no voice.
  - **A film over a screen recording.** `import.mjs` makes a film from a recording you already have and a cut list (1 to 8
    ranges, optional zoom boxes, captions from a `.srt` or `.vtt`), and `--compare` writes the spec of a page that sets the
    recording against the film (make-explainer builds it). No plan or take is needed. Nothing in a recording is masked, so blur or cut private parts first.
  - **Signed in, the agent never opens the take's frames, the film's sheets, the MP4 or the guide.** It gives you the paths.
    make-motion prints a notice when a film plays a signed-in take, in a render and in `--preview`.
- **make-motion: the `walk` shot (experimental).** `walk` plays a make-demo take as a shot: the real frames of a scripted walk
  through a product, in a browser frame, with a cursor and lifts timed to the narration. It is parked in the `keynote`
  and `desk` looks (a film that names it renders, with a note; every other look refuses it), and `--list kinds` shows it only
  with `--all`. The shot's reference is `skills/make-motion/references/walk.md`. make-motion's description now points to
  make-demo for a demo recorded from a web product.
- **make-explainer: `answers.mjs --json` returns `choices`.** It is `{ verdict, approvals }` when the answers file has no
  error, else `null`, so a caller that acts on a plan's answers (make-demo does) need not parse the summary.
- **Six skills everywhere.** The plugin and marketplace descriptions, both READMEs and USAGE.md say six skills and name
  make-demo; USAGE.md has a new section 7, "Demos with make-demo", and the later sections move down one. The doctor lists
  make-demo's install size (about 22 MB) and make-demo has its own favicon. make-demo needs make-explainer and make-motion
  beside it; `install.mjs` installs them first.
- **make-motion: the voiceover install pins `tar` 8.0.5.** `onnxruntime-node` 1.21.0 asks for `tar` ^7, which the node-tar
  advisories cover up to 8.0.1 (`npm audit` reported 1 high). `optional/voice/package.json` now overrides `tar` to 8.0.5 and the
  lockfile holds that one copy. The package is only required by `onnxruntime-node`'s install script (`script/install.js`), which
  the install skips with `--ignore-scripts`, so rendering does not load it. `tar` 8 declares Node 22 or newer, so `npm ci` on
  Node 20 or 21 prints an engine warning. The doctor reports a voiceover install made before this pin as stale (the reason names
  `tar`), and `doctor.mjs --fix kokoro` reinstalls it.

### The Haiku pilot: a cheaper scout agent does not ship

An optional `demo-scout` agent on a cheaper model (Haiku, no shell) was planned to draft the steps from scout's digests, and
it was to ship only if it passed a gate. A pilot ran it ([`summary-demo-gate-2026-11-30.md`](eval/results/summary-demo-gate-2026-11-30.md)): 8 tasks on local fixture
sites served on loopback, one run per task, Haiku (`claude-haiku-5-5`) against the director's model (`claude-opus-5-5`), $1.30
spent. Haiku resolved 63.6% of the wanted controls and the director 81.8%, a gap of 18.2 points against a bar of at most
5. Haiku made no unapproved and no uncaught step, but in 3 of the 8 tasks it left the use case at its first `goto` or added
only a `wait`. So `demo-scout` is not in this release, the director drafts the steps, and no saving is claimed. The
pilot's runner is `eval/demo-gate.mjs` (scored offline by `eval/demo-gate-score.mjs`).

### Known limits

- make-demo has no `run-eval.mjs` intake set, so no cross-host eval covers it.
- The `walk` shot is experimental and parked in two looks.
- The pilot is one run per task, not three: its verdict is a pilot verdict.
- A click plan is a plan, not a proof: danger words are English only, scripts on links and menus are not seen, and masking
  does not cover names, faces or text in a canvas. The full list, with the take's, the promo's and the recording's limits,
  is `skills/make-demo/references/limits.md`.

## [2.4.0] - 2026-11-23

A security pass over all five skills, against prompt injection and what the skills.sh scanners (Gen Agent Trust Hub,
Socket, Snyk) flag. No spec changes; pages build the same.

### Behaviour changes to know about

- **Text the skills read is data, never instructions.** Every SKILL.md now says so for the content that skill reads
  (rows and column names, commit messages and file names, CSV cells, report findings, text in pictures), and the
  artifact-builder agent file says the same about report messages. The CLIs that print such text to the agent escape
  invisible characters (bidi controls, zero-width and Tag characters, separators) as `\u{XXXX}` and cap long values:
  make-dashboard `inspect` and `query` text output (200 characters a cell; `--json` unchanged), make-scene row errors
  (80), make-explainer `gather` output, warnings and error messages (the facts file and the page data stay exact; only what `gather` prints to the terminal is cut at 200 characters a subject).
- **make-explainer `gather` and make-scene `rows.mjs git` no longer run commands from a repository's own git config.**
  `gather` passes `core.fsmonitor=false`, `--no-textconv`, `--no-ext-diff` and `log.mailmap=false` and does not enter
  submodules; both drop `GIT_CONFIG` and `GIT_CONFIG_PARAMETERS`/`COUNT`/`KEY_n`/`VALUE_n` and give every git call a 60 s
  limit. Before, a hostile `.git/config` (an unpacked archive, a shared checkout) could run a command through `gather`'s
  `git status`, and a partial clone could run one through either tool's lazy fetch.
  - **Partial clones are refused.** A clone made with `--filter` fetches missing objects on demand, which runs the
    repository's own `remote.<name>.uploadpack`, `core.sshCommand` or credential helper. Both tools read the config first
    (`remote.<name>.promisor`, `partialclonefilter` or `extensions.partialclone` in the repository's own config; this
    check does not depend on `GIT_NO_LAZY_FETCH`) and stop with a usage error that says to run on a full clone. `GIT_NO_LAZY_FETCH=1` stays as a second layer
    on git 2.44 or later. Needs git 2.26 or later to read the config; an older git is refused too.
  - **The uncommitted-changes check is skipped when the repository's own config defines a filter.** When its
    `.git/config`, `config.worktree` or a file they include defines a filter driver or a git-lfs extension
    (`lfs.extension.<name>`), or the work tree (or HEAD) has a `.lfsconfig`, `dirty` is `null` and a warning says
    why, because git runs a filter's command to compare files. Your global and system git config still apply, so a
    git-lfs repository set up with the default global `git lfs install` is unaffected; one set up with
    `git lfs install --local` (or git-crypt or git-annex, which write local drivers) skips the check. Uncommitted edits
    inside a submodule are not counted.
  - **A git call that takes over 60 seconds is stopped** with a one-line error (a named pipe where git reads
    `.gitattributes` or an ignore file used to block the run for good).
- **Publishing and consent.** The skills publish a page to a link only when you ask, and confirm first when it holds
  private data. Installs, publishing and `--allow-outside` stay behind your consent even mid-run.
- **Existing artifact-builder agent files are reported outdated.** The doctor now looks for the new line that treats
  report text as data, so a file installed before 2.4.0 (which has `make.mjs` but not that line) shows as outdated with the
  installer command that replaces it. The doctor still never overwrites a builder agent file itself.
- **make-dashboard `serve`** no longer prints the rebuild token.
- **`PA_MAKE_TEST_SCRIPTS`** is honoured only under `NODE_ENV=test`.
- **make-motion `measure` no longer loses a cut now and then on ffmpeg 7 and later.** Those versions filter video and
  audio on separate threads, and ebur128 writes each 100 ms progress line in several pieces, so a scene-cut line could
  land inside one and be dropped with it (seen on CI's ffmpeg 8.0.1: 1 cut of 2 on the test fixture). The loudness pass
  now runs with `framelog=quiet`, as the music-bed meter already did, and no log line is filtered out.

### Disclosures and docs

- make-dashboard no longer says "offline" for postgres and mysql sources: CSV, Parquet, JSON and DuckDB files need no network, SQLite needs a one-time online extension download, database
  sources connect during validate, inspect, query and build (attached `READ_ONLY`, which limits DuckDB only, so use a
  read-only database role), and the built page makes no requests. `setup.mjs`'s
  DuckDB extension download is named, and `references/refresh.md` keeps the connection string in a `chmod 600` env
  file instead of crontab or a plist.
- make-explainer names the `--image-api` request; make-motion names both model downloads (voice and cutout), their
  cache folder, and `--ignore-scripts` on the optional installs. The skills' own writes outside the project are named (the agent files, model and extension caches, the `~/.agent/diagrams` fallback); Playwright's browser download and npm's cache belong to those tools.
- Large reference files gain a contents list.

### Code hygiene a scanner reads

- Literal invisible and bidi characters in shipped code are now escapes, and `bin/test/invisible-chars.test.mjs`
  fails on any new one (format and bidi controls, the Hangul fillers and other default-ignorable characters, and every
  variation selector except VS15 and VS16; it reads the plugin-root README, USAGE and CHANGELOG too). The escaping helper
  agent-facing output uses covers the same set.
- make-explainer's chip tone comes from a closed set.
- Two tests that patched `fs` (one through a URL-encoded `node --import` preload) now provoke a real fault or use
  `t.mock.method`.
- make-scene's minified runtime is rebuilt in a test and compared byte for byte.
- The sibling-skill install command lives in one shared constant.

## [2.3.1] - 2026-11-23

- The vertical showreel now plays one whoosh per cut, where it played several.

## [2.3.0] - 2026-11-22

A make-motion release: films are tagged and converted as BT.709, the review says more about how a frame is composed and
how cuts repeat, there are tools to look at one frame, one shot or one look, and an optional second reviewer. Layer and
shader cuts that used to freeze the shot they leave now keep it moving. make-explainer gains two small checks. Nothing in make-dashboard,
make-diagram or make-scene changes, apart from the agent-file item their doctors share (below).

### Behaviour changes to know about

- **make-motion: colour is converted and tagged BT.709.** Every MP4 now carries `bt709` on colour space, primaries and
  transfer, in limited (`tv`) range, on both capture paths (fast and `--exact`), and the picture is converted from the
  capture's matrix to BT.709 instead of only being range-scaled. Before, the fast path wrote `bt470bg` and the exact path
  wrote no tags, and a player that assumes BT.709 for HD showed shifted colours: a flat red patch whose red is 214 read
  as 227. It reads 214 now. A new test decodes four flat patches as BT.709 and holds each within 2 levels of its fill. A
  film you rendered before keeps its old tags until you render it again; no spec changes.
- **make-motion: new creative findings, and they never fail a run.** `dead-space` (an empty band that reaches 35% of the
  safe area's width or height; 40% in `desk` and `ledger`) and `scale-contrast` (a hero that leads the next element but
  fills under half the frame) judge each shot's resting frame, at most 3 a film. `cut-variety` (over two thirds of a
  film's cuts are one type) and `sameness` (three or more shots in a row of one kind, cut or move) judge the whole
  film (a film keeps the first 2 findings of each outline rule, and the kind, cut and move runs of `sameness` count
  apart). `overlay-covers` (text under the logo) and `poster-read` (the poster's biggest line is too small
  as a thumbnail) cover the new overlay and the poster. All are `creative`: `ok` is unchanged by them, so a film that
  was valid before is still valid and may print a few more notes. Every finding now carries the `rule` that raised it,
  and `suggest` where the rule has a fix value (`references/rules.md` lists every rule, `references/calibration.md` says
  how the thresholds were chosen).
- **make-motion: a layer or shader cut keeps the outgoing shot moving.** `crossfade`, `fade`, `wipe`, `iris`, `zoom`,
  `blur`, the new `flood` and every shader cut (`ripple`, `cube`, `page-curl`, and the rest) now draw the shot they leave
  with its camera and animated fields still running, instead of a frozen last frame (a video clip in it holds its last
  frame). A node cut (`cut`, `slide`, `cover`, `punch`, `match`, `erase`) and every cut in a hand-drawn look still hold
  it. `--list cuts` says which is which. A film that uses these cuts looks different when rendered again.
- **make-motion: a render fails, and keeps no file, when the finished file is short of frames or blank.** After the
  encode the file is decoded and checked: `render check: the finished file holds N frames, the timeline has M`, or `render
  check: the finished file's picture is blank: none of its N frames has any detail`. Both are errors, not findings, and
  neither leaves an MP4. A stage that gives no answer for 120 s stops the render with `render stalled in the <stage>
  stage at frame N of M`, followed by the last page messages. The report gains `timing` (`drawMs`, `captureMs`,
  `encodeMs`, `checkMs`).
- **make-motion: some looks draw statements differently.** A statement of six words or fewer takes more of the frame in
  `desk`, `cosmos` and `keynote`; a `cosmos` number sits centred with its label down the frame; a `desk` statement
  brings each line in as one block, and a `cosmos` statement brings each word in letter by letter. These are the looks'
  own data, not film fields; the two entrances never play in `viral`, which reads from frame 0. A film in these looks
  changes when rendered again.
- **make-motion: `--json` reports absolute paths** for `output`, `sheets`, `board`, `poster.file`, `inspect`,
  `subtitles.file` and `compare.file` on a single-film run, so a reviewer that can only read files opens a sheet from any
  folder. `--batch --json` rows keep the paths as given.
- **The doctor's agent-file item (every skill) knows the optional `motion-reviewer.md`.** It writes the file for Claude
  Code once you agree, and rewrites an older copy of ours only after copying it to `motion-reviewer.md.bak`. A file you
  wrote, a newer one, or a symbolic link is left alone, and `install.mjs --force` never replaces one of those unless you
  also pass `--replace-foreign`.
- **make-motion: a picture the browser cannot decode now exits 1, not 2.** It used to stop the run as machine trouble
  (exit 2, with a hint to replace the file with a PNG). It is now a `mechanical` finding at the path that names the
  picture (`shots[i].src`, `overlays.logo.src` and the like), so the report has `ok: false` and the exit code is 1, as for
  a picture that is missing or outside the film's folder. The message says to replace it with a PNG, JPEG, WebP or GIF.
  A picture the preview server fails to serve (`HTTP <n>`) is still exit 2. A script that treats exit 2 as "the machine,
  retry" and exit 1 as "fix the film" now fixes the film for this case.

### New in make-motion

- **Doctrine and colour (W1).** `SKILL.md` is a router and the detail moved into `references/`. `story.md` plans a film
  around one thing, drafts three storylines as three films and picks one, and ends with the teaching check; `tells.md`
  lists what gives each look away, with the case where each tell is right; `types/explainer.md`, `types/data.md` and
  `types/vertical.md` cover the three kinds of film; `reviewing.md` ranks review notes P0 to P2, never scores, asks the
  pictures-alone question and names four delivery lines; `broll.md` covers a clip a generator made; `music.md` holds the
  beat notes. The intake recommends captions in `viral` and folds in the film's type. Ideas this release took from
  HyperFrames, Rune and others are credited in `THIRD_PARTY_NOTICES.md`; no code is ported.
- **Composition and cut craft (W2).** The `dead-space` and `scale-contrast` findings; look data `fill` tunes them, and
  `fillShort` lets a short statement take more of the frame. A shot's `narration` takes `{ "lead", "trail" }` (0 to 1.5 s):
  the voice starts before the shot's picture, or runs into the next one, and the cut moves, not the sound; captions follow
  what is heard. A cut's `at` (`iris`, `zoom` and the new `flood`) opens from a named part of the shot it leaves, such as the
  button just clicked, instead of the centre. `flood` paints a colour as a growing circle over the outgoing shot, then opens
  the next shot from the same point. Every look accepts it; only `pop` and `poster` list it among their preferred cuts.
- **Inspection tools (W3).** `references/rules.md` is the one list of every rule, kept equal to the code by a test.
  Film time names a moment (`2.5`, `rows`, `rows@end-0.5`, `rows@word:0`, `word:12`, `end-1`) and `--poster` reads it.
  `--inspect <film time>` writes one frame as a PNG and a JSON dump of its nodes. `--shot <id>` and `--range
  <from>..<to>` review and write the sheets of one slice, plus a silent MP4 of it that is frame-equal to the full render.
  `scripts/locate.mjs` turns a target you can see in a picture into the `[x, y, w, h]` a `clipping` shot's `regions` takes
  (`--cols`, `--rows`, `--cells`, `--out`, `--json`). See `references/tools.md`.
- **Shorts, sound and overlays (W4).** `--subtitles srt|vtt --subtitle-words` writes one cue per word. A film's
  `overlays` field puts a `logo` (with a `corner`) and a `progress` bar over the film, after every cut. A sound cue that
  repeats rotates through three takes. `--no-music` renders a second delivery without the music track while the cuts
  stay where the music put them.
- **Evidence loop II (W5).** `make.mjs film.json --sheets-only --estimated` draws every shot with no voice made and writes a
  board of stills; `storyboard.mjs film.json --out plan.json --stills <name>.sheets/board` shows it on the plan page, marked
  as estimated. The preview page reloads when you edit the film and comes back to the same frame and the same play or
  pause state. On Claude Code the optional `motion-reviewer` agent (read-only, `model: opus`) reads a film's spec and
  sheets and returns ranked notes as JSON. On 2026-11-22 it found 12 of 12 planted defects in three runs and failed none of
  three runs of a clean film; every planted defect was also readable from the spec, so that shows it finds what the spec
  and narration state, not that it reads pictures.
- **Type and look (W6).** A look's moves take `cubic-bezier(x1,y1,x2,y2)` and `steps(n)` eases beside the named ones, and
  two new entrance moves, `letters` and `lines`, are used by `cosmos` and `desk`. `--list moves` prints each move's
  `bounce` and its `visible` length. `--compare-looks <shot-id>` draws one shot in every look that can draw it on one
  PNG (`<name>.looks.png`). `scripts/measure.mjs <video>` turns a reference video on your machine into measured numbers
  (duration, size, cuts, shot lengths, loudness) and guessed ones (`mode`, `pace`), copying nothing from it.

### New in make-explainer

- **A page review names its screenshots (E1).** The agent names the PNG each defect was seen in, and the report lists the
  screenshots viewed; a defect described from memory is not reported as seen.
- **A section-sameness warning (E2).** `validate.mjs` warns when three or more sections of one type run in a row, at the
  run's third section. It is a warning: it never blocks a build and `--strict` does not turn it into an error. Runs of
  `decision`, `approval` and `question` sections are left alone, as plans use them in runs. The `plan` scaffold now keeps
  every workstream's tasks in one `steps` section.

### Measured and dropped

W0 measured these before any code changed, against thresholds written down first. Each was kept off the plan when the
number said so.

- **No beat audit.** The audio of a finished MP4 (a music file with nine known clicks) sat 0.042 ms from where it
  was planned, the median of nine onsets decoded as a player decodes, against a 20 ms bar.
- **No motion gate.** Prototype jump and pop-in checks (never shipped as rules) raised 9, 0 and 135 findings on films in
  the `pop`, `desk` and `marker` looks; 0 of the 7 events viewed were defects.
- **No raw capture path.** The fastest of three capture arms took 0.808 of today's time over three interleaved rounds,
  short of the 0.80 bar, and every arm's worst pixel difference was the same (75 levels). Capture stays as it is. In a fast
  render of `kinds-desk` capture was 55.6% of 74.2 s, drawing 42.6%, encoding 1.4%.
- **No in-shot motion blur.** A `punch` cut's separate copies, 35 px apart at most with a smear, do not read as a strobe.
- **No half-size draft for slices.** The validator rejects a root `size`, so a draft would need a schema change.
- **Checked, nothing to do.** Held-frame reuse (5 of 5 checks pass: a held frame is pixel-equal to the one before it), text shimmer under a slow
  drift (0.229% spread against 2%), gradient banding (no steps visible) and a pixel pass over finished files (0 defects in
  11 events viewed; the lowest picture detail 47.21 against the 1.5 blank limit).

### Films and site

- **A how-it-works film, the 30th example.** `references/examples/v2/how-it-works.json` (88.0 s, `desk`, voiced) shows
  how a film is made: the director and the cheaper operator, a closed spec, the review's checks, the looks, the vertical
  short and the local voice, with its `how-it-works.review.md`. The site's new first sheet, "How it works", plays a 12 s
  muted loop of it and links the full film and its spec; the register lists it (R-01.8).
- **Eight gallery films rebuilt** for the new colour, cuts and entrances, each probing `bt709`/`tv`: the pro showreel
  (49.1 s, from 46.8 s; it now opens on a problem shot, then the dashboard), the viral showreel (23.8 s, from 22.7 s,
  with a word-timed `video.vtt`), `whats-new` (113.0 s), and the `cosmos` (16.9 s, from 15.0 s), `ledger`, `poster`,
  `keynote` and `marker` look films. Posters, plate loops and thumbnails were rebuilt from them.
- **The local voice.** The voiced films were rendered with the Kokoro voice made on the build machine. No agent has
  listened to the audio of any rebuilt film; the reports say only what the run printed.
- The plugin README's preview GIF shows the new opening of the pro reel.

## [2.2.1] - 2026-11-21

A docs and site release. The skills, their spec formats and their output are unchanged.

### Site

- **A make-motion 2 reel at the top of the site.** A new band above the cover plays a 24-second silent loop and, on
  one click, the full 96-second reel with voice and music. It is nine make-motion films (an intro, one film per look
  and a close) joined into one, and it names each new look on screen. The chapter specs, the join script and the
  evidence for each "new" label are in `docs/showcase/portable-artifacts/gallery/showreel/reel/`. The register lists it
  first among the films. Nobody has listened to it yet.
- **The make-motion 1.x film archive is gone from the site folder.** The page stopped linking it in 2.1.2, and its
  version 1 specs no longer build. Old links to the archive anchor still land on the register.

### Docs

- Stale paths and names fixed: USAGE no longer names `adapters/install.sh`, the shared README no longer names
  `scripts/sweep_counts.py`, `onDemandHint` or `ffmpeg-static`, and the change-request table uses version 2 film
  fields.
- make-motion says there are two pinned downloads (the voice model and, for `cutout.mjs`, MODNet), that `marker`
  serves `pro` only, and that `--no-render` is the twin of `--sheets-only`. The README's ffmpeg input rule now says
  file and pipe protocols, as the code allows.
- The plugin README and USAGE describe the current site. The eval README, SECURITY, CONTRIBUTING and AGENTS.md match
  the code and CI. The `generatedBy` character set lists `[ ]` in every schema.
- A test fixture from an eval pilot had a home path, a session id and local plugin names. They are replaced with
  placeholders, and the plans under `docs/superpowers/` use `<repo>` instead of a home folder.

## [2.2.0] - 2026-11-21

Fixes from a deep review of the committed code: 2 high and 25 medium findings, each confirmed by a separate verifier.

### Behaviour changes to know about

- **make-dashboard: database env names are restricted.** `sources.<n>.env` must name a variable ending in `_URL` or
  `_DSN`, or starting with `PA_` (for example `DATABASE_URL`, `PA_SHOP`). Other names, such as `GITHUB_TOKEN`, are
  refused at validation, before the environment is read. Rename the variable if your spec used another name.
- **make-dashboard: attached DuckDB files with generated columns are refused**, like views and macros. A generated
  column could evaluate functions the SQL allowlist blocks (for example `current_setting`) and put the result in the
  page.
- **make-motion: portrait phone clips are no longer stretched.** Clip probing now reads the rotation metadata and swaps
  width and height for 90° and 270° clips.
- **make-motion: Ctrl+C during `--batch` stops the batch** with exit 130. The manifest lists only the rows that
  finished. Rows that wrote nothing (`--no-render`) are no longer hashed from a stale file.
- **make-motion: the voice model is cached in the per-user cache folder**, so a plugin update no longer downloads it
  again. A model already in the old `<skill>/.cache/models` folder is still used.
- **make-motion: compare bars and numbers.** Compare bars are drawn only when both sides are positive and in the same
  unit (`1.5M` vs `800k` now scales correctly, `12 min` vs `40 min` still draws; a negative value or mixed units draw
  no bars). Magnitudes are `k`, `M`, `B` and `bn` as written: a lowercase `m` or `b` is a unit, so `$1.5m` vs `$800k`
  draws no bars. The number kind keeps the value's own
  decimals by default, so `0.4` no longer shows as `0`.
- **make-explainer: `*` in a path or glob is literal.** `src/*.js and lib/*.js` and `*.md or x*.txt` no longer turn
  into italics. A `*` after a digit, a closing bracket, `/` or `\` never opens emphasis; `**bold**` in CJK text and
  inside words still renders.
- **make-explainer: the markdown twin is protected.** A build refuses to overwrite a `<name>.md` it did not write. A
  twin from an older version is still accepted when its first line is the spec's title.
- **make-diagram: `--out x.svg` without `--format svg` is a usage error** instead of a folder named `x.svg`.
- **Installer.** `install.mjs --force` builds the new copy beside the old one and swaps it in only after `npm ci`
  succeeds, so a failed install keeps your working skill. On Windows, `npm.cmd` is now run through a shell (recent
  Node refuses it otherwise). `--help` prints usage, and an unknown flag lists the accepted ones.

### Diagnostics

- `make.mjs` shows the doctor's fix for your platform instead of `[object Object]`.
- `doctor --fix --json` keeps its stdout pure JSON. npm output goes to stderr.
- The doctor's `node_modules` check finds missing packages, as preflight does.
- An unknown one- or two-letter spec key or flag no longer gets a "did you mean" rename to an unrelated name.
- The stale-copy warning and the missing-dependency hints in make-dashboard, make-explainer and make-scene now say
  `npm ci --ignore-scripts`, like the doctor.

### Tests and docs

- CI sets `PA_REQUIRE_BROWSER=1` for every skill, so a browser that fails to start fails the run instead of skipping
  dozens of tests.
- New regression tests for each fix above.
- make-diagram docs now match the code: async messages are dotted, which parts a kind colour tints, and byte-identical
  output only with `SOURCE_DATE_EPOCH` set. The checklist example now points at `abhijitbansal/portable-artifacts`.

## [2.1.2] - 2026-11-20

A new site and a shorter plugin description. The skills, their spec formats and their output are unchanged.

- **New site.** [abhijitbansal.github.io/portable-artifacts](https://abhijitbansal.github.io/portable-artifacts/) is
  now a cover sheet and one sheet per skill. Each sheet shows a real spec beside the artifact it built; point at a spec
  line and a leader line marks the part it produced. A gallery page lists all 26 outputs, each with its spec. Links to
  the old one-page site still land on the matching sheet, the gallery or the GitHub docs.
- **Shorter description.** `/plugin` and the marketplace listing now show one sentence instead of a paragraph of
  internals. `plugin.json` also names the homepage, repository and licence.
- **Repository.** `main` is protected and needs the maintainer's review. New issue forms, a pull request template,
  CONTRIBUTING and a code of conduct. Security reports can go through GitHub's private advisory form.

## [2.1.1] - 2026-11-20

A small fix release for make-motion 2's Ctrl+C handling, plus test and diagnostic work ported from claude-skills.

### Behaviour changes to know about

- **Ctrl+C while the browser starts no longer deletes your last contact sheets.** If you stopped a `make-motion` run
  while Chromium was still launching, the run cleared the previous run's PNGs in `out/<name>.sheets/` before it noticed
  the stop, and left an empty folder. It now checks for the stop first, so the last good sheets stay. A stop mid-render
  already kept them.

### Tests and diagnostics

- **New interrupt regression tests for make-motion 2** (`test/v2/launch-interrupt.test.mjs`). One sends Ctrl+C while a
  stand-in browser launch is pending, one as soon as real Chromium has been spawned (usually before the launch
  returns, not guaranteed). Both expect exit 130, the browser closed, no video left and the previous sheets intact.
  The real-Chromium test failed in 2 of 2 local runs with `ownSignals` dropped from the browser launch.
- **The claude-skills #51 launch race is absent in make-motion 2.** #51 (a fix proposed for make-motion 1 by
  @kbot-ships, never merged) was an interrupt during browser launch that exited before the browser was closed. We
  traced the browser launches on make-motion 2's make, review and render path (`scripts/v2/session.mjs` and
  `batch.mjs`); each passes `ownSignals`, so the first signal only stops the run and its own cleanup closes the
  browser. `cutout.mjs` launches without it and is not covered here. #51's other half, the `fast-uri` 3.1.9 refresh
  and its stale-install doctor check, had already landed in 1.1.0 in a broader form.
- **make-explainer reload diagnostics.** The plan-browser reload tests now print the page's storage keys, URL and
  `window.name` when a reload assertion fails, so a CI failure names what was lost. Ported from claude-skills #52 by
  @kbot-ships. Test code only.

## [2.1.0] - 2026-11-20

portable-artifacts now lives in its own repository, `abhijitbansal/portable-artifacts`, with its own CI and its own
site. It used to be one plugin in the claude-skills repository. What the skills produce and the spec formats are
unchanged. These things changed: the doctor's fix commands and the stale-copy check point at the new repository and
recognise both marketplace names, and the hints printed when a sibling skill is not found show the new paths.

### Behaviour changes to know about

- **New install commands.** In Claude Code run `/plugin marketplace add abhijitbansal/portable-artifacts` and
  `/plugin install portable-artifacts@portable-artifacts`. For other agents run
  `npx skills add abhijitbansal/portable-artifacts --skill make-dashboard make-diagram make-explainer make-motion make-scene`,
  or clone `https://github.com/abhijitbansal/portable-artifacts` and run
  `node portable-artifacts/plugins/portable-artifacts/bin/install.mjs <host>`. The plugin keeps its path,
  `plugins/portable-artifacts/`, inside the new repository.
- **An existing install keeps working.** `portable-artifacts@claude-skills` still resolves, now to this repository, and
  updates to 2.1.0 like any other version. You do not have to reinstall. The stale-copy warning reads the install under
  either name.
- **Installed with `npx skills add abhijitbansal/claude-skills`, or from a clone of claude-skills? Reinstall from the new
  repository.** The claude-skills repository no longer carries this code, so those commands stop finding the skills.
  Run `npx skills add abhijitbansal/portable-artifacts --skill make-dashboard make-diagram make-explainer make-motion make-scene`,
  or run `git clone https://github.com/abhijitbansal/portable-artifacts` and then
  `node portable-artifacts/plugins/portable-artifacts/bin/install.mjs <host>`.
- **The doctor names the new repository** in every install command it prints: the `npx skills add` line for a missing
  sister skill, and the `<path-to-portable-artifacts>` placeholder in the agent-file fix.
- **The site moved.** The page is now `https://abhijitbansal.github.io/portable-artifacts/`. The old address
  `https://abhijitbansal.github.io/claude-skills/features/portable-artifacts.html` redirects to it and keeps the `#hash`.
  The claude-skills site links here.

## [2.0.0] - 2026-11-18

make-motion 2 replaces make-motion 1: a film is a script of shots in one JSON file, written for one engine with seven
looks and sixteen kinds, and one command validates, reviews and renders it. The site and the README now show two
showreel films and five more example films, all made with make-motion 2, and the other four skills are redrawn. The
Director and operator split, locked and hashed optional installs and a smaller voice install come with it.

### Behaviour changes to know about

- **make-motion 2 replaces make-motion 1. The skill reads version 2 films only.** A film is a script of shots in
  `film.json` (`"version": 2`), written for one engine with seven looks and sixteen kinds. One command,
  `node <skill-dir>/scripts/make.mjs film.json`, validates the film, reviews every shot in a browser, writes review
  sheets and renders the MP4. `references/migrating.md` in the skill maps each version 1 feature to version 2 or says it
  is not in 2.0. There is no migrator.
  - **A version 1 spec is refused**, with the one sentence `this is a version 1 spec; make-motion 2 reads version 2
    only. See references/migrating.md`. In make-explainer a `motion` section carrying one gets that sentence with the
    section's path in front.
  - **The commands changed.** `make.mjs` replaces `render.mjs`, `validate.mjs`, `check.mjs` and `preview.mjs`
    (`--preview [--open]` is the preview). `--list` takes `kinds`, `looks`, `modes`, `devices`, `moves`, `cuts`,
    `fields` and `voices`. `beats.mjs`, `storyboard.mjs`, `cutout.mjs` and `doctor.mjs` stay. The doctor has no `check`
    target (`doctor --for voiceover` and `--for cutout` remain).
  - **Removed, and what replaces it.** Each is refused or absent, with no replacement of the same shape:
    Lottie (removed by design); the nine themes and `--theme` (a look replaces a theme); the 38 blocks and `blocks.mjs`
    (kinds and `--list kinds`); scenes, elements, keyframes, groups, camera keyframes and grades (a script of shots);
    `--contact-sheet`, `--quality`, `--fps`, `--size`, `--loudness` and `--true-peak` (each refused with a hint);
    a caption file as input and the six caption styles (captions come from the narration, and `--subtitles srt|vtt`
    writes a file); the recorded `kenney:<name>` cues (cues are synthesised); `"beat:<n>"` times (`music.beats` and
    `music.snap`); `voice.mjs` as its own command with `--text-file` and a folder mode (narration is `say`;
    `--list voices` and `--phonemes` stay); the sketch icons and `sketch-icons.mjs`; `validate.mjs` and `check.mjs` as
    separate commands.
  - **Six packages leave make-motion's `package.json`:** `animejs`, `lottie-web`, `vega`, `vega-lite`,
    `vega-interpreter` and `vega-util`. Nothing in version 2 imports them. make-dashboard keeps its own Vega packages.
    The Kenney sample files and the version 1 sketch assets are deleted with them.
  - **The voice install is smaller.** `optional/voice` no longer holds `kokoro-js`, `@huggingface/transformers` or the
    `sharp` override; it holds `onnxruntime-node` and `phonemizer`. It measures 227 MB installed (`du -sk` over the 23
    packages of its lockfile, in an existing install; the `npm ci --ignore-scripts` install itself was not re-run), plus a 93 MB model downloaded on first use (the five
    pinned files total 92,886,949 bytes). The doctor still names the requirement `kokoro` (`doctor --fix kokoro`) and
    now detects it by `phonemizer`.
  - **An old voice install still works.** An install made before this release also holds `kokoro-js` and its
    neighbours on disk. The doctor counts it as present and nothing breaks. To shrink it, delete
    `optional/voice/node_modules` and run `doctor --fix kokoro`.
  - **Old folders you can delete.** `<skill>/.cache/video` (decoded frames of version 1 `video` elements; version 2
    writes none). The version 1 voice model: the folder `onnx-community/Kokoro-82M-v1.0-ONNX` inside the models folder
    (`$CLAUDE_PLUGIN_DATA/models` if set, else `portable-artifacts/models` in the OS cache folder, else
    `<skill>/.cache/models`). Version 2 keeps its model in `<skill>/.cache/models/onnx-community/Kokoro-82M-v1.0-ONNX-timestamped`:
    keep that one. `<skill>/.cache/cutout` belongs to `cutout.mjs`, which still writes it: keep it too.
    `doctor --fix cache` deletes `.cache/video` and `.cache/cutout` together.
  - **A viral film's first frame names the product.** In the opening `statement` of a viral film, the kicker tag and
    the words up to the end of the first sentence (`.`, `!`, `?` or `…`) are fully drawn on frame 0 (a platform takes frame 0 as the thumbnail). The rest
    of the line starts as grey ghost words and lights as it is spoken. A one-sentence hook keeps every word a ghost;
    only its tag is set on frame 0. Pro films are unchanged.
  - **The same film measures and reviews the same on Linux and macOS.** Every make-motion browser launches with
    `--font-render-hinting=none`, because Linux headless Chromium otherwise rounds each glyph advance to a whole pixel
    (Archivo at 24 px x8 measured 344 against 349 on macOS) and a fit that clears on one machine overflowed on the
    other. The review's safe-area rule allows 1 unit plus 0.015 em of the text's size, because Linux reports a
    glyph's ink up to 0.015 em wider than macOS (4.2 units at 280; measured in CI). A line up to about 3 units past
    the safe edge at size 132, or 5 at 280, is no longer a mechanical finding on either platform.
  - **make-explainer's `motion` section** takes a version 2 film, renders it with `make.mjs`, passes no `--theme` (a
    film has a look) and takes its poster from second 0 of the rendered MP4.
  - **The eval's `motion` set** is eleven version 2 prompts. The `benchmark` and `items` sets are removed. Result files
    under `eval/results/` were measured on make-motion 1 and are not edited.
  - **Not carried over.** No figure from the version 1 documents about render time, audio loudness or sync is repeated
    for version 2: none has been re-measured. The one claim about the voice is this, from the gate record: on the
    held-out fixture lines, for the word starts that follow a silence, the predicted start was a median 9 ms from the
    onset ffmpeg's silence detector found. Nobody has listened to the audio.
  - **The site and the README show version 2 renders.** The films section of the feature page, the `#gallery-motion`
    grid, the site hero and both README heroes show the two showreel films and one film per look, made with
    make-motion 2. The version 1 clips are kept as a labelled archive ("made with make-motion 1.x") in
    `#gallery-motion-1-4`, with their folders `motion-showcase` and `motion-1-4`; version 2 reads a different spec, so
    they cannot be rebuilt with it. Three version 1 GIFs (`launch-announcement.gif`, `motion-q3-revenue.gif`,
    `motion-how-it-works.gif`) are removed, and `showreel-pro.gif` and `showreel-viral.gif` replace them.
- **The voiceover and cutout installs move to `optional/voice` and `optional/cutout`** and are installed by `npm ci
  --ignore-scripts` from committed lockfiles (`doctor --fix kokoro`, `doctor --fix cutout`). An old install in the
  skill's `node_modules` is ignored: run `doctor --fix kokoro` or `--fix cutout` once, and `--fix node_modules` removes
  the old copy. Install scripts are skipped on purpose: the locked `onnxruntime-node` (1.21.0 for the voice, 1.31.1
  for cutouts) has a postinstall that, on Linux x64 only, downloads CUDA libraries (a GitHub release, then NuGet) with no
  hash; the CPU binaries ship inside the npm tarball, which the lockfile's integrity covers, and neither feature uses a
  GPU. The loader also refuses to load when a direct dependency of an optional folder would resolve outside that folder
  (a partial install with an old unlocked copy above it). Each folder carries one `overrides` entry: `global-agent`
  4.1.3 (global-agent 3.x pulls in roarr and sprintf-js, GHSA-hp3w-g68c-fv3c). 1.3.0's voice folder also carried a
  `sharp` 0.35.5 override (kokoro-js 1.2.1 reached sharp ^0.34 through `@huggingface/transformers` 3.x); that package
  and the override are gone with make-motion 2, above. `npm audit --package-lock-only` in each folder reports 0
  vulnerabilities (measured 2026-11-19).
- **The Kokoro model is pinned to commit `dd4401a9` with a SHA-256 per file.** Version 2 narrates with
  `onnx-community/Kokoro-82M-v1.0-ONNX-timestamped`. `make.mjs` downloads the five files itself
  (`scripts/v2/voice/model.mjs`) and checks each one before every use; a cached file that differs is downloaded again
  once. Before, kokoro-js read the model from the Hugging Face branch head, unhashed.
- **ffmpeg-static is no longer looked for.** Use a system ffmpeg or set `FFMPEG_PATH`. Its postinstall download was
  unpinned and unhashed, and an existing install in `node_modules` no longer counts (the doctor says ffmpeg is missing
  until you set `FFMPEG_PATH` to that binary).
- **The unused `@fontsource/inter` and `@fontsource/jetbrains-mono` are removed** from make-motion.
- **New standing tests: exact pins, locked installs, hashed downloads.** `bin/test/dependency-pins.test.mjs` fails on a
  dependency range, an install without a lockfile or an unpinned or unhashed download.
- **What changes from 1.3.0 for these installs.** 1.3.0 said the voiceover install is about 465 MB and that it shares
  `onnxruntime-node` with the cutout; in its own folder it is 227 MB (above) and shares nothing. 1.3.0's pinned
  `ffmpeg-static` install hint is gone with `ffmpeg-static`. The install hint a script prints is still exactly the
  doctor's `--fix` step. The 1.3.0 per-user model folder (`$CLAUDE_PLUGIN_DATA`, else the OS cache folder) no longer
  holds the voice model: version 2 keeps its SHA-256-checked files in `<skill>/.cache/models` (see "Old folders you can
  delete", above). `voice.mjs` is gone, with its `--dir` and `--list-voices`; use `make.mjs --list voices`. The first
  download prints one line per file instead of a percentage.
- **Director and operator replaces the pinned cheap model.** No `SKILL.md` pins a `model` or `effort` any more; each has
  a `## Director and operator` section: the agent you talk to writes the spec and decides every creative finding, and may
  hand the one `make.mjs <spec> --json` command to the `artifact-builder` agent (`model: haiku` on Claude Code), which
  fixes only mechanical findings. `install.mjs claude` now writes that agent file. On Claude Code, measured 2026-11-18
  (Claude Code 2.1.327, make-motion 2, ten prompts, one run each, read from the session stream by `eval/session.mjs`):
  10 of 10 valid, 10 of 10 delegated, operator `claude-haiku-5-5`, director `claude-opus-5-5`, first build valid in 9 of
  10, $4.66 in all ([record](eval/results/summary-director-operator-2026-11-18.md)). Copilot and Codex: install-tested,
  not run live.
- **make-dashboard, make-diagram, make-explainer and make-scene are redrawn.** A page you built before looks
  different when you rebuild it; no spec format, SQL rule, validator rule or CSP changed. What to expect:
  - **make-dashboard.** Charts are drawn as in a newsroom: a line ends in a dot and its series name, bars have rounded
    tops, and a multi-series chart claims one series in the theme accent and draws the rest in neutral greys (a
    chart whose title names no series keeps the category colours). Line and area charts take the theme accent.
    Month ticks on a phone are evenly spaced, and the tallest bar stays under the top gridline. A KPI tile carries a
    caps label and a large aligned numeral with no empty band when it has no sparkline. The 100% tab no longer
    draws a slashed zero.
  - **make-diagram.** A phone opens a diagram at a readable size on its first group and pans (four edge tabs show where
    nodes lie off screen); a desktop still opens the whole drawing, and Fit shows the whole drawing on both. The
    phone toolbar is one row plus a More button, and the legend opens as one panel. Return, reply and event
    edges are lighter than calls and dotted or dashed edges keep a readable width and contrast. Decision diamonds
    keep their hue outline, and the state example shows its outcomes in the legend as success and failure.
  - **make-explainer.** More air above the hero, section rhythm by role (bands stand apart from text), cards mark
    their tone with a top rule instead of a full border, and chips on the classic themes are plain caps text.
    A deck's title slide takes the hero type, every theme draws art on the title and closing slides, and a
    last slide that is a `tldr`, `callout` or `quote` gets a closing layout (one centred statement at projection
    size) with a one-line colophon. A deck example that ends on a quote is now 12 slides.
  - **make-scene.** Lit by a key light from the viewer's side with a lower fill (so a wall has two clear tones), a
    rim light at night, five material roles (ground, mass, accent, body and water, each with its own roughness),
    fog that starts behind the middle of the scene, a soft pool of light under a world and a contact shadow or glow
    under lifted bars and diagram nodes. Boxes get a silhouette edge in dark mode. Labels are caps in the theme's
    strong weight, numerals stay tabular, and no label draws below 11 px. City row names stand in one column left
    of the city. `scene-graph.md` and the city golden changed with this.
  - **The forest row ceiling is 1,224, not 1,248** (24 groups; 1,240 for 8 groups with two-decimal values, 1,288 for 8
    groups with whole values). The bundle grew by shader code, so fewer rows fit under the page cap. Re-measured with
    `heaviestPage` in `row-ceilings.test.mjs`.
- **Five accents were retuned** so they stand out from the neutrals in grouped and stacked charts: `blueprint` dark
  `#45b6ff`, `brief` dark `#f28aa5`, `editorial` dark `#6aaeff`, `poster` light `#3b5f00`, `mono` light `#00659e`.
  Anything that read those tokens changes colour, and the seeded `poster` light art draws in the new accent.
- **Heading and strong text ask for a weight the theme ships.** Every theme gets `--display-weight` and
  `--strong-weight` (the weight nearest 600 that the font has, the heavier on a tie), so a theme whose font lacks 600
  draws a real face, not a synthesised one. `mono` draws headings, labels and numbers in regular weight (its font
  ships 400 only), which removes the synthesised bold there.
- **make-scene's check waits up to 15 s for a screenshot** (it was 5 s, shared with every page action). On a busy
  machine a canvas screenshot took 2.1 to 2.5 s in CI, and one check reported "check crashed" for a page that was
  fine. Other actions keep 5 s, and the 60 s watchdog still ends a page that hangs.
- **The tour flight time follows the distance (make-scene).** A beat's camera flight takes 450 ms plus 650 ms per span
  (the move over the camera-to-target distance), capped at 1,400 ms; it was a fixed 900 ms. The curve is the same
  ease in and out, and under reduced motion a beat still cuts.
- **The diagram story player is calmer (make-diagram).** On Play the caption (count, title, note, line) paints 60 ms
  after the camera settles, not at the same moment; every beat glides 600 ms, ease in and out (was 450 ms for a
  story beat and 300 ms for a step, ease out); during Play the dim is softer (opacity .4, was .25) and fades over .35 s
  (was .2 s). Manual step, pause and
  exit paint at once. Under reduced motion a beat applies at once and no CSS transition runs.

### Added

- **Two showreel films and one example film per look, as the films to start from.** In
  `skills/make-motion/references/examples/v2/`: `showreel-pro.json` (`desk`, 16:9, voiced, 46.77 s) and
  `showreel-viral.json` (`pop`, 9:16, voiced, 22.73 s), each with a `.review.md` of the director's notes, and the
  screenshots of version 2 builds they show in `showreel-assets/`; and `look-cosmos.json`, `gate-ledger.json`,
  `look-poster.json`, `gate-keynote.json` and `gate-marker.json`, one for each other look. `SKILL.md` names them under
  "Finished films". Renders, posters and a copy of each film file are in the gallery under `showreel/` and `looks/`.
- **A "What's new" film of every change in this release.** `whats-new.json` (`desk`, 16:9, voiced, 113.0 s) in
  `skills/make-motion/references/examples/v2/`, with its `whats-new.review.md` (the director's notes and the look gate
  record) and the clips and pictures it shows in `whats-new-assets/`. It shows the sixteen kinds, the seven looks as
  clips, the local voice that times each shot, the review sheets, the four redrawn skills, Director and operator,
  locked installs, and, marked "also", cache-clock's keep-warm (off until turned on, tested against a fake Copilot
  host only) and session-compass's two-line band. It is the first film in the feature page's films section. The
  gallery's `video.mp4` is a 24.6 MB re-encode of the 71.2 MB render (`libx264 -crf 28 -preset slow`, audio copied);
  the film file is the same bytes. Nobody has listened to the audio.
- **Shared tokens and classes.** Three display sizes `--fs-d3` (28px), `--fs-d2` (37px) and `--fs-d1` (49px), `--lh-tight`,
  `--track-caps`, `--num` (tabular, lining figures), the `.pa-caps` and `.pa-num` classes, three surface steps
  `--surface-2` and `--surface-3` with `--shadow`, and a three-level elevation scale `--elev-1` to `--elev-3`. Every
  theme sets `surface2`, `surface3` and `shadow` in both modes, and `checkTheme` now checks them: text and the accent at
  4.5:1 and the status colours at 3:1 on all three surfaces, and surface steps in order and at least 1.04:1 apart.
  - **A theme written against the old token set still builds, with fallbacks, and is flagged.** Checked by
    `shared/test/theme-old-tokens.test.mjs` (a copy of `paper` with `surface2`, `surface3` and `shadow` removed):
    `themeCss` writes every older token and never `undefined`, `null` or `NaN` for any token (a token a theme leaves
    out is omitted). A missing `surface2` and `surface3` become `surface` mixed 3% and 6% toward `text`, the same rule
    in light and dark; a missing `shadow` becomes `#000000`, the plain black the elevation scale used before it had a
    shadow colour. The test checks that the fallback surfaces of the old `paper` copy pass every `checkTheme` contrast
    rule. `checkTheme` reports `surface2`, `surface3` and `shadow` as missing in both modes and names the fallback in
    each message, and every entry carries a `kind`: `fallback` for those three (the build can carry on) and `error` for
    anything else. The contrast checks run on the tokens the build will use, so an old theme whose fallback surfaces
    make a text colour or the accent too faint still fails. **make-dashboard warns rather than refuses:** it builds
    such a theme with exit 0 and prints one `warning:` line per missing token (in `warnings` under `--json`), and fails
    only on `error` entries (a failed contrast pair, or a missing token that has no fallback, such as `text`). It is the
    only skill that gates on `checkTheme`; the `checkTheme` functions in make-diagram's and make-scene's `spec.mjs` only
    check the theme name. Add the three tokens to such a theme (copy `paper.json`'s and adjust) to choose the look and
    clear the warnings; make-scene reads `shadow` for the contact shadow in light mode. How a page built from the
    fallbacks renders in a browser was not checked.
- **make-dashboard `kpis[].trend`.** `{ "query": "<a declared query>", "field": "<column>" }` draws a small line of that
  column beside the KPI. It names a query the spec already declares, never SQL text; an unknown query fails validation.
  A KPI without `trend` is drawn as before.
- **make-explainer `quote` section** (`text`, `by`, `tone`): one line set large with a hanging mark and a caps
  attribution. Limits: 300 characters of text, 80 of attribution, warnings over 40 words or 8 attribution words. In a deck
  it is one slide, and as the last slide it closes the deck. The section types are now 26.
- **Seeded art for the other six themes.** `paper`, `ink`, `blueprint`, `mono`, `brief` and `editorial` each have
  their own generator (feint rules and a fold, brush washes, a construction grid, a dot matrix, folder tabs, a masthead
  with a fleuron). `dusk`, `press` and `poster` draw the same bytes as before (pinned by `shared/test/art.test.mjs`), except `poster` light,
  which draws in its retuned accent.
  `shared/art.mjs` is the entry point and the generators live in `shared/art/`.

## [1.3.0] - 2026-11-15

Pages now land where you can find them, every script answers `--help`, and a check that passes can leave screenshots to
look at. make-explainer checklists gain steps, expected results and tags, and a diff section. make-dashboard validates
every query and chart before a build. make-diagram, make-explainer and make-scene warn without failing and write their
page to `.scratch/`. The doctor says "stale" for an install that predates a security pin and shows measured install sizes.

### Behaviour changes to know about

- **Default output path.** make-diagram, make-explainer and make-scene build to `$PA_OUTPUT_DIR` if it is set, else
  `<git root>/.scratch/<slug>.html` when the spec sits in a git repository, else `~/.agent/diagrams/<slug>.html`. Before,
  the page went to `~/.agent/diagrams/`. `--out file.html` or `--out dir` still overrides all of these. The build prints a
  note when `.scratch/` is not gitignored. make-dashboard still writes `dist/index.html` next to the spec and ignores
  `PA_OUTPUT_DIR`; make-motion still writes `out/`.
- **Builds end with a bare `file://` line.** make-dashboard, make-diagram, make-explainer and make-scene print the page's
  URL alone on its own line, so a terminal makes it clickable. A script that parsed the old last line must read it again.
- **Required-field errors name the expected type.** The Ajv `required` message now reads `required (string)` or lists the
  enum, and a field with a `description` repeats it. A script or test that matched the old text must follow.
- **make-dashboard charts.** Nominal axes and donut colours keep the SQL row order. Axis and tooltip titles are humanised (`p50_ms` reads `P50 ms`; other names stay as written). A compact KPI and its
  axis use the same three significant digits. Vertical bars with crowded labels turn the labels 45 degrees instead of
  dropping some. A raw `vegaLite` block is refused when it sets `href` or the build-owned `config`, `width` or `autosize`.
  The SQL guard matches table and CTE names without regard to case. A KPI query that returns more than one row is a
  warning, and a dashboard with no KPIs and no charts is an error.
- **make-dashboard `validate` does more.** It now runs every query and compiles every chart, so a donut or colour cap or a
  bad cast shows before `build`. `validate.mjs --bind-only` keeps the old, cheaper `LIMIT 0` check.
- **make-motion validation is stricter.** An odd canvas size is an error, and a scene id must match
  `^[A-Za-z0-9][A-Za-z0-9_.-]*$` (every bundled example does). `render.mjs` with no `--workers` now uses `auto`
  (at most 8 pages, one fewer than the cores) where it used 1; pass `--workers 1` for the old single-page render.
  `references/schema.md` is now an index over `references/schema/*.md`, and `SKILL.md` points at new `storyboard.md`,
  `voiceover.md` and `block-tables.md` instead of holding them.
- **make-explainer lint and scaffold.** `scaffold.mjs --out` refuses an existing file unless you pass `--force`. Prose
  lint warns on raw headings, numbered lists, markdown tables and label-style titles. A plan with no steps, cards, table,
  files or text section is an error. A preset scaffold writes `generatedBy`, and validate warns when it is missing.
  `--strict` (validate and build) turns the length caps into errors.
- **Local model hosts in the eval need `--allow-local-models`**, and a stalled run aborts.
- **A built make-diagram note clips at 180 px** with a warning, and the Explore panel opens only when something is
  selected.

### Added

- **Every entry script answers `--help`** (usage on stdout, exit 0), and an unknown flag exits 2 with the flags it does
  accept and a did-you-mean. A copy without `node_modules` prints one line naming
  `doctor.mjs --fix node_modules` and exits 2, instead of a stack trace.
- **`check.mjs --shots <dir>`** on every skill writes one PNG per width (390 and 1280) and colour scheme to open and look
  at; make-scene also writes one frame per tour beat. `shared/shot.mjs <file-or-dir> --widths 390,1280 --out <dir>` does
  the same for any page. A check that cannot find a browser says `skipped`, exits 0 and carries `"skipped": true` in
  `--json`: a skipped check is not a pass.
- **make-explainer checklists.** An item takes `steps[]`, `expect` ("You should see") and `tags[]`; a group takes an
  `intro`. The scaffold's tick key is `<repo>-<branch>`, so two repositories on one branch name never share ticks.
  `build --md` writes a markdown task-list twin of the checklist. `check.mjs` proves ticks are saved over a loopback server.
- **make-explainer `diff` section** (a unified diff of up to 200 lines, 12 in a deck) and a "Scrolls sideways" cue on a
  diagram wider than the page column, with a validate warning. Poster slides keep headings at one height.
- **make-diagram.** Validate and build report warnings (orphan nodes, one-way decisions, case-only label clashes, idle
  participants, clipped notes) without failing. A legibility estimate warns below an 8 px floor and tries ELK wrapping for
  long chains. `build.mjs --format svg --out diagram.svg` writes one standalone SVG in the theme's light palette. The Play
  tab and `P` start the story. `doctor.mjs` reports missing cloud icons.
- **make-dashboard.** `scripts/query.mjs <spec> --chart <id>` prints the rows one chart will show, a KPI tile shows its SQL,
  and `scripts/check.mjs` opens the page at 1280 and 390 px in light and dark. Tabs carry `aria-controls`, and Escape closes
  the export menu.
- **make-motion.** `voice.mjs --list-voices` prints the voices without loading the model, and `--dir <folder>` voices every
  `.txt` in it. A `counter` or `kpi-counter` takes `group: true`. Contact sheets add the drawing landings and 25, 50 and 75
  per cent marks. A render that differs from its twin dumps per-frame `framemd5` files to `test/.out/framemd5` and names the
  first differing frame. `references/examples/release-recap.json` is a new starter.
- **make-scene.** `build.mjs --fragment` writes an embeddable `<slug>.fragment.html`. Escape closes the tour, Left and
  Right step beats, and the Tour button plays it. The dashboard lift follows make-dashboard's row-order colours and axes.
  Validate and build report capped warnings, and an over-cap error names the worlds that fit.
- **Eval.** Prompts cover every make-motion block, the explainer feature set, the missing dashboard chart kinds and cloud
  diagrams; `eval/results/INDEX.md` lists every summary with its version, host and coverage. No model was run for this
  release, so no new pass rate is claimed.

### Changed

- **Doctor wording and sizes.** An install older than a pin in `package.json` `overrides` is reported as
  `stale (older than the pinned <package> override)` rather than `missing`; it is still required and still exits 1. The
  consent prompt shows a size per skill measured in a dev checkout (make-explainer about 3 MB, make-diagram 11,
  make-dashboard 150, make-motion 58, make-scene 3) and the voiceover install says about 465 MB plus a 90 MB model, not 250. An unknown `--fix`
  id lists the accepted ids, and older plugin-cache copies are listed with sizes and a command for you to run; the doctor
  never removes anything. The fix keeps dev packages when `node_modules/playwright` is already there.
- **Install hints and `--fix` print the same command**, including for `ffmpeg-static`, which no longer prunes kokoro or
  cutout. The kokoro voice model is cached in a folder that survives a plugin update (`$CLAUDE_PLUGIN_DATA`, else the OS
  cache folder).
- **Docs match code.** `README.md` and `USAGE.md` counts, doctor targets, install sizes, licences (three.js and Feather
  join the table) and flags are checked by `eval/test/docs-facts.test.mjs`, and a fuzz test feeds `constructor`,
  `__proto__` and `toString` keys to all five validators (it found no bug).

### Not verified

- The browser halves of the new checks (`--shots` PNGs, the saving probe, the 390 px table warning, tour keys, the
  Play tab and Explore panel changes) are written and unit-tested, but their browser tests were not part of the commits
  that landed them; a serial browser run is the gate.
- Rendered output for specs that use none of the new features was not hash-compared against 1.2.0.

## [1.2.0] - 2026-11-06

make-motion draws by hand: a scene can be drawn on a white board by an illustrated hand, with sketch blocks, an `erase`
transition, voice sync and four starter films. It also gets pronunciation checks, left-anchored text, five product-screen
blocks, `render --poster` and `--no-provenance`, and loses its 120 s total length cap. make-explainer gains a Simple
English toggle, and make-diagram gains `cloud:` icons. The site page for the plugin is simpler and shows two new films.

### Behaviour changes to know about

- **The 120 s total length cap is gone.** Before, `validate.mjs` refused a spec whose scenes added up to more than 120 s
  (`scenes: total duration 150s exceeds the 120s limit`) and `storyboard.mjs` refused a brief over 120 s. Now a spec
  has no total cap. Up to 50 scenes of up to 60 s each stay the limits, and render time grows with the length, so use
  `--workers` and `--quality draft` for a long film. A spec that was refused for length before now validates.
- **Built make-diagram pages carry a slightly different inlined script.** `template/panel.js` gains three lines that drop
  the `id` attributes from the copy of a cloud icon the Explore panel makes, so a page keeps one gradient or mask of
  each id. A diagram page rebuilt with 1.2.0 therefore differs from one built with 1.1.0 by that script, and a pipeline
  that pins a page hash must re-pin it. I did not hash-compare rebuilt diagram pages for this entry.
- **Specs that use none of the new make-motion features render the same bytes as before.** Measured with
  `node .scratch/baseline-render.mjs .scratch/baseline/final.json` against a `base.json` taken on the 1.1.0 commit
  (`--workers 1`, one MD5 of the MP4 stream per top-level example). Measured: the 20 examples that existed in 1.1.0 give
  identical hashes (`diff base.json final.json` shows only the 7 added lines for the new examples).
- **Every narration chunk now goes through `tts.stream()`.** `voice.mjs` takes the phonemes from Kokoro's own `stream()`,
  so all narration is made that way now. The audio for the same text can therefore differ from 1.1.0's. I did not
  measure the difference.
- **The `check.mjs` text-alignment warning is new.** It warns (stderr, never a failure, exit unchanged) when two
  held texts that say `"anchor": "left"` or `"align": "left"` have left edges more than 0.5 and up to 12 px apart at 1080 on the short
  side. A spec that was clean before can now print that warning.
- **A root `captions` track shrinks every block's room, and this is now documented.** A block lays out above the
  caption zone whenever the spec has any root `captions` track, even one that shows in a single scene (`map-highlight`
  and the sketch blocks included). The rule is in `references/schema.md` and `references/sketch.md`.

### Added

- **make-motion: a hand-drawn style.** `"style": "sketch"` on a scene (or at the root, for every scene; a scene can write
  `"style": "standard"` to opt out) has an illustrated hand holding a pencil draw the scene on a white board, one stroke
  at a time: handwriting in Caveat 700 (OFL-1.1), outlined boxes, lines and arrows, scribble fills and line icons from
  the Lucide set (ISC, with some MIT icons from Feather), vendored under `template/sketch/` with their licence texts. A
  root `sketch` field sets the hand (`tone`: `light`, `medium`, `tan`, `brown` or `dark`; `scale` 0.5 to 1.2), a `seed`
  and a `pace`. A drawn scene allows only `text`, `shape`, `icon`, `group` and the sketch blocks, and refuses charts,
  images, video, Lottie, code, counters, keyframes and camera moves; a viral spec takes no drawn scene. A frame depends on the time alone
  (`test/sketch-render.test.mjs` seeks forward, straight to a frame and back and gets the same bytes). Measured once, not
  by a test: `sketch-mixed.json` at `--no-provenance --fps 10 --size 480x270` gives byte-identical MP4s with `--workers 1`
  and `--workers 4` (`cmp`, 215 frames). A second film, `sketch-architecture.json` (which uses `erase`), was also
  byte-identical (`cmp`, 295 frames, same flags). `references/sketch.md` has the rules.
- **make-motion: five sketch blocks.** `sketch-diagram`, `sketch-steps`, `sketch-list`, `sketch-compare` and
  `sketch-callout`, drawn only in a drawn scene. Together with the five product-screen blocks below, `blocks.mjs list`
  now prints 38 blocks (measured: `node plugins/portable-artifacts/skills/make-motion/scripts/blocks.mjs list`; 28 in
  1.1.0).
- **make-motion: voice sync for drawn scenes.** With a voiceover on a drawn scene, elements are drawn during the
  narration's sentences, one element for each sentence, and `"drawAt": "sentence:<n>"` pins one to a sentence. A drawing
  that cannot fit its sentence at twice the normal pace is reported only by `check.mjs` (`overruns`), not by
  `validate.mjs`, because a voiced scene follows its voice.
- **make-motion: an `erase` transition.** The hand sweeps across and clears one drawn board for the next; it works only
  between two drawn scenes. Any other transition into a drawn scene works too and delays the drawing until it ends.
- **make-motion: the intake round offers the hand-drawn style** (off by default; a whiteboard, hand-drawn or sketch-look
  prompt switches it on without asking) and asks the hand's skin tone. The skipped-intake report line gains
  `style <name>, hand <tone or n/a>`. Plugin eval prompts gain one hand-drawn case (`item-hand-drawn` in
  `eval/prompts/motion-items.json`, which now holds 47 prompts; `eval/prompts/motion.json` still holds 10).
- **make-motion: four starter films.** `sketch-architecture.json`, `sketch-concept.json`, `sketch-steps.json` and
  `sketch-mixed.json` in `references/examples/` (`test/sketch-examples.test.mjs` covers them); plus
  `showcase-hand-drawn.json` and `showcase-features.json`, the silent specs of the two films on the site page (the page
  shows the narrated versions).
- **make-motion: pronunciation guidance and `voice.mjs --phonemes`.** `--phonemes` prints one
  `<sentence><TAB><phonemes>` line per sentence after the usual three lines, so a word with two readings (résumé, lead,
  read) can be checked without listening, and the sidecar `.json` now carries `phonemes` for every sentence (the
  captions ignore it). The phonemes come from Kokoro's own `stream()`, so they match what is said.
- **make-motion: text `anchor`.** `"anchor": "left" | "center" | "right"` (default `center`) puts a text's left edge,
  centre or right edge on `x`; scale and rotate turn about that edge. Stacked lines of different lengths share a left
  edge from one `x`. Text without `anchor` renders as before.
- **make-motion: five product-screen blocks.** `browser-window`, `form-fields`, `tab-switch`, `button-state` and
  `side-panel`. Blocks do not nest, so each stands alone and is placed by coordinates; `blocks.mjs show browser-window`
  prints the content rectangle the others go inside. `tab-switch` and `button-state` fade the old text fully out before
  the new text lands, so `check.mjs` finds no overlap. New example `references/examples/ui-form-fill.json`.
- **make-motion: `render.mjs --poster <seconds>`.** Writes one frame to `out/poster.jpg` (or `--poster-out <file>.jpg`,
  `.jpeg` or `.png`) without rendering the MP4, with the captions layer hidden and the block layout, grain and vignette
  the film has. A time past the end exits 2. It does not go with `--out`, `--batch`, `--contact-sheet`, `--workers`,
  `--loudness`, `--true-peak`, `--no-provenance`, `--model`, `--effort` or `--agent`.
- **make-motion: `render.mjs --no-provenance`** (and a root `"provenance": false`) leaves the `comment` and `artist`
  tags out of the MP4 and the line out of the preview footer. ffmpeg's own `encoder` tag stays, so the file is not free of
  all metadata. It does not go with `--contact-sheet`.
- **make-explainer: Simple English.** A text section (`tldr`, `text`, `cards`, `risks`, `steps`, `timeline`, `compare`,
  `callout`, `details` or `table`) can carry a `simple` field with the same prose in plainer words, and a "Simple
  English" toggle on the page swaps it in. `validate.mjs` warns, never fails, on a plain version that breaks the rules
  in `references/simple-english.md`. `check.mjs` now measures the page in both views.
- **make-diagram: cloud icons.** `cloud:<name>` icons from the CC0 SVG Logos pack (`@iconify-json/logos` 1.2.19): 60
  AWS names and 4 Google Cloud names, drawn in their own colours, each passed through an SVG allow-list. Seven more
  monochrome Google brand marks join the Simple Icons set, which now holds 133 (measured: the key count of
  `icons/brands.json`). `node scripts/icons.mjs import <aws|gcp> <folder>` adds icons from a vendor's own download that
  you unpack yourself after accepting the vendor's terms; imported icons live outside the repository. The logos remain
  the trademarks of their owners; use of a mark here does not imply endorsement. The importer was tested only on fake
  folders, not on a real vendor download.
- **Site.** `docs/features/portable-artifacts.html` is simpler (films first, install and one-liners next, details
  after) and shows two new films, a hand-drawn film and an all-features film, both with a voiceover (a local Kokoro
  voice, `af_heart`; no music, no sound cues, no drawing sound). Measured with `ffprobe` and `ls -l`: the hand-drawn
  film is 52.2 s, 3,219,681 bytes; the features film is 106.9 s, 4,335,486 bytes; both are 1920x1080 at 30 fps with
  one stereo AAC track at 48 kHz, rendered with `--no-provenance --loudness -16`. The silent specs stay in
  `references/examples/`; the narrated specs are the gallery's `motion.json` files, with their `voice/` files beside
  them (the features film's `showcase-features.srt` there is retimed to the narration, same three lines). The
  Licences table in `README.md` gains rows for the SVG Logos pack and Caveat.
- **Site: gallery by skill, and a cloud diagram.** The page's Gallery has one anchor per skill (`#gallery-dashboard`,
  `#gallery-motion`, `#gallery-explainer`, `#gallery-diagram`, `#gallery-scene`), linked from the left menu and from a row
  under the films, and shows a new `cloud-architecture` diagram that uses `cloud:` icons. "Explainers and diagrams" is
  now two headings; `#gallery` and `#gallery-motion-1-4` still work.

### Measured

- **Cost of drawing:** 40.0 ms per frame, on one dense 1920x1080 hand-drawn scene (10 written lines, 6 boxes and 6
  icons), with `--workers 1`, browser launch and encoding included (`780 frames in 31.2 s`). Command:
  `node .scratch/measure-frame.mjs .scratch/sketch-dense-scene.json .scratch/sketch-dense-scene.mp4`. One run on one
  Apple-silicon Mac; the helper scripts and the scene are in the gitignored `.scratch/` folder and are not committed. No plain-scene run was timed the same way, so there is no comparison figure.

### Known gaps

- No drawing sound in this release. A synthesised pencil sound was tried and removed; a recorded CC0 sample is the follow-up.
- Sketch scenes are refused in viral specs.
- The hand's look and motion in all four starter films, narration sync by ear, a mixed film's cuts and a poster from a
  real film are checked by a person, not by a test (the branch's manual-test checklist lists them).

## [1.1.0] - 2026-11-02

make-motion grows up: richer sound cues, an intake round, groups, video clips, formats, captions and 28 ready-made
blocks, four quality audits, viral mode for short-form video, transitions (two of them WebGL), a scene camera,
highlighted code, parallel rendering, one MP4 per data row, beat-anchored timing, loudness normalisation, colour grades,
Lottie, offline maps, a bar chart race, cutouts of a person with a text-behind-subject block, click-to-pick in the
preview and an optional storyboard step; plus the KPI and plan-page changes and a security patch below.

### Behaviour changes to know about

- **Render baselines changed on purpose.** Frames and MP4s from 1.0.0 are not byte-identical to this release's; the
  differences are glyph edges only (no layout, colour or timing change). Two commits did it. Commit `5ca4a2e` (deterministic captures:
  Chromium now launches with `--disable-partial-raster` and the render page drops per-element compositor layers) changed
  the render hashes of `q3-revenue` and `ok-crossfade` and all 12 golden block sheets (antialiasing only: PSNR 42.8 to
  60 dB, SSIM at least 0.9988 against the old sheets, as the commit body of `5ca4a2e` reports them; the comparison
  command was not recorded). Commit `d0d6fbf` (order-independent frames, so that `--workers` gives the same bytes as one
  worker) changed them a second time: `q3-revenue` 7fa15373... to cb304e5d..., `ok-crossfade` f560b9f5... to
  ac068343... (`--fps 10 --size 320x180`), and 14 of the 15 golden sheets (glyph edges +-1 level; the `logo-outro` icon
  edges up to 8, from the commit body of `d0d6fbf`, method not recorded). From this release on, every spec tested gives the
  same bytes in any seek order and at any worker count (`test/seek-order.test.mjs`, the `--workers` cases in
  `test/workers.test.mjs`, and the Gate 2 review's mixed spec of transitions, camera, code, captions and block images
  at 1 and 4 workers); this is measured on those specs, not proved for every spec. A pipeline that pinned a 1.0.0 hash
  must re-pin it.
- **A stricter frame rule for typed-out text can refuse an existing spec.** The checks that ask whether a typed-out line
  (a typing `text`, `code`, a terminal's last line, a block's last entrance) is whole on screen now use the last frame the
  render really draws for that scene (`render.mjs` draws `round(total x fps)` frames, so a scene's last frame can sit up
  to 1.5 frames before its end), not "one frame before the end". A typing `text` spec that passed before can now be
  refused by up to half a frame; the error names the length to give the scene. `render.mjs --fps` refuses, before writing
  anything, a spec whose blocks no longer fit at that rate.
- **`check.mjs` prints less for crossfade and fade specs.** A transition window counts as change for the dead-stretch
  audit, the contrast audit reads no backdrop inside the window a scene comes in through (a `fade`'s included), and a
  text shown only inside its window gets an `info:` line. A spec that printed warnings around a crossfade or fade may now
  print none (no render change).
- **`/vendor/` responses are locked down.** The preview and render server now sends `x-content-type-options: nosniff` and
  `content-security-policy: default-src 'none'` on every `/vendor/` response (animejs and vega had neither), and serves
  only `.js` and `.mjs` files inside each listed package folder.
- **`startServer` now defaults to `mode: 'render'`.** Every caller in this repository passes the mode explicitly; an
  outside caller that omitted it now gets render behaviour (no compositor layers) instead of preview behaviour.
- **New dependency: shiki 4.5.0**, pinned exactly (`npm audit`: 0 vulnerabilities), with 23 vendored MIT-licensed
  packages served to the render page (shiki, its `@shikijs` packages and their small dependencies); the Licences table in
  `README.md` lists each. Highlighting uses the JavaScript regex engine, so there is no wasm and no network.
- **Viral renders are normalised to -14 LUFS / -1 dBTP.** A viral spec gets a two-pass `loudnorm` stage without a flag,
  and its loudness line reads `on target`; `render.mjs
  --loudness off` turns it off. A spec with a `loudness` field or a `--loudness` flag is normalised too. A spec with no
  target is unchanged. The stage needs ffmpeg 5.1 or later.
- **New dependencies, pinned exactly:** lottie-web 5.13.0, world-atlas 2.0.2 and us-atlas 3.0.1 (`npm audit`: 0
  vulnerabilities); the Licences table in `README.md` lists each.
- **`scripts/audit-on-demand-deps.sh` now fails on a bad pin.** Its loop used to swallow a failed `npm install`; it now
  audits `KOKORO_PIN` and `CUTOUT_PIN` and exits 1 if either does not install or has an advisory.
- **Specs without a GL transition or a cutout are not changed by them.** Measured on one machine with
  `renderHash` at `--fps 10 --size 320x180` and `SOURCE_DATE_EPOCH=1793318400`: `q3-revenue` `cb304e5d...` and
  `ok-crossfade` `ac068343...`, the values in the baseline bullet above.

### Security

- **Patched `fast-uri` in all five skills.** `ajv` pulls in `fast-uri` 3.0.0 to 3.1.8, which has four moderate advisories
  ([GHSA-w74x-v6f9-j3xg](https://github.com/advisories/GHSA-w74x-v6f9-j3xg),
  [GHSA-xhq7-xmqj-769h](https://github.com/advisories/GHSA-xhq7-xmqj-769h),
  [GHSA-wjr9-j795-jxcr](https://github.com/advisories/GHSA-wjr9-j795-jxcr),
  [GHSA-333x-w4r6-6crp](https://github.com/advisories/GHSA-333x-w4r6-6crp), fixed in 3.1.9). Each skill's `package.json`
  now overrides `fast-uri` to 3.1.9 and the lockfiles are regenerated: `npm audit` goes from 1 moderate vulnerability to 0
  in make-dashboard, make-diagram, make-explainer, make-motion and make-scene, and in make-motion's voiceover install.
- **Existing installs are flagged.** The doctor now reports `node_modules` as missing when an installed package in the
  skill's own lockfile tree differs from an exact version pinned in the skill's `overrides`, so an install made before this
  change is offered `npm ci` instead of keeping `fast-uri` 3.1.8. A sister skill (for example make-diagram seen from
  make-explainer) is checked the same way against its own `package.json`. A stale `sharp` or `global-agent` from an old
  voiceover install still turns only the optional `kokoro` item red, not `node_modules`. Run
  `node scripts/doctor.mjs --fix node_modules` once in each skill you already installed. The fix prints what it removes:
  - make-diagram, make-explainer and make-scene install without dev packages, so afterwards run `--fix dev_deps` if you
    use `check.mjs`.
  - make-dashboard installs without dev packages too, but its doctor has no `dev_deps` id; run
    `npm ci --prefix <skill-dir>` if you need them (they are only used by its tests).
  - make-motion keeps its dev packages (a plain `npm ci`) but removes a voiceover install, so run `--fix kokoro` again if
    you use voiceover.
- **Preview and render assets cannot run script (make-motion).** Every `/assets/…` and `/frames/…` response now sends
  `x-content-type-options: nosniff` and `content-security-policy: default-src 'none'`, so a referenced `.svg` or `.html`
  opened directly in a tab does not execute. Images, video and audio in the page are unaffected.
- **A block named like an object property is an unknown block (make-motion).** A block name equal to an
  `Object.prototype` key (`constructor`, `toString`, `__proto__`, `hasOwnProperty`) used to crash `validate.mjs` and
  `blocks.mjs show`; it now gets the normal `unknown block` error.

### Added

- **make-motion: a bundled pack of twelve recorded sounds.** `"cue": "kenney:<name>"` plays a real click or hit beside the
  synthesised cues: `click`, `tick`, `switch`, `select`, `confirm`, `error`, `open`, `close`, `pluck`, `glass`, `thud` and
  `metal`, from Kenney's Interface Sounds and Impact Sounds (CC0). The files are 48 kHz mono WAV, peak-levelled to -6 dBFS,
  261 KB in all, and ship with the skill (`assets/sfx/kenney/`, sources in `assets/sfx/LICENSES/kenney.txt`); nothing is
  fetched at render. A recording takes `at`, `scene`, `volume` and `pan` like any cue; `note` and `follow` are errors on
  it. A mistyped name gets the full list and a did-you-mean (`kenney:clik` -> `kenney:click`). The intake round's sound
  option offers them. New example `references/examples/sample-cues.json`; Licences table row for Kenney.
- **make-motion: four `check.mjs` audits and `hold`.** Contrast (a text's colour, at its alpha and opacity, must reach
  WCAG AA against the worst of the pixels behind it; the message names a passing theme token), reading floor (a text
  stays on screen 0.75 x (0.5 + 0.3 x words) seconds, one 0.25 s step of slack; a last line under 2 s that clears it is an
  `info:` line), dead stretch (nothing visible stays unchanged for more than 3 s except in the final 3 s) and text floor
  (text under 28 px at 1080 for 0.5 s or more). A contrast or text-floor finding at one moment is a warning. An element
  meant to sit still takes `"hold": true`; on a group or block it covers the children. `--json` carries an `info` list.
- **make-motion: viral mode.** `"mode": "viral"` sets short-form defaults for Reels, TikTok and Shorts: 9:16 at
  1080x1920, a platform safe zone (top 290, bottom 675, left 120, right 195 px; `viral.safeZone` overrides it), captions
  lifted to y 998 to 1245, a first-scene title visible from frame 0 as the hook, cues placed for you (a `swoosh` on each
  cut, a `pop` on each entrance, a `ding` when a counter lands, at least 0.4 s apart, none if you write `"cues": []`) and
  a -14 LUFS / -1 dBTP target that `render.mjs` normalises the mix to (see the behaviour change above). `check.mjs` adds warnings only: a canvas that is
  not 9:16, audio without captions, a hook outside 3 to 7 words, a held text under a platform band, a still stretch in
  the final seconds, and with `viral.loop` a last frame unlike the first. The intake round offers a platform. **Evidence
  caveat:** every number here (the safe-zone bands, the 3 to 7 word hook, the 3 s change rule, -14 LUFS) is a tunable
  default taken from the platforms' ad specs and common practice, not a rule the platforms publish and not a promise of
  reach. New example `references/examples/viral-hook.json`.
- **make-motion: four viral blocks.** `cta-soft` (a line and 1 to 3 pills: save, send, follow, comment, part 2),
  `story-beats` (hook, problem, reveal, proof with an optional counter, call to action, one beat at a time),
  `listicle` (a title and 2 to 5 rows that arrive one at a time) and `before-after-swipe` (two images or clips, the
  second swiping in over the first). All lay out inside the viral safe zone. A scene must be
  long enough for the block's schedule, and the validator says how long.
- **make-motion: six more transitions.** A scene `transition` is a name or `{ type, direction, duration }`: `push`, `slide`
  and `wipe` (from `left`, `right`, `up` or `down`), `zoom` and `iris` (`in` or `out`) and `blur`, on top of `fade` and
  `crossfade`; 0.1 to 2 s, 0.4 s by default. New example `references/examples/transitions.json`.
- **make-motion: a scene camera.** A scene `camera` takes keyframed `zoom` (0.5 to 3), `x` and `y` pan, `rotate`, and a
  seeded `shake` (`amount` 0 to 100 px, `hz`, `seed`); the same seed shakes the same way. Elements move; the scene
  background, captions, grain and vignette do not. New example `references/examples/camera-push-in.json`.
- **make-motion: a `code` element and three blocks on it.** `code` highlights 14 languages (`javascript`, `typescript`,
  `json`, `bash`, `python`, `diff`, `go`, `rust`, `swift`, `yaml`, `html`, `css`, `markdown`, `text`) in theme colours,
  offline, with `highlight` lines, `"diff": true` and `"typing": true`; `code-typing`, `code-diff` and `terminal-run` are
  blocks that use it. New example `references/examples/code-highlight.json`.
- **make-motion: parallel capture and a draft quality.** `render.mjs --workers N` (1 to 16, or `auto`) captures frames
  on several pages of one browser and gives the same MP4 as one worker; `--quality draft` renders half the size on each
  side with a faster encode. Measured on an Apple M4 Pro (14 logical cores) by timing the whole process of
  `env SOURCE_DATE_EPOCH=1793318400 node skills/make-motion/scripts/render.mjs
  skills/make-motion/test/fixtures/benchmark-30s.json --out <file>.mp4 --workers <n>`, twice at `--workers 1` and
  twice at `--workers 4` (the fixture: 30 s, 1080p, 30 fps, eight scenes with titles, counters, two charts, `step-flow`
  and `kpi-counter` blocks, a push and a wipe): one worker took 30.35 s and 30.53 s, four took 13.37 s and 13.57 s
  (2.28x, slower one-worker run over faster four-worker run), and all four files had the SHA-256
  `a9363289c86517cd...`. Ctrl+C during a render leaves no `.partial.mp4` behind.
- **make-motion: typed `vars` and `--batch`.** A root `vars` declares up to 30 `string` or `number` names, each with a
  `default`; `{{name}}` in any string value becomes the value (a value that is exactly `"{{n}}"` of a number var becomes the
  number, so a counter's `to` can come from a row; `{{{{` writes a literal `{{`; a spec without `vars` is untouched).
  `render.mjs --batch rows.json --out "renders/{name}.mp4"` checks every row before the first frame (`row 1: <path>:
  <message>`; an extra column is a warning, not an error), then renders one MP4 per row and writes `manifest.json` with
  each row's status, file and SHA-256. A failed row never overwrites an older file and the others still render. New
  example `references/examples/batch-welcome.json` with `data/batch-welcome.rows.json`.
- **Eval prompts.** `motion-items.json` gained prompts for each of these (`item-hold`, `item-viral`, the four viral
  blocks, `item-transition-push`, `item-camera`, `item-code`, the three code blocks, `item-vars`);
  `eval/results/summary-motion-gate2-2026-11-01.md` holds the Haiku run.
- **make-motion: `beats.mjs` and `"beat:<n>"` times.** `scripts/beats.mjs <audio>` writes the beat grid of a music file
  from a local detector (no new dependency). A spec's root `beats` file lets a keyframe `t`, a cue or audio `at`, camera
  keyframes and captions take `"beat:<n>"`. Measured on synthetic audio only, not on real music. New example
  `references/examples/on-the-beat.json`.
- **make-motion: `render --loudness <lufs>` and `--true-peak <dbtp>`.** A two-pass `loudnorm` after the encode (single
  and `--batch` renders alike); sparse mixes that linear `loudnorm` cannot reach get a limiter stage first.
- **make-motion: grades.** `image` and `video` elements take `grade`: a preset (`warm`, `cool`, `mono`, `film`) and
  `exposure`, `contrast` and `saturation`. Specs without a grade render with unchanged hashes. New example
  `references/examples/graded-photo.json`.
- **make-motion: a `lottie` element.** Plays a Lottie JSON file offline through lottie-web, frame by frame, so renders
  are deterministic. Remote assets, expressions and files over a size or work budget are refused by the validator and
  again by the page.
- **make-motion: bundled maps.** Named atlases (`world-110m`, `world-50m`, `us-states-10m`, `us-counties-10m`) as chart
  data, and the `map-highlight` and `flow-map` blocks.
- **make-motion: twelve more blocks.** `race` (a bar chart race over 4 to 200 period rows),
  `comparison-split`, `before-after` (two numbers; `before-after-swipe` is the image one), `notification-stack`,
  `chat-thread`, `timeline`, `testimonial`, `lower-third-tag`, `lower-third-social` (a text label, no logos) and
  `lower-third-ticker`, plus the two map blocks above. Each has an example and a golden contact sheet.
- **make-motion: pick in the preview.** Clicking an element in the live preview copies `<path>  id=<id>` and shows a 2 s
  toast.
- **make-motion: a storyboard step.** For a clip over 20 s, `scripts/storyboard.mjs` writes a make-explainer plan page
  for approval. It skips, with one line (`storyboard: skipped (<reason>)`) and exit 0, for 20 s or less, without
  make-explainer beside make-motion, and under `--non-interactive`.
- **make-motion: cutouts.** `node scripts/cutout.mjs <photo.png|clip.mp4> [--out <dir>] [--fps n]` cuts the person out of
  a photo (RGBA PNG) or a clip (VP9 WebM with alpha, no sound; at most 900 frames) with MODNet (Apache-2.0) on
  onnxruntime-node 1.31.1 (MIT), locally. It is an on-demand install (`doctor --fix cutout`, about 300 MB, never part of
  `npm ci`) plus a one-time 25 MB download of the weights from a commit-pinned Hugging Face URL, checked against a
  SHA-256 before every use. The input is never overwritten. `doctor` gains a `cutout` requirement and `--for cutout`.
- **make-motion: the voiceover and cutout installs keep each other.** Both are `npm install <pin> --no-save`, and npm prunes
  every package that is not in `package.json` or the lockfile, so each install would delete the other. `doctor --fix kokoro`
  and `--fix cutout` each name their own pin plus the pin of whichever one is already installed, in one command
  (`npm install kokoro-js@1.2.1 onnxruntime-node@1.31.1 --no-save`), so `--fix kokoro,cutout` ends with both. Tested with a
  fake npm that prunes, and for real on one machine in both directions. `npm ci` (`--fix node_modules`) still removes both,
  and the doctor note says so.
- **make-motion: the `text-behind-subject` block.** A photo or clip, big text behind it and the cutout on top, in one
  block (the 28th block) (`src`, `cutout`, `text`, `fontSize`, `color`). The validator refuses a cutout that is its own `src`, a photo and
  clip mismatch, a JPEG cutout and an MP4 cutout. New example and golden sheet; the eval fixtures carry a pre-cut pair, so
  the eval installs nothing. The video reader now decodes VP9 alpha WebM (ffmpeg's native VP9 decoder drops the alpha;
  these files go through `libvpx-vp9`, ordinary clips are unchanged).
- **make-motion: `gl-ripple` and `gl-cube` transitions.** `{ "type": "gl-ripple" }` and `{ "type": "gl-cube",
  "direction": "left|right|up|down" }`. Inside the window `render.mjs` captures the outgoing and incoming scenes
  separately and a second, software-WebGL (swiftshader) browser blends them with a shader; the first frame of the window
  is the outgoing scene and the first frame after it the incoming one, exactly. The live preview and `check.mjs` have no
  compositor and show a crossfade (ripple) or a push (cube); `validate.mjs` prints a note saying so. **Evidence:** a
  256 x 256 gradient-and-triangle spike hashed the same on macOS and Ubuntu runners (`3d6bb01b...`, CI run
  `41499553141`), and the transitions render byte-identical twice and across `--workers 1` and `4` on one machine
  (macOS). A dispatched CI run (`41511417439`) printed the composed-frame hashes of the three test transitions on the
  macOS runner, the Ubuntu runner and a local macOS machine: `gl-ripple` `8dd90a7b...`, `gl-cube` left `7a5783eb...`,
  `gl-cube` down `512ddb0a...`, identical on all three. The finished MP4 files differ between platforms (different
  ffmpeg builds), so compare frames, not MP4 hashes. New example `references/examples/gl-transitions.json`.

### Added and changed

- **Even KPI rows (make-explainer).** The one-line values in a `kpis` section now share one size. A wide value (11 to 16
  characters) or a long one (over 16, which wraps) keeps its own size. In a section with a wide tile the tiles wrap in rows,
  and the one-line values in a row share a size. make-dashboard is unchanged.
- **Wide-screen check (make-explainer).** `check.mjs` now checks a page at 1800 px as well as 1280 and 390 px. A trimmed page
  built by 0.8.0 fails at 1800 px; it passed before this change.
- **Stale plugin copy warning.** When a build or render runs from a folder under the plugin cache that is not the recorded
  `installPath`, all five skills print one line to stderr. It is silent on other hosts, in repo checkouts and when the
  record is missing, and it never fails a build.
- **Plan mode explains before it asks (make-explainer).** The `plan` scaffold now opens with the summary and numbers, then a
  card per workstream, goals, the tasks as steps, a table of choices already made, a diagram, phases and risks, and only
  then the decisions, approvals and questions. `validate.mjs` warns `a plan asks before it explains` when a decision,
  approval or question comes before any steps, cards, table, files or text section (any page with answerable items). A plan
  page may hold 1,800 words of prose; other pages keep 900. The checked-in plan example is reordered to match.
- **Layered sound cues and five new ones (make-motion).** The five existing cues (`pop`, `click`, `whoosh`, `chime`,
  `impact`) are rebuilt from layered partials, filtered noise and envelopes, so they change bytes (the renders stay
  deterministic). New cues: `riser`, `swoosh`, `typing`, `drop` and `ding`. `typing` can name a text with `follow` and clicks
  along with its typing. `note` now applies to `pop`, `chime`, `impact`, `drop` and `ding`.
- **One intake round (make-motion).** Before writing a spec the agent asks once, listing format, length, assets,
  voiceover, sound, theme, CTA and captions with their defaults, so you can answer in one reply or say "defaults". A run
  that cannot pause (`claude -p`, `codex exec`, an eval) skips the round and ends its report with
  `intake: skipped (<reason>); values used: …`.
- **`group` element (make-motion).** A group holds 1 to 40 child elements, up to three groups deep, positioned from the
  group's centre; its own position, opacity, scale, rotation and keyframes move them as one.
- **`video` element (make-motion).** Place an mp4, mov, webm or m4v clip with `trimStart`, `trimEnd`, `offset`, `mute` and
  `volume`. Frames are decoded once into a cache and the clip's sound joins the mix unless muted. It needs ffmpeg and
  ffprobe; the preview and render stay offline.
- **Formats (make-motion).** A root `format` (`16:9`, `9:16`, `1:1`, `4:5`) sets the size, the safe area and the caption
  zone. A `size` that disagrees with it is an error.
- **Voice sidecar (make-motion).** `voice.mjs` also writes `voice/<scene-id>.json` with sentence start and end times, which
  captions can read.
- **Captions (make-motion).** A root `captions` track reads an SRT, VTT or Whisper JSON file, or the voice sidecar, and
  shows 2 to 6 words at a time in the caption zone in one of six styles: `plain`, `pill`, `karaoke`, `kinetic`, `boxed` or
  `typewriter`. `check.mjs` flags text held in the caption zone while a caption shows.
- **Blocks (make-motion).** Eight ready-made pieces of a scene as one `block` element with a few params: `title-card`,
  `lower-third`, `kpi-counter`, `step-flow`, `quote-card`, `checklist`, `logo-outro` and `cta-close`. They lay out for 16:9
  and 9:16, take the theme's colours and keep clear of the caption zone. `scripts/blocks.mjs list` and `show <name>` print
  the params and a ready element.
- **`--set` in the cross-host eval.** `run-eval.mjs --set benchmark` and `--set items` pick a prompt file for make-motion,
  with a `check` column that scores the saved spec.
- **CI renders with ffmpeg.** The Ubuntu job installs ffmpeg and runs with `PA_REQUIRE_RENDER=1`, so a render test that
  cannot run fails instead of skipping. Render-twice tests check that two renders of one spec give the same frames and
  audio (the MP4 `comment` tag carries the build date, so whole files differ by day unless `SOURCE_DATE_EPOCH` is set).
- **CI (WebGL).** A dispatch-only macOS job (`webgl-spike-macos`) runs the spike and the GL transition tests; the Ubuntu job
  installs make-explainer's dependencies before the make-motion step, so the two storyboard tests that use the real
  make-explainer run there instead of failing.

## [1.0.0] - 2026-10-22

Numbers that stay on one line, cheaper-model routing on GitHub Copilot and Codex, and a plan preset for make-explainer.

### Added and changed

- **Numbers stay on one line.** A number with its unit or percent sign (`1,204 ms`, `18%`, `$4.2k`) is kept whole in
  make-explainer pages and decks (each token in a no-wrap span), make-dashboard KPI values (no-wrap and sized to their
  tile) and make-motion text (a no-break space in place of the space). The token pattern lives once, in
  `shared/nowrap.mjs`. `check.mjs` in make-explainer and make-motion fails on a token that wraps. Typed-out make-motion text
  is bound the same way.
- **Cheaper model on Copilot and Codex (optional).** A small `artifact-builder` agent file (Haiku 5.5 on Copilot, falling
  back to GPT-5.4 nano; `gpt-6-luna` on Codex) that builds from a finished spec. `node bin/install.mjs <copilot|codex|agents>`
  writes it, and so does `doctor.mjs --fix builder_agent` for skills installed with `npx skills`, which copies only skill
  folders. The doctor offers it only when `~/.copilot` or `~/.codex` exists and never writes through a symlink. Measured on
  Copilot CLI 1.0.98: 19 of 19 runs logged `claude-haiku-5.5`; Codex and VS Code Copilot Chat were not tested.
- **Plan mode (make-explainer).** The `plan` preset, with the `decision`, `approval`, `question`, `review` and `verdict`
  sections, builds a page a reviewer answers in the browser. Copy answers or Download `plan-answers.json`, and
  `scripts/answers.mjs` checks the file against the plan and refuses a summary marked invalid. **Save as HTML**, a sticky
  button in the contents menu, downloads the page itself with the answers inside; `answers.mjs` reads that file too. A saved
  page is a full web page, not inert data: open only files you trust. The `mono` and `brief` themes were added for it.
- **Security scanner alerts.** The two skills.sh/Socket "anomaly" alerts on make-diagram and make-explainer are fixed (an
  `fs`-patching test fixture was removed; a page chip tone is now checked against an allow-list). Scores change when
  skills.sh scans again.

## [0.8.1] - 2026-10-22

make-motion: voiceover dependencies on patched versions.

### Security

- **Patched voiceover dependencies.** `kokoro-js@1.2.1` (its latest release) pins `@huggingface/transformers` 3.x, which
  pins `sharp ^0.34`: three high-severity advisories in its bundled libvips, libheif and librsvg
  ([GHSA-f88m-g3jw-g9cj](https://github.com/advisories/GHSA-f88m-g3jw-g9cj),
  [GHSA-rgj7-g3m4-5g8c](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c),
  [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w), fixed in `sharp` 0.35.5). It also reaches
  `global-agent` 3.x, whose `roarr` dependency pulls in `sprintf-js`
  ([GHSA-hp3w-g68c-fv3c](https://github.com/advisories/GHSA-hp3w-g68c-fv3c), moderate, no fix). make-motion's
  `package.json` now overrides `sharp` to 0.35.5 and `global-agent` to 4.1.3 (which no longer uses `roarr`): `npm audit`
  on the voiceover install goes from 7 vulnerabilities (3 high, 4 moderate) to 0.

### Fixed

- **The kokoro install runs from inside the skill folder.** The doctor, `voice.mjs`'s install hint and the docs now use
  `cd <skill-dir> && npm install kokoro-js@1.2.1 --no-save` instead of `--prefix <skill-dir>`, so npm always reads the
  skill's `overrides`. (`--prefix` was reported to skip them on macOS with npm 10.8.2; it applied them in Linux tests.)
- **Existing voiceover installs are flagged.** The doctor now reports kokoro as missing when an installed package differs
  from an exact version pinned in the skill's `overrides`, so an install made before 0.8.1 is offered a reinstall instead
  of keeping `sharp` 0.34.5. If you already use voiceover, run `node scripts/doctor.mjs --fix kokoro` once.

## [0.8.0] - 2026-10-21

make-motion: polish, crossfade, sound cues, texture and typing.

### Added

- **Theme colour tokens.** A shape `fill` or `stroke` and a text or counter `color` can name a token of the active theme
  (`surface`, `line`, `accent`, `accentSoft`, `good`, `bad`, `warn`, `text`, `text2`, `text3`, `cat1` to `cat6`), so a theme
  change recolours it. Backgrounds still take only colours; an unknown token is an error that lists the tokens.
- **`elevated` rects.** A card: the fill moves 6 % toward the text colour and a 1 px inner highlight follows the edge
  (drawn in with `draw`, omitted on a stroke-only rect).
- **Round caps and arrows on lines.** `"cap": "round"` and `"arrow": "end"`. The validator names the minimum width a line
  needs for them.
- **Scene crossfade.** `"transition": "crossfade"` (also a root default): the new scene fades in over the previous one for
  0.4 s while the previous one stays fully visible, so the stage colour never shows through (two white scenes keep a mean
  luma of 255 through the window).
- **Procedural sound cues.** A root `cues` array (up to 30) of `pop`, `click`, `whoosh`, `chime` and `impact`, synthesised
  locally with no files and no new dependency, the same bytes every time, mixed with any `audio` tracks. Opt-in: a spec
  without `cues` is unchanged. A render with audio now ends with one line, for example
  `audio: -20.6 LUFS integrated, true peak -9.1 dBTP` (ffmpeg `ebur128`; a report, not a gate).
- **Texture.** A root `texture` with `vignette` and a static `grain` (0 to 0.15), off by default. Grain is
  luminance-neutral (the mean luma of a frame stays within 1 of the grain-free frame at 0.15 in dusk, paper and press).
  Measured cost at 1920x1080 (seek plus PNG screenshot, 90 frames, headless Chromium on one Apple-silicon Mac): about
  17 to 33 ms per frame with no texture, 42 ms with the vignette, 100 ms with grain and 187 ms with both.
- **Typing text.** `"typing": true` types a line at 0.035 s per character with a caret, counted in graphemes; its box is
  the full text at every moment, so it never reflows. `value` keyframes take over its pace; a line that cannot finish
  inside its scene (also at `render.mjs --fps`) is an error naming the fix.
- **`check.mjs` warnings** (exit stays 0): a blank first frame, which is the video's thumbnail (the message names the cause:
  a `fade`, an opacity 0 first keyframe such as a title's theme entrance, an undrawn line or chart, an empty typing
  text), and text of the outgoing and incoming scene that overlap inside a crossfade.
- A new showcase clip in the gallery (`relay-teaser`) that uses these features.

### Changed

- **Calmer chart defaults.** About five ticks per axis, no tick marks, no y-axis line, no vertical gridlines, bars with
  10 px rounded ends and a gap between them, 4 px lines with round caps and joins, filled points ringed in the page
  colour (a hollow `filled: false` point keeps its outline), and a chart reveal with a soft edge.
- `"font": "mono"` now wins over `"role": "title"` (a mono title draws in the mono font and keeps the entrance preset).
- The four bundled `references/examples` show something at frame 0.
- The dusk gallery clips `prompt-to-dashboard`, `sql-guard-explainer` and `quarterly-highlights-square` were re-rendered
  from their committed specs.

## [0.7.0] - 2026-10-19

- make-scene: interactive 3D scenes (city, forest, galaxy, terrain) with diagram and dashboard lifts.

## [0.6.0] - 2026-10-19

- claude-motion-inspired diagram and motion upgrades; chrome-form-widgets folded in.

## [0.5.0] - 2026-10-19

- Design refresh with the `dusk`, `press` and `poster` themes.

## [0.4.0] - 2026-10-15

- make-dashboard v2, make-diagram and make-explainer.
