// take-folder.mjs asks git whether a take's files would be tracked. The repository may not be the user's own, so that question must
// not run its core.fsmonitor command (shared/git-run.mjs hardens every other git call). No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { plant, scratchRepo, plainGit } from '../../../shared/test/helpers/git-plants.mjs';
import { gitWouldTrack } from '../scripts/lib/take-folder.mjs';

test('gitWouldTrack in a repository with a planted core.fsmonitor never runs it, and still answers', () => {
  const repo = scratchRepo();
  const p = plant();
  try {
    fs.appendFileSync(path.join(repo.dir, '.git', 'config'), `[core]\n\tfsmonitor = ${p.script}\n`);
    plainGit(repo.dir, ['check-ignore', '-q', '--', 'take-1/take.json']);
    assert.equal(p.ran(), true, 'control: plain git check-ignore runs the planted fsmonitor');
    p.clear();
    assert.equal(gitWouldTrack(repo.dir, [path.join(repo.dir, 'take-1', 'take.json')]), true, 'not ignored: git would track it');
    fs.appendFileSync(path.join(repo.dir, '.gitignore'), 'take-*/\n');
    assert.equal(gitWouldTrack(repo.dir, [path.join(repo.dir, 'take-1', 'take.json')]), false, 'ignored: it would not');
    assert.equal(p.ran(), false, 'the planted fsmonitor command did not run');
  } finally {
    p.cleanup();
    repo.cleanup();
  }
});
