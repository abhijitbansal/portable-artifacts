# make-demo sign-in fixes and issue-form picker — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix issue #21 (from-chrome: misleading message for an unreadable port file; expired sign-in saved as success) and issue #22 (make-demo missing from the issue forms), released as portable-artifacts 2.6.1.

**Architecture:** `chrome-attach.mjs` throws a new `PortFileUnreadable` for EPERM/EACCES, and `session.mjs` prints a fixed hint for it. A new `scripts/lib/signin-check.mjs` opens the start address once in the bundled headless browser through scout's own `visitPage`, and maps the result to save, refuse or warn. Both `from-chrome` and `login` call it after the state is read. The issue forms get `make-demo`, and a pytest pins the forms to `skills/`.

**Tech Stack:** Node 20+ ESM, `node:test`, Playwright (bundled Chromium), pytest.

**Spec:** `docs/superpowers/specs/2026-12-03-make-demo-signin-issue-forms-design.md`

## Global Constraints

- make-demo root: `plugins/portable-artifacts/skills/make-demo/` (below, paths starting `scripts/`, `test/` and `references/` are relative to it).
- No employer name, internal hostname, real cookie value or person's name in code, tests, fixtures, CHANGELOG or commits.
- Every printed text from these paths is fixed text plus origins, counts and wall kinds. Never page text and never a cookie or storage value.
- Keep make-demo simple: guard the two reported failures only, with no further hardening.
- One headless browser at a time: run `pgrep -fl chrome-headless-shell` before a browser test, and run browser tests with `--test-concurrency=1`.
- `--endpoint` semantics are unchanged. The script never probes a guessed port.
- Commit trailer, exactly: `Co-Authored-By: Claude <noreply@anthropic.com>`.

## Review Focus

1. **Start address is itself a sign-in page** (`/login/`, `/sso/...`, `/auth/...`). The check must be skipped for both commands, or the save is refused by design. Owner: Task 3 (`shouldCheck`) and Task 4 (from-chrome on `/login/` still saves; the existing first test covers it).
2. **SSO bounce to another origin** with an expired session. Expected result: refused with the other origin named, not "did not load". Owner: Task 4 (the `/scout/bounce` test is rewritten to assert this).
3. **The check visit cannot reach the host** (an unresolvable `.test` host in the bundled browser, offline, a 5xx). Expected result: saved, plus one warning line, exit 0. Owner: Task 4 (the `token.test` test asserts the warning line).
4. **A headless browser is already running when `login` finishes.** Expected result: no second launch; saved with the warning `a headless browser is running`. Owner: Task 4 (`checkAfterLogin` test with an injected `liveBrowsers`).
5. **The port file is unreadable through the real command path** (not only the unit). Expected result: the new text, not `CHROME_NOT_OPEN`, exit 1. Owner: Task 2 (command test with a chmod-000 file; skipped on win32 or as root).

---

### Task 1: Issue forms list every skill (issue #22)

**Files:**
- Modify: `.github/ISSUE_TEMPLATE/bug_report.yml:9,18`, `.github/ISSUE_TEMPLATE/feature_request.yml:9`
- Modify: `plugins/portable-artifacts/shared/README.md:64` (step 4 of "Adding a sibling skill")
- Test: `tests/pytest/test_issue_forms.py` (new)

- [ ] **Step 1: Write the failing test.** `test_issue_form_skill_dropdowns_list_every_skill`: for each of the two forms, read the single-line `options: [...]` under `id: skill` with a regex (no PyYAML in CI) and assert `set(os.listdir(skills dir, folders starting "make-")) <= options`. `test_bug_form_version_placeholder_is_not_a_release`: assert the version placeholder does not match `^\d+\.\d+\.\d+$`.
- [ ] **Step 2: Run** `python3 -m pytest tests/pytest/test_issue_forms.py -q`. Expected: 2 failed (make-demo missing; placeholder `2.1.0`).
- [ ] **Step 3: Implement.** Insert `make-demo` after `make-dashboard` in both option lists. Set the placeholder to `"x.y.z"`. Add the two form paths to the hard-coded list in step 4 of the README.
- [ ] **Step 4: Run** the same command. Expected: 2 passed. Then run `python3 -m pytest tests/pytest -q`: all pass.
- [ ] **Step 5: Commit** `fix: issue forms list make-demo, version placeholder cannot go stale (#22)`.

### Task 2: An unreadable DevToolsActivePort gets its own message (issue #21, bug 1)

**Files:**
- Modify: `scripts/lib/chrome-attach.mjs:9-58`, `scripts/session.mjs:64-75`
- Modify: `references/signin.md` §2, `SKILL.md` step 3 (line 69), `references/limits.md:65`
- Test: `test/chrome-attach.test.mjs`, `test/chrome-attach-browser.test.mjs`

**Interfaces:**
- Produces: `export const CHROME_PORT_UNREADABLE` (string), `export class PortFileUnreadable extends Error` (message = `CHROME_PORT_UNREADABLE`, name `'PortFileUnreadable'`). `readActivePort(dir, { readFile })` throws `PortFileUnreadable` when `readFile` throws with `code` `EPERM` or `EACCES`. Otherwise it is unchanged (`null` for ENOENT and anything else). `endpointOf` lets it propagate.

- [ ] **Step 1: Write the failing tests** in `test/chrome-attach.test.mjs`:
  - `readActivePort: a file that cannot be read (EPERM, EACCES) throws PortFileUnreadable; a missing one is null`. Inject `readFile` stubs that throw `Object.assign(new Error('x'), { code })` for `EPERM`, `EACCES` and `ENOENT`. Assert the throws with `instanceof PortFileUnreadable`, and that `ENOENT` returns `null`.
  - Extend `the fixed texts are the ones the spec gives`. `CHROME_PORT_UNREADABLE` must equal exactly:
    `Chrome's DevToolsActivePort file exists but this program may not read it (a macOS privacy or security setting?): ask the user for the port shown at chrome://inspect/#remote-debugging (usually 9222), then run this again with --endpoint ws://127.0.0.1:<port>/devtools/browser`
  - In `test/chrome-attach-browser.test.mjs`, `from-chrome with a DevToolsActivePort it may not read prints the unreadable text, not the Chrome-not-open text, and exits 1`:
    - Use a temp HOME. Write `DevToolsActivePort` into `chromeUserDataDir({ homedir: home })`, then `chmod 0o000`.
    - Run without `--endpoint`.
    - Assert status 1, that stdout includes `CHROME_PORT_UNREADABLE`, and that it does not include `CHROME_NOT_OPEN`.
    - `{ skip: process.platform === 'win32' || process.getuid?.() === 0 }`.
- [ ] **Step 2: Run** `node --test test/chrome-attach.test.mjs` from the make-demo root. Expected: FAIL (no export). Browser file: after `pgrep -fl chrome-headless-shell` shows nothing, run `node --test --test-concurrency=1 test/chrome-attach-browser.test.mjs`. Expected: the new test fails.
- [ ] **Step 3: Implement.** Add the export and class in `chrome-attach.mjs`, and narrow the `catch` in `readActivePort`. In `session.mjs fromChrome`, wrap the `endpointOf` call: on `PortFileUnreadable`, `say(attach.CHROME_PORT_UNREADABLE)`, set `process.exitCode = 1`, and return.
- [ ] **Step 4: Docs.**
  - `signin.md` §2: add a bullet. If the command prints the DevToolsActivePort text, ask the user for the port shown at `chrome://inspect/#remote-debugging`, offering 9222 as the default, and rerun with `--endpoint ws://127.0.0.1:<port>/devtools/browser`. Note that this was reported from an agent host on a managed Mac.
  - `SKILL.md` step 3: add one clause, "`--endpoint` when from-chrome says it cannot read Chrome's port file (signin.md)".
  - `limits.md`: one sentence beside the existing `--endpoint` mention.
- [ ] **Step 5: Run** both test files. Expected: all pass.
- [ ] **Step 6:** Leave the changes uncommitted. The orchestrator commits `fix(make-demo): from-chrome names an unreadable DevToolsActivePort and the --endpoint fix (#21)`.

### Task 3: The sign-in check (issue #21, bug 2, logic)

**Files:**
- Create: `scripts/lib/signin-check.mjs`
- Modify: `scripts/lib/wall.mjs` (export `isSignInPath`)
- Test: `test/signin-check.test.mjs` (new), `test/wall.test.mjs`

**Interfaces:**
- Consumes: `visitPage(browser, { url, origins, viewport, state, signedIn, id, mask })` from `scripts/lib/scout-page.mjs`, which returns `{ ok: true, … }` or `{ ok: false, wall }`. `DEFAULT_VIEWPORT` is a private `{ width: 1280, height: 720 }` in `scout-run.mjs:24` (and again in `take-run.mjs:52`); declare the same constant in `signin-check.mjs`, without exporting or refactoring the others.
- Produces:
  - `wall.mjs`: `export function isSignInPath(url: string): boolean`. True when `new URL(url).pathname` matches the existing `SIGN_IN_PATH`.
  - `signin-check.mjs`:
    - `export function shouldCheck(url: string): boolean` returns `!isSignInPath(url)`.
    - `export function signInOutcome(result): { action: 'save' } | { action: 'refuse', reason: 'not signed in' | 'left', to?: string } | { action: 'warn', kind: string }`.
      - `ok: true` gives save.
      - wall `'not signed in'` gives refuse `'not signed in'`.
      - A wall starting `left to ` gives refuse `'left'`, with `to` = the rest of the wall (an origin).
      - Any other wall gives warn, with `kind` = `wallKind(wall)`.
    - `export async function checkSignIn({ browser, url, origins, state, viewport = DEFAULT_VIEWPORT, visit = visitPage })` returns `signInOutcome(await visit(browser, { url, origins, viewport, state, signedIn: true, id: 'start', mask: [] }))`.
    - `export const unconfirmedLine = (kind) => \`saved, but could not confirm the sign-in: ${kind}\``.

- [ ] **Step 1: Write the failing tests.**
  - `wall.test.mjs`: `isSignInPath is true for /login/, /sign-in, /sso/x and /auth?next=/, false for /plain/ and /login-help`. Check `/login-help` against the regex: it must be false, because `SIGN_IN_PATH` requires `/`, end or `?` after the word.
  - `signin-check.test.mjs`:
    - `signInOutcome maps each visitPage result`, one assertion per row. `{ok:true}` gives save. `not signed in` gives refuse. `left to https://idp.test:9` gives refuse with `to: 'https://idp.test:9'`. `did not load (net::ERR_NAME_NOT_RESOLVED)` gives warn `did not load`. `status 503` gives warn `status 503`.
    - `checkSignIn visits once, signed in, with the copied state`: inject `visit` and assert it is called once with `signedIn: true`, `state` passed through, and the default viewport.
    - `shouldCheck is false for a sign-in address`.
- [ ] **Step 2: Run** `node --test test/wall.test.mjs test/signin-check.test.mjs`. Expected: FAIL (missing exports or module).
- [ ] **Step 3: Implement** both files to the interfaces above.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5:** Leave uncommitted. The orchestrator commits `feat(make-demo): sign-in check maps a scout visit to save, refuse or warn (#21)`.

### Task 4: from-chrome and login run the check (issue #21, bug 2, wiring)

**Files:**
- Modify: `scripts/session.mjs` (`login`, `fromChrome`)
- Modify: `test/fixtures/sites/server.mjs` (one route)
- Modify: `references/signin.md` §2, §3 and "What `from-chrome` reads"; `SKILL.md:110`; `references/limits.md:65`
- Test: `test/chrome-attach-browser.test.mjs`, `test/session-browser.test.mjs`

**Interfaces:**
- Consumes: Task 3's `shouldCheck`, `checkSignIn` and `unconfirmedLine`; `launchBrowser` and `liveBrowsers` from `scripts/lib/browser.mjs`.
- Produces, in `signin-check.mjs`: `export async function verifyBeforeSave({ url, origins, state, refuse, launch = launchBrowser, live = liveBrowsers, check = checkSignIn }): Promise<string | null>`. This is the one wiring both commands call.
  - It returns `null` when the save may go ahead silently, and a warning line when the save goes ahead with a warning.
  - It throws `new NothingSaved(refuse(outcome))` on refuse.
  - When `!shouldCheck(url)` it returns `null` without launching.
  - When `live().length > 0` it returns `unconfirmedLine('a headless browser is running')`.
  - Otherwise it launches, checks, and always closes the browser.
- Refusal texts (fixed; `NothingSaved` appends `; nothing saved`):
  - from-chrome, not signed in: the existing `not signed in to ${origins.join(', ')} in Chrome? sign in there, then run this again`.
  - from-chrome, left: `the start page went to ${to}, likely a sign-in there: sign in to the site in Chrome, then run this again`.
  - login, not signed in: `the start page still asks for a sign-in at ${origins.join(', ')}: sign in before closing the window, then run this again`.
  - login, left: `the start page went to ${to}, likely a sign-in there: sign in before closing the window, then run this again`.

- [ ] **Step 1: Write and adapt the failing tests** (the fixture site's `world.signedIn` and `hasSession` already guard `/login/home`).
  - New, `chrome-attach-browser.test.mjs`: `from-chrome with only a stray cookie (no session) refuses: the start page asks for a sign-in`.
    - Clear cookies, then `context.addCookies([{ name: 'analytics', value: 'a1', domain: '127.0.0.1', path: '/' }])` (match how `sites.origin`'s host is written).
    - Run `from-chrome ${sites.origin}/login/home`.
    - Assert status 1, stderr matches `/not signed in to .* in Chrome\? .*nothing saved/`, and no session file.
  - New: `from-chrome with the session saves after the check visit`. Sign in via the form as in the first test, run on `/login/home`, assert status 0 and `saved session`.
  - Rewrite `…redirect it to another origin, and never asks the site` (the `/scout/bounce` test) as `from-chrome refuses when the start page goes to another origin (an SSO bounce), and the Chrome tab never asks the site`:
    - Assert status 1, and that stderr includes `the start page went to ${sites.otherOrigin}` and `nothing saved`.
    - Assert `r.opened === 1`.
    - Assert no request in `sites.requests()` went to `otherOrigin` (the guard refused the move).
  - Adapt `…no request to either site` (two origins): the only requests now come from the check visit. Assert that none is for `/foreign/` or on `otherOrigin`, and that `/plain/` was requested at most once. Rename the test to say "the Chrome tab sends nothing".
  - Adapt `from-chrome with storage and no cookie saves it` (`token.test` does not resolve in the bundled browser): additionally assert `stdout` matches `/^saved, but could not confirm the sign-in: did not load/m`.
  - New, `session-browser.test.mjs`:
    - `verifyBeforeSave refuses a state with no session at /login/home, accepts the signed-in state, and skips a sign-in address`. Use real `checkSignIn` with the file's one browser: pass `launch: async () => browser`, and a `close` that does not close the shared browser (wrap it as `{ ...browser, close: async () => {} }`, or add a `keepOpen` seam; the builder picks).
    - `verifyBeforeSave with a live headless browser returns the warning and launches nothing`. Inject `live: () => ['4242 chrome-headless-shell']` and a `launch` that throws if called.
- [ ] **Step 2: Run**, after `pgrep -fl chrome-headless-shell` shows nothing: `node --test --test-concurrency=1 test/chrome-attach-browser.test.mjs test/session-browser.test.mjs`. Expected: the new and adapted tests fail.
- [ ] **Step 3: Implement `verifyBeforeSave`, and call it from both commands.**
  - `fromChrome`: after `importFromChrome` and the `hasSignIn` check, before `saveSession`. Print the returned line after `savedLine`.
  - `login`: after `store.login` returns. The headed browser is closed first, so restructure: read the state, close the visible browser, verify, save. Print the returned line after `savedLine`.
- [ ] **Step 4: Run** the same command. Expected: all pass. Then run the whole unit set: `node --test test/session-store.test.mjs test/chrome-attach.test.mjs test/signin-check.test.mjs test/wall.test.mjs`.
- [ ] **Step 5: Docs.**
  - `signin.md`:
    - §2 and §3: after copying, the command opens the start page once in the bundled browser (read-only, as scout does). It refuses when the page asks for a sign-in or goes to another origin, and saves with a warning when it cannot tell. The check is skipped when the address is itself a sign-in page.
    - Remove "a cookie the page set before they signed in still counts as a sign-in".
    - "What `from-chrome` reads": keep the Chrome-tab sentence, and add that the check visit sends GET requests to the listed origins from the bundled browser, with scout's guards.
  - `SKILL.md:110`: one clause on the check visit.
  - `limits.md:65`: the same.
- [ ] **Step 6:** Leave uncommitted. The orchestrator commits `fix(make-demo): from-chrome and login refuse a session that is not signed in (#21)`.

### Task 5: Release 2.6.1, review, PR

**Files:** `plugins/portable-artifacts/.claude-plugin/plugin.json`, `plugins/portable-artifacts/CHANGELOG.md`, `docs/index.html` (Revision, install sheet `data-release`, both `<b>x.y.z</b>`, summary), `plugins/portable-artifacts/README.md` ("Current release"), `USAGE.md` if it describes from-chrome.

- [ ] **Step 1:** Bump to `2.6.1`. Add a CHANGELOG heading `## [2.6.1] - 2026-12-03`: behaviour changes first (the check visit, the unreadable port message), then the issue forms. Set the site and README versions.
- [ ] **Step 2: Run** `python3 -m pytest tests/pytest -q`, `node plugins/portable-artifacts/bin/sync-shared.mjs --check`, and `node --test "test/*.test.mjs"` in `plugins/portable-artifacts/bin` (after `npm ci` in `skills/make-motion`). Run `claude plugin validate .` and `claude plugin validate plugins/portable-artifacts`. Expected: all green.
- [ ] **Step 3:** Commit `chore: portable-artifacts 2.6.1`.
- [ ] **Step 4:** Reviewer at reviewer tier with the security lens (session, cookie and file-system code) on `git diff origin/main...HEAD`. Fix CRITICAL and HIGH findings with a regression test.
- [ ] **Step 5:** Push with `-u`, and open the PR with the bug-fix four-line opening, `Fixes #21` and `Fixes #22`.
