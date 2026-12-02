# make-demo improvements: borrowed sign-in, animation note, fewer stops (design)

Date: 2026-12-02. Owner's picks made in the brainstorming session the same day. Builds on
`docs/superpowers/specs/2026-11-24-make-demo-design.md` (make-demo shipped in portable-artifacts 2.5.0).

## Why

The owner used make-demo on real sites and hit three kinds of friction:

1. **Sign-in again and again.** Each new session asked them to sign in again, in a fresh Playwright Chromium window. They
   want the skill to reuse the browser where they are already signed in.
2. **"Cannot be filmed frame by frame".** The click plan built fine, then `take.mjs` refused. The refusal blamed animations
   that do not settle, or a page that is not compatible with frame-by-frame capture. They want background animation ignored:
   if a plan can be made, frames should be captured too.
3. **Everything else.** Friction or slowness left over from the seven build phases.

Success means a signed-in demo needs at most one approval click in the owner's own Chrome, never a fresh sign-in. A page
with a looping background makes a take rather than a refusal. URL to film takes fewer commands and fewer questions than it
does today.

## What was found (2026-12-02)

- **Sessions already persist.** `session.mjs login` saves to `~/Library/Caches/portable-artifacts/demo-sessions/<name>.json`
  (`shared/doctor.mjs` `stableCacheDir`; `CLAUDE_PLUGIN_DATA` is unset in the agent's shell, so the path is stable). SKILL.md
  never runs `session.mjs list` before asking for a sign-in (step 3). After every demo it also offers `session.mjs forget`
  (SKILL.md, the paragraph after step 11). The owner's one saved session is 302 bytes, likely near-empty: Google-style
  sign-ins often refuse Playwright's Chromium (`references/limits.md`, Signed-in sites). The file was not opened.
- **Chrome's rules for attaching.** Chrome 136+ ignores `--remote-debugging-port` on the default profile. Chrome 144+ lets a
  tool attach to the running browser once the user turns on the toggle at `chrome://inspect/#remote-debugging`. Chrome then
  asks the user to allow each connection (Chrome DevTools MCP `--autoConnect` uses this). Sources:
  https://developer.chrome.com/blog/remote-debugging-port and
  https://developer.chrome.com/blog/chrome-devtools-mcp-debug-your-browser-session
- **The frame-by-frame gate is stricter than the take.** Scout loads the first page once more under the stepped clock
  (`scripts/lib/scout-stepped.mjs`). `settleLoop` (`scripts/lib/stepper.mjs:264-292`) calls the page still only when all of
  these hold for 30 frames:
  - the screenshot is identical;
  - no request is open, including a stream or long-poll started earlier (`watch.pending.size === 0`);
  - no timeout is due within 2 s.

  Past 240 frames it is capped. `take.mjs:51-57` then refuses the whole plan. The take itself treats the same cap as a note
  on every row (`scripts/lib/take-run.mjs:19-20,132-137`). The verdict is shown nowhere before the take: not in the digest,
  the build findings or the plan page. Its reason text drops the cause (`did not settle (frames)`). The owner's failing run
  is not on disk; the three scouts that are on disk all passed.
- **Each settle frame is shot twice.** The take's 3x q90 frame comes from `onStep` (`take-run.mjs:75`), and settle takes its
  own compare shot (`stepper.mjs:280`). On a looping page each row runs to the 240-frame cap (8 s of film). That is estimated
  from the constants, not measured, so a long take can reach the 180 s or 3 GB cap.
- **One stop ends everything.** An intent row or a changed control ends the whole take (`take-run.mjs:206-212`), so later use
  cases never run, although each use case starts with its own `goto` (`scripts/lib/spec.mjs:160`).
- **Round trips.** Several steps repeat work or questions:
  - After the plan page's approval (whose summary already says "After your yes, the take records exactly these rows",
    `plan-page.mjs:105`), SKILL.md asks a second "record?" question.
  - Step 7 checks the page again after `make.mjs` already checked it.
  - Step 9 reruns the whole `make.mjs` (two browsers), although the take's gate already recomputes the plan from
    `demo.json` and `scout.json` and compares the hash.
  - The brand is part of the plan, but it is mentioned only in step 11.
- **Requirements.** `make.mjs` runs the doctor with the full list (`scripts/lib/requirements.mjs:31-39`), so a click plan
  needs ffmpeg and make-motion although only films and imports use them.
- **Error hints.** Several hints point at `build.mjs` instead of `make.mjs` (`scripts/lib/demo-load.mjs:11`,
  `scripts/take.mjs:47`). The sign-in hint is relative (`session-store.mjs:18`, `node scripts/session.mjs ...`). Build warnings
  do not reach `make.mjs --json`.

## Goals

1. Reuse a saved session before asking for any sign-in.
2. Borrow the sign-in from the owner's running Chrome: one Allow click, no typing. Recording stays in the isolated headless
   browser.
3. A page that does not go still makes a take, with a note, rather than a refusal. Only a stuck page or a playing video
   refuses.
4. Background loops count as still, so a looping page does not spend 8 s of film per row.
5. The scout digest and the plan page show the frame-by-frame verdict and its cause before the owner approves.
6. A stop that belongs to one use case skips to the next use case instead of ending the take.
7. Fewer commands and questions from URL to film; clearer errors; no ffmpeg needed for a plan.

## Non-goals

- Recording inside the owner's real Chrome.
- Real-time capture (screencast) as a fallback. It was designed in 2026-11-24 §6.5 and is still not built.
- Pause and resume mid-take, `"capture": "live"`, `parts/`, `allow`, `pictures`, `expect`.
- Support for browsers other than Google Chrome stable, beyond an explicit `--endpoint` override.
- Hardening against hostile pages (owner's standing rule: keep make-demo simple, guard obvious failures only).

## Anti-goals (a failure even if it works)

- The skill drives, reads or closes any tab of the owner's Chrome other than one it opened itself, or leaves their browser
  changed (a fake clock, routes, or permissions on their profile).
- Cookies or storage of origins outside the demo's `origins` are saved, printed or logged.
- The owner has to restart Chrome with flags or a copied profile.
- Ignoring background motion hides a real change the step caused (a step's result not shown in its settled frame).

## Constraints

- Playwright 1.64.0 is pinned (`package.json`). No new dependency.
- The store format, folder mode 0700 and file mode 0600 stay as they are (`session-store.mjs`). Nothing prints session content.
- One headless browser at a time. The attach does not start a headless browser, but it must not run while scout or a take runs.
- Plugin rules: one `plugin.json` bump and one `CHANGELOG.md` heading, the cover Revision on `docs/index.html`, README, USAGE
  and `references/*.md` updated, `sync-shared.mjs` run for any `shared/` change.
- TDD: each behaviour change gets a test that fails first. Fixtures already cover looping, polling and realtime pages
  (`test/fixtures/sites/anim`, `busy`, `realtime`, `slow/poll.html`, `canvas`). No test visits a public site or the owner's
  real Chrome.
- Security trigger (`rules/ecc/common/code-review.md`): the attach reads cookies from the owner's real profile, so the review
  of that part names the security lens.

## Approaches considered

### Sign-in (picked: reuse + import)

- **Reuse + import (picked).** SKILL.md checks saved sessions first. A new `session.mjs from-chrome` attaches once to the
  running Chrome, copies cookies and storage of the demo's origins into the existing store, and disconnects. Scout and take run
  headless and guarded as today. Trade-off: the owner turns on a Chrome toggle once and clicks Allow per import. A site that
  binds its cookies to the device or to Chrome (for example Google's device-bound sessions) may not accept them in the bundled
  Chromium. A spike proves it on the owner's site first.
- **Reuse fix only.** The smallest change, but the owner still signs in once per site, and Google-style sign-ins may refuse.
- **Record in real Chrome (rejected).** The stepped clock, routes, download and permission rules are set per browser context
  (`visit.mjs` `openVisit`, `stepper.mjs` `installStepper`). On the owner's default context they would touch every tab.
  A new context over CDP has no cookies, and headless capture, 3x scale and the one-browser guard would be lost.

### Frame-by-frame gate (picked: note, not refusal)

- **Note, not refusal (picked).** The gate matches the take, background loops count as still, the verdict is shown early,
  and settle reuses the take's frame.
- **Plus a real-time fallback.** Covers pages that truly cannot be stepped, but it is a large build against the keep-simple
  rule.
- **Minimal.** Only the refusal becomes a note. Rows on looping pages would still spend 8 s each.

## The design

### 1. Reuse a saved session

- SKILL.md step 3 first runs `session.mjs list`. If a session covers the demo's origins, the agent names it and uses it.
  It asks the user only when there is more than one candidate.
- The offer to forget a session after every demo is removed. `forget` stays documented under "Rules" and "Security" for when
  the user asks.
- `session.mjs list` gains `--origin <origin>` (repeatable) to show only sessions that cover those origins, so the agent does
  not have to match origins by eye. A builder may drop this if the plain list proves enough.

### 2. `session.mjs from-chrome`

`node <skill-dir>/scripts/session.mjs from-chrome <url> --name <name> [--origin <origin>]... [--endpoint <ws-url|port>]`

1. **Find the browser.** Read `DevToolsActivePort` from Chrome stable's default user-data folder:
   - macOS: `~/Library/Application Support/Google/Chrome`
   - Linux: `~/.config/google-chrome`
   - Windows: `%LOCALAPPDATA%\Google\Chrome\User Data`

   Line 1 is the port and line 2 the browser path, which together give the WebSocket address. `--endpoint` overrides the
   lookup (another Chromium build, or a test). If the file is missing or the port does not answer, print one fixed line and
   exit 1, nothing saved: `Chrome is not open for this, or remote debugging is off: open chrome://inspect/#remote-debugging in Chrome 144 or later, turn it on, then run this again.`
2. **Connect.** Use `chromium.connectOverCDP`. Tell the user before connecting: `Chrome will ask to allow remote debugging: choose Allow.`
   Give up after 60 s with `NothingSaved('Chrome did not allow the connection')`.
3. **Read only the demo's origins.** Use the default context, `browser.contexts()[0]`, which holds the owner's cookies.
   - Cookies: `context.cookies(origins)`.
   - localStorage (and IndexedDB, as `login` keeps today): open one new tab of `<url>` in that context, take
     `storageState({ indexedDB: true })`, close only that tab.
   - Cut the result with the existing `filterState(state, origins)` and save it with `saveSession`. Print the existing
     `savedLine`. No other tab is read, focused or closed; no route, clock, permission or init script is added.
4. **Disconnect.** Detach without closing the owner's browser. The builder confirms which Playwright call does that against a
   real CDP browser in a test (§ Tests).
5. **Zero cookies.** If nothing was found, print `saved session "<name>": 0 cookies ...` as `login` does, plus one line:
   `not signed in to <origin> in Chrome? sign in there, then run this again`.

SKILL.md step 3 then offers `from-chrome` first and `login` as the fallback, with the same privacy sentence as today. The
user's yes still comes before either.

### 3. Frame-by-frame gate

- **A cause, not only a reason.** `steppedLoad` records `stepped: { ok, cause, reason, realTime, quiet }`.
  - `cause` is one of `still` (includes `quiet`), `loop` (the frame cap, or the 20 s real-time cap with the page still open,
    with nothing else pending), `requests` (open requests kept it busy), `timers` (short timers kept it busy), `video`,
    `stuck` (a step deadline closed the context, nothing else) or `error`.
  - `quiet` holds the counts settle already has: `pendingRequests` and `timersDue`. Numbers only, so they are safe signed in.
- **Gate.** `take.mjs` refuses only for `video` and `stuck`. Any other `ok: false` becomes a line in the take report
  (`note: the first page did not go still in scout (<cause>); rows may run to the settle cap`).
  - A `scout.json` written before this change has no `cause`. It is read by its `reason` text: `(frames)` is `loop` (a
    note). `(time)` was written both for a stuck page and for a slow open page, so it refuses with
    `scout again: this scout predates the frame-by-frame causes`. The video text is `video`. Anything else is `error` and
    refuses as today.
- **Background loops count as still.** Goal 4 covers CSS loops, long finite CSS animations (the `anim` fixture's 60 s
  slide) and `requestAnimationFrame` or canvas loops (the `canvas` fixture). Four settle changes:
  - The take and scout contexts open with `reducedMotion: 'reduce'`.
  - `syncAnimations` no longer advances an animation whose iterations are infinite, so it holds the first frame it reached.
    Finite animations advance as today.
  - **Quiet counts as still.** A new settle outcome, `quiet`, ends settle when the picture still changes but nothing else
    does for `stillFrames` (30) frames in a row. That means no DOM mutation (a `MutationObserver` in the init script,
    reset each frame), no request the step caused and no timer due. Pixels that move with no DOM, network or timer activity
    are background motion. Settle returns `{ capped: false, reason: 'quiet' }`; the take treats it as settled.
    - A step's own transition shorter than 1 s has ended before the 30 quiet frames do, so its result is in the settled
      frame. A transition that runs longer with no DOM change is cut at 1 s (listed in limits).
  - **Old open requests are background.** Settle ignores a request that was already open when this settle began and has been
    open for 2 s or more of wall time (a stream or long-poll). `watch.pending` keeps each request's start time beside its
    number. A request started during this step's act or settle always counts until it ends (the existing 2 s network wait
    per frame still bounds it), so a slow reply the step caused is never ignored.

  Repeating `setTimeout` polls stay counted. If the fixtures show they keep a page busy, the builder may treat a timer re-armed
  with the same delay as background, and says so in the commit.
- **Fewer screenshots per settle frame.** Signed out with no `mask`, the take's frame is the unmasked page: when `onStep`
  returns its buffer, settle compares that buffer and takes no shot of its own. Signed in or with a `mask`, the frame is
  covered, so changes under a cover would be missed. Those takes keep settle's own cheap shot (CSS scale, JPEG q70, as today).
  Scout's load, which has no `onStep`, keeps its own shot.
- **Shown early.** The digest prints one line for the first page: `frame by frame: still` or `frame by frame: note — <cause>`.
  The build adds a `creative` finding when `stepped.ok` is false. The plan page summary gains one point:
  `Frame by frame: still.` / `... did not go still (<cause>); the take records it anyway.` / `... cannot be taken (<cause>).`

### 4. Skip to the next use case

- A stop that belongs to a row skips to the next use case's first row (its `goto`):
  - an intent row (`not seen yet`);
  - `ActRefused`: no match, two matches, the control changed.
- Every other stop still ends the take: a cap, a stuck page, a refused move, a move to another origin, a `look` row's unlisted
  write, a crash.
- `take.json` gains `skipped: [{ useCase, row, reason }]` (empty when none). `stopped` keeps its meaning (the row the take
  ended on, or null), so `take-read.mjs`, `film-draft`, `promo-draft` and `guide-draft` keep working. Each draft adds a note per
  skipped use case: `use case <id> skipped from row <row>: <reason>`.
- The take report prints a `skipped:` line per entry. `ran` and `--again` are unchanged. The take report's `--json` carries
  `skipped`.
- The plan page's intent-row callout says: `the take skips the rest of this use case here`.
- `take-read.mjs` accepts `skipped` absent (old takes) or a list.

### 5. Fewer round trips

- The plan page's approval is the yes to record. SKILL.md drops the separate "record?" question: after valid answers it tells
  the user what they decided and runs the take. A `danger` row approved on the page needs no second yes.
- Step 7 (`check.mjs --shots`) folds into the build. `make.mjs` takes `--shots <dir>`, passes it to its check stage and lists
  the PNG paths in the report. SKILL.md step 7 becomes "view the PNGs the report lists".
- Step 9 no longer reruns `make.mjs`. `answers.mjs` checks the answers against `click-plan.json`, and `take.mjs`'s gate
  recomputes the plan from `demo.json` and `scout.json` and refuses a changed hash. The SKILL.md text says that is the drift
  check.
- The brand note ("for a film, read walkthrough.md before step 6") moves into the Workflow before step 1.

### 6. Clearer errors and requirements

- Every hint that names a command prints it with the full script path and names `make.mjs`, not `build.mjs`
  (`demo-load.mjs:11`, `take.mjs:47`, `session-store.mjs:18`, any others a grep finds).
- Build warnings reach `make.mjs --json` as `creative` findings.
- The doctor's targets split. `plan` needs Node, the packages, the bundled Chromium and make-explainer. `film` adds
  make-motion; `import` adds ffmpeg and make-motion. `make.mjs` asks for `plan`; `film.mjs`, `guide.mjs` and `import.mjs` ask
  for theirs, and the SKILL.md "Before the first build" text says which. `shared/` changes follow the sync rule.

## Tests (each fails first)

- Session reuse: `session-store` unit test for `list --origin`.
- `from-chrome`:
  - unit tests with an injected connect and file reader cover a missing file, a bad port, a refused connection (timeout),
    zero cookies and other-origin cookies dropped;
  - one browser test launches the bundled Chromium with `--remote-debugging-port=0` on a temp `--user-data-dir`, signs in to
    the loopback `login` fixture, reads that folder's `DevToolsActivePort`, runs `from-chrome --endpoint`, and proves:
    - the session holds only fixture-origin cookies;
    - a scout with it is signed in;
    - the pre-existing tab is still open after disconnect.
- Gate: the stepped load on the `anim`, `busy`, `realtime`, `slow/poll.html` and `canvas` fixtures gives the expected `cause`.
  `take.mjs` makes a take on a `loop` page and refuses on video and stuck. Old `scout.json` reasons map as stated.
- Loops are still:
  - a new fixture with an `animation-iteration-count: infinite` background settles as `still`;
  - the `anim` (60 s finite slide) and `canvas` (rAF loop) fixtures settle as `quiet` within about 30 frames, not the cap;
  - a 300 ms transition a click causes appears in that row's settled frame;
  - `slow/poll.html` hitting the 20 s real-time cap with the page open gives `loop`, not `stuck`.
- Screenshots: a counting test shows signed-out, unmasked settle frames take one screenshot each, and a masked take still
  takes its compare shot.
- Skip: a fixture plan with an intent row in use case 1 records use case 2 and lists the skip. A take that stops on a cap still
  ends.
- Doctor targets: `requirementsFor('plan')` has no ffmpeg or make-motion.
- Hints: tests pin the full-path `make.mjs` hints.

## Spike first (throwaway, attended)

Before the build, the orchestrator runs a throwaway script with the owner present. It covers the two things not yet proven:
that Playwright 1.64 attaches through the `chrome://inspect` toggle, and that cookies borrowed from Chrome sign the bundled
Chromium in on the owner's real site.

1. The owner turns on the toggle and names the site.
2. The script attaches, copies that origin's state into a temporary session, and disconnects.
3. A signed-in scout of that site runs.

The spike's code is not kept. Its result decides whether §2 ships as designed or falls back to "reuse fix only" with a
limits note. Nothing from the owner's site goes into a committed file or a dispatch prompt.

## Left to the builder

- Exact names of the new fields, findings and notes, within the meanings above.
- Whether `list --origin` is needed (§1).
- Whether repeating timer polls count as background (§3), decided by the fixtures.
- The Playwright call that detaches without closing (§2.4), proven by the test.
- How the plan is split into commits and phases. Expected order: spike → gate and settle → skip → session reuse and
  `from-chrome` → round trips and errors → doctor targets → docs, version and changelog.

## Calls made in this design (the owner's to check)

- **Google Chrome stable only by default**, with `--endpoint` for anything else. Edge, Brave and Chrome Beta are not looked up.
- **A 60 s wait** for the Allow click.
- **`reducedMotion: 'reduce'`** for scout and take. A site that hides content under reduced motion would show less. That is
  rare, and it is listed in limits.
- **Infinite animations hold their first reached frame** in the take, so a spinner shows frozen in the film.
- **Quiet counts as still.** Moving pixels with no DOM change, no caused request and no due timer for 30 frames are
  background, so a canvas or rAF loop costs about 1 s per row instead of 8 s. A step's transition longer than 1 s with no
  DOM change would be cut.
- **Requests already open at settle start, and open 2 s or more of wall time, count as background.** A request the step
  caused always counts.
- **The 20 s real-time cap with the page open is `loop` (a note), not `stuck`.** An old scout whose reason says `(time)`
  asks for a fresh scout.
- **Signed-in and masked takes keep a cheap compare shot**, because their frames are covered. Only signed-out, unmasked takes
  drop it.
- **Skips cover only intent rows and changed controls**; every other stop still ends the take, to stay safe.
- **The "record?" question is dropped**, because the page's approval already says the take will record these rows.
