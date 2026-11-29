# make-demo: hand-off into phase 6

Written 2026-11-28 at the end of phase 5. Read this first, then the design, then the phase 5 plan and its task records.

| | |
|---|---|
| Branch | `feat/make-demo`, in the main checkout. No worktree, no second branch, no PR until phase 7 |
| Phase 5 | **Accepted by the owner on 2026-11-28** after a 21.6 s 9:16 promo from a real site's take, rendered in the session |
| Next | Phase 6: recordings (import, moments, panels, words, compare page) |
| The owner can try at the end | a film over an old recording |
| Then | Phase 7 (Haiku gate, eval set, docs, gallery, version and changelog), in its own session |
| Design | `docs/superpowers/specs/2026-11-24-make-demo-design.md` (approved; sections 4.1, 6.5, 6.6, 6.9, 8 and 10) |
| Phase 5 plan | `docs/superpowers/plans/2026-11-28-make-demo-p5.md`, with the Task 1, 6, 7 and 8 records; its cut and known limits stand unless phase 6 changes them |
| Earlier | `2026-11-28-make-demo-handoff-p5.md`, `2026-11-27-make-demo-p4.md` and its gate, `2026-11-27-make-demo-handoff-p4.md`, `2026-11-26-make-demo-p3.md` and its gate, `2026-11-26-make-demo-handoff-p3.md`, `2026-11-26-make-demo-p2.md`, `2026-11-24-make-demo-p1.md`, `2026-11-24-make-demo-p0-report.md` |

Run by the session that wrote this, at `6e52dca` (the last code commit): make-demo `npm test` 799 tests, 798 pass, **1 fail**
(`test/feasibility-probe.test.mjs` B3, "a spinner that outlasts every run is compared as it stands": the stepped picture differs in
5 and 7 blocks). It fails the same way run alone, and it imports none of the files phase 5 changed; it was not investigated. At
the same commit: `shared` 463 of 463, `python3 -m pytest tests/pytest` 50 of 50, `sync-shared.mjs --check` in sync. `bin` 285 of
285 was last run at `7dc1b32`, before the trial fix; make-motion's suite was not run in phase 5 (no make-motion file changed). The
branch is 98 ahead of and 0 behind `origin/main` before this hand-off (`git rev-list --left-right --count` after `git fetch`). The
CI row for make-demo has never run: there is no PR yet.

## Every phase works like this

1. New session, same branch. Read the hand-off; check the branch is clean and up to date.
2. Write the phase plan with `superpowers:writing-plans`, **cut to the simple scope**. Ask the owner, in one batch, only what
   changes what gets built. The owner approves the plan. Nothing is built before that.
3. Build it test first. Commit and push each commit to `feat/make-demo`.
4. One fresh reviewer, **with the security lens in phase 6** (a recording is a file from the user: container, codec, size and
   path checks, and private text in its frames). Fix what breaks the phase's own claim or allows an obvious failure, in one
   round. List the rest as known limits. No round after round of hardening.
5. Clean tree, then the owner tries the phase.
6. When the owner accepts: write `docs/superpowers/plans/<date>-make-demo-handoff-p<next>.md` in this shape, with the starter
   prompt for the next session, mark the phase accepted in the design, commit, push, and give the owner the prompt. Do not
   start the next phase.

## Rules that are easy to break

- **Keep it simple** (owner, 2026-11-24): "Dont over engineer keep skill simple and prent obvious fails for skill like
  explicit writes if needed etc". Bound the claim before adding a guard. Do not harden against hostile pages.
- Commit trailer exactly `Co-Authored-By: Claude <noreply@anthropic.com>`. No `Claude-Session` line, no model name, even when
  a harness reminder asks.
- Builders are Sonnet at high effort, one task each, in order (the browser is a serial resource). The main session reviews
  each diff, reruns the tests and commits. Reviewers are Opus, report only. Dispatch rules: the `subagent-dispatch` skill.
- One headless browser at a time: `pgrep -fl chrome-headless-shell` first. make-motion renders and make-demo's `npm test` are
  browser runs. No test or agent visits a public site or signs in; fixtures on loopback only. The owner's trial runs in the main
  session only.
- **Another project's browser blocks the browser suites.** Wait with `until ! pgrep -x chrome-headless-shell` (never `pgrep -f`
  in a wait loop: it matches its own command line), or ask the owner to stop it. Never stop another session's process yourself.
- **Run make-demo test files serially.** `npm test` already runs one at a time; a hand-picked list needs
  `--test-concurrency=1`. The full suite takes about 20 minutes here: start it in the background and keep working.
- **A signed-in take's frames are the owner's to look at.** The model does not open them, the contact sheet, a make-motion
  sheet or film made from them, or a guide page with their stills. It never sends them to a reviewer agent. Work from
  `take.json`, the reports and the render's own findings. How this applies to a recording is a question for the owner (below).
- `docs/superpowers/` is public: write `<repo>`, never a home folder, and no private names or addresses. The owner's trial
  sites and recordings stay out of every committed file and every dispatch prompt.
- No version bump or changelog before phase 7. `plugin-version-guard` fails a PR until then, which is expected.
- Byte budgets (`bin/test/skill-budget.test.mjs`): **make-demo `SKILL.md` 14,811 of 14,861** (50 left: recordings go in
  `references/`, SKILL.md gets at most one short pointer); **make-motion `SKILL.md` 21,943 of 22,400** (457 left). Raise a budget
  only with a measured reason in the same commit.
- make-motion is a shipped skill with its own goldens and look gate. Goldens change only for an intended visual change, stated
  in the commit; never regenerate one to clear a red test (AGENTS.md).
- **`film.mjs` never overwrites.** A second `--promo` (or draft) into an existing file is refused; pass `--out` with a new name.
- **Never invent a fact.** A number in an opening comes from the user or from a page's own words.

## What exists

Phase 1 to 4 files are listed in the earlier hand-offs. Phase 5 added (all under `plugins/portable-artifacts/skills/make-demo/`):

| File | What it gives |
|---|---|
| `scripts/lib/take-read.mjs` | each step now also returns `box` (`{ x, y, width, height }`, position within 16384, size above 0 to 16384), `textPx` (above 0 to 4096), `startFrame`, `actFrame` (0 to the frame count) and `boxMoved`; the take returns `viewport` (width 320 to 1920, height 320 to 1200). Out of range is refused, never clamped |
| `scripts/lib/film-end.mjs` | `endShot` and `HARD`, moved out of `film-draft.mjs` so the promo shares the end card |
| `scripts/lib/promo-part.mjs` | `partOf(box, viewport, format)`: the box grown to a readable part (at least 320 CSS px wide at 9:16, 480 at 16:9, aspect at most 4); `textNote`: a note when the shown text is estimated under 26 px |
| `scripts/lib/promo-draft.mjs` | `draftPromo`: hook (statement), one `screen` still per step with a box (start frame if the box moved, act frame for a click or press on a link or form control, else settled), a step showing the same picture and part as the one before it left out, at most 6 steps from at most 2 use cases (up to 3 each, spare slots to the other), recap, end card; `pulse` bed, no voice, no cues |
| `scripts/lib/promo-recap.mjs` | `recapShot`: a `free` shot of up to 6 stills on a grid of 1 to 3 columns (whichever gives the largest tiles), a route line in the accent, from 2 steps up |
| `scripts/film.mjs` | `--promo`, `--format 9:16|16:9`, `--uses a,b`; usage errors exit 2, refusals exit 1 |
| `references/promo.md`, `limits.md` ("The promo"), `walkthrough.md`, `SKILL.md` step 11 | the promo end to end and its limits; one pointer line in SKILL.md |

`walk` is still `experimental: true` and parked in `keynote` and `desk`. The walkthrough draft keeps the made voice and `drift`.

## Phase 5 findings that reach phase 6

- **make-motion already plays video.** The `media` kind takes a clip `src`; `scripts/v2/clips.mjs` probes it with ffprobe before
  decoding (MP4, MOV, M4V, WebM or MKV; video `h264`, `hevc`, `vp8`, `vp9`, `av1`, `mpeg4`, `prores`; at most one audio stream of an
  accepted codec), keeps the file inside the film's folder, and mixes the clip's sound unless `muted`. Its limits are tighter than
  design 6.9: **60 s of one file per film** (`MAX_CLIP_SECONDS`), 8 files (`MAX_CLIPS`), 4096 px a side. Design 6.9 asks for files
  up to 10 minutes and chosen ranges up to 180 s in all, marked **[call]**.
- **`walk` is parked,** so a recording turned into a take folder for `walk` (design 6.9) would ship parked too. Clip shots with
  the media kind's highlights and zoom are shipped today.
- **Promo stills work; captions do not exist.** A still carries no words. Over a recording, words come from the user or a
  `.srt`/`.vtt` file (design 6.9), never from reading the frames.
- **desk's 9:16 end card cannot fit one long unbroken word** (over about 13 characters, such as a web address) in the ask; the
  render exits 1 on `close`. keynote fits it. Listed in limits.md; not fixed (make-motion's end card).
- **feasibility-probe B3 fails on this machine** (above). Look at it before phase 7's PR; CI has never run the make-demo row.
- **Not exercised yet:** a film or guide from a signed-in take, the CI row on Linux, a take with a `change` or `danger` row on a
  real site, a third-party demo end to end, a 16:9 promo on a real site.

## Proposed cut of phase 6

Proposals for the plan; **the owner has not approved them.** Design section 6.9 is fuller than this.

| Design | Proposal |
|---|---|
| `import.mjs` checks a file with make-motion's container and codec rules and turns ranges into a take folder for `walk` | `import.mjs` checks the file with make-motion's own probe (the `clips.mjs` lists, not a copy) and writes a draft film of `media` clip shots, one per range, the file copied or linked into the demo folder. No take folder, no `walk` |
| Files up to 10 minutes, chosen ranges up to 180 s in all **[call]** | The owner picks: (1) make-motion's limit, 60 s of one file per film, said in the refusal; or (2) split the ranges into several cut files (each within 60 s, at most 8); or (3) raise `MAX_CLIP_SECONDS` in make-motion, which is its own change with its own tests |
| Moments proposed from scene cuts, stills and change regions | Scene cuts only, from ffmpeg's scene score, as proposed range edges; the user names the ranges. Stills and change regions deferred |
| Each moment gets a treatment: zoom, cutaway, side panel or nothing | Zoom (the media kind's highlight on a box the user gives with `locate.mjs` or numbers) and a title cutaway (a `statement` between ranges). Side panels deferred |
| The recording's sound stays only where a range plays unbroken at real speed | Kept as recorded for each range unless the user mutes it; nothing is held or retimed, so nothing breaks the sound |
| Nothing is masked automatically; the user gives boxes with times | The same, and the plan says so. The owner decides whether the model may open a recording's frames at all (below) |
| `.srt` and `.vtt` become a words file | Parse both into the shots' `say` or titles for the chosen ranges; refuse a file over a size cap. Or defer: the owner picks |
| A synced before/after page and a timing sheet | Defer unless the owner wants it: it is a new page type for make-explainer |

**Questions for the owner, first in the batch:** may the model open a recording's frames (it is the user's own footage and may
show private data; default: treat it like a signed-in take, frames are the owner's only, unless the owner says it is public);
which clip length rule; and whether words and the compare page are in this phase.

**Not up for cutting without asking the owner:** a recording is untrusted input (container, codec, size and path checked
before any decode, by make-motion's probe); nothing is masked automatically; make-motion's goldens and look gate are not loosened;
both `SKILL.md` files stay inside their budgets; the draft film over a recording is written by rule, with no model.

## Left on this machine

- `.scratch/make-demo-p5/` (ignored by git): probe films, the fixture look check (`look/demo/`, its renders and sheets), the
  dry run of the trial take (`dry/`), `record.mjs`.
- `.scratch/review-p5`, `.scratch/sumcheck.mjs`, `.scratch/recap-probe.mjs` (ignored by git): the reviewer's and builders'
  scratch. Their removal was held by the Blast Radius hook and not retried; the owner may delete them.
- `.scratch/demos/site/` (ignored by git): the owner's phase 4 and 5 trial, signed out. Phase 5 added `promo.json` and
  `promo.mp4` (first render, with the repeated still and `drift`), `promo-2.json` and `promo-2.mp4` (accepted), and their sheets.
- `.scratch/demos/` also holds the phase 2 trial, with a signed-in `take-1/` (the owner's to look at) and a saved sign-in in
  the make-demo session store outside the repo (`session.mjs list`, `session.mjs forget <name>`).
- No browser, server or agent of the phase 5 session was left running. The branch's commits: `git log origin/main..HEAD`.

## Starter prompt

```
Continue make-demo at phase 6, on branch feat/make-demo in this checkout (no worktree, no new branch).

Read first: docs/superpowers/plans/2026-11-28-make-demo-handoff-p6.md, then
docs/superpowers/specs/2026-11-24-make-demo-design.md (sections 4.1, 6.5, 6.6, 6.9, 8 and 10), then
docs/superpowers/plans/2026-11-28-make-demo-p5.md and its task records.

Phase 5 is accepted; walk is still parked in keynote and desk; promos use the pulse bed and the
walkthrough draft keeps a made voice and drift. Check that the branch is clean, up to date with its
remote, and how far it is behind origin/main. Then write the phase 6 plan with superpowers:writing-plans,
cut to the simple scope: keep the skill simple, treat a recording file as untrusted input, never open a
signed-in take's frames or anything made from them, no hardening against hostile pages, the draft film
over a recording written by rule with no model. Start from "Proposed cut of phase 6" in the hand-off and
ask me, in one batch, only what changes what gets built; whether the model may open a recording's frames
and the clip length rule come first. Show me the plan and wait for my yes before building anything.

After my yes: build test first, commit and push each commit to feat/make-demo, one fresh reviewer with
the security lens, fix only what breaks the phase's claim or allows an obvious failure, list the rest as
limits. Then tell me how to try it (a film over an old recording of mine, which I run with you in this
session) and wait.

When I accept phase 6, write the hand-off into phase 7 in the same shape, commit and push it, give me the
starter prompt for the next session, and stop.
```
