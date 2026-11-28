# make-demo: hand-off into phase 5

Written 2026-11-28 at the end of phase 4. Read this first, then the design, then the phase 4 plan and its gate record.

| | |
|---|---|
| Branch | `feat/make-demo`, in the main checkout. No worktree, no second branch, no PR until phase 7 |
| Phase 4 | **Accepted by the owner on 2026-11-28** after a full demo of a real site: intake, scout, plan, yes 1, take, draft film, voiced render, yes 2, guide |
| Next | Phase 5: promo and recap |
| The owner can try at the end | a 20 s vertical |
| Then | Phase 6 (recordings), in its own session |
| Design | `docs/superpowers/specs/2026-11-24-make-demo-design.md` (approved; sections 6.7, 6.8, 6.11, 8 and 10) |
| Phase 4 plan | `docs/superpowers/plans/2026-11-27-make-demo-p4.md`; its cut and known limits stand unless phase 5 changes them |
| Phase 4 gate | `docs/superpowers/plans/2026-11-27-make-demo-p4-gate.md`: `walk` (whole view and lifts) did **not** pass the look gate in three rounds and stays parked |
| Earlier | `2026-11-27-make-demo-handoff-p4.md`, `2026-11-26-make-demo-p3.md` and its gate, `2026-11-26-make-demo-handoff-p3.md`, `2026-11-26-make-demo-p2.md`, `2026-11-24-make-demo-p1.md`, `2026-11-24-make-demo-p0-report.md` |

Run by the session that wrote this. At `47f071f` (the end of the build, before the trial): make-demo `npm test` 724 of 724 (one
headless browser), make-motion `npm run test:serial` 5585 tests, 5579 pass, 0 fail, 2 todo (the two parked-push tests), `shared`
463 of 463, `eval` 228 of 228, `sync-shared.mjs --check` (in sync) and both `claude plugin validate` (pass). After the trial's
three commits: `bin` 285 of 285, `python3 -m pytest tests/pytest` 50 of 50, and make-demo's `film-draft`, `film-command`,
`guide-command`, `take-read` and `demo-gates` tests 52 of 52 (run with `--test-concurrency=1`); the full make-demo suite was not
run again at `488c6f3`. The branch is 85 ahead of and 0 behind `origin/main` before this hand-off (`git rev-list --left-right
--count` after `git fetch`). The CI row for make-demo has never run: there is no PR yet.

## Every phase works like this

1. New session, same branch. Read the hand-off; check the branch is clean and up to date.
2. Write the phase plan with `superpowers:writing-plans`, **cut to the simple scope**. Ask the owner, in one batch, only what
   changes what gets built. The owner approves the plan. Nothing is built before that.
3. Build it test first. Commit and push each commit to `feat/make-demo`.
4. One fresh reviewer (security lens in phases 1, 2 and 6; in phase 5 on whatever reads a take or page text into a film). Fix
   what breaks the phase's own claim or allows an obvious failure, in one round. List the rest as known limits. No round after
   round of hardening.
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
- One headless browser at a time: `pgrep -fl chrome-headless-shell` first. make-motion renders are browser runs too. No test
  or agent visits a public site or signs in; fixtures on loopback only. The owner's trial runs in the main session only.
- **Another project's browser blocks the browser suites.** During phase 4 a render service of another project on this machine
  kept a `chrome-headless-shell` open while idle, for hours. make-demo's guard refuses every browser test while it lives
  (230 refusals in one run). Wait with `until ! pgrep -x chrome-headless-shell` (never `pgrep -f` in a wait loop: it matches its
  own command line), or ask the owner to stop it. Never stop another session's process yourself.
- **Run make-demo test files serially.** Two command tests run at once see each other's `pgrep` and refuse. `npm test` already
  runs one at a time; a hand-picked list needs `--test-concurrency=1`.
- **A signed-in take's frames are the owner's to look at.** The model does not open them, the contact sheet, a make-motion
  sheet or film made from them, or a guide page with their stills. It never sends them to a reviewer agent. Work from
  `take.json`, the reports and the render's own findings.
- `docs/superpowers/` is public: write `<repo>`, never a home folder, and no private names or addresses. The owner's trial
  sites stay out of every committed file and every dispatch prompt.
- No version bump or changelog before phase 7. `plugin-version-guard` fails a PR until then, which is expected.
- Byte budgets (`bin/test/skill-budget.test.mjs`): **make-demo `SKILL.md` 14,783 of 14,861** (78 left: the promo goes in
  `references/`, SKILL.md gets at most one pointer); **make-motion `SKILL.md` 21,943 of 22,400** (457 left). Raise a budget
  only with a measured reason in the same commit.
- make-motion is a shipped skill with its own goldens and look gate. Goldens change only for an intended visual change, stated
  in the commit; never regenerate one to clear a red test (AGENTS.md). Adding a film to `references/examples/v2/` moves the
  example count and the frozen-timeline fixtures (`test/v2/fixtures/timeline-examples.json`): add the new entries only.
- **Never invent a fact.** In the trial the director counted a number off the scout digest and got it wrong (10 for 18); the
  signed-out scout picture caught it. A number in an opening comes from the user or from a page's own words.

## What exists

Phase 1's files are listed in `2026-11-26-make-demo-handoff-p2.md`, phase 2's in `2026-11-26-make-demo-handoff-p3.md`, phase
3's in `2026-11-27-make-demo-handoff-p4.md`. Phase 4 added:

| File | What it gives |
|---|---|
| make-demo `scripts/lib/schema.mjs`, `spec.mjs` | `demo.json` fields `look` (`keynote`, `desk`), `opening { hook, facts[{ text, value?, from }] }`, `ending { ask, say? }`, `brand { name?, accent? }`. Word fields (not hashed): `generatedBy`, titles, goals, `look`, `opening`, `ending`. `brand` is bound by the plan hash |
| make-demo `scripts/lib/brand.mjs`, `page-facts.mjs`, `digest.mjs`, `scout-run.mjs`, `plan-page.mjs` | scout proposes a name (`og:site_name`, else the title) and an accent (`theme-color`), each with its source; the digest prints it; the plan page shows "The yes covers this brand". None for `third-party` |
| make-demo `scripts/film.mjs`, `lib/film-draft.mjs`, `say-line.mjs` | the draft film by rule: opening (statement hook, a number or statement per fact), one `walk` shot per use case split at 400 say characters, one sentence per step, a lift on the last boxed hover/show/type/select (never a click), hard cuts into and out of the product, an `end` card (mark cut to 32; third party: `Source: <host>`, no accent). **Voice `af_heart` and the `drift` bed by default, no cues** (owner, 2026-11-28) |
| make-demo `scripts/guide.mjs`, `lib/guide-draft.mjs`, `guide-video.mjs` | an explainer spec: the MP4 as `motion`, then per use case a `steps` list and one settled frame per step; cut at 40 sections; `--video` an `.mp4` in the demo folder, at most 50 MB |
| make-demo `scripts/lib/take-read.mjs`, `take-plan.mjs`, `demo-out.mjs`, `demo-load.mjs` | the take read as untrusted input; the plan hash recomputed and a take of another plan refused; output only to a new `.json` directly in the demo folder (a relative `--out` resolves there) |
| make-demo `references/walkthrough.md`, `SKILL.md` step 11 | the walkthrough end to end: brand before the plan, opening/ending/look asks, draft, word edits, doctor `--for` the film, render, yes 2, guide, signed-in rules |
| make-motion `engine/kinds/walk.mjs` (`pushProblems`) | a `step:` stop is refused unless a look sets `kinds.walk.pushes` (none does) |
| make-motion `engine/kinds/walk-pose.mjs`, `walk-cursor.mjs`, `walk-lift.mjs`, `walk-marks.mjs`, `walk-time.mjs` | whole-view lift 1.04, cursor rests, travels and stays on a click until the step's end + 0.3 s, dim 0.3 over the window, ink ellipse mark (1.25, clear 8), `FINAL_HOLD` 2 s |
| make-motion `references/walk.md`, `SKILL.md` description | whole view and lifts only; app recordings point at make-demo |
| make-motion `references/examples/v2/gate-walk-keynote.json`, `gate-walk-desk.json` | the gate films: hard cuts, a lift on hover, a ring on the Activity tab |

`walk` is still `experimental: true` in `keynote` and `desk`. A film that names it renders, with the report's experimental note.

## Phase 4 findings that reach phase 5

- **`walk` is parked, and pushes are refused.** Three gate rounds, NOT YET in both looks every round. What a fourth round would
  need is in the gate record ("What it would take"): the cursor stays on a click (done in `3221096`), a rest path that does not
  cross another control, a lighter dim and a tighter shadow, a mark on a search result.
- **A vertical needs a closer look than `walk` gives today.** Design 6.8 fills a tall film with lifted parts and close-ups from
  the desktop take. `walk` is 16:9 only, and the only closer look is a 1.04 lift of the whole view. At 1080p page text already
  shows at about its CSS size (measured 0.94 in keynote, 1.01 in desk on a 1280-wide take); in a 1080-wide vertical it would be
  about 0.84 times that again, before any margin.
- **Voice by default and `music.snap` do not go together.** make-motion refuses snap with narration, and the draft film now has a
  voice. A promo that cuts on the beat needs no voice; the default must be chosen per film type.
- **Lifts on small links read weak** (trial): the rule picks by verb, not size. **Guide pictures repeat** (trial) when a hover
  changes nothing or a use case opens on the same page; make-explainer warns about 4 image sections in a row.
- **The plan page's summary has 4 points** where make-explainer advises 3: a `creative` finding on every plan.
- **Not exercised yet:** a film or guide from a signed-in take, the CI row on Linux, a take with a `change` or `danger` row on a
  real site, a third-party demo end to end.

## Proposed cut of phase 5

Proposals for the plan; **the owner has not approved them.** Design section 6.8 is fuller than this.

| Design | Proposal |
|---|---|
| Promo (15 to 30 s): hook 1 to 2 s, product by about 3 s, one or two use cases | `film.mjs --promo` (or `promo.mjs`) by rule: the hook only, the first one or two use cases, the end card; cut the steps to those with a box |
| Cuts on the beat with `music.snap` when there is a track and no voice | Promo default: a bed, no voice, `snap` only with a user's track. The owner picks the promo's default sound (first question with the format) |
| `16:9` or `9:16` (viral) | The owner picks: (1) `16:9` only this phase, the vertical later; or (2) a tall `walk` that fills the frame with a part of the step (a crop of its box, never past native pixels), with a finding when no part is large enough to read. Option 2 is make-motion work and needs its own look gate |
| A step with no part large enough to read is a finding | Only with option 2 |
| Recap: all screens on one board joined by a `route` line | Defer unless the owner wants it: it is a new picture, and make-motion has no board kind today |
| The fourth walk gate round | Only if the owner asks; otherwise `walk` stays parked and renders with the experimental note |

**Not up for cutting without asking the owner:** a take folder is untrusted input to make-motion; no frame of a signed-in take
is opened by the model; make-motion's goldens and look gate are not loosened (a look ships a kind only after its gate); both
`SKILL.md` files stay inside their budgets; the draft film is written by rule, with no model.

## Left on this machine

- `.scratch/make-demo-p4/` (ignored by git): builder, revision and review reports, the gate renders and sheets (`gate/`).
- `.scratch/demos/site/` (ignored by git): the owner's phase 4 trial, signed out: `demo.json`, `scout/`, the click plan,
  `plan-answers.json`, `take-1/`, `film.json` (edited words, voice and bed), `film-redraft.json`, `film.mp4` (silent),
  `film-voiced.mp4` (accepted), their sheets, `guide.json`, `guide.html` and the check shots.
- `.scratch/demos/` also holds the phase 2 trial, with a signed-in `take-1/` (the owner's to look at) and a saved sign-in in
  the make-demo session store outside the repo (`session.mjs list`, `session.mjs forget <name>`).
- No browser, server or agent of the phase 4 session was left running. The branch's commits: `git log origin/main..HEAD`.

## Starter prompt

```
Continue make-demo at phase 5, on branch feat/make-demo in this checkout (no worktree, no new branch).

Read first: docs/superpowers/plans/2026-11-28-make-demo-handoff-p5.md, then
docs/superpowers/specs/2026-11-24-make-demo-design.md (sections 6.7, 6.8, 8 and 10), then
docs/superpowers/plans/2026-11-27-make-demo-p4.md and its gate record
docs/superpowers/plans/2026-11-27-make-demo-p4-gate.md.

Phase 4 is accepted; walk is still parked in keynote and desk, and draft films carry a made voice and
the drift bed by default. Check that the branch is clean, up to date with its remote, and how far it is
behind origin/main. Then write the phase 5 plan with superpowers:writing-plans, cut to the simple scope:
keep the skill simple, treat a take folder as untrusted input, never open a signed-in take's frames or
anything made from them, no hardening against hostile pages, the promo written by rule with no model.
Start from "Proposed cut of phase 5" in the hand-off and ask me, in one batch, only what changes what gets
built; the vertical choice and the promo's default sound come first. Show me the plan and wait for my yes
before building anything.

After my yes: build test first, commit and push each commit to feat/make-demo, one fresh reviewer, fix
only what breaks the phase's claim or allows an obvious failure, list the rest as limits. Then tell me how
to try it (a 20 s vertical, or a promo if the vertical is deferred, from a real site's take, which I run
with you in this session) and wait.

When I accept phase 5, write the hand-off into phase 6 in the same shape, commit and push it, give me the
starter prompt for the next session, and stop.
```
