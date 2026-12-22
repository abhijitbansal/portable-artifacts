// check.mjs on a scroll-stages deck: the arrow-key walk with motion on, text that only the armed deck hides (the reduced-motion
// baseline must not mask it, though the deck's body clips everything below the first slide), and the sticky rule: deck chrome and
// the sticky parts inside a slide are fine, a slide that stays stuck without JS or in print is not. Browser tests run one at a time.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildSpec, haveBrowser, openPage, scratchDir, closeSharedBrowser } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';
import { stuckProbe, hiddenTextProbe } from '../shared/scroll/probe.mjs';

after(closeSharedBrowser);
const FIXTURE = JSON.parse(fs.readFileSync(fileURLToPath(new URL('./fixtures/deck-scroll.explainer.json', import.meta.url)), 'utf8'));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

let built;
const deckPage = () => (built ??= buildSpec({ ...FIXTURE, theme: 'dusk' }, { name: 'page' }));
let counter = 0;
// The built deck with extra markup before </head> or </body>.
function variant({ head = '', body = '' }) {
  const html = deckPage().html.replace('</head>', `${head}</head>`).replace(/<\/body>\s*<\/html>\s*$/, `${body}</body></html>`);
  assert.notEqual(html, deckPage().html, 'the variant changed the page');
  const file = path.join(scratchDir(), `check-deck-${process.pid}-${counter++}.html`);
  fs.writeFileSync(file, html);
  return file;
}

test('a clean stages deck passes, its table head, checklist bar and deck chrome are not stuck elements', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(deckPage().file);
  assert.deepEqual(result.problems, []);
  assert.equal(result.status, 'ok');
  assert.equal(result.stages, FIXTURE.sections.length + 1);
});

test('stuckProbe finds nothing in a stages deck without scripts or in print, though the deck bar is fixed and a table head is sticky', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const noJs = await openPage(deckPage().url, { reducedMotion: 'no-preference', javaScript: false });
  try {
    assert.equal(await noJs.page.evaluate(() => getComputedStyle(document.querySelector('.deck-bar')).position), 'fixed', 'the chrome is fixed');
    assert.equal(await noJs.page.evaluate(() => getComputedStyle(document.querySelector('thead th')).position), 'sticky', 'a table head is sticky inside its slide');
    assert.deepEqual(await noJs.page.evaluate(stuckProbe), []);
  } finally { await noJs.context.close(); }
  const { page, context } = await openPage(deckPage().url, { reducedMotion: 'no-preference' });
  try {
    await page.emulateMedia({ media: 'print' });
    assert.deepEqual(await page.evaluate(stuckProbe), []);
  } finally { await context.close(); }
});

test('a slide that stays stuck without scripts, or in print, is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant({ head: '<style>html .slide.slide.slide.slide { position: sticky; top: 0; } @media print { html .slide.slide.slide.slide { position: sticky !important; } }</style>' }));
  assert.equal(result.status, 'failed');
  assert.ok(result.problems.some((p) => /^1280px \(no JS\): <section#slide-\d+> is sticky; nothing may pin without JS$/.test(p)), result.problems.join('\n'));
  assert.ok(result.problems.some((p) => /^1280px \(print\): <section#slide-\d+> is sticky; print must not pin$/.test(p)), result.problems.join('\n'));
});

test('text that only the armed deck hides is reported, on a slide the first screen never shows', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant({ head: '<style>html.pa-scroll #slide-3-title { opacity: 0; }</style>' }));
  assert.equal(result.status, 'failed');
  assert.ok(result.problems.some((p) => /^1280px \(motion\): after scrolling to the end <h2#slide-3-title> ".*" is still hidden \(opacity 0\)$/.test(p)), result.problems.join('\n'));
});

test('a slide at 5% opacity when the reader is on it (stop 0) is reported; the three transitions of a good deck pass', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(variant({ head: '<style>html.pa-scroll #slide-2-title { opacity: .05; }</style>' }));
  assert.equal(result.status, 'failed');
  assert.ok(result.problems.some((p) => /slide-2-title/.test(p) && /opacity 0\.05/.test(p) && /at 0%/.test(p)), result.problems.join('\n'));
  // the covered slides of the clean deck (its three transitions) are not reported: the clean-deck test above passes
});

test('the arrow-key walk runs with motion on: a deck that stalls only when armed is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const stall = "if (document.documentElement.classList.contains('pa-scroll')) document.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' && document.querySelector('[data-deck]').dataset.current === '3') e.stopImmediatePropagation(); }, true);";
  const result = await checkPage(variant({ body: `<script>${stall}</script>` }));
  assert.equal(result.status, 'failed');
  const total = FIXTURE.sections.length + 1;
  assert.ok(result.problems.includes(`1280px (motion): the deck stopped at slide 3 of ${total} after the arrow keys; expected slide ${total} of ${total}`), result.problems.join('\n'));
  assert.ok(!result.problems.some((p) => p.includes('(motion)') === false && p.includes('stopped')), 'the plain pass still reaches the end');
});

// The Present button of a diagram that is not on the last slide: the check has to go to that slide before judging it.
const DIAGRAM = {
  type: 'diagram',
  title: 'The path of a request',
  diagram: {
    title: 'The path of a request',
    type: 'flow',
    nodes: [{ id: 'a', label: 'Client' }, { id: 'b', label: 'Server' }],
    edges: [{ from: 'a', to: 'b', label: 'GET' }],
  },
};
let builtDiagram;
const diagramDeck = () => (builtDiagram ??= buildSpec({ ...FIXTURE, theme: 'dusk', sections: [FIXTURE.sections[0], DIAGRAM, ...FIXTURE.sections.slice(1)] }, { name: 'diagram' }));
// Extra script for that deck: `deck`, `button`, and atRest() (is the armed deck at the diagram slide's resting position).
function diagramVariant(script) {
  const prelude = "var deck = document.querySelector('[data-deck]'); var button = document.querySelector('[data-dg-present]');"
    + " var slide = button.closest('.slide'); var atRest = function () { var at = [].indexOf.call(deck.querySelectorAll('section.slide'), slide) * deck.clientHeight;"
    + " return document.documentElement.classList.contains('pa-scroll') && Math.abs(deck.scrollTop - at) <= 1; };";
  const file = path.join(scratchDir(), `check-deck-${process.pid}-${counter++}.html`);
  fs.writeFileSync(file, diagramDeck().html.replace(/<\/body>\s*<\/html>\s*$/, `<script>(function () { ${prelude} ${script} })();</script></body></html>`));
  return file;
}

test('the Present button of a diagram before the last slide is pressed with the armed deck at rest on its slide', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(diagramVariant(
    "button.addEventListener('click', function () { if (document.documentElement.classList.contains('pa-scroll') && !atRest()) console.error('presented off rest, at ' + deck.scrollTop); });",
  ));
  assert.deepEqual(result.problems, []);
  assert.equal(result.status, 'ok');
  assert.equal(result.presented, 1);
});

test('a Present button that something covers when its slide is at rest is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  // The cover is there only while the armed deck rests on the diagram's slide: a check that judges the button from
  // anywhere else does not see it.
  const result = await checkPage(diagramVariant(
    "var cover = document.createElement('div'); cover.style.cssText = 'position:fixed;z-index:50;display:none'; document.body.appendChild(cover);"
    + " var sync = function () { if (!atRest()) { cover.style.display = 'none'; return; } var r = button.getBoundingClientRect();"
    + " cover.style.left = r.left + 'px'; cover.style.top = r.top + 'px'; cover.style.width = r.width + 'px'; cover.style.height = r.height + 'px'; cover.style.display = 'block'; };"
    + " deck.addEventListener('scroll', sync, true);",
  ));
  assert.equal(result.status, 'failed');
  assert.ok(result.problems.includes('1280px (motion): the Present button of diagram 1 is covered by another element'), result.problems.join('\n'));
});

test('hiddenTextProbe does not call a scrolled-away slide clipped, and still finds hidden text on it', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pathToFileURL(variant({ head: '<style>#slide-4-title { opacity: 0; }</style>' })).href, { reducedMotion: 'reduce' });
  try {
    const found = await page.evaluate(hiddenTextProbe);
    const names = found.map((f) => f.what);
    assert.ok(names.some((n) => n.includes('slide-4-title')), `the hidden title is found: ${names.join(' | ')}`);
    assert.ok(!found.some((f) => /^clipped by <body>/.test(f.why) && !/slide-4-title/.test(f.what)), `no slide below the first is clipped by the body: ${found.map((f) => `${f.what} ${f.why}`).join(' | ')}`);
  } finally { await context.close(); }
});
