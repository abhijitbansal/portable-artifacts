# Contributing

Thanks for helping. Bug reports, new chart kinds, shots, looks and host support are all welcome.

## Ground rules

- Open an issue first for anything bigger than a fix, so we agree on the shape before you build it.
- One logical change per PR. Every PR needs the maintainer's review and a green CI run before it merges.
- Skills stay offline and open-source: no hosted APIs, no remote URLs in generated pages, no new dependency
  without a lockfile.
- [AGENTS.md](AGENTS.md) is the full engineering guide, for people and coding agents alike.

## Layout

```
.claude-plugin/marketplace.json   one-plugin marketplace: portable-artifacts@portable-artifacts
plugins/portable-artifacts/       the plugin
  .claude-plugin/plugin.json      name, description, version
  skills/<make-*>/                the six skills: SKILL.md, scripts, tests, own package.json and lockfile
  shared/                         code shared by the skills; synced into each skill by tools/sync-shared.mjs
  tools/                          cross-host installer (install.mjs), sync-shared.mjs, installer tests
  agents/                         the optional artifact-builder agent
  eval/                           cross-host eval harness (fake host, no LLM, in CI)
docs/                             the GitHub Pages site: index.html, gallery.html, assets/, media/
docs/superpowers/                 design specs and plans (not published)
tests/pytest/                     checks on the site pages and the CI workflow
scripts/                          audit-on-demand-deps.sh, build_dashboard_gallery.py, check_trailers.sh
.agents/context/                  PRODUCT.md and DESIGN.md: product truth and the site's design system
```

Edit shared code in `plugins/portable-artifacts/shared/` only, then run
`node plugins/portable-artifacts/tools/sync-shared.mjs`. The per-skill `shared/` folders are copies.

## Before you open a PR

Run what CI runs for the area you touched:

```sh
node plugins/portable-artifacts/tools/sync-shared.mjs --check
node --test "plugins/portable-artifacts/shared/test/*.test.mjs"
python3 -m pytest tests/pytest
```

The gallery outputs live in [portable-artifacts-gallery](https://github.com/abhijitbansal/portable-artifacts-gallery).
The page tests that read them skip unless that repository is cloned beside this one; CI always runs them.

For a skill, run `npm ci --ignore-scripts` and then `npm test` in its folder. The installer tests run from
`plugins/portable-artifacts/tools` with `node --test "test/*.test.mjs"` and need `npm ci --ignore-scripts` in `skills/make-motion`.

Any change under `plugins/` bumps the `version` in `plugins/portable-artifacts/.claude-plugin/plugin.json` once per PR
and adds a heading to `plugins/portable-artifacts/CHANGELOG.md`. CI checks this.

Golden images and snapshots change only for an intended visual change, stated in the commit message.

## Commits

Conventional format: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`. A bug fix comes with a test that failed
before it.

If an AI agent helped, credit it with `Co-Authored-By: Claude <noreply@anthropic.com>` (or your agent's equivalent).
The `commit-trailers` check rejects `Claude-Session:` lines and model-named `Co-Authored-By` trailers, which some
agents add by default; edit them out before you push.

## Release showcase

For a release that gets feature clips, a promo, an explainer with the clips embedded, and a guide. Follow this order:

1. Read the `CHANGELOG.md` entry for the release.
2. Render one draft clip per capability, one at a time.
3. Render one promo in viral mode. Before adding voiceover, run `doctor --for voiceover`. If something is
   missing, ask the user once before installing it, and keep the promo silent if they decline.
4. Build the explainer in a folder where the relative `video` paths resolve (otherwise:
   `sections[n].video: file not found`).
5. Write the guide from `USAGE.md`.
6. Copy the results into the gallery and the register page (`docs/gallery.html`), and run the page test
   (`tests/pytest/test_portable_artifacts_page.py`).
7. Zip the results, and leave the working files in place rather than deleting them.
8. End your report with the steps only the maintainer can do.

## On-demand dependencies

Paths below that start with `shared/`, `skills/` or `tools/` are inside `plugins/portable-artifacts/`; `scripts/` is at
the repo root.

make-motion installs its voiceover and cutout packages on demand. Its own `npm audit` cannot see them, so audit,
Dependabot and CI can all report clean while a user's machine gets a vulnerable tree. It therefore installs them with
`npm ci --ignore-scripts --prefix <skill>/optional/<name>`, from a committed lockfile in that folder, with the folder's
own exact-version `overrides`, so `npm audit --package-lock-only` sees them.

When you add or bump one:

1. Audit it with `scripts/audit-on-demand-deps.sh`. CI also runs it weekly in `audit-on-demand-deps.yml`, because
   advisories land without a commit.
2. Fix transitive advisories with exact-version `overrides` in that folder's `package.json`, not by waiting on upstream.
3. Keep `--ignore-scripts` on the install while any package in its lockfile has an install script (`onnxruntime-node`
   downloads Linux x64 CUDA libraries, unhashed; `tools/test/dependency-pins.test.mjs` fails without the flag).

Changing an install command or pin is a cross-surface edit. Check all of these:

- the doctor fix (`shared/doctor.mjs`, synced into every skill with
  `node plugins/portable-artifacts/tools/sync-shared.mjs`)
- the runtime error hint (`skills/*/scripts/lib/doctor-hint.mjs`)
- the plugin README and USAGE, each skill's `SKILL.md`, README and `references/`, and the changelog

Grep the old form across the whole plugin and this file before you push. `tools/test/dependency-pins.test.mjs` guards
the other docs and the code, but not this file.

A pin that fixes a vulnerability must also reach existing installs. The doctor's check must go red for an install made
before the pin (see `staleOverrides` in `shared/doctor.mjs`), otherwise everyone who already installed keeps the
vulnerable version and is never told. Prove it with a real pre-pin install, not a mock: install without the pin, restore
it, run the doctor, run `--fix`, and confirm the version moved.

## Security

Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).
