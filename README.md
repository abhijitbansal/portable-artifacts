<p align="center">
  <a href="https://abhijitbansal.github.io/portable-artifacts/"><img src="docs/img/portable-artifacts/readme-hero.gif" alt="Clips from films made by make-motion: a headline, a few lines of JSON being typed and the frame they draw, a planet chart, a hand-drawn diagram and a sales chart" width="100%"></a>
</p>

<h1 align="center">portable-artifacts</h1>

<p align="center">
  <b>Turn a prompt into an MP4 explainer film, rendered on your own machine.</b><br>
  Also explainer pages, diagrams, dashboards, 3D scenes and web product demos, each from one small JSON spec.<br>
  Skills for Claude Code, Codex, Copilot and Gemini CLI. No account, no cloud.
</p>

<p align="center">
  <a href="https://github.com/abhijitbansal/portable-artifacts/actions/workflows/test.yml"><img src="https://github.com/abhijitbansal/portable-artifacts/actions/workflows/test.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-1b347f" alt="MIT licence"></a>
  <a href="plugins/portable-artifacts/CHANGELOG.md"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fabhijitbansal%2Fportable-artifacts%2Fmain%2Fplugins%2Fportable-artifacts%2F.claude-plugin%2Fplugin.json&query=%24.version&label=version&color=1b347f" alt="plugin version"></a>
</p>

<p align="center">
  <a href="https://abhijitbansal.github.io/portable-artifacts/"><b>Site</b></a> ·
  <a href="https://abhijitbansal.github.io/portable-artifacts/gallery.html">Gallery</a> ·
  <a href="plugins/portable-artifacts/USAGE.md">Usage</a> ·
  <a href="plugins/portable-artifacts/CHANGELOG.md">Changelog</a>
</p>

## Install

Claude Code:

```
/plugin marketplace add abhijitbansal/portable-artifacts
/plugin install portable-artifacts@portable-artifacts
```

Codex, Copilot, Gemini CLI and other agents:

```
npx skills add abhijitbansal/portable-artifacts --skill make-dashboard make-demo make-diagram make-explainer make-motion make-scene
```

Then ask your agent for something:

```
/make-motion a 20-second film: why our signups doubled in Q3
/make-dashboard from sales.csv
```

## Six skills

| | |
|---|---|
| <img src="docs/media/motion-poster.jpg" width="320" alt="A frame from a film built by make-motion"> | **`/make-motion`**<br>MP4 films from a script of shots, in seven looks, with optional local voiceover and music. |
| <img src="docs/media/demo-poster.jpg" width="320" alt="A frame from a walkthrough film of a web product, built by make-demo"> | **`/make-demo`**<br>A demo film and guide of a web product from a URL and a few use cases. You approve a click plan first, and nothing is clicked until you do. |
| <img src="docs/media/thumbs/explainer-how-it-works.jpg" width="320" alt="An explainer page built by make-explainer"> | **`/make-explainer`**<br>Recaps, concept pages, checklists, plans you answer on the page, and slide decks. |
| <img src="docs/media/thumbs/cloud-architecture.jpg" width="320" alt="An architecture diagram built by make-diagram"> | **`/make-diagram`**<br>Architecture, flow, sequence and state diagrams, with stories that play along the edges. |
| <img src="docs/media/thumbs/product-performance.jpg" width="320" alt="A dashboard built by make-dashboard"> | **`/make-dashboard`**<br>Charts from CSV, Parquet, JSON, DuckDB, SQLite, Postgres or MySQL. Every chart shows its SQL. |
| <img src="docs/media/thumbs/scene-city.jpg" width="320" alt="A 3D city scene built by make-scene"> | **`/make-scene`**<br>Your rows as an explorable 3D world: a city, forest, galaxy or terrain, with a camera tour. |

Every image in the table is a real output, and the clip at the top is cut from real films. The [gallery](https://abhijitbansal.github.io/portable-artifacts/gallery.html)
shows each one next to the spec that made it.

## Why it is different

- **Offline by construction.** Each page is one self-contained file with a `default-src 'none'` Content-Security-Policy.
  Specs cannot name a remote URL. No account, no cloud.
- **Spec in, file out.** The model writes a short JSON spec. Deterministic scripts validate it, lay it out, render it
  and check it at phone and desktop width. Same spec, same file.
- **Any agent.** One set of skills for Claude Code, Codex, Copilot and Gemini CLI.
- **A cheap model runs the builds.** Measured on 2026-11-18: an Opus director wrote the specs and a Haiku operator ran
  the build command; 10 of 10 films were valid, $4.66 for all ten
  ([run summary](plugins/portable-artifacts/eval/results/summary-director-operator-2026-11-18.md)).
- **Open source.** MIT, built on DuckDB, Vega-Lite, ELK and three.js. Model downloads are pinned to a commit and a
  SHA-256.

## How it works

```
prompt  ->  your agent writes spec.json  ->  validate, lay out, render, check  ->  one .html or .mp4
```

The [plugin README](plugins/portable-artifacts/README.md) covers each skill, themes, the director and operator split and
the security model. [USAGE](plugins/portable-artifacts/USAGE.md) has per-host install steps, prompts to try and
troubleshooting.

<details>
<summary>Installed from the old claude-skills marketplace?</summary>

`portable-artifacts@claude-skills` still works and updates from this repository. Install from one marketplace only,
either `portable-artifacts@portable-artifacts` or `portable-artifacts@claude-skills`: both at once load duplicate
`/make-*` skills. Installed with `npx skills add` or a clone of claude-skills? Reinstall with the commands above.

</details>

## Contributing

Issues and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). Report security issues privately, as
described in [SECURITY.md](SECURITY.md).

## Licence

MIT. See [LICENSE](LICENSE).
