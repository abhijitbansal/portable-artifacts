// markShots without a real browser: which boxes are drawn, when no browser is started, the live-browser refusal, cleanup of old pictures,
// and that the browser is closed when drawing fails. The drawing itself runs in build-browser.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { markShots, boxesOf } from '../scripts/lib/mark-shots.mjs';
import { TakeFolderRefused } from '../scripts/lib/take-folder.mjs';
import { UsageError } from '../scripts/lib/spec.mjs';
import { dangerScout, loginScout } from './fixtures/plan-scouts.mjs';

const row = (n, extra) => ({ n, pageId: 'p1', box: { x: 10, y: 20, width: 30, height: 40 }, effect: 'look', ...extra });
const folder = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-marks-'));
  fs.mkdirSync(path.join(dir, 'scout'));
  fs.writeFileSync(path.join(dir, 'scout', 'p1.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xdb]));
  return dir;
};
const never = () => assert.fail('no browser may be started');

test('boxesOf: one box per control, numbered with every row on it, the strictest effect; rows below the cut and rows with no box are left out', () => {
  const boxes = boxesOf([
    row(1),
    row(2, { effect: 'danger' }),
    row(3, { box: { x: 100, y: 200, width: 5, height: 5 }, effect: 'change' }),
    row(4, { box: null }),
    row(5, { box: { x: 1, y: 4000, width: 5, height: 5 } }),
    row(6, { pageId: 'p2' }),
  ], 'p1');
  assert.deepEqual(boxes, [
    { box: { x: 10, y: 20, width: 30, height: 40 }, numbers: [1, 2], effect: 'danger' },
    { box: { x: 100, y: 200, width: 5, height: 5 }, numbers: [3], effect: 'change' },
  ]);
});

test('a signed-in scout with no picture of a page: no browser is started, none is made, and old click-plan pictures are removed', async () => {
  const dir = folder();
  fs.mkdirSync(path.join(dir, 'click-plan'));
  fs.writeFileSync(path.join(dir, 'click-plan', 'p3.jpg'), 'old');
  fs.writeFileSync(path.join(dir, 'click-plan', 'keep.txt'), 'mine');
  const shown = await markShots(loginScout(), [row(1)], dir, { launch: never, live: () => [] });
  assert.equal(shown.size, 0);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'click-plan')), ['keep.txt']);
});

test('no page with a drawable row: no browser is started', async () => {
  const dir = folder();
  const shown = await markShots(dangerScout(), [row(1, { box: null }), row(2, { pageId: 'p9' })], dir, { launch: never, live: () => [] });
  assert.equal(shown.size, 0);
});

test('a page whose scout picture is missing is not drawn and starts no browser', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-marks-'));
  const shown = await markShots(dangerScout(), [row(1)], dir, { launch: never, live: () => [] });
  assert.equal(shown.size, 0);
});

test('another headless browser live: a usage error, nothing launched', async () => {
  const dir = folder();
  await assert.rejects(markShots(dangerScout(), [row(1)], dir, { launch: never, live: () => ['123 chrome-headless-shell'] }), (e) => e instanceof UsageError && /another headless browser/.test(e.message));
});

test('a plan for a demo with a session draws its pictures like any other: the browser is started for a page with a picture and a box', async () => {
  const dir = folder();
  let launched = 0;
  const browser = { newContext: async () => { throw new Error('boom'); }, close: async () => {} };
  const signedIn = { ...dangerScout(), session: 'work' };
  await assert.rejects(markShots(signedIn, [row(1)], dir, { launch: async () => { launched += 1; return browser; }, live: () => [] }), /boom/);
  assert.equal(launched, 1);
});

const gitRepo = (ignore) => {
  const dir = folder();
  assert.equal(spawnSync('git', ['init', '-q'], { cwd: dir, encoding: 'utf8' }).status, 0);
  if (ignore !== undefined) fs.writeFileSync(path.join(dir, '.gitignore'), ignore);
  return dir;
};

test('a demo with a session in a git work tree that would track the demo folder is refused before anything is drawn or deleted', async () => {
  const dir = gitRepo();
  fs.mkdirSync(path.join(dir, 'click-plan'));
  fs.writeFileSync(path.join(dir, 'click-plan', 'p3.jpg'), 'old');
  const signedIn = { ...dangerScout(), session: 'work' };
  await assert.rejects(markShots(signedIn, [row(1)], dir, { launch: never, live: () => [] }), (e) => e instanceof TakeFolderRefused && /git would track what the demo folder holds/.test(e.message));
  assert.equal(fs.existsSync(path.join(dir, 'click-plan', 'p3.jpg')), true);
});

test('signed in, ignoring only scout/ and click-plan/ is not enough: click-plan.json and click-plan.html (account text, pictures inside) are checked too', async () => {
  const dir = gitRepo('scout/\nclick-plan/\n');
  const signedIn = { ...dangerScout(), session: 'work' };
  await assert.rejects(markShots(signedIn, [row(1)], dir, { launch: never, live: () => [] }), (e) => e instanceof TakeFolderRefused && /keep the whole demo folder out of git/.test(e.message));
});

test('signed in, a demo folder that git ignores whole passes the check', async () => {
  const dir = gitRepo('*\n');
  const signedIn = { ...dangerScout(), session: 'work' };
  assert.equal((await markShots(signedIn, [row(1, { box: null })], dir, { launch: never, live: () => [] })).size, 0);
});

test('git is only asked for a demo with a session: signed out in the same work tree draws as before', async () => {
  const dir = gitRepo();
  assert.equal((await markShots(dangerScout(), [row(1, { box: null })], dir, { launch: never, live: () => [] })).size, 0);
});

test('the browser is closed when drawing fails', async () => {
  const dir = folder();
  let closed = false;
  const browser = { newContext: async () => { throw new Error('boom'); }, close: async () => { closed = true; } };
  await assert.rejects(markShots(dangerScout(), [row(1)], dir, { launch: async () => browser, live: () => [] }), /boom/);
  assert.equal(closed, true);
});
