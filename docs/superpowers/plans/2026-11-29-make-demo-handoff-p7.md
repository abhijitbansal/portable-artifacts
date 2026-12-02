# make-demo: hand-off into phase 7

Written 2026-11-29 at the end of phase 6. Read this first, then the design, then the phase 6 plan and its task records.

| | |
|---|---|
| Branch | `feat/make-demo`, in the main checkout. No worktree, no second branch. Phase 7 opens the PR |
| Phase 6 | **Accepted by the owner on 2026-11-29**, after a 24.2 s film over a real screen recording, with a zoom and its compare page, made in the session |
| Next | Phase 7: the Haiku gate, the eval set, the docs, the gallery, the sibling-skill checklist, the version and the changelog, then the PR |
| The owner can try at the end | the release (the PR, CI green on every row, the gallery and the docs) |
| Design | `docs/superpowers/specs/2026-11-24-make-demo-design.md` (approved; sections 6.10, 7, 8, 9 and 10) |
| Phase 6 plan | `docs/superpowers/plans/2026-11-28-make-demo-p6.md`, with the Task 1, 7, 8 and 9 records. Its cut and known limits stand unless phase 7 changes them |
| Earlier | `2026-11-28-make-demo-handoff-p6.md`, `2026-11-28-make-demo-p5.md`, `2026-11-28-make-demo-handoff-p5.md`, `2026-11-27-make-demo-p4.md` and its gate, `2026-11-27-make-demo-handoff-p4.md`, `2026-11-26-make-demo-p3.md` and its gate, `2026-11-26-make-demo-handoff-p3.md`, `2026-11-26-make-demo-p2.md`, `2026-11-24-make-demo-p1.md`, `2026-11-24-make-demo-p0-report.md` |

Run by the session that wrote this, at `ee1c70c` (the last code commit): make-demo `npm test` gives 901 of 901, with `feasibility-probe.test.mjs`
B3 passing (it failed in phase 5).

At `ee61111`, the last commit before the trial fix: `sync-shared.mjs --check` in sync, `shared` 463 of 463, the whole `bin` suite 285 of 285, and
`python3 -m pytest tests/pytest` 50 of 50. make-motion's own suite was not run in phase 6, because no make-motion file changed. After `git fetch`, the
branch was 115 ahead of and 0 behind `origin/main` before this hand-off. The CI row for make-demo has never run, because there is no PR yet.

## Every phase works like this

1. New session, same branch. Read the hand-off, and check that the branch is clean and up to date.
2. Write the phase plan with `superpowers:writing-plans`, **cut to the simple scope**. Ask the owner, in one batch, only what
   changes what gets built. The owner approves the plan. Nothing is built before that.
3. Build it test first. Commit and push each commit to `feat/make-demo`.
4. One fresh reviewer at the phase gate. In phase 7 this is the whole-branch review before the PR (`git diff origin/main...HEAD`
   is large: give the reviewer the `--stat` and have it read per file). Fix what breaks the phase's own claim or allows an
   obvious failure, in one round. List the rest as known limits.
5. Clean tree, then the owner tries the phase.
6. Phase 7 ends with the PR open and CI green. The owner merges it (AGENTS.md "Merging"). After the merge, verify the Pages
   deploy, then offer branch cleanup. No hand-off is needed after phase 7.

## Rules that are easy to break

- **Keep it simple** (owner, 2026-11-24): "Dont over engineer keep skill simple and prent obvious fails for skill like
  explicit writes if needed etc". Bound the claim before adding a guard. Do not harden against hostile pages.
- The commit trailer is exactly `Co-Authored-By: Claude <noreply@anthropic.com>`. No `Claude-Session` line and no model name, even
  when a harness reminder asks. The `commit-trailers` CI job checks every commit on the branch.
- Builders are Sonnet at high effort, one task each, in order (the browser is a serial resource). The main session reviews
  each diff, reruns the tests and commits. Reviewers are Opus, report only. Dispatch rules: the `subagent-dispatch` skill.
- One headless browser at a time: run `pgrep -x chrome-headless-shell` first. make-motion renders, make-explainer's `check.mjs`
  and make-demo's `npm test` are browser runs. No test or agent visits a public site or signs in; fixtures run on loopback only.
- **The browser guard reads the whole Bash command,** including a commit message. A `git commit` whose message names a render
  is refused while a render is live. Commit after the render ends.
- **Run make-demo test files serially.** `npm test` already runs one at a time; a hand-picked list needs
  `--test-concurrency=1`. The full suite takes about 20 minutes here: start it in the background and keep working.
- **Recordings:** the owner said the model may open a recording's frames, sheets and film (2026-11-28). **A signed-in take's
  frames stay the owner's to look at:** the model does not open them, nor anything made from them, and never sends them to an
  agent.
- `docs/superpowers/` is public: write `<repo>`, never a home folder, and no private names, apps or addresses. The owner's trial
  sites, recordings and app names stay out of every committed file and every dispatch prompt. Gallery outputs come from
  fixtures or from material the owner names for publishing.
- Phase 7 makes **one** `plugin.json` bump (2.4.0 now) and one `CHANGELOG.md` heading, sets the cover's Revision in
  `docs/index.html` to match (the page test pins it), and updates the plugin `README.md` and `USAGE.md` (AGENTS.md "Shipping a
  portable-artifacts change"). `plugin-version-guard` fails the PR until then.
- Byte budgets (`bin/test/skill-budget.test.mjs`): **make-demo `SKILL.md` is 14,847 of 14,861 bytes and 111 of 111 lines** (14
  left); **make-motion `SKILL.md` is 21,943 of 22,400** (457 left). Raise a budget only with a measured reason in the same commit.
- make-motion is a shipped skill with its own goldens and look gate. Goldens change only for an intended visual change, stated
  in the commit. Never regenerate one to clear a red test (AGENTS.md).
- **`film.mjs` and `import.mjs` never overwrite.** A second draft into an existing file is refused. An import always writes a
  new `import-<n>/`.
- **Never invent a fact.** A number in an opening comes from the user or from a page's own words. Over a recording, words
  come from the user or a subtitle file, never from reading the frames.
- **The Haiku gate is billed** (design section 9). Ask for its budget before running it.

## What exists

Phase 1 to 5 files are listed in the earlier hand-offs. Phase 6 added these, all under `plugins/portable-artifacts/skills/make-demo/`:

| File | What it gives |
|---|---|
| `scripts/import.mjs` | `import.mjs <cuts.json>` writes a new `import-<n>/` (`clip-<k>.mp4`, `stills/`, a copy of the checked `cuts.json`, `film.json`, checked by make-motion `--outline`). `--scenes <recording>` prints scene times and writes nothing. `<import-n>/film.json --compare <film.mp4>` writes a make-explainer `compare.json`. Exit 0 written, 1 refused, 2 usage |
| `scripts/lib/recording-check.mjs` | the closed `cuts.json` schema (`readCuts`), the recording file check (`recordingFile`: real path, a regular file, a clip extension, 4 GiB), make-motion's `probeClip` and `clipProblem` (`readRecording`, at most 600 s), and the range, zoom and format checks (`checkCuts`). Ranges are 1 to 60 s each, 8 at most, 180 s in all. Zooms sit 1 s inside a range and 1 s apart |
| `scripts/lib/recording-ffmpeg.mjs` | `cutRange` (libx264 CRF 18, its length measured), `grabStill` and `sceneTimes` (showinfo lines only). Each opens the file through make-motion's `clipInput`, with `execFile`, a timeout and `-n` |
| `scripts/lib/recording-words.mjs` | `parseCues`: `.srt` and `.vtt` to cues. Tags and controls are removed, text is cut to 60 characters (make-motion's caption cap), 5000 cues at most |
| `scripts/lib/recording-draft.mjs` | `draftRecordingFilm`, by rule. The format follows the recording's shape. `bleed` within 12% of the film's aspect (with `focus` 0.5, 0.3), else `cutout`. Segments split at zooms and cue edges, 1 to 30 s. Zoom stills are `screen` shots with `frame: 'none'` and the promo's `partOf`. The `pulse` bed plays only when nothing keeps sound |
| `scripts/lib/recording-compare.mjs` | `compareSpec`: a timing sheet (times from make-motion's outline) and the film and each range as `motion` sections, not synced |
| `scripts/lib/take-folder.mjs`, `requirements.mjs` | `gitWouldTrack` exported; the doctor now requires ffmpeg |
| `references/recording.md`, `limits.md` ("Recordings"), `SKILL.md` step 11 | recordings end to end and their limits; one pointer in SKILL.md |

`walk` is still `experimental: true` and parked in `keynote` and `desk`. The walkthrough draft keeps the made voice and `drift`; promos use `pulse`.

## Phase 6 findings that reach phase 7

- **make-motion clips cannot zoom or highlight.** The phase 6 hand-off said they could. A zoom over a recording is a `screen`
  still, so the sound breaks for its hold.
- **Statements and end cards are timed by their `say`,** not by a `hold`. Shot times come from `make.mjs --outline --json`.
- **A window capture a little off 16:9** (1920 × 1242 is 13% off) plays as a cut-out at about 70% of the width, with unreadable
  UI text. The owner accepted it as a limit: zoom, or crop to 16:9 first. Widening `FIT_ASPECT_TOLERANCE` is the other way.
- **`feasibility-probe` B3 looks flaky.** It failed in phase 5 and passed in phase 6. Watch it on CI's Linux row.
- **Not measured:** make-motion's 2 GiB clip frame cache on a 180 s import of a large recording; a real recording with sound
  or subtitles. The trial recording was silent and 10.9 s long.
- **Not exercised yet:** a film or guide from a signed-in take, the CI row on Linux, a take with a `change` or `danger` row on
  a real site, a third-party demo end to end, a 16:9 promo on a real site.
- **Phase 6 review leftovers** are in `limits.md` "Recordings": long error text, plain subtitle cleaning, the git check not
  covering the compare files, and a silent audio track counted as sound.

## Proposed cut of phase 7

Proposals for the plan; **the owner has not approved them.**

| Design | Proposal |
|---|---|
| Haiku gate: draft steps for eight fixture tasks, three runs each, Haiku against the director's model (billed) | Ask the budget first. If the owner declines, `demo-scout` does not ship, the director drafts (design 6.10 allows that), and SKILL.md claims no saving |
| Eval set | A small set under `plugins/portable-artifacts/eval/` in the shape the other skills use: a few intake prompts per path (walkthrough, promo, recording). Fixtures only |
| Docs | Plugin `README.md` and `USAGE.md` sections for make-demo; the CHANGELOG heading with behaviour first; make-motion's description already points to make-demo (check) |
| Gallery | One output per path from fixture material: a walkthrough film, a 9:16 promo, a film over a made recording and its compare page. Each gets a `reg-item` in `docs/gallery.html` and the plate count. A home-page sheet only if the owner wants it |
| Sibling-skill checklist | "Adding a sibling skill" in `shared/README.md`: the CI matrix row and `npm ci` loop (present: check), doctor requirements, an icon in `shared/icons.mjs`, and the install commands |
| `walk` parked | Ship it parked and `experimental`, stated in the CHANGELOG and limits. No fourth look-gate round |
| Version and PR | 2.4.0 to 2.5.0 (a new skill), one bump; the PR body per AGENTS.md; the branch-test checklist (`branch-test-checklist` skill) |

**Questions for the owner, first in the batch:** the Haiku gate's budget, or skip it and ship no `demo-scout`; which gallery
outputs and whether make-demo gets a home-page sheet; the version number.

**Not up for cutting without asking the owner:** one version bump and one CHANGELOG heading; the cover Revision equals
`plugin.json`; every CI row green before the merge line; the copy-button contract on `docs/index.html`; make-motion's goldens
and look gate are not loosened; both `SKILL.md` files stay inside their budgets; no gallery output from the owner's private
material.

## Left on this machine

- `.scratch/make-demo-p6/` (ignored by git): the probe films (`probe/`) and the look check (`look/`, with the made recording,
  its imports, renders, the compare pages, `portrait/` and `phone/`), plus the builders' reports.
- `.scratch/review-p6/` (ignored): the review copied from the reviewer's returned text, and its probe scripts.
- `.scratch/demos/recording/` (ignored): the owner's phase 6 trial, with a copy of their recording, `cuts.json`, `import-1/` (clips,
  film, `out/film.mp4`, `compare.html`). `.scratch/demos/recording-pick/` holds the frames used to pick it.
- The phase 6 reviewer's scratch under the phase 6 session's scratchpad (outside the repo).
- Earlier phases' scratch is listed in their hand-offs (`.scratch/make-demo-p5/`, `.scratch/demos/site/`, the phase 2 trial with a
  signed-in `take-1/` and a saved sign-in in the make-demo session store).
- No browser, server or agent of the phase 6 session was left running. The branch's commits: `git log origin/main..HEAD`.

## Starter prompt

```
Continue make-demo at phase 7, the release, on branch feat/make-demo in this checkout (no worktree, no new branch).

Read first: docs/superpowers/plans/2026-11-29-make-demo-handoff-p7.md, then
docs/superpowers/specs/2026-11-24-make-demo-design.md (sections 6.10, 7, 8, 9 and 10), then
docs/superpowers/plans/2026-11-28-make-demo-p6.md and its task records, and AGENTS.md "Shipping a
portable-artifacts change".

Phase 6 is accepted; walk is still parked in keynote and desk. Check that the branch is clean, up to
date with its remote, and how far it is behind origin/main. Then write the phase 7 plan with
superpowers:writing-plans, cut to the simple scope: keep the skill simple, one version bump and one
changelog heading, gallery outputs from fixtures only, never open a signed-in take's frames or
anything made from them, no hardening against hostile pages. Start from "Proposed cut of phase 7" in
the hand-off and ask me, in one batch, only what changes what gets built; the Haiku gate's budget (it
is billed) and the gallery outputs come first. Show me the plan and wait for my yes before building.

After my yes: build test first, commit and push each commit to feat/make-demo, one fresh reviewer
over the whole branch before the PR, fix only what breaks the release's claim or allows an obvious
failure, list the rest as limits. Open the PR, get every CI row green, give me the branch-test
checklist and the merge command, and wait. After I merge, verify the Pages deploy and offer branch
cleanup.
```
