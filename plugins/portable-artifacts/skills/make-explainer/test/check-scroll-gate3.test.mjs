// check.mjs scroll passes: the gaps found by the third review (H3, H6, H7). Pages are the story fixtures built here, then changed by one
// CSS rule that breaks one promise; each test shows the unbroken page passes and the broken one is named. Every broken page is run
// against all five moments (path, reel, build, story, layers). Browser tests run one after another.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFile, buildSpec, haveBrowser, scratchDir } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const MOMENTS = [['path', 'story-path'], ['reel', 'story-reel'], ['build', 'story-build'], ['story', 'story-diagram'], ['layers', 'story-layers']];
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

const built = new Map();
const pageOf = (name, make) => {
  if (!built.has(name)) built.set(name, make());
  return built.get(name);
};
let counter = 0;
// `html` with `css` added at the end of <head>, written to a file of its own.
function variant(name, html, css = '') {
  const file = path.join(scratchDir(), `gate3-${name}-${process.pid}-${counter++}.html`);
  fs.writeFileSync(file, html.replace('</head>', `<style>${css}</style></head>`));
  return file;
}
const fixturePage = (fixture) => pageOf(fixture, () => buildFile(path.join(FIXTURES, `${fixture}.explainer.json`), { name: fixture }).html);
const has = (result, pattern) => result.problems.some((p) => pattern.test(p));

// ---- H3: a story page with no moment -------------------------------------------------------------------------------------------
const SECTION_TITLES = ['The quiet start', 'Where the road bends', 'What the map leaves out', 'A night at the pass', 'The long way down', 'Back at the door'];
const QUIET = {
  title: 'A walk with no moment in it', layout: 'story', theme: 'dusk',
  sections: SECTION_TITLES.map((title, i) => ({ type: 'text', title, text: `Part ${i + 1} of the walk. The path climbs for an hour and then it does not. Nobody hurries here, and the light stays long on the grass until well after supper.` })),
};
const quietPage = () => pageOf('quiet', () => buildSpec(QUIET, { name: 'quiet' }).html);

test('H3: a good story page with no moment passes, and is counted as a page with scroll passes and no stage', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('quiet-ok', quietPage()));
  assert.deepEqual(result.problems, []);
  assert.equal(result.status, 'ok');
  assert.equal(result.stages, 0, 'it ran the scroll passes: the result carries a stage count');
});

test('H3: a story page with no moment whose sections stay invisible is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('quiet-invisible', quietPage(), '.rise-ready .sec.in { opacity: 0 }'));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): after scrolling to the end <\w+(?:[#.][\w-]+)?> ".*" is still hidden \(opacity 0\)$/), result.problems.join('\n'));
});

test('H3: a story page with no moment whose haze never lifts is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('quiet-haze', quietPage(), 'html.rise-ready .sec.in::after{opacity:1!important;background:var(--page)!important;filter:none!important}'));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): the haze over <section#[^>]+> is still at opacity 1 after the page has settled/), result.problems.join('\n'));
});

test('H3: a story page with no moment gets the no-JavaScript and the print passes', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const noJs = await checkPage(variant('quiet-nojs', quietPage(), '@media (scripting: none) { html[data-layout="story"] .sec { visibility: hidden } }'));
  assert.equal(noJs.status, 'failed');
  assert.ok(has(noJs, /^1280px \(no JS\): .* is hidden \(visibility hidden\)$/), noJs.problems.join('\n'));
  const print = await checkPage(variant('quiet-print', quietPage(), '@media print { html.rise-ready .sec { opacity: 0 !important } }'));
  assert.equal(print.status, 'failed');
  assert.ok(has(print, /^1280px \(print\): .* is hidden \(opacity 0\)$/), print.problems.join('\n'));
});

// ---- H6: --p must start at 0 -----------------------------------------------------------------------------------------------------
for (const [moment, fixture] of MOMENTS) {
  test(`H6: ${moment}: a stage whose --p starts at 0.6 is reported`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const result = await checkPage(variant(`h6-${moment}`, fixturePage(fixture), '@keyframes pa-p { from { --p: 0.6; } to { --p: 1; } }'));
    assert.equal(result.status, 'failed');
    assert.ok(has(result, /^1280px \(motion\): stage 1 starts at --p 0\.6, expected 0$/), result.problems.join('\n'));
  });
}

// ---- H7: text at a stop is opaque and not covered --------------------------------------------------------------------------------
for (const [moment, fixture] of MOMENTS) {
  test(`H7: ${moment}: a stage heading drawn at 5 % opacity is reported`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const result = await checkPage(variant(`h7-fade-${moment}`, fixturePage(fixture), '.pa-scroll .pa-stage:not(.pa-off) :is(h1, h2) { opacity: .05 }'));
    assert.equal(result.status, 'failed');
    assert.ok(has(result, /^1280px \(motion\): at \d+% of stage 1 <h[12][^>]*> ".*" is hidden \(opacity 0\.05\)$/), result.problems.join('\n'));
  });

  if (moment === 'story') {
    // the one named exception to "fully opaque": a diagram dims the labels that are not on the beat it shows (to 0.4), and only that
    test('H7: story: dimmed diagram labels pass, labels that are not drawn at all do not', async (t) => {
      if (await skipUnlessBrowser(t)) return;
      const dimmed = await checkPage(variant('h7-dim', fixturePage(fixture), '.pa-scroll .st-story:not(.pa-off) svg.pa-diagram text { opacity: .4 }'));
      assert.deepEqual(dimmed.problems, []);
      const gone = await checkPage(variant('h7-gone', fixturePage(fixture), '.pa-scroll .st-story:not(.pa-off) svg.pa-diagram text { opacity: 0 }'));
      assert.equal(gone.status, 'failed');
      assert.ok(has(gone, /^1280px \(motion\): .* is hidden \(opacity 0\)$/), gone.problems.join('\n'));
    });
  }

  // (the stage's own ::after: the reel draws its progress rule on the pin's, and the layers hero keeps its art inside the pin)
  test(`H7: ${moment}: an opaque layer over the whole stage is reported as covering the heading`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const css = '.pa-scroll .pa-stage:not(.pa-off) { position: relative } .pa-scroll .pa-stage:not(.pa-off)::after { content: ""; position: absolute; inset: 0; background: #000; z-index: 99 }';
    const result = await checkPage(variant(`h7-cover-${moment}`, fixturePage(fixture), css));
    assert.equal(result.status, 'failed');
    assert.ok(has(result, /^1280px \(motion\): at \d+% of stage 1 <h[12][^>]*> is covered by <div\.pa-stage>$/), result.problems.join('\n'));
  });
}
