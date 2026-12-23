#!/usr/bin/env node
// Keeps the theme lists in the docs equal to the shipped themes. A doc wraps a list in a marker pair,
//   <!-- pa:themes:<kind> -->  ...  <!-- /pa:themes:<kind> -->
// and this script rewrites what sits between the markers from the theme files and their character packs
// (shared/theme.mjs, shared/character.mjs). Adding a theme then costs its files, not a prose sweep.
// Kinds: list (inline: `a`, `b`), table (a whole markdown table), guide (one bullet per theme: what it suits).
//   node tools/sync-theme-docs.mjs            rewrite every stale block
//   node tools/sync-theme-docs.mjs --check    list stale files and exit 1 when there are any (CI)
// Any other argument is a usage error (exit 2) and nothing is written.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listThemes, loadTheme } from '../shared/theme.mjs';
import { loadCharacter } from '../shared/character.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS = path.join(PLUGIN, 'skills');

// The docs that carry a theme list, as absolute paths.
export const DOC_FILES = Object.freeze([
  path.join(SKILLS, 'make-explainer/SKILL.md'),
  path.join(SKILLS, 'make-explainer/references/schema.md'),
  path.join(SKILLS, 'make-diagram/SKILL.md'),
  path.join(SKILLS, 'make-diagram/references/schema.md'),
  path.join(SKILLS, 'make-scene/SKILL.md'),
  path.join(SKILLS, 'make-scene/references/schema.md'),
  path.join(SKILLS, 'make-dashboard/SKILL.md'),
  path.join(SKILLS, 'make-dashboard/references/schema.md'),
  path.join(SKILLS, 'make-dashboard/README.md'),
  path.join(PLUGIN, 'README.md'),
  path.join(PLUGIN, 'USAGE.md'),
]);

export const BLOCK_KINDS = Object.freeze(['list', 'table', 'guide']);

const cell = (text) => String(text).replaceAll('|', '\\|');
const fonts = (theme) => [theme.fonts.display, theme.fonts.body, theme.fonts.mono].map((f) => f.family).join(' / ');

/** The text between one marker pair, for a list of theme names (default: every shipped theme). */
export function renderBlock(kind, themes = listThemes()) {
  if (kind === 'list') return themes.map((name) => `\`${name}\``).join(', ');
  if (kind === 'guide') return themes.map((name) => `- \`${name}\`: ${loadCharacter(name).suits}`).join('\n');
  if (kind === 'table') {
    const rows = themes.map((name) => {
      const c = loadCharacter(name);
      return `| \`${name}\` | ${cell(fonts(loadTheme(name)))} | ${cell(c.summary)} | ${cell(c.suits)} |`;
    });
    return ['| Theme | Display / body / mono | Look | Suits |', '|---|---|---|---|', ...rows].join('\n');
  }
  throw new Error(`unknown block kind ${JSON.stringify(kind)}; expected ${BLOCK_KINDS.join(', ')}`);
}

// A list sits inline between its markers; a table or a guide sits on its own lines between them.
const wrap = (kind, body) => (kind === 'list' ? body : `\n${body}\n`);

/** `text` with every block rewritten from the current themes. Throws on a marker with no partner. */
export function rewrite(text, themes = listThemes()) {
  let out = text;
  for (const kind of BLOCK_KINDS) {
    const open = `<!-- pa:themes:${kind} -->`;
    const close = `<!-- /pa:themes:${kind} -->`;
    const count = (needle) => out.split(needle).length - 1;
    if (count(open) !== count(close)) throw new Error(`unbalanced ${open} markers: ${count(open)} open, ${count(close)} close`);
    const pair = new RegExp(`${open}[\\s\\S]*?${close}`, 'g');
    out = out.replace(pair, () => `${open}${wrap(kind, renderBlock(kind, themes))}${close}`);
  }
  return out;
}

/** Rewrites (or with `check`, only reports) every file whose blocks are stale. -> { changed: string[] } */
export function syncThemeDocs({ check = false, files = DOC_FILES } = {}) {
  const changed = [];
  for (const file of files) {
    const before = fs.readFileSync(file, 'utf8');
    const after = rewrite(before);
    if (after === before) continue;
    changed.push(file);
    if (!check) fs.writeFileSync(file, after);
  }
  return { changed };
}

const USAGE = 'usage: node plugins/portable-artifacts/tools/sync-theme-docs.mjs [--check]';

/** The command line. Returns the exit code: 0 in sync or synced, 1 stale under --check, 2 for an argument it does not know (nothing is written). */
export function run(argv, { files = DOC_FILES, log = console.log, error = console.error } = {}) {
  const unknown = argv.filter((arg) => arg !== '--check');
  if (unknown.length > 0) {
    error(`unknown argument${unknown.length > 1 ? 's' : ''}: ${unknown.join(' ')}`);
    error(USAGE);
    return 2;
  }
  const check = argv.includes('--check');
  const { changed } = syncThemeDocs({ check, files });
  if (changed.length === 0) {
    log('theme docs are in sync');
    return 0;
  }
  for (const file of changed) log(`${check ? 'stale' : 'updated'}: ${files === DOC_FILES ? path.relative(PLUGIN, file) : file}`);
  if (!check) return 0;
  error('run: node plugins/portable-artifacts/tools/sync-theme-docs.mjs');
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = run(process.argv.slice(2));
}
