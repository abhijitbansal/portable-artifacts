// Moment "path", the picture: every marker and its ring clears its item's text by 12px in all nine themes at every width, the
// rings stay whole, the numeral sits in the middle of its ring, the wide layout (960px and up) swings the spine across the stage
// with the items alternating left and right, and that layout never decides whether a stage pins. Runs serially.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { buildFile, buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';
import { listThemes } from '../shared/theme.mjs';

const THEMES = listThemes();

after(closeSharedBrowser);
const FIXTURE = fileURLToPath(new URL('./fixtures/story-path.explainer.json', import.meta.url));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
const CLEAR = 12;
const built = new Map();
const pageFor = (theme) => {
  if (!built.has(theme)) built.set(theme, buildFile(FIXTURE, { theme, name: `layout-${theme}` }));
  return built.get(theme);
};

const atStop = (page, fraction) => page.evaluate(async (f) => {
  const stage = document.querySelector('.pa-stage');
  const r = stage.getBoundingClientRect();
  window.scrollTo({ top: r.top + window.scrollY + f * Math.max(0, r.height - window.innerHeight), behavior: 'instant' });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  await Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => {})));
}, fraction);

// For each item: the ring and the marker as boxes (from the pseudo-elements' used geometry, relative to the item), the text as
// line boxes, and the wrapper's own box. All in page coordinates.
const measure = (page) => page.evaluate(() => {
  const wrap = document.querySelector('.st-trail');
  const box = wrap.getBoundingClientRect();
  const px = (v) => parseFloat(v);
  const pseudo = (li, which) => {
    const cs = getComputedStyle(li, which);
    const r = li.getBoundingClientRect();
    return { left: r.left + px(cs.left), top: r.top + px(cs.top), width: px(cs.width), height: px(cs.height), display: cs.display, alignItems: cs.alignItems, justifyItems: cs.justifyItems, transform: cs.transform };
  };
  const textRects = (li) => {
    const out = [];
    const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.data.trim() === '') continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 0) out.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
    return out;
  };
  const stage = wrap.closest('.pa-stage');
  return {
    wrap: { left: box.left, right: box.right },
    innerWidth: window.innerWidth,
    wide: stage.classList.contains('st-wide'),
    off: stage.classList.contains('pa-off'),
    items: [...wrap.querySelectorAll('.steps > li, .timeline > li')].map((li) => ({
      ring: pseudo(li, '::after'),
      marker: pseudo(li, '::before'),
      text: textRects(li),
      opacity: (() => { let o = 1; for (let n = li; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; })(),
    })),
  };
});

const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const ringBox = (ring) => ({ left: ring.left, right: ring.left + ring.width, top: ring.top, bottom: ring.top + ring.height });
const grow = (b, by) => ({ left: b.left - by, right: b.right + by, top: b.top - by, bottom: b.bottom + by });
const centre = (b) => [(b.left + b.right) / 2, (b.top + b.bottom) / 2];

for (const theme of THEMES) {
  for (const [width, height] of [[1280, 900], [800, 900], [390, 844]]) {
    test(`${theme} at ${width}: each ring clears its item's text by ${CLEAR}px, stays whole, and holds a centred marker`, async (t) => {
      if (await skipUnlessBrowser(t)) return;
      const { url } = pageFor(theme);
      const { page, context } = await openPage(url, { width, height, reducedMotion: 'no-preference' });
      try {
        await atStop(page, 0.5);
        const got = await measure(page);
        assert.equal(got.items.length, 5);
        for (const [i, item] of got.items.entries()) {
          const ring = ringBox(item.ring);
          assert.ok(ring.left >= got.wrap.left - 0.5 && ring.left >= 0 && ring.right <= got.innerWidth, `item ${i}: the ring is cut off (${ring.left}..${ring.right} in a ${got.innerWidth}px window, wrapper from ${got.wrap.left})`);
          const near = grow(ring, CLEAR);
          const hit = item.text.find((r) => intersects(near, r));
          assert.equal(hit, undefined, `item ${i}: text ${JSON.stringify(hit)} is within ${CLEAR}px of the ring ${JSON.stringify(ring)}`);
          const [mx, my] = centre(ringBox(item.marker));
          const [rx, ry] = centre(ring);
          assert.ok(Math.abs(mx - rx) <= 2 && Math.abs(my - ry) <= 2, `item ${i}: marker centre ${mx},${my} is not the ring centre ${rx},${ry}`);
          assert.equal(item.marker.display, 'grid', `item ${i}: the marker centres its numeral with a grid`);
          assert.equal(item.marker.alignItems, 'center');
          assert.equal(item.marker.justifyItems, 'center');
          assert.equal(item.opacity, 1, `item ${i}: text is opaque`);
        }
        assert.equal(got.wide, width >= 960, `${width}: the wide layout is ${got.wide ? 'on' : 'off'}`);
      } finally { await context.close(); }
    });
  }
}

test('wide layout: the spine swings across the stage, items alternate left and right, DOM order stays 1 to n, the heading is larger', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  const { page, context } = await openPage(url, { width: 1440, height: 900, reducedMotion: 'no-preference' });
  try {
    await atStop(page, 0.5);
    const got = await page.evaluate(() => {
      const wrap = document.querySelector('.st-trail');
      const box = wrap.getBoundingClientRect();
      const ink = wrap.querySelector('.st-ink');
      const xs = [];
      for (let i = 0; i <= 40; i++) xs.push(ink.getPointAtLength((i / 40) * ink.getTotalLength()).x);
      const items = [...wrap.querySelectorAll('.steps > li')].map((li) => {
        const r = li.querySelector('.step-title').getBoundingClientRect();
        return { title: li.querySelector('.step-title').textContent, mid: (r.left + r.right) / 2 - box.left, align: getComputedStyle(li).textAlign };
      });
      return { width: box.width, swing: Math.max(...xs) - Math.min(...xs), items, heading: parseFloat(getComputedStyle(document.querySelector('.pa-stage .sec-title')).fontSize), titleSize: parseFloat(getComputedStyle(wrap.querySelector('.step-title')).fontSize), bodySize: parseFloat(getComputedStyle(document.body).fontSize) };
    });
    assert.deepEqual(got.items.map((x) => x.title), ['Merge to main', 'Build and test', 'Check the page', 'Publish', 'Verify']);
    assert.ok(got.swing >= got.width * 0.12, `the spine swings ${got.swing}px across a ${got.width}px stage`);
    got.items.forEach((x, i) => {
      if (i % 2 === 0) assert.ok(x.mid < got.width / 2, `item ${i} is left of the spine (${x.mid} of ${got.width})`);
      else assert.ok(x.mid > got.width / 2, `item ${i} is right of the spine (${x.mid} of ${got.width})`);
    });
    assert.ok(got.titleSize >= got.bodySize * 1.4, `item titles are large: ${got.titleSize}px against ${got.bodySize}px body`);
    assert.ok(got.heading >= 36, `the heading is large: ${got.heading}px`);
  } finally { await context.close(); }
});

test('the wide layout is never the reason a stage unpins: wherever it is on, the stage is pinned', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  let wideSeen = false;
  let singleSeen = false;
  for (const height of [900, 760, 640, 560, 500, 440, 380]) {
    const { page, context } = await openPage(url, { width: 1280, height, reducedMotion: 'no-preference' });
    try {
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const got = await page.evaluate(() => {
        const stage = document.querySelector('.pa-stage');
        const pin = stage.querySelector('.pa-pin');
        return { wide: stage.classList.contains('st-wide'), off: stage.classList.contains('pa-off'), cut: pin.scrollHeight > pin.clientHeight + 1 };
      });
      if (got.wide) { wideSeen = true; assert.equal(got.off, false, `1280x${height}: wide layout on but the stage is unpinned`); assert.equal(got.cut, false, `1280x${height}: wide layout is cut off`); }
      else singleSeen = true;
    } finally { await context.close(); }
  }
  assert.ok(wideSeen, 'the wide layout is used where it fits');
  assert.ok(singleSeen, 'the single column takes over where it does not fit');
});

test('the item the ink has just reached stands out through its marker; no text changes', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  for (const [width, height] of [[1280, 900], [390, 844]]) {
    const { page, context } = await openPage(url, { width, height, reducedMotion: 'no-preference' });
    try {
      for (const fraction of [0.3, 0.5, 0.8]) {
        await atStop(page, fraction);
        const got = await measure(page);
        const scaled = got.items.map((x) => (x.marker.transform === 'none' ? 1 : Number(x.marker.transform.match(/matrix\(([^,]+)/)[1])));
        const big = scaled.filter((s) => s > 1.05);
        assert.equal(big.length, 1, `${width} at ${fraction}: exactly one marker stands out: ${scaled}`);
        assert.ok(got.items.every((x) => x.opacity === 1), 'text stays opaque');
      }
    } finally { await context.close(); }
  }
});

test('a timeline gets the same clearance and wide layout', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const spec = {
    title: 'Releases', layout: 'story', theme: 'press',
    sections: [{ type: 'timeline', title: 'Five releases', id: 'tl', scroll: { moment: 'path' }, items: ['Jan', 'Mar', 'May', 'Aug', 'Nov'].map((date) => ({ date, title: `Release in ${date}`, text: `What shipped in ${date}.` })) }],
  };
  const { url } = buildSpec(spec, { name: 'layout-timeline' });
  for (const [width, height] of [[1280, 900], [390, 844]]) {
    const { page, context } = await openPage(url, { width, height, reducedMotion: 'no-preference' });
    try {
      await atStop(page, 0.5);
      const got = await measure(page);
      for (const [i, item] of got.items.entries()) {
        const ring = ringBox(item.ring);
        assert.ok(ring.left >= 0 && ring.right <= got.innerWidth, `${width} item ${i}: ring cut off`);
        assert.equal(item.text.find((r) => intersects(grow(ring, CLEAR), r)), undefined, `${width} item ${i}: text too close to the ring`);
      }
      assert.equal(got.wide, width >= 960);
    } finally { await context.close(); }
  }
});
