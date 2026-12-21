// Moment "path" in a real browser: the ink draws with the scroll, the nodes sit on the items, every word stays readable, and
// the fallbacks (reduced motion, a stage taller than the screen, a deep link). Runs serially; skips without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildFile, buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';

after(closeSharedBrowser);
const FIXTURE = fileURLToPath(new URL('./fixtures/story-path.explainer.json', import.meta.url));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
const built = new Map();
const pageFor = (theme) => {
  if (!built.has(theme)) built.set(theme, buildFile(FIXTURE, { theme, name: `path-${theme}` }));
  return built.get(theme);
};
const SIZES = [[1280, 900], [390, 844]];

// Scroll to a fraction of the first stage's own range and let two frames pass.
const atStop = (page, fraction) => page.evaluate(async (f) => {
  const stage = document.querySelector('.pa-stage');
  const r = stage.getBoundingClientRect();
  window.scrollTo({ top: r.top + window.scrollY + f * Math.max(0, r.height - window.innerHeight), behavior: 'instant' });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  // The section's own one-time rise-in (opacity, 0.5 s) starts when it first comes into view; let it finish.
  await Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => {})));
}, fraction);

for (const [width, height] of SIZES) {
  test(`at ${width}: the ink draws 0, half and all of its length at the three stops, and every word is readable`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { url } = pageFor('dusk');
    const { page, problems, context } = await openPage(url, { width, height, reducedMotion: 'no-preference' });
    try {
      assert.equal(await page.evaluate(() => document.querySelector('.pa-stage').classList.contains('pa-off')), false, 'the stage pins at this size');
      for (const [fraction, want] of [[0, 1], [0.5, 0.5], [1, 0]]) {
        await atStop(page, fraction);
        const got = await page.evaluate(() => {
          const stage = document.querySelector('.pa-stage');
          const opacity = (el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
          const heading = stage.querySelector('.sec-title').getBoundingClientRect();
          return {
            offset: parseFloat(getComputedStyle(stage.querySelector('.st-ink')).strokeDashoffset.replace(/^calc\(/, '')),
            pinTop: stage.querySelector('.pa-pin').getBoundingClientRect().top,
            headingTop: heading.top,
            headingBottom: heading.bottom,
            innerHeight: window.innerHeight,
            opacities: [...stage.querySelectorAll('.step-title, .step p, .sec-title')].map(opacity),
          };
        });
        assert.ok(Math.abs(got.offset - want) < 0.05, `stroke-dashoffset ${got.offset} at ${fraction * 100}%, wanted ${want}`);
        assert.ok(got.opacities.length >= 11, `${got.opacities.length} text elements`);
        assert.ok(got.opacities.every((o) => o === 1), `every word opaque at ${fraction * 100}%: ${got.opacities}`);
        if (fraction === 0.5) assert.ok(Math.abs(got.pinTop) <= 2, `pinned at the middle: top ${got.pinTop}`);
        if (fraction === 0.5) assert.ok(got.headingTop >= 0 && got.headingBottom <= got.innerHeight, 'the heading is on screen mid-stage');
      }
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });
}

test('the nodes sit on the items and light as the ink reaches them', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  const { page, context } = await openPage(url, { reducedMotion: 'no-preference' });
  try {
    await atStop(page, 0.5);
    const got = await page.evaluate(() => {
      const wrap = document.querySelector('.st-trail');
      const ink = wrap.querySelector('.st-ink');
      const box = wrap.getBoundingClientRect();
      const total = ink.getTotalLength();
      const nodeY = parseFloat(getComputedStyle(wrap).getPropertyValue('--st-node-y'));
      const p = parseFloat(getComputedStyle(wrap.closest('.pa-stage')).getPropertyValue('--p'));
      return {
        ready: wrap.classList.contains('st-ready'),
        p,
        items: [...wrap.querySelectorAll('.steps > li')].map((li) => {
          const k = parseFloat(li.style.getPropertyValue('--k'));
          const on = ink.getPointAtLength(k * total);
          const itemTop = li.getBoundingClientRect().top - box.top;
          return { k, drift: Math.abs(on.y - (itemTop + nodeY)), lit: Number(getComputedStyle(li, '::after').opacity), marker: getComputedStyle(li, '::before').content };
        }),
      };
    });
    assert.equal(got.ready, true, 'the script built the path');
    assert.ok(got.p > 0.4 && got.p < 0.6, `p ${got.p}`);
    for (const [i, item] of got.items.entries()) {
      assert.ok(item.drift < 2, `node ${i} is ${item.drift}px off its item`);
      if (item.k <= got.p - 0.05) assert.equal(item.lit, 1, `node ${i} (k ${item.k}) is lit at p ${got.p}`);
      if (item.k >= got.p + 0.05) assert.equal(item.lit, 0, `node ${i} (k ${item.k}) is dark at p ${got.p}`);
      assert.notEqual(item.marker, 'none', `node ${i} keeps its marker`);
    }
    assert.ok(got.items[0].k === 0 && got.items.at(-1).k < 1, 'the first node starts the line and the last has line left below it');
    assert.ok(got.items.some((x) => x.lit === 1) && got.items.some((x) => x.lit === 0), 'some nodes lit and some not at the middle');
  } finally { await context.close(); }
});

test('reduced motion: the path is fully drawn and the list is static', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  const { page, problems, context } = await openPage(url, { reducedMotion: 'reduce' });
  try {
    const got = await page.evaluate(() => {
      const stage = document.querySelector('.pa-stage');
      return {
        armed: document.documentElement.classList.contains('pa-scroll'),
        pin: getComputedStyle(stage.querySelector('.pa-pin')).position,
        offset: parseFloat(getComputedStyle(stage.querySelector('.st-ink')).strokeDashoffset.replace(/^calc\(/, '')),
        shown: getComputedStyle(stage.querySelector('.st-path-svg')).display,
        lit: [...stage.querySelectorAll('.steps > li')].map((li) => Number(getComputedStyle(li, '::after').opacity)),
        height: stage.getBoundingClientRect().height,
        innerHeight: window.innerHeight,
      };
    });
    assert.equal(got.armed, false);
    assert.equal(got.pin, 'static');
    assert.equal(got.offset, 0);
    assert.equal(got.shown, 'block');
    assert.ok(got.lit.every((o) => o === 1), 'every node lit');
    assert.ok(got.height < got.innerHeight * 2, 'the stage is one ordinary block, not a 300 svh runway');
    assert.deepEqual(problems, []);
  } finally { await context.close(); }
});

test('eight long steps on a short phone: the stage unpins and the last step scrolls into view', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const long = 'Each of these steps carries a sentence long enough to wrap onto several lines on a narrow screen, so eight of them are taller than the window.';
  const spec = {
    title: 'Long steps', layout: 'story', theme: 'dusk',
    sections: [{ type: 'steps', title: 'Eight long steps', id: 'long', items: Array.from({ length: 8 }, (_, i) => ({ title: `Step number ${i + 1}`, text: long })), scroll: { moment: 'path' } }],
  };
  const { url } = buildSpec(spec, { name: 'path-long' });
  const { page, context } = await openPage(url, { width: 390, height: 600, reducedMotion: 'no-preference' });
  try {
    const got = await page.evaluate(async () => {
      const stage = document.querySelector('.pa-stage');
      const last = [...stage.querySelectorAll('.steps > li')].at(-1);
      last.scrollIntoView({ block: 'end', behavior: 'instant' });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const r = last.getBoundingClientRect();
      return { off: stage.classList.contains('pa-off'), bottom: r.bottom, top: r.top, innerHeight: window.innerHeight, pinPosition: getComputedStyle(stage.querySelector('.pa-pin')).position, height: stage.getBoundingClientRect().height };
    });
    assert.equal(got.off, true, 'the engine took it out of the pin');
    assert.equal(got.pinPosition, 'static');
    assert.ok(got.top >= 0 && got.bottom <= got.innerHeight + 1, `the last step is on screen: ${got.top}..${got.bottom} of ${got.innerHeight}`);
    assert.ok(got.height > 600, 'the stage is as tall as its content');
  } finally { await context.close(); }
});

test('a deep link to the section puts its heading and first step on screen', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  for (const [width, height] of SIZES) {
    const { page, context } = await openPage(`${url}#pipeline`, { width, height, reducedMotion: 'no-preference' });
    try {
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const got = await page.evaluate(() => {
        const sec = document.getElementById('pipeline');
        const rect = (el) => el.getBoundingClientRect();
        const heading = rect(sec.querySelector('.sec-title'));
        const first = rect(sec.querySelector('.steps > li'));
        return { headingTop: heading.top, headingBottom: heading.bottom, firstTop: first.top, firstBottom: first.bottom, innerHeight: window.innerHeight };
      });
      assert.ok(got.headingTop >= 0 && got.headingBottom <= got.innerHeight, `${width}: heading ${got.headingTop}..${got.headingBottom}`);
      assert.ok(got.firstTop >= 0 && got.firstBottom <= got.innerHeight, `${width}: first step ${got.firstTop}..${got.firstBottom}`);
    } finally { await context.close(); }
  }
});

test('check.mjs is ok with one stage on the path page', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(fileURLToPath(pathToFileURL(pageFor('dusk').file)));
  assert.deepEqual(result.problems, []);
  assert.equal(result.status, 'ok');
  assert.equal(result.stages, 1);
});
