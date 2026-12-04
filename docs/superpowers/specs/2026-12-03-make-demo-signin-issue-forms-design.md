# make-demo sign-in fixes and issue-form picker (issues #21, #22) — design

Status: proposed 2026-12-03. Release: portable-artifacts 2.6.1 (patch), one branch `fix/make-demo-signin-issue-forms`, one PR.

## Intent

Two owner-filed issues against 2.6.0:

- **#21** `session.mjs from-chrome` fails on a managed macOS host with a message that points at the wrong cause, and saves an
  expired sign-in as a success, so the failure only shows up later in scout.
- **#22** The repo's bug and feature issue forms have no `make-demo` option.

Goal: each failure says what actually went wrong, and a session that is not signed in is never reported as saved. Keep
make-demo simple: guard these two failures, no wider hardening.

## Non-goals

- No change to how Chrome is attached (CDP, loopback only, Chrome's Allow dialog) or what is copied (cookies and localStorage
  of the listed origins).
- No change to `--endpoint` semantics (a bare port still means `http://127.0.0.1:<port>`).
- No probing of guessed ports by the script.
- The EPERM cause is not investigated further: reported on one managed macOS host, not reproduced.

## Approaches considered

**Bug 1 (unreadable `DevToolsActivePort`)**

1. *Message only*: tell "unreadable" from "missing" and print a fix-it message. Safe, one extra step for the user.
2. *Auto-try 9222*: the script connects to `ws://127.0.0.1:9222/devtools/browser` on its own. Fewer steps; but 9222 can be a
   different Chromium started with `--remote-debugging-port`, which shows no Allow dialog, so cookies could come from the
   wrong profile.
3. *Agent confirms the port* (picked): the script stops with a message naming the problem; signin.md tells the agent to ask
   the user for the port shown at `chrome://inspect/#remote-debugging`, offering 9222 as the default, and rerun with
   `--endpoint`. The owner asked for "try 9222, or ask to confirm the port, or ask for the port"; the scripts are
   non-interactive, so the agent asks. The user's confirmation plus Chrome's Allow dialog stay the gate.

**Bug 2 (expired sign-in saved)**

1. *Narrow `hasSignIn`* (host-only or httpOnly cookies): cheap, but SSO cookies often sit on the parent domain, and it can
   still pass a pre-sign-in cookie. Rejected as the fix.
2. *Check visit* (picked): after the state is read, open the start address once in the bundled headless browser with the
   copied state, through scout's own `visitPage` (GET only, same origin, signed-in masking), and decide from its result.

## Design

### Bug 1 — `scripts/lib/chrome-attach.mjs`, `scripts/session.mjs`

- `readActivePort(dir, { readFile })` tells `ENOENT` apart from `EPERM`/`EACCES`. Missing file: as today (`null`, then
  `CHROME_NOT_OPEN`). Unreadable file: a distinct result that `endpointOf` passes up.
- New fixed message `CHROME_PORT_UNREADABLE`, printed instead of `CHROME_NOT_OPEN`, exit 1, nothing saved:
  "Chrome's DevToolsActivePort exists but this process cannot read it; ask for the port shown at
  chrome://inspect/#remote-debugging (usually 9222), then run this again with
  --endpoint ws://127.0.0.1:<port>/devtools/browser". The message uses the `ws://…/devtools/browser` form, the one the
  reporter proved works with the toggle.
- Other read errors keep today's behaviour.

### Bug 2 — the check visit (`from-chrome` and `login`)

- After Chrome is disconnected (from-chrome) or the login window has closed (login), and only when `hasSignIn` passed
  (kept as the cheap first filter): launch the bundled headless browser, call
  `visitPage(browser, { url, origins, state, signedIn: true, id: 'start', viewport })`, close the browser.
- A pure function maps the result to one of three outcomes:

  | `visitPage` result | Outcome |
  |---|---|
  | `ok: true` | save |
  | wall `not signed in` (sign-in form, or redirect to a sign-in path) | refuse: `NothingSaved('not signed in to <origins> …')`; an existing session of that name is untouched |
  | wall `left to <origin>` (an expired SSO bouncing to its identity provider) | refuse: `NothingSaved` saying the page went to `<origin>`, likely a sign-in |
  | anything else (did not load, status 4xx, bot wall, could not be read) | save, and print `saved, but could not confirm the sign-in: <wall kind>` |

- **Both commands skip the check when the address is itself a sign-in path** (the same pattern `wall.mjs` uses for
  sign-in redirects, exported as a helper): the check would land on the sign-in page by design. It then behaves as today.
  (Owner approved the skip for login; extended to from-chrome at plan time, since the same reason holds and the existing
  from-chrome tests start at `/login/`.)
- from-chrome: the existing `liveBrowsers` check already runs before anything starts; the check visit is the only headless
  browser of the command and starts after Chrome is disconnected.
- login: the check runs in a headless browser launched after the visible one closes, so no second window flashes.
- Nothing from the page is printed: only the wall kind (signed-in masking), as scout does.

### Bug 22 — `.github/ISSUE_TEMPLATE/`

- Add `make-demo` to the Skill dropdown of `bug_report.yml` and `feature_request.yml`.
- Replace the version placeholder `2.1.0` with one that does not go stale (`x.y.z`).
- New pytest: each folder under `plugins/portable-artifacts/skills/` appears in both dropdowns.
- `shared/README.md` "Adding a sibling skill": one line naming both issue forms.

### Docs to change

`references/signin.md` (§2 `--endpoint` and the unreadable-port message; §2 and §3 the check visit, replacing "a cookie the
page set before they signed in still counts"; "What `from-chrome` reads": the Chrome tab still sends nothing to the site,
the check visit sends one guarded GET from the bundled browser), SKILL.md step 3 and line 110, `references/limits.md`,
`CHANGELOG.md`, and the release surfaces AGENTS.md lists (plugin.json 2.6.1, site Revision, install sheet, README
"Current release").

## Tests (written first, each failing before its fix)

- `readActivePort`: injected `readFile` throwing `ENOENT` gives `null`; throwing `EPERM` gives the unreadable result;
  `session.mjs from-chrome` prints `CHROME_PORT_UNREADABLE`, not `CHROME_NOT_OPEN`.
- The outcome mapping: one case per table row.
- Browser test against a local fixture: without the session cookie the start page redirects to `/login` → from-chrome and
  login save nothing and exit 1; with it → saved.
- login with a sign-in-path address: check skipped.
- pytest for the issue forms.

## Left to the builder

Names of the new exports, the exact wording of the warning line, the fixture's shape, and where the outcome mapping lives
(`session-store.mjs` or a small new lib file).

## Constraints

- No employer name, internal hostname, cookie value or user name in code, tests, fixtures, CHANGELOG or commits.
- Security-lens review before push (session and cookie code).
- One headless browser at a time for local test runs.
