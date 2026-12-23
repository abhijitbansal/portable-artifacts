// One theme pack that fails validation stops the pages of its own theme, never the build of another theme. Run on a copy
// of the skill, so the shipped pack is never touched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('a broken pack stops its own theme and no other', () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'explainer-bad-pack-')));
  try {
    const skill = path.join(dir, 'make-explainer');
    fs.cpSync(ROOT, skill, { recursive: true, filter: (from) => !['node_modules', 'test'].includes(path.relative(ROOT, from)) });
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(skill, 'node_modules'));
    fs.writeFileSync(path.join(skill, 'shared/character/brief.json'), '{ not json');
    const spec = path.join(dir, 'spec.json');
    fs.writeFileSync(spec, JSON.stringify({ title: 'Bad pack', generatedBy: { model: 'm', effort: 'low', agent: 'a' }, sections: [{ type: 'text', title: 'One', text: 'Words.' }] }));
    const build = (theme) => spawnSync(process.execPath, [path.join(skill, 'scripts/build.mjs'), spec, '--theme', theme, '--out', path.join(dir, `${theme}.html`)], { encoding: 'utf8' });
    const paper = build('paper');
    assert.equal(paper.status, 0, paper.stdout + paper.stderr);
    const brief = build('brief');
    assert.notEqual(brief.status, 0);
    assert.match(brief.stdout + brief.stderr, /character pack "brief" is invalid/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
