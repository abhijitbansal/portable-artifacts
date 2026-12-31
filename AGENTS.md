# AGENTS.md — portable-artifacts conventions

The engineering guide for **portable-artifacts**, for human contributors and AI coding agents (Claude Code, Cursor,
Codex, …); [`CLAUDE.md`](./CLAUDE.md) imports it (`@AGENTS.md`).

---

## Repo shape (what agents touch)

- **The plugin** lives at `plugins/portable-artifacts/` (skills, shared code, installer, agent file, eval harness). The
  marketplace file `.claude-plugin/marketplace.json` lists it as `portable-artifacts@portable-artifacts`. Existing users
  of the old claude-skills marketplace keep `portable-artifacts@claude-skills`, which resolves to this repo.
- **Tests.** Node tests sit beside the code: `plugins/portable-artifacts/shared/test/`, `tools/test/`,
  `skills/<skill>/test/` and `eval/test/`. Python tests that check the site page and the CI workflow sit in
  `tests/pytest/`. Each skill is a self-contained Node package with its own lockfile: run `npm ci --ignore-scripts` in the
  skill folder before its tests.
- **CI** (`.github/workflows/test.yml`) runs on every PR, the per-skill browser suites included. `webgl-spike-macos` runs
  by hand only. Every action is pinned to a commit SHA with the version in a comment.
  `smokejumper.yml` crawls the site in a browser on a PR that touches `docs/` and comments what it finds; it only reports
  (`smokejumper.config.yaml`).
- **Site.** `docs/` is the Pages root, hand-written static files with no build step: `index.html`, and `gallery.html`, the
  register of every output with its spec. `docs/assets/pa.css` and `pa.js` are the only stylesheet and script.
  `docs/media/` holds the muted plate loops (under 2 MB each), posters and thumbnails. `docs/404.html` sends links to the
  old gallery folder to the new site; the `LEGACY` table in `pa.js` redirects old one-page anchors. The design system is
  in `.agents/context/DESIGN.md`, product truth in `.agents/context/PRODUCT.md`.
- **`docs/superpowers/`** keeps design specs and plans. They quote old commands on purpose, so leave their text as
  written. The one exception: write machine paths as `<repo>` and `<scratchpad>`, never a real home folder (the folder is
  public).
- **Gallery repository.** The outputs and their specs live in `abhijitbansal/portable-artifacts-gallery`, one folder per
  output, served at `https://abhijitbansal.github.io/portable-artifacts-gallery/` from its `main` branch.
  - Never commit a gallery output or a full film here: the Claude plugin directory refuses a repository over 50 MiB as
    GitHub archives it.
  - Clone it beside this repo (or set `PA_GALLERY_DIR`): `tests/pytest` reads it and skips those tests without it. In CI
    the `checks` and make-dashboard jobs check it out and fail without it.
  - Push the gallery first, then the PR here.
  - Its `source.zip` files come from `scripts/build_dashboard_gallery.py --out <gallery checkout>`.
- **Copy-button contract.** On `docs/index.html`, a command block (`.code.cmds`) holds one
  `<div class="cl"><code class="ct">cmd</code><button class="copy" data-copy="cmd">copy</button></div>` per command: one
  button per command, never one button for several. A trailing `# comment` may stay in the visible `<code class="ct">`
  text but must never appear in `data-copy`. Full multi-line code samples keep a single copy-all button wrapped in
  `.code-body`.

---

## Agent behavior

- **Think before coding.** State assumptions; if several readings exist, present them; if something is unclear, stop
  and ask.
- **Simplicity first.** The minimum code that solves the problem. No speculative features, flags or abstractions.
- **Surgical changes.** Touch only what the task requires: don't reformat or "clean up" adjacent skill prose. Remove
  helpers or imports your change orphans; only flag pre-existing dead code.
- **Goal-driven execution.** Turn the task into a check that fails first (a failing test for a bug), make it pass, then
  run the suite. For multi-step work, state a short plan with a verify step each.
- **Cheapest models.** Never give the cheapest model a code or skill change: it does not write or edit code or tests,
  draft skill content, or edit a `SKILL.md` body or a plugin manifest. Use it for searches, inventories, file moves and
  summaries. This is about dispatching subagents; it is never a reason for the current session to refuse work because of
  its own model.
- **Scratch files.** Write scratch under `.scratch/`. A subagent never runs `rm`: it leaves its scratch in place and
  lists it in its report, because a safety hook can hold the command where nobody can answer. In a guarded worktree, run
  one plain command per call, and `npm --prefix <absolute dir> …` instead of `cd … &&`.
- **Close what you start.** Stop an agent or teammate (`TaskStop`) once its result is read and no follow-up is planned.
- **One headless browser at a time.** Many short-lived headless launches have wedged a Mac. Run
  `pgrep -fl chrome-headless-shell` before a browser-heavy run (Playwright suites, gallery rebuilds, screenshot loops)
  and wait if one is live. CI runs the per-skill browser suites; run one locally only when you must, with
  `--test-concurrency=1`.

---

## Before you push

Run what CI runs for the area you touched:

- `node plugins/portable-artifacts/tools/sync-shared.mjs --check`
- `node --test "plugins/portable-artifacts/shared/test/*.test.mjs"`
- The tools tests, from `plugins/portable-artifacts/tools`: `node --test "test/*.test.mjs"`. They need
  `npm ci --ignore-scripts` in `skills/make-motion`.
- `python3 -m pytest tests/pytest`
- `shellcheck scripts/*.sh` if you changed a script.
- The eval tests, from `plugins/portable-artifacts/eval`, if you changed the harness: `node --test "test/**/*.test.mjs"`.
- The tests of the skill you changed (`npm ci --ignore-scripts` in its folder first). Browser suites: see "One headless
  browser at a time" above. Some make-scene, make-explainer and eval tests skip when a sibling skill is not installed.

---

## Branch & commit workflow

Multiple contributors; **PR + CI is the gate**. Work batches onto a feature branch, opens a PR, and merges once CI is
green and review passes.

- **Branch first — never commit work directly to `main`.** One integration branch and one PR per plan, wave or topic
  (`feat/<slug>`, `fix/<slug>`, `docs/<slug>`, `chore/<slug>`); the phases are commits on it (`fix(phaseN):` for
  follow-ups). Default to the session's current branch. On `main`, branch off and say so in one line, without asking.
  - A second branch only when the owner asks. Follow-ups go on the existing branch and PR; fold sibling PRs into it and
    close them.
  - Stack branches only when the owner picks that.
  - In a session worktree, rename a `worktree-*` branch to the prefix above before the first commit.
- **No finishing menu.** When `superpowers:finishing-a-development-branch` asks how to integrate and the plan names a
  PR, push the branch and open the PR; skip the merge/PR/keep menu.
- **Reviewing or testing a PR: work on that PR's own branch.** Check it out (`gh pr checkout <n>`, or fetch
  `pull/<n>/head` and switch to it), test there, and put follow-up commits (learnings, fixes) on the same branch so
  they ship with the PR.
  - Push author rework to the original PR branch, not a new branch unless asked. Open a superseding PR only when that
    branch cannot be pushed, and say why in the new PR.
  - In a session worktree, push with `git push origin HEAD:<pr-branch>`.
  - Contributor's PR: reproduce each claimed bug with a failing test before you fix it, then leave one PR comment naming
    the fix commit sha and what it changed.
  - When several contributor PRs overlap, merge the oldest first and rebase the rest before re-review.
  - Close a contributor's duplicate PR with a comment that points at the surviving one; never merge it.
- **Commits are task-level and atomic:** conventional format (`feat`/`fix`/`refactor`/`docs`/`test`/`chore`), one
  logical change, each leaving the tree green. Prefer several focused commits over one sprawling commit; never bundle
  unrelated edits.
- **Standing authorization to commit and push** at natural boundaries, no per-commit confirmation. Still pause and
  confirm before a **force-push**, a history rewrite of shared history, or pushing directly to a protected branch.
- **Subagents** do not commit by default. One commits only when its dispatch prompt authorises it, and only on green;
  otherwise the orchestrating session commits.
- **Push feature branches** with `-u` once a unit of work is complete and has had the pre-push review (gates below),
  then open a PR.
  - PR body: analyze the full commit history (`git fetch origin`, then `git diff origin/main...HEAD`), draft a
    comprehensive summary, include a test plan.
  - A bug-fix PR body opens with four lines: the symptom, the root cause, the fix, and the test that failed before it.
- **Pre-review gates, in order:** relevant tests green locally → a fresh-context reviewer (`/code-review` on the diff;
  in other tools, a new session that has not seen the work)
  **before the first push** → CI green on the PR → merge (see Merging) with no CRITICAL/HIGH unfixed. Each code fix ships
  with a regression test that failed first (docs and prose fixes are exempt). MEDIUM/LOW may defer as follow-up
  commits.
- **Merging.** `main` needs the owner's approval, so the owner merges with one plain command:
  `gh pr merge <N> --squash --admin`. An agent confirms CI is green (`gh pr checks <N>`), then ends its report with that
  line, ready to paste. It runs the merge itself only when the owner asks for it in that turn, and then as the single
  plain command, never inside a pipe, `&&` chain or `$(…)`.
  - Before merging a parent PR with `--delete-branch`, retarget each open child PR (`gh pr edit <child> --base main`):
    deleting the parent's branch closes the child, and a closed PR's base cannot be changed.
- **After the merge, verify the deploy.** A merge that touches `docs/**` triggers `pages.yml`. Run
  `gh run list --workflow pages.yml --limit 3`; poll until it is green, then fetch the live page and look for a marker
  from the change before saying it is deployed.
- **Site changes** must keep the copy-button contract above. Verify the rendered page before committing when the change
  is visual: serve `docs/` with `python3 -m http.server --directory docs <free port>`, then navigate, inspect the DOM and
  screenshot (Chrome MCP).
- **Test installs in a temp dir.** Run an installer (`plugins/portable-artifacts/tools/install.mjs`, `npx skills add`)
  against a temporary directory or a fake `HOME`, never the repo checkout: a project-scope install leaves `.agents/`,
  `.claude/skills/` and `skills-lock.json` that shadow the plugin's skills for every later session here.

---

## Shipping a portable-artifacts change

Before the PR for any change under `plugins/portable-artifacts/`. These are the steps no test already enforces; the
install-command guard (`tools/test/install-commands.test.mjs`), the dependency-pin guard and the page test
(`tests/pytest/test_portable_artifacts_page.py`) cover the rest.

- **Version.** A PR that touches `plugins/<name>/**` bumps the `version` in that plugin's `.claude-plugin/plugin.json`,
  with one `plugins/portable-artifacts/CHANGELOG.md` heading: one bump per PR (per merged release, not per commit). `marketplace.json` carries no
  per-plugin version. CI's `plugin-version-guard` fails a PR without the bump. A change that ships nothing to users puts
  `[skip-plugin-bump]` in a commit message, which skips the check for the whole PR.
- **Release notes.** Write the new `CHANGELOG.md` heading as user-facing release notes with behaviour changes first.
  Then update:
  - `docs/index.html`: the cover's Revision; on the install sheet at the top, `data-release`, both `<b>x.y.z</b>` labels
    and the one-line summary of the release (from the new `CHANGELOG.md` heading).
  - The plugin `README.md`: `Current release:` under "Quick install", then the rest of it, and `USAGE.md`.

  The page test pins every one of those version numbers to `plugin.json`. The summary line is not tested.
- **Shared code.** Edit it in `plugins/portable-artifacts/shared/` only, then run
  `node plugins/portable-artifacts/tools/sync-shared.mjs`, then `--check`. Never hand-edit the per-skill `shared/` copies.
- **Goldens** change only for an intended visual change, stated in the commit. Never regenerate one to clear a red test.
- **Gallery.** Rebuild each page in the gallery repository that the change affects, from its source spec.
  - Set `SOURCE_DATE_EPOCH` so the stamped date is stable, and record the value in the PR body.
  - Run `check.mjs` on each rebuilt page, one at a time (one browser at a time), and open the `--shots` PNGs.
  - Hero images and clips come from real files in the gallery, never mock-ups.
  - A new output gets a `reg-item` in `docs/gallery.html` (and the plate count in its header) and a copy of its thumbnail
    in `docs/media/thumbs/`. Copy a rebuilt page's thumbnail again (a test compares them).
  - Home-page plates pin real spec excerpts, `x.y KB` sizes and detail-tag coordinates. After rebuilding a plate's
    output, recheck them: the page test checks sizes and tag pairs, not tag positions or spec excerpts.
- **A new skill** also needs its `test.yml` matrix row and `npm ci` loop entry, its doctor requirements, and an icon in
  `shared/icons.mjs`; the full list is "Adding a sibling skill" in `plugins/portable-artifacts/shared/README.md`.
- **A release showcase** (feature clips, a promo, an explainer with the clips embedded, a guide): before you make one,
  read ["Release showcase"](./CONTRIBUTING.md#release-showcase) and follow its order. Render clips one at a time. Before
  voiceover, run `doctor --for voiceover` and ask once if something must be installed.

---

## On-demand dependencies and pins

Before you add or bump an on-demand dependency, change an install command or pin, or ship a security pin, read
["On-demand dependencies"](./CONTRIBUTING.md#on-demand-dependencies).

- make-motion's on-demand installs are `npm ci --ignore-scripts --prefix <skill>/optional/<name>`, from a committed
  lockfile in that folder. The skill's own `npm audit` cannot see them: audit them with `scripts/audit-on-demand-deps.sh`.
- Fix transitive advisories with exact-version `overrides` in that folder's `package.json`, not by waiting on upstream.
- Keep `--ignore-scripts` on the install while any package in its lockfile has an install script.
- Changing an install command or pin is a cross-surface edit: grep the old form across the whole plugin before you push.
- A pin that fixes a vulnerability must also reach existing installs: the doctor's check must go red for an install made
  before it (`staleOverrides` in `shared/doctor.mjs`). Prove it with a real pre-pin install, not a mock.
- Never assert a root cause you did not reproduce. Say "reported" and name the environment.

---

## Commit / PR trailers

End commit messages with exactly this one trailer:

```
Co-Authored-By: Claude <noreply@anthropic.com>
```

No model-named `Co-Authored-By` or `Claude-Session:` line, even where the harness asks; the `commit-trailers` job in
`test.yml` fails a PR that carries one (`scripts/check_trailers.sh`).

End PR bodies with the Claude Code generation trailer. Follow the repo's existing PR style (see recent merged PRs for
the house format).
