// Moment "build": a mark's own opacity survives the arrival. make-dashboard writes opacity="0" on the value labels it hides
// (a band narrower than the widest label) and draws scatter and bubble marks translucent; the arrival fades each mark up to
// that opacity, not to 1. Runs serially; skips without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';

after(closeSharedBrowser);
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

const spec = (chart) => ({
  title: 'Orders',
  layout: 'story',
  theme: 'dusk',
  sections: [
    { type: 'text', title: 'Before', text: 'What the year looked like.' },
    { type: 'chart', title: 'The year', scroll: { moment: 'build', length: 300 }, ...chart },
    { type: 'text', title: 'After', text: 'What comes next.' },
  ],
});
const values = [12340, 13020, 14110, 15005, 15760, 16890, 17420, 18350, 19210, 20100, 21300, 22361];
const months = values.map((orders, i) => ({ month: `2026-${String(i + 1).padStart(2, '0')}-01`, orders }));
const BARS = spec({ kind: 'bar', x: 'month', y: 'orders', data: months });
const points = Array.from({ length: 12 }, (_, i) => ({ a: i + 1, b: (i * 7) % 11 + 1, n: (i % 4) + 1 }));
const SCATTER = spec({ kind: 'scatter', x: 'a', y: 'b', data: points });
const BUBBLE = spec({ kind: 'bubble', x: 'a', y: 'b', size: 'n', data: points });

/** Scrolls to the end of the stage, then reads each mark of the chart on screen: its own opacity and the one it is drawn with. */
async function marksAtEnd(page) {
  await page.evaluate(async () => {
    const stage = document.querySelector('.st-build');
    const r = stage.getBoundingClientRect();
    window.scrollTo({ top: r.bottom + window.scrollY - window.innerHeight, behavior: 'instant' });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 200))));
  });
  return page.evaluate(() => {
    const stage = document.querySelector('.st-build');
    const svg = [...stage.querySelectorAll('.ch-svg svg')].find((s) => s.getClientRects().length > 0);
    return {
      off: stage.classList.contains('pa-off'),
      marks: [...svg.querySelectorAll('[data-st-mark]')].map((el) => ({
        tag: el.tagName,
        own: el.getAttribute('opacity'),
        drawn: Number(getComputedStyle(el).opacity),
      })),
    };
  });
}

for (const [width, height, mustHide] of [[1280, 800, false], [390, 844, true]]) {
  test(`at ${width}px the value labels a bar chart hides stay hidden at the end of the build`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(buildSpec(BARS, { name: 'build-labels' }).url, { width, height, reducedMotion: 'no-preference' });
    try {
      const got = await marksAtEnd(page);
      assert.equal(got.off, false, 'the stage is pinned, so the arrival applies');
      const labels = got.marks.filter((m) => m.tag === 'text');
      assert.equal(labels.length, 12, 'a label per month');
      const hidden = labels.filter((m) => m.own === '0');
      if (mustHide) assert.ok(hidden.length > 0, 'the chart hides labels at this width');
      assert.deepEqual(hidden.map((m) => m.drawn), hidden.map(() => 0));
      assert.deepEqual(labels.filter((m) => m.own !== '0').map((m) => m.drawn), labels.filter((m) => m.own !== '0').map((m) => Number(m.own ?? 1)));
    } finally { await context.close(); }
  });
}

test('bars drawn sideways are wiped from the left as the page scrolls, not scaled up from the bottom', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const teams = Array.from({ length: 12 }, (_, i) => ({ team: `Team ${i + 1}`, orders: 120 - i * 7 }));
  const built = buildSpec(spec({ kind: 'bar', x: 'team', y: 'orders', data: teams }), { name: 'build-sideways' });
  const { page, context } = await openPage(built.url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    const at = (fraction) => page.evaluate(async (f) => {
      const stage = document.querySelector('.st-build');
      const r = stage.getBoundingClientRect();
      window.scrollTo({ top: r.top + window.scrollY + f * (r.height - window.innerHeight), behavior: 'instant' });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 200))));
      const svg = [...stage.querySelectorAll('.ch-svg svg')].find((s) => s.getClientRects().length > 0);
      const bars = svg.querySelector('g.role-mark.mark-rect');
      return { off: stage.classList.contains('pa-off'), clip: getComputedStyle(bars).clipPath, transforms: [...bars.children].map((c) => getComputedStyle(c).transform) };
    }, fraction);
    const mid = await at(0.4);
    assert.equal(mid.off, false);
    assert.match(mid.clip, /^inset\(-6px calc\(|^inset\(-6px [\d.]+(px|%)/, `the bars are partly clipped at mid scroll: ${mid.clip}`);
    assert.deepEqual([...new Set(mid.transforms)], ['none'], 'no bar is scaled');
  } finally { await context.close(); }
});

for (const [name, chart] of [['scatter', SCATTER], ['bubble', BUBBLE]]) {
  test(`${name} marks arrive at their own opacity, not solid`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(buildSpec(chart, { name: `build-${name}` }).url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
    try {
      const got = await marksAtEnd(page);
      assert.equal(got.off, false);
      const translucent = got.marks.filter((m) => m.own !== null && Number(m.own) < 1);
      assert.ok(translucent.length > 0, `the chart draws translucent marks: ${JSON.stringify(got.marks.slice(0, 3))}`);
      assert.deepEqual(got.marks.map((m) => m.drawn), got.marks.map((m) => Number(m.own ?? 1)));
    } finally { await context.close(); }
  });
}
