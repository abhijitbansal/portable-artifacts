// A repository the user did not write can ship a symlink where make-demo writes: its click-plan folder, click-plan.json, scout.json or a scout
// picture. A write replaces such a link and never follows it, and a deletion never goes through a linked folder. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { mustGit, tmpDir, cleanUp } from '../../../shared/test/helpers/git-plants.mjs';
import { markShots } from '../scripts/lib/mark-shots.mjs';
import { writeScout } from '../scripts/lib/scout-write.mjs';
import { writePlanFile } from '../scripts/lib/plan-file.mjs';

// A git repository (the demo folder) and a folder outside it that holds one file the repository must not be able to reach.
async function world(fn) {
  const repo = tmpDir('pa-demo-repo-');
  const outside = tmpDir('pa-demo-out-');
  mustGit(repo, 'init', '-q', '-b', 'main');
  const secret = path.join(outside, 'secret.txt');
  fs.writeFileSync(secret, 'keep me\n');
  try {
    return await fn({ repo, outside, secret });
  } finally {
    cleanUp(repo, outside);
  }
}
const never = () => assert.fail('no browser may be started');
const signedOut = { session: null, pages: [] };

test('markShots refuses a click-plan folder that is a link out of the repository and deletes nothing through it', () => world(async ({ repo, outside }) => {
  fs.writeFileSync(path.join(outside, 'p1.jpg'), 'someone else\'s picture');
  fs.symlinkSync(outside, path.join(repo, 'click-plan'));
  await assert.rejects(markShots(signedOut, [], repo, { launch: never, live: () => [] }), (e) => e.name === 'UsageError' && !e.message.includes('\n') && /click-plan/.test(e.message));
  assert.equal(fs.existsSync(path.join(outside, 'p1.jpg')), true, 'the file behind the link survived');
}));

test('writeScout replaces a link planted at scout.json and at a picture name; the files behind them are left alone', () => world(({ repo, outside, secret }) => {
  fs.mkdirSync(path.join(repo, 'scout'));
  fs.symlinkSync(secret, path.join(repo, 'scout', 'scout.json'));
  fs.symlinkSync(secret, path.join(repo, 'scout', 'home.jpg'));
  const file = writeScout(repo, { version: 1, pages: [] }, new Map([['home', Buffer.from([0xff, 0xd8])]]));
  assert.equal(fs.readFileSync(secret, 'utf8'), 'keep me\n');
  assert.equal(fs.lstatSync(file).isSymbolicLink(), false);
  assert.equal(fs.lstatSync(path.join(repo, 'scout', 'home.jpg')).isSymbolicLink(), false);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { version: 1, pages: [] });
}));

test('writePlanFile replaces a link planted at click-plan.json, and refuses a demo folder reached through a link out of the repository', () => world(({ repo, outside, secret }) => {
  fs.symlinkSync(secret, path.join(repo, 'click-plan.json'));
  const file = writePlanFile(repo, { title: 'plan' });
  assert.equal(fs.readFileSync(secret, 'utf8'), 'keep me\n');
  assert.equal(fs.lstatSync(file).isSymbolicLink(), false);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { title: 'plan' });
  fs.symlinkSync(outside, path.join(repo, 'demo'));
  assert.throws(() => writePlanFile(path.join(repo, 'demo'), { title: 'x' }), /symbolic link|outside/i);
  assert.equal(fs.existsSync(path.join(outside, 'click-plan.json')), false);
}));
