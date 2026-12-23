// Moment "layers" in a real browser: the pinned hero owns the viewport, the dusk layers never uncover a bare strip at any
// stop, the land, the burning horizon and the sky rise and the paper stays, the title stays readable and on top, the blur twin is
// opacity only, and the fallbacks (reduced motion, print, no JS) give today's hero. Runs serially; skips without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildFile, buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';

after(closeSharedBrowser);
const FIXTURE = fileURLToPath(new URL('./fixtures/story-layers.explainer.json', import.meta.url));
const SPEC = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
const built = new Map();
const pageFor = (key, spec) => {
  if (!built.has(key)) built.set(key, buildSpec(spec, { name: `layers-${key}` }));
  return built.get(key);
};
const SIZES = [[1440, 900], [1280, 800], [390, 844]];
const STOPS = [0, 0.25, 0.5, 0.75, 1];
const withTldr = { ...SPEC, sections: [{ type: 'tldr', label: 'In short', title: 'The verdict', text: 'Releases go out in the evening.', points: ['Same checks every time.'] }, ...SPEC.sections] };

// Scroll to a fraction of the hero stage's own range and let two frames pass.
const atStop = (page, fraction) => page.evaluate(async (f) => {
  const stage = document.querySelector('.pa-stage');
  const r = stage.getBoundingClientRect();
  window.scrollTo({ top: r.top + window.scrollY + f * Math.max(0, r.height - window.innerHeight), behavior: 'instant' });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}, fraction);

const rect = (r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height });

// Everything the checks below read, in one pass: the pin, the visible mode's layers (box and painted marks), the twin, the title.
const read = (page) => page.evaluate(() => {
  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
  const stage = document.querySelector('.pa-stage');
  const pin = stage.querySelector('.pa-pin');
  const shown = (el) => getComputedStyle(el).display !== 'none';
  const opacity = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  const layers = [...document.querySelectorAll('.hero-art .art-layer')].filter(shown).map((el) => {
    const marks = el.querySelector(':scope > g');
    return { role: el.dataset.role, depth: Number(el.style.getPropertyValue('--depth')), box: rectOf(el), marks: marks ? rectOf(marks) : null, transform: getComputedStyle(el).transform, opacity: opacity(el) };
  });
  const twin = [...document.querySelectorAll('.hero-art .art-blur')].filter(shown)[0];
  const h1 = document.querySelector('h1');
  const mast = document.querySelector('.mast-text');
  const h1Box = h1.getBoundingClientRect();
  const centre = document.elementFromPoint(h1Box.left + h1Box.width / 2, h1Box.top + h1Box.height / 2);
  return {
    p: parseFloat(getComputedStyle(stage).getPropertyValue('--p')),
    off: stage.classList.contains('pa-off'),
    pin: rectOf(pin),
    art: rectOf(document.querySelector('.hero-art')),
    layers,
    twin: twin ? { opacity: opacity(twin), filter: getComputedStyle(twin).filter, display: getComputedStyle(twin).display } : null,
    h1: { opacity: opacity(h1), rect: rectOf(h1), fontSize: parseFloat(getComputedStyle(h1).fontSize), onTop: !!centre && mast.contains(centre) },
    mast: rectOf(mast),
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    docWidth: document.documentElement.scrollWidth,
  };
});

for (const [width, height] of SIZES) {
  test(`at ${width}x${height} the pinned hero owns the whole viewport at every stop`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, problems, context } = await openPage(pageFor('fixture', SPEC).url, { width, height, reducedMotion: 'no-preference' });
    try {
      for (const f of STOPS) {
        await atStop(page, f);
        const got = await read(page);
        assert.equal(got.off, false, `the stage pins at ${width}x${height}`);
        assert.ok(Math.abs(got.p - f) < 0.03, `p ${got.p} at ${f}`);
        assert.ok(Math.abs(got.pin.left) <= 0.5 && Math.abs(got.pin.width - got.innerWidth) <= 0.5, `the pin spans the window: ${JSON.stringify(got.pin)} in ${got.innerWidth}`);
        assert.ok(Math.abs(got.pin.top) <= 1 && Math.abs(got.pin.height - got.innerHeight) <= 1, `the pin fills the height: ${JSON.stringify(got.pin)}`);
        assert.ok(Math.abs(got.art.width - got.pin.width) <= 1 && Math.abs(got.art.height - got.pin.height) <= 1, `the art fills the pin: ${JSON.stringify(got.art)}`);
        assert.ok(got.docWidth <= got.innerWidth, `the page is ${got.docWidth} wide in a ${got.innerWidth} window`);
      }
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });
}

for (const colorScheme of ['light', 'dark']) {
  for (const [width, height] of SIZES) {
    test(`${colorScheme} ${width}x${height}: no layer ever uncovers a bare strip at an edge`, async (t) => {
      if (await skipUnlessBrowser(t)) return;
      const { page, context } = await openPage(pageFor('fixture', SPEC).url, { width, height, reducedMotion: 'no-preference', colorScheme });
      try {
        for (const f of STOPS) {
          await atStop(page, f);
          const got = await read(page);
          assert.ok(got.layers.length >= 3 && got.layers.length <= 5, `${got.layers.length} ${colorScheme} layers show`);
          for (const layer of got.layers) {
            const name = `${layer.role} layer at ${f}`;
            assert.ok(layer.box.left <= got.pin.left + 0.5 && layer.box.right >= got.pin.right - 0.5, `${name}: box ${layer.box.left}..${layer.box.right} must cover ${got.pin.left}..${got.pin.right}`);
            assert.ok(layer.box.top <= got.pin.top + 0.5 && layer.box.bottom >= got.pin.bottom - 0.5, `${name}: box ${layer.box.top}..${layer.box.bottom} must cover ${got.pin.top}..${got.pin.bottom}`);
          }
          // the painted marks too: the sky is drawn up to the top and across, the land down to the bottom and across
          const sky = got.layers.find((l) => l.role === 'sky');
          const land = got.layers.filter((l) => l.role === 'land');
          assert.ok(sky.marks.top <= got.pin.top + 0.5 && sky.marks.left <= got.pin.left + 0.5 && sky.marks.right >= got.pin.right - 0.5, `sky marks reach the top and both sides at ${f}: ${JSON.stringify(sky.marks)}`);
          const ground = land[0];
          assert.ok(ground.marks.bottom >= got.pin.bottom - 0.5 && ground.marks.left <= got.pin.left + 0.5 && ground.marks.right >= got.pin.right - 0.5, `land marks reach the bottom and both sides at ${f}: ${JSON.stringify(ground.marks)}`);
        }
      } finally { await context.close(); }
    });
  }
}

test('the sky drifts up a little, the land and the burning horizon rise, the nearest strokes travel furthest, the paper stays', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor('fixture', SPEC).url, { width: 1440, height: 900, reducedMotion: 'no-preference' });
  try {
    await atStop(page, 0);
    const a = await read(page);
    await atStop(page, 1);
    const b = await read(page);
    const by = (got, role) => got.layers.find((l) => l.role === role);
    const rise = (role) => by(a, role).box.top - by(b, role).box.top;
    assert.ok(rise('sky') > 40 && rise('sky') < rise('land'), `the sky rises ${rise('sky')}px, less than the land ${rise('land')}px`);
    assert.ok(Math.abs(rise('burn') - rise('land')) < 1, 'the burning horizon rises with the land');
    assert.ok(rise('near') > rise('land') + 40, `the near strokes rise ${rise('near')}px, the land ${rise('land')}px`);
    assert.ok(by(b, 'near').box.height > by(a, 'near').box.height * 1.05, 'the near strokes grow');
    assert.equal(a.layers.filter((l) => l.role === 'still').length, 1, 'the paper is the one still layer');
    const paper = a.layers.find((l) => l.role === 'still');
    const paperEnd = b.layers.find((l) => l.role === 'still');
    assert.ok(Math.abs(paperEnd.box.top - paper.box.top) < 0.5 && Math.abs(paperEnd.box.height - paper.box.height) < 0.5, 'the paper does not move');
    // each step moves the land further: it settles over the whole scroll, not in the first half
    let last = Infinity;
    for (const f of STOPS) {
      await atStop(page, f);
      const got = await read(page);
      const top = by(got, 'land').box.top;
      assert.ok(top < last, `the land is still rising at ${f}: ${top} after ${last}`);
      last = top;
    }
  } finally { await context.close(); }
});

for (const [width, height] of SIZES) {
  test(`${width}x${height}: the title is opaque, inside the pin and above every layer at all five stops`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(pageFor('fixture', SPEC).url, { width, height, reducedMotion: 'no-preference' });
    try {
      for (const f of STOPS) {
        await atStop(page, f);
        const got = await read(page);
        assert.equal(got.h1.opacity, 1, `h1 opacity at ${f}`);
        assert.ok(got.h1.onTop, `the element at the centre of the title is inside .mast-text at ${f}`);
        assert.ok(got.h1.rect.left >= got.pin.left - 0.5 && got.h1.rect.right <= got.pin.right + 0.5 && got.h1.rect.top >= got.pin.top - 0.5 && got.h1.rect.bottom <= got.pin.bottom + 0.5, `the title is inside the pin at ${f}: ${JSON.stringify(got.h1.rect)}`);
        assert.ok(got.h1.fontSize >= (width >= 1280 ? 72 : 32), `the title is set large: ${got.h1.fontSize}px at ${width}`);
      }
    } finally { await context.close(); }
  });
}

test('a long title and a long word at 390 are neither clipped nor split, and the stage still pins or unpins whole', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const long = { ...SPEC, title: 'Internationalisation of the release pipeline for every contributor', subtitle: 'A subtitle that runs on for a while so the plate is tall' };
  const { page, context } = await openPage(pageFor('long', long).url, { width: 390, height: 844, reducedMotion: 'no-preference' });
  try {
    for (const f of [0, 0.5, 1]) {
      await atStop(page, f);
      const got = await read(page);
      assert.ok(got.docWidth <= got.innerWidth, 'no sideways scroll');
      if (!got.off) assert.ok(got.h1.rect.bottom <= got.pin.bottom + 0.5 && got.mast.bottom <= got.pin.bottom + 0.5, `the title block fits the pin: ${JSON.stringify(got.mast)}`);
      // no word is broken mid-word: every word of the title is as wide as it is on one line, so no word wraps to two boxes
      const split = await page.evaluate(() => {
        const h1 = document.querySelector('h1');
        const walker = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
        const bad = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          for (const m of n.textContent.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(n, m.index);
            range.setEnd(n, m.index + m[0].length);
            if (range.getClientRects().length > 1) bad.push(m[0]);
          }
        }
        return bad;
      });
      assert.deepEqual(split, [], 'no word is split across lines');
    }
  } finally { await context.close(); }
  const word = { ...SPEC, title: 'Telecommunications', subtitle: undefined };
  const second = await openPage(pageFor('word', word).url, { width: 390, height: 844, reducedMotion: 'no-preference' });
  try {
    await atStop(second.page, 0);
    const got = await read(second.page);
    assert.ok(got.h1.rect.right <= got.pin.right + 0.5, 'a long single word fits the phone width');
    const lines = await second.page.evaluate(() => { const h1 = document.querySelector('h1'); const cs = getComputedStyle(h1); return Math.round(h1.getBoundingClientRect().height / (parseFloat(cs.fontSize) * parseFloat(cs.lineHeight) / parseFloat(cs.fontSize))); });
    assert.equal(lines, 1, 'one word, one line');
  } finally { await second.context.close(); }
});

test('a long title steps its type down so the title block stays under two thirds of the window and the stage still pins', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const long = { ...SPEC, title: 'How a reviewed change travels from the last merge of the day to a live page for readers' };
  for (const [width, height] of [[1440, 900], [1280, 800], [390, 844]]) {
    const { page, context } = await openPage(pageFor('long2', long).url, { width, height, reducedMotion: 'no-preference' });
    try {
      await atStop(page, 0.5);
      const got = await read(page);
      assert.equal(got.off, false, `${width}: pinned`);
      assert.ok(got.mast.height <= height * 0.64, `${width}: the title block is ${got.mast.height}px of ${height}`);
      assert.ok(got.h1.fontSize >= 20, `${width}: ${got.h1.fontSize}px`);
      assert.ok(got.h1.onTop && got.h1.opacity === 1);
    } finally { await context.close(); }
  }
});

test('the blur twin crossfades by opacity from --p, carries a static blur and no animation names filter', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor('fixture', SPEC).url, { reducedMotion: 'no-preference' });
  try {
    const seen = [];
    for (const f of STOPS) {
      await atStop(page, f);
      const got = await read(page);
      seen.push(got.twin.opacity);
      assert.match(got.twin.filter, /^blur\(/, 'a static blur on the twin');
    }
    assert.ok(seen[0] < 0.05, `the twin is clear at the start: ${seen[0]}`);
    assert.ok(seen.every((o, i) => i === 0 || o > seen[i - 1]), `the twin rises with the scroll: ${seen}`);
    assert.ok(seen.at(-1) > 0.5, `and is strong at the end: ${seen.at(-1)}`);
    const names = await page.evaluate(() => document.getAnimations().map((a) => String(a.animationName ?? a.transitionProperty ?? '')));
    assert.ok(names.every((n) => !/filter/.test(n)), `no animation of filter: ${names}`);
    const keyframes = await page.evaluate(() => [...document.styleSheets].flatMap((s) => [...s.cssRules]).filter((r) => r.type === 7).map((r) => r.cssText));
    for (const k of keyframes) assert.ok(!/filter/.test(k), k);
  } finally { await context.close(); }
});

test('prefers-reduced-transparency removes the blur twin', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor('fixture', SPEC).url, { reducedMotion: 'no-preference' });
  try {
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
    await atStop(page, 1);
    const shown = await page.evaluate(() => [...document.querySelectorAll('.hero-art .art-blur')].map((el) => getComputedStyle(el).display));
    assert.ok(shown.length >= 2 && shown.every((d) => d === 'none'), `no twin: ${shown}`);
    const sky = await page.evaluate(() => Number(getComputedStyle([...document.querySelectorAll('.hero-art [data-role="sky"]')].find((el) => getComputedStyle(el).display !== 'none')).opacity));
    assert.equal(sky, 1, 'the sky stays sharp when there is no twin to fade into');
  } finally { await context.close(); }
});

// ---- the fallbacks give today's hero ------------------------------------------------------------------------------
const PLAIN = (() => { const { hero: _h, layout: _l, ...rest } = SPEC; return rest; })();
const geometry = (page) => page.evaluate(() => {
  const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { left: Math.round(b.left), top: Math.round(b.top + scrollY), width: Math.round(b.width), height: Math.round(b.height) }; };
  return { mast: r('.mast-text'), h1: r('h1'), toggle: r('.theme-toggle'), art: r('.hero-art'), tldr: r('.hero-tldr'), h1Size: getComputedStyle(document.querySelector('h1')).fontSize, firstSection: r('.sec'), pos: getComputedStyle(document.querySelector('.hero-art')).position };
});

for (const [width, height] of [[1280, 800], [390, 844]]) {
  test(`reduced motion at ${width}: the hero is today's hero, unpinned, with the art composed and still`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const a = await openPage(pageFor('tldr', withTldr).url, { width, height, reducedMotion: 'reduce' });
    const b = await openPage(pageFor('plain-tldr', { ...PLAIN, sections: withTldr.sections }).url, { width, height, reducedMotion: 'reduce' });
    try {
      assert.deepEqual(await geometry(a.page), await geometry(b.page), 'same boxes as a page with no hero.scroll');
      const state = await a.page.evaluate(() => ({
        pa: document.documentElement.classList.contains('pa-scroll'),
        transforms: [...document.querySelectorAll('.hero-art .art-layer')].map((el) => getComputedStyle(el).transform),
        twins: [...document.querySelectorAll('.hero-art .art-blur')].map((el) => getComputedStyle(el).opacity),
        h1: getComputedStyle(document.querySelector('h1')).opacity,
      }));
      assert.equal(state.pa, false);
      assert.ok(state.transforms.every((x) => x === 'none'), `no layer is moved: ${state.transforms}`);
      assert.ok(state.twins.length === 2 && state.twins.every((o) => o === '0'), `the twins are clear: ${state.twins}`);
      assert.equal(state.h1, '1');
      assert.deepEqual(a.problems, []);
    } finally { await a.context.close(); await b.context.close(); }
  });
}

test('no JavaScript: the hero is today\'s hero and every word shows', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const a = await openPage(pageFor('tldr', withTldr).url, { reducedMotion: 'no-preference', javaScript: false });
  const b = await openPage(pageFor('plain-tldr', { ...PLAIN, sections: withTldr.sections }).url, { reducedMotion: 'no-preference', javaScript: false });
  try {
    assert.deepEqual(await geometry(a.page), await geometry(b.page));
    const text = await a.page.evaluate(() => document.querySelector('.hero').innerText);
    assert.match(text, /The evening release/);
  } finally { await a.context.close(); await b.context.close(); }
});

test('print: no art, no pin, the hero is the plain printed hero', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const a = await openPage(pageFor('tldr', withTldr).url, { reducedMotion: 'no-preference' });
  const b = await openPage(pageFor('plain-tldr', { ...PLAIN, sections: withTldr.sections }).url, { reducedMotion: 'no-preference' });
  try {
    await atStop(a.page, 0.5);
    await a.page.emulateMedia({ media: 'print' });
    await b.page.emulateMedia({ media: 'print' });
    await a.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const one = await geometry(a.page);
    const two = await geometry(b.page);
    assert.deepEqual({ ...one, firstSection: null }, { ...two, firstSection: null });
    const sticky = await a.page.evaluate(() => [...document.querySelectorAll('.hero *')].filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position)).length);
    assert.equal(sticky, 0);
  } finally { await a.context.close(); await b.context.close(); }
});

test('the hero card below the stage is clear of the art at the end of the stage and just past it', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const [width, height] of SIZES) {
    const { page, context } = await openPage(pageFor('tldr', withTldr).url, { width, height, reducedMotion: 'no-preference' });
    try {
      await atStop(page, 1);
      await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.4)));
      const got = await page.evaluate(() => {
        const card = document.querySelector('.hero-tldr');
        const b = card.getBoundingClientRect();
        const at = document.elementFromPoint(b.left + 24, Math.min(b.top + 24, window.innerHeight - 4));
        return { inside: !!at && card.contains(at), left: b.left, right: b.right, top: b.top, width: window.innerWidth };
      });
      assert.ok(got.inside, `${width}: the card is on top of the art once the stage has ended`);
      assert.ok(got.left >= 0 && got.right <= got.width, `${width}: the card sits inside the window: ${got.left}..${got.right}`);
    } finally { await context.close(); }
  }
});

test('first paint: at scrollY 0 the hero shows its title and art before any scroll', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(pageFor('fixture', SPEC).url, { reducedMotion: 'no-preference' });
  try {
    const got = await read(page);
    assert.ok(got.h1.onTop && got.h1.opacity === 1);
    assert.ok(got.layers.length >= 3);
    assert.ok(got.layers.every((l) => l.opacity === 1), 'the layers are all there at the start');
  } finally { await context.close(); }
});

test('check.mjs is ok with one stage', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { file } = buildFile(FIXTURE, { name: 'layers-check' });
  const r = await checkPage(file, { env: process.env });
  assert.equal(r.status, 'ok', JSON.stringify(r.problems));
  assert.equal(r.stages, 1);
});
