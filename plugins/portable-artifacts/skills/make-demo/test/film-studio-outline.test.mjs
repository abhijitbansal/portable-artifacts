// The studio draft, validated by make-motion itself on the committed fixture take (copied, never opened): outline only, no browser, no render.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { draftFilm } from '../scripts/lib/film-draft.mjs';
import { draftPromo } from '../scripts/lib/promo-draft.mjs';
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
const VIEWPORT = { width: 960, height: 540 }; // the fixture take's own viewport and boxes (its take.json)
const BOXES = { tab: { x: 127, y: 157, width: 76, height: 42 }, search: { x: 32, y: 219, width: 280, height: 34 }, hover: { x: 260, y: 273, width: 212, height: 122 }, add: { x: 324, y: 219, width: 106, height: 34 } };
const STEPS = [['open', 'goto', false], ['tab', 'click', true], ['search', 'type', true], ['hover', 'hover', true], ['add', 'click', true]].map(([id, verb, hasBox]) => ({ id, do: verb, hasBox, box: BOXES[id] ?? null }));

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
    const take = { dir: path.join(work, 'take-3'), signedIn: false, stoppedAt: null, skipped: [], viewport: VIEWPORT, steps: STEPS, planKey: `demo-${planHash(spec, ROWS)}` };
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
    const walk = lifted.shots.find((s) => s.show === 'walk');
    assert.deepEqual(walk.spot, [{ step: 'hover' }]);
    walk.lift = [{ step: 'search' }]; // not the spot step, so a lift-and-spot clash cannot be what refuses it
    const refused = await run(MAKE, [write('studio-lift.json', lifted), '--outline', '--json']);
    assert.equal(refused.code, 1, `the check is real: studio refuses a lift: ${refused.stdout}${refused.stderr}`);
    assert.match(refused.stdout + refused.stderr, /draws no lift/, 'refused for the lift itself');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('make-motion accepts the film and the 16:9 promo in midnight, terminal and spark, drawn as studio is (outline only)', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-family-'));
  fs.cpSync(FIXTURE_TAKE, path.join(work, 'take-3'), { recursive: true });
  try {
    const rows = ROWS.map((r) => ({ ...r, useCase: ['tab', 'hover'].includes(r.id) ? 'a' : 'b' }));
    const spec = {
      version: 1,
      source: { url: START },
      rights: 'own',
      viewport: { width: 960, height: 540 },
      useCases: [{ id: 'a', title: 'Browse the shop', steps: [] }, { id: 'b', title: 'Add a thing', steps: [] }],
      opening: { hook: 'Adding is quick', facts: [{ text: 'One field', value: 1, from: 'user', step: 'search' }] },
      ending: { ask: 'Try it today' },
      brand: { name: 'Shop', accent: '#1f6feb' },
      brief: { lines: { tab: { say: 'Open the tab.', super: 'Orders live here' } } },
    };
    const steps = STEPS.map((s, i) => ({ ...s, settledIndex: i, startFrame: i + 1, actFrame: i + 1, boxMoved: false, box: s.hasBox ? BOXES[s.id] : null, textPx: s.hasBox ? 20 : null }));
    const frames = Array.from({ length: STEPS.length }, (_, i) => `${String(i).padStart(15, '0')}${i}.png`);
    const take = { dir: path.join(work, 'take-3'), signedIn: false, stoppedAt: null, skipped: [], frames, viewport: VIEWPORT, steps, planKey: `demo-${planHash(spec, rows)}` };
    for (const look of ['midnight', 'terminal', 'spark']) {
      const { film } = draftFilm({ spec: { ...spec, look }, rows, scout: { pages: [{ url: START }] }, take }, {});
      const { film: promo } = draftPromo({ spec: { ...spec, look }, rows, scout: { pages: [{ url: START }] }, take }, { format: '16:9', uses: ['a', 'b'] });
      for (const [name, drawn] of [['film', film], ['promo', promo]]) {
        assert.equal(drawn.look, look);
        assert.ok(drawn.shots.some((s) => s.show === 'walk' && s.supers !== undefined), `${look} ${name}: supers ride on the walk`);
        const file = path.join(work, `${name}-${look}.json`);
        fs.writeFileSync(file, JSON.stringify(drawn));
        const r = await run(MAKE, [file, '--outline', '--json']);
        assert.equal(r.code, 0, `${look} ${name}: ${r.stdout}${r.stderr}`);
        assert.equal(JSON.parse(r.stdout).ok, true, r.stdout);
      }
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('make-motion accepts the 16:9 studio promo, with and without voice (outline only)', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-studio-promo-'));
  fs.cpSync(FIXTURE_TAKE, path.join(work, 'take-3'), { recursive: true });
  try {
    // Use case a plays tab and hover (not adjacent in the take), b plays search and add: an excerpt may skip the take's first step or one between.
    const rows = ROWS.map((r) => ({ ...r, useCase: ['tab', 'hover'].includes(r.id) ? 'a' : 'b' }));
    const spec = {
      version: 1,
      source: { url: START },
      rights: 'own',
      viewport: { width: 960, height: 540 },
      useCases: [{ id: 'a', title: 'Browse the shop', steps: [] }, { id: 'b', title: 'Add a thing', steps: [] }],
      opening: { hook: 'Adding is quick' },
      ending: { ask: 'Try it today' },
      brand: { name: 'Shop', accent: '#1f6feb' },
    };
    const frames = Array.from({ length: STEPS.length }, (_, i) => `${String(i).padStart(15, '0')}${i}.png`);
    const steps = STEPS.map((s, i) => ({ ...s, settledIndex: i, startFrame: i + 1, actFrame: i + 1, boxMoved: false, box: s.hasBox ? { x: 100, y: 120, width: 200, height: 60 } : null, textPx: s.hasBox ? 20 : null }));
    const take = { dir: path.join(work, 'take-3'), signedIn: false, stoppedAt: null, skipped: [], frames, viewport: { width: 960, height: 540 }, steps, planKey: `demo-${planHash(spec, rows)}` };
    const { film, uses } = draftPromo({ spec, rows, scout: { pages: [{ url: START }] }, take }, { format: '16:9', uses: ['a', 'b'] });
    assert.deepEqual(film.shots.map((s) => s.id), ['uc-a', 'uc-b', 'close']);
    assert.deepEqual(film.shots.flatMap((s) => (s.supers ?? []).map((u) => u.place)), ['lower', 'chip', 'chip'], 'the hook and two chapter chips ride as supers');
    assert.deepEqual(uses, [{ id: 'a', steps: 2 }, { id: 'b', steps: 2 }]);

    const write = (name, value) => {
      const file = path.join(work, name);
      fs.writeFileSync(file, JSON.stringify(value));
      return file;
    };
    const ok = await run(MAKE, [write('promo.json', film), '--outline', '--json']);
    assert.equal(ok.code, 0, `${ok.stdout}${ok.stderr}`);
    assert.equal(JSON.parse(ok.stdout).ok, true, ok.stdout);

    const { voice, ...silent } = film;
    const quiet = await run(MAKE, [write('promo-silent.json', silent), '--outline', '--json']);
    assert.equal(quiet.code, 0, `no voice: ${quiet.stdout}${quiet.stderr}`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});
