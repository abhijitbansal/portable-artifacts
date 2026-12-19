// recapShot on hand-made steps: the grid, the route line, the colours from the look; and draftPromo's use of it. The last test has make-motion
// itself validate a promo with the recap, on the committed fixture take's frame files (copied, never opened). No browser, no site, no render.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { recapShot } from '../scripts/lib/promo-recap.mjs';
import { draftPromo } from '../scripts/lib/promo-draft.mjs';
import { planHash } from '../scripts/lib/plan-rows.mjs';
import { STILLS_LOOKS, TALL_LOOKS, isStudioFamily } from '../scripts/lib/schema.mjs';
import { siblingDir } from '../scripts/lib/siblings.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOTION = siblingDir('make-motion');
const MAKE = path.join(MOTION, 'scripts', 'make.mjs');
const FIXTURE_TAKE = path.join(MOTION, 'references', 'examples', 'v2', 'walk-take');
const { FORMATS, safeInsets } = await import(pathToFileURL(path.join(MOTION, 'engine', 'formats.mjs')));
const { registries } = await import(pathToFileURL(path.join(MOTION, 'engine', 'registry.mjs')));
await import(pathToFileURL(path.join(MOTION, 'engine', 'looks', 'index.mjs')));

const VIEW = { width: 960, height: 540 };
const stepsOf = (n) => Array.from({ length: n }, (_, k) => ({ src: `take-1/frames/${String(k).padStart(16, '0')}.png` }));
const recap = (n, format = '9:16', over = {}) => recapShot(stepsOf(n), { format, viewport: VIEW, ...over });
const tiles = (shot) => shot.nodes.filter((d) => d.type === 'image');
const box = (d) => ({ x: d.props.x, y: d.props.y, w: d.props.w, h: d.props.h });
const numbers = (d) => [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));

test('fewer than 2 steps give no recap', () => {
  assert.equal(recap(0), null);
  assert.equal(recap(1), null);
});

test('the shot is a free shot with the fixed fields, the steps\' srcs in order and ids tile, edge and route', () => {
  const steps = stepsOf(3);
  const shot = recapShot(steps, { format: '9:16', viewport: VIEW });
  assert.deepEqual([shot.id, shot.show, shot.hold, shot.cut], ['recap', 'free', 3, 'cut']);
  assert.deepEqual(shot.srcs, steps.map((s) => s.src));
  assert.deepEqual(shot.nodes.map((d) => d.id), ['recap-route', 'recap-edge-0', 'recap-tile-0', 'recap-edge-1', 'recap-tile-1', 'recap-edge-2', 'recap-tile-2']);
  assert.deepEqual(tiles(shot).map((d) => d.props.src), shot.srcs);
});

test('4 steps at 9:16 from a wide take are one column of 4 (larger tiles than 2 columns), inside the canvas less the safe margin, with no overlap and the take\'s aspect', () => {
  const shot = recap(4);
  const [w, h] = FORMATS['9:16'].size;
  const m = safeInsets([w, h]);
  const boxes = tiles(shot).map(box);
  assert.equal(new Set(boxes.map((b) => b.y)).size, 4);
  assert.equal(new Set(boxes.map((b) => b.x)).size, 1);
  for (const b of boxes) {
    assert.ok(b.x >= m.left - 1e-6 && b.x + b.w <= w - m.right + 1e-6 && b.y >= m.top - 1e-6 && b.y + b.h <= h - m.bottom + 1e-6, JSON.stringify(b));
    assert.ok(Math.abs(b.w / b.h - VIEW.width / VIEW.height) < 1e-3); // 2-decimal rounding
  }
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    assert.ok(apart, `overlap ${JSON.stringify([a, b])}`);
  }));
});

test('6 steps at 16:9 are 2 rows of 3 inside 1920 x 1080 less the margin, with a 32 px gap', () => {
  const shot = recap(6, '16:9');
  const [w, h] = FORMATS['16:9'].size;
  const m = safeInsets([w, h]);
  const boxes = tiles(shot).map(box);
  assert.equal(new Set(boxes.map((b) => b.y)).size, 2);
  assert.equal(new Set(boxes.map((b) => b.x)).size, 3);
  for (const b of boxes) assert.ok(b.x >= m.left - 1e-6 && b.x + b.w <= w - m.right + 1e-6 && b.y >= m.top - 1e-6 && b.y + b.h <= h - m.bottom + 1e-6, JSON.stringify(b));
  assert.ok(Math.abs(boxes[1].x - (boxes[0].x + boxes[0].w) - 32) < 1e-6);
  assert.ok(Math.abs(boxes[3].y - (boxes[0].y + boxes[0].h) - 32) < 1e-6);
});

test('the last row of an odd count is centred, and the whole block is centred in the canvas', () => {
  const [w, h] = FORMATS['16:9'].size;
  const boxes = tiles(recap(3, '16:9')).map(box);
  assert.ok(Math.abs(boxes[2].x + boxes[2].w / 2 - w / 2) < 0.02, 'lone tile centred'); // 2-decimal rounding
  const top = boxes[0].y;
  const bottom = boxes[2].y + boxes[2].h;
  assert.ok(Math.abs((top + bottom) / 2 - h / 2) < 0.02);
});

test('the route path goes through each tile centre in order, drawn from 0.3 s to 0.3 + 0.25 n s, and sits under the tiles', () => {
  const shot = recap(4);
  const route = shot.nodes.find((d) => d.id === 'recap-route');
  assert.equal(shot.nodes[0], route, 'first in the list is drawn first, under the tiles');
  const nums = numbers(route.props.d);
  const centres = tiles(shot).map((d) => box(d)).map((b) => [b.x + b.w / 2, b.y + b.h / 2]);
  assert.equal(nums.length, centres.length * 2);
  centres.forEach(([cx, cy], k) => {
    assert.ok(Math.abs(nums[2 * k] - cx) < 0.01 && Math.abs(nums[2 * k + 1] - cy) < 0.01, `centre ${k}`);
  });
  assert.equal(route.props.strokeWidth, 4);
  const keys = route.tracks.draw.keys;
  assert.deepEqual([keys[0].v, keys.at(-1).v], [0, 1]);
  assert.ok(Math.abs(keys.at(-1).t - (0.3 + 0.25 * 4)) < 1e-9);
  assert.ok(keys.some((k) => Math.abs(k.t - 0.3) < 1e-9 && k.v === 0));
});

test('tile k fades in over 0.3 s from 0.25 k s, over a 1 px outline in the look\'s ink at 15%', () => {
  const shot = recap(3);
  const [tile, edge] = [shot.nodes.find((d) => d.id === 'recap-tile-2'), shot.nodes.find((d) => d.id === 'recap-edge-2')];
  const keys = tile.tracks.opacity.keys;
  assert.deepEqual([keys.at(-2).t, keys.at(-2).v, keys.at(-1).t, keys.at(-1).v], [0.5, 0, 0.8, 1]);
  assert.equal(edge.props.strokeWidth, 1);
  assert.equal(edge.tracks.opacity.keys.at(-1).v, 0.15);
  assert.ok(shot.nodes.indexOf(edge) < shot.nodes.indexOf(tile), 'the outline is under its tile');
});

test('background, route and outline colours are the look\'s paper, accent and ink, never copied; a film accent replaces the look\'s', () => {
  for (const look of ['keynote', 'desk']) {
    const { palette } = registries.looks.get(look);
    const shot = recap(2, '9:16', { look });
    assert.equal(shot.background, palette.paper, look);
    assert.equal(shot.nodes.find((d) => d.id === 'recap-route').props.stroke, palette.accent, look);
    assert.equal(shot.nodes.find((d) => d.id === 'recap-edge-0').props.stroke, palette.ink, look);
  }
  assert.equal(recap(2, '9:16', { look: 'keynote', accent: '#1f6feb' }).nodes[0].props.stroke, '#1f6feb');
});

// ---- draftPromo ----

const START = 'https://shop.example.test/';
const row = (id, over = {}) => ({ id, useCase: 'a', do: 'click', page: START, effect: 'look', target: { id: null, role: 'button', name: `Name ${id}`, css: `#${id}` }, control: { kind: 'button', href: null, formAction: null, formMethod: null }, value: null, intent: null, address: null, ...over });
const FRAMES = fs.readdirSync(path.join(FIXTURE_TAKE, 'frames')).sort();
const SCOUT = { pages: [{ url: START }] };

function promoOf(count, specOver = {}, options = {}) {
  const rows = Array.from({ length: count }, (_, i) => row(`s${i}`));
  const spec = { version: 1, source: { url: START }, rights: 'own', useCases: [{ id: 'a', title: 'A', steps: [] }], ...specOver };
  const steps = rows.map((r, i) => ({ id: r.id, do: 'click', hasBox: true, settledIndex: i, startFrame: i + 1, actFrame: i + 1, boxMoved: false, box: { x: 100, y: 120, width: 200, height: 60 }, textPx: 20 }));
  const take = { dir: '/x/demo/take-3', signedIn: false, stoppedAt: null, skipped: [], frames: FRAMES, viewport: VIEW, steps, planKey: `demo-${planHash(spec, rows)}` };
  return draftPromo({ spec, rows, scout: SCOUT, take }, options);
}
const WITH_ENDING = { opening: { hook: 'Hello there' }, ending: { ask: 'Try it' } };

test('draftPromo with 3 usable steps puts the recap just before the close; with 1 it has none', () => {
  assert.deepEqual(promoOf(3, WITH_ENDING).film.shots.map((s) => s.id), ['step-1', 'step-2', 'step-3', 'recap', 'close']);
  assert.deepEqual(promoOf(1, WITH_ENDING).film.shots.map((s) => s.id), ['step-1', 'close']);
});

test('with no closing card the recap is the last shot; its srcs are the screen shots\' srcs', () => {
  const { film } = promoOf(2, { opening: { hook: 'Hello there' } });
  assert.deepEqual(film.shots.map((s) => s.id), ['step-1', 'step-2', 'recap']);
  const screens = film.shots.filter((s) => s.show === 'screen');
  assert.deepEqual(film.shots.at(-1).srcs, screens.map((s) => s.src));
});

test('the recap takes the film\'s look and accent', () => {
  const { film } = promoOf(2, { ...WITH_ENDING, look: 'desk', brand: { name: 'Shop', accent: '#1f6feb' } });
  const shot = film.shots.find((s) => s.id === 'recap');
  assert.equal(shot.background, registries.looks.get('desk').palette.paper);
  assert.equal(shot.nodes[0].props.stroke, '#1f6feb');
});

const run = (file, args) => new Promise((resolve) => {
  const child = spawn(process.execPath, [file, ...args], { cwd: os.tmpdir() });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('close', (code) => resolve({ code, stdout, stderr }));
});

test('make-motion validates a promo with the recap at both formats in keynote and desk, and refuses it with a missing frame (outline only, no render)', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-recap-'));
  fs.cpSync(FIXTURE_TAKE, path.join(work, 'take-3'), { recursive: true });
  try {
    for (const format of ['9:16', '16:9']) {
      for (const look of ['keynote', 'desk']) {
        const { film } = promoOf(3, { ...WITH_ENDING, look }, { format });
        assert.ok(film.shots.some((s) => s.id === 'recap'));
        const file = path.join(work, `promo-${look}-${format.replace(':', 'x')}.json`);
        fs.writeFileSync(file, JSON.stringify(film));
        const r = await run(MAKE, [file, '--outline', '--json']);
        assert.equal(r.code, 0, `${look} ${format}: ${r.stdout}${r.stderr}`);
        assert.equal(JSON.parse(r.stdout).ok, true, r.stdout);
      }
    }
    const { film } = promoOf(3, WITH_ENDING);
    film.shots.find((s) => s.id === 'recap').srcs[0] = 'take-3/frames/ffffffffffffffff.jpg';
    const broken = path.join(work, 'broken.json');
    fs.writeFileSync(broken, JSON.stringify(film));
    assert.notEqual((await run(MAKE, [broken, '--outline', '--json'])).code, 0, 'the check is real: a missing recap frame is refused');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('make-motion validates a stills promo with the recap in each of the six looks at 9:16, and in each stills look that is not the studio family at 16:9, with the hook and a written super riding as supers (outline only, no render)', async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-looks-'));
  fs.cpSync(FIXTURE_TAKE, path.join(work, 'take-3'), { recursive: true });
  try {
    for (const format of ['9:16', '16:9']) {
      for (const look of format === '9:16' ? TALL_LOOKS : STILLS_LOOKS) {
        if (format === '16:9' && isStudioFamily(look)) continue; // at 16:9 the studio family draws the walk promo (film-studio-outline.test.mjs)
        const { film } = promoOf(3, { ...WITH_ENDING, look, brief: { lines: { s1: { say: 'Open it.', super: 'Open it up' } } } }, { format });
        assert.equal(film.look, look);
        assert.ok(film.shots.some((s) => s.id === 'recap'), `${look} ${format}: the recap is in the film`);
        assert.ok(film.shots.some((s) => s.supers !== undefined), `${look} ${format}: supers ride on a screen`);
        const file = path.join(work, `promo-${look}-${format.replace(':', 'x')}.json`);
        fs.writeFileSync(file, JSON.stringify(film));
        const r = await run(MAKE, [file, '--outline', '--json']);
        assert.equal(r.code, 0, `${look} ${format}: ${r.stdout}${r.stderr}`);
        assert.equal(JSON.parse(r.stdout).ok, true, r.stdout);
      }
    }
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

// make-motion's outline check does not expand a free shot's nodes, so expand them with the free kind itself: every node type, prop and track name
// is checked by node() and track().
test('the free kind expands every node of the recap, and every path is a plain path string', async () => {
  const { expandFree } = await import(pathToFileURL(path.join(MOTION, 'engine', 'kinds', 'free.mjs')));
  const shot = recap(6, '16:9');
  const built = expandFree(shot, { measure: () => 0, asset: () => ({ width: 2880, height: 1620 }) });
  assert.equal(built.nodes.length, 1 + 2 * 6);
  assert.equal(built.background, shot.background);
  for (const d of shot.nodes.filter((n) => n.type === 'path')) assert.match(d.props.d, /^M[-\d.]+ [-\d.]+[-A-Za-z\d. ]*$/, d.id); // a plain SVG path string (measuring one needs a DOM)
  const broken = structuredClone(shot);
  broken.nodes[1].tracks.bogus = { keys: [{ t: 0, v: 0 }] };
  assert.throws(() => expandFree(broken, { measure: () => 0, asset: () => ({ width: 1, height: 1 }) }), /bogus/, 'the check is real');
});

test('the first tile and its outline are on screen from frame 0: the recap never opens on an empty frame', () => {
  const shot = recap(3);
  const [tile, edge] = [shot.nodes.find((d) => d.id === 'recap-tile-0'), shot.nodes.find((d) => d.id === 'recap-edge-0')];
  assert.deepEqual(tile.tracks.opacity.keys[0], { t: 0, v: 1 });
  assert.deepEqual(edge.tracks.opacity.keys[0], { t: 0, v: 0.15 });
});

test('the grid takes the column count (1 to 3) that gives the largest tiles', () => {
  const cols = (n, format) => { const ys = tiles(recap(n, format)).map(box).map((b) => b.y); return Math.max(...ys.map((y) => ys.filter((v) => v === y).length)); };
  assert.deepEqual([2, 3, 4, 5, 6].map((n) => cols(n, '9:16')), [1, 1, 1, 1, 1]);
  assert.deepEqual([2, 3, 4, 5, 6].map((n) => cols(n, '16:9')), [2, 2, 2, 3, 3]);
});
