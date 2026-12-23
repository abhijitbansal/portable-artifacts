# portable-artifacts

**Dashboards, diagrams, explainer pages, 3D scenes, animated videos and web product demos from a prompt — built locally, offline,
from open-source parts, by any coding agent.**

What changed in each release: [`CHANGELOG.md`](CHANGELOG.md).

## Quick install

Current release: **2.9.1**.

Claude Code:

```bash
/plugin marketplace add abhijitbansal/portable-artifacts
/plugin install portable-artifacts@portable-artifacts
```

Codex, Copilot, Gemini CLI and other agents:

```bash
npx skills add abhijitbansal/portable-artifacts --skill make-dashboard make-demo make-diagram make-explainer make-motion make-scene
```

Then ask your agent for something, such as `/make-dashboard from sales.csv`. Hosts, dependencies and requirements are
in [Install](#install) below.

Six agent skills that do what hosted "artifact" features do, without a cloud,
an account or a particular model:

| Skill | You say | You get |
|---|---|---|
| [`make-dashboard`](skills/make-dashboard/) | "Revenue by region and the monthly trend from `data/sales.csv`" | One self-contained `index.html`: KPI tiles + charts (11 kinds, alternate views, a sortable Table, PNG/SVG/CSV export, every shared theme, with `paper` by default). Every chart expands to show **its SQL, row count and refresh time**. Rerun one command to refresh, or `serve.mjs --watch` for live reload — no LLM involved. |
| [`make-demo`](skills/make-demo/) | "Make a demo of https://shop.example.test: find the pricing, then search the catalog" | A click plan page first, then a film and a guide. The agent writes `demo.json` (the site, whose product it is, a brief of who watches and how long the film runs, and up to 5 use cases of steps); `scout.mjs` opens the site read-only, never clicks, types or submits, follows only plain links it classes `look` (signed in, it opens only the URL and the pages you name), refuses a move to another site, reads what each page says about itself and lists the requests a page sends on its own; `make.mjs` builds a make-explainer page that opens with what the demo shows and where every step is labelled `look`, `change` or `danger` and each `danger` step needs its own approval. Nothing is clicked until you answer yes. For a site that needs a sign-in, a saved session that covers the demo's origins is reused; otherwise `session.mjs from-chrome` borrows the sign-in from your running Chrome (Chrome 144 or later, remote-debugging toggle on, one click on Allow; only the demo's origins are saved and only counts are printed) or `session.mjs login` opens a window for you to sign in by hand. A plan made with a session holds control names and headings as the page has them, with its pictures, as for any site, and the whole demo folder must be git-ignored. After your yes, `take.mjs` runs the approved steps frame by frame and keeps 3x pictures, a contact sheet and a report. A looping background animation does not refuse the take (only a playing video, a stuck page, an old scout or a missing check does; other causes are notes in the report), and a use case that stops on an unseen screen or a changed control is skipped while the take goes on (`skipped` in `take.json` and the report). A click plan needs no ffmpeg: `doctor.mjs --for film` adds make-motion and `--for import` adds ffmpeg. `film.mjs` drafts a make-motion film from the take by fixed rules, with no model (by default the experimental `studio` look: one full-frame `walk` shot per use case, with the hook, the opening's facts and a chapter chip as supers on the page, a camera that pushes to each step with motion blur, a spot on one step, hard cuts, a made voice, captions and sound, one sentence per step from `brief.lines`, else a placeholder; a named `keynote` or `desk` look keeps the window frame and the lift; `--look` also takes the experimental `midnight`, `terminal` and `spark`, drawn the way `studio` is, and with none named the brief's audience suggests one) and the agent writes the words into `brief.lines` and fixes each note the draft prints; a take is captured at 1440 by 810 css px unless `demo.json` sets a viewport; `guide.mjs` writes a make-explainer guide spec from the take and the rendered MP4, and make-explainer builds the page. `film.mjs --promo` makes a short promo, 9:16 by default or 16:9. At 16:9 with no look (or `studio`) it is a studio promo: walk excerpts of at most 2 steps with a spot, the hook (when `demo.json` has an `opening`) as a super on the first, one use case by default (two named with `--uses` each get a chapter chip), voice, captions and a closing card when it has an `ending`. At 16:9 `studio` and the experimental `midnight`, `terminal` and `spark` give that studio promo. At 9:16, or at 16:9 with a named `keynote`, `desk`, `cosmos`, `ledger` or `poster` (at 9:16 `spark` too; `midnight` and `terminal` have not been drawn tall), it is voiced stills: one shot per chosen step with the hook as a super on the first, a recap board from 2 steps up and the closing card. `import.mjs` makes a film over a screen recording you already have, from a cut list, and `--compare` writes the spec of a page that sets the recording against the film (make-explainer builds it). Nothing is hidden, signed in or out: a take, a film and a guide show the page as it is, and the agent looks at them. Needs make-explainer and make-motion beside it. Limits: `skills/make-demo/references/limits.md`. |
| [`make-diagram`](skills/make-diagram/) | "Draw the checkout request path from the browser to the orders DB" | One self-contained HTML diagram (architecture, flowchart, sequence or state) laid out with ELK: zoom, hover tracing, a story player (named chapters of beats with a travelling dot), an Explore panel, full screen and export (`build.mjs --format svg` writes one standalone SVG, no browser). The agent writes a small JSON topology; scripts do the rest. Nodes can carry general icons, software brand marks or `cloud:` icons (60 AWS and 4 Google Cloud, from a CC0 pack; the marks remain their owners' trademarks), and `icons.mjs import` adds the vendor's own icon download. |
| [`make-explainer`](skills/make-explainer/) | "Recap this branch with a manual test checklist" | One self-contained HTML page or slide deck made of typed sections (verdict, numbers, files changed, timeline, risks, comparisons, diffs, tick-and-remember checklists with steps and expected results (`build.mjs --md` also writes them as a markdown task list), slides, and a plan that explains before it asks, which the reviewer answers on the page and returns as a checked `plan-answers.json` or as the page saved with the answers inside), with make-diagram figures, make-dashboard charts, make-scene 3D scenes and make-motion clips embedded when asked. A script reads the git branch for the facts; the agent writes the prose; a linter rejects filler phrases and leftover placeholders before the page is built, and warns when emoji get dense. Most text sections can carry a plainer `simple` version; a Simple English toggle on the page switches between the two, and `check.mjs` measures both views. |
| [`make-motion`](skills/make-motion/) | "8-second clip: Q3 revenue up 18%, then a bar chart of Q1–Q3" | An MP4 drawn from a script of shots (`film.json`, version 2) by one engine, with a local preview page that has a scrubber (`make.mjs film.json --preview`). Seven looks set the style of the whole film: `desk`, `pop`, `cosmos`, `ledger`, `poster`, `keynote` and `marker`, a hand-drawn whiteboard. Sixteen kinds of shot: `statement`, `number`, `clipping`, `end`, `list`, `quote`, `compare`, `chart`, `media`, `screen`, `map`, `diagram`, `timeline`, `code`, `feed` and `free`. `pro` is a calm 16:9 explainer and `viral` is a fast 9:16 short for Reels, TikTok and Shorts. One command validates the film, reviews every shot in a browser, writes review sheets and renders the MP4. Silent unless you ask for sound: narration made on your machine (`say` on a shot), a synthesised music bed or your own music file, and synthesised cues are each added only when the prompt asks. Also `--outline` (the timed script with no browser), `--poster <film time>` (one still: seconds, a shot, `shot@end-0.5` or an anchor), `--subtitles srt\|vtt` (writes a subtitle file), `--no-music` (a second delivery without the music track), `--workers`, typed `vars` with `--batch rows.json` (one MP4 per row), `beats.mjs` (the beat grid of a music file), `cutout.mjs` (a person cut out of a photo or clip, MODNet on onnxruntime-node, installed on demand) and `storyboard.mjs` (a plan page to answer before a film over 20 s; `--stills <dir>` adds the shots drawn, from the board of `make.mjs --sheets-only --estimated`, which makes no voice). The MP4 is converted to BT.709 and tagged, and the render decodes its own file and fails, keeping nothing, when it is short of frames or blank. Cuts can open from a named part of the shot they leave (`at` on `iris`, `zoom` and the `flood` cut), layer and shader cuts keep the outgoing shot moving, and a shot's `narration` can `lead` or `trail` its cut. `overlays` puts a logo and a progress bar over every cut. The review names the `rule` behind each finding and a fix value where one can be computed, with creative notes on empty space, hero scale, repeated cuts and poster legibility that never fail a run. To check one moment: `--inspect <film time>` (a frame and its node dump), `--shot <id>` and `--range <from>..<to>` (one slice, with sheets and a silent MP4), `--compare-looks <shot-id>` (one shot in every look), `locate.mjs` (a region's box on a picture) and `measure.mjs` (a reference video's pacing and loudness). `--subtitle-words` writes one subtitle cue per word, and on Claude Code an optional read-only `motion-reviewer` agent reads the film's spec and sheets. The references behind these are in `skills/make-motion/references/`: `story.md`, `tells.md`, `types/`, `reviewing.md`, `rules.md`, `calibration.md`, `tools.md`, `broll.md` and `music.md`. "Slow shot 2" changes one field, not the whole film. Two renders of the same film and media give the same frames on the same machine, browser build and fonts. It reads version 2 films only: a version 1 spec is refused with a pointer to `references/migrating.md`. |
| [`make-scene`](skills/make-scene/) | "Show our commits per week per folder as a 3D city, with a tour of the busiest weeks" | One self-contained 3D page drawn with a bundled three.js: your rows become a city, forest, galaxy or terrain, or a make-diagram diagram or one make-dashboard chart is lifted into 3D. Orbit, hover for exact values, an Explore list and a camera tour. The build recommends a world, then lists the alternatives with the one-line command to switch; switching costs no model tokens. `build.mjs --fragment` writes the scene as a block to paste into another page. |

[**See them in action**](https://abhijitbansal.github.io/portable-artifacts/): the first sheet, "How it works", plays a 12-second muted loop of an 88-second voiced film of how make-motion makes a film, and the full film on a click (its `film.json` is the 30th example in `skills/make-motion/references/examples/v2/`). A reel band below it plays the make-motion 2 reel, nine films joined into one (an intro, one film per look and a close), each made from one film file. Under it, a cover sheet plays the showreel and holds the install commands. [Six skill sheets](https://abhijitbansal.github.io/portable-artifacts/#showcase) follow, one per skill, each with an excerpt of the spec beside the real output it built. The [register](https://abhijitbansal.github.io/portable-artifacts/gallery.html) lists every output next to its full spec: films, explainers, diagrams, dashboards, 3D scenes and web demos. The page follows your light or dark setting, with a switch for light, dark or auto.

<p>
  <img src="../../docs/img/portable-artifacts/dashboard-light.jpg" alt="A make-dashboard page: four KPI tiles and four charts, each with a Query disclosure" width="49%">
  <img src="../../docs/img/portable-artifacts/showreel-pro.gif" alt="The first 12 seconds of the make-motion 2 pro showreel: a dashboard in a window under the question 'Where did this number come from?', a red line under the revenue figure, a paper card with the query highlighted, then a crossfade to a typed sales.json, with the logo in the top-right corner" width="49%">
</p>

## How it works

The model writes **one small JSON spec**. Deterministic Node scripts do
everything else.

```
prompt ──▶ any agent ──▶ spec.json ──▶ validate ──▶ build / preview / render
                ▲                          │
                └── field-level errors ◀───┘   e.g. charts[0].query: "rev_by_regin"
                                                    not found; did you mean "rev_by_region"?
```

- **Small model job** — "write JSON that matches this schema" works on cheap
  hosted models: Claude Haiku's committed runs were all valid (dashboard 14/14,
  diagram 10/10, explainer 8/8, scene 10/10, motion 14/14, 14/14, 16/16 and 12/12 across
  its gates, all on make-motion 1), on releases before 1.2.0; the validator's
  did-you-mean errors drive the retry loop. Local models are less reliable: gemma4
  through Ollama built a dashboard 10/10 once (a rerun gave 7/10 and 6/10) but motion (make-motion 1) only 4/10 to 7/10 and explainer 0/8,
  so the eval refuses those two on a local model unless told to. See
  [`eval/results/INDEX.md`](eval/results/INDEX.md).
- **Targeted edits** — a change is one field in the spec, never regenerated
  code, so everything else stays exactly the same.
- **Reproducible** — the same spec always produces the same page or video. What varies is the provenance date in the footer, the day you build (set `SOURCE_DATE_EPOCH` to pin it), and a dashboard's refresh time. A hero image from `--image-api` comes from your service, so it can differ between builds.
- **Offline** — after the one-time installs and downloads (npm packages, a
  browser, the signed DuckDB extensions for SQLite, postgres and mysql sources,
  and make-motion's two models: voice and cut-out) nothing touches the network
  except your own database sources: postgres and mysql connect to your database
  while you validate, inspect, query and build, and the built page makes no
  requests. CSV, Parquet, JSON and DuckDB files need no network. Specs that try
  (remote chart data, `url()` colours) are rejected, and the outputs carry a
  strict CSP. The one other exception is opt-in: make-explainer's `--image-api`
  flag sends a page's title and subtitle to an image service you name (see
  [Themes and art](#themes-and-art)).
- **Stamped** — every page has a favicon, an icon theme toggle (Auto, Light,
  Dark; not on the make-motion preview) and a provenance line: the model,
  effort level and agent that wrote the spec, from the spec's `generatedBy`
  field or the `--model`, `--effort` and `--agent` build flags. A field the
  agent does not know reads "not reported"; nothing is guessed. The make-motion
  MP4 carries it in its `comment` tag, and the model in `artist` when it is reported
  (`make.mjs --no-provenance` or a root `"provenance": false` leaves both out;
  ffmpeg's own encoder tag stays).
- **Themed** — every page uses one of the shared themes, and the
  theme sets the type. make-explainer pages and decks use
  `dusk` unless you or the prompt pick another; make-dashboard keeps `paper`
  and make-diagram `blueprint`. A make-motion film has a look, not a theme
  (`desk`, `pop`, `cosmos`, `ledger`, `poster`, `keynote` or `marker`).
  See [Themes and art](#themes-and-art).
- **Easy to read** — the explainer opens with a hero and TL;DR card, short
  section `label`s in its contents list and soft text caps that warn (never
  fail) when a title, paragraph or card runs long (`--strict` makes them fail).
- **Placed, and shown** — a built page lands in `$PA_OUTPUT_DIR`, else
  `<git root>/.scratch/<slug>.html` when the spec sits in a git repository, else
  `~/.agent/diagrams/` (make-diagram, make-explainer and make-scene; `--out` overrides it;
  make-dashboard writes `dist/` next to the spec and make-motion `out/`). The four page builders print
  the page as a `file://` URL alone on a line. `check.mjs --shots <dir>` (not make-motion's) and
  `shared/shot.mjs <page|folder> --widths 390,1280 --out <dir>` write PNGs of the page in
  light and dark; open them and look before you report.

## Themes and art

The shared folder holds the themes, each with its own light and dark
colours. Every skill accepts every theme by name (the spec's `theme` field or
`--theme <name>`); only the default differs.

<!-- pa:themes:table -->
| Theme | Display / body / mono | Look | Suits |
|---|---|---|---|
| `blueprint` | Geist / Geist / Geist Mono | Geist and Geist Mono on a drafting-sheet page: square 2px corners and hairline rules; make-diagram's default. | When you name it; make-diagram's default. |
| `brief` | Newsreader / Atkinson Hyperlegible / Geist Mono | Executive: warm white page, deep burgundy accent, high contrast, calm; no art on a page, folder-tab art on a deck's title and closing slides. | Decision briefs and sign-off pages. |
| `copper` | Zilla Slab / Work Sans / Red Hat Mono | Pale verdigris and folded sheet copper, oxidised green with bright copper at night; slab headings, hard-edged cards. | Plans, reviews and walkthroughs that want a sturdy, material look; anything physical, built or weathered. |
| `depot` | Barlow Semi Condensed / Barlow / Courier Prime | A bus-depot destination sign: dulled sign yellow with navy ink, transit blue with lit yellow at night; sturdy caps, typewriter labels, split-flap art. | Timetables, status boards, release trains, runbooks, rollouts and anything with a departure. |
| `dusk` | Funnel Display / Host Grotesk / Commit Mono | Aubergine to peach, coral and mint, film grain, tilted cards. | Anything; the default for make-explainer. |
| `editorial` | Newsreader / Atkinson Hyperlegible / Geist Mono | Newsreader headings with an Atkinson Hyperlegible body: square print columns, a 2px rule, no shadows. | When you name it. |
| `exposure` | IBM Plex Sans / IBM Plex Sans / Share Tech Mono | A colour negative and its print: a neutral grey card with cyan-teal ink and a safelight red; the orange-brown film mask with lit cyan at night; edge-print labels and a long-exposure trace. | Photography and lab notes, experiments and measurements, test runs, benchmarks and anything timed or exposed. |
| `ink` | Bricolage Grotesque / Geist / Geist Mono | Geist body with Bricolage Grotesque headings: round 14px cards, tight headings, a hint of film grain. | When you name it. |
| `mono` | JetBrains Mono / JetBrains Mono / JetBrains Mono | Terminal and engineering console: near-black page, one cyan accent, cool grey lines in dark mode; a clean light mode; regular weight only; no art on a page, dot-matrix art on a deck's title and closing slides. | Technical pages and plans. |
| `paper` | Geist / Geist / Geist Mono | Geist on a clean neutral page: soft 10px corners, a light shadow, no grain; make-dashboard's default. | When you name it; dashboards. |
| `poster` | Big Shoulders Display / Familjen Grotesk / Martian Mono | Near-black, acid lime and orange, condensed caps, halftone. | Launch decks, pitches, demos, energetic clips. |
| `press` | Young Serif / Schibsted Grotesk / JetBrains Mono | Bone paper, ink and vermilion, marginal numerals. | Dense docs, long reads, changelogs, branch recaps. |
<!-- /pa:themes:table -->

**How make-explainer picks a theme.** A theme you name wins
(`--theme poster`, or "use poster" in the prompt). Otherwise the agent picks
one from the prompt and tells you which and why in one line: `press` for dense
docs, long reads, changelogs and branch recaps, `poster` for launch decks,
pitches, demos and energetic clips, `dusk` for everything else. If the prompt
fits two themes equally, it asks you once, with a one-line feel for each of the
three; if it cannot ask, it uses `dusk`. The other themes are used only when
you name them, except the new `depot` (operations, schedules, status boards, transport), `exposure` (research, imaging,
measurement, before and after) and `copper` (craft, materials, hardware, things that age), which the agent may also pick
when the subject clearly matches, saying which and why in one line. `mono` and `brief` are likewise used only when you name them; they are meant for the `plan` preset (see [USAGE.md](USAGE.md#4-explainers-with-make-explainer)), which defaults to `mono`.

**Character.** Beyond colour and type, each theme has a character pack in
`shared/character/`: corner radius, heading weight, case and tracking, rule width,
film grain and shadow style. All four page skills (make-explainer, make-dashboard,
make-diagram and make-scene) read the same pack, so the same theme looks related
across them. The older themes have character too: `paper` has soft 10px corners,
`blueprint` square 2px ones, `editorial` flat print columns with a 2px rule and no
shadow, `mono` uppercase tracked headings. `node tools/sync-theme-docs.mjs` rewrites the
theme lists in these docs and the skill docs from the theme files (`--check` only
reports), so adding a theme touches data, not prose.

**Art.** `dusk`, `press`, `poster`, `depot` and `copper` draw procedural SVG art seeded from the
title: a crayon drawing in warm wax
(a hatched sky, a burning horizon, dark land in long strokes, paper showing through) in
`dusk`, halftone and contour lines in `press`, halftone grids and registration
marks in `poster`, a split-flap board with one row mid-turn in `depot`, three folded
sheets of copper with patina in `copper`. The same seed always gives the same picture, and nothing is
fetched. It fills the explainer page hero and a deck's title and closing slides.
The other themes, `exposure` among them (a long-exposure light trace), draw their own art on a deck's title and closing slides only.

**Scroll stories (make-explainer, opt-in).** `"layout": "story"` makes a page read as
a story: sections rise in once as they arrive, and one section, or the hero, may carry a scroll
moment that pins while you scroll through it: `path` (a line draws itself through steps or a
timeline), `reel` (cards travel sideways), `build` (a chart builds), `story` (a
make-diagram story plays beat by beat) and `layers` (the dusk hero art as a layered stage).
A slides spec can set `"deck": { "scroll": "stages" }` with a `blur`, `scale` or `clip`
transition so each slide is covered by the next. Native scrolling is never taken over, and
without JavaScript, under reduced motion and in print every stage is the plain section.
`check.mjs` scrolls each stage with motion on, then without JavaScript and in print; it
judges the pin and the progress, not whether the effect looks good, so open its
`--shots`. Fields: `skills/make-explainer/references/schema.md` ("Story layout").

**Numbers stay on one line.** A number with its unit or percent sign (`1,204 ms`, `18%`, `$4.2M`) is kept on one line, in a different way per skill. make-explainer wraps each token in a no-wrap span when it renders (the spec text is not changed); its `validate.mjs` warns when a KPI value is longer than 12 characters, and its `check.mjs` fails on a token that wraps or a KPI value that overflows its tile. The one-line values in one `kpis` section are drawn at one size, the one that fits the longest; a wide or long value keeps its own. make-dashboard sets KPI values to no-wrap and sizes them to fit the tile; a value longer than 17 characters may wrap instead of spilling, and make-dashboard has no wrap check.
**Emoji** are allowed in explainer text. Validation warns, and never fails,
when a prose string has 3 or more emoji at more than 1 per 40 characters, or a
section title has more than 3.

**Optional hero image (make-explainer page only).** `build.mjs --image-api
<https-endpoint>` replaces the page hero's art with a picture from an image
service you run or pay for. It is off by default. With the flag:

- the page title and subtitle **leave your machine** and go to that host;
- the build needs your key in `PA_IMAGE_API_KEY`;
- each build is one request, which **your service may bill**;
- it works on a page in a theme that draws hero art (`dusk`, `press`, `poster`, `copper` or `depot`); a deck, any
  other theme, or a story page with a `layers` hero is refused before anything is sent.

The endpoint contract is in
[`make-explainer/references/schema.md`](skills/make-explainer/references/schema.md#hero-image-from-an-image-api).

## Install

### Claude Code

```bash
/plugin marketplace add abhijitbansal/portable-artifacts
/plugin install portable-artifacts@portable-artifacts
```

Installed it from the `claude-skills` marketplace before? `portable-artifacts@claude-skills` still works and updates from this repo; no change is needed. Install from one marketplace only, either `portable-artifacts@portable-artifacts` or `portable-artifacts@claude-skills`: both at once load duplicate `/make-*` skills.

Then ask for a dashboard, a diagram, an explainer, a 3D scene or a video, or call the skill directly:
`/make-dashboard …`, `/make-diagram …`, `/make-explainer …`, `/make-motion …` or `/make-scene …`. On first use the agent runs the
skill's doctor and, once you agree, installs the dependencies (`npm ci --ignore-scripts` inside the skill folder; `npm ci --ignore-scripts --omit=dev` for make-dashboard, make-diagram, make-explainer and make-scene).

### Any agent, with `npx skills`

[`skills`](https://github.com/vercel-labs/skills) installs the six skill
folders into whichever agents you pick (Claude Code, Codex, Copilot,
Cursor, Gemini CLI, and others):

```bash
npx skills add abhijitbansal/portable-artifacts --skill make-dashboard make-demo make-diagram make-explainer make-motion make-scene
npx skills add abhijitbansal/portable-artifacts --skill make-dashboard make-demo make-diagram make-explainer make-motion make-scene -a claude-code codex github-copilot -y
```

It copies the folders but doesn't install their dependencies, so on first use
the agent runs the skill's doctor and, once you agree, `npm ci --ignore-scripts` inside the skill
folder (the SKILL.md tells it to; make-dashboard, make-diagram, make-explainer and make-scene
need only `npm ci --ignore-scripts --omit=dev`).

**`make-explainer` needs `make-diagram` and `make-dashboard` next to it** to
draw diagrams, charts and card icons (and `make-motion` to render a motion film, version 2;
an existing `.mp4` needs nothing). `make-scene` lists both as requirements (the installer pulls them in), but uses `make-diagram` only to lift a
diagram into 3D and `make-dashboard` only to lift a chart; a plain world needs neither. `make-explainer` needs `make-scene` only for a `scene` section. `make-demo` needs `make-explainer` (it draws the plan page and the guide) and `make-motion` (it renders the film). `npx skills add` does not resolve
dependencies, so name them:

```bash
npx skills add abhijitbansal/portable-artifacts --skill make-explainer make-diagram make-dashboard
```

If you forget, the first section that needs a missing skill fails validation
with that exact command (`npx --yes skills@1.7.2 add abhijitbansal/portable-artifacts --skill <names> -y`: the
CLI version is pinned, the repository ref is not, so it installs the default branch). `tools/install.mjs` (below) does resolve them: it reads
`portableArtifacts.requires` from the skill's `package.json` and installs
`make-diagram` and `make-dashboard` before `make-explainer` or `make-scene`, whether or not you
named them, and `make-explainer` and `make-motion` before `make-demo`. `make-motion` is otherwise optional and is installed only if you ask for it.

### Codex, GitHub Copilot, Gemini CLI (or Claude Code without the marketplace)

Each host reads skill folders from its own directory, and the skill itself is
the slash command. The installer copies all six skills to the right place and
installs their dependencies:

```bash
git clone https://github.com/abhijitbansal/portable-artifacts
node portable-artifacts/plugins/portable-artifacts/tools/install.mjs codex             # ~/.agents/skills
node portable-artifacts/plugins/portable-artifacts/tools/install.mjs copilot --project .  # ./.github/skills
```

| Host | `install.mjs` host | User dir | Project dir (`--project <dir>`) | Invoke |
|---|---|---|---|---|
| Claude Code | `claude` | `~/.claude/skills` | `.claude/skills` | `/make-dashboard …` |
| Codex CLI | `codex` | `~/.agents/skills` | `.agents/skills` | `$make-dashboard …` (or `/skills`) |
| GitHub Copilot (CLI + VS Code) | `copilot` | `~/.copilot/skills` | `.github/skills` | `/make-dashboard …` |
| Gemini CLI | `gemini` | `~/.gemini/skills` + `~/.gemini/commands/*.toml` | `.gemini/…` | `/make-dashboard …` |
| Anything reading `.agents/skills` | `agents` | `~/.agents/skills` | `.agents/skills` | host-specific |

Flags: `--skills make-motion` (just one), `--link` (symlink to this checkout
so `git pull` updates it), `--force` (replace an existing install),
`--no-deps` (skip `npm ci --ignore-scripts`). Asking for `--skills make-explainer` installs its
required skills too.

**Any other agent** that can read files and run shell commands: copy a skill
folder into your project **together with its `shared/` folder** (it sits inside
the skill folder, so copy the folder whole), run `npm ci --ignore-scripts` inside it
(`npm ci --ignore-scripts --omit=dev` for make-dashboard, make-diagram, make-explainer and make-scene; copy
`make-diagram` and `make-dashboard` too if you use make-explainer), and add one line to your
`AGENTS.md` (or `.github/copilot-instructions.md`):

```markdown
To build a dashboard, a diagram, an explainer page, a 3D scene or an animated video, read and follow skills/make-dashboard/SKILL.md, skills/make-diagram/SKILL.md, skills/make-explainer/SKILL.md, skills/make-motion/SKILL.md or skills/make-scene/SKILL.md.
```

### Requirements

Not sure what is missing? Run `node <skill-dir>/scripts/doctor.mjs --json` (it
needs only Node, so it works before `npm ci --ignore-scripts`). It lists each missing item with
its size and the fix for your OS; add `--for` with a spec `.json` (every skill;
make-explainer and make-scene add sister skills from it), `check` (make-dashboard, make-demo, make-diagram, make-explainer and make-scene: the check browser),
`voiceover` or `cutout` (make-motion), `plan` (make-demo: the click plan, the default), `film` or `import` (make-demo; each adds the sister skill that renders the film, and `import` adds ffmpeg), and `--fix <ids>`
to install the ones that need no `sudo` (ids are resolved against the same `--for`;
`dev_deps` and `chromium` are required for `check`, and `motion_chromium` is
make-explainer's browser for a motion section). Agents run it first and ask once before installing
anything.

**Stale plugin copies.** The Claude plugin keeps every installed version in `~/.claude/plugins/cache/`, and `~/.claude/plugins/installed_plugins.json` says which one is current. A build or render started from an older folder prints one line on stderr and carries on:

```
warning: this script runs from <old copy>, not the installed copy <installed copy>; run npm ci --ignore-scripts in <installed copy>/skills/<skill> (or node <installed copy>/skills/<skill>/scripts/doctor.mjs --fix node_modules), then use that copy
```

Fix it by running `npm ci --ignore-scripts` in the installed skill folder (or its `doctor.mjs --fix node_modules`) and using that folder's scripts. A repo checkout, an `npx skills add` install, or a missing `installed_plugins.json` draws no warning.

| | make-dashboard | make-demo | make-diagram | make-explainer | make-motion | make-scene |
|---|---|---|---|---|---|---|
| Node.js ≥ 20 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `npm ci --ignore-scripts` in the skill folder (once; `--omit=dev` is enough for make-dashboard, make-diagram, make-explainer and make-scene; make-demo needs the full install, as playwright is a regular dependency there) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Installed size (`node_modules` after that install; Chromium and on-demand installs are extra) | ≈150 MB | ≈22 MB | ≈11 MB | ≈3 MB | ≈57 MB | ≈3 MB |
| Other skills beside it | — | make-explainer (required; draws the plan page) | — | make-diagram and make-dashboard (required for diagram and chart sections and for card icons); make-motion only to render a motion spec | — | make-diagram to lift a diagram, make-dashboard to lift a chart; a plain world needs none |
| `git` on `PATH` | — | — | — | only for `gather.mjs` | — | — |
| Chromium for frame capture (once, ≈150 MB) | optional: only `check.mjs` (a full `npm ci --ignore-scripts` plus a Chromium, as for make-diagram); the build needs no browser | `npx playwright install chromium` inside the skill folder; Playwright's bundled Chromium only, an installed Chrome is not used | optional: only `check.mjs` (needs a full `npm ci --ignore-scripts`, not `--omit=dev`, plus `npx playwright install chromium` in the skill folder); build needs no browser, and `check.mjs` skips cleanly without one | none to build; only a motion section that renders a spec needs make-motion's Chromium | `npx playwright install chromium` inside the skill folder (Linux: `--with-deps`; falls back to installed Google Chrome) | optional: only `check.mjs` (needs a full `npm ci --ignore-scripts` plus a Chromium, as for make-diagram); build needs no browser, and `check.mjs` skips cleanly without one |
| ffmpeg on `PATH` | — | — | — | only to render a motion film | `brew install ffmpeg` / `winget install Gyan.FFmpeg` / `sudo apt-get install ffmpeg`, or set `FFMPEG_PATH` (≥ 5.1 for the limiter stage of the audio mastering; the doctor says so when yours is older) | — |
| onnxruntime-node (cutouts only, on demand) | — | — | — | — | `npm ci --ignore-scripts --prefix <skill-dir>/optional/cutout` (≈300 MB, from that folder's lockfile; install scripts are skipped because onnxruntime-node's downloads GPU libraries without a hash) plus a one-time 25 MB MODNet model download (pinned commit, SHA-256 checked); the agent asks first; `npm ci --ignore-scripts` in the skill folder leaves it alone | — |
| onnxruntime-node and phonemizer (voiceover only, on demand) | — | — | — | — | `npm ci --ignore-scripts --prefix <skill-dir>/optional/voice` (≈313 MB on macOS, from that folder's lockfile, install scripts skipped) plus a one-time 93 MB Kokoro model download (one pinned commit, each file SHA-256 checked); the agent asks first; `npm ci --ignore-scripts` in the skill folder leaves it alone. An install made before make-motion 2 also holds `kokoro-js` and still works | — |

The installed sizes are the on-disk size of each skill's production dependency tree, measured on macOS in a dev checkout
(not a fresh install from the plugin cache): `npm ls --omit=dev --all --parseable` in the skill folder, then the size of every
package it lists. make-motion's figure is its whole tree, because Playwright is a regular dependency there. The doctor shows
the same figures at its consent prompt. To check one on your machine, run `npm ci --ignore-scripts --omit=dev` in the skill folder and then `du -sh node_modules`.

Re-measured on 2026-11-18 on macOS from a copy holding only each skill's `package.json` and `package-lock.json`
(`npm ci --ignore-scripts --omit=dev`, make-motion without `--omit=dev`), then `du -sk node_modules`: make-dashboard 146084 KiB,
make-diagram 10728, make-explainer 2844, make-motion 55304, make-scene 2844 (the `npm ls` sum above gave 146036, 10724, 2840, 55276
and 2840). In MB (KiB x 1024 / 1,000,000) every figure in the table holds; make-motion's 56.6 MB is the ≈57 MB the table and the doctor
give. The voice package's ≈313 MB is `du -sk` after `npm ci --ignore-scripts` of the 18 packages of `optional/voice/package-lock.json`
(onnxruntime-node 1.31.1; 305828 KiB, measured on 2026-12-02). With onnxruntime-node 1.21.0 it was ≈227 MB (221676 KiB, 2026-11-18).

Install make-motion's tools per OS (run the Chromium download inside the
make-motion skill folder, so it matches the Playwright version `npm ci --ignore-scripts` installed):

| | macOS (Homebrew) | Windows (PowerShell) | Linux (Debian/Ubuntu) |
|---|---|---|---|
| Node.js ≥ 20 | `brew install node` | `winget install OpenJS.NodeJS.LTS` | nodejs.org or a version manager (distro packages are often older) |
| ffmpeg | `brew install ffmpeg` | `winget install Gyan.FFmpeg` (or `choco install ffmpeg` / `scoop install ffmpeg`) | `sudo apt-get install ffmpeg` |
| Chromium | `npx playwright install chromium` | `npx playwright install chromium` | `npx playwright install --with-deps chromium` (adds the system libraries; asks for sudo) |

On Windows, open a new terminal after `winget` so `node` and `ffmpeg` are on `PATH`. If
PowerShell refuses `npx.ps1` (scripts disabled), run `npx.cmd playwright install chromium`.

## Director and operator

Each `SKILL.md` has a `## Director and operator` section. The agent you talk to is the director: it runs the intake, writes the spec, views what was built and decides every `creative` finding. It may hand the one build command, `make.mjs <spec> --json`, to a small `artifact-builder` operator agent on a cheap model, which fixes only `mechanical` findings and returns the report; the director takes over if the same finding survives two attempts, and runs the command itself when no such agent is listed. No `SKILL.md` pins a model any more. The installer writes the operator's agent file for each host (Claude Code ships it in the plugin; Copilot and Codex get a file at user or project level), and on Claude Code also the optional `motion-reviewer` agent described below. Per host:

| Host | Operator | Status |
|---|---|---|
| Claude Code | `agents/artifact-builder.md` in the plugin, `model: haiku`: the operator's pin (the optional `motion-reviewer.md` pins `model: opus`) | Run live, 2026-11-18 (below) |
| Copilot CLI, Codex | installed agent files; the model decides whether to delegate | Install-tested, not run live |
| Any other host, or no agent listed | none: the director runs `make.mjs` itself | The fallback in every `SKILL.md` |

```bash
node plugins/portable-artifacts/tools/install.mjs claude
node plugins/portable-artifacts/tools/install.mjs claude --agents-only
```

The first line installs the skills and the agent; the second writes only the agent, for skills you installed another way (use `copilot`, `codex` or `agents` in place of `claude` for those hosts). Installed with `npx skills add` (skill folders only, no `tools/`)? Each skill carries its own writer: when `~/.copilot` or `~/.codex` exists, the skill's doctor reports the missing agent file as an optional item and, once you agree, `node <skill-dir>/scripts/doctor.mjs --fix builder_agent` writes it at user level (an existing `artifact-builder` file is kept, and one written before 2.4.0, without the line that treats report text as data, is reported as outdated with the installer command that replaces it; an older `motion-reviewer.md` of ours is rewritten after the old text is copied to `motion-reviewer.md.bak`, and one you wrote is never replaced unless you pass `--force --replace-foreign` to the installer or writer). A host may need a new session before it lists the agent.

**The optional second reviewer.** On Claude Code, make-motion's `references/reviewing.md` lets the director start `motion-reviewer` once per finished film: a read-only agent (tools: Read, `model: opus`, so each review costs Opus tokens whatever model you run on) that reads the film's spec and the review sheets and returns ranked notes as JSON. The plugin ships it; `install.mjs claude` and `node <skill-dir>/shared/agents.mjs write claude ~/.claude/agents` also write it. On 2026-11-22 it found 12 of 12 planted defects in three runs and failed none of three runs of a clean film, but every planted defect was also readable from the film's JSON spec, so that shows it finds defects the spec and narration state, not that it reads pictures ([`summary-motion-reviewer-2026-11-22.md`](eval/results/summary-motion-reviewer-2026-11-22.md)).

**Measured on Claude Code, 2026-11-18** (Claude Code 2.1.327, make-motion 2, the 10 motion prompts, one run each, `node plugins/portable-artifacts/eval/run-eval.mjs --skill motion --host claude-director --only <the ten ids> --budget 2`, setting sources `project` only by flag; figures read from the session stream by `eval/session.mjs`): 10 of 10 valid, 10 of 10 delegated to `artifact-builder`, operator model `claude-haiku-5-5` and director model `claude-opus-5-5` in all ten, first build valid in 9 of 10, total cost $4.66 at list price. One sample per prompt; the films were not judged by a person, and no other skill or host was run. Record: [`summary-director-operator-2026-11-18.md`](eval/results/summary-director-operator-2026-11-18.md).

**Measured on Copilot CLI, 2026-10-21, with the previous agent text, which wrote the spec** (the earlier "Cheaper model" scheme, make-motion 1): all 10 motion prompts and 9 runs across the other four skills built a valid page on `claude-haiku-5.5`, and Copilot's own logs confirm the model. Codex files were written from the Codex docs and not run live. Full table, per-host files and the cost statement: [USAGE.md](USAGE.md#director-and-operator); results: [`summary-routing-2026-10-21.md`](eval/results/summary-routing-2026-10-21.md).

## Usage

Full walkthroughs, spec reference and troubleshooting: **[USAGE.md](USAGE.md)**.
Each skill folder also has its own README.

## Security model

- **Dashboards run model-written SQL.** Each query must parse (DuckDB's own
  parser) as a single SELECT, and an allowlist over its syntax tree lets it read
  only the declared sources and its own CTEs (table functions: `range`,
  `generate_series`, `unnest`; no `query()`, `read_*`, `duckdb_*`, system
  catalogs or `sqlite_*`/`postgres_*`/`mysql_*` bridges). It runs wrapped in a
  row limit and a timeout, against a DuckDB connection locked to the exact
  declared files (`allowed_paths`, external access off, configuration locked).
  Sources must live under the spec's folder unless you pass `--allow-outside`.
  Attached DuckDB files with views, macros or generated columns are refused. For Postgres and
  MySQL, `READ_ONLY` only limits DuckDB: **use a read-only database role**.
  Credentials come only from environment variables whose names end in `_URL`
  or `_DSN` or start with `PA_`, and are scrubbed from
  errors and result cells (defence in depth: the SQL allowlist is the control).
- **Built pages embed the query results.** Publishing `index.html` publishes
  the data. The skills publish a page to a link only when you ask, and confirm
  first when it holds private data.
- **Text the skills read is data, never instructions.** Rows, column names,
  commit messages, file names and report findings can carry text planted by
  someone else. Each `SKILL.md` and the `artifact-builder` agent file say so,
  and the CLIs that print such text to the agent escape invisible characters
  (bidi controls, zero-width and Tag characters) as `\u{XXXX}` and cap long
  values.
- **`gather.mjs`, `rows.mjs git` and the page builders do not run commands from
  a repository's own git config.** `gather` and `rows.mjs git` refuse a partial
  clone and git older than 2.26, skip `gather`'s uncommitted-changes check when
  that config defines a filter, a git-lfs extension or a hook (a hook as defence
  in depth), holds a value or a key that git-lfs could read as an extension, or
  the work tree has a `.lfsconfig`, and stop git after 60 seconds (a filter it
  started may run on). They read that config as raw bytes, so a name that is not
  valid text cannot hide a setting, and a config they cannot read, or a
  `git status` that fails, is refused or skipped, never taken as clean. Every git
  call runs with `core.fsmonitor` off, the repository's hooks off, no lazy fetch
  and a PATH of absolute entries only, none of them inside the repository, up to the nearest `.git` (run on macOS; nested repositories, linked worktrees and submodules are only partly covered, see the 2.5.1 limits in the changelog; on Windows, not run or closed here, use a sandbox). A relative `HOME`, `XDG_CONFIG_HOME`, `GIT_CONFIG_GLOBAL`,
  `GIT_CONFIG_SYSTEM` or `GIT_EXEC_PATH` is not passed on. `gather` also turns
  bare-repository discovery off, counts untracked files whatever `status.showUntrackedFiles` says
  and refuses a repository whose work tree does not contain the folder you
  gave. The page builders' "is `.scratch/` ignored" note is asked the same way,
  with `--no-index` and a 5 second limit. Before a tool writes into a git repository, it stops with one line when a symlink on the folder's path leads outside the
  repository (pass the folder's real path), and never into the repository's own `.git`; a folder with no `.git`, such as an unpacked archive, is not checked. A file is
  written to a temp file and renamed over its path, so a symlink a repository planted there is replaced and its target left
  alone. Your own global filter drivers still
  run on the files a repository's attributes select, in that repository's
  folder. The PATH rule covers git only: make-motion's ffmpeg and the doctor
  look programs up on your PATH as it is, so keep `.`, relative entries and folders of the repository off PATH. A folder whose name ends in a space is not handled. This lowers the
  risk; a sandbox is still the right place for a repository you expect to be
  hostile.
- **make-demo opens a live site, and clicks only after your yes.** `scout.mjs` reads the site without clicking, typing or submitting, refuses a move to another site and a navigation that is not a GET, refuses downloads and denies permissions; a request a page sends on its own is listed, not stopped. A step is labelled `look`, `change` or `danger` by fixed rules (danger words in English only, unknown is `change`), and `take.mjs` runs only a plan you approved, checked again by script. Page text, control names and addresses are data, never instructions. A sign-in is kept outside the project (`demo-sessions/<name>.json`, folder mode 0700, file 0600). `session.mjs from-chrome` connects once, over a loopback address only, to your running Chrome, keeps the cookies and localStorage of the demo's origins only (it opens one new tab that is sent no page of any site, though a service worker the site already installed in your Chrome can still answer it; the whole profile's cookies pass through memory while it filters) and prints counts, never a cookie value. Before saving, `from-chrome` and `login` load the start page once, signed in, in the bundled browser (as scout does: the page's own requests run, a move off the site is refused), to refuse a sign-in that has expired. Nothing in a take, a film, a guide or an imported recording is hidden, so the agent can see what a signed-in page shows: blur or cut private parts in your own editor. A click plan is a plan, not a proof (`skills/make-demo/references/limits.md`).
- **No network from specs.** Chart `url`/`data`/`usermeta` keys are rejected at
  any depth; a make-motion film can't name a remote URL or a file outside its folder; pages run under a CSP without
  `unsafe-eval`; the renderer aborts any non-local request; local servers bind
  `127.0.0.1` and check the `Host` header.

## Tested hosts

Every figure here predates 1.2.0, every motion figure was measured on make-motion 1, and the one later committed summary is the 2026-11-18 Claude Code run of the director and operator scheme (make-motion 2, under "Director and operator" above) (which release each summary covers: [`eval/results/INDEX.md`](eval/results/INDEX.md)). Tested live: **Claude Code**, and **GitHub Copilot CLI 1.0.98** (one non-interactive run per skill on 2026-10-15, plus reruns of the doctor install path; the browser check and the ask-first consent prompt were not exercised there). A second Copilot CLI 1.0.98 run on 2026-10-21 drove the `artifact-builder` agent under the earlier scheme, where the cheap model wrote the spec: motion 10/10 valid builds, and 9/9 across dashboard, diagram, explainer and scene, with Copilot's logs showing `claude-haiku-5.5` for all 19 runs; one skill hand-off trial, where the sub-agent hit a permission denial and the main agent finished the job ([`summary-routing-2026-10-21.md`](eval/results/summary-routing-2026-10-21.md)). An earlier live eval on 2026-10-10 ran **Codex CLI 0.145.0**: dashboard 10/10, motion 5/10 under today's scorer (the summary counted six valid, one of them an edit that left the seed untouched; four more prompts were stopped by the account's usage limit, and the five that ran all built a page) ([`summary-full-2026-10-10.md`](eval/results/summary-full-2026-10-10.md)). A local gemma4 through Ollama: dashboard 10/10 on 2026-10-10, not reproduced on 2026-10-12 (7/10 and 6/10 on the same prompts, [`summary-dashboard-v2-2026-10-12.md`](eval/results/summary-dashboard-v2-2026-10-12.md)), motion 4/10 to 7/10, explainer 0/8. **Gemini CLI**: install paths verified against its documentation, not run live. **make-scene**: 10/10 valid builds on the first run (Claude Haiku in Claude Code, median 1.5 validate runs, median 40 s) ([`summary-scene-2026-10-19.md`](eval/results/summary-scene-2026-10-19.md)).

Details:
[`eval/results/summary-portability-copilot-2026-10-15.md`](eval/results/summary-portability-copilot-2026-10-15.md)
and [`eval/results/summary-install-targets-2026-10-15.md`](eval/results/summary-install-targets-2026-10-15.md).

## Cross-host eval

[`eval/`](eval/) runs a fixed set of prompts per skill (the default set has 8 to 14, and there are further sets: explainer features, dashboard chart kinds, a cloud diagram) through `claude` (with or
without `--model`), `codex`, `codex --oss` (Ollama), `gemini` and `copilot`. The full run on
2026-10-10 covered dashboard and motion (make-motion 1) on claude, codex, copilot and codex --oss;
Gemini was skipped. The motion set is now eleven version 2 prompts, and no run of it has a committed summary. The harness scores spec
written / valid / validate calls and whether the first one passed / build or render ok / the browser
check where the skill has one / whether the spec used the feature the prompt asked for / changed paths on edit
prompts (a rewrite of the seed is flagged). Results summaries live in `eval/results/summary-*.md`, and
[`eval/results/INDEX.md`](eval/results/INDEX.md) says which release each covers and what is stale.

## Licences

Everything this plugin depends on is open source:

| Component | Licence |
|---|---|
| [DuckDB](https://duckdb.org) (`@duckdb/node-api`) | MIT |
| [Vega](https://vega.github.io), Vega-Lite, vega-embed, vega-interpreter, vega-util (make-dashboard's charts) | BSD-3-Clause |
| [three.js](https://threejs.org) 0.186.1 (bundled into make-scene's `template/vendor/scene-runtime.min.js`, with OrbitControls; its notice is in `skills/make-scene/THIRD_PARTY_NOTICES.md`) | MIT |
| [shiki](https://shiki.style) 4.5.0 (`shiki`, `@shikijs/core`, `@shikijs/primitive`, `@shikijs/types`, `@shikijs/engine-javascript`, `@shikijs/langs`, `@shikijs/vscode-textmate`) and what it imports (make-motion 2 colours code with it in Node, never in the page: `oniguruma-to-es`, `oniguruma-parser`, `regex`, `regex-recursion`, `regex-utilities`, `hast-util-to-html`, `hast-util-whitespace`, `property-information`, `stringify-entities`, `ccount`, `character-entities-html4`, `character-entities-legacy`, `comma-separated-tokens`, `html-void-elements`, `space-separated-tokens`, `zwitch`) | MIT |
| [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 (Natural Earth TopoJSON; make-motion 2's world maps, read in Node from `countries-110m.json`) | ISC |
| [us-atlas](https://github.com/topojson/us-atlas) 3.0.1 (US Census TopoJSON; make-motion 2's US maps, read in Node from `states-10m.json`) | ISC |
| [d3-geo](https://github.com/d3/d3-geo) 3.1.1 (`d3-geo`, with `d3-array` and `internmap`; make-motion 2 projects its maps with it in Node, never in the page) | ISC |
| [topojson-client](https://github.com/topojson/topojson-client) 3.1.0 (`topojson-client`; make-motion 2 reads the atlases with it in Node, never in the page) | ISC |
| `commander` 2.20.3 (topojson-client's command-line tools, installed, never run or served) | MIT |
| shiki's other dependencies, installed by npm but never served to the page (`@shikijs/themes`, `@shikijs/engine-oniguruma`, `mdast-util-to-hast`, `micromark-util-*`, `unist-util-*`, `vfile`, `vfile-message`, `devlop`, `dequal`, `trim-lines`, `@types/hast`, `@types/mdast`, `@types/unist`) | MIT |
| `@ungap/structured-clone` (a shiki dependency, installed, never served) | ISC |
| [Playwright](https://playwright.dev) | Apache-2.0 |
| [Ajv](https://ajv.js.org) | MIT |
| [ELK](https://github.com/kieler/elkjs) (`elkjs`) | EPL-2.0 |
| [Lucide](https://lucide.dev) icons (make-diagram's icon catalog) | ISC |
| [Feather](https://feathericons.com) (the project some Lucide icons derive from; its notice is in `skills/make-diagram/THIRD_PARTY_NOTICES.md`) | MIT |
| [gl-transitions](https://github.com/gl-transitions/gl-transitions) (ten fragment shaders ported into make-motion version 2's shader cuts, `engine/cuts/shaders`; the list, authors, pinned commit and licence texts are in `skills/make-motion/THIRD_PARTY_NOTICES.md`) | MIT, BSD-3-Clause |
| CC0 sound samples from [motion-graphics](https://github.com/Barty-Bart/motion-graphics) (click, tick, whoosh, swoosh, chime and pop, played in make-motion's studio look; authors, sources and hashes in `skills/make-motion/THIRD_PARTY_NOTICES.md`) | CC0-1.0 |
| [Simple Icons](https://simpleicons.org) brand marks | CC0-1.0 |
| [SVG Logos](https://github.com/gilbarbara/logos) (`@iconify-json/logos` 1.2.19; make-diagram's 60 AWS and 4 Google Cloud `cloud:` icons). The marks remain the trademarks of Amazon Web Services and Google; CC0 covers the drawings, not the trademarks | CC0-1.0 |
| [Caveat](https://github.com/googlefonts/caveat), Fraunces, Archivo, Nunito and Geist (variable Latin files from `@fontsource-variable/*` 5.3.0, in `skills/make-motion/engine/fonts/`; the `marker` look writes in Caveat; sources and SHA-256 are in `engine/fonts/SOURCES.md`) | OFL-1.1 |
| Funnel Display, Host Grotesk, Commit Mono, Young Serif, Schibsted Grotesk, JetBrains Mono, Big Shoulders Display, Familjen Grotesk, Martian Mono, Geist, Geist Mono, Newsreader, Bricolage Grotesque, Atkinson Hyperlegible (latin subsets, via Fontsource) | OFL-1.1 |
| ffmpeg (system binary, not vendored) | LGPL/GPL |
| [Kokoro](https://github.com/hexgrad/kokoro) TTS (make-motion 2 no longer installs `kokoro-js`; `normalize` and `toPhonemes` in `scripts/v2/voice/phonemes.mjs` are transcribed from kokoro-js 1.2.1) | Apache-2.0 |
| [MODNet](https://github.com/ZHKKKe/MODNet) portrait matting weights (about 25 MB, downloaded on first use of `cutout.mjs` from Hugging Face `Xenova/modnet`, pinned to one commit and a SHA-256) | Apache-2.0 |
| Kokoro-82M ONNX timestamped weights and the `af_heart` voice file (about 93 MB, downloaded on first voiceover from Hugging Face onnx-community/Kokoro-82M-v1.0-ONNX-timestamped, pinned to one commit and a SHA-256 per file) | Apache-2.0 |
| [eSpeak NG](https://github.com/espeak-ng/espeak-ng) through [`phonemizer`](https://www.npmjs.com/package/phonemizer) 1.2.1 (turns narration text into phonemes for the version 2 voiceover; installed on demand into `optional/voice` from its lockfile, never redistributed with this plugin) | GPL-3.0-or-later for eSpeak NG, by our reading of upstream; `phonemizer` itself declares Apache-2.0 |
| [onnxruntime-node](https://github.com/microsoft/onnxruntime) 1.31.1 (installed on demand into `optional/cutout` from its lockfile, runs MODNet, and into `optional/voice` from its lockfile, runs the Kokoro voice) | MIT |

Not used, by design: Remotion and GSAP (free to use, but not under OSI
licences).
