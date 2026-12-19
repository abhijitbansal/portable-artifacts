// --preview and a signed-in take: a film that plays a signed-in take is previewed like any other, with no notice before the
// preview URL and none in the stages' data. In process, no browser: the preview server runs on loopback and is stopped
// through its signal.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import '../../scripts/v2/list.mjs';
import { parseMakeArgs } from '../../scripts/v2/cli.mjs';
import { previewStages } from '../../scripts/v2/run.mjs';
import { runPreview } from '../../scripts/v2/viewer-run.mjs';
import { makeFilmDir, writeSyntheticTake } from './helpers/synthetic-take.mjs';

const dirs = [];
after(() => { for (const dir of dirs) rmSync(dir, { recursive: true, force: true }); });

// A film folder holding the synthetic take (signed in or not) and a film of one walk shot on it; its options for --preview.
function previewOf(signedIn, extra = []) {
  const dir = makeFilmDir('preview-notice-');
  dirs.push(dir);
  writeSyntheticTake(dir, { edit: (take) => { take.signedIn = signedIn; } });
  const film = { version: 2, mode: 'pro', look: 'keynote', format: '16:9', fps: 30, seed: 1, shots: [
    { id: 'w', show: 'walk', src: 'take', say: 'Open it. Pick the tab. Type a word.', steps: [{ id: 'open' }, { id: 'tab' }, { id: 'search' }] },
  ] };
  const file = path.join(dir, 'film.json');
  writeFileSync(file, JSON.stringify(film));
  return parseMakeArgs([file, '--preview', ...extra]);
}

// runPreview with `options`, stopped as soon as the URL is printed: every line it said, in order.
async function sayOf(options) {
  const controller = new AbortController();
  const said = [];
  const result = await runPreview(options, { signal: controller.signal, log: () => {}, say: (line) => { said.push(line); if (/preview\b/.test(line) && /http:\/\/127/.test(line)) controller.abort(); } });
  assert.equal(result.exitCode, 0, JSON.stringify(result));
  return said;
}

test('previewStages carries no notice for a film that plays a signed-in take, nor for a signed-out one', async () => {
  const signed = await previewStages(previewOf(true), { work: makeFilmDir('preview-work-') });
  assert.ok(signed.loaded, JSON.stringify(signed.findings));
  assert.deepEqual(signed.notices ?? [], []);
  const open = await previewStages(previewOf(false), { work: makeFilmDir('preview-work-') });
  assert.deepEqual(open.notices ?? [], []);
});

test('--preview prints only the URL line for a signed-in take, as for a signed-out one', async () => {
  for (const signedIn of [true, false]) {
    const said = await sayOf(previewOf(signedIn));
    assert.equal(said.length, 1, said.join(' | '));
    assert.match(said[0], /^preview: http:\/\/127\.0\.0\.1:\d+\/preview$/);
  }
});

test('--preview --json prints no notices key for a signed-in take', async () => {
  const said = await sayOf(previewOf(true, ['--json']));
  assert.equal(said.length, 1, said.join(' | '));
  const printed = JSON.parse(said[0]);
  assert.equal('notices' in printed, false);
  assert.match(printed.preview.url, /^http:\/\/127\.0\.0\.1:\d+\/preview$/);
});
