// check.mjs scroll passes: the gaps found by the second review (G3 to G6, G12, G14). Pages are the story fixtures built here,
// then changed by one CSS rule or one edit that breaks one promise; each test shows the unbroken page passes and the broken
// one is named. Browser tests run one after another.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildFile, haveBrowser, scratchDir } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';

const CHECK = fileURLToPath(new URL('../scripts/check.mjs', import.meta.url));
const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

const built = new Map();
const pageOf = (fixture) => {
  if (!built.has(fixture)) built.set(fixture, buildFile(path.join(FIXTURES, `${fixture}.explainer.json`), { name: fixture }).html);
  return built.get(fixture);
};
let counter = 0;
// The fixture page with `css` added at the end of <head> and `edit` applied to its html, written to a file of its own.
function variant(fixture, { css = '', edit = (h) => h } = {}) {
  const html = edit(pageOf(fixture)).replace('</head>', `<style>${css}</style></head>`);
  const file = path.join(scratchDir(), `gate2-${fixture}-${process.pid}-${counter++}.html`);
  fs.writeFileSync(file, html);
  return file;
}
const has = (result, pattern) => result.problems.some((p) => pattern.test(p));

for (const [fixture, stages] of [['story-path', 1], ['story-reel', 1], ['story-build', 1], ['story-build-line', 1], ['story-diagram', 1], ['story-layers', 1], ['deck-scroll', 7]]) {
  test(`${fixture} passes unmodified, counts its pinned stages and warns about none`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const result = await checkPage(variant(fixture));
    assert.deepEqual(result.problems, []);
    assert.equal(result.status, 'ok');
    assert.equal(result.stages, stages);
    assert.equal(result.pinned, stages, 'every stage is pinned at 1280');
    assert.deepEqual(result.warnings, []);
  });
}

// G3: a stage that never pins is a stalled stage, not a pass.
test('G3: a page that never arms is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('story-path', { edit: (h) => h.replace("d.classList.add('pa-scroll');", '') }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): the page is not armed \(html\.pa-scroll is missing\)/), result.problems.join('\n'));
});

test('G3: a pin stage that is not taller than the window and not taken out of the pin is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('story-path', { css: '.pa-scroll .pa-stage{height:auto!important}' }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): stage 1 .*never pins$/), result.problems.join('\n'));
});

// G5: text hidden while the reader is inside a stage.
test('G5: text that is hidden at the first stop and shown at the end is reported with the stop', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('story-path', { css: '.pa-scroll .pa-stage :is(.step-title,.step p){opacity:var(--p)}' }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): at 0% of stage 1 <strong\.step-title> ".*" is hidden \(opacity 0\)$/), result.problems.join('\n'));
});

test('G5 and G4: a chart whose axis text vanishes is reported although hidden twins carry the same words', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('story-build', { css: '.pa-scroll .st-build .ch-svg text{opacity:0!important}' }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): after scrolling to the end <text> "Core" is still hidden/), `the end-of-scroll check sees it too: ${result.problems.join('\n')}`);
});

// G6: pa-off at 1280 is a warning, and the ok line counts pinned stages.
test('G6: a stage taken out of the pin at 1280 passes with a warning that names the stage and the width', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('story-path', { css: '.pa-scroll .pa-pin{padding-top:200vh!important}' }));
  assert.equal(result.status, 'ok', result.problems.join('\n'));
  assert.equal(result.stages, 1);
  assert.equal(result.pinned, 0);
  assert.equal(result.warnings.length, 1, result.warnings.join('\n'));
  assert.match(result.warnings[0], /^1280px: stage 1 \(#[^)]+\) is taken out of the pin \(pa-off\) at 1280px/);
});

test('G6: the CLI prints the warning on stderr, counts pinned stages in the ok line, and --json carries both', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const file = variant('story-path', { css: '.pa-scroll .pa-pin{padding-top:200vh!important}' });
  const env = { ...process.env, EVAL_LOG: '' };
  const plain = spawnSync(process.execPath, [CHECK, file], { encoding: 'utf8', env });
  assert.equal(plain.status, 0, plain.stdout + plain.stderr);
  assert.equal(plain.stdout, 'check: ok (3 viewports, 1 stage, 0 pinned at 1280px)\n');
  assert.match(plain.stderr, /^warning: 1280px: stage 1 \(#[^)]+\) is taken out of the pin \(pa-off\) at 1280px/m);
  const json = JSON.parse(spawnSync(process.execPath, [CHECK, file, '--json'], { encoding: 'utf8', env }).stdout);
  assert.equal(json.ok, true);
  assert.equal(json.pinned, 0);
  assert.equal(json.warnings.length, 1);
  assert.match(json.warnings[0], /^1280px: stage 1 /);
});

// G12 row 1: swapped captions. Row 2: the conditional cue. Row 3: the closed dialog. Row 4: the reel card. Row 5: the scroll
// container. Row 6: covered slides.
test('G12: captions stuck on beat 1 are reported, naming the beats that never show', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const css = '.pa-scroll .st-story:not(.pa-off) .st-captions>li{display:none!important}.pa-scroll .st-story:not(.pa-off) .st-captions>li:first-child{display:block!important}';
  const result = await checkPage(variant('story-diagram', { css }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): stage 1 caption 2 of 6 never shows at any stop$/), result.problems.join('\n'));
});

test('G12: an armed drawing that scrolls sideways with its cue hidden is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const css = '.pa-scroll .st-story:not(.pa-off) .dg-slot{overflow:auto!important}.pa-scroll .st-story:not(.pa-off) .dg-stage{width:3000px!important}.pa-scroll .dg-cue{display:none!important}';
  const result = await checkPage(variant('story-diagram', { css }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): diagram 1 scrolls sideways .* but shows no cue/), result.problems.join('\n'));
});

test('G12: a Present button that is dead while the page is armed is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('story-diagram', { css: '.pa-scroll .dg-present{pointer-events:none!important}' }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): the Present (button of diagram 1|overlay)/), result.problems.join('\n'));
});

test('G12: a reel card whose text lies outside the pin is not a whole card', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('story-reel', { css: '.pa-scroll .st-reel:not(.pa-off) [data-pa-reel]>.card p{transform:translateY(-3000px)}' }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): stage 1 reel card 1 of 6 is never wholly in view$/), result.problems.join('\n'));
});

test('G12: deck text moved above the slide that scrolls it is unreachable', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('deck-scroll', { css: '.pa-scroll .deck .slide .slide-title{position:relative;top:-5000px}' }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): at 0% of stage 2 <h2#slide-2-title> ".*" is hidden \(before the start of <section#slide-2>\)$/), result.problems.join('\n'));
});

test('G12: a slide content made fixed in print is reported, not excused as a covered slide', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('deck-scroll', { css: '@media print{.slide .slide-inner{position:fixed!important;top:0;left:0}}' }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(print\): <div\.slide-inner> is fixed; print must not pin$/), result.problems.join('\n'));
});

// G14: what covers the text.
test('G14: a story haze that never lifts is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('story-path', { css: 'html.rise-ready .sec.in::after{opacity:1!important;background:var(--page)!important;filter:none!important}' }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): the haze over <section#[^>]+> is still at opacity 1 after the page has settled/), result.problems.join('\n'));
});

test('G14: the veil of the slide the reader is on must be clear', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant('deck-scroll', { css: '.pa-scroll .deck .slide .slide-veil{display:block!important;opacity:1!important;background:red!important}' }));
  assert.equal(result.status, 'failed');
  assert.ok(has(result, /^1280px \(motion\): at 0% of stage 1 the veil of <section#slide-1> is at opacity 1/), result.problems.join('\n'));
});
