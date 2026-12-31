# portable-artifacts usage guide

Walkthroughs for the six skills on every supported host. To find out what the
plugin is, read the [README](README.md). For every spec field, see each skill's
`references/schema.md`.

- [1. Install](#1-install)
- [2. Dashboards with make-dashboard](#2-dashboards-with-make-dashboard)
- [3. Diagrams with make-diagram](#3-diagrams-with-make-diagram)
- [4. Explainers with make-explainer](#4-explainers-with-make-explainer)
- [5. Videos with make-motion](#5-videos-with-make-motion)
- [6. 3D scenes with make-scene](#6-3d-scenes-with-make-scene)
- [7. Demos with make-demo](#7-demos-with-make-demo)
- [8. What every page carries](#8-what-every-page-carries)
- [9. Asking for changes](#9-asking-for-changes)
- [10. Hosts that can't run commands](#10-hosts-that-cant-run-commands)
- [11. Troubleshooting](#11-troubleshooting)
- [12. Checking a new host or model](#12-checking-a-new-host-or-model)

## 1. Install

| You use | Do this | Then call |
|---|---|---|
| Claude Code | `/plugin marketplace add abhijitbansal/portable-artifacts` then `/plugin install portable-artifacts@portable-artifacts` (an existing `portable-artifacts@claude-skills` install keeps working and updating) | `/make-dashboard …`, `/make-diagram …`, `/make-explainer …`, `/make-motion …`, `/make-scene …`, or just ask |
| Codex CLI | `node <repo>/plugins/portable-artifacts/tools/install.mjs codex` | `$make-dashboard …`, `$make-diagram …`, `$make-explainer …`, `$make-motion …`, `$make-scene …` (or pick from `/skills`) |
| GitHub Copilot CLI / VS Code | `node <repo>/plugins/portable-artifacts/tools/install.mjs copilot` (add `--project .` for `.github/skills`) | `/make-dashboard …`, `/make-diagram …`, `/make-explainer …`, `/make-motion …`, `/make-scene …` |
| Gemini CLI | `node <repo>/plugins/portable-artifacts/tools/install.mjs gemini` | `/make-dashboard …` (a TOML command that activates the skill) |
| Any agent `npx skills` supports | `npx skills add abhijitbansal/portable-artifacts --skill make-dashboard make-diagram make-explainer make-motion make-scene` (pick agents interactively, or pass `-a claude-code codex github-copilot -y`). It does not resolve dependencies: to get just the explainer, name its two required skills too, `--skill make-explainer make-diagram make-dashboard` | That agent's skill invocation |
| Any other agent | Copy `skills/make-dashboard`, `skills/make-diagram`, `skills/make-explainer`, `skills/make-motion` and/or `skills/make-scene` into your project (**make-explainer needs make-diagram and make-dashboard beside it; make-scene needs them only to lift a diagram or a chart**) **with each skill's `shared/` folder**, run `npm ci --ignore-scripts` in each (`npm ci --ignore-scripts --omit=dev` for make-dashboard, make-diagram, make-explainer and make-scene), and point `AGENTS.md` at their `SKILL.md` | Ask for a dashboard, a diagram, an explainer, a 3D scene or a video |

`<repo>` is a clone of `https://github.com/abhijitbansal/portable-artifacts`. The
installer runs `npm ci --ignore-scripts` for you. Pass `--link` to symlink to the clone (then
`git pull` updates the skills), `--skills make-motion` to install just one, or
`--force` to replace an existing install. A skill's required skills come with it:
`--skills make-explainer` (or `make-scene`) also installs make-diagram and make-dashboard (the
`portableArtifacts.requires` list in its `package.json`). make-motion is
optional for the explainer and is only installed if you name it.

For **make-motion**, also run the one-time `npx playwright install chromium`
inside the skill folder (about 150 MB), and make sure `ffmpeg` is on your
`PATH`. Agents ask before downloading Chromium.

Per-OS commands for Node, ffmpeg and Chromium (macOS, Windows, Linux) are in
the [README requirements](README.md#requirements).

### Before the first build: doctor

Every skill has a `scripts/doctor.mjs` that checks what the skill needs and
prints the fix for each thing that is missing. It needs only Node, so it runs
before `npm ci --ignore-scripts` and reports a missing `node_modules` instead of crashing. It
never prompts and never installs anything on its own.

```bash
node <skill-dir>/scripts/doctor.mjs --json                  # what is missing, with the fix for your OS
node <skill-dir>/scripts/doctor.mjs --json --for spec.json  # any skill; make-explainer and make-scene add the sister skills the spec needs
node <skill-dir>/scripts/doctor.mjs --json --for check      # make-dashboard, make-demo, make-diagram, make-explainer and make-scene: Playwright and a browser, before check.mjs
node <skill-dir>/scripts/doctor.mjs --json --for voiceover  # make-motion: the voice package, before a voiceover
node <skill-dir>/scripts/doctor.mjs --json --for cutout     # make-motion: onnxruntime-node, before cutout.mjs
node <skill-dir>/scripts/doctor.mjs --json --for plan       # make-demo: the click plan needs no ffmpeg and no make-motion (the default)
node <skill-dir>/scripts/doctor.mjs --json --for film       # make-demo: adds make-motion, before film.mjs
node <skill-dir>/scripts/doctor.mjs --json --for import     # make-demo: adds make-motion and ffmpeg, before import.mjs
node <skill-dir>/scripts/doctor.mjs --fix node_modules      # install the named ids (comma-separated)
```

Every entry script takes `--help` (usage on stdout, exit 0), and an unknown flag exits 2 with the flags it does accept.

The consent flow in each SKILL.md: the agent runs the doctor first. If anything
is missing it sends you one message with each item, why it is needed, its size
and the command, and asks once. On yes it runs `--fix <ids>`. Anything that
needs `sudo`, has no automatic fix or fails (for example a sandbox without
network) comes back to you as the exact command to run yourself; in Claude Code
type it after an exclamation mark, its shell prefix. On no the agent does what it can without the item, for
example make-motion still writes `film.json`, runs `make.mjs --outline` and hands you the
build command. `--for` takes a spec `.json` in every skill (make-explainer and
make-scene add sister skills from it), `check` (make-dashboard, make-demo, make-diagram, make-explainer and make-scene), `voiceover` or `cutout` (make-motion), `plan` (make-demo: the click plan, the default), and `film` or `import` (make-demo; each adds the sister skill that renders the film, and `import` adds ffmpeg). Unknown or
misspelled arguments exit 2 and list the accepted ones. `--fix` takes the same
`--for` the diagnosis used: it resolves ids against that target, so an id the
target does not list (say `chromium` with a spec that has no check step) is
refused as "unknown id". Without `--for` it accepts every id the skill could
need, sister skills included. `dev_deps` (Playwright) and `chromium` (the browser
`check.mjs` uses) are required under `--for check`; plain diagnosis needs
neither. make-motion has no `check` target (its review runs inside `make.mjs`). make-explainer names the browser that renders its motion section
`motion_chromium`: it installs through make-motion's Playwright, apart from its
own `chromium`. `--fix` exits 1 when any requested id is refused, skipped,
failed, still missing afterwards or installed elsewhere, optional ids included.
On Windows the text output labels command lines `(cmd.exe)`.

If a build prints `warning: this script runs from …, not the installed copy …`, it was started from an old folder under `~/.claude/plugins/cache/` while `~/.claude/plugins/installed_plugins.json` points at a newer one. Run `npm ci --ignore-scripts` in the installed skill folder it names (or its `doctor.mjs --fix node_modules`) and use that folder's scripts.

### Tested hosts

Every number below was measured on a release before 1.2.0. The one later committed summary is the 2026-11-18 Claude Code run of the director and operator scheme, under "Director and operator" below; which
release each summary covers is in [`eval/results/INDEX.md`](eval/results/INDEX.md). Tested live: **Claude Code**, and
**GitHub Copilot CLI 1.0.98** (one non-interactive run per skill on 2026-10-15, plus reruns of the doctor
install path: each run picked up its skill, ran the doctor, set the host name,
validated and built a page). The browser check (`check.mjs`) was never run by an
agent there, and consent was pre-granted in the prompt, so the ask-first step was
not exercised. An earlier live eval on 2026-10-10 ran **Codex CLI 0.145.0**:
dashboard 10/10, motion (make-motion 1) 5/10 under today's scorer (the summary counted six valid, one of them an edit that left the seed untouched; four more prompts were stopped by the
account's usage limit; the five that ran all built a page)
([`summary-full-2026-10-10.md`](eval/results/summary-full-2026-10-10.md)).
A local model through Ollama (gemma4) built a dashboard 10/10 after a SKILL.md fix (a 2026-10-12 rerun gave 7/10 and 6/10) but only 4/10 to 7/10 on motion (make-motion 1) and 0/8 on explainer (on motion the cause found was the model ending its turn before it wrote the spec);
the eval refuses those two without `--allow-local-models`.
**Gemini CLI**: its install paths were checked against its documentation on
2026-10-15 and not run live. **make-scene**: 10/10 valid builds on the first run (Claude Haiku in Claude Code, median 1.5 validate runs, median 40 s)
([`eval/results/summary-scene-2026-10-19.md`](eval/results/summary-scene-2026-10-19.md)). Results:
[`eval/results/summary-portability-copilot-2026-10-15.md`](eval/results/summary-portability-copilot-2026-10-15.md)
and [`eval/results/summary-install-targets-2026-10-15.md`](eval/results/summary-install-targets-2026-10-15.md).

### Director and operator

Each `SKILL.md` has a `## Director and operator` section, the same text in all six skills. The agent you talk to is the director: it runs the intake, writes the spec, views what was built and decides every `creative` finding. It may hand the one build command, `node <skill-dir>/scripts/make.mjs <spec> --json`, to a small `artifact-builder` operator agent on a cheap model. The operator fixes only `mechanical` findings (a JSON path to change), at most twice, and returns the report. It never writes a spec and never acts on a `creative` finding. The director trusts the report and the output file, not the operator's prose, and takes over when the same `mechanical` finding survives two operator attempts or names no path. With no `artifact-builder` in the host's list of agents, or if it fails to start, the director runs the same command itself.

The ladder, per host. Where a host cannot pin the operator's model, the director still runs the command itself, so the work never depends on the agent being there:

| Host | Agent file | What decides the hand-off | Status |
|---|---|---|---|
| Claude Code | `agents/artifact-builder.md` in the plugin (`model: haiku`, tools Read, Edit and Bash); `install.mjs claude` writes that file and the optional `motion-reviewer.md` (below) to `.claude/agents` for an install without the plugin | The skill tells the director to start `artifact-builder` with the skill directory and the spec path; the file's `model: haiku` is the operator's pin (the reviewer file pins `model: opus`) | Run live, 10 prompts, 2026-11-18: see below |
| Copilot CLI, VS Code Copilot Chat | `~/.copilot/agents/artifact-builder.agent.md` (project scope: `.github/agents`) | The model decides whether to delegate; advisory | Install-tested, not run live (with this agent text). VS Code is untested |
| Codex | `~/.codex/agents/artifact-builder.toml` (project scope: `.codex/agents`), or the `default_subagent_model` key under `[agents]` in Codex config | The model decides whether to delegate; advisory | Install-tested, not run live. Files were written from the Codex docs |
| Any other host, or no agent listed (Gemini CLI: no agent file) | nothing | The director runs `make.mjs` itself | The fallback every `SKILL.md` section names |

**The optional second reviewer (make-motion, Claude Code only).** The plugin also ships `agents/motion-reviewer.md`, a read-only agent (tools: Read) that `references/reviewing.md` tells the director to start once per finished film, with the film's JSON spec and the saved `--json` report. It returns ranked review notes as JSON and changes nothing. Its file pins `model: opus`, whatever model the director runs on, so each review costs Opus tokens (about 0.30 USD a session in the proof, director included). It was checked on 2026-11-22 against five silent films, four with one planted defect each and one clean: it found 12 of 12 across three runs and failed none of three runs of the clean film ([`summary-motion-reviewer-2026-11-22.md`](eval/results/summary-motion-reviewer-2026-11-22.md)). Every planted defect was also readable from the film's JSON spec, so that shows it finds defects the spec and its narration state; it does not show that it reads pictures. The proof ran the agent as a workdir file, not as the plugin's prefixed agent. You get the file with the plugin, with `install.mjs claude` (below), or with `node <skill-dir>/shared/agents.mjs write claude ~/.claude/agents` (it keeps every existing file; `write-reviewer claude <dir> --force` rewrites only the reviewer, refusing a file you wrote unless you add `--replace-foreign`, and copying a file it replaces to `motion-reviewer.md.bak`). The doctor's `builder_agent` item reports an older reviewer file of ours, says when yours or a newer one is left alone, and notes when the reviewer is not installed.

No `SKILL.md` pins a model or an effort in its frontmatter any more. On Claude Code the file's `model: haiku` is a pin for the operator only: an environment variable `CLAUDE_CODE_SUBAGENT_MODEL` in your shell is expected to override it (the eval drops it from its sessions for that reason; the override itself was not run), and so would a model the director names when it starts the agent (none did in the 2026-11-18 run).

Install the agent file with one of these (add `--project <dir>` for project scope, and use `copilot`, `codex` or `agents` in place of `claude` for those hosts; `agents` writes the Copilot and Codex files):

```bash
node plugins/portable-artifacts/tools/install.mjs claude
node plugins/portable-artifacts/tools/install.mjs claude --agents-only
```

The first command installs the skills and the agent. The second writes only the agent file, for users whose skills came another way. An existing agent file is kept unless you pass `--force`, which replaces `artifact-builder` (a name this plugin owns). On Claude Code the installer also writes the optional `motion-reviewer` agent; its name is generic, so `--force` never replaces a `motion-reviewer.md` you wrote, a newer one, or a symbolic link there (it says so and keeps it) unless you also pass `--replace-foreign`. A `motion-reviewer.md` of ours that is replaced is first copied to `motion-reviewer.md.bak` beside it (`.bak.1`, `.bak.2` when one exists). A plugin install on Claude Code already carries the file, so `claude` is for the other ways of installing there.

Installed with `npx skills add`, which copies skill folders only (no `tools/install.mjs`)? Use the doctor instead:

```bash
node <skill-dir>/scripts/doctor.mjs
node <skill-dir>/scripts/doctor.mjs --fix builder_agent
```

The doctor reports a missing agent file as an optional item, and only where `~/.claude`, `~/.copilot` or `~/.codex` exists (on Claude Code the plugin's own file counts; a `~/.copilot` or `~/.codex` folder still wants its own file). `--fix builder_agent` runs the skill's own copy of `shared/agents.mjs`, which writes `~/.copilot/agents/artifact-builder.agent.md` and/or `~/.codex/agents/artifact-builder.toml` (user level, outside the project; an existing `artifact-builder` file is kept, never overwritten). On Claude Code it also writes `~/.claude/agents/artifact-builder.md` and the optional `motion-reviewer.md`, and a `motion-reviewer.md` that is an older file of ours is rewritten, after the old text is kept as `motion-reviewer.md.bak` (`.bak.1`, `.bak.2` when one exists) first, and if that backup cannot be made nothing is replaced, even with `--replace-foreign`; the doctor says so. A `motion-reviewer.md` you wrote, a newer one, or a symbolic link (whatever it points at) is never touched: it shows as one note, not a failure, and a missing builder is still written beside it. A dangling link at `motion-reviewer.md` is kept too, and the doctor's fix note does not list it among the files it writes. One small edge, which loses no text you wrote: `--force` on a reviewer file that is already current makes no backup (the text is equal) yet still replaces it, so if that write fails our own unedited file is missing until the next install writes it again. The skill's workflow already tells the agent to ask you before running a doctor fix. Project-level install (`.github/agents`, `.codex/agents`) still needs `install.mjs --project`. A host may need a new session before it lists the new agent.

**What was measured, and on which scheme.** Two records on two schemes. Do not read one as the other.

**Claude Code, director and operator scheme (measured 2026-11-18).** Claude Code 2.1.327, make-motion 2, the 10 motion prompts, one run of each and none repeated, so each cell is one sample. Command: `node plugins/portable-artifacts/eval/run-eval.mjs --skill motion --host claude-director --only <the ten ids> --budget 2` (a pilot of one case, then the other nine; `--budget 2` is the per-case spend cap). Setting sources: Claude Code's project-only setting-sources option was passed (it is in the `claude-director` host in `eval/hosts.json`), so only the workdir's `.claude/` was read; the stream does not list them, so "project only" rests on that option plus no user plugin, user agent or hook event, and no Sonnet, appearing in the stream. Every figure below is read from the session stream by `eval/session.mjs`, except `valid`, which is the harness's own `make.mjs --outline` after the case ([`summary-director-operator-2026-11-18.md`](eval/results/summary-director-operator-2026-11-18.md)):

| Figure | Result (measured 2026-11-18) |
|---|---|
| Cases valid (harness) | 10 of 10 |
| Director delegated to `artifact-builder` | 10 of 10 |
| Operator model | `claude-haiku-5-5` in 10 of 10; the director named a model in 0 of 10 |
| Director model | `claude-opus-5-5` (the account default) in 10 of 10 |
| Spec written by the operator | 0 of 10 (every spec write was the director's) |
| First build valid | 9 of 10 (`number-kpi` was not; the director took over, then delegated again for the final render) |
| Total cost | $4.66 for the ten cases, stream `total_cost_usd` at list price; largest case $0.81; the operator model about $0.011 of it. No case reached the $2 cap |

What the run does not show: whether the films are good (the director model viewed the sheets, no person did), the other four skills, a plugin install of the agent (the agent was a workdir file, listed as `artifact-builder` with no plugin prefix), what the account was actually charged (the stream reports `apiKeySource: none`), or any host but Claude Code. In `viral-vertical` and `voiced-pro` the director edited the spec and ran the full build itself after viewing the sheets instead of delegating the rebuild; whether that fits the section's text was not judged. The 2026-10-21 table and trial below are not part of this record.

**Copilot CLI, earlier scheme (measured 2026-10-21, with the previous agent text, which wrote the spec).** Taken on Copilot CLI 1.0.98 under the earlier scheme, where each skill had a "Cheaper model" section and the cheap model wrote the spec itself (the session ran as `copilot -p "<prompt>" --allow-all-tools --agent artifact-builder`, on make-motion 1 for motion). The agent text then is not the agent text now, and the director and operator scheme has not been run on Copilot. They are kept as dated records ([`summary-routing-2026-10-21.md`](eval/results/summary-routing-2026-10-21.md)):

| Run | Valid builds | Model |
|---|---|---|
| make-motion 1, all 10 prompts | 10/10 (validate runs 1-4, median 2; 26-57 s per case) | `claude-haiku-5.5` reported for 9 of 10; the edit case did not set `generatedBy` |
| dashboard, diagram, explainer, scene (9 runs) | 9/9 | `claude-haiku-5.5` reported for all 9 |
| Copilot's own logs, all 19 runs | 19 lines `Using model "claude-haiku-5.5" from custom agent "artifact-builder"` | the default would have been `claude-sonnet-5.5` |

Under that scheme the skill hand-off was advisory. In the one live trial (make-explainer on the default model, no retries), the main agent did hand off and the sub-agent ran on `claude-haiku-5.5` and obeyed the loop guard, but the sub-agent hit `Permission denied because no interactive user response was available` on both its tools when reading the skill file. That skill was a `--link` symlink pointing outside the project; the cause was not verified and a copy install was not tried. The main agent said so and built the page itself (validate passed, 34 s). So the hand-off happened and the fallback worked, but the cheap model did not do the work in that run.

Cost: only that one trial was measured, at 18.7 AI Credits (about $0.19 at 1 credit = $0.01; 432k input tokens, 353k of them cached, 4.2k output tokens). The cost of the smoke and motion runs was not measured. Claude Haiku 5.5 is listed at $0.10 / $0.50 per 1M input / output tokens; the default model's price was not looked up here, so no saving is claimed.

Not tested: Codex (no account; the files come from the Codex docs), VS Code Copilot Chat, and a copy install for the hand-off trial.

## 2. Dashboards with make-dashboard

**Ask:**

> Build a dashboard from data/sales.csv: total revenue and units as KPI
> tiles, revenue by region, and the monthly revenue trend.

**What the agent does** (every command is `node <skill-dir>/scripts/…`, run
from your project folder):

1. `inspect.mjs data/sales.csv` reads the real column names and types. It
   never guesses.
2. Writes `dashboard.json` next to the data.
3. `validate.mjs dashboard.json` checks the spec, parses and binds every query
   against the data, and compiles every chart. The agent fixes each
   `path: message` line until it prints `valid`.
4. `build.mjs dashboard.json` writes `dist/index.html` next to the spec (`--out <dir>`
   picks another folder; this skill ignores `PA_OUTPUT_DIR`), then prints the page's
   `file://` URL alone on its own line and the `serve:` command. `query.mjs dashboard.json
   --chart <id>` prints the rows one chart will show, so a chart title can state what they show.
5. Optionally `check.mjs dist --shots shots` opens the page at 1280 and 390 px, light and
   dark, and fails on console errors, chart errors, empty panes or sideways scrolling; `--shots`
   writes one PNG per width and colour scheme to open and look at. It needs Playwright and a
   browser; without them it prints `check: skipped` and exits 0 (`--json` says `"skipped": true`,
   and a skipped run is not a pass).
6. Gives you the page path and URL, with one line per chart.

**What the page can do:**

- **Chart kinds:** bar, stacked-bar, grouped-bar, line, area, scatter, bubble, heatmap, histogram, boxplot and donut. The agent names the columns and the build writes the chart. Raw Vega-Lite still works for anything else. Reference: `make-dashboard/references/kinds.md`.
- **Views:** each card can switch between alternate views (sorted, share, 100%, area, boxplot, …) and a sortable Table view; `pair: true` shows two side by side.
- **Export:** every card has an Export menu for PNG, SVG and CSV.
- **Themes:** <!-- pa:themes:list -->`blueprint`, `brief`, `copper`, `depot`, `dusk`, `editorial`, `exposure`, `ink`, `mono`, `paper`, `poster`, `press`<!-- /pa:themes:list -->; `paper` is the default (see the [README](README.md#themes-and-art)). Ask for one, or pass `--theme <name>` to `build.mjs`. The page also has an icon toggle that cycles Auto, Light and Dark.
- **Live reload:** see below.

**Open the result:** double-click `dist/index.html` (it is one
self-contained file), or run the printed `serve:` command. Every chart card
has a *Query* disclosure with the SQL, the row count, the refresh time and
the first rows of the result.

**Live reload while you edit:**

```bash
node <skill-dir>/scripts/serve.mjs --watch dashboard.json --open
```

It rebuilds when you save the spec or a file source (csv, parquet, json, duckdb, sqlite) and reloads the page. Postgres and MySQL have no file to watch: add `--interval 60` (5 to 86400 seconds). The page has a *Rebuild now* button. A failed build shows a banner and keeps the last good page. `--out <dir>` (with `--watch`) puts the watched build somewhere other than `dist/`. A page opened from disk (`file://`) is static.

**Refresh the data:** rerun `node <skill-dir>/scripts/build.mjs
dashboard.json`. No agent is needed. For a schedule, copy the cron or launchd
recipe from `make-dashboard/references/refresh.md`. An agent shows you the schedule and installs it only after you say yes, and
you write the env file that holds a database password yourself.

**Databases:**

```json
"sources": {
  "shop": { "type": "sqlite", "path": "data/shop.db" },
  "wh":   { "type": "postgres", "env": "WAREHOUSE_URL" }
}
```

- Run `node <skill-dir>/scripts/setup.mjs dashboard.json` once, online. It
  downloads the signed DuckDB extensions those sources need from
  `extensions.duckdb.org`, and later builds load them and download nothing. A
  postgres or mysql build still connects, read-only, to your database.
- Query attached tables as `shop.orders` or `wh.public.orders`.
- Put the connection string in the environment (`export
  WAREHOUSE_URL=postgres://readonly@host/db`). The variable's name must end
  in `_URL` or `_DSN` or start with `PA_`; other names are refused. Use a
  **read-only** database role. Sources attach `READ_ONLY` either way.

**Data outside the project folder:** sources must live under the spec's
folder. Move or copy the data in, or, if you mean it, add `--allow-outside`
to the `validate` and `build` commands yourself. The agent is told never to
work around this.

## 3. Diagrams with make-diagram

**Ask:**

> Draw the checkout request path from the browser to the orders DB: a web
> app calls the checkout API, which writes to Postgres and charges the card
> through an external payment provider.

**What the agent does** (commands are `node <skill-dir>/scripts/…`, run from
your project folder):

1. Picks the type (`architecture`, `flow`, `sequence` or `state`) and writes
   `diagram.json`: nodes and edges, or participants and messages. There are
   no coordinates, colours or CSS in the spec; layout is automatic.
2. `icons.mjs search postgres` finds an icon ref (`brand:postgresql`) when one
   helps. Most kinds have a default icon; start, end, decision and choice are drawn as shapes and take none.
3. `validate.mjs diagram.json` checks the spec, then lays the diagram out and
   lints the geometry (text that does not fit, overlapping nodes). The agent
   fixes each `path: message` line until it prints `valid`.
4. `build.mjs diagram.json` writes one offline HTML file and prints `wrote <path>`, then
   the page's `file://` URL alone on its own line. With no `--out` the page goes to
   `$PA_OUTPUT_DIR` if that is set, else `<git root>/.scratch/<slug>.html` when the spec sits in
   a git repository, else `~/.agent/diagrams/<slug>.html`. `--out file.html` or `--out dir` overrides all of
   these; an `--out` that does not end in `.html` is a folder. A symlink at the page's path is replaced by the
   page, never written through, and in a git repository a symlink on the folder's path that leads outside it is refused
   (pass the folder's real path). Add `.scratch/` to `.gitignore`
   (the build prints a note when it is not ignored). `--theme <name>` overrides the spec's
   theme: one of <!-- pa:themes:list -->`blueprint`, `brief`, `copper`, `depot`, `dusk`, `editorial`, `exposure`, `ink`, `mono`, `paper`, `poster`, `press`<!-- /pa:themes:list -->; `blueprint` is the default. `--format svg --out diagram.svg` writes one standalone SVG
   instead, in the theme's light palette, with no browser.
5. `check.mjs <page>` opens the page at 1440 and 390 px and reports overflow,
   console errors, text that leaves its box, a node under the legend
   overlay, labels that draw below the legibility floor at fit, and a story that cannot
   reach its last beat. `--shots <dir>` also writes one PNG per width (390, 1280) and colour scheme;
   open them and look before you report. It needs Playwright and a browser (a full `npm ci --ignore-scripts` plus
   `npx playwright install chromium` in the skill folder). Without them it
   prints `check: skipped` with the doctor command to run
   (`doctor.mjs --for check --fix dev_deps` or `--fix chromium`) and exits 0.
   Building needs no browser.
6. Tells you the path, what the diagram shows, and that Play story (or `P`)
   opens beat 1, Space plays it, `E` explores and `F` is full screen.

**In the page:** wheel or pinch to zoom, drag to pan, `0` or double-click to
fit, `F` for full screen, `A` toggles edge-flow animation, and the toolbar
exports SVG or PNG, and an icon toggle cycles auto, light and dark. **Play story**
(`P`) opens beat 1 and Space plays: the camera follows each hop, a dot travels
along the edge, and the caption bar shows the beat's title and sentence. The
transport bar has previous and next beat or chapter, a scrubber, speed (0.5x to
2x) and loop; arrows, Page Up/Down, Home and End step, and `Esc` leaves.
**Explore** (`E`): click a node or edge for its details (kind, note, detail,
what it sends and receives), shift-click a second node for the shortest route,
and `/` finds nodes by name. Reduced-motion settings turn the dot, the glides
and `autoplay` off.

**Stories:** write `stories`, up to 8 named chapters with 60 beats in all.
Each beat has a `title`, an optional `caption`, and one target: an `edge` id,
a `from`/`to` pair, or `focus` ids. One story for the main path and one per
side path (the retry, the failure) reads best; `"autoplay": true` starts the
player when the page opens. Nodes and participants may also carry one `emoji`
(drawn in the icon tile) and a `detail` (up to 400 characters, shown in
Explore). Leave `stories` out and the build makes one beat per layout layer
(one per message in a sequence). The older `steps` form still works but cannot
be mixed with `stories`.

**Keep it readable:** labels are nouns, edge labels are verbs, and about 12
nodes per diagram reads best. Past that, ask for two diagrams. Hard limits are
60 nodes, 120 edges, 12 participants and 60 messages.

**Reference:** every field is in `make-diagram/references/schema.md`, the
kinds and icons in `references/kinds.md`, and one working file per type in
`references/examples/`.

## 4. Explainers with make-explainer

**Ask:**

> Recap this branch for review, with a manual test checklist for the parts a
> person still has to try.

(or "explain how our cache works as a five-slide deck", "make a test checklist
for the login change", "turn this plan into a one-page explainer")

**What the agent does** (commands are `node <skill-dir>/scripts/…`, run from
your project folder):

1. For a branch, `gather.mjs git --out facts.json` reads the committed
   work: commits, files changed with line counts and renames, test files and
   the date. `--repo <folder>` reads another checkout; `--base` defaults to
   `main`, then `master`, preferring origin's copy when it is ahead. It does
   not run commands from the repository's own git config, so it refuses a
   partial clone (made with `--filter`; use a full clone) and needs git 2.26
   or later. When that config defines a filter driver, a git-lfs extension or a
   hook (a hook only as defence in depth), holds a value or a key that git-lfs
   could read as an extension, or cannot be read (an empty `.git/config` is one
   cause), or the work tree has a `.lfsconfig`, it skips the
   uncommitted-changes check (`dirty` is `null`, with a warning); the same when
   `git status` itself fails. It reads that config as raw bytes, so a name that
   is not valid text cannot hide a setting. It refuses a repository whose work
   tree does not contain the folder you gave, and counts untracked files whatever `status.showUntrackedFiles` says. Each git call runs with `core.fsmonitor` and the
   repository's hooks off, only the absolute entries of your PATH that lie outside the repository (up to the nearest `.git`; see the 2.5.1 limits in the changelog), and a relative `HOME`, `XDG_CONFIG_HOME`,
   `GIT_CONFIG_GLOBAL`, `GIT_CONFIG_SYSTEM` or `GIT_EXEC_PATH` dropped; git is
   stopped after 60 seconds (a filter it started may run on). Your own global
   filter drivers still run on the files the repository's attributes select, in
   that repository's folder. The PATH rule covers git only: make-motion's ffmpeg
   and the doctor look programs up on your PATH as it is, so keep `.`, relative entries and folders of the repository off PATH. A folder whose name ends in a space is not handled.
   This lowers the risk; run a repository you expect to be hostile in a sandbox.
2. `scaffold.mjs recap --facts facts.json --out explainer.json` writes a starter
   file (also `checklist`, `concept` and `slides`). `concept` and `slides` take no facts. Without `--facts`, `recap` is a shorter skeleton (tl;dr, how it works, risks: no numbers, files or timeline) and `checklist` has one TODO area group plus the regression group.
   The numbers, file list, timeline and checklist groups are filled in; every
   sentence is a `TODO: …` string. With no preset, the agent writes the file
   from the section list. `--out` refuses a file that already exists, because it may
   be filled in; edit that file in place, or pass `--force` to replace it.
3. The agent reads the changed files and replaces each `TODO:` with prose.
   Section titles state the finding ("Search now ignores case"), not a label.
4. `validate.mjs explainer.json` checks the schema and limits, file references,
   the embedded diagrams and charts, and the prose rules. It fails on leftover
   `TODO:` text, filler phrases ("leverage", "seamless", "delve"), titles
   numbered like `01` or ending in an exclamation mark, and (for slides) a slide with more
   than 6 points, 8 table rows, 12 code lines or 80 words. Each line is a JSON
   path, the problem and the fix; `--strict` turns the length caps into errors; without it text over the soft caps only warns (exit 0): title 8 words, label 4 words, paragraph 3 sentences or 60 words, text section 120 words, card text 30 words, list item 20 words, page prose 900 words (1,800 on a plan page), `tldr` 3 points. Emoji are allowed; dense emoji only warn: a prose string with 3 or more at more than 1 per 40 characters, or a section title with more than 3. Three or more sections of one type in a row also warn, once per run at its third section (`sections[2]: 5 motion sections in a row (sections 1 to 5); a page of one repeated block reads as a list: merge some, or put a different kind of section between them`); `--strict` does not make it an error, and a run of `decision`, `approval` or `question` sections, which a plan puts in runs, is left alone. Each warning names the section; resolve them before building where you can.
5. `build.mjs explainer.json` writes one HTML file and prints its path, then the page's `file://` URL
   alone on the last line. With no `--out` the page goes to `$PA_OUTPUT_DIR` if that is set, else
   `<git root>/.scratch/<slug>.html` when the spec sits in a git repository (add `.scratch/` to
   `.gitignore`), else `~/.agent/diagrams/`; to keep the page next to the spec in a project, pass
   `--out ./<name>.html`. `--out file.html` or `--out dir` overrides all of these. `--strict` is the same as
   in validate. `--md` also writes the markdown twin of the checklist sections (`<name>.md`) next to
   the page and is an error when the spec has no checklist. `--theme <name>` overrides the spec's
   theme: one of <!-- pa:themes:list -->`blueprint`, `brief`, `copper`, `depot`, `dusk`, `editorial`, `exposure`, `ink`, `mono`, `paper`, `poster`, `press`<!-- /pa:themes:list -->; `dusk` is the default (see [Choosing a theme](#choosing-a-theme)); `--model`, `--effort` and `--agent` set the
   provenance stamp (see [section 8](#8-what-every-page-carries)). A video or an interactive chart adds a
   `<name>.assets/` folder beside the page: keep them together.
   `--image-api <https-endpoint>` is an optional extra described
   [below](#optional-hero-image); without it the build never uses the network.
6. Optionally runs `check.mjs <page>`, which opens the page at 1280, 390 and 1800 px and
   fails on console errors or warnings, sideways scrolling, elements wider than the page,
   content clipped sideways inside a slide, a deck that cannot
   reach its last slide with the arrow keys, a number and its unit that wrap across two lines,
   a KPI value wider than its tile, a checklist whose ticks are not saved, or a diagram Present overlay that
   will not close on Esc. A page with a Simple English toggle is measured again with the toggle
   pressed, and those problems say "(simple)". Any story page (with a scroll moment or without
   one) or stages deck gets three more
   passes: a motion pass that scrolls each pinned stage at five stops (1280 and 390 px) and fails
   a page that never arms, a stage that stalls, a progress value that does not start near 0,
   or text, a caption, a link or a button that is hidden, faded or out of reach at a stop, or
   a heading with another element over it; a pass with JavaScript off, where every word must show and
   nothing may stick; and a print pass, where nothing may pin. A story page with no moment has
   no stage to scroll, so these passes judge its sections and its haze. They judge the progress and the
   pin, not the effect: whether a path draws, a reel slides or a veil blurs well is for you to
   see in the `--shots` PNGs, which add one `scroll-<width>-<stop>.png` per stop.
   `--shots <dir>` writes one PNG per width (390, 1280)
   and colour scheme to open and look at. It needs Playwright and a browser (a full `npm ci --ignore-scripts` plus
   `npx playwright install chromium` in the skill folder); without them it prints
   `check: skipped` with the doctor command to run
   (`doctor.mjs --for check --fix dev_deps` or `--fix chromium`) and exits 0.
7. Tells you the path and what the page shows.

**Presets:** `recap` (tl;dr, numbers, how it works, files changed, timeline,
risks), `checklist` (a group per area of changed files, a regression group, an
intro and "If something fails"), `concept` (tl;dr, explanation, cards, steps),
`slides` (a deck), `plan` (a plan that explains before it asks, which the
reviewer answers on the page, see below). **Sections** (26): `tldr`, `text`,
`kpis`, `cards`, `table`, `risks`, `files`, `steps`, `timeline`, `compare`, `callout`, `quote`, `code`, `diff` (a unified diff,
one marked row per line),
`details`, `checklist`, `diagram`, `chart`, `motion`, `scene`, `image`, and
for plans `decision`, `approval`, `question`, `review`, `verdict`.

**Scroll stories (opt-in).** Add `"layout": "story"` to a page that is read top to bottom (a branch recap, a case, a launch)
and each section rises in once as it arrives. One section, or the hero, may also carry
`"scroll": { "moment": "<name>", "length": <svh> }` and pin for that many screen heights (120 to 600, default 300) while
the reader scrolls through it. The moments are `path` (a line draws itself through `steps` or a `timeline`), `reel`
(three or more `cards` travel sideways), `build` (a static `chart` builds: bars grow, lines wipe in), `story` (a
`diagram` story plays beat by beat as you scroll) and `layers` (the hero art drawn as a layered stage, `"hero":
{ "scroll": { "moment": "layers" } }`, `dusk` theme only). A page carries one moment. Scrolling stays the browser's own,
and without JavaScript, under reduced motion and in print a staged section is the ordinary section. A slides spec may
set `"deck": { "scroll": "stages", "transition": "blur" | "scale" | "clip" }` so each slide is covered by the next as you
scroll (`blur` is the default); keys, the outline, links and Present work as before. The fields and the main errors are in
`make-explainer/references/schema.md` ("Story layout").

A checklist item can carry `tags` (up to four free labels, next to the `regression` or `device` tag), `steps` (what to do,
in order, as a numbered list under the item) and `expect` (a "You should see" line); a group can carry an `intro`
("read this first"). Editing an item's `steps` or `expect` does not reset its tick; editing its `text` does.

**Plan mode.** Ask for a plan, proposal or design to be reviewed and answered.
`scaffold.mjs plan --title "…" --out plan.json` writes a starter that
explains before it asks: a summary, three numbers, a card per workstream, goals,
every workstream's tasks in one steps section, a table of choices
already made, a diagram, phases and risks, then a decision, an approval, a
question, "review these first" and last the reviewer's overall verdict control.
Validate warns when a decision, approval or question comes before any steps, cards,
table, files or text section. A plan page may hold 1,800 words of prose, not 900.
The agent replaces each `TODO:` and builds the page, which defaults to the `mono`
theme (`--theme brief` for the executive look). The reviewer picks one option per decision, approves,
asks for changes or rejects each approval, answers each question, gives an
overall verdict and a name, then presses Copy answers or Download
`plan-answers.json`, or Save as HTML. Answers are saved in the reviewer's browser, keyed by the
plan's `key` and a hash of its content, so answers to an edited plan are
flagged instead of reused. If the browser's storage is full, saved answers still appear and can be exported (a
checklist's saved ticks still appear too), and the not-saved warning shows. A change that cannot be saved stays on the
page, and the next save that works carries it and clears the warning. A tab that loaded saved answers from a full store
receives answers another tab saves, except for items you changed there and have not saved yet. Pages built before
2.5.1, and files already downloaded with Save as HTML, keep the old behaviour; rebuild the page, then open it at the
same address in the browser that still holds your answers, or enter them again.
**Save as HTML** is a button in the sticky contents
menu on the left (a corner button on a phone, or on a page too short for a
menu): it downloads `<key>-answered.html`, this same page with the answers put
inside it. Opening that file shows the answers again, in any browser, with no
storage needed, so it can be kept, shared with others or handed to the agent. If this
browser already holds a newer answer for the same plan (or one written before saved
pages existed), that answer wins; otherwise the file's answers are shown, and nothing
is written to this browser until the reader changes something. Until that first save succeeds,
answers carried only in the file stay on the form when a second tab saves a partial review.
Edits from another tab appear here, including deliberate clears. The first successful save
combines both reviews, with items edited here taking precedence. The agent reads the
answers as they were saved in the file, not what a browser shows later. The reviewer's
theme choice is not baked into the file. A saved page is a full web page, not inert
JSON: open one only if you trust whoever sent it, and give it to the agent only through
`answers.mjs`. The agent
never reads a file directly: it runs `answers.mjs plan.json plan-answers.json`
or `answers.mjs plan.json <key>-answered.html`
(add `--json` for machine-readable output), which exits 0 for valid answers, 1
for problems and 2 for a usage error, and acts only on a summary that does not
start with `INVALID ANSWERS`. If the answers come back pasted into a chat,
write them unchanged to `plan-answers.json` first. A worked example is
`references/examples/plan.explainer.json`.

**Embedding other skills:**

- `diagram`: an inline make-diagram spec, or the path to a `*.diagram.json` in
  the same folder. It gets hover tracing and a Present button. The page's
  theme wins over a theme in the diagram (a warning says so).
- `chart`: either rows written inline (up to 500) with a `kind`, `x` and `y`,
  or a make-dashboard `dashboard.json` plus a chart id. The page draws a
  static SVG, light and dark, with a data table. `interactive: true` also
  builds the dashboard next to the page and links it. Local files only: a
  dashboard with a Postgres or MySQL source is refused.
- `motion`: an `.mp4` (up to 50 MB), or a make-motion film (version 2, a
  `film.json`) rendered during the build (needs make-motion, ffmpeg and Chromium; set
  `PA_MOTION_TIMEOUT_MS` for a long render). A version 1 spec is refused with
  the validator's own sentence. The video never autoplays.
- `scene`: an inline make-scene spec, or the path to a `.json` (up to 1 MB), drawn
  as an interactive 3D view in a fixed frame that renders only while visible.
  At most 4 per page. The page's theme wins over the scene's. Decks and print
  show its data table (or the 2D drawing of a lift).
- These need `make-diagram` and `make-dashboard` installed beside
  `make-explainer` (the installer adds them; see the install table), and
  `make-scene` for a `scene` section.

**Labels:** any section may carry a `label` of up to 4 words ("Eval results").
The contents list and a small eyebrow above the heading use it; `title` stays
the finding sentence. Without a label the contents list falls back to the title.
A label shows on every section that has a `title`, except a `callout`, and on a
leading `tldr`'s hero card even without a title. `scaffold.mjs` adds a label
placeholder (`TODO: 2-4 word label`) to each section; the agent fills it in.

**In the page:** the page opens with a hero (title, subtitle, meta chips and the
leading `tldr` as a card with an accent rule), then the numbers; sections
alternate onto a surface band. Text sections keep a reading width; wide ones (numbers, cards, tables, charts,
diagrams, scenes, images, clips, comparisons and risks) fill the column; a quote runs full width as an
inverted band; two or more clips or images in a row become one band with aligned pairs; and a theme that draws a
section numeral (`dusk`, `press`, `poster`, `depot` and `copper` do) puts it only on a titled wide section, never on a quote. A contents list from four sections up, copy
buttons on code, an icon theme toggle, print styles. **Checklists** save their ticks in your browser
(per `key`), show a progress bar and per-group counts, and Reset asks before it
clears. A tick follows its item if the list is reordered; editing an item's
text clears that item. The `intro` ("What's in this branch") lists every
feature and every fix from review, so a tester needs no PR. **Slides** use the
arrow keys, Space, Page Up and Page Down, Home and End; `O` opens an outline,
`#slide-3` opens slide 3, the last slide is remembered, and printing gives one
slide per page.

### Choosing a theme

make-explainer follows these rules (a make-motion film has a look, not a theme; see
[section 5](#5-videos-with-make-motion)):

1. A theme you name wins: `--theme poster`, or "use poster" in the prompt.
2. Otherwise the agent picks one from the prompt and says which and why in one
   line: `press` for dense docs, long reads, changelogs and branch recaps;
   `poster` for launch decks, pitches, demos and energetic clips; `dusk` for
   everything else, or when it is unclear.
3. If the prompt fits two themes equally, the agent asks once and lists the
   three with a one-line feel each (`dusk` soft and warm, `press` calm print,
   `poster` loud and condensed). If it cannot ask, it uses `dusk`.

Every theme, and what it suits:

<!-- pa:themes:guide -->
- `blueprint`: When you name it; make-diagram's default.
- `brief`: Decision briefs and sign-off pages.
- `copper`: Plans, reviews and walkthroughs that want a sturdy, material look; anything physical, built or weathered.
- `depot`: Timetables, status boards, release trains, runbooks, rollouts and anything with a departure.
- `dusk`: Anything; the default for make-explainer.
- `editorial`: When you name it.
- `exposure`: Photography and lab notes, experiments and measurements, test runs, benchmarks and anything timed or exposed.
- `ink`: When you name it.
- `mono`: Technical pages and plans.
- `paper`: When you name it; dashboards.
- `poster`: Launch decks, pitches, demos, energetic clips.
- `press`: Dense docs, long reads, changelogs, branch recaps.
<!-- /pa:themes:guide -->

Themes other than `dusk`, `press` and `poster` are used only when you name them (`mono` and `brief` are meant for plan pages; a `plan` defaults to `mono`), except the new `depot` (operations, schedules, status boards, transport), `exposure` (research, imaging, measurement, before and after) and `copper` (craft, materials, hardware, things that age), which the agent may also pick when the subject clearly matches, saying which and why in one line. In `dusk`, `press`, `poster`, `depot` and `copper` the page hero and a deck's title and
closing slides carry procedural art drawn from the title: no network, and the
same title gives the same picture. The other themes draw their own art on a deck's title and closing slides only; their page hero carries none.

### Optional hero image

`build.mjs explainer.json --image-api <https-endpoint>` swaps the page hero's
art for a picture from an image service you choose. It is off by default.
Before you use it:

- **Data leaves your machine.** The page title and subtitle are sent to that
  host; the build says so on stderr before it sends.
- **It may cost money.** Each build with the flag is one request your service
  may bill. Rebuild without the flag to stop.
- **Your key**, in `PA_IMAGE_API_KEY`. It is never written to the page.
- **Page hero only**, and only in a theme that draws hero art (`dusk`, `press`, `poster`, `copper` or `depot`). A deck, any
  other theme, or a story page with a `layers` hero is refused (exit 2) before anything is sent.

Any failure stops the build with exit 2; there is no silent fallback. The
picture is inlined, so the page stays one offline file. The request and reply
format is in `make-explainer/references/schema.md` ("Hero image from an image
API").

**Reference:** every field is in `make-explainer/references/schema.md` and
`sections.md`, the banned phrases in `style.md`, and one working file per
preset in `references/examples/`.

## 5. Videos with make-motion

make-motion 2 reads version 2 films only: a script of shots in one JSON file, `film.json`. A version 1 spec (one with `scenes`) is refused with a pointer to `skills/make-motion/references/migrating.md`, which says what each version 1 feature became and what is not in 2.0. The films in the gallery and on the site were made with make-motion 2.

**Ask:**

> Make a 10-second explainer: "Q3 revenue up 18%" with a counter, then a bar
> chart of Q1 32M, Q2 35.7M, Q3 42.1M with Q3 highlighted.

**What the agent does:**

1. Asks one intake round (see below), then writes `film.json`: `{ "version": 2, "shots": [...] }`. Each shot has an `id`, a `show` (its kind: `statement`, `number`, `chart` and so on) and usually a `say`, the sentence that narrates it. A shot lasts as long as its narration takes at the mode's pace, plus a short tail.
2. `make.mjs film.json --outline` checks the film and prints each shot with its start, end and narration, with no browser. The agent fixes every line it prints (`<json.path>: <message>`).
3. `make.mjs film.json --json` validates the film, reviews every shot in a browser, writes review sheets (one PNG per shot and one strip per cut) and renders the MP4. Findings are `mechanical` (a JSON path and a message: change it and run again) or `creative` (a call for the agent, never a failure). The agent opens each sheet, writes `review.md` and fixes the film until `ok` is true.
4. Offers `make.mjs film.json --preview --open`, a local page on `127.0.0.1` with a scrubber. It keeps running until you stop it. When you edit the film the page reloads on its own and comes back to the same frame and the same play or pause state; if the edit made the film shorter than that frame, it holds at the new last frame.
5. The MP4 lands in `out/<name>.mp4` beside the film, and the sheets in `out/<name>.sheets/`. Two renders of the same film and media give the same frames on the same machine, browser build and fonts; the MP4's `comment` tag carries the build date, so the files differ by day unless `SOURCE_DATE_EPOCH` is set. Exit 0 is ok, 1 findings or an invalid film, 2 usage or machine trouble, 130 interrupted.

**Colour and the file check.** The MP4 is converted to BT.709 and tagged `bt709`, limited range, on both capture paths (fast and `--exact`); `ffprobe` shows `color_space`, `color_primaries` and `color_transfer` as `bt709` and `color_range` as `tv`. An MP4 you rendered before 2.3.0 keeps its old tags until you render it again. After the encode the render decodes the file: one that holds fewer or more frames than the timeline, or whose picture is blank, is an error (`render check: …`) and leaves no MP4. A render stage (draw, capture, encode or check) that gives no answer for 120 s stops with `render stalled in the <stage> stage at frame N of M` and the last page messages; run again, and with `--workers 1` if it keeps happening. The report's `timing` says where the time went.

**Looks and kinds.** A look is the whole style of the film. There are seven (`node <skill-dir>/scripts/make.mjs --list looks`): `desk` (editorial paper collage, the default of `pro`), `pop` (short-form caption collage, the default of `viral`), `cosmos`, `ledger`, `poster`, `keynote` and `marker`, a whiteboard time-lapse in which a hand draws every stroke. A prompt that asks for a whiteboard or a hand-drawn look sets `marker`. A kind is one idea on screen. There are sixteen (`--list kinds` prints each with its fields and one example to copy): `statement`, `number`, `clipping`, `end`, `list`, `quote`, `compare`, `chart`, `media`, `screen`, `map`, `diagram`, `timeline`, `code`, `feed` and `free`. Some looks park a kind (it renders with a note) or exclude it (it is refused, with the looks that have it); the table is in `skills/make-motion/SKILL.md` and `README.md`. `--list` also takes `modes`, `devices`, `moves`, `cuts`, `fields` and `voices`.

**The intake round.** Before it writes the film the agent asks once, in one message, listing each option with its default: `mode` (`pro`, a calm 16:9 explainer, or `viral`, a fast 9:16 short for Reels, TikTok and Shorts), `look`, `format` (`16:9`, `9:16`, `1:1` or `4:5`), `length` (about 30 s for `pro`, 15 s for `viral`), `assets` (none), `voice` (off), `music` (none), `sound` (none in `pro`) and `ask` (a closing line, none). Answer all of it in one reply, or say "defaults". An option your prompt already settles ("a vertical short", "with a voiceover") is not asked again. A run that cannot pause for an answer (`claude -p`, `codex exec`, an eval) skips the round and builds with the defaults, and its final report carries one line naming what it used:
`intake: skipped (<reason>); values used: mode pro, look desk, format 16:9, length 30 s, assets none, voice off, music none, sound off, ask none`
(the values shown are the defaults; a value your prompt settled appears instead).

**The storyboard.** For a film over 20 s, after the intake round, the agent runs `storyboard.mjs film.json --out plan.json`. That writes a make-explainer plan page for you to answer before the film is built. The step is skipped, with one line in the final report (`storyboard: skipped (<reason>)`), for a film of 20 s or less, when make-explainer is not installed beside make-motion, and under `claude -p`, `codex exec`, `copilot -p`, an eval, or any run that cannot pause for an answer (the agent passes `--non-interactive`). A skip is never an error: the film is built directly. To show the shots drawn on that page, run `make.mjs film.json --sheets-only --estimated --out <name>.mp4` first (no voice is made, nothing is rendered, and the strips land in `<name>.sheets/board/`), then `storyboard.mjs film.json --out plan.json --stills <name>.sheets/board`: each strip is copied beside the plan and shown after the shots, and the page says the timing is estimated. `--stills <dir>` takes the `board/` folder that run wrote; a folder with no strip, a strip over 1.5 MB or a strip that is a link is exit 2.

**Narration and anchors.** `say` is the narration, written for the ear: short sentences, one idea each, with `*word*` marking the few words that carry the point. An `on` list ties a device (a circle, a highlight, an arrow) to a spoken word: `{ "at": "word:query", "do": "highlight", "target": "region:query" }`. `cut` on a shot names how the film arrives at it (`--list cuts`). A cut can take `at`, a target of the shot it leaves (a name an `on` event's `target` takes there): `{ "type": "iris", "at": "region:figure" }` opens the next shot from that part of the picture instead of the centre, and so do `zoom` and `flood`, a colour that floods the outgoing shot as a growing circle before the next shot opens from the same point (every look accepts it; only `pop` and `poster` list it among their preferred cuts). A name the shot lacks is an error that lists the names it has. A layer or shader cut keeps the outgoing shot moving through the cut (`crossfade`, `fade`, `wipe`, `iris`, `zoom`, `blur`, `flood` and the shader cuts); a node cut (`cut`, `slide`, `cover`, `punch`, `match`, `erase`) holds its last frame. A shot's `narration` takes `{ "lead", "trail" }`, 0 to 1.5 s: `lead` starts the voice before the shot's picture and `trail` lets it run into the next shot's picture, so a cut can land mid-sentence. The cut moves and the sound does not, and captions follow what is heard. `make.mjs film.json --phonemes` prints how each sentence will be read, so a word with two readings (resume and résumé, lead, read) can be respelled in the `say` text.

**Audio is opt-in.** The agent adds a `voice`, `music` or `sound` only when you ask for sound ("with a voiceover", "with background music from music.mp3"). A prompt that says nothing about sound renders silent. In `viral` mode the designed cues play unless the film says `"sound": "off"`.

- **Voiceover.** `"voice": { "name": "af_heart" }` at the root; the narration is made on this machine. The agent asks once to install the voice package (about 313 MB, `doctor --fix kokoro`, measured with `du -sk` after `npm ci --ignore-scripts` of the 18 packages of `optional/voice/package-lock.json`, 305828 KiB, on 2026-12-02) and a model of about 93 MB, downloaded once on first use (the five pinned files total 92,886,949 bytes; one pinned commit, each file SHA-256 checked). `make.mjs --list voices` prints the voices without loading the model. The only claim this document makes about the voice is a measured one: on the held-out fixture lines (13 word starts that follow a silence, `node skills/make-motion/scripts/v2/voice/accuracy.mjs --json --speed 1`, 2026-11-18), the predicted start was a median 9 ms from the onset ffmpeg's silence detector found (90th percentile 27 ms, worst 250 ms). Nobody has listened to the audio, so the agent says what the run printed and never that it sounds right.
- **Music.** `"music": { "bed": "pulse", "bpm": 92 }` (a synthesised bed: `pulse`, `drift` or `tape`) or a file you supply, `"music": { "src": "data/music.wav" }`. `beats.mjs data/music.wav` finds the beat grid of a music file with a local detector and writes `data/music.beats.json`; name it in `music.beats` and set `music.snap` so the cuts move onto the beats. It exits 1 with `no steady beat found` when the track has none; `--bpm` forces a tempo when the detector picks the wrong one. `--no-music` renders the film without its music, for a second delivery with no bed or track: the music is still planned, so the cuts stay where `music.snap` put them and the picture is the same film (it does nothing on a film with no music, and says so).
- **Cues.** `"sound": "on"` turns on the designed cues, synthesised on this machine (`pop`, `click`, `whoosh`, `chime`, `impact`, `riser`, `swoosh`, `drop`, `ding`, `sub`, `paper`, `marker`, `erase`); a `cues` list, `[{ "at": 2.5, "cue": "pop" }]`, places your own. `audio` adds extra sound files, `[{ "src": "ding.wav", "at": 3 }]`. A cue that sounds more than once rotates through three takes in time order (the first as it was, the second a little higher, the third a little lower, each with its own noise), so a repeated whoosh does not sound stamped.
- **Overlays.** `"overlays": { "logo": { "src": "assets/logo.png", "corner": "top-right" }, "progress": true }` puts a logo and a progress bar over the film itself: they are drawn after the cut, so no transition moves, fades or breaks them. The logo is a picture inside the film's folder; the bar fills from left to right over the film's length, on the frame's edge. A progress bar changes every frame, so held frames are not reused and the render captures every frame, which takes longer. The look decides the corner, size and colours, and `marker` draws no bar. The fields are in `skills/make-motion/references/schema.md` under Overlays.
- **Captions** are a separate switch, `"captions": true`, off by default. `--subtitles srt` (or `vtt`) writes a subtitle file, one cue per sentence, or one per word with `--subtitle-words`; no caption file is read.

**What the review says.** A finding is `mechanical` (a JSON path to change; it fails the run) or `creative` (a call for the agent; it never fails the run). Each names the `rule` that raised it, and carries `suggest` when the rule has a fix value that can be computed (a text colour, a size factor, the cuts a look allows). The creative rules judge how a film looks: `dead-space` (an empty band that reaches 35% of the safe area, 40% in `desk` and `ledger`), `scale-contrast` (a hero that leads but fills under half of it), `cut-variety` (over two thirds of the cuts are one type), `sameness` (three shots in a row of one kind, cut or move), `overlay-covers` (text under the logo) and `poster-read` (the poster's biggest line is unreadable as a thumbnail). A film keeps only the first few of each, and the last says how many were left out. `skills/make-motion/references/rules.md` lists every rule with its fix value and the evidence for its number, and `references/calibration.md` records how the four composition and outline thresholds were chosen on the example films.

**More from the same command.**

- `make.mjs film.json --poster 4.5` writes one still instead of the MP4 (`--poster-out <file>.jpg` names it). The time can also be a shot id, `rows@end-0.5` (a place in a shot) or an anchor across the film such as `end-1` (`skills/make-motion/references/tools.md`).
- `make.mjs film.json --inspect rows@end` writes one frame as a PNG and a JSON dump of its nodes (sizes, boxes, which cut it is inside) into `out/film.inspect/`; no MP4. `--shot rows` and `--range rows@1..rows@end` review and write the sheets of one shot or range of film time, and a silent MP4 of it, so a fix to one shot is checked without a whole-film pass; `loop`, `cut-variety` and `sameness` need the whole film and are left out of a slice (`skills/make-motion/references/tools.md`).
- `locate.mjs shot.png --out locate` draws numbered strips of a picture; name the strips and cells the target touches (`--cols`, `--rows`, `--cells`) and it prints the `[x, y, w, h]` box a `clipping` shot's `regions` takes.
- `make.mjs film.json --compare-looks rows` draws the shot `rows` in every look that can draw it, four across on one PNG (`out/film.looks.png`), each cell stamped with its look; a look that cannot draw the shot is a flat cell that says why. No voice is made and no MP4 is written. `--list moves` prints each look's motion for a move with its `bounce` and how long the viewer sees it move (`visible`); a move's ease may be a name, `spring(…)`, `cubic-bezier(…)` or `steps(…)`.
- `measure.mjs reference.mp4 [--json]` reads one video file on this machine and prints what it measured (duration, size, frame rate, how many cuts, the median, shortest and longest shot, loudness and true peak) and what it only guessed (`mode`, `pace`), to pace a film like it. Local files only; it writes nothing and copies nothing from the video.
- `--workers 4` (or `auto`) captures frames in parallel. `--exact` captures every frame as a PNG. `--sheets-only` writes the review sheets and encodes nothing. In a single-film `--json` report every file path is absolute.
- **One video per row.** Declare `vars` in the film, `{ "name": { "type": "string", "default": "Ada" } }`, write `{{name}}` where a value goes, put the values in a JSON array of objects, and run `make.mjs film.json --batch rows.json --out "renders/{name}.mp4"`. The `--out` needs `{index}` or a `{var}`.
- **Footage and pictures.** A `media` shot places a picture or a clip from the project folder (`src`, and for a clip `in`, `out` and `muted`). A `clipping` shot shows a screenshot with highlighted regions. A `cutout` device places a picture with transparency; `cutout.mjs photo.png` makes one locally after a one-time install the agent asks about (the package, installed with `--ignore-scripts`, and a one-time 25 MB MODNet model download, pinned and SHA-256 checked, so a film has two model downloads in all: this one and the voice model).
- `--model`, `--effort` and `--agent` set the provenance stamp; `--no-provenance` (or `"provenance": false` in the film) leaves the authoring tags out of the MP4.
- Finished films to copy are in `skills/make-motion/references/examples/v2/` (30 of them; `how-it-works.json` is an 88 s voiced film about how a film is made). The fields every film and shot take, the report and the exit codes are in `references/schema.md`; how to write for the picture is in `references/story.md`; what gives each look away is in `references/tells.md`; how each type of film is built is in `references/types/` (`explainer.md`, `data.md`, `vertical.md`); and the other references (`rules.md`, `calibration.md`, `reviewing.md`, `tools.md`, `broll.md`, `music.md`) are listed in `skills/make-motion/README.md`.
- **Look data.** A look gives a statement an entrance of its own: `cosmos` brings a word in letter by letter (`letters`) and `desk` brings each line in as one block (`lines`), neither in `viral`. They are part of the look, not film fields.

**Not in 2.0.** Lottie, the shared themes and `--theme`, the 38 blocks, scenes with elements and keyframes, colour grades, a caption file as input, the recorded `kenney:` cues, `"beat:<n>"` times, `voice.mjs` as its own command, and `--contact-sheet`, `--quality`, `--fps`, `--size`, `--loudness` and `--true-peak` (each refused with a hint). `references/migrating.md` says what replaces each one.

## 6. 3D scenes with make-scene

**Ask:**

> Show our commits per week per folder as a 3D city, with a tour of the busiest
> weeks.

**What the agent does:**

1. Gets the data. Rows it already has go in `data.rows`; a CSV goes in `data.csv`
   with `columns`; for git history, `rows.mjs git --weeks 12` writes
   `scene-rows.json` (commits per top-level folder per ISO week), which the spec
   reads as `data.file`. Like `gather.mjs`, it refuses a partial clone and an
   older git than 2.26, uses only the absolute entries of your PATH that lie outside the repository (up to the nearest `.git`; see the 2.5.1 limits in the changelog), and stops git after 60 seconds (a filter it started
   may run on). It reads a bare or mirror clone you name.
2. Writes `scene.json`: a title, `data` (rows of `group`, `t`, `value`) or a
   `lift`, an optional `world` and a `tour` of up to 12 camera stops. It copies
   the closest file in `references/examples/`.
3. `validate.mjs scene.json` until it prints `valid`. Each line is a JSON path,
   the problem and the fix.
4. `build.mjs scene.json` writes one HTML file and prints `wrote <path>`, then the page's
   `file://` URL alone on its own line, then an
   **alternatives table**: each world, why it fits, the page size, a render
   weight and the exact command to switch. The agent shows you that table
   unchanged. With no `--out` the page goes to `$PA_OUTPUT_DIR` if that is set, else
   `<git root>/.scratch/<slug>.html` for a spec inside a git repository, else `~/.agent/diagrams/`;
   `--out file.html` or `--out dir` overrides all of these. `--theme <name>` overrides the spec's
   theme (default `dusk`). `--fragment` writes `<slug>.fragment.html` instead: the scene's css, host,
   runtime and mount call, to paste into another page.
5. Optionally runs `check.mjs <page>`, which opens the page at 1440 and 390 px
   and fails on console errors, overflow, a blank canvas, a fallback data table that
   stays visible once WebGL runs, or a tour that cannot reach its last beat. `--shots <dir>`
   also checks the dark scheme and writes PNGs, one per width and scheme and one per tour beat:
   open them and look. It needs Playwright and a browser, and a browser with WebGL; without them it
   prints `check: skipped` and exits 0.

**Worlds** (from `data`): `city` (a district per group, buildings by `t`, height
is value), `forest` (a tree per group, branches by `t`, leaf size is value; a
`parent` grows a sub-tree), `galaxy` (a star per group, planets by `t`, links
draw light trails) and `terrain` (a group by `t` grid as a landscape; needs `t`
on every row and one row per group and `t`). The build picks the one that fits
the data (links: galaxy; parents: forest; a mostly full grid of plain numbers: terrain;
else city, so dates and weeks, even a full grid, start as a city and offer
terrain as an alternative) unless the spec sets `world`.

**Lifts** (instead of `data`): `{ "diagram": "flow.diagram.json" }` redraws a
make-diagram diagram as blocks and tubes on a floor and replays its stories
along the edges; `{ "dashboard": "dashboard.json", "chart": "<id>" }` redraws
one chart (bar, stacked, grouped, histogram, line, area, scatter, bubble,
heatmap or donut) as towers, ribbons, spheres or a surface. Boxplot and
hand-written Vega-Lite charts are not liftable. A lift needs make-diagram or
make-dashboard installed beside make-scene.

**Switching costs no model tokens.** Pick another row of the table and run its
command, which is the same build (same `--out`, `--theme` and
`--allow-outside`) with `--world <world>`. It rewrites `world` in
`scene.json` and builds again.

**Data rules.** One source: `data.rows`, `data.file` or `data.csv` with
`columns`; local files only. `group` is free text up to 48 characters, `value`
is 0 or more, at most 2000 rows and 24 groups. Give `t` sortable values:
numbers, ISO dates, zero-padded ISO weeks (`2026-W09`) or months; a string `t`
sorts as text. Tour `focus` names a group or row label (or a node id in a
diagram lift).

**In the page:** drag, scroll or pinch to orbit and zoom (it auto-orbits until
you touch it); hover or tap for the exact label and value; the Explore list
flies to any group or item; Play or Space runs the tour and the arrow keys step
the beats; `F` is full screen; PNG export saves the current view. Without WebGL
the page shows a data table (or the 2D drawing for a lift). Reduced-motion
settings turn off auto-orbit and sway, and tour beats cut instead of fly.

## 7. Demos with make-demo

make-demo makes a demo film and a guide page of a web product, from a URL and a few use cases. It is the one skill that opens a live site, so it works in two halves: a plan you approve, then a take that runs only what you approved.

**Ask:**

> Make a demo of https://shop.example.test: find the pricing, then search the
> catalog.

**What the agent does** (every command is `node <skill-dir>/scripts/…`, run from your project folder, and `<demo>` is `.scratch/demos/<name>/`):

1. Asks two intake rounds. Before scout: the URL, whose product it is (`own`, `permitted` or `third-party`; `third-party` is the default), whether a use case needs a signed-in user (and then which pages to read), anything never to click, who watches, where it plays and the action after. After scout, from what it read: the product in one line, the stories (up to 5 use cases), the length and the look. It writes `<demo>/demo.json` and `validate.mjs` checks it.
2. If a use case needs a sign-in, it first lists the saved sessions that cover the demo's origins (`session.mjs list --origin <origin>`) and reuses the one it finds. With none saved, it tells you what scout reads first. On your yes, `session.mjs from-chrome <url> --name <name>` borrows the sign-in from the Chrome you already use: you need Chrome 144 or later signed in to the site, the toggle at `chrome://inspect/#remote-debugging` turned on (turn it off again when the import is done), and a click on Chrome's Allow dialog (it waits 60 s). It connects over a loopback address only and opens one new tab, which it closes again; every request that tab makes is answered with an empty page, so no request reaches the site (except that a service worker the site already installed in your Chrome can answer the tab itself), and it reads each listed origin's localStorage there (IndexedDB is not copied). It saves only the demo's origins and prints counts, never a cookie value. If it says it cannot read Chrome's port file, give the agent the port shown at `chrome://inspect/#remote-debugging` (usually 9222) and it runs again with `--endpoint ws://127.0.0.1:<port>/devtools/browser`. Or `session.mjs login <url> --name <name>` opens a window: you sign in and close it. Before saving, both commands load the start page once, signed in, in the bundled browser, as scout does (the page's own requests run, a move off the site is refused): if the page asks for a sign-in or goes to another site, nothing is saved; if the check cannot tell, the session is saved with a warning. The check is skipped when the address is itself a sign-in page. The state is kept outside the project, and the agent never opens it.
3. `scout.mjs demo.json` opens up to 6 pages **read-only**. It never clicks, types or submits, follows only plain links it classes `look` (signed in, it opens only the URL and the pages you name), refuses a move to another site, and lists the requests a page sends on its own. It prints one digest per page: what the page says about itself, the headings and one line per control.
4. The agent writes the steps from that digest, never from memory, and `make.mjs demo.json --json --shots shots` builds `click-plan.html` and lists the PNGs of its three-width check: a make-explainer plan page where every step is labelled `look` (changes nothing), `change` (may change something, or unknown) or `danger` (a danger word in its name or address, in English only). The agent views each PNG the report lists (when it lists none, it runs `check.mjs click-plan.html --shots shots` itself). The page opens with "What this demo shows" (the product, the audience, the length and each story); your approval binds the steps, not the story.
5. **You answer the plan.** Each `danger` step gets its own approval, then a verdict. Nothing has been clicked until you do. Press Copy answers or Download `plan-answers.json`; the agent runs `answers.mjs` on the file and acts only on a valid summary. Your approval on the page is the yes to record: there is no second question.

**Take.** After your yes to recording the approved plan, the director (never the operator) runs `take.mjs demo.json --answers plan-answers.json`. It runs the approved steps once, frame by frame, in one browser, and writes `take-<n>/` with 3x pictures (the page is 1440 by 810 css px unless `demo.json` sets a `viewport`, so 4320 by 2430 pixels), a contact sheet and a report. Scout reads the same viewport: a demo scouted before this default needs scout again. It checks the approval itself and refuses a plan that changed since you approved it. A page that loops in the background is filmed, not refused: only a playing video, a stuck page, a 2.5.0 scout whose check said `did not settle (time)` or a missing check refuses, and any other cause is a note in the report. A use case that stops on an unseen screen or a changed control is skipped and the take goes on at the next one (`skipped` in `take.json` and the report). A second take of the same plan needs `--again` and your yes, because it repeats every step that changed something. Add `take-*/` to `.gitignore` first: the take is refused while git would track it.

**Film.** `film.mjs demo.json --take take-1` writes `film.json` by fixed rules, with no model: one `walk` shot per use case, with the opening's hook and up to 3 facts (each from your words or a page scout read) as supers on the page in the studio family (`studio`, `midnight`, `terminal`, `spark`; a card only when one cannot ride on the page: over 42 characters, or a fact with no step or no box to stand beside) and a chapter chip on each use case when two or more play, one sentence per step (the one written in `brief.lines`, else a placeholder for the agent to replace), and a closing card when `demo.json` has an `ending`. By default the look is `studio` (experimental): the take fills the frame, the camera pushes to each step and blurs as it moves, a spot holds one step sharp, every seam is a hard cut, and a made voice, captions and sound are on, over the `drift` bed (`pulse` when the film plays on social). The command prints the target for the chosen length and an estimate of the draft, and notes a film whose cards (the closing card not counted) fill over a tenth of its time. Before a film, `doctor.mjs --for film` checks make-motion (a click plan needs no ffmpeg; `--for import` adds it). The agent writes each step's sentence and label into `brief.lines` after the take and before `film.mjs`, fixes each note the draft prints there (a placeholder sentence, a super left out) and drafts again, then make-motion checks and renders it (`make.mjs film.json --outline --json`, then `make.mjs film.json --out film.mp4 --json`). Name `keynote` or `desk` in `demo.json` (or pass `--look keynote`) for the window frame, the use case title and the lift instead, with no chapter chip and the words on cards. `--look` also takes `midnight`, `terminal` and `spark`, experimental looks drawn the way `studio` is (the film says so in a note); with no `--look` and no `look` in `demo.json`, a brief whose audience is `executive`, `developer` or `social` drafts `midnight`, `terminal` or `spark`, and any other audience drafts `studio`. A hook or a fact placed as a super is shown, not spoken. The brand is settled before the plan, because the plan shows it and your yes covers it; the look, opening and ending are only words, so they can change after the take. You watch the MP4 and say yes or what to change. The `walk` shot is drawn by the studio family (`studio`, `midnight`, `terminal`, `spark`, all experimental) and parked in `keynote` and `desk` (see `skills/make-motion/references/walk.md`). The voice needs make-motion's voiceover install (`skills/make-motion/scripts/doctor.mjs --for voiceover`; about 313 MB, plus a 93 MB model on first use).

**Promo.** `film.mjs demo.json --take take-1 --promo` writes `promo.json`, 9:16 by default or `--format 16:9`. At 16:9 with no look (or `studio`) it is a studio promo, the `teaser` tier of 20 to 30 s for one use case, or `brief.length` (else no tier) for two (the command prints the target and an estimate, and checks nothing): a walk excerpt of the first 2 usable steps of one use case (the first story's, else the first that has a step; or the one or two `--uses` names) with a spot, the hook (`opening.hook`) as a super on the first step, a chapter chip on each of two, and the closing card when it has an `ending` (a third party's promo always closes on its source credit), voiced, with captions and the `pulse` bed. At 16:9 `studio` and the experimental `midnight`, `terminal` and `spark` draw the studio promo. At 9:16, or at 16:9 with a named `keynote`, `desk`, `cosmos`, `ledger` or `poster` (at 9:16 `spark` too; `midnight` and `terminal` have not been drawn tall, so `--look midnight` or `--look terminal` at 9:16 exits 2, and the audience suggests only `spark` there), it is a film of stills with no cursor and no recorded motion: one `screen` shot per chosen step (at most 4 steps from one use case, 6 from two named with `--uses`), each holding as long as its sentence takes to say (the made voice reads the step's sentence from `brief.lines`, else a placeholder built from the control name, and the stills have no captions), the hook as a super on the first screen, the closing card, a recap board of every frame chosen from 2 steps up, and the `pulse` bed. It notes a step whose page text would show under 26 px at 1080.

**Guide.** `guide.mjs demo.json --take take-1 --video film.mp4` writes `guide.json`: the film, then for each use case a list of its steps with one picture each. `make-explainer/scripts/build.mjs guide.json --out guide.html` builds the page. A `third-party` guide carries a callout, "Source: <host>. Not made by its owner."

**Recording.** If you already have a screen recording, no plan or take is needed. `import.mjs --scenes recording.mp4` lists where the picture changes (it writes nothing); you and the agent name the ranges and write `cuts.json` (1 to 8 ranges of 1 to 60 s, up to 180 s in all, optional zoom boxes, a `.srt` or `.vtt` for captions). `import.mjs cuts.json` writes `import-<n>/film.json` and the clips, and make-motion renders it; `--look <name>` picks the film's look (`keynote`, `desk`, `cosmos`, `ledger`, `poster`, or the experimental `midnight`, `terminal`, `spark`) over the cut list's own, which is then not checked. A 9:16 recording (a portrait one, or `format` `9:16` in the cut list) takes six: `midnight` and `terminal` have not been drawn tall, so `import.mjs` refuses them there, naming `keynote`, `desk`, `cosmos`, `ledger`, `poster` and `spark`. `import.mjs import-<n>/film.json --compare import-<n>/film.mp4` writes `compare.json`, a make-explainer spec that sets the recording against the film, and prints the command that builds the page. **Nothing in a recording is hidden**: blur or cut private parts in your own editor first, and add `import-*/` to `.gitignore`.

**Refused by the site.** Some sites turn the skill's browser away. When scout stops on a refusal by status (`the start page: status 403`), the agent tells you, warns that the site refuses automated browsers and that outside the skill there is no click plan or approval gate, and asks once whether to record in your own browser instead. On yes it browses the use cases signed out in your browser (in Claude Code, Claude in Chrome), with steps that change nothing on the site, records only the page area with the system screen recorder (macOS `screencapture`), makes the recording a constant frame rate with ffmpeg and cuts the film with `import.mjs` as above. Before recording it asks you to sign out of the site and turn on Do Not Disturb, declines non-essential cookies and swaps any location the site guessed for a neutral one. The browser tool's own label (such as "Claude is working here") shows in the film. A bot check, a challenge page, a CAPTCHA or an empty page is still a stop in every browser. Steps: `skills/make-demo/references/recording.md`, "After a wall: the user's own browser".

**Signed in.** A signed-in demo is treated like any other. Nothing is hidden: a take, a film and a guide show the page as it is, and the agent looks at them and may give them to a reviewer agent. Scout and the plan write pictures of the site, so the whole demo folder must be git-ignored; the sign-in itself stays outside the project. A site that writes a session id into its own links or text will show it in the digest and the plan page. Blur or cut anything private in your own editor.

**Limits.** A click plan is a plan, not a proof: danger words are English only, scripts on links and menus are not seen, and controls in frames and popups are not listed. The pilot of a cheaper scout agent did not pass (see the changelog), so the director writes the steps. make-demo has no `run-eval.mjs` prompt set. The full list is in `skills/make-demo/references/limits.md`.

## 8. What every page carries

**Favicon.** Each page has an inline SVG favicon in its theme accent: three bars
for a dashboard, three linked nodes for a diagram, a page with lines for an
explainer, stacked blocks for a 3D scene. Nothing is fetched.

**Theme toggle.** A sun, moon or auto icon button cycles Auto, then Light, then
Dark, and remembers the choice in your browser. It still cycles when the browser
blocks storage. The make-motion preview has none: it is a local tool, and a film's
look sets how the video is drawn.

**Who made it.** Set `generatedBy` in the spec to the model, effort and host that
wrote it, or override per field at build time with flags:

```json
"generatedBy": { "model": "Claude Opus 5.5", "effort": "high", "agent": "Claude Code" }
```

```bash
node <skill-dir>/scripts/build.mjs spec.json --model "Claude Opus 5.5" --effort high --agent "Claude Code"
node <skill-dir>/scripts/make.mjs film.json --model "Claude Opus 5.5" --effort high --agent "Claude Code"   # make-motion
```

On make-motion the flags override the film's `generatedBy`, and `--no-provenance` leaves the authoring tags out of the MP4.

Each field is 1 to 60 characters from `A-Za-z0-9 ._:/()+[]-`; anything else fails
validation (exit 1) and never reaches the page. A field the agent does not know is
left out, and the page reads "not reported": nothing is guessed. The stamp shows as
a footer line (make-diagram: a line under the title), for example
`make-explainer · Claude Haiku · low effort · Claude Code · 15 Oct 2026`, and as
`<meta name="generator">`. The make-motion preview shows it in its footer, and the
MP4 gets it in the `comment` tag (and the model in `artist` when it is reported). When `generatedBy`
is set in the spec, a dashboard refresh keeps the original author; a stamp passed
only as flags is not kept by a refresh run without them. A dashboard also shows its
refresh time. Set `SOURCE_DATE_EPOCH` to pin the footer date for a reproducible build.

### Sharing a built page (Claude Code only)

Other hosts have no Artifact tool, so this applies to Claude Code. The skills publish a page to a link
only when you ask, and confirm first when it holds private data. When you do ask, because the reader is
on another device or needs a link, the agent hands the built HTML to the Artifact tool unchanged (a
title, an icon and a one-sentence description are enough); it does not rewrite it as new HTML by hand.

- **One file or a folder.** A page with no `<name>.assets/` folder (a diagram, a scene, an explainer
  with no video or interactive chart, a dashboard's `index.html`) is already one file. A page with
  a `<name>.assets/` folder (an explainer with a video or an interactive chart) needs that folder
  too: pass it through the Artifact tool's `files` map, or the media does not load for the reader.
- **Size.** The Artifact tool caps a page at 16 MB, and each supporting file at 16 MB (15 MB for an
  image, video or font). Check the sizes of `<name>.html` and its folder first.
- **Ticks stay in each browser.** A checklist saves its ticks in the reader's own browser, so every
  reader ticks their own copy: nothing reaches another device or the agent. Do not promise shared
  progress. State that has to be shared or read back is a different Artifact feature (a runtime
  capability) that these pages do not use.
- **Keep private pages local.** A page that holds personal contacts or private plans
  stays on this machine unless the owner asks to publish it, and a built dashboard embeds its query
  results, so publishing it publishes the data. An Artifact is private by default; check who it is
  shared with before you pass the link on.
- **Not tried yet.** No built page from this plugin has been trial-published: open the published page
  signed out and look at it before you send a link, and note its size.

**Type.** The theme sets the fonts, all bundled, so nothing is fetched: `dusk`
Funnel Display, Host Grotesk and Commit Mono; `press` Young Serif, Schibsted
Grotesk and JetBrains Mono; `poster` Big Shoulders Display, Familjen Grotesk
and Martian Mono; `paper` and `blueprint` Geist and Geist Mono; `ink` Bricolage
Grotesque headings over Geist; `editorial` Newsreader headings and an Atkinson
Hyperlegible body; `mono` JetBrains Mono throughout, in regular weight only (no bold face: headings, labels and numbers are drawn in regular weight, and any other bold text is synthesized by the browser); `brief` Newsreader headings,
an Atkinson Hyperlegible body and Geist Mono; `depot` Barlow Semi Condensed headings, Barlow and Courier Prime;
`exposure` IBM Plex Sans and Share Tech Mono; `copper` Zilla Slab headings, Work Sans and Red Hat Mono. A make-motion film uses the fonts of its look, bundled with the skill. Links in running text are underlined; buttons,
navigation and cards are not.

## 9. Asking for changes

All six skills edit **a few fields of the spec**, so everything else stays the
same:

| Ask | What changes |
|---|---|
| "Make the region chart a line chart" | `charts[0].kind` |
| "Add a KPI for total units" | one new entry in `kpis` (+ one query) |
| "Slow shot 2 down" | `shots[1].say` (or `hold`) |
| "Change the number to 25" | `shots[n].value` |
| "Add a cache between the API and the DB" | one node and two edges in `diagram.json` |
| "Rename Orders DB to Ledger" | `nodes[n].label` |
| "Add a risk about the migration" | one new entry in a `risks` section's `items` |
| "Add a rollback step to the plan" | one new entry in a `steps` section's `items` |
| "Show it as a forest instead" | `scene.json` `world` (the printed switch command rewrites it) |
| "Add a beat for the week 32 spike" | one new entry in `tour` |

Never hand-edit `dist/`, the diagram or explainer HTML, or the MP4. Change the spec and rebuild.

## 10. Hosts that can't run commands

If an agent can write files but can't run shell commands, it still writes and
explains the spec, then prints the exact `validate`, `build` / `render` and
`serve` / `preview` commands for you to run.

## 11. Troubleshooting

| Symptom | Fix |
|---|---|
| `Cannot find package 'ajv'` (or duckdb, playwright) | Run `node <skill-dir>/scripts/doctor.mjs --json`, or `npm ci --ignore-scripts` inside the skill folder (`npm ci --ignore-scripts --omit=dev` for make-dashboard, make-diagram, make-explainer and make-scene) |
| `node` exits with code 139 / `SecItemCopyMatching failed -50` when an agent runs the scripts inside the Codex sandbox | `NODE_USE_SYSTEM_CA` is set (often via `launchctl setenv`); unset it for that session (`env -u NODE_USE_SYSTEM_CA codex …`) — Node 24 reads the keychain at startup and the sandbox denies it |
| `run: node …/scripts/setup.mjs` | A sqlite, postgres or mysql source needs its DuckDB extension. Run that command once, online |
| `sources.x.path: resolves outside the spec folder` | Move the data under the spec's folder, or add `--allow-outside` yourself |
| `queries.q: …` with a DuckDB message | The SQL doesn't bind (wrong table or column). Run `inspect.mjs` on the file and compare |
| `environment variable WAREHOUSE_URL is not set` | Export it in the shell that runs the build or starts the agent; for a schedule, set it in the env file from `make-dashboard/references/refresh.md`, never on the crontab line or in the plist |
| Query stopped after 30 s | Make it cheaper, or pass `--timeout 120` to `build` |
| `nodes[0].kind: kind "databse" is not valid for architecture diagrams; did you mean "database"?` (and similar `path: message` lines from make-diagram) | The path is the field to fix and the message names the fix. The agent edits that field and reruns `validate` |
| `text is … px wide; the box fits … px — shorten the label` or `node "b" overlaps node "a"` | make-diagram's geometry lint: shorten the label or note, or split the diagram |
| `generatedBy.model: must match pattern "^[A-Za-z0-9 ._:/()+\[\]-]+$"` (or a 61-character value) | The `--model`, `--effort` or `--agent` flag, or the spec's `generatedBy`, has a character outside the allowed set or is longer than 60. Shorten it or drop the odd character |
| `sections[3].title: warning: title is 12 words; keep it to 8` (or label, paragraph, card, list item) | A soft cap. It does not block the build. Shorten the text or convert it (a long `text` into `cards` or `steps`) |
| `sections[3].text: still has a TODO placeholder` | A scaffold sentence was left in. Replace every `TODO: …` with real prose, or delete the section |
| `banned phrase "leverage"; replace it with "use"` (or `heading ends with "!"`) | Reword as the message says. The full list is `make-explainer/references/style.md` |
| `sections[0].text: warning: 4 emoji in 25 characters of prose; keep it under 1 per 40 → cut some, say it in words` (or `title has 4 emoji; keep it to 3`) | A soft warning; the build still runs. Keep an emoji or two and say the rest in words |
| `sections[2]: 5 motion sections in a row (sections 1 to 5); a page of one repeated block reads as a list: …` | A soft warning; the build still runs. Merge some of the sections, or put a section of another type between them |
| `slide has 7 points; the limit is 6 — split this section into two slides` | In a deck each section is one slide: at most 6 points, 8 table rows, 12 code lines and 80 words. Split it |
| `make-diagram skill not found next to make-explainer (looked in …); install it with: npx --yes skills@1.7.2 add … -y` (or make-dashboard, make-scene, make-motion) | The embedded diagram, chart, icon or motion spec needs that sibling skill in the folder next to `make-explainer`. Run the printed command, or `node plugins/portable-artifacts/tools/install.mjs <host> --skills make-explainer` |
| `… is installed but its dependencies are missing` | Run `npm ci --ignore-scripts --omit=dev` inside the named sibling skill's folder |
| `dashboard: source "x" is postgres, a network source; explainer charts read local files only` | A build never uses the network. Export the query to CSV or Parquet and point a file source at it |
| `gather.mjs` prints `… is not a git repository` or `base "x" does not exist` (with the branches that do) | Pass `--repo <folder inside the repository>` and a real `--base <branch>` |
| `gather.mjs` or `rows.mjs git` prints `this is a partial clone …` or `cannot read the git config of … (needs git 2.26 or later, …)` | Run it on a full clone (made without `--filter`) and update git to 2.26 or later; a folder that holds no repository config of its own is refused the same way. A git call over 60 seconds stops with its own one-line error |
| `make-motion cannot render this spec: it needs ffmpeg and a Chromium browser` | Install both (see the README requirements), or render the clip first and use `video` with the `.mp4` |
| `check: skipped (no browser: …)` from any skill's `check.mjs` (make-scene also skips when the browser has no WebGL) | Expected without Playwright or Chromium; the page is still built. A skipped check is not a pass: `--json` carries `"skipped": true`. To run the check, use the command the skip line prints (`doctor.mjs --for check --fix dev_deps` or `--fix chromium`), or `npm ci --ignore-scripts` then `npx playwright install chromium` inside the skill folder |
| `npx playwright install chromium` hint on render | Install Chromium once inside the skill folder (Linux: `npx playwright install --with-deps chromium`), or install Google Chrome for the fallback |
| `the optional voice package is not installed. Run: …` | `npm ci --ignore-scripts --prefix <skill-dir>/optional/voice` (voiceover only; or doctor --fix kokoro; npm ci in the skill folder leaves it alone) |
| `onnxruntime-node is not installed` | `npm ci --ignore-scripts --prefix <skill-dir>/optional/cutout` (cutouts only; or doctor --fix cutout; npm ci in the skill folder leaves it alone) |
| `audio[0].src: ffmpeg cannot decode …` | The file is not a valid audio file. Re-export it as mp3 or wav |
| `ffmpeg not found` | macOS `brew install ffmpeg`, Windows `winget install Gyan.FFmpeg` (then a new terminal), Linux `sudo apt-get install ffmpeg`, or set `FFMPEG_PATH` |
| `remote data is not allowed` / `not allowed — external URLs are never fetched` | Charts must carry their data inline (motion: in the film) or come from a SQL query (dashboard) |
| `this is a version 1 spec; make-motion 2 reads version 2 only. See references/migrating.md` | The file is a make-motion 1 spec (it has `scenes`). Write it again as a version 2 film; `skills/make-motion/references/migrating.md` maps each feature |

## 12. Checking a new host or model

`eval/run-eval.mjs` runs a fixed set of prompts through a host and scores the
results:

```bash
node plugins/portable-artifacts/eval/run-eval.mjs --skill dashboard --host codex-oss --model gemma4
node plugins/portable-artifacts/eval/run-eval.mjs --skill diagram --host claude --limit 3
node plugins/portable-artifacts/eval/run-eval.mjs --skill explainer --host claude --only recap-from-repo,edit-existing
node plugins/portable-artifacts/eval/run-eval.mjs --skill dashboard --host claude --set kinds
```

It records: spec written, valid, validate retries, build or review sheets ok,
the browser check where the skill has one, whether the spec used the feature the prompt asked for,
and which fields changed on edit prompts. `--set <name>` picks a further prompt set, and
`--host claude-frontmatter` runs Claude Code without a `--model` flag (the account's default model; no `SKILL.md`
frontmatter pins a model now, and whether the old frontmatter ever applied there was unverified, see [`eval/README.md`](eval/README.md)). A local model needs `--allow-local-models` on motion and explainer.
Each run is billed on a billed host: count the prompts first. See [`eval/README.md`](eval/README.md)
and the version each committed summary covers in [`eval/results/INDEX.md`](eval/results/INDEX.md).
