// `--look` on film.mjs and import.mjs: a name outside the form's list is usage (exit 2) that names the list, before any file is read. No browser, no ffmpeg.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FILM_LOOKS, STILLS_LOOKS, TALL_LOOKS, LOOKS } from '../scripts/lib/schema.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILM = path.join(SKILL, 'scripts', 'film.mjs');
const IMPORT = path.join(SKILL, 'scripts', 'import.mjs');
const run = (script, args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd: os.tmpdir() });
const filmArgs = (...rest) => ['/nowhere/demo.json', '--take', 'take-1', ...rest];

test('a film takes the film looks: a stills look is usage and the message names the six', () => {
  const r = run(FILM, filmArgs('--look', 'cosmos'));
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.ok(r.stderr.includes(FILM_LOOKS.join(', ')), r.stderr);
  assert.ok(r.stderr.includes('--look'), r.stderr);
});

test('a 9:16 promo takes six looks: studio, midnight and terminal are usage and the message names the six; so does the default format', () => {
  for (const look of ['studio', 'midnight', 'terminal']) {
    for (const args of [['--promo', '--look', look], ['--promo', '--format', '9:16', '--look', look]]) {
      const r = run(FILM, filmArgs(...args));
      assert.equal(r.status, 2, r.stdout + r.stderr);
      assert.ok(r.stderr.includes(TALL_LOOKS.join(', ')), r.stderr);
      assert.ok(!r.stderr.includes('midnight, terminal'), 'the list does not offer the two looks it refuses');
    }
  }
});

test('a 16:9 promo takes every look: a name outside them is usage and the message names the nine', () => {
  const r = run(FILM, filmArgs('--promo', '--format', '16:9', '--look', 'pop'));
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.ok(r.stderr.includes(LOOKS.join(', ')), r.stderr);
});

test('--json says the same as one JSON line', () => {
  const r = run(FILM, filmArgs('--look', 'poster', '--json'));
  assert.equal(r.status, 2);
  const body = JSON.parse(r.stdout.trim());
  assert.equal(body.ok, false);
  assert.ok(body.errors[0].message.includes(FILM_LOOKS.join(', ')), r.stdout);
});

test('a hostile look name is not echoed whole into the message', () => {
  const r = run(FILM, filmArgs('--look', `x\u001b[31m${'y'.repeat(300)}`));
  assert.equal(r.status, 2);
  assert.ok(!r.stderr.includes('\u001b'), 'no raw escape reaches the terminal');
  assert.ok(r.stderr.length < 600, `${r.stderr.length} characters`);
});

test('the recording command takes the stills looks: a film-only look is usage naming the eight, and --look has no meaning with --scenes or --compare', () => {
  const bad = run(IMPORT, ['/nowhere/cuts.json', '--look', 'studio']);
  assert.equal(bad.status, 2, bad.stdout + bad.stderr);
  assert.ok(bad.stderr.includes(STILLS_LOOKS.join(', ')), bad.stderr);
  const scenes = run(IMPORT, ['/nowhere/rec.mp4', '--scenes', '--look', 'keynote']);
  assert.equal(scenes.status, 2, scenes.stdout + scenes.stderr);
  assert.match(scenes.stderr, /--look/);
  const compare = run(IMPORT, ['/nowhere/import-1/film.json', '--compare', 'a.mp4', '--look', 'keynote']);
  assert.equal(compare.status, 2, compare.stdout + compare.stderr);
  assert.match(compare.stderr, /--look/);
});
