// Moment "build" in a real browser: the chart is large on its stage, its axes, legend, heading and caption are there from
// the first stop, and its marks arrive in reading order (bars grow from their baseline, a line is wiped in). The fallbacks
// (reduced motion, no JS, print) give the whole chart. Runs serially; skips without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSpec, haveBrowser, openPage as openRaw, closeSharedBrowser } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';

after(closeSharedBrowser);
const read = (name) => JSON.parse(fs.readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), 'utf8'));
const BAR = read('story-build.explainer.json');
const LINE = read('story-build-line.explainer.json');
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
const built = new Map();
const pageFor = (key, spec) => {
  if (!built.has(key)) built.set(key, buildSpec(spec, { name: `build-${key}` }));
  return built.get(key);
};
const SIZES = [[1440, 900], [1280, 800], [390, 844]];
const STOPS = [0, 0.25, 0.5, 0.75, 1];

// Scroll to a fraction of the stage's own range and let two frames pass.
const atStop = (page, fraction) => page.evaluate(async (f) => {
  const stage = document.querySelector('.pa-stage');
  const r = stage.getBoundingClientRect();
  window.scrollTo({ top: r.top + window.scrollY + f * Math.max(0, r.height - window.innerHeight), behavior: 'instant' });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}, fraction);

// Everything the checks read, in one pass: the pin, the heading, the visible chart's frame, axes and legend, the caption, the marks.
const read1 = (page) => page.evaluate(() => {
  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
  const opacity = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  const shown = (el) => el.getClientRects().length > 0;
  const stage = document.querySelector('.pa-stage');
  const pin = stage.querySelector('.pa-pin');
  const fig = stage.querySelector('figure.ch');
  const svg = [...fig.querySelectorAll('.ch-svg svg')].filter(shown)[0];
  const title = stage.querySelector('.sec-title');
  const caption = fig.querySelector('figcaption');
  const covered = (el) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 12)); return !hit || !(el === hit || el.contains(hit) || hit.contains(el)); };
  const axisText = [...svg.querySelectorAll('.role-axis text')].map((el) => ({ text: el.textContent, rect: rectOf(el) }));
  const legend = svg.querySelector('.role-legend');
  const marks = [...svg.querySelectorAll('[data-st-mark]')].map((el) => ({ tag: el.tagName, rect: rectOf(el), opacity: opacity(el), own: Number(el.getAttribute('opacity') ?? 1), clip: getComputedStyle(el).clipPath }));
  const wipes = [...svg.querySelectorAll('.role-mark')].map((el) => ({ clip: getComputedStyle(el).clipPath, rect: rectOf(el) }));
  return {
    p: parseFloat(getComputedStyle(stage).getPropertyValue('--p')),
    off: stage.classList.contains('pa-off'),
    mode: fig.dataset.build,
    pin: rectOf(pin),
    svg: rectOf(svg),
    fig: rectOf(fig),
    title: { rect: rectOf(title), opacity: opacity(title), covered: covered(title) },
    caption: { rect: rectOf(caption), opacity: opacity(caption), covered: covered(caption) },
    axisText,
    axisOpacity: Math.min(...[...svg.querySelectorAll('.role-axis')].map(opacity)),
    legend: legend ? rectOf(legend) : null,
    marks,
    wipes,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    docWidth: document.documentElement.scrollWidth,
  };
});

// The section rises in once as it arrives (a transition on the section's opacity): a motion page is opened at the stage and
// left to settle, so every stop below reads the section at rest.
async function openPage(url, options) {
  const opened = await openRaw(url, options);
  if (options.reducedMotion === 'no-preference' && options.javaScript !== false) {
    await atStop(opened.page, 0);
    await opened.page.waitForFunction(() => document.querySelector('.pa-stage').closest('.sec').classList.contains('in'));
    await opened.page.waitForTimeout(1400);
  }
  return opened;
}

const inside = (r, box, slack = 1) => r.left >= box.left - slack && r.right <= box.right + slack && r.top >= box.top - slack && r.bottom <= box.bottom + slack;

for (const [width, height] of [...SIZES, [1280, 720]]) {
  test(`at ${width}x${height} the pin owns the viewport, holds the chart, and the stage is not taken out of the pin`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, problems, context } = await openPage(pageFor('bar', BAR).url, { width, height, reducedMotion: 'no-preference' });
    try {
      for (const f of STOPS) {
        await atStop(page, f);
        const got = await read1(page);
        assert.equal(got.off, false, `the stage pins at ${width}x${height}`);
        assert.ok(Math.abs(got.p - f) < 0.03, `p ${got.p} at ${f}`);
        assert.ok(Math.abs(got.pin.top) <= 1 && Math.abs(got.pin.height - got.innerHeight) <= 1, `the pin fills the height: ${JSON.stringify(got.pin)}`);
        assert.ok(got.docWidth <= got.innerWidth, `the page is ${got.docWidth} wide in a ${got.innerWidth} window`);
        assert.ok(inside(got.fig, got.pin), `the whole figure sits inside the pin at ${f}: ${JSON.stringify(got.fig)} in ${JSON.stringify(got.pin)}`);
      }
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });
}

for (const [width, height] of SIZES) {
  test(`at ${width}x${height} the chart is large on its stage`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(pageFor('bar', BAR).url, { width, height, reducedMotion: 'no-preference' });
    try {
      await atStop(page, 0.5);
      const got = await read1(page);
      const wide = width >= 640;
      assert.ok(got.svg.width >= got.innerWidth * (wide ? 0.6 : 0.8), `chart ${got.svg.width}px wide in ${got.innerWidth}`);
      assert.ok(got.svg.height >= got.innerHeight * (wide ? 0.42 : 0.3), `chart ${got.svg.height}px tall in ${got.innerHeight}`);
    } finally { await context.close(); }
  });
}

for (const [width, height] of SIZES) {
  test(`at ${width}x${height} the heading, caption, axes and legend are whole and at full strength from the first stop`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(pageFor('bar', BAR).url, { width, height, reducedMotion: 'no-preference' });
    try {
      for (const f of STOPS) {
        await atStop(page, f);
        const got = await read1(page);
        const win = { left: 0, top: 0, right: got.innerWidth, bottom: got.innerHeight };
        for (const [name, el] of [['heading', got.title], ['caption', got.caption]]) {
          assert.equal(el.opacity, 1, `${name} opacity at ${f}`);
          assert.ok(inside(el.rect, win), `${name} is inside the window at ${f}: ${JSON.stringify(el.rect)}`);
          assert.equal(el.covered, false, `${name} is not covered by anything at ${f}`);
        }
        assert.equal(got.axisOpacity, 1, `axes at full strength at ${f}`);
        const names = got.axisText.map((a) => a.text);
        for (const word of ['Core', 'Web', 'Infra', 'Docs', 'Tools', 'Team', 'Bugs']) assert.ok(names.includes(word), `axis text "${word}" is drawn at ${f}: ${names.join(',')}`);
        for (const a of got.axisText) assert.ok(inside(a.rect, win, 2) && a.rect.width > 0, `axis text "${a.text}" is whole inside the window at ${f}: ${JSON.stringify(a.rect)}`);
        assert.ok(got.legend && got.legend.width > 0 && inside(got.legend, win, 2), `the legend is drawn and inside the window at ${f}: ${JSON.stringify(got.legend)}`);
      }
    } finally { await context.close(); }
  });
}

// the bars of a chart: grouped by x, each x's tallest height at this stop against its height at the end
async function barRun(page, f) {
  await atStop(page, f);
  return (await read1(page)).marks.filter((m) => m.tag === 'g' || m.tag === 'path').map((m) => m.rect);
}

for (const [width, height] of SIZES) {
  test(`at ${width}x${height} bars grow from their baseline, left to right, and are all whole at the end`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(pageFor('bar', BAR).url, { width, height, reducedMotion: 'no-preference' });
    try {
      assert.equal((await (async () => { await atStop(page, 1); return read1(page); })()).mode, 'grow');
      const end = await barRun(page, 1);
      assert.equal(end.length, 5, 'five stacked columns');
      const columns = [...end].sort((a, b) => a.left - b.left);
      const grown = async (f) => {
        const now = await barRun(page, f);
        return columns.map((c) => now.find((m) => Math.abs(m.left - c.left) < 1.5) ?? { height: 0, bottom: c.bottom });
      };
      const first = await grown(0);
      assert.ok(first.every((m) => m.height <= 0.5), `no bar is drawn at the start: ${first.map((m) => m.height).join(',')}`);
      for (const f of [0.25, 0.5, 0.75]) {
        const now = await grown(f);
        now.forEach((m, i) => {
          if (m.height > 0.5) assert.ok(Math.abs(m.bottom - columns[i].bottom) <= 1, `bar ${i} grows from its baseline at ${f}: bottom ${m.bottom} vs ${columns[i].bottom}`);
        });
        // reading order: a bar that has arrived is never to the right of one that has not
        const arrived = now.map((m, i) => m.height >= columns[i].height * 0.5);
        const lastOn = arrived.lastIndexOf(true);
        assert.ok(arrived.slice(0, lastOn + 1).every(Boolean), `bars arrive left to right at ${f}: ${arrived.join(',')}`);
      }
      const half = await grown(0.5);
      const share = half.filter((m, i) => m.height >= columns[i].height * 0.5).length / columns.length;
      assert.ok(share >= 0.4 && share <= 0.7, `${Math.round(share * 100)}% of the bars are in at the half way stop`);
      const last = await grown(1);
      last.forEach((m, i) => assert.ok(Math.abs(m.height - columns[i].height) <= 0.5, `bar ${i} is whole at the end`));
    } finally { await context.close(); }
  });
}

test('a line is wiped in left to right and is whole at the end', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor('line', LINE).url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    const inset = async (f) => {
      await atStop(page, f);
      const got = await read1(page);
      assert.equal(got.mode, 'wipe');
      const line = got.wipes.find((w) => w.clip.startsWith('inset('));
      assert.ok(line, `the line group carries an inset clip at ${f}: ${JSON.stringify(got.wipes)}`);
      return Number([...line.clip.matchAll(/(-?[\d.]+)%/g)].map((m) => m[1]).at(-1) ?? 0);
    };
    const [a, b, c, d] = [await inset(0), await inset(0.25), await inset(0.5), await inset(1)];
    assert.ok(a >= 95, `nothing of the line is shown at the start (${a}% hidden)`);
    assert.ok(a > b && b > c && c > d, `the wipe opens as the reader scrolls: ${[a, b, c, d].join(' > ')}`);
    assert.ok(c > 15 && c < 70, `about half is in at the half way stop (${c}% hidden)`);
    assert.ok(d <= 0.5, `the whole line shows at the end (${d}% hidden)`);
    const got = await read1(page);
    assert.ok(got.axisText.some((a2) => a2.text === 'Bugs') && got.axisOpacity === 1, 'axes are drawn at the end');
  } finally { await context.close(); }
});

test('bars with a negative value and a scatter chart still arrive in order, with the axes there at the start', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const neg = { ...BAR, sections: BAR.sections.map((s) => (s.type === 'chart' ? { ...s, kind: 'bar', color: undefined, data: [{ team: 'Core', severity: 'Low', bugs: 5 }, { team: 'Web', severity: 'Low', bugs: -3 }, { team: 'Infra', severity: 'Low', bugs: 4 }] } : s)) };
  const dots = { ...BAR, sections: BAR.sections.map((s) => (s.type === 'chart' ? { ...s, kind: 'scatter', x: 'a', y: 'b', color: undefined, data: [{ a: 1, b: 2 }, { a: 2, b: 5 }, { a: 3, b: 3 }, { a: 4, b: 6 }, { a: 5, b: 4 }] } : s)) };
  const { page: pageA, context: ctxA } = await openPage(pageFor('neg', neg).url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    await atStop(pageA, 0.5);
    const got = await read1(pageA);
    assert.equal(got.mode, 'wipe');
    assert.ok(got.axisText.length > 0 && got.axisOpacity === 1);
  } finally { await ctxA.close(); }
  const { page: pageB, context: ctxB } = await openPage(pageFor('dots', dots).url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    await atStop(pageB, 0);
    const first = await read1(pageB);
    assert.equal(first.mode, 'fade');
    assert.ok(first.marks.length === 5 && first.marks.every((m) => m.opacity < 0.05), 'no dot at the start');
    assert.equal(first.axisOpacity, 1);
    await atStop(pageB, 1);
    assert.ok((await read1(pageB)).marks.every((m) => Math.abs(m.opacity - m.own) < 0.01), 'every dot at the end, at the opacity the chart draws it at');
  } finally { await ctxB.close(); }
});

test('reduced motion, no JavaScript and print give the whole chart: no mark is hidden, scaled or clipped', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const url = pageFor('bar', BAR).url;
  const whole = (page) => page.evaluate(() => {
    const svg = [...document.querySelectorAll('figure.ch .ch-svg svg')].filter((s) => s.getClientRects().length > 0)[0];
    const marks = [...svg.querySelectorAll('.role-mark')].flatMap((g) => [g, ...g.children]);
    return marks.map((el) => { const cs = getComputedStyle(el); return { transform: cs.transform, opacity: cs.opacity, clip: cs.clipPath }; });
  });
  for (const [label, options] of [['reduced motion', { reducedMotion: 'reduce' }], ['no JavaScript', { reducedMotion: 'no-preference', javaScript: false }]]) {
    const { page, context } = await openPage(url, { width: 1280, height: 800, ...options });
    try {
      const marks = await whole(page);
      assert.ok(marks.length > 5, `${label}: the marks are drawn`);
      for (const m of marks) assert.deepEqual([m.transform, m.opacity, m.clip], ['none', '1', 'none'], `${label}: a mark is hidden, scaled or clipped`);
      assert.equal(await page.evaluate(() => document.querySelector('.pa-stage').getBoundingClientRect().height < window.innerHeight * 2), true, `${label}: the stage is not stretched`);
    } finally { await context.close(); }
  }
  const { page, context } = await openPage(url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    await page.emulateMedia({ media: 'print' });
    for (const m of await whole(page)) assert.deepEqual([m.transform, m.opacity, m.clip], ['none', '1', 'none'], 'print: a mark is hidden, scaled or clipped');
  } finally { await context.close(); }
});

test('the data table opens over the chart without changing the stage', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor('bar', BAR).url, { width: 1280, height: 800, reducedMotion: 'no-preference' });
  try {
    await atStop(page, 0.5);
    const before = await read1(page);
    await page.locator('figure.ch .ch-data > summary').click();
    const after = await read1(page);
    assert.equal(after.off, false);
    assert.deepEqual(after.fig, before.fig, 'the figure keeps its box when the table opens');
    const table = await page.evaluate(() => { const r = document.querySelector('figure.ch .ch-data .tablewrap').getBoundingClientRect(); const pin = document.querySelector('.pa-pin').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, inPin: r.top >= pin.top - 1 && r.bottom <= pin.bottom + 1 && r.height > 0 }; });
    assert.ok(table.inPin, `the table is readable inside the pin: ${JSON.stringify(table)}`);
  } finally { await context.close(); }
});

test('check.mjs passes a build page with one stage', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const r = await checkPage(pageFor('bar', BAR).file, { env: process.env });
  assert.equal(r.status, 'ok', JSON.stringify(r.problems));
  assert.equal(r.stages, 1);
});
