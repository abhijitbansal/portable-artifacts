# Known limits of the click plan

The plan says what each step would do, from what scout saw. It is a plan, not a proof. Nothing here is hidden by the page:
read it before you rely on a `look` label.

## What the labels can miss

- **English only.** The danger words are English. A page whose `lang` is not `en` (or has none) gets `change` on every link
  and every menu or tab, and scout does not follow them. The `lang` of a part of a page (a `lang="de"` section on an English
  page) is not read.
- **A harmless link that changes something.** A link or `goto` whose address has a query is `change`, because a query may do
  something on GET. A plain English link with no query, whose name and address hold no danger word, but which changes something
  when opened, is still `look`. The word list grows with what was found (cancel, confirm, clear, vote, add to cart and the
  like), but a query-less GET link outside it is `look`, and so is a list such as "Follow" (only "Unfollow" is a word).
- **Nameless controls and other danger words.** A control with no name is `change`, not `danger`: its words cannot be read. The
  danger words are a short English list; others (terminate, discard, drop, suspend, revert, overwrite) are `change`, not `danger`.
- **Scripts on links and menus.** A JavaScript handler added with `addEventListener` to a plain link or a disclosure is not
  seen: only inline `onclick`, `data-method`, `data-turbo-method`, `ping` and `hx-post|put|patch|delete` (also with
  `data-`) are. Other event attributes (`onmousedown`) are not. A `look` disclosure may also send a request when it opens.
- **A page that moves itself inside its own site.** A script or a server redirect may send a followed page to an address with
  a danger word on the same origin; scout reads where it lands. Only a move to another origin is refused.
- **`goto` is not read for language or writes.** A `goto` is `look` in any language and for any address without a danger word
  (`/abmelden` is `look`).
- **Type and select in a form with a danger action.** They are `change`, not `danger`: only a click or a press reads the form.
- **A screen that moves on its own.** `type`, `select`, `hover` and a link to `#top` stay on the page. A `select` that
  navigates when it changes is not seen, and the rows after it name controls of a screen that is gone.

## What scout does not see

- **Frames, shadow roots, canvas.** Controls inside an `iframe`, a closed shadow root or a canvas are not listed; the digest
  names the frame origins it did not look into.
- **Popups and new tabs.** A popup is closed and counted; its content is never read.
- **Past the cap.** A page lists at most 400 controls; the digest prints at most 6 KB and states how many it left out.
- **Dialogs, downloads, sockets.** Dialogs are dismissed and downloads refused; both are counted.
- **A page that is not signed in by its own words.** Any visible password field means "not signed in", so a signed-in
  security or change-password page stops the scout.
- **Off the picture.** A control outside the picture's width (an off-canvas menu) has no box and no note, and boxes are taken
  before the picture, so a late layout shift marks the wrong control.

## What was sent

- **A server redirect.** A script, a link or a form that moves the page to another site is aborted before it is sent. A
  server redirect is not: its GET has gone out before scout can refuse it. There is no digest of the new site and the
  report says where the page went.
- **Loaded twice.** The first page is read once in real time and once under a stepped clock, so what it sends on load is
  sent twice. Both loads are listed on the first page, once, with the counts added.
- **The page's own writes.** A request that is not GET and that a page sends on its own is not stopped. It is listed with its
  method (a standard one, else `OTHER`), origin and masked path, with no body. The lists of requests and refused moves have no
  cap, so a page that retries in a loop makes a long `scout.json`.
- **The start address.** `source.url` is not checked for a danger word and is opened twice: you typed it.
- **A click plan needs no ffmpeg.** `make.mjs` builds it with node, the browser and make-explainer only. `doctor.mjs --for film` adds make-motion; `--for import` adds ffmpeg too, for `import.mjs`.
- **Site pictures skip the git check.** Scout and build write their pictures without the git-track check that take and import run. They do stop at a folder that is a link or leads out of the repository.

## Signed-in sites

- Control names and headings are shown. Emails, long numbers and keys are masked; a person's name, a short code or an amount
  in a name is not. A control whose name carries what a field holds, and every option of a list, is only `<text N>`.
- Field values, body text and pictures are never kept or printed, and no picture is made. Scout does bring up to 3,000
  characters of page text into memory to spot a wall, and the stepped load takes pictures in memory; neither is kept.
- Addresses are cut to the origin and a masked path; masking leaves a short code, `+` or `/` inside a number or key, a letters-only
  token and a non-ASCII address alone. Origins are not masked, so a per-user subdomain shows, and `lang` is kept as the page wrote it.
- Google and similar sign-ins usually refuse Playwright's Chromium. A login kept only in `sessionStorage` is not saved.
- `session.mjs from-chrome` needs Chrome 144 or later with remote debugging turned on at `chrome://inspect/#remote-debugging`
  (turn the toggle off again afterwards; Chrome asks to Allow at every import and the command waits 60 seconds). It reads Chrome
  stable's default profile only, unless `--endpoint` names another Chromium on this computer (also the way round when a macOS
  privacy or security setting stops it reading Chrome's `DevToolsActivePort` file). It copies cookies and localStorage,
  not IndexedDB (a site that keeps its sign-in only there needs `login`), and gives up after 30 seconds of reading. It refuses
  while a headless browser (scout or a take) is running. Both `from-chrome` and `login` then open the start address once in the
  bundled browser with the copied sign-in and refuse to save when it asks for a sign-in or goes to another origin; they save
  with a warning when they cannot tell, and skip the check for a sign-in address. The check is a full page load signed in, as
  scout's is: the page's subresources and its own requests (non-GET ones included) run as for any visitor; scout's
  guards refuse a move of the page itself off the origins or not a GET, downloads, popups, dialogs and service workers. A start address that acts on a GET (a one-time link, a sign-out) is
  acted on. Paths it does not know as sign-in pages (`/users/sign_in`) are checked, not skipped. A site that binds its cookies
  to the device or to Chrome (Google's device-bound sessions, for one) may not accept the copied cookies in the bundled
  Chromium: from-chrome then refuses with "not signed in … in Chrome?" although the user is signed in there; use `login`.
- A session expires with the site's own cookie: scout then says it is not signed in and keeps the earlier `scout.json`.
- `from-chrome` that finds no cookie and no localStorage of the origins, or a `login` window closed with no cookie, storage
  or IndexedDB of them, saves nothing and exits 1, leaving a session of that name as it was. A signed-out browser with only a
  consent cookie or a `theme` entry still replaces it when the check is skipped (a sign-in address), cannot tell (the
  warning line), or passes because the start page is public and asks for no sign-in. The store's folder is outside the project
  only when the host sets a data folder or has a home folder; the file modes are POSIX and do nothing on Windows.

- A backtick in a typed value is shown as a quote mark on the plan page.

## The take

A take runs the approved rows and keeps frames (`references/take.md`). It does what the plan said and nothing else, but:

- **Frame by frame only.** The page's clock is stopped and stepped. A page with a playing video, or one that hangs the stepper
  (scout's cause `stuck`), cannot be taken yet, and a plan whose `scout.json` says so is refused, as is an old `scout.json`
  that predates the causes and says `(time)`, or one with no check at all. A first page that does not go still for another
  reason (cause `loop`, `requests`, `timers`, or `error` in scout's own load) is not refused: the take runs and its report
  carries a note after the opening lines (rows run, stopped, film time, frames, bytes),
  `note: the first page did not go still in scout (<cause>); rows may run to the settle cap`. A row's own stop still applies.
  Scout makes that check on the first page only: a later
  page that plays a video is not checked before the take. Settled frames are as the stepped clock shows them; a page
  that reads real time in a worker, or plays sound or an animated image, is not stepped.
- **Background motion counts as still.** A picture that keeps changing while nothing else does (no DOM change, no request, no
  timer due) is treated as still after 1 s, so a step's transition that runs longer than 1 s with no DOM change is cut at 1 s.
  The same goes for a canvas or `requestAnimationFrame` draw and a CSS or Web Animations entrance: a chart that draws in over
  2 s is cut half drawn, and that frame is the step's settled frame, the one the contact sheet and the guide use (and the
  promo, for a step whose still is its settled frame).
  Infinite animations show frozen at the first frame they reached. Reduced motion is on, so a page that honours it shows less
  motion. A request that began before the step's act and has been open 2 s or more (a stream or long poll the page opened) is
  ignored by the settle. A request the act or the settle starts is waited for until it ends, except on a page the act opened: a
  request there that has its headers and has been open 2 s or more (a stream) is ignored, but a fetch still waiting for its reply is waited for.
  A slow download counts as a stream too: a big image or a lazy script chunk still arriving after 2 s may be filmed half
  loaded, and a control it would draw may be missing at the next row (the use case is then skipped).
  So a long poll (no headers until it has data) on a newly opened page, including the first page scout loads, holds the settle to
  its cap. Scout then notes it (cause `requests`) and the take still runs; it is not a refusal.
- **No pause.** A refused move, a sneaky write, a stuck page or a cap ends the take, and what was recorded is kept. An unknown
  screen (an `intent` row) or a changed control skips the rest of its use case instead and the take goes on at the next one; a
  skipped use case is not retried in the same take, and `--again` still counts every row whose act began (`ran`), including the
  rows of a use case that was skipped later. Retaking the same plan repeats every `change` and `danger` row, which is why it needs `--again`, after
  any earlier take of it that ran such a row (or died with frames and no `take.json`).
- **A sneaky write has gone before the take stops.** The stop for a `look` row that was followed by a write comes after the
  request left (the report says so). It also looks only at writes to the demo's own `origins`, and only after a `look` row:
  writes of a `change` or `danger` row are listed, never a stop, and a write to a third party is only listed.
- **A write scout saw anywhere does not stop a `look` row.** A write counts as listed when scout saw it on any scouted page, not
  on the row's own page. A `look` row that now sends, from another page, a write scout saw on a different page is not caught.
- **One endpoint, many writes.** A `look` row that sends a write to the same method, origin and path as a write scout saw (one
  `POST /graphql` for everything) is not stopped: the check matches those three, not what the request does.
- **Controls.** The take compares the live control with the approved one by role, name, kind, address and form. Signed in, the
  name is masked as scout masked it, so a twin control with the same masked name is not detected (the css, role and kind must
  still match), and a stored `<text N>` name is not compared at all. Signed in, a heading with no css is found by its stored name,
  so a heading whose name masking changed is `no match`.
- **Masking covers emails, long numbers (7 or more digits), keys, password fields and `mask` targets.** Not covered: names,
  faces, short codes and amounts (use `mask` for those), text made by CSS (`content: attr(...)`), text inside an image, a canvas
  or a video, and a closed shadow root. A `mask` target that matches nothing, or whose css the browser refuses, covers nothing and
  says nothing. Signed in, a `{ role, name }` target is matched against the live name, which scout printed masked: use `css`.
- **A value that lands between the cover and the picture.** The cover is drawn once per frame, just before the picture. A value
  that arrives in real time after it (a network reply) and before the shot is not covered; list such a place in `mask`.
- **Over-covering.** A number written across sibling elements (a pager of separate links, `1 2 3 4 5 6 7`) counts as a long number
  and is covered in whole.
- **Downloads.** They are kept as the site sent them and never opened or checked. Each file over 100 MB is deleted and listed;
  the take caps neither their number nor their total size. Chromium cleans a download's suggested name before the take sees it, so
  the name in the report is the cleaned one (the take stores the file under a name of its own and shows the name through
  `agentText`).
- **Caps.** 180 s of film time and 3 GB of distinct frames; past either the take stops and keeps what it has. A row cut off by
  a cap or an error is not in `steps`, but its frames are in `frames` and, once its act began, the row is in `ran`, which is what
  `--again` reads.
- **A take stopped by its size cap cannot be filmed.** make-motion refuses a take whose distinct frames weigh over 3 GiB. Shorten
  the take or lower the viewport, then take again.
- **The viewport is 1440 by 810 unless `demo.json` sets one.** The take captures at 3x, so frames are 4320 by 2430. Scout reads the same viewport, so the plan's control names and boxes come from the layout the take films.
  The 3 GB cap on distinct frames is unchanged, and a 1440-wide frame weighs more than a 1280-wide one, so a long take reaches it
  sooner. The sign-in check and the mark drawing on the plan's pictures keep their own 1280 by 720 page.
- **Scout again after an upgrade.** A demo scouted before the 1440 by 810 default holds its plan from the 1280 by 720 layout. The
  take compares each control with the plan, and a page that lays out differently at 1440 can move or rename a control. A `scout.json`
  made before 2.7.0 has no `viewport`: it counts as made at the demo's own `viewport`, else at 1280 by 720. The plan (`make.mjs`) and
  the take refuse a scout made at another size than the demo films, with `scout.json was made for other viewport; run scout again`.
  Run scout again, then `make.mjs`; if the plan changed, the take's gate refuses the old answers and the reviewer answers the new
  page. A `demo.json` with its own `viewport` is not affected. An existing take still drafts its film and guide: `film.mjs` and
  `guide.mjs` do not compare the scout's size. Draft them before you scout again: a new scout can change the controls the plan
  resolves, and then the plan no longer matches the old take. A `scout.json` made before 2.7.0 is not caught when you add or change
  `viewport` in `demo.json` afterwards (the plan's answers are asked again, but from the old scout): scout again after any change
  to `viewport`.
- **A server redirect.** The take sees the first hop of a request only. A redirect to another origin is followed, and the take
  stops after that row with `the page moved to <origin>`; the first request of the new origin has gone by then.
- **A refused form.** A form that moved to another origin since scout is refused, and the page is left on the browser's error
  page; the take stops at that row.
- **A control is found by its place.** The css scout wrote is a position (`tr:nth-of-type(2) button`). If a list changed
  between scout and take, a same-named control of another record can sit in that place and pass the check: signed out its
  address must still match, signed in the address is masked (ids and queries dropped). Scout again right before a take whose
  `danger` row sits in a list.
- **A control is matched by role and name.** A same-named control of another record can be the one clicked when the number of
  such controls is unchanged (a list reordered, a record swapped for another with the same name).
- **The page is not compared before a row.** The take checks the control, not the page's address; a same-origin page that moved
  itself to another address with the same control in the same place passes.
- **Typing is filmed as typed.** An approved typed value is not masked (it is on the plan page). While it is typed, a part of an
  email, number or key that does not yet match a pattern (`alice@example.c`) shows in frames; the whole value is covered once it
  matches. Keys go to the focused element; a page that moves focus mid-typing gets the rest.
- **Long text is not scanned.** A text node over 100,000 characters (a log or JSON view) is not checked for emails, numbers or
  keys; list it in `mask`. Covering and the picture have no time limit of their own.
- **Frames inside the page.** A form with `target` set to an `iframe`, or any navigation inside a frame, is not guarded; only
  the main page's moves are.
- **Approval comments are not read.** A comment on an approval or the verdict ("only the test item") does not change what runs;
  the gate reads the choice only. Approve with `changes` instead.
- **`click-plan.json` is trusted.** The gate checks its key against the plan recomputed from `demo.json` and `scout.json`, and
  `answers.mjs` checks the answers against the file; the page the owner read is not compared again.
- **Scout's signed-out picture** is taken in real time after the cover is drawn, so a `mask` target that moves during the
  full-page shot can show.
- **A crash exits 1,** like a stop or a refusal; read the printed reason.
- **In tests only,** `NODE_ENV=test` with `PA_SIBLINGS_ROOT` picks which make-explainer `answers.mjs` the take trusts.
- **Hostile pages** are out of scope. A page can see the take (`window.__makeDemoCover`), remove or hide the cover layer, write
  over a WebSocket after a `look` row (counted, not a stop), react to the pointer passing over other elements on its way, and
  nest a link inside an approved button to take the click. Text in a broken image's `alt` or in a listbox's options is not
  covered.
- **The take is not a proof.** The hash shows drift between the plan, the answers and `demo.json`; it does not stop an agent that
  forges an answers file (see below).

## The walk shot

make-motion's `walk` shot plays a take as a film shot (make-motion's `references/walk.md`). What it does not do yet:

- **16:9 only.** A tall canvas is refused: "walk needs a wide frame (16:9) for now".
- **Not with one recording.** A film narrated by one recording is refused: its shots cannot stretch to their steps.
- **Only `keynote`, `desk` and `studio`.** `walk` is parked in `keynote` and `desk` until its look gate passes, and the draft
  film uses `studio` (experimental) unless the demo names one of those two. Every other look refuses it.
- **No captured parts.** A lift is a crop of the step's frame, so it is no sharper than the frame. It never scales past the
  take's own pixels: at a stop that already shows the take's resolution, a lift only dims the rest.
- **Marks are on a step's whole box.** A highlight, circle or underline goes on the step's box, not on one number inside it.
- **Idle means identical frame files.** Idle stretches are cut where the same file repeats. A blinking caret or a spinner makes a
  still screen play at real speed.
- **`textPx` is the main frame only.** Text in a canvas, an image or another origin's frame is not measured.
- **A covered value shows as its grey cover at any zoom.** Frames are drawn as stored, so a cover box stays a grey box when the
  camera pushes in.
- **The reader checks headers and first bytes.** It checks each frame's header and its first bytes, not a full decode. A corrupt
  frame fails in the page; the error does not always name the frame. A JPEG's EXIF orientation is not read, so a turned frame
  can decode at another size than the one checked.
- **The server rechecks place, not content.** Every request checks that the frame still resolves inside the take's `frames/`
  folder. It does not check the file's size or type again, so a file swapped in during a render is served as it is. The take is
  read again when the server starts, so a take changed between prepare and render is served as it is then. Hard links pass the
  folder check.
- **The signed-in rule trusts the take.** The notice comes from the take's own `signedIn` flag. The rule is the agent's to keep:
  make-motion still writes sheets and the film.
- **A box with no area keeps the picture whole.** A step whose box has no width or height, or lies off the page, has its marks
  and stops on the whole picture.
- **At most 4 takes a film**, counted by how `src` is spelled, and checked when the render starts, after the voice is made.
- **A stop onto a step is refused in keynote and desk.** `step:<id>` stops give `a stop onto a step is parked`: a push can cut a row
  of the page. There the walk plays the whole view and lifts only. A look turns pushes back on with `kinds.walk.pushes`; only the
  `studio` look (experimental) does: its camera pushes to every step with a box and blurs while it moves (4 sub-frames over 120
  px/s at 30 fps; a blurred frame draws 4 sub-frames, an estimated several times the render cost of a sharp frame, not timed), and it spots a step where keynote and desk lift.
- **Sound by look.** Keynote and desk walk shots make no sound. In `studio` with `sound: "on"` (the draft's default) a walk sounds its
  clicks, hovers and camera moves.
- **The text finding on a 3x take is narrow.** The push is capped at the take's own resolution, where text shows at three times
  its page size, so the finding "page text of <n> px shows at <m> px at its stop" fires at a stop only for text under about 9 px.
- **A push hold can slice a line of text.** On takes other than the fixture's, a push hold can slice a line of text at the frame's edge: the take holds no text positions.

## The film

`film.mjs` drafts the film by fixed rules, with no model (`references/walkthrough.md`). What it does not do:

- **The default look is `studio`, which is experimental.** `film.mjs` drafts a studio film unless `demo.json` names `keynote` or
  `desk`, and the draft carries a note saying so (`look "studio" is experimental: it is not in make-motion's look list and may
  change`). A film that must not change under an upgrade names its look.
- **Studio crops a take that is not 16:9.** Its walk shot fills the frame from the take's top, so a `demo.json` `viewport` of another
  shape (1280 by 800, say) loses a share of its height or width. make-motion's review reports it: `the take is <w>x<h> page px, not
  the film's shape: frame "bleed" fills the frame from the take's top, so <n>% of its height is out of frame`. Keep the default
  1440 by 810 or set another 16:9 viewport and take again, or name `keynote` or `desk`.
- **One voice and one bed, 16:9, walkthrough only.** The sentences are plain placeholders built from control names, for the agent
  to rewrite. Every draft has the made voice `af_heart` and the `drift` bed. The studio draft also has captions and sound on (the
  camera moves, clicks and hovers are heard); a named `keynote` or `desk` draft has no sound cues. The voice needs make-motion's
  voiceover install (about 313 MB, plus a 93 MB model on first use; the doctor's measured figure); without it the film renders only
  after `voice` is removed. There is no choice of voice or bed in `demo.json`: change them in `film.json`.
- **Studio: a directed film, drafted once.** Each use case that plays opens on a chapter card, then a walk shot that fills the
  frame (`frame: "bleed"`) with a spot where the keynote form has a lift. The camera pushes to every step by itself and blurs as it
  moves. The draft makes no `stops`, `title` or `lift`; a lift is refused in studio.
- **Keynote and desk: whole view only.** No stop pushes in. Page text shows at about its CSS size at 1080p (measured 0.94 times
  in keynote, 1.01 in desk on a 1280-wide take; not measured again at the 1440 default), so small text stays small. The lift is the only closer look: one per use case, on the last boxed `hover`, `show`, `type` or `select`
  step, never on a click, and none when the use case has no such step.
- **A lift or spot on a small link reads weak.** The rule picks the step by its verb, not its size. When the last hover is a nav link or a
  short text link, the page dims (keynote and desk) or washes (studio) and there is little to read (phase 4 trial). Move or remove it in `film.json`.
- **Hard cuts.** The seams into and out of the product are plain cuts. A dissolve laid the opening's type over the page and a fade
  dipped to blank in the look gate. The film does not open from a named thing on the page. In studio the film's own `cut` makes every
  seam one hard cut; in keynote and desk the first walk shot after an opening and the closing card carry their own.
- **One walk shot per use case, unless its sentences are too long.** make-motion caps a shot's `say` at 400 characters, so
  `film.mjs` splits a long use case into consecutive walk shots (`uc-<id>`, `uc-<id>-2`, ...), each with its own lift (keynote and
  desk, with the use case title) or spot (studio; one chapter card per use case, before the first). Only the film's first walk shot
  gets the hard cut when an opening comes before it (keynote and desk).
- **Brand is a name and an accent.** They come from `og:site_name`, the title and `theme-color` of the first page. No logo, no
  colour read from the page's own styles. A site without `theme-color` gives no accent.
- **A third party's film has no brand.** It gets the mark `Source: <host>` and no accent, and it always closes on a card with the
  credit (`Shown from <host>.`) even when `demo.json` has no `ending`. The end card's mark is cut to 32 characters at a word.
- **Facts are checked by address, not by content.** `film.mjs` checks that a fact's `from` is `user` or a page scout read. It does
  not check the fact's words against that page. Never inventing a fact is the director's rule.
- **`film.mjs` reads little of `take.json`.** Only the step ids, verbs, box flags and frame names, the flags `signedIn` and
  `stopped`, and the plan key. The frames themselves are checked when make-motion renders.
- **It never overwrites.** A second draft needs `--out` with a new name, and a `film.json` you edited is kept as it is.
- **No storyboard for yes 2.** The user watches the MP4. Signed out, the director also views the sheets.
- **Signed in.** `film.mjs` prints a notice. The model never opens the film's sheets or the MP4, and gives them to no agent, not
  even `motion-reviewer`: it works from make-motion's `--json` report. The rule is the agent's to keep: make-motion still writes
  the sheets and the film.
- **`--out` sits in the demo folder.** The walk shot's `src` is the take folder's name, relative to the folder that holds `film.json`.
- **Typed values are spoken.** The narration and the guide's captions say a typed value as the author wrote it, even where the take
  masks that field on its frames. A studio film and promo also burn their captions into the video, so the words (`Type <value> into
  <name>`) show on screen on every frame of the shot. The exception: when `demo.json` has a `mask`, or the take is signed in (a
  `session`), `film.mjs` and the studio promo draft the type and select lines without the value (`Type into <name>`, `Choose an option
  in <name>`). The guide's captions still say it, and so does any sentence the agent rewrites, so signed in, put nothing private in a
  `type` value.
- **A click on an option says its name.** A click on an option (a custom dropdown or a typeahead) is drafted as `Click <option name>`,
  and studio shows that as a caption even with a `mask` or a `session`. Rewrite that sentence in the drafted `film.json` (its
  `say` line) so it does not name the value; an `intent` cannot carry a target, so it is no way round this.
- **The brand name is page text.** Signed in, the proposed brand name can come from the page title, masked only by pattern (emails,
  keys, long numbers), so a person's name in a title passes. Read the proposal before you copy it into `brand.name`. It then
  reaches the end card and the guide title.
- **The take is trusted at its plan key.** `film.mjs` and `guide.mjs` compare the hash with `planKey` in `take.json`, and do not
  re-check the click-plan answers. Editing `planKey` on purpose defeats the binding; it guards against drift only.
- **Take steps are checked by id only.** Duplicates, order and each step's verb are not checked by `film.mjs` (the lift reads the
  take's verb). make-motion refuses steps out of order.
- **Words are not escaped.** A fact, a hook or an ending taken from a page can hold `*` or `_`, which make-motion reads as emphasis
  and refuses (an unclosed `*`). Keep those words plain.
- **Long hosts.** The default closing line `That is <host>.` can run long, and an international host shows as its `xn--` form.
- **Sentences keep letters and digits only,** so combining marks drop (accented and Indic text reads garbled in a sentence).
- **Odd names.** A name that is all marks gives a sentence of `this step`; a brand name with escapes (`\u{202e}`) shows them as text.
- **`walk` in `cosmos`, `ledger`, `poster` and `pop`:** not yet.

## The promo

`film.mjs --promo` writes a promo by fixed rules (`references/promo.md`). What it does not do:

- **Two forms.** A 16:9 promo with no `look` or `look: "studio"` is the studio promo (walk excerpts, experimental). A 9:16 promo,
  or a 16:9 one with a named `keynote` or `desk`, is stills. At 9:16 a `studio` look falls back to keynote, with a note.
- **The studio promo plays at most 2 steps of each use case,** from at most 2 use cases, with a spot on the last `hover`, `show`, `type`
  or `select` step of its 2-step excerpt (none when the excerpt has none), and a chapter card between the two. What it leaves out is
  named in the notes. It is aimed at 15 to 25 s, not checked by the code. It speaks page text (control names, typed values), and captions show it.
- **A studio promo has no recap board, no part and no 26 px note.** It plays the real page, and the camera chooses the closeness.
- **Stills, not live action.** In the stills form, one `screen` still per step: the frame where its box is (the start frame if the box moved, the frame of the act for a click or press on a link or a form control, which may leave the page, else the settled frame) and its box as the part. No cursor, no recorded
  motion, no close-up that moves. A tall film that fills its frame is not built.
- **A bed, not cuts on the beat.** The `pulse` bed follows the cuts. Another bed (`drift`, `tape`) or a track of your own is set by hand in
  `promo.json`. `music.snap` is by hand
  only, with the user's own track and no `say` anywhere, as make-motion requires, so never in the studio promo, which has a voice.
- **Voice and sound by form.** The studio promo has the made voice, captions and sound cues, and needs make-motion's voice install.
  The stills have no voice and no sound cues: the hook is shown as words, and a voice is added by hand.
- **At most 6 steps from at most 2 use cases (stills).** Two use cases share the 6 (up to 3 each, free slots to the other's remaining steps). The rest is named in the notes.
- **Facts are left out.** The hook is `opening.hook` only, and with no `opening` there is no hook.
- **A step is skipped, not clamped.** A step with no box, or with less than half its box on screen, is left out with a note. A take with
  no step that has a box is refused.
- **Repeats are found by file, not by eye.** A step is left out as a repeat only when its picture file and part equal the step
  before it in the same use case. Two frames that differ by a hover glow both stay, and the recap can still show one page more than once.
- **The part is the box, grown.** It grows to 320 CSS px wide at 9:16 (480 at 16:9), so a small link reads as a wide strip of the page.
  At 9:16 the enlarged panel is tall, so most of it is the page around the box.
- **Stills have no captions.** A still carries no words; with no voice, the viewer reads only the page. The studio promo has captions on.
- **The 26 px note is an estimate.** It uses the take's `textPx` (the main frame only) and the box, with no frame opened. It names a
  step; it does not drop it.
- **The recap needs 2 steps.** It is a `free` shot of up to 6 frames on a grid with a line through them in order. Dropping a shot by
  hand leaves that frame in the recap.
- **Options are flags.** `--format` and `--uses` are not fields of `demo.json`, so a take never goes stale for them. `--format` is
  `9:16` or `16:9` only.
- **Same trust as the film.** The take is trusted at its plan key, the promo never overwrites a file, `--out` sits directly in the demo
  folder, and a signed-in take gets a notice. Its frames, sheets and MP4 stay unopened by the model.
- **The stills use `screen`, not `walk`,** so they are not held up by the `walk` look gate. The studio promo uses `walk`, which only
  the experimental `studio` look draws.
- **The take's viewport is trusted.** It is range-checked, not compared with the frames' size: an edited `viewport` points every
  part at the wrong place, with no error.
- **Odd boxes.** A box larger than the screen counts as mostly off screen and is skipped; a box of a fraction of a pixel grows to
  the whole frame. One box over 16384 px refuses the whole take, as the film does.
- **Short stills promos.** 2 steps give about 12 s; 1 step about 7 s.
- **Very wide pages.** A viewport much wider than tall gives thin recap tiles (stills).
- **desk at 9:16: one long word in the ask.** desk's closing card on a tall frame wraps the ask at spaces but cannot fit one long
  word: a web address over about 13 characters (`harbor.example`) runs outside the safe area, and make-motion refuses it as a
  `mechanical` finding at `close`. Break the address, shorten the ask in `promo.json`, or set `look` to `keynote`, which fits it.

## The guide

`guide.mjs` writes a make-explainer spec from the same take and the rendered MP4 (`references/walkthrough.md`):

- **It inlines the settled 3x frames.** A long guide weighs several MB. A picture over make-explainer's 1.5 MB limit fails at
  validation, so `build.mjs` refuses the guide until that picture is removed.
- **At most 40 sections.** Past that, only the last step of each use case keeps its picture, and a note says so.
- **One picture per step, even when two look alike.** A hover on a site with no hover style, or a second use case that opens on
  the same page, gives near-identical pictures, and make-explainer warns about 4 image sections in a row (phase 4 trial). Remove
  the extra pictures in `guide.json` before the build.
- **The sentences are the draft film's placeholders,** not the words in `film.json`. The agent edits them in `guide.json`.
- **Paths.** `--out` must sit directly in the demo folder, because the guide's paths are relative to its own folder. `--video` is
  an `.mp4` inside the demo folder of at most 50 MB.
- **It never overwrites,** as `film.mjs` does not.
- **Signed in.** `guide.mjs` prints a notice. The model never opens the guide, its pictures or its check PNGs, and gives them to
  no agent. The user opens the page.
- **A third party's guide** carries the callout `Source: <host>. Not made by its owner.`
- **The guide's title is plain text.** The brand name keeps letters, digits, spaces and `, ' - . &` only, because make-explainer
  renders a page title as markup. A name with no letter or digit gives the host.
- **Any `.mp4` in the demo folder passes `--video`.** Nothing ties it to the take or to `film.json`, so an older film can play
  beside this take's frames. Name the right file.
- **The guide shares the film's limits** on typed values, the trusted plan key and the unchecked take steps (see "The film").
- **Check-time gaps.** `take.json`'s size is read, then the file; a take folder or `frames/` that is a link inside the demo folder
  passes `film.mjs` (make-explainer refuses a path through a link, so the guide build fails and nothing leaks).
- **The plan's brand source label** (`scout: og:site_name`) trusts `scout.json` on disk; an edited file can mislabel where a name came from.
- **Signed-in brand masking** counts a title's length before whitespace collapses, so a padded title is dropped, not leaked.

## Recordings

`import.mjs` writes a draft film over a screen recording by fixed rules (`references/recording.md`). What it does not do:

- **Nothing is masked.** Names, faces, tokens and private pages stay in the clips and the sound. The user blurs or cuts private parts before import.
- **One recording per cut list.** No voice, no cursor, no ripple, no lift, and no side panels. Ranges are named by the user: scene times are only
  suggestions, and no moments are found from stills or change regions.
- **One more lossy encode.** Each range is re-encoded (H.264, CRF 18), so a clip is a little softer than the recording.
- **A zoom still breaks the sound.** The picture holds for the still's hold and the clip resumes after, so a range with a zoom has a gap in its sound.
- **The format follows the recording's shape.** A format against it is refused (make-motion crops a wide clip to a tall slice, and the reverse). A
  clip bleeds the frame only when its shape is within 12% of the film's; `bleed` crops such a recording by up to about 12%, from its bottom first
  (clips keep `focus` high, so a 16:10 screen loses its bottom tenth). Otherwise it is a cut-out: on a wide film about half the canvas with its caption
  beside it; on a tall film (a phone recording) most of the frame, trimmed a little to fit.
- **desk's zoom on a small still.** desk stops a zoom at the picture's own resolution, so a box a fraction of the recording's width leaves a small part
  on an empty page. keynote zooms cleanly. A still shows no window frame.
- **Captions are one cue per shot.** Dense subtitles make many short shots; a cue under 1 s shares a shot with its neighbour. A caption is cut to 60
  characters at a word, tags and control characters are removed, and the subtitle file is capped at 1 MiB and 5000 cues.
- **Scene times use a fixed threshold** (0.3) and decode the whole file, which is slow on a 10-minute recording. At most 200 times are printed.
- **The compare page is not synced.** Its timing sheet gives each shot's time in the recording and in the film, and the videos play on their own. A
  range over 50 MB is left out of the page, with a note. `--compare` reads `cuts.json` from the `import-<n>/` folder itself, the copy the import wrote, so a later edit of the cut list beside it changes nothing.
- **A rotated recording** is read as shown (a quarter turn swaps its sides) and zoom boxes are in those pixels.
- **The recording is untrusted input.** It is opened through make-motion's clip input (accepted containers and codecs only, file protocol only) with a
  timeout, but ffmpeg still decodes what a stranger made. Use a recording you trust.
- **Each clip shot starts its own slow push.** make-motion moves every bled picture on its own track, so at each cut inside a range (a cue edge or a
  zoom) the crop resets by a few pixels. Clips keep their subject band high (`focus` 0.5, 0.3) so a caption card never enlarges one segment and not the next.
- **A long import may outgrow make-motion's clip frame cache** (2 GiB). Not measured: a 180 s import of a large recording may decode some clips twice.
- **A zoom on a portrait recording** shows a small part under the whole picture at 9:16.
- **A window capture a little off the film's shape** (a 1920 × 1242 window is 13% off 16:9) plays as a cut-out at about 70% of the width, where small UI
  text cannot be read. Zoom on what matters, or crop the recording to 16:9 before import so it bleeds.
- **A silent audio track counts as sound.** The film then gets no bed, and make-motion leaves the silent sound out, so it plays with no sound at all.
- **Subtitle cleaning is plain.** Text between `<` and `>` is removed as a tag even when it was not one, HTML entities are not decoded, and zero-width
  characters stay.
- **Error text is not always shortened.** A schema message about an unknown key and ffprobe's own error line reach the report as they are.
- **The git check covers what an import writes** (clips, stills, film.json); `compare.json` and the built page are not checked, and the check runs git
  in the cut list's folder.

## The hash

The plan's hash covers `demo.json` (without its word-only fields) and each step's page, effect and resolved control (its role,
name, address and form). It shows drift between a plan and what was answered. It does not stop an agent that forges an answers
file. `click-plan.json` is written before make-explainer draws the page, so a failed draw leaves the new JSON beside the old
page; answers from the old page are then refused.
The hash does not bind scout's list of writes, so a scout run after the approval can change which writes a `look` row may send
without changing the hash.

## Who drafts the steps

- The director writes every step. A cheap-model drafter (`demo-scout`) was tried in a pilot on 2026-11-30 and did not ship: Haiku
  reached 63.6% of the wanted controls against 81.8% for the director's model, over 8 loopback tasks, one run each
  (`eval/results/summary-demo-gate-2026-11-30.md`). No saving is claimed.
