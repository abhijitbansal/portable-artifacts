// Moment "story" in a real browser: the diagram is large on its pinned stage, the scroll picks the beat (the viewer lights its
// hop and the caption beside or under the diagram changes), one caption shows at a time and never over a node, and the
// fallbacks (a phone, reduced motion, no JS, print) give the diagram and every beat. Runs serially; skips without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSpec, haveBrowser, openPage as openRaw, closeSharedBrowser } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';
import { hiddenTextProbe } from '../shared/scroll/probe.mjs';

after(closeSharedBrowser);
const SPEC = JSON.parse(fs.readFileSync(fileURLToPath(new URL('./fixtures/story-diagram.explainer.json', import.meta.url)), 'utf8'));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
let built;
const page1 = () => (built ??= buildSpec(SPEC, { name: 'story-diagram' }));
const BEATS = 6;

const atStop = (page, fraction) => page.evaluate(async (f) => {
  const stage = document.querySelector('.pa-stage');
  const r = stage.getBoundingClientRect();
  window.scrollTo({ top: r.top + window.scrollY + f * Math.max(0, r.height - window.innerHeight), behavior: 'instant' });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 60))));
}, fraction);

// The section rises in once (a transition on its opacity); open the page at the stage and let it settle.
async function openPage(url, options) {
  const opened = await openRaw(url, options);
  if (options.reducedMotion === 'no-preference' && options.javaScript !== false) {
    await atStop(opened.page, 0);
    await opened.page.waitForFunction(() => document.querySelector('.pa-stage').closest('.sec').classList.contains('in'));
    await opened.page.waitForTimeout(1400);
  }
  return opened;
}

const read = (page) => page.evaluate(() => {
  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
  const opacity = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  // A caption that is not the current one is visually hidden (a 1px clipped box), not display:none, so it stays in the accessibility tree.
  const shown = (el) => { const r = el.getBoundingClientRect(); return getComputedStyle(el).display !== 'none' && r.width > 4 && r.height > 4; };
  const stage = document.querySelector('.pa-stage');
  const fig = stage.querySelector('figure.dg');
  const slot = fig.querySelector('[data-dg-slot]');
  const items = [...fig.querySelectorAll('.st-captions > li')];
  const data = JSON.parse(fig.querySelector('script[data-dg-data]').textContent);
  const p = window.PAScroll.progressOf(stage);
  const dgStage = fig.querySelector('[data-dg-stage]');
  const nodes = [...dgStage.querySelectorAll('.pa-node')].map((n) => ({ id: n.dataset.id, dim: n.classList.contains('pa-dim'), rect: rectOf(n) }));
  const title = stage.querySelector('.sec-title');
  return {
    p,
    off: stage.classList.contains('pa-off'),
    flat: stage.hasAttribute('data-pa-flat'),
    pin: rectOf(stage.querySelector('.pa-pin')),
    fig: rectOf(fig),
    slot: rectOf(slot),
    presenting: dgStage.classList.contains('pa-presenting'),
    shownItems: items.map((li, i) => (shown(li) ? i : -1)).filter((i) => i >= 0),
    onItems: items.map((li, i) => (li.classList.contains('is-on') ? i : -1)).filter((i) => i >= 0),
    captions: items.map((li) => ({ text: li.textContent.replace(/\s+/g, ' ').trim(), rect: shown(li) ? rectOf(li) : null, opacity: shown(li) ? opacity(li) : null })),
    beatIds: data.beats.map((b) => b.ids),
    nodes,
    titleOpacity: opacity(title),
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    docWidth: document.documentElement.scrollWidth,
  };
});

// The beats take the first 0.9 of the stage (diagram.js REST_AT); the last tenth rests on the whole diagram with the last caption.
const REST_AT = 0.9;
const expectedBeat = (p) => Math.min(BEATS - 1, Math.floor(Math.min(1, p / REST_AT) * BEATS));
const overlaps = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
// away from the edges of a beat (every 0.15) so a rounded p never lands on the wrong side
const STOPS = [0, 0.08, 0.22, 0.38, 0.52, 0.68, 0.83, 0.95, 1];

for (const [width, height] of [[1440, 900], [1280, 800], [900, 800]]) {
  test(`at ${width}x${height} the pin owns the viewport and the diagram is large on it`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, problems, context } = await openPage(page1().url, { width, height, reducedMotion: 'no-preference' });
    try {
      for (const f of [0, 0.5, 1]) {
        await atStop(page, f);
        const got = await read(page);
        assert.equal(got.off, false, `the stage pins at ${width}x${height}`);
        assert.ok(Math.abs(got.pin.top) <= 1 && Math.abs(got.pin.height - got.innerHeight) <= 1, `the pin fills the height: ${JSON.stringify(got.pin)}`);
        assert.ok(got.docWidth <= got.innerWidth, `no sideways scroll: ${got.docWidth} in ${got.innerWidth}`);
        assert.ok(got.fig.bottom <= got.pin.bottom + 1 && got.fig.top >= got.pin.top - 1, `the figure sits inside the pin at ${f}: ${JSON.stringify(got.fig)}`);
        assert.ok(got.slot.width >= got.innerWidth * 0.6, `the diagram is ${got.slot.width}px wide in ${got.innerWidth}`);
        assert.ok(got.slot.height >= got.innerHeight * 0.4, `the diagram is ${got.slot.height}px tall in ${got.innerHeight}`);
      }
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });
}

for (const [width, height] of [[1440, 900], [1280, 800], [900, 800]]) {
  test(`at ${width}x${height} the scroll picks the beat: its hop is lit and its caption is the one caption shown`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(page1().url, { width, height, reducedMotion: 'no-preference' });
    try {
      for (const f of STOPS) {
        await atStop(page, f);
        const got = await read(page);
        const beat = expectedBeat(got.p);
        assert.ok(Math.abs(got.p - f) < 0.05, `p ${got.p} at ${f}`);
        assert.equal(got.presenting, got.p < REST_AT, `the story is on while the beats run and off in the rest, at p ${got.p}`);
        assert.deepEqual(got.onItems, [beat], `the caption of beat ${beat} is marked at p ${got.p}`);
        assert.deepEqual(got.shownItems, [beat], `only the caption of beat ${beat} shows at p ${got.p}`);
        assert.equal(got.titleOpacity, 1, `the heading is at full strength at ${f}`);
        assert.equal(got.captions[beat].opacity, 1, `the caption is at full strength at ${f}`);
        if (got.p >= REST_AT) {
          assert.equal(got.nodes.some((n) => n.dim), false, `nothing is dimmed in the rest: the whole diagram shows at p ${got.p}`);
          continue;
        }
        const lit = got.beatIds[beat];
        for (const node of got.nodes.filter((n) => lit.includes(n.id))) assert.equal(node.dim, false, `${node.id} is lit on beat ${beat}`);
        assert.ok(got.nodes.some((n) => n.dim), `something is dimmed on beat ${beat}`);
      }
    } finally { await context.close(); }
  });
}

test('the beats come in order and the last scroll stop is the last beat', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(page1().url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    const seen = [];
    for (const f of [0, 0.2, 0.4, 0.6, 0.8, 1]) { await atStop(page, f); seen.push((await read(page)).onItems[0]); }
    assert.deepEqual([...seen].sort((a, b) => a - b), seen, `beats only go forward: ${seen.join(',')}`);
    assert.equal(seen[0], 0);
    assert.equal(seen.at(-1), BEATS - 1);
    await atStop(page, 0.2);
    assert.equal((await read(page)).onItems[0], 1, 'and back again when the reader scrolls up');
  } finally { await context.close(); }
});

for (const [width, height] of [[1440, 900], [1280, 800], [900, 800]]) {
  test(`at ${width}x${height} the caption sits under the diagram, never over it, at every stop`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(page1().url, { width, height, reducedMotion: 'no-preference' });
    try {
      for (const f of STOPS) {
        await atStop(page, f);
        const got = await read(page);
        const cap = got.captions[expectedBeat(got.p)].rect;
        assert.ok(cap, `a caption shows at ${f}`);
        assert.equal(overlaps(cap, got.slot), false, `the caption never overlaps the diagram at ${f}: ${JSON.stringify(cap)} vs ${JSON.stringify(got.slot)}`);
        // a node outside the card is clipped away; one inside it cannot reach the caption, which is wholly below the card
        for (const node of got.nodes) {
          const seen = { left: Math.max(node.rect.left, got.slot.left), right: Math.min(node.rect.right, got.slot.right), top: Math.max(node.rect.top, got.slot.top), bottom: Math.min(node.rect.bottom, got.slot.bottom) };
          if (seen.right > seen.left && seen.bottom > seen.top) assert.equal(overlaps(cap, seen), false, `the caption is over node ${node.id} at ${f}`);
        }
        assert.ok(cap.top >= got.slot.bottom - 1, `the caption (top ${cap.top}) starts below the diagram (bottom ${got.slot.bottom})`);
        assert.ok(cap.right <= got.innerWidth + 1 && cap.bottom <= got.pin.bottom + 1, `the caption is whole inside the window at ${f}: ${JSON.stringify(cap)}`);
      }
    } finally { await context.close(); }
  });
}

test('a phone gets no pinned stage: the diagram, then every beat in order, and the story is off', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(page1().url, { width: 390, height: 844, reducedMotion: 'no-preference' });
  try {
    const got = await read(page);
    assert.equal(got.flat, true, 'the stage is marked flat on a phone');
    assert.equal(got.off, true, 'and laid out as an ordinary section');
    assert.equal(got.presenting, false, 'the story is not running');
    assert.deepEqual(got.shownItems, [0, 1, 2, 3, 4, 5], 'every beat shows');
    assert.ok(got.docWidth <= got.innerWidth, 'no sideways scroll');
    for (const c of got.captions) assert.equal(c.opacity, 1);
  } finally { await context.close(); }
});

test('crossing 640px pins the stage and unpins it again, and the story follows', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(page1().url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    await atStop(page, 0.54);
    assert.equal((await read(page)).presenting, true);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => document.querySelector('.pa-stage').classList.contains('pa-off'));
    let got = await read(page);
    assert.equal(got.flat, true);
    assert.equal(got.presenting, false, 'the story left when the stage was unpinned');
    assert.deepEqual(got.shownItems, [0, 1, 2, 3, 4, 5]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForFunction(() => !document.querySelector('.pa-stage').classList.contains('pa-off'));
    await atStop(page, 0.54);
    got = await read(page);
    assert.equal(got.flat, false);
    assert.equal(got.presenting, true, 'and it is back when the stage pins again');
    assert.deepEqual(got.shownItems, [expectedBeat(got.p)]);
  } finally { await context.close(); }
});

test('reduced motion, no JavaScript and print give the figure and every beat, with the story not running', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const [label, options] of [['reduced motion', { reducedMotion: 'reduce' }], ['no JavaScript', { reducedMotion: 'no-preference', javaScript: false }]]) {
    const { page, context } = await openPage(page1().url, { width: 1280, height: 800, ...options });
    try {
      const shown = await page.evaluate(() => [...document.querySelectorAll('.st-captions > li')].map((li) => getComputedStyle(li).display !== 'none'));
      assert.deepEqual(shown, [true, true, true, true, true, true], `${label}: every beat shows`);
      const state = await page.evaluate(() => ({ stage: document.querySelector('[data-dg-stage]').classList.contains('pa-presenting'), h: document.querySelector('.pa-stage').getBoundingClientRect().height, vh: window.innerHeight }));
      assert.equal(state.stage, false, `${label}: the story is not running`);
      assert.ok(state.h < state.vh * 2, `${label}: the stage is not stretched`);
    } finally { await context.close(); }
  }
  const { page, context } = await openPage(page1().url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    await page.emulateMedia({ media: 'print' });
    const shown = await page.evaluate(() => [...document.querySelectorAll('.st-captions > li')].map((li) => getComputedStyle(li).display !== 'none'));
    assert.deepEqual(shown, [true, true, true, true, true, true], 'print: every beat shows');
  } finally { await context.close(); }
});

test('closing Present gives the story back to the scroll', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(page1().url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    await atStop(page, 0.7);
    const before = await read(page);
    assert.equal(before.presenting, true);
    await page.locator('[data-dg-present]').click();
    await page.waitForFunction(() => document.querySelector('dialog.dg-overlay').open);
    await page.locator('[data-dg-close]').click();
    await page.waitForFunction(() => !document.querySelector('dialog.dg-overlay').open);
    await page.waitForTimeout(150);
    const after = await read(page);
    assert.equal(after.presenting, true, 'the story is running again on the inline diagram');
    assert.deepEqual(after.onItems, [expectedBeat(after.p)]);
    assert.deepEqual(after.shownItems, [expectedBeat(after.p)]);
  } finally { await context.close(); }
});

test('the hidden-text probe does not report a caption that another caption has swapped out, and does report a group with none showing', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(page1().url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    await atStop(page, 0.54);
    const found = await page.evaluate(hiddenTextProbe);
    assert.deepEqual(found.filter((e) => e.what.includes('st-cap-')), [], `swapped captions are not hidden text: ${JSON.stringify(found.filter((e) => e.what.includes('st-cap-')))}`);
    assert.deepEqual(found.filter((e) => /dg-cap-line|pa-chip|dg-hint/.test(e.what)), [], 'text in the closed Present dialog is not reported');
    // a group with nothing showing is still reported; one that shows one item excuses the others
    await page.evaluate(() => {
      const ul = document.createElement('ul');
      ul.id = 'swap-test';
      ul.innerHTML = '<li data-pa-swap style="display:none">Lonely one</li><li data-pa-swap style="display:none">Lonely two</li>';
      document.querySelector('.pa-stage').after(ul);
    });
    let probed = await page.evaluate(hiddenTextProbe);
    assert.equal(probed.filter((e) => e.what.includes('Lonely')).length, 2, 'both items of a group with none showing are reported');
    await page.evaluate(() => { document.querySelector('#swap-test li').style.display = 'list-item'; });
    probed = await page.evaluate(hiddenTextProbe);
    assert.equal(probed.filter((e) => e.what.includes('Lonely')).length, 0, 'once one shows, the other is a swap, not hidden text');
    await page.evaluate(() => { const p = document.createElement('p'); p.id = 'plain-hidden'; p.style.display = 'none'; p.textContent = 'Plain hidden'; document.querySelector('#swap-test').after(p); });
    probed = await page.evaluate(hiddenTextProbe);
    assert.equal(probed.filter((e) => e.what.includes('Plain hidden')).length, 1, 'text outside a swap group is reported as before');
  } finally { await context.close(); }
});

test('check.mjs passes the page with one stage', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const r = await checkPage(page1().file, { env: process.env });
  assert.equal(r.status, 'ok', JSON.stringify(r.problems));
  assert.equal(r.stages, 1);
});
