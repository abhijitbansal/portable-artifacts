import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { renderBlock, syncThemeDocs, run, DOC_FILES, BLOCK_KINDS } from '../sync-theme-docs.mjs';
import { listThemes, loadTheme } from '../../shared/theme.mjs';
import { loadCharacter } from '../../shared/character.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pa-theme-docs-'));

test('every doc block matches the packs', () => {
  assert.deepEqual(syncThemeDocs({ check: true }).changed, []);
});

test('a stale block is reported, and syncing rewrites it', () => {
  const dir = tmp();
  try {
    const file = path.join(dir, 'doc.md');
    const fresh = `Themes: <!-- pa:themes:list -->${renderBlock('list', listThemes())}<!-- /pa:themes:list -->.\n`;
    fs.writeFileSync(file, fresh.replace('`dusk`, ', ''));
    assert.deepEqual(syncThemeDocs({ check: true, files: [file] }).changed, [file]);
    assert.equal(fs.readFileSync(file, 'utf8').includes('`dusk`'), false, 'check mode writes nothing');
    assert.deepEqual(syncThemeDocs({ files: [file] }).changed, [file]);
    assert.equal(fs.readFileSync(file, 'utf8'), fresh);
    assert.deepEqual(syncThemeDocs({ check: true, files: [file] }).changed, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// H14: a misspelt --check (--chek) ran as a plain sync and rewrote the docs. An unknown argument is a usage error and writes nothing.
test('an unknown argument exits 2 with a usage line and writes nothing, on a stale doc', () => {
  const dir = tmp();
  try {
    const file = path.join(dir, 'doc.md');
    const stale = `Themes: <!-- pa:themes:list -->\`old\`<!-- /pa:themes:list -->.\n`;
    fs.writeFileSync(file, stale);
    for (const argv of [['--chek'], ['--check', '--fix'], ['sync']]) {
      const out = { log: [], error: [] };
      assert.equal(run(argv, { files: [file], log: (m) => out.log.push(m), error: (m) => out.error.push(m) }), 2, argv.join(' '));
      assert.match(out.error.join('\n'), /^usage: node .*sync-theme-docs\.mjs \[--check\]/m, argv.join(' '));
      assert.match(out.error.join('\n'), new RegExp(`unknown argument.*${argv.find((a) => a !== '--check').replace('-', '\\-')}`), argv.join(' '));
      assert.deepEqual(out.log, [], 'it said nothing on stdout');
      assert.equal(fs.readFileSync(file, 'utf8'), stale, `${argv.join(' ')} wrote nothing`);
    }
    const out = { log: [], error: [] };
    assert.equal(run(['--check'], { files: [file], log: (m) => out.log.push(m), error: (m) => out.error.push(m) }), 1, '--check on a stale doc exits 1');
    assert.equal(run([], { files: [file], log: () => {}, error: () => {} }), 0, 'no argument syncs');
    assert.notEqual(fs.readFileSync(file, 'utf8'), stale, 'and rewrites');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('renderBlock list is the names as backticked words joined by a comma', () => {
  assert.equal(renderBlock('list', ['a', 'b']), '`a`, `b`');
});

test('renderBlock guide is one bullet per theme with what it suits', () => {
  const lines = renderBlock('guide', listThemes()).split('\n');
  assert.equal(lines.length, listThemes().length);
  for (const name of listThemes()) assert.ok(lines.includes(`- \`${name}\`: ${loadCharacter(name).suits}`), name);
});

test('renderBlock table has a header and one row per theme, with the fonts, the look and what it suits', () => {
  const lines = renderBlock('table', listThemes()).split('\n');
  assert.equal(lines.length, listThemes().length + 2);
  assert.match(lines[0], /^\| Theme \| Display \/ body \/ mono \| Look \| Suits \|$/);
  assert.match(lines[1], /^\|---\|---\|---\|---\|$/);
  for (const name of listThemes()) {
    const t = loadTheme(name);
    const c = loadCharacter(name);
    const row = lines.find((l) => l.startsWith(`| \`${name}\` |`));
    assert.ok(row, name);
    assert.equal(row, `| \`${name}\` | ${t.fonts.display.family} / ${t.fonts.body.family} / ${t.fonts.mono.family} | ${c.summary} | ${c.suits} |`);
  }
});

test('an unknown block kind is refused', () => {
  assert.throws(() => renderBlock('nope', ['a']), /unknown block kind/);
});

test('an unclosed marker is refused, not silently skipped', () => {
  const dir = tmp();
  try {
    const file = path.join(dir, 'doc.md');
    fs.writeFileSync(file, 'x <!-- pa:themes:list --> y\n');
    assert.throws(() => syncThemeDocs({ check: true, files: [file] }), /pa:themes:list/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('every DOC_FILES entry exists and has at least one block', () => {
  assert.ok(DOC_FILES.length >= 11, `${DOC_FILES.length} files`);
  for (const file of DOC_FILES) {
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(BLOCK_KINDS.some((kind) => text.includes(`<!-- pa:themes:${kind} -->`) && text.includes(`<!-- /pa:themes:${kind} -->`)), `${file} has a block`);
  }
});

// F4: the explainer README said "nine themes" and sat outside DOC_FILES, so nothing saw it. Every markdown file of the
// plugin is scanned (CHANGELOG.md is history, node_modules is not ours, and make-motion's migration notes and examples
// quote the nine themes of its Version 1 on purpose).
test('no markdown file of the plugin counts the themes in words, and no pack summary calls a theme "the earlier look"', () => {
  const plugin = path.resolve(path.dirname(DOC_FILES[0]), '../..');
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git' || (e.name === 'references' && dir.endsWith('make-motion'))) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md') && e.name !== 'CHANGELOG.md') files.push(p);
    }
  };
  walk(plugin);
  assert.ok(files.length > 20, `${files.length} markdown files scanned`);
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(!/\b(nine|ten|eleven|twelve) (shared )?themes\b/i.test(text), `${file} counts the themes in words`);
  }
  for (const name of listThemes()) assert.ok(!/earlier look/i.test(loadCharacter(name).summary), `${name}'s summary says "the earlier look"`);
});

test('no doc in DOC_FILES counts the themes in words', () => {
  for (const file of DOC_FILES) {
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(!/\b(nine|ten|eleven|twelve|9|10|11|12) (shared )?themes\b/i.test(text), `${file} counts the themes`);
    assert.ok(!/\bother (six|seven|eight|nine) themes\b/i.test(text), `${file} counts the other themes`);
  }
});
