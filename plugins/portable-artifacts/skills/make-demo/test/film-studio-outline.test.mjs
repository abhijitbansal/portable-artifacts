// The studio draft, validated by make-motion itself on the committed fixture take (copied, never opened): outline only, no browser, no render.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { draftFilm } from '../scripts/lib/film-draft.mjs';
import { planHash } from '../scripts/lib/plan-rows.mjs';
import { siblingDir } from '../scripts/lib/siblings.mjs';

const MOTION = siblingDir('make-motion');
const MAKE = path.join(MOTION, 'scripts', 'make.mjs');
const FIXTURE_TAKE = path.join(MOTION, 'references', 'examples', 'v2', 'walk-take');

const START = 'https://shop.example.test/';
const row = (id, over = {}) => ({ id, useCase: 'a', do: 'click', page: START, effect: 'look', target: { id: null, role: 'button', name: `Name ${id}`, css: `#${id}` }, control: { kind: 'button', href: null, formAction: null, formMethod: null }, value: null, intent: null, address: null, ...over });
// The steps of the fixture take, by id: open (goto), tab (click), search (type), hover, add (click).
const ROWS = [
  row('open', { do: 'goto', target: null, control: null, address: START }),
  row('tab'),
  row('search', { do: 'type', value: 'Ada' }),
  row('hover', { do: 'hover' }),
  row('add'),
];
const STEPS = [['open', 'goto', false], ['tab', 'click', true], ['search', 'type', true], ['hover', 'hover', true], ['add', 'click', true]].map(([id, verb, hasBox]) => ({ id, do: verb, hasBox }));

const run = (file, args) => new Promise((resolve) => {
  const child = spawn(process.execPath, [file, ...args], { cwd: os.tmpdir() });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('close', (code) => resolve({ code, stdout, stderr }));
});

test('make-motion accepts the studio draft, with and without voice, and refuses a lift in it (outline only)', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-studio-'));
  fs.cpSync(FIXTURE_TAKE, path.join(work, 'take-3'), { recursive: true });
  try {
    const spec = {
      version: 1,
      source: { url: START },
      rights: 'own',
      viewport: { width: 960, height: 540 },
      useCases: [{ id: 'a', title: 'Add a thing', steps: [] }],
      opening: { hook: 'Adding is quick' },
      ending: { ask: 'Try it today' },
      brand: { name: 'Shop', accent: '#1f6feb' },
    };
    const take = { dir: path.join(work, 'take-3'), signedIn: false, stoppedAt: null, skipped: [], steps: STEPS, planKey: `demo-${planHash(spec, ROWS)}` };
    const { film } = draftFilm({ spec, rows: ROWS, scout: { pages: [{ url: START }] }, take });
    assert.equal(film.look, 'studio');

    const write = (name, value) => {
      const file = path.join(work, name);
      fs.writeFileSync(file, JSON.stringify(value));
      return file;
    };
    const ok = await run(MAKE, [write('studio.json', film), '--outline', '--json']);
    assert.equal(ok.code, 0, `${ok.stdout}${ok.stderr}`);
    assert.equal(JSON.parse(ok.stdout).ok, true, ok.stdout);

    const { voice, ...silent } = film;
    const quiet = await run(MAKE, [write('studio-silent.json', silent), '--outline', '--json']);
    assert.equal(quiet.code, 0, `no voice: ${quiet.stdout}${quiet.stderr}`);

    const lifted = structuredClone(film);
    lifted.shots.find((s) => s.show === 'walk').lift = [{ step: 'hover' }];
    const refused = await run(MAKE, [write('studio-lift.json', lifted), '--outline', '--json']);
    assert.equal(refused.code, 1, `the check is real: studio refuses a lift: ${refused.stdout}${refused.stderr}`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});
