import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { renderBlock, syncThemeDocs, DOC_FILES, BLOCK_KINDS } from '../sync-theme-docs.mjs';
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

test('no doc in DOC_FILES counts the themes in words', () => {
  for (const file of DOC_FILES) {
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(!/\b(nine|ten|eleven|twelve|9|10|11|12) (shared )?themes\b/i.test(text), `${file} counts the themes`);
    assert.ok(!/\bother (six|seven|eight|nine) themes\b/i.test(text), `${file} counts the other themes`);
  }
});
