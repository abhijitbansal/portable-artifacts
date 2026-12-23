// A story page in a real browser: the one-time reveal with its haze, reduced transparency, the staged heading, and check.mjs.
// Runs serially (one browser at a time). Skips without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';

after(closeSharedBrowser);
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

const para = 'A short paragraph that says one thing plainly so the section has a body to read.';
const sections = (staged) => [
  { type: 'text', title: 'Why now', text: para },
  { type: 'cards', title: 'What changed', items: [1, 2, 3, 4].map((n) => ({ title: `Card ${n}`, text: `Card ${n} says one short thing.` })), ...(staged ? { scroll: { moment: 'reel', length: 300 } } : {}) },
  { type: 'text', title: 'Where it lands', text: para },
  { type: 'steps', title: 'How to try it', items: [{ title: 'Open the page', text: 'Scroll slowly.' }, { title: 'Read on', text: 'Each section arrives once.' }, { title: 'Stop', text: 'Nothing loops.' }] },
  { type: 'text', title: 'Last word', text: para },
];
const pages = new Map();
const pageFor = (theme, staged = true) => {
  const key = `${theme}:${staged}`;
  if (!pages.has(key)) pages.set(key, buildSpec({ title: 'A story page', layout: 'story', theme, sections: sections(staged) }, { name: `story-${theme}-${staged}` }));
  return pages.get(key);
};
const toEnd = (page) => page.evaluate(async () => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  for (let guard = 0; guard < 400; guard++) {
    const before = window.scrollY;
    window.scrollTo({ top: before + window.innerHeight / 2, behavior: 'instant' });
    await frames();
    if (window.scrollY === before) break;
  }
  await frames();
});

for (const theme of ['dusk', 'paper']) {
  for (const [width, height] of [[1280, 900], [390, 780]]) {
    test(`${theme} at ${width}: every section has risen and its haze is gone at the end, and the haze is a static blur`, async (t) => {
      if (await skipUnlessBrowser(t)) return;
      const { url } = pageFor(theme);
      const { page, problems, context } = await openPage(url, { width, height, reducedMotion: 'no-preference' });
      try {
        // Before any scroll a section below the fold still carries its haze: a static blur, and a blur only.
        const waiting = await page.evaluate(() => {
          const el = [...document.querySelectorAll('.sec')].find((s) => !s.classList.contains('in'));
          if (!el) return null;
          const cs = getComputedStyle(el, '::after');
          return { filter: cs.filter, opacity: cs.opacity, pointerEvents: cs.pointerEvents, position: cs.position, display: cs.display };
        });
        assert.ok(waiting, 'a section is still waiting right after load');
        assert.match(waiting.filter, /^blur\(/);
        assert.equal(waiting.pointerEvents, 'none');
        assert.equal(Number(waiting.opacity), 1);
        await toEnd(page);
        // The haze lifts by a transition: let every transition finish before reading the end state.
        await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => {}))));
        const after = await page.evaluate(() => [...document.querySelectorAll('.sec')].map((s) => ({ id: s.id, in: s.classList.contains('in'), haze: getComputedStyle(s, '::after').opacity })));
        assert.ok(after.length >= 5, `${after.length} sections`);
        for (const s of after) {
          assert.ok(s.in, `${s.id} has risen`);
          assert.equal(Number(s.haze), 0, `${s.id} haze opacity`);
        }
        const filtered = await page.evaluate(() => document.getAnimations().filter((a) => {
          const keys = a.effect?.getKeyframes?.().flatMap((k) => Object.keys(k)) ?? [];
          return keys.includes('filter') || a.transitionProperty === 'filter' || a.transitionProperty === 'backdrop-filter';
        }).length);
        assert.equal(filtered, 0, 'nothing animates a filter');
        assert.deepEqual(problems, []);
      } finally { await context.close(); }
    });
  }
}

test('prefers-reduced-transparency: reduce removes the haze', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  const { page, context } = await openPage(url, { reducedMotion: 'no-preference', init: undefined });
  try {
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
    const matches = await page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches);
    assert.equal(matches, true, 'the emulation took');
    const state = await page.evaluate(() => [...document.querySelectorAll('.sec')].map((s) => getComputedStyle(s, '::after')).map((cs) => ({ display: cs.display, content: cs.content, filter: cs.filter })));
    for (const s of state) assert.ok(s.display === 'none' || s.content === 'none', `no haze block under reduced transparency: ${JSON.stringify(s)}`);
  } finally { await context.close(); }
});

test('reduced motion: no haze and nothing waits to rise', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  const { page, context } = await openPage(url, { reducedMotion: 'reduce' });
  try {
    const state = await page.evaluate(() => ({
      armed: document.documentElement.classList.contains('pa-scroll'),
      hazes: [...document.querySelectorAll('.sec')].map((s) => getComputedStyle(s, '::after')).filter((cs) => cs.content !== 'none' && cs.display !== 'none').length,
      opacities: [...document.querySelectorAll('.sec')].map((s) => Number(getComputedStyle(s).opacity)),
    }));
    assert.equal(state.armed, false);
    assert.equal(state.hazes, 0);
    assert.ok(state.opacities.every((o) => o === 1));
  } finally { await context.close(); }
});

for (const theme of ['dusk', 'paper']) {
  test(`${theme}: a staged heading looks like an unstaged one and draws no numeral`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { url } = pageFor(theme);
    const { page, context } = await openPage(url, { reducedMotion: 'reduce' });
    try {
      const got = await page.evaluate(() => {
        const read = (el) => { const cs = getComputedStyle(el); return { size: cs.fontSize, weight: cs.fontWeight, family: cs.fontFamily, transform: cs.textTransform, spacing: cs.letterSpacing }; };
        const staged = document.querySelector('#what-changed');
        const plain = document.querySelector('#why-now');
        return {
          staged: read(staged.querySelector('.sec-title')),
          plain: read(plain.querySelector('.sec-title')),
          stagedNumeral: getComputedStyle(staged, '::before').content,
          stagedClass: staged.className,
          plainClass: plain.className,
          headingInPin: staged.querySelector('.pa-pin > .sec-title') !== null,
        };
      });
      assert.deepEqual(got.staged, got.plain);
      assert.ok(got.headingInPin, 'the heading sits under .pa-pin');
      assert.ok(!/sec-num/.test(got.stagedClass));
      assert.ok(got.stagedNumeral === 'none' || got.stagedNumeral === 'normal' || got.stagedNumeral === '""', `numeral content ${got.stagedNumeral}`);
    } finally { await context.close(); }
  });
}

test('check.mjs is ok with one stage on a staged page, and counts no stages on a story page with no moment', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const staged = await checkPage(pageFor('dusk', true).file);
  assert.deepEqual(staged.problems, []);
  assert.equal(staged.status, 'ok');
  assert.equal(staged.stages, 1);
  const plain = await checkPage(pageFor('dusk', false).file);
  assert.deepEqual(plain.problems, []);
  assert.equal(plain.status, 'ok');
  assert.equal(plain.stages, 0, 'a story page with no moment runs the scroll passes (H3) and has no stage to count');
});
