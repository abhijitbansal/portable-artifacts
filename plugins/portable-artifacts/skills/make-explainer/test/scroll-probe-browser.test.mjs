// shared/scroll/probe.mjs in a real page: each rule that excuses text is shown to excuse what it names and nothing else.
// The pages are small hand-written documents. Browser tests run one after another.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { haveBrowser, launchBrowser } from './helpers/browser.mjs';
import { hiddenTextProbe, stuckProbe, swapProbe, veilProbe, reelCardsProbe, settleStop, newlyHidden } from '../shared/scroll/probe.mjs';

let browser;
let have = false;
before(async () => {
  have = await haveBrowser();
  if (have) browser = await launchBrowser();
});
after(async () => { await browser?.close(); });

async function open(body, css = '') {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const page = await context.newPage();
  await page.setContent(`<!doctype html><html><head><style>html,body{margin:0}${css}</style></head><body>${body}</body></html>`);
  return { page, close: () => context.close() };
}
const skipUnlessBrowser = (t) => {
  if (have) return false;
  t.skip('no browser');
  return true;
};
const whats = (found) => found.map((e) => e.what);

test('a swap item is excused only while a sibling really shows', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const items = (a, b) => `<ul id="g"><li data-pa-swap style="${a}">First words</li><li data-pa-swap style="${b}">Second words</li></ul>`;
  const hidden = 'display:none';
  const sronly = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  const cases = [
    ['one shows, one display none', items('', hidden), []],
    ['one shows, one visually hidden', items('', sronly), []],
    ['both display none: the group shows nothing', items(hidden, hidden), ['<li> "First words"', '<li> "Second words"']],
    ['a visually hidden sibling is not "showing"', items(hidden, sronly), ['<li> "First words"']],
  ];
  for (const [name, body, expected] of cases) {
    const { page, close } = await open(body);
    assert.deepEqual(whats(await page.evaluate(hiddenTextProbe)), expected, name);
    await close();
  }
});

test('swapProbe names the items that show: a visually hidden caption does not', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const sronly = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  const { page, close } = await open(`<div class="pa-stage"><ol><li data-pa-swap style="${sronly}">A</li><li data-pa-swap>Bee</li><li data-pa-swap style="display:none">C</li></ol></div>`);
  assert.deepEqual(await page.evaluate(swapProbe, 0), { count: 3, keys: ['0:1'] });
  await close();
});

test('a closed dialog and a [data-pa-cond] text are skipped, an open dialog is judged', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const { page, close } = await open('<dialog id="d"><p>In the dialog</p></dialog><p data-pa-cond style="display:none">Cue</p><p style="display:none">Gone</p>');
  assert.deepEqual(whats(await page.evaluate(hiddenTextProbe)), ['<p> "Gone"']);
  await page.evaluate(() => document.getElementById('d').show());
  assert.deepEqual(whats(await page.evaluate(hiddenTextProbe)), ['<p> "Gone"'], 'an open dialog that shows its text adds nothing');
  await page.evaluate(() => { document.querySelector('#d p').style.opacity = '0'; });
  assert.ok(whats(await page.evaluate(hiddenTextProbe)).includes('<p> "In the dialog"'), 'an open dialog is judged like the page');
  await close();
});

test('deck bar text is left out, and other text outside it is judged', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const { page, close } = await open('<div class="deck-bar"><span style="display:none">2</span></div><span style="display:none">3</span>');
  assert.deepEqual(whats(await page.evaluate(hiddenTextProbe)), ['<span> "3"']);
  await close();
});

test('a scroll container lifts the clip outside it, but not for text before its start', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const css = '.clip{overflow:hidden;height:100px}.roll{overflow:auto;height:100px}.row{height:100px}';
  const { page, close } = await open('<div class="clip"><div class="roll"><div class="row">First</div><div class="row">Later slide</div><div class="row" style="position:relative;top:-500px">Lost title</div></div></div>', css);
  const found = whats(await page.evaluate(hiddenTextProbe));
  assert.ok(!found.includes('<div.row> "Later slide"'), 'a later row is reached by scrolling the container');
  assert.ok(found.some((w) => w.includes('Lost title')), `text above the container's start is unreachable: ${found.join('|')}`);
  const why = (await page.evaluate(hiddenTextProbe)).find((e) => e.what.includes('Lost title')).why;
  assert.match(why, /^before the start of <div\.roll>$/);
  await close();
});

test('stuckProbe: a sticky element inside a slide is excused, a fixed one is not', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const body = '<div data-deck><section class="slide pa-stage" data-pa-stage="cover"><div style="position:sticky;top:0">Head</div><div class="bar" style="position:fixed;top:0">Bar</div></section></div>';
  const { page, close } = await open(body);
  assert.deepEqual((await page.evaluate(stuckProbe)).map((e) => e.position), ['fixed']);
  await close();
});

test('an entry that arrives is excused before the last stop only, and a reel entry only on a card that was whole', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const { page, close } = await open('<svg class="pa-diagram" width="50" height="50" style="overflow:hidden"><text x="200" y="20" data-st-mark style="opacity:0">87</text></svg><p data-st-mark style="opacity:0">label</p>');
  const found = await page.evaluate(hiddenTextProbe);
  assert.equal(found.length, 2);
  assert.ok(found.every((e) => e.arrives === true), 'both arrive');
  assert.deepEqual(settleStop(found, 50, new Set()), [], 'excused at 50 %');
  assert.deepEqual(settleStop(found, 100, new Set()), found, 'never excused at the last stop');
  await close();
});

test('a diagram node clipped by the diagram svg arrives; one clipped by anything else does not', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const { page, close } = await open('<svg class="pa-diagram" width="60" height="40" style="overflow:hidden"><text x="300" y="20">Far node</text></svg><div style="overflow:hidden;width:40px;height:20px"><p style="margin-left:300px">Cut off</p></div>');
  const found = await page.evaluate(hiddenTextProbe);
  const byText = (s) => found.find((e) => e.what.includes(s));
  assert.equal(byText('Far node').arrives, true);
  assert.equal(byText('Cut off').arrives, undefined);
  await close();
});

test('a slide of a stages deck may be dimmed once it is being covered, never at its own 0 % stop', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const { page, close } = await open('<section class="slide pa-stage" data-pa-stage="cover"><h2 style="opacity:0.05">Slide words</h2></section>');
  const at = (arg) => page.evaluate(hiddenTextProbe, arg);
  assert.deepEqual(whats(await at({ index: 0, stop: 0 })), ['<h2> "Slide words"'], 'at stop 0 nothing covers the slide, so 5 % opacity is reported');
  assert.deepEqual((await at({ index: 0, stop: 0 }))[0].why, 'opacity 0.05');
  assert.deepEqual(whats(await at({ index: 0, stop: 50 })), [], 'at 50 % the next slide is coming over it');
  assert.deepEqual(whats(await at({ index: 0, stop: 100 })), [], 'and at 100 %');
  assert.deepEqual(whats(await at(0)), [], 'a caller that does not say the stop keeps the exception');
  await page.evaluate(() => { document.querySelector('h2').style.opacity = '0'; });
  assert.deepEqual(whats(await at({ index: 0, stop: 100 })), ['<h2> "Slide words"'], 'a slide that is not drawn at all is reported at any stop');
  await close();
});

test('a scene whose 3D view runs owns its chrome; one that is loading or fell back is judged like any text', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const scene = (state) => `<div data-pa-scene ${state ? `data-scene-state="${state}"` : ''}><div data-scene-fallback style="visibility:hidden"><table><caption>Commits</caption></table></div><aside hidden><p>Explore</p></aside></div>`;
  for (const [state, expected] of [['ready', []], ['loading', ['<caption> "Commits"', '<p> "Explore"']], ['fallback', ['<caption> "Commits"', '<p> "Explore"']], ['', ['<caption> "Commits"', '<p> "Explore"']]]) {
    const { page, close } = await open(scene(state));
    assert.deepEqual(whats(await page.evaluate(hiddenTextProbe)), expected, `state "${state}"`);
    await close();
  }
});

test('a scene is judged as one thing: the running view must show, or its table must; a scene that fell back may only lose its controls', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const scene = (state, { frame = '', canvas = '', table = '' } = {}) => `<div style="${frame}"><div data-pa-scene data-scene-state="${state}"><div data-scene-canvas style="${canvas}"><canvas width="40" height="40"></canvas></div><div data-scene-fallback style="${table}"><table><caption>Commits</caption></table></div><div data-scene-controls style="display:none"><button>Explore</button></div></div></div>`;
  const SR = 'position:absolute;width:1px;height:1px;overflow:hidden';
  const cases = [
    ['a running view', scene('ready', { table: SR }), []],
    ['a running view that is not visible', scene('ready', { table: SR, frame: 'visibility:hidden' }), ['<div> "3D view"']],
    ['a running view that is faded out', scene('ready', { table: SR, frame: 'opacity:0' }), ['<div> "3D view"']],
    ['a printed scene: no view, the table shows', scene('ready', { canvas: 'display:none' }), []],
    ['a printed scene with neither', scene('ready', { canvas: 'display:none', table: SR }), ['<div> "3D view"']],
    ['a scene that fell back: the table shows, the controls are gone', scene('fallback', { canvas: 'display:none' }), []],
    ['a scene that fell back and hides its table', scene('fallback', { canvas: 'display:none', table: 'visibility:hidden' }), ['<caption> "Commits"']],
  ];
  for (const [name, html, expected] of cases) {
    const { page, close } = await open(html);
    assert.deepEqual(whats(await page.evaluate(hiddenTextProbe)), expected, name);
    await close();
  }
});

test('a reel card is whole only when its text is inside the pin as well', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const css = '.pa-pin{width:300px;height:200px;position:relative;overflow:hidden}[data-pa-reel]{display:flex}.card{flex:0 0 300px;height:150px}';
  const mk = (style) => `<div class="pa-pin"><div data-pa-reel><div class="card"><h3>One</h3><p style="${style}">Words</p></div></div></div>`;
  const good = await open(mk(''), css);
  assert.deepEqual(await good.page.evaluate(reelCardsProbe), ['0:0']);
  await good.close();
  const moved = await open(mk('position:relative;top:-900px'), css);
  assert.deepEqual(await moved.page.evaluate(reelCardsProbe), [], 'the card box is inside the pin but its words are not');
  await moved.close();
});

test('veilProbe sees an opaque haze over a risen section and a veil on a deck slide, and a clear page has none', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const css = 'html.rise-ready .sec::after{content:"";position:absolute;inset:0;opacity:var(--o,0)}.sec{position:relative}.slide-veil{display:block;opacity:var(--v,0)}';
  const mk = (extra) => `<section class="sec in" ${extra}><p>Words</p></section><div class="pa-stage"><div class="slide-veil" ${extra.replace('--o', '--v')}></div></div>`;
  const clear = await open(mk('style=""'), css);
  await clear.page.evaluate(() => document.documentElement.classList.add('rise-ready'));
  assert.deepEqual(await clear.page.evaluate(veilProbe, 0), []);
  await clear.close();
  const dirty = await open(mk('style="--o:1"'), css);
  await dirty.page.evaluate(() => document.documentElement.classList.add('rise-ready'));
  const found = await dirty.page.evaluate(veilProbe, 0);
  assert.equal(found.length, 2);
  assert.match(found[0].what, /^the haze over <section\.sec>$/);
  assert.match(found[1].what, /^the veil of <div\.pa-stage>$/);
  await dirty.close();
});

test('newlyHidden counts per key against a real chart-like page: the visible twin that vanishes is reported', async (t) => {
  if (skipUnlessBrowser(t)) return;
  const twins = (visible) => `<div id="c"><svg class="light"><text style="${visible}">Core</text></svg><svg class="dark" style="display:none"><text>Core</text></svg><svg class="narrow" style="display:none"><text>Core</text></svg></div>`;
  const a = await open(twins(''));
  const baseline = await a.page.evaluate(hiddenTextProbe);
  await a.close();
  const b = await open(twins('opacity:0'));
  const found = await b.page.evaluate(hiddenTextProbe);
  await b.close();
  assert.equal(baseline.length, 2);
  assert.equal(found.length, 3);
  assert.equal(newlyHidden(found, baseline).length, 1, 'one more than the baseline held, though all three share a key');
});
