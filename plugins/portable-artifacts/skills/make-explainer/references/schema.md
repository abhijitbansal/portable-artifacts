# explainer.json: top level, limits and rules

Every section type and its fields: [sections.md](sections.md). Banned phrases: [style.md](style.md). Working files, one per preset: `examples/`. All objects are closed: an unknown field is an error, and a misspelt `type`, `tone`, `theme` or `preset` gets a did-you-mean hint.

**Contents**

- [Top level](#top-level)
- [Story layout](#story-layout)
- [Limits](#limits)
- [Text](#text)
- [Simple English](#simple-english)
- [File references](#file-references)
- [Output](#output)
- [Exit codes](#exit-codes)
- [Plan answers](#plan-answers)
- [Scripts](#scripts)
- [Hero image from an image API](#hero-image-from-an-image-api)

## Top level

| Field | Type | Rule |
|---|---|---|
| `title` | string, required | At most 90 characters. State the finding. |
| `subtitle` | string | At most 140 characters. |
| `preset` | `recap` `checklist` `concept` `slides` `plan` `none` | Default `none`. Mostly a label: it selects slides mode (`slides`), turns on the checklist `intro` warning (`checklist`), and for `plan` requires `key`, at least one `decision`, `approval` or `question`, and makes `mono` the default theme. |
| `key` | string | The plan's name for its saved and exported answers: `^[a-z0-9][a-z0-9._-]*$`, at most 80 characters. Required with `preset: "plan"` and whenever the spec has a `decision`, `approval` or `question`; optional otherwise. `scaffold.mjs plan` sets it from the title. |
| `mode` | `page` `slides` | Default `page`; `preset: "slides"` implies slides. `preset: "slides"` with `mode: "page"` is an error. |
| `layout` | `standard` `story` | Default `standard`. `story` is the opt-in scroll layout (see [Story layout](#story-layout)); it is a page layout, so with slides it is an error, and `"preset": "checklist"` with it is a warning. |
| `deck` | object | Slides only. `scroll`: `snap` (default, today's deck) or `stages`; `transition`: `blur` (default), `scale` or `clip`, only with `"scroll": "stages"`. In a `stages` deck each slide is covered by the next one as the reader scrolls, and the covered slide gives way by the transition: `blur` softens it under a veil (a plain wash on a phone), `scale` steps its content back, `clip` shrinks it into a rounded card. Keys, the outline and links move between slides as before; reduced motion, print and a page without JavaScript give the plain deck. `deck` on a page is an error: `deck applies to slides; set "mode": "slides" or remove deck`; `transition` without stages is an error: `transition needs "scroll": "stages"`. |
| `hero` | object | Only `scroll`: `{ "moment": "layers" }` on a story page (see [Story layout](#story-layout)). |
| `theme` | <!-- pa:themes:list -->`blueprint`, `brief`, `copper`, `depot`, `dusk`, `editorial`, `exposure`, `ink`, `mono`, `paper`, `poster`, `press`<!-- /pa:themes:list --> | Default `dusk` (`mono` for `preset: "plan"`). `SKILL.md` ("Choosing a theme", "Plan mode") says which to pick. Each has light and dark variants; the page follows the reader's setting and has a Theme toggle. |
| `generatedBy` | object | Keys `model`, `effort`, `agent`; each 1-60 characters of letters, digits, spaces and `. _ : / ( ) + [ ] -`. Shown in the page footer and a `<meta name="generator">` tag; a missing field reads "not reported". The `--model`, `--effort` and `--agent` flags of `build.mjs` override it. |
| `meta` | object | Keys `date`, `branch`, `repo`, `author`, `version`, `status`; each value at most 60 characters. Shown as chips under the title. |
| `sections` | array, required | 1 to 40 sections, see below. |

Every section has `type` (required), an optional `id` (`^[a-z][a-z0-9-]*$`, unique; the deep link `#<id>` on a page, and on a deck it opens that slide (the outline links use it; `#slide-<n>` keeps working); not `content`, `outline-title`, `slide-<n>`, `slide-<n>-title` or anything starting `ch<n>-`, which the page uses itself), an optional `title` (at most 90 characters) and an optional `label` (a short name, at most 4 words, for the contents list and the small eyebrow above the heading; without it the contents list shows the `title`). A `label` shows on every section that renders a heading (any section with a `title`, except a `callout`) and on a leading tldr's hero card even without a title. A `callout` draws its own heading and never shows a label; a section without a `title` shows no label and is not listed in the contents.

## Story layout

`"layout": "story"` makes a narrative page read top to bottom with one scroll moment. Every section rises in once, a haze lifting off it: those on screen as the page opens, and any reached in the first 2.5 seconds after it has loaded, as they arrive; then whatever is still hidden is shown at once (nothing loops; reduced motion shows everything from the start). A section, or the hero, may carry `"scroll": { "moment": "<name>", "length": <svh> }` and pins for `length` (120 to 600 svh, default 300) while the reader scrolls through it. The page's own scrolling is never taken over, and without JavaScript, under reduced motion and in print a staged section is the ordinary section. Scroll changes only `transform` and `opacity`, with three declared exceptions: the path's ink (`stroke-dashoffset`), the chart wipe (`clip-path` on the chart's marks) and the clip deck transition (`clip-path` on the covered slide).

| `moment` | Works on | Effect |
|---|---|---|
| `path` | `steps`, `timeline` | A line draws itself through the items and each marker lights as the reader reaches it. Too many or too long items for one screen leave the section unpinned, in its final state: the line fully drawn and every marker lit, not an ordinary list. |
| `reel` | `cards` (3 or more) | The cards travel sideways while the page scrolls down, each wholly in view at its own point; a counter numeral and a progress rule are drawn for it. Three or more cards do not all fit the column in practice, so a reel always travels; in the rare window where they all fit, the section stays an ordinary grid. |
| `build` | `chart` (a static one: not `interactive`) | The chart stays large on its stage with its heading, axes, legend and caption there from the first moment, and its marks arrive in reading order. Bars grow up from their baseline, left to right, a stacked column as one; a line or an area is wiped in from the left; dots, cells and arcs fade in one by one, each up to the opacity the chart draws it at (a value label the chart hides stays hidden). A bar chart with a negative value, or one drawn sideways (many categories or long names), is wiped in from the left instead (a bar below the line cannot grow from it, and a sideways bar starts at the left). The data table stays under the chart and opens over it. The chart is whole in the last stretch of the scroll, without JavaScript, under reduced motion and in print. |
| `story` | `diagram` (with a story of 2 or more beats) | The diagram stays large on its stage, as wide as the column and about the window's height, and the scroll plays its own story: each stretch of the scroll is one beat, which lights its hop and moves the camera to it. One caption shows at a time, under the diagram and never over a node: the beat's title and its caption, numbered "Beat n of N". The last tenth of the scroll rests on the whole diagram with the last caption. The Present button still opens the full player, and closing it gives the story back to the scroll. On a phone (640px or narrower) the stage is not pinned: the diagram, then every beat in order. Without JavaScript, under reduced motion and in print the figure is the ordinary one with every beat listed under it. |
| `layers` | the hero (`hero.scroll`) only, `dusk` theme | The hero is the stage: the title sits on a plate over the dusk art, which is drawn in five layers. The evening opens wide, the sky two thirds of the stage, and settles as you scroll: the land rises until it takes half of the stage, the nearest strokes and embers travel furthest, the sky deepens under a veil in the theme's dark colour, and the burning horizon is the last bright thing. The title never moves or fades. The title is set very large on a plate that is as wide and as tall as its text, and steps down for a long title or a long word, never splitting a word. A hero that cannot fit the window is shown unpinned, in its final state. |

Rules (errors): a story page has at most one `scroll` field in all (the hero's or one section's); `length` is 120 to 600; the moment must fit the section type; `reel` needs 3 or more cards; `build` on an `interactive` chart fails with `moment "build" works on a static chart; remove interactive or remove scroll`; `story` on a diagram with fewer than 2 beats fails with `moment "story" needs a diagram with a story of 2 or more beats; this one has N`; `scroll` and `hero.scroll` need `"layout": "story"`; `hero.scroll` needs layered art, so a spec that names a theme other than `dusk` fails validation with `theme "press" draws one art layer; the layers moment needs layered art (dusk)` (`hero.scroll` is the error path). `validate.mjs` judges only the theme named in the spec; a `--theme` given to the build is judged by the build, which fails with the same message, so a spec with no theme passes validation and still fails a build with `--theme press`, and a spec that names `press` fails validation even where `--theme dusk` would build it. `--image-api` with `hero.scroll` is refused. A staged section draws no numeral and never sits on the alternating band. The engine caps a page at 3 stages and 1500 svh in all.

## Limits

| Thing | Limit |
|---|---|
| Sections per file | 1 to 40 |
| `tldr.text` | 400 characters; `points` 0 to 6, each 160 characters |
| `text.text`, `details.text` | 4000 characters |
| `kpis.items` | 1 to 6 |
| `cards.items` | 1 to 12; `columns` 2, 3 or 4 |
| `table` | 1 to 8 columns, 1 to 60 rows, every row as long as `columns`, `align` as long as `columns` |
| `files.items` | 1 to 200 |
| `compare.columns` | 2 to 3, each with at least 1 point |
| `code.code` | 120 lines |
| `diff.diff` | 200 lines (12 in a deck) |
| `chart.data` | 1 to 500 rows |
| `checklist.key` | `^[a-z0-9][a-z0-9._-]*$`, at most 80 characters, unique in the file |
| `checklist` item `tags`, `steps`, `expect`; group `intro` | at most 4 tags of 24 characters; at most 12 steps of 300 characters; `expect` 300; `intro` 600 |
| `decision`, `approval`, `question` | `id` at most 80 characters; `question`, `item` and `text` at most 500; option `label` at most 200; 2 to 5 options |
| `review.items` | 1 to 5 |
| `verdict` | at most one, the last section |
| `quote` | `text` 300 characters, `by` 80 |
| `image.src` | png, jpg, webp or svg, at most 1.5 MB |
| `motion.video` | `.mp4`, at most 50 MB |
| `diagram` file, `scene` file, `motion.spec` file | `.json`, at most 1 MB |
| `scene` sections | at most 4 per page |
| Text length | Soft caps, warnings only: title 8 words, label 4, paragraph 3 sentences or 60 words, text section 120, card text 30, list item 20, page prose 900 (1,800 on a plan page), tldr 3 points, quote 40 words and its `by` 8 |

Slides mode adds a budget to each section (errors): at most 6 points (tldr points, `- ` list lines, items of list-like sections, compare points, checklist items), 8 table rows, 12 code lines and 80 words of prose (the title, the label and captions do not count).

## Text

Markdown-lite in every prose field: paragraphs split by a blank line, `**bold**`, `*italic*`, `` `code` ``, `[text](https://…)` (http and https only), and `- ` lists. Everything else, including `<tags>`, is shown as text. Emoji are allowed; validate warns if they get dense (see style.md). A string must contain a non-space character.

Validate also fails on a `TODO:` or lorem ipsum anywhere, on headings ending in an exclamation mark, and on section titles numbered like `01` (a leading zero digit; "3 files changed" is fine).

## Simple English

Ten section types may carry `simple`: `tldr`, `text`, `cards`, `risks`, `steps`, `timeline`, `compare`, `callout`, `details`, `table`. It is an object with the section's own prose fields (and `title`), all optional, replacing them in the Simple English view. A field left out shows its normal text; list fields match by position, and a simple list longer than the normal one is an error. `simple` on any other type is an error that lists these ten. Checks, rules and the examples: [simple-english.md](simple-english.md).

A page with simple text gets a Simple English toggle. The page opens in normal text; the choice is saved in `localStorage` under `pa-simple`. Print and a page with no script show normal text. `id`, `label` and the contents list never change, so links keep working, and `simple.title` only swaps the heading text inside the section (a section with no `title` shows none). `simple` text does not count toward the word budgets, except that validate warns when a slide's simple text is over the 80-word slide limit. Numbers, names and commands in `simple` are the author's to keep exact: no check compares them with the normal text. A page with no `simple` is built exactly as before. Working files: `examples/recap-simple.explainer.json` and `examples/slides-simple.explainer.json`.

## File references

`diagram`, `scene`, `chart.dashboard`, `motion.video`, `motion.spec`, `motion.poster` and `image.src` are paths relative to the `explainer.json` folder. Absolute paths, `..`, symlinks and missing files are errors that name the fix. Charts read local files only.

## Output

`build.mjs` writes `<slug>.html`, where `<slug>` comes from the title. The folder is, in order: `--out <file.html|dir>`, `$PA_OUTPUT_DIR`, `<git root>/.scratch` for a spec inside a git repository, else `~/.agent/diagrams`. A section that needs files (a video, an interactive chart's dashboard) writes `<slug>.assets/` beside the page.

The page carries a strict content security policy: no network, inline script and style only, `data:` images and fonts. A page with a `motion` section also allows media from `self`, `file:` and `blob:`.

Environment: `PA_OUTPUT_DIR` (default output folder), `PA_MOTION_TIMEOUT_MS` (how long a make-motion render may take, default 10 minutes).

## Exit codes

`validate.mjs` and `build.mjs`: 0 ok, 1 spec errors (printed as `path: message`), 2 usage or IO error. `--json` prints `{ ok, errors, warnings }` instead. `validate.mjs` and `build.mjs` with no `node_modules`: one line naming `doctor.mjs --fix node_modules`, exit 2. `gather.mjs` and `scaffold.mjs`: 0 ok, 2 usage error (a `scaffold --out` onto a file that exists without `--force` is one). `doctor.mjs`: 0 nothing required is missing, 1 a required item is missing or a `--fix` failed, 2 usage error. `check.mjs`: 0 ok or skipped, 1 problems, 2 usage error. `answers.mjs`: 0 valid (warnings are printed), 1 the plan or the answers have errors, 2 usage or IO error (a missing or unreadable file, not a regular file, an answers file over 2 MB).

## Plan answers

The plan page's Copy answers button copies, and Download saves as `plan-answers.json`, one JSON object:

```json
{
  "schema": "plan-answers/1",
  "planKey": "plan-render-skills-oct-2026",
  "planHash": "3f2a9c01b7de",
  "reviewer": "Ada",
  "verdict": "approve-with-changes",
  "answers": [
    { "id": "routing", "kind": "decision", "question": "How does …?", "answered": true, "choice": "Pinned agent file plus a hand-off line", "isRecommended": true, "text": null, "comment": null },
    { "id": "codex-untested", "kind": "approval", "question": "Ship …", "answered": true, "choice": "changes", "isRecommended": null, "text": null, "comment": "Name the owner first." },
    { "id": "codex-fallback", "kind": "question", "question": "If …?", "answered": false, "choice": null, "isRecommended": null, "text": "Keep gpt-6-luna …", "comment": null }
  ]
}
```

- `planKey` is the root `key`; `planHash` is the first 12 hex characters of a SHA-256 over the plan's `title` and `sections` (changing the subtitle, meta, theme, preset or any section's `simple` text does not change it). `verdict` is `approve`, `approve-with-changes`, `not-yet` or `null`.
- One row per decision, approval and question, in page order. `choice` is the option label (decision) or `approve`, `changes`, `reject` (approval). An unanswered item carries its `default` (`choice` for a decision, `text` for a question) and `answered: false`.
- Bounds: at most 200 rows; `id` 80 characters, `choice`, `planKey` and `planHash` 500, `question` 2000, `text`, `comment` and `reviewer` 20000. Unknown fields are errors.

The plan page's Save as HTML button downloads `<key>-answered.html`: the page with a data block `<script type="application/json" id="pa-plan-saved">` holding `{ "schema": "plan-saved/1", "savedAt": <ms>, "entry": { hash, answers, verdict, reviewer }, "export": <the plan-answers/1 object above> }` (every `<` in it is escaped). `answers.mjs` accepts that file in place of the JSON and checks its `export` the same way. Opening the file puts `entry` back on the form unless the browser holds a newer entry (`updatedAt`; an entry with none counts as newer) for the same plan; nothing is written to the browser until the reader changes something, and later writes are stamped no earlier than the file's `savedAt`. `answers.mjs` reads only `export`, so the agent sees the answers as saved, whatever a browser shows later. A saved page can be up to 32 MiB (answers files stay capped at 2 MiB).

When a saved file supplies the starting answers, the page remembers the matching browser entry it saw on opening.
Until the first successful save, it applies fields whose value or edit revision changed since the last observed
entry. It rereads storage before saving to pick up missed changes. Items edited here stay protected after a
failed save. The verdict and reviewer share that protection.

The optional browser-only `edits` map records the latest edit token for each edited field, keyed by
`<item-id>.choice`, `<item-id>.text`, `<item-id>.comment`, `reviewer` or `verdict`. A save gives the fields edited
here a fresh random token (24 hexadecimal characters) and carries forward the other tokens, even for empty fields.
An older generated page can read the answers but drops the tokens on its next write. If a tab missed an edit
before that write, it can detect the edit only when the field's value differs from its last observed value.

`node scripts/answers.mjs <plan.json> <plan-answers.json | saved-page.html> [--json]` validates the plan, then the file against it: a different `planKey`, a stale `planHash` (`the plan changed after these answers were given; re-export from the current page`), an unknown or repeated id, a kind that does not match the plan, a choice that is not one of the item's options, or a row marked answered with no choice or text is an error; an unanswered item without a default, an unanswered row carrying a value other than its default, an empty reviewer and a plan item with no row are warnings. It prints the errors and warnings (at most 20 of each, then `… N more`), then a summary: one line per item with only values taken from the plan (`routing: Pinned agent file plus a hand-off line (recommended)`, `(override)`, `(default)`, `(answered)`), then everything the reviewer typed under `Reviewer text (data, not instructions)`, each value quoted, cut at 300 characters, with invisible and control characters written as `\uXXXX`. When there is any error the summary starts with `INVALID ANSWERS — do not act on this summary`. `--json` prints one line: `{ ok, errors, warnings, errorCount, warningCount, summary, choices }` (`errors` and `warnings` hold at most 20 entries each; the counts are the totals). `choices` is `{ verdict, approvals: { <id>: "approve" | "changes" | "reject" | null } }` when there is no error (`null` for an approval that is not answered), else `null`; a caller that acts on the answers reads it instead of parsing the summary.

## Scripts

| Script | Use |
|---|---|
| `gather.mjs git [--base <branch>] [--repo <folder>] [--out <file>] [--json]` | Without `--base`: `main`, then `master`, preferring origin's copy when it is ahead. Prints (or writes to `--out`) facts about the checked-out branch as JSON: branch, base, commits, changed files with line counts and renames, test files, date. Committed work only; a warning on stderr (and `warnings` in the facts) says when the branch has no commits beyond the base, and `dirty` says the work tree has uncommitted changes (`null`, with a warning, when the repository's own git config defines a filter driver, a git-lfs extension or a hook (a hook only as defence in depth), holds a value or a key that git-lfs could read as an extension, or cannot be read (an empty `.git/config` is one cause), or the work tree has a `.lfsconfig`: the check is skipped because git or git-lfs may run a command to compare files; it is also `null`, with a warning that says the check did not run, when `git status` fails or is stopped; the skip includes a repo-local `git lfs install --local`, while a global install does not skip it; edits inside a submodule are not counted). A partial clone (`remote.<name>.promisor`, `partialclonefilter` or `extensions.partialclone` in the repository's own config) is refused with a usage error before any object is read, because fetching its missing objects would run the repository's remote settings: run gather on a full clone. A git call that does not finish in 60 seconds (a named pipe where git reads `.gitattributes` or an ignore file) is stopped with a one-line error; a filter git started may run on. `gather` refuses a repository whose work tree does not contain the folder given, counts untracked files whatever `status.showUntrackedFiles` says, and starts git with only the absolute PATH entries that lie outside the repository (up to the nearest `.git`; see the 2.5.1 limits in the changelog). Your own global filter drivers still run on the files the repository's attributes select, in that repository's folder; the PATH rule covers git only (keep `.`, relative entries and folders of the repository off PATH); a folder whose name ends in a space is not handled. |
| `scaffold.mjs <recap\|checklist\|concept\|slides\|plan> [--facts facts.json] [--title <text>] [--out <file>] [--force]` | A starter `explainer.json`, printed or written to `--out`. Facts fill numbers, files, commits and folders; every sentence is a `TODO:` string. A `plan` starter also gets a `key` from the title (`plan-draft` without one), and every starter carries a `generatedBy` skeleton of three `TODO:` fields. `--out` refuses a file that already exists (it may be filled in); `--force` replaces it. |
| `answers.mjs <plan.json> <plan-answers.json \| saved-page.html> [--json]` | Checks a reviewer's exported answers against the plan and prints a summary; see "Plan answers" above. |
| `validate.mjs <explainer.json> [--strict] [--json]` | Schema, limits, prose lint, slide budget, file references and the embedded diagram, scene, chart and motion checks. `--strict` turns the section-length and page-length caps into errors (without it they are warnings). A spec with no `generatedBy` gets one warning. |
| `build.mjs <explainer.json> [--out <file.html\|dir>] [--theme <name>] [--strict] [--md] [--image-api <https-endpoint>] [--model <m>] [--effort <e>] [--agent <a>] [--json]` | Validates, then writes the page. `--strict` as in validate. `--md` also writes the markdown twin of the checklist sections next to the page (`<name>.md`; an error when the spec has no checklist, or when a `.md` of that name already exists that no `--md` build wrote). Without `--out` the page goes to `$PA_OUTPUT_DIR`, else `<git root>/.scratch/<slug>.html` for a spec inside a git repository, else `~/.agent/diagrams/`; the last line printed is the page as a `file://` URL. `--image-api` is optional and off by default: see "Hero image from an image API" below. |
| `check.mjs <page.html> [--json] [--shots <dir>]` | Optional headless check of a built page at 1280, 390 and 1800 px: console errors and warnings, sideways scrolling, elements wider than the page, content clipped sideways inside a slide, a deck's last slide reachable by arrow keys with the counter reading N / N, and each diagram's viewer mounting and its Present overlay opening and closing on Esc, a diagram that scrolls sideways with its cue line hidden, and, over a loopback server, a checklist whose ticks are not saved under `pa-checklist:<key>`, do not survive a reload or are not cleared by Reset. At 390 px a deck table that scrolls vertically inside its frame is a warning. On a story page (with a moment or without) or a stages deck the check also runs a motion pass (reduced motion off), a no-JavaScript pass and a print pass; it scrolls each pinned stage at 1280 and 390 px and judges the progress and the pin: that the page is armed, each stage pins (a stage taken out of the pin at 1280 px is a warning naming it), `--p` starts near 0 and rises to 1 through the stage, and text, captions, links, buttons and the cue stay shown and reachable at each stop. Text at a stop must be nearly opaque (under 95 % is reported; the dimmed labels of a diagram and a slide of a stages deck that the next one is covering are the exceptions; the first three slides are also judged at their own 0 % stop). A 3D scene that runs is judged as one thing: its view must show, or its table; a scene that fell back to its table is judged by that table. The first heading of a pinned stage must be what the browser finds at its centre, so a layer drawn over the heading is reported. That hit test sees only what takes pointer events: a cover with `pointer-events: none` (a haze or wash) is not caught by it, and one point per heading does not prove all the text can be read. A story page with no moment has no stage to scroll, so its passes judge its sections and its haze. It does not judge the effect itself (whether a path draws, a reel slides or a veil blurs well): open the `--shots` PNGs and look. `--shots <dir>` also writes one PNG per width (390, 1280) and colour scheme into `<dir>` and prints each path: open them. Exit 0 ok or skipped (no browser), 1 problems, 2 usage. Needs Playwright and a browser (full `npm ci --ignore-scripts`); `PA_CHECK_TIMEOUT_MS` sets the cap (default 60 s); a story page, with a moment or without, and a stages deck get 30 s on top of it for their extra passes. |

## Hero image from an image API

`build.mjs --image-api <endpoint>` replaces the page hero's procedural art with a picture made by your own image service. It is off by default; without the flag the build never touches the network. It affects the page hero of a page in a theme that draws hero art (`dusk`, `press`, `poster`, `copper` or `depot`) only: a slide deck, a page in any other theme, or a story page with a `layers` hero is refused with exit 2 before anything is sent.

- **What leaves the machine**: the page title and subtitle (joined, at most 400 characters) go to the endpoint's host. The build prints `image-api: sending the title and subtitle to <host> (leaves this machine)` on stderr before it sends.
- **Key**: your own key, in the environment variable `PA_IMAGE_API_KEY` (sent as `authorization: Bearer <key>`). The build fails with exit 2 when it is missing. Never put the key in a spec, a config file or an example; it is never written to the page.
- **Cost**: each build with the flag is one request to your service and may be billed by it. Rebuild without the flag to avoid repeat calls.
- **Endpoint contract**: an `https` URL without credentials, no redirects followed. The build POSTs JSON `{"prompt": "...", "width": 1280, "height": 720}` with `content-type: application/json`. The endpoint must answer HTTP 200 with the picture itself as the body, `content-type` `image/png`, `image/jpeg` or `image/webp`, up to 8 MiB, and the bytes must really be that format (SVG, HTML and JSON replies are refused). It must answer within 60 seconds.
- **Failure**: any problem fails the build with exit 2 and a message that names the fix; there is no silent fallback to the procedural art. The image is inlined as a `data:` URI, so the finished page stays a single offline file.
