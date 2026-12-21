// check.mjs on a story page with a scene section. The scene starts its 3D view when it scrolls into view, and from then on its text
// table is drawn out of sight and its explore panel is closed, by design; the reduced-motion baseline (taken before any scroll) holds
// neither, so the motion pass used to report them as newly hidden on a good page. A scene that never started, with its table hidden,
// is still a fault. Browser tests run one after another.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSpec, haveBrowser, closeSharedBrowser } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';

after(closeSharedBrowser);

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const ASSETS = ['demo.mp4', 'poster.png', 'pixel.png', 'motion.json'].map((f) => path.join(FIXTURES, f));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
const storyPage = () => buildSpec({ ...JSON.parse(fs.readFileSync(path.join(FIXTURES, 'all-types.explainer.json'), 'utf8')), layout: 'story' }, { name: 'all-types-story', files: ASSETS });
let counter = 0;
function variant(page, { head = '' }) {
  const html = page.html.replace('</head>', `${head}</head>`);
  assert.notEqual(html, page.html, 'the variant changed the page');
  const file = path.join(path.dirname(page.file), `check-scene-${process.pid}-${counter++}.html`); // beside the page: its clip is a file next to it
  fs.writeFileSync(file, html);
  return file;
}

test('the all-types fixture with the story layout (a scene section among them) passes check.mjs', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(storyPage().file);
  assert.deepEqual(result.problems, []);
  assert.equal(result.status, 'ok');
});

test('a scene that did not start and whose text table is hidden once the page is armed still fails', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  // WebGL refused (the scene falls back to its table) and the table taken out of sight only while the page is armed
  const head = '<script>HTMLCanvasElement.prototype.getContext = function () { return null; };</script><style>html.pa-scroll .sc-fallback { display: none !important; }</style>';
  const result = await checkPage(variant(storyPage(), { head }));
  assert.equal(result.status, 'failed');
  assert.ok(result.problems.some((p) => /^1280px \(motion\): after scrolling to the end <\w+> ".*" is still hidden \(display none\)$/.test(p)), result.problems.join('\n'));
});

const NO_WEBGL = '<script>HTMLCanvasElement.prototype.getContext = function () { return null; };</script>';

test('a good page passes where WebGL is missing: the scene shows its table, and the controls it takes away are not text the reader lost', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant(storyPage(), { head: NO_WEBGL }));
  assert.deepEqual(result.problems, []);
  assert.equal(result.status, 'ok');
});

// (a scene in a box that is not displayed never starts, so there it is the table that is reported)
for (const rule of ['visibility: hidden', 'opacity: 0', 'display: none']) {
  test(`a running scene that the reader cannot see (${rule} while the page is armed) is reported`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const result = await checkPage(variant(storyPage(), { head: `<style>@media screen { html.pa-scroll .sc-frame { ${rule} !important; } }</style>` }));
    assert.equal(result.status, 'failed');
    assert.ok(result.problems.some((p) => /\(motion\): .*"(3D view|Commits as a table)" is still hidden/.test(p)), result.problems.join('\n'));
  });
}
