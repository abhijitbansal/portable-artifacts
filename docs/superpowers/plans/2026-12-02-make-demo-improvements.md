# make-demo improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** make-demo borrows the sign-in from the user's running Chrome or reuses a saved one. A page that does not go still
gets a take with a note instead of a refusal. A stop on one row skips to the next use case. URL to film needs fewer
commands. This ships as portable-artifacts 2.6.0.

**Architecture:** The settle loop in `stepper.mjs` gains a `quiet` outcome and stops counting background motion and old open
requests. Scout records a `cause` for its stepped load, and `take.mjs` refuses only `video` and `stuck`. `runRows` in
`take-run.mjs` skips to the next use case on a row-level stop. A new `chrome-attach.mjs` reads `DevToolsActivePort`,
connects over CDP, copies the demo origins' state into the existing session store and disconnects. Scout and take still run
in the bundled headless Chromium.

**Tech Stack:** Node 20 ESM, Playwright 1.64.0 (pinned, no new dependency), `node:test`, the loopback fixture server
(`test/fixtures/sites/server.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-02-make-demo-improvements-design.md`

All paths below are relative to `plugins/portable-artifacts/skills/make-demo/` unless they start with `plugins/` or `docs/`.

## Global Constraints

- Playwright stays `1.64.0`; no new dependency in any `package.json`.
- The session store format, folder mode `0700` and file mode `0600` are unchanged. No command prints session content; only
  `savedLine(name, cookies, origins)` is printed.
- One headless browser at a time. Browser tests run with `--test-concurrency=1`, and `pgrep -fl chrome-headless-shell`
  must be empty first. A test never visits a public site or the developer's real Chrome.
- Every behaviour change ships with a test that failed first (RED, then GREEN).
- Edit `plugins/portable-artifacts/shared/` only, then run `node plugins/portable-artifacts/bin/sync-shared.mjs` and
  `--check`. Never hand-edit a skill's `shared/` copy.
- One version bump for the PR: `plugins/portable-artifacts/.claude-plugin/plugin.json` `2.5.0` to `2.6.0`, with one
  `CHANGELOG.md` heading. The cover Revision on `docs/index.html` must equal it.
- Commit trailer, exactly one line: `Co-Authored-By: Claude <noreply@anthropic.com>`. No `Claude-Session:` line and no
  model-named trailer.
- Keep make-demo simple: guard obvious failures only, no hardening against hostile pages.
- Fixed text the spec gives, verbatim:
  - Chrome not open: `Chrome is not open for this, or remote debugging is off: open chrome://inspect/#remote-debugging in Chrome 144 or later, turn it on, then run this again.`
  - Before connecting: `Chrome will ask to allow remote debugging: choose Allow.`
  - Old `(time)` scout: `scout again: this scout predates the frame-by-frame causes`
  - Take note: `note: the first page did not go still in scout (<cause>); rows may run to the settle cap`
  - Intent callout: `the take skips the rest of this use case here`
  - Skip note in drafts: `use case <id> skipped from row <row>: <reason>`

## Review Focus

1. **A user whose Chrome has many tabs and is signed in to dozens of sites.** `from-chrome` must save only the listed
   origins' cookies, and leave every other tab open and unfocused. Task 6 pins this with a second pre-opened tab and a
   foreign-origin cookie.
2. **A step whose own result arrives by a slow request started during the step.** It must not be called settled early by
   the "old requests are background" rule. Task 1 pins it with the new `slow/fetch.html`, whose reply lands after 3 s.
3. **A signed-in take on a looping page.** The settle loop must still compare an uncovered shot, so masked text that
   changes is seen. Task 1 pins it with the screenshot-count test on a masked take.
4. **A plan whose use case 1 starts on a page left in an odd state by a skipped use case.** The next use case must start
   cleanly from its own `goto`, and its first frame must show that page. Task 4 pins it.
5. **A `scout.json` from 2.5.0** (no `cause` field) used with the new `take.mjs`. It must work for `(frames)` and `video`,
   and ask for a fresh scout for `(time)`. Task 2 pins all three with unit tests.

---

### Task 0: Spike: does a borrowed Chrome sign-in work? (orchestrator, attended, throwaway)

Not committed and not dispatched. Run by the main session with the owner present, before Task 6.

- [ ] **Step 1:** Ask the owner to open `chrome://inspect/#remote-debugging` in Chrome 144+, turn it on, and name one site
  they are signed in to (say it stays out of every committed file and prompt).
- [ ] **Step 2:** Write `.scratch/spike-chrome/attach.mjs` (git-ignored). It reads
  `~/Library/Application Support/Google/Chrome/DevToolsActivePort`, calls `chromium.connectOverCDP('ws://127.0.0.1:<port><path>')`
  using the skill's `node_modules/playwright`, and takes `browser.contexts()[0].cookies(['<origin>'])`. Then it opens one
  page of the site in that context, runs `storageState({ indexedDB: true })` and closes only that page. It calls
  `saveSession('spike', { origins: ['<origin>'], state })` from `scripts/lib/session-store.mjs`, then `browser.close()`.
  It prints only `savedLine`.
- [ ] **Step 3:** Run it. Expected: Chrome shows the Allow dialog, the owner allows, and it prints
  `saved session "spike": N cookies` with N > 0. The owner confirms their Chrome tabs are untouched.
- [ ] **Step 4:** Write a scratch `demo.json` for the site with `"session": "spike"` and run `scripts/scout.mjs` on it.
  Expected: exit 0, not `not signed in`.
- [ ] **Step 5:** Run `node scripts/session.mjs forget spike`. Record the verdict (works / Allow never shown / cookies
  rejected) in the session ledger. If it fails, Task 6 ships only the `DevToolsActivePort` lookup error text and a limits
  note, and SKILL.md keeps `login` as the only path. Tell the owner before going on.

---

### Task 1: Settle ignores background motion

**Files:**
- Modify: `scripts/lib/stepper.mjs` (`setupPage`, `syncAnimations`, `watchRequests`, `waitForNetwork`, `settleLoop`, `installStepper`)
- Modify: `scripts/lib/visit.mjs` (`openVisit`: `reducedMotion: 'reduce'`)
- Modify: `scripts/lib/take-run.mjs` (`frameTaker` returns the picture when nothing was covered; `stuck()` reads `reason === 'stuck'`)
- Modify: `scripts/lib/take-act.mjs` only where it reads `settle.reason`
- Create: `test/fixtures/sites/loop/index.html` (a heading, a button, a background `div` with `animation: spin 1s linear infinite`)
- Create: `test/fixtures/sites/loop/transition.html` (a button whose click adds a class that runs a 300 ms opacity transition on a panel)
- Create: `test/fixtures/sites/slow/fetch.html`, `test/fixtures/sites/slow/stream.html`; Modify: `test/fixtures/sites/server.mjs` (routes `/slow/late-data`, a 3000 ms reply; `/slow/stream`, one chunk, then held open)
- Test: `test/stepper-browser.test.mjs`, `test/take-run-browser.test.mjs`

**Interfaces:**
- Produces: `stepper.settle({ stillFrames, maxFrames, maxRealMs, onStep })` resolves to
  `{ frames: number, capped: boolean, reason: 'still'|'quiet'|'frames'|'time'|'stuck', pendingRequests: number, timersDue: number }`.
  - `'stuck'`: a step deadline closed the context (formerly `'time'` with a closed page).
  - `'time'`: the 20 s real-time cap with the page still open.
  - `capped` is true for `frames`, `time` and `stuck`.
- Produces: `onStep()` may resolve to a `Buffer`. When it does, settle compares that buffer and takes no screenshot of its
  own. When it resolves to anything else, settle takes `SETTLE_SHOT` as today.
- Produces: `openVisit` contexts are created with `reducedMotion: 'reduce'` (scout and take alike).

- [ ] **Step 1: Write the failing tests** in `test/stepper-browser.test.mjs`:
  - `settles an infinite CSS loop as still`: goto `/loop/`, `settle()`; assert `capped === false`, `reason` is `'still'` or
    `'quiet'`, `frames < 60`.
  - `settles a rAF canvas loop as quiet`: `/canvas/`; assert `reason === 'quiet'`, `frames <= 40`.
  - `settles the 60 s finite slide as quiet`: `/anim/`; assert `reason === 'quiet'`, `frames <= 40`.
  - `a 300 ms transition a click causes is in the settled frame`: `/loop/transition.html`. Click, then settle with an
    `onStep` that keeps the last screenshot. Assert the panel's computed opacity is `'1'` after settle, and that the last
    kept picture differs from the pre-click picture.
  - `a reply the step caused is waited for`: new fixture `test/fixtures/sites/slow/fetch.html` (a button that fetches
    `/slow/late-data`) and a new route in `test/fixtures/sites/server.mjs` that answers `/slow/late-data` after 3000 ms of
    wall time. Click, then settle. Assert that after settle the reply's text is in the DOM: a request started during this
    settle is never skipped by the old-request rule.
  - `a stream open before the step does not block settle`: new fixture `slow/stream.html`, which opens
    `fetch('/slow/stream')` on load. Its route writes one chunk and keeps the response open. Wait 2500 ms of wall time, then
    settle. Assert `capped === false`.
  - `the real-time cap with the page open is 'time', not 'stuck'`: `/slow/poll.html` with `maxRealMs: 3000`; assert
    `reason === 'time'` and `page.isClosed() === false`.
  - `a busy-wait page is 'stuck'`: the existing busy-wait fixture the stepper tests already use for `StepTimeout`; assert
    `reason === 'stuck'`.
  - `a Buffer from onStep replaces the compare shot`: wrap `page.screenshot` with a counter. Settle `/plain/` with
    `onStep: async () => page.screenshot({ type: 'jpeg', quality: 90 })`. Assert screenshot calls equal `settle.frames`,
    not twice that.
  - `openVisit sets reduced motion`: in a visit page, `matchMedia('(prefers-reduced-motion: reduce)').matches === true`.
- [ ] **Step 2: Run them and watch them fail.**
  Run: `node --test --test-concurrency=1 test/stepper-browser.test.mjs` (from the skill folder).
  Expected: the new tests FAIL (loops capped by `frames`, `'stuck'` unknown, double screenshot count).
- [ ] **Step 3: Implement.**
  - `setupPage`: add a `MutationObserver` on `document` (subtree, childList, attributes, characterData) that sets
    `window.__makeDemoMutated = true`.
  - `syncAnimations(dt)`: skip an animation whose `effect.getComputedTiming().iterations === Infinity`.
  - `watchRequests`: store `{ seq, at: Date.now() }` per pending request.
  - `settleLoop`:
    - record `settleStart = Date.now()` and `startSeq = watch.started`;
    - a pending request counts unless `seq <= startSeq && Date.now() - at >= 2000`;
    - after each advance, read and reset `__makeDemoMutated` in every frame (`inEveryFrame`);
    - keep a `quiet` counter: pictures differ, no mutation, no counted request, `timersDue === 0`;
    - return `reason: 'quiet'` when `quiet >= stillFrames`;
    - a `StepTimeout` returns `reason: 'stuck'`; the `maxRealMs` cap returns `'time'`.
  - `frameTaker` in `take-run.mjs`: `return covers ? undefined : picture;`.
  - `stuck()` in `take-run.mjs`: `result.settle?.reason === 'stuck'`.
- [ ] **Step 4: Add the masked-take test** in `test/take-run-browser.test.mjs`:
  `a masked take keeps its own compare shot`. Run a one-row take of `/loop/` with `mask: [{ css: 'h1' }]` and count
  `page.screenshot` calls through a wrapped `browser.newContext`. Assert calls equal 2 times the settle frames, plus the glide
  frames.
- [ ] **Step 5: Run both files.**
  Run: `node --test --test-concurrency=1 test/stepper-browser.test.mjs test/take-run-browser.test.mjs`
  Expected: PASS, including every test that existed before.
- [ ] **Step 6: Update `references/limits.md`.** In "The take":
  - background motion that changes no DOM is treated as still after 1 s, so a step transition longer than 1 s with no DOM
    change is cut;
  - infinite animations show frozen;
  - reduced motion is on;
  - requests open 2 s or more before a settle are ignored.
- [ ] **Step 7: Commit.**
  `git add` the files above, then
  `git commit -m "feat(make-demo): settle treats background motion and old open requests as still"` with the trailer.

---

### Task 2: Scout records a cause; the take refuses only video and stuck

**Files:**
- Create: `scripts/lib/stepped-cause.mjs`
- Modify: `scripts/lib/scout-stepped.mjs` (`steppedLoad` writes `cause` and `quiet`)
- Modify: `scripts/take.mjs` (`steppedRefusal` replaced; the note goes into the report)
- Modify: `scripts/lib/take-report.mjs` (`takeReport(take, { dir, total, note })` prints the note line)
- Test: `test/stepped-cause.test.mjs` (new, pure), `test/scout-browser.test.mjs`, `test/take-command.test.mjs`

**Interfaces:**
- Consumes: the Task 1 `settle()` result.
- Produces: `steppedCause(stepped: object|null|undefined) -> 'still'|'loop'|'requests'|'timers'|'video'|'stuck'|'error'|'legacy-time'|'missing'`.
  It reads `stepped.cause` when present, else maps the 2.5.0 `reason` text:
  - `'still'` gives `still`;
  - text containing `(frames)` gives `loop`;
  - text containing `(time)` gives `legacy-time`;
  - `'a video plays in real time'` gives `video`;
  - anything else gives `error`;
  - null or undefined gives `missing`.
- Produces: `steppedVerdict(stepped) -> { refuse: { path: 'scout.stepped', message: string } | null, note: string | null }`.
  - Refuses for `video`, `stuck`, `error`, `legacy-time` (message: the fixed old-`(time)` text) and `missing`
    (message: today's `scout.json has no frame by frame check; run scout again`).
  - Notes for `loop`, `requests` and `timers`.
- Produces: `scout.json` `stepped` is `{ ok, cause, reason, realTime, quiet: { pendingRequests, timersDue } | null }`.
  `ok` is true for `still` only.
- Produces: `causeOfSettle(settle, realTime) -> cause` (exported from `stepped-cause.mjs`). Checked in order:
  - `realTime.playingVideos > 0` gives `video`;
  - `settle.reason === 'stuck'` gives `stuck`;
  - `!settle.capped` gives `still`;
  - `settle.pendingRequests > 0` gives `requests`;
  - `settle.timersDue > 0` gives `timers`;
  - anything else gives `loop`.

- [ ] **Step 1: Write the failing tests** in `test/stepped-cause.test.mjs`:
  - one test per legacy mapping above (`'still'`, `'did not settle (frames)'`, `'did not settle (time)'`,
    `'a video plays in real time'`, `'stopped: Error'`, `undefined`);
  - one per `causeOfSettle` branch;
  - `steppedVerdict`: `loop` gives `refuse: null` and
    `note === 'note: the first page did not go still in scout (loop); rows may run to the settle cap'`;
    `legacy-time` refuses with the exact old-`(time)` text.
- [ ] **Step 2: Run and watch it fail.** `node --test test/stepped-cause.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `stepped-cause.mjs`** and use it in `scout-stepped.mjs`. A thrown `StepTimeout` outside settle
  gives `stuck`; any other thrown error gives `error`, keeping today's `failureReason` as `reason`.
- [ ] **Step 4: Browser tests** in `test/scout-browser.test.mjs`:
  - `stepped cause per fixture`: run `runScout` on the `loop`, `canvas`, `realtime` and `busy` fixtures. Assert that
    `loop` and `canvas` give `cause === 'still'`. For `realtime` and `busy`, assert the cause each one actually produces,
    and name it in the test (write the observed value once Task 1 has landed, and say in the commit why it is right).
  - Keep the existing video fixture assertion and add `cause === 'video'`.
- [ ] **Step 5: Command test** in `test/take-command.test.mjs`:
  - `take runs on a loop-cause scout and prints the note`: write a scout fixture whose `stepped` is
    `{ ok: false, cause: 'loop', ... }`. Assert exit 0 and that the note line is in stdout.
  - `take refuses a stuck cause`: assert exit 1 and `path: 'scout.stepped'`.
- [ ] **Step 6: Run.** `node --test --test-concurrency=1 test/stepped-cause.test.mjs test/scout-browser.test.mjs test/take-command.test.mjs`.
  Expected: PASS.
- [ ] **Step 7: Docs.** In `references/limits.md` "The take", replace "A page with a playing video, or one that does not
  settle, cannot be taken yet" with the new rule: video or stuck refuses; anything else is a note. In `references/take.md`,
  name the note line.
- [ ] **Step 8: Commit.** `feat(make-demo): the take refuses only a stuck page or a playing video`.

---

### Task 3: Show the frame-by-frame verdict before approval

**Files:**
- Modify: `scripts/lib/digest-print.mjs` (export `steppedLine(stepped)`)
- Modify: `scripts/scout.mjs` (print `steppedLine` after the digests; add it to the `--json` line as `stepped`)
- Modify: `scripts/build.mjs` (plan warnings and the stepped note go into the `--json` body as `warnings`)
- Modify: `scripts/lib/plan-page.mjs` (`summary` gains the frame-by-frame point)
- Test: `test/digest.test.mjs`, `test/plan-page.test.mjs`, `test/build-browser.test.mjs`

**Interfaces:**
- Consumes: `steppedCause`, `steppedVerdict` (Task 2).
- Produces: `steppedLine(stepped) -> 'frame by frame: still' | 'frame by frame: note — <cause>' | 'frame by frame: cannot be taken — <cause>'`.
- Produces: `build.mjs --json` prints one JSON object whose `warnings` is `[{ path, message }]`. It holds every `planRows`
  warning, plus `{ path: 'scout.stepped', message: <steppedLine> }` when the scout's `ok` is false. `shared/make-run.mjs`
  already maps `warnings` to `creative` findings (line 142), so no shared change is needed.
- Produces: the plan page summary's points gain, as the third point, one of:
  - `Frame by frame: still.`
  - `Frame by frame: did not go still (<cause>); the take records it anyway.`
  - `Frame by frame: cannot be taken (<cause>).`

- [ ] **Step 1: Failing tests:**
  - `steppedLine` gives all three forms (`digest.test.mjs`);
  - `planPage(spec, scout, result)` with `scout.stepped.cause = 'loop'` holds the "did not go still (loop)" point
    (`plan-page.test.mjs`);
  - `build --json warnings carry the stepped note` (`build-browser.test.mjs`, on a fixture scout whose `stepped.cause` is
    `loop`): assert `warnings` holds `path: 'scout.stepped'` and that `make.mjs --json` reports it as a `creative` finding.
- [ ] **Step 2: Run, watch them fail.** `node --test --test-concurrency=1 test/digest.test.mjs test/plan-page.test.mjs test/build-browser.test.mjs`.
- [ ] **Step 3: Implement.** In `build.mjs`, capture the make-explainer build's JSON (`runExplainer` gains a capture form,
  or `runExplainerJson` is used), merge `warnings`, and print once. Text mode keeps writing warnings to stderr.
- [ ] **Step 4: Run, PASS.** Same command.
- [ ] **Step 5: Commit.** `feat(make-demo): scout digest, plan page and make report show the frame-by-frame verdict`.

---

### Task 4: A row-level stop skips to the next use case

**Files:**
- Modify: `scripts/lib/take-run.mjs` (`runRow` marks skippable stops; `runRows` skips; `describe` writes `skipped`)
- Modify: `scripts/lib/take-report.mjs` (a `skipped:` line per entry; `skippedJson`)
- Modify: `scripts/take.mjs` (`--json` carries `skipped`)
- Modify: `scripts/lib/take-read.mjs` (reads `skipped`: absent or a list)
- Modify: `scripts/lib/film-draft.mjs`, `scripts/lib/promo-draft.mjs`, `scripts/lib/guide-draft.mjs` (one note per skip)
- Modify: `scripts/lib/plan-page.mjs` (`intentNote` text)
- Create: `test/fixtures/sites/take/` additions only if no existing fixture page gives a control-changed case (prefer `take/sneaky.html` or an intent row)
- Test: `test/take-run-browser.test.mjs`, `test/take-report.test.mjs`, `test/take-read.test.mjs`, `test/film-draft.test.mjs`, `test/promo-draft.test.mjs`, `test/guide-draft.test.mjs`, `test/plan-page.test.mjs`

**Interfaces:**
- Consumes: rows from `take-gate.mjs`, each with `useCase` (`plan-rows.mjs:162`).
- Produces: `runRow(ctx, row)` resolves to `null | { row, reason, skippable: boolean }`. `skippable` is true only for the
  intent stop (`NOT_SEEN`) and an `ActRefused`.
- Produces: `take.json` gains `skipped: [{ useCase: string, row: string, reason: string }]`, `[]` when none. `stopped`
  keeps its 2.5.0 meaning and shape `{ row, reason } | null`. Signed in, `reason` follows the same rule as `stopped`.
- Produces: `readDemoTake(...)` returns an added `skipped: [{ useCase, row, reason }]` (`[]` for an old take).
- Produces: `skippedJson(skipped)` in `take-report.mjs`, written through `agentText` like `stoppedJson`.
- Note text in each draft: `use case <id> skipped from row <row>: <reason>`.

- [ ] **Step 1: Failing browser tests** in `test/take-run-browser.test.mjs`:
  - `an intent row skips to the next use case`: a plan of two use cases on `/take/`. Use case `a` is `goto` + intent row +
    one more row; use case `b` is `goto /take/next.html` + a hover. Assert:
    - `take.stopped === null`;
    - `take.skipped` deep-equals `[{ useCase: 'a', row: <intent id>, reason: 'not seen yet' }]`;
    - `steps.map((s) => s.id)` has both `goto`s and `b`'s hover, but not `a`'s third row;
    - the first frame after `b`'s goto shows `next.html` (its heading is visible in that row's settled frame, through the
      existing pixel helpers).
  - `a control that changed skips its use case`: the same shape with a target that no longer matches. Assert it is in
    `skipped` with reason starting `no match`.
  - `a cap still ends the take`: `limits: { filmSeconds: 1 }` over two use cases. Assert `stopped.reason === 'film time cap'`
    and `skipped` is `[]`.
- [ ] **Step 2: Failing unit tests:**
  - `takeReport` prints `skipped: use case a from row x, not seen yet`;
  - `readDemoTake` accepts a take without `skipped` and returns `[]`, and refuses `skipped: 'x'` at path `skipped`;
  - each draft adds the note;
  - `intentNote` text contains `the take skips the rest of this use case here`.
- [ ] **Step 3: Run, watch them fail.** Run each named test file with `node --test --test-concurrency=1 <files>`.
- [ ] **Step 4: Implement.** `runRows`: on a `skippable` stop, push to `ctx.skipped` and move past every following row with
  the same `useCase`. Then go on. Return a non-skippable stop as today.
- [ ] **Step 5: Run, PASS.** Same files plus `test/take-command.test.mjs`.
- [ ] **Step 6: Docs.**
  - `references/take.md`: describe skips.
  - `references/limits.md` "The take": edit "No pause" (a skipped use case is not retried in the same take, and `--again`
    still counts its `ran` rows).
- [ ] **Step 7: Commit.** `feat(make-demo): an unseen screen or a changed control skips to the next use case`.

---

### Task 5: Reuse a saved session

**Files:**
- Modify: `scripts/lib/session-store.mjs` (`listSessions(env, { origins })`; `LOGIN_COMMAND` printed with the full script path)
- Modify: `scripts/session.mjs` (`list --origin <origin>...`)
- Modify: `SKILL.md` (step 3, the forget offer after step 11)
- Test: `test/session-store.test.mjs`

**Interfaces:**
- Produces: `listSessions(env = process.env, { origins = [] } = {}) -> [{ name, origins, savedAt }]`, holding only sessions
  whose `origins` include every given origin.
- Produces: `loginCommand()` returns `node <absolute skill dir>/scripts/session.mjs login <url> --name <name>`, used in
  every "sign in again" hint.

- [ ] **Step 1: Failing tests:**
  - `listSessions filters by origins`: save `a` for `[https://x.test]` and `b` for `[https://x.test, https://y.test]`.
    Asking for `[https://y.test]` returns only `b`.
  - `the sign-in hint names the full script path`: `readSession('missing', [...])` throws a `UsageError` whose message
    contains `path.join(SKILL_ROOT, 'scripts', 'session.mjs')`.
- [ ] **Step 2: Run, fail.** `node --test test/session-store.test.mjs`.
- [ ] **Step 3: Implement.** Thread `--origin` through `list()` in `session.mjs` after `checkOrigins`.
- [ ] **Step 4: Run, PASS.**
- [ ] **Step 5: SKILL.md step 3.** First run `session.mjs list --origin <origin>` for each origin of the demo. If one
  session is listed, say its name and use it. If several are listed, ask which. If none, offer `from-chrome` (Task 6) first
  and `login` second, with today's privacy sentence before either. Delete the "If a session was saved, offer to remove it"
  sentence. Keep `forget` in Rules and Security, for when the user asks.
- [ ] **Step 6: Commit.** `feat(make-demo): reuse a saved session before asking for a sign-in`.

---

### Task 6: `session.mjs from-chrome` (security lens on review)

**Files:**
- Create: `scripts/lib/chrome-attach.mjs`
- Modify: `scripts/session.mjs` (`from-chrome` command, usage line)
- Modify: `SKILL.md` (step 3 wording from Task 5 names the command; Security section names the read)
- Modify: `references/limits.md` ("Signed-in sites": the Chrome 144 requirement, Chrome stable only by default, device-bound cookies may not carry over)
- Test: `test/chrome-attach.test.mjs` (pure), `test/chrome-attach-browser.test.mjs` (real CDP, loopback only)

**Interfaces:**
- Consumes: `checkName`, `checkOrigins`, `filterState`, `saveSession`, `savedLine`, `NothingSaved` from `session-store.mjs`.
- Produces, all in `chrome-attach.mjs`:
  - `CHROME_NOT_OPEN`: the fixed "Chrome is not open..." text.
  - `ALLOW_PROMPT`: the fixed "Chrome will ask..." text.
  - `chromeUserDataDir({ platform = process.platform, env = process.env, homedir = os.homedir() } = {}) -> string | null`.
    Returns the macOS, Linux or Windows path from the spec §2.1; null when `homedir` and `LOCALAPPDATA` are both missing.
  - `readActivePort(dir: string, { readFile = fs.readFileSync } = {}) -> { port: number, path: string } | null`. Line 1 must
    be an integer from 1 to 65535 and line 2 must start with `/devtools/browser/`; otherwise null.
  - `endpointOf({ endpoint, dir, readFile }) -> string | null`. A numeric `endpoint` becomes `http://127.0.0.1:<n>`, a
    `ws://` or `http://` endpoint is used as given, and otherwise it is built from `readActivePort`.
  - `importFromChrome({ connect, endpoint, url, origins, timeoutMs = 60000 }) -> Promise<state>`. `connect` defaults to
    `chromium.connectOverCDP`.
    - Throws `NothingSaved('Chrome did not allow the connection')` on timeout or refusal.
    - Reads `browser.contexts()[0]`, opens one page of `url` in it, takes `storageState({ indexedDB: true })`, and closes
      that page only.
    - Returns `filterState(state, origins)`, then disconnects with `browser.close()` in `finally`. Task 6's browser test
      proves this leaves the browser running; if it does not, use the call the test shows does.
- Produces: `node scripts/session.mjs from-chrome <url> --name <name> [--origin <origin>]... [--endpoint <ws-url|port>]`.
  - Prints `ALLOW_PROMPT` before connecting, then `savedLine`.
  - On 0 cookies it also prints `not signed in to <origin> in Chrome? sign in there, then run this again`.
  - On no endpoint it prints `CHROME_NOT_OPEN` and exits 1.
  - Exit codes: 0 saved, 1 nothing saved, 2 usage.

- [ ] **Step 1: Failing pure tests** (`test/chrome-attach.test.mjs`):
  - `chromeUserDataDir` per platform with injected env and homedir;
  - `readActivePort`: valid file, non-number port, port 0, port 70000, missing line 2, a line 2 not under
    `/devtools/browser/`, and an unreadable file all give null except the valid one;
  - `endpointOf`: numeric, `ws://`, and the file paths;
  - `importFromChrome` with a fake `connect`:
    - it drops a cookie for `https://other.test`;
    - it closes only the page it opened;
    - it calls `close` once;
    - a `connect` that never resolves gives `NothingSaved` within `timeoutMs: 50`.
- [ ] **Step 2: Run, fail.** `node --test test/chrome-attach.test.mjs`.
- [ ] **Step 3: Implement `chrome-attach.mjs`** and the `from-chrome` command in `session.mjs`.
  - Follow `login`'s shape (late imports after `preflight`).
  - Refuse to run while `liveBrowsers()` lists a headless browser: the import must not race scout or a take.
- [ ] **Step 4: Failing browser test** (`test/chrome-attach-browser.test.mjs`, one browser for the file):
  - Launch the bundled Chromium with
    `chromium.launchPersistentContext(tempDir, { args: ['--remote-debugging-port=0'] })`. If Playwright refuses that argument,
    spawn `chromium.executablePath()` with `--headless=new --remote-debugging-port=0 --user-data-dir=<tempDir>` and say so in
    the commit.
  - Sign in to the loopback `login` fixture with the form, as `session-browser.test.mjs` `signInByForm` does. Leave a second
    tab open on `/plain/`. Add a cookie for `other.test` via `context.addCookies`.
  - Read `<tempDir>/DevToolsActivePort`. Run `session.mjs from-chrome <fixture url> --name t --endpoint <port>` as a child
    process with `CLAUDE_PLUGIN_DATA` set to a temp folder.
  - Assert:
    - exit 0, and stdout matches `/^saved session "t": [1-9]\d* cookies/m`;
    - `readSession('t', [fixtureOrigin])` holds the `sid` cookie and no `other.test` cookie;
    - the persistent context still has its `/plain/` tab open after the command exits.
  - Test `from-chrome without an endpoint prints the Chrome-not-open text`: run with `HOME` set to an empty temp folder.
    Assert exit 1 and stdout contains `CHROME_NOT_OPEN`.
- [ ] **Step 5: Run, PASS.** `node --test --test-concurrency=1 test/chrome-attach.test.mjs test/chrome-attach-browser.test.mjs test/session-browser.test.mjs`.
- [ ] **Step 6: Docs.**
  - SKILL.md step 3 names `from-chrome`: first-time Chrome toggle, the Allow click.
  - SKILL.md Security says `from-chrome` reads cookies and storage of the listed origins only, from the running Chrome's
    default profile, and stores them like `login`.
  - limits.md gets its lines.
- [ ] **Step 7: Commit.** `feat(make-demo): session.mjs from-chrome borrows the sign-in from the running Chrome`.
- [ ] **Step 8: Security review gate (orchestrator).** Dispatch the reviewer with the security lens named (cookies from the
  user's real profile, origin filtering, the endpoint input, what is printed) on this task's diff. Fix CRITICAL and HIGH
  before Task 7.

---

### Task 7: `make.mjs --shots`, one page check

**Files:**
- Modify: `plugins/portable-artifacts/shared/make-run.mjs` (an option may list `stages: ['check']`; `checkStage` passes its args; the report carries `shots`)
- Modify: `plugins/portable-artifacts/shared/make-report.mjs` only if `reportOf` needs the `shots` field
- Modify: `scripts/check.mjs` (`--json` body gains `shots: string[]` when `--shots` was given)
- Modify: `scripts/make.mjs` (its option table adds `shots: { type: 'string', usage: '[--shots <dir>]', stages: ['check'] }`)
- Test: `plugins/portable-artifacts/shared/test/make-run.test.mjs` (or the existing make-run test file), `test/build-browser.test.mjs`

**Interfaces:**
- Produces: `make.mjs <spec> --json --shots <dir>` returns a report with `shots: string[]` (absolute PNG paths), or no
  `shots` key when the flag is absent or the check was skipped. Other skills' `make.mjs` are unchanged unless they opt in.

- [ ] **Step 1: Failing shared test:** using `PA_MAKE_TEST_SCRIPTS` stubs, a table option with `stages: ['check']` reaches
  the check stub's argv, and the stub's `shots` reaches the report.
- [ ] **Step 2: Failing skill test:** `make.mjs --json --shots <tmp>` on the fixture demo returns at least one existing PNG
  path in `shots`.
- [ ] **Step 3: Run, fail.** `node --test "plugins/portable-artifacts/shared/test/*.test.mjs"` (from the repo root) and the
  skill test.
- [ ] **Step 4: Implement.** Then run `node plugins/portable-artifacts/bin/sync-shared.mjs` and
  `node plugins/portable-artifacts/bin/sync-shared.mjs --check`.
- [ ] **Step 5: Run, PASS.** The shared tests, the bin tests (from `plugins/portable-artifacts/bin`: `node --test "test/*.test.mjs"`)
  and the skill test.
- [ ] **Step 6: Commit.** `feat(shared): make.mjs passes --shots to the check stage and reports the PNGs`.

---

### Task 8: Clearer hints, doctor targets, SKILL.md round trips

**Files:**
- Modify: `scripts/lib/demo-load.mjs:11`, `scripts/take.mjs:47` (hints name `make.mjs` with its full path and `--json`)
- Modify: any other hint a `grep -rn "build.mjs\|node scripts/" scripts` finds that the user or agent is told to run
- Modify: `scripts/lib/requirements.mjs` (`targets = ['plan', 'film', 'import']`; `requirementsFor(spec)`)
- Modify: `SKILL.md` (Before the first build; steps 7, 9, 10, 11; the brand note; the record question)
- Test: `test/requirements.test.mjs`, `test/take-command.test.mjs`, `test/film-command.test.mjs` (only if it pins a hint)

**Interfaces:**
- Produces: `requirementsFor(spec)`:
  - `undefined` or `'plan'` gives `[nodeVersion(20), nodeModules, bundledBrowser, sisterSkill('make-explainer'), builderAgent]`;
  - `'film'` adds `sisterSkill('make-motion')`;
  - `'import'` adds `ffmpeg()` and `sisterSkill('make-motion')`;
  - the `--fix` ALL value gives every requirement;
  - a `.json` spec path gives the plan set.
- Produces: hint text `to plan again: node <skill>/scripts/make.mjs <demo.json> --json` and
  `run make first: node <skill>/scripts/make.mjs <demo.json> --json`.

- [ ] **Step 1: Failing tests:**
  - `requirementsFor('plan')` has no `ffmpeg` and no `make-motion` id; `requirementsFor('import')` has both;
  - the take command with no `click-plan.json` prints a message containing
    `path.join(SKILL_ROOT, 'scripts', 'make.mjs')`.
- [ ] **Step 2: Run, fail.** `node --test test/requirements.test.mjs test/take-command.test.mjs`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, PASS.** Also run `node scripts/doctor.mjs --json` and `node scripts/doctor.mjs --for film --json` by
  hand. Expected: plan lists no ffmpeg; film lists make-motion.
- [ ] **Step 5: SKILL.md.**
  - **Before the first build:** `doctor.mjs --json` covers the plan; before a film run `doctor.mjs --for film --json`;
    before an import, `--for import`.
  - **Workflow:** move "for a film, read walkthrough.md before step 6" to just before step 1.
  - **Step 6:** `make.mjs <demo>/demo.json --json --shots <demo>/shots`.
  - **Step 7:** view each PNG the report lists under `shots`. A report with no `shots` means the check was skipped, which is
    not a pass.
  - **Step 9:** do not rerun `make.mjs`. Run `answers.mjs` as today. The take's gate recomputes the plan from `demo.json`
    and `scout.json` and refuses a changed hash.
  - **After the answers:** delete the separate "ask whether to record" question. On a valid summary, tell the user what they
    decided and run the take (step 10). The plan page's approval is the yes to record.
  - **Known limits paragraph:** replace "frame by frame only" with the new rule (a note, refused only for video or a stuck
    page) and mention skips.
- [ ] **Step 6: Commit.** `feat(make-demo): plan needs no ffmpeg, hints name make.mjs, fewer round trips in SKILL.md`.

---

### Task 9: Release: version, notes, PR

**Files:**
- Modify: `plugins/portable-artifacts/.claude-plugin/plugin.json` (`2.6.0`)
- Modify: `plugins/portable-artifacts/CHANGELOG.md` (heading `## 2.6.0`, behaviour changes first)
- Modify: `docs/index.html` (cover Revision `2.6.0`)
- Modify: `plugins/portable-artifacts/README.md`, `plugins/portable-artifacts/USAGE.md` (make-demo: `from-chrome`, reuse, the note rule, skips, `--for film`)
- Modify: `docs/showcase/portable-artifacts/gallery/demo-walkthrough/README.md` only if it quotes a command this plan changed (`build.mjs`, step 7's `check.mjs --shots`)

- [ ] **Step 1:** Bump the version, write the CHANGELOG entry and set the cover Revision.
- [ ] **Step 2:** The gallery holds no click plan page (`demo-*` folders keep `demo.json`, `film.json`, the video and a
  README). Its films came from takes that settled, so nothing is rebuilt and no `SOURCE_DATE_EPOCH` is needed. Fix only any
  README command line that this plan changed.
- [ ] **Step 3: Run the CI set locally**, one command per call:
  - `node plugins/portable-artifacts/bin/sync-shared.mjs --check`;
  - `node --test "plugins/portable-artifacts/shared/test/*.test.mjs"`;
  - the bin tests;
  - `python3 -m pytest tests/pytest`;
  - `claude plugin validate .` and `claude plugin validate plugins/portable-artifacts`;
  - make-demo's full suite: `npm --prefix plugins/portable-artifacts/skills/make-demo test`, only with no other headless
    browser live.
  Expected: all green.
- [ ] **Step 4: Commit.** `docs: portable-artifacts 2.6.0 notes, make-demo docs and rebuilt walkthrough plan`.
- [ ] **Step 5: Reviews.**
  - Run the phase-gate review on `git diff origin/main...HEAD`: the reviewer at the reviewer tier, report only.
  - Fix CRITICAL and HIGH with a regression test each.
  - Then push, open the PR (body: symptom, root cause, fix and test lines per change, ahead/behind,
    test plan with TODOs, the Claude Code trailer), load `branch-test-checklist` and offer the extras in one question.
- [ ] **Step 6:** Hand the owner the merge line `gh pr merge <N> --squash --admin` once `gh pr checks <N>` is green, plus the
  manual checks: `from-chrome` against their real Chrome, and one real site with a looping background.
