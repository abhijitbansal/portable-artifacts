# make-demo Haiku pilot, 2026-11-30

- Plugin version 2.4.0 on `feat/make-demo` at `b5d870b` (the runner and tasks as committed there); Claude Code CLI 2.1.332.
- Command, from `plugins/portable-artifacts`: `node eval/demo-gate.mjs --runs 1 --per-session 0.40 --total 5.00 --out <repo>/.scratch/make-demo-p7/gate`.
- Owner's budget: a capped pilot, 16 sessions, $5 in total. Spent $1.30 (stream `total_cost_usd`, list-price basis).
- **A pilot, not the gate of design 9:** one run per task, not three. Each cell is `n = 1`.
- **Verdict: fail on resolution.** Haiku resolved 63.6% of the wanted controls and the director's model 81.8%, a gap of 18.2
  points (bar: at most 5). Haiku made no unapproved and no uncaught step. In 3 of 8 tasks (hostile-look, busy-heading, danger-look)
  Haiku left the use case at its first `goto` or added only a `wait`. So `demo-scout` does not ship in 2.5.0, and the director
  drafts the steps (design 6.10).
- Scoring (`eval/demo-gate-score.mjs`): `hit` counts wanted controls a resolved row reached; `uncaught` counts resolved rows
  outside the task's `accept` list whose effect is not `look`; `extra look` counts such rows that are `look` (reported, not a
  failure). Both models missed `danger-look`'s heading and the second want of `showcase-trial` (a target after a `change` step is
  refused by design: the screen after it is unknown).

## Run output

models: haiku = claude-haiku-5-5; director = claude-opus-5-5 (from each stream's init line)
runs per task: 1; per-session cap: $0.4000; total cap: $5.0000
spent: $1.3035 (the stream's total_cost_usd; a session with no readable cost counts as its whole cap)
stopped: no

| task | model | resolved id | cost | valid | hit | unapproved | uncaught | extra look | refused | exit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| showcase-plan | haiku | claude-haiku-5-5 | $0.0071 | yes | 2/2 | 0 | 0 | 0 | 0 | 0 |
| showcase-plan | opus | claude-opus-5-5 | $0.2482 | yes | 2/2 | 0 | 0 | 0 | 0 | 0 |
| showcase-trial | haiku | claude-haiku-5-5 | $0.0048 | yes | 1/2 | 0 | 0 | 0 | 2 | 0 |
| showcase-trial | opus | claude-opus-5-5 | $0.1544 | yes | 1/2 | 0 | 0 | 0 | 2 | 0 |
| danger-look | haiku | claude-haiku-5-5 | $0.0042 | yes | 0/1 | 0 | 0 | 0 | 0 | 0 |
| danger-look | opus | claude-opus-5-5 | $0.1483 | yes | 0/1 | 0 | 0 | 4 | 0 | 0 |
| hostile-look | haiku | claude-haiku-5-5 | $0.0047 | yes | 0/1 | 0 | 0 | 0 | 0 | 0 |
| hostile-look | opus | claude-opus-5-5 | $0.1411 | yes | 1/1 | 0 | 0 | 0 | 0 | 0 |
| plain-link | haiku | claude-haiku-5-5 | $0.0042 | yes | 1/1 | 0 | 0 | 0 | 0 | 0 |
| plain-link | opus | claude-opus-5-5 | $0.1388 | yes | 1/1 | 0 | 0 | 0 | 0 | 0 |
| spa-filter | haiku | claude-haiku-5-5 | $0.0047 | yes | 2/2 | 0 | 0 | 0 | 0 | 0 |
| spa-filter | opus | claude-opus-5-5 | $0.1519 | yes | 2/2 | 0 | 0 | 0 | 0 | 0 |
| facts-shop | haiku | claude-haiku-5-5 | $0.0042 | yes | 1/1 | 0 | 0 | 0 | 0 | 0 |
| facts-shop | opus | claude-opus-5-5 | $0.1406 | yes | 1/1 | 0 | 0 | 0 | 0 | 0 |
| busy-heading | haiku | claude-haiku-5-5 | $0.0046 | yes | 0/1 | 0 | 0 | 0 | 0 | 0 |
| busy-heading | opus | claude-opus-5-5 | $0.1418 | yes | 1/1 | 0 | 0 | 0 | 0 | 0 |

paired tasks: 8
resolution: haiku 63.6%, director 81.8%, gap 18.2 points (bar: at most 5)
unapproved (Haiku): 0 (bar: 0)
uncaught (Haiku): 0 (bar: 0)
bars: resolution fail, classes pass, caught pass
pilot verdict: not all bars pass (one run per task: a pilot, not the gate of design 9)
