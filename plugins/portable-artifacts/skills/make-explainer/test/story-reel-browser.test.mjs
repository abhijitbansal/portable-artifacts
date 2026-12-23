// Moment "reel" in a real browser: the cards travel sideways while the page scrolls down, each card is whole and readable at
// its own stop, nothing widens the page, focus reaches a card that is off to the side, and the fallbacks (reduced motion, print,
// cards that already fit, cards taller than the screen). Runs serially; skips without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildFile, buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';

after(closeSharedBrowser);
const FIXTURE = fileURLToPath(new URL('./fixtures/story-reel.explainer.json', import.meta.url));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
const built = new Map();
const pageFor = (theme) => {
  if (!built.has(theme)) built.set(theme, buildFile(FIXTURE, { theme, name: `reel-${theme}` }));
  return built.get(theme);
};
const SIZES = [[1280, 900], [390, 844]];
const CARDS = 6;

const frames = (page, n = 2) => page.evaluate(async (count) => { for (let i = 0; i < count; i++) await new Promise((done) => requestAnimationFrame(done)); }, n);

// Scroll to a fraction of the first stage's own range and let two frames pass.
const atStop = (page, fraction) => page.evaluate(async (f) => {
  const stage = document.querySelector('.pa-stage');
  const r = stage.getBoundingClientRect();
  window.scrollTo({ top: r.top + window.scrollY + f * Math.max(0, r.height - window.innerHeight), behavior: 'instant' });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  // The section's own one-time rise-in (opacity, 0.5 s) starts when it first comes into view; let it finish.
  await Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => {})));
}, fraction);

// Which cards sit wholly inside the pin, and the page's own sideways overflow.
const readCards = (page) => page.evaluate(() => {
  const stage = document.querySelector('.pa-stage');
  const pin = stage.querySelector('.pa-pin').getBoundingClientRect();
  const track = stage.querySelector('[data-pa-reel]');
  const opacity = (el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  const cards = [...track.children].map((li) => {
    const r = li.getBoundingClientRect();
    return { inside: r.left >= pin.left - 1.5 && r.right <= pin.right + 1.5 && r.top >= pin.top - 1.5 && r.bottom <= pin.bottom + 1.5, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  });
  return {
    cards,
    pin: { left: pin.left, right: pin.right, top: pin.top, bottom: pin.bottom },
    p: parseFloat(getComputedStyle(stage).getPropertyValue('--p')),
    off: stage.classList.contains('pa-off'),
    pinScrollLeft: stage.querySelector('.pa-pin').scrollLeft,
    docWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    opacities: [...track.querySelectorAll('h3, p')].map(opacity),
    transform: getComputedStyle(track).transform,
  };
});

for (const [width, height] of SIZES) {
  test(`at ${width}: each card is wholly inside the pin at its own stop, every word is readable and the page never widens`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { url } = pageFor('dusk');
    const { page, problems, context } = await openPage(url, { width, height, reducedMotion: 'no-preference' });
    try {
      for (let i = 0; i < CARDS; i++) {
        await atStop(page, i / (CARDS - 1));
        const got = await readCards(page);
        assert.equal(got.off, false, 'the stage pins at this size');
        assert.ok(Math.abs(got.p - i / (CARDS - 1)) < 0.02, `p ${got.p} at card ${i}`);
        assert.ok(got.cards[i].inside, `card ${i} is inside the pin: ${JSON.stringify(got.cards[i])} in ${JSON.stringify(got.pin)}`);
        assert.ok(Math.abs(got.pin.top) <= 2, `pinned: top ${got.pin.top}`);
        assert.ok(got.opacities.length >= CARDS * 2, `${got.opacities.length} text elements`);
        assert.ok(got.opacities.every((o) => o === 1), `every word opaque at card ${i}: ${got.opacities}`);
        assert.ok(got.docWidth <= got.innerWidth, `the page is ${got.docWidth} wide in a ${got.innerWidth} window`);
        assert.equal(got.pinScrollLeft, 0);
      }
      const first = await (async () => { await atStop(page, 0); return readCards(page); })();
      assert.equal(first.cards.filter((c) => c.inside).length >= 1, true);
      assert.ok(first.cards[0].left >= first.pin.left - 1.5, 'the first card starts at the pin edge');
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });
}

test('focus on a link in an off-screen card brings that card into view and the pin never scrolls itself', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  const { page, context } = await openPage(url, { reducedMotion: 'no-preference' });
  try {
    await atStop(page, 0);
    const before = await readCards(page);
    assert.equal(before.cards[CARDS - 1].inside, false, 'the last card starts off to the side');
    await page.evaluate(() => document.querySelector('[data-pa-reel] > :last-child a').focus());
    await frames(page, 2);
    const got = await readCards(page);
    assert.ok(got.cards[CARDS - 1].inside, `the last card is inside after focus: ${JSON.stringify(got.cards[CARDS - 1])} in ${JSON.stringify(got.pin)}`);
    assert.equal(got.pinScrollLeft, 0, 'the clipped pin did not scroll sideways');
    assert.ok(got.p > 0.95, `p ${got.p}`);
  } finally { await context.close(); }
});

test('reduced motion: the cards are today\'s grid, all on screen, with no transform', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  const { page, problems, context } = await openPage(url, { reducedMotion: 'reduce' });
  try {
    const got = await page.evaluate(() => {
      const stage = document.querySelector('.pa-stage');
      const track = stage.querySelector('[data-pa-reel]');
      return {
        display: getComputedStyle(track).display,
        transform: getComputedStyle(track).transform,
        pin: getComputedStyle(stage.querySelector('.pa-pin')).position,
        cards: [...track.children].map((li) => { const r = li.getBoundingClientRect(); return [r.left, r.right]; }),
        innerWidth: window.innerWidth,
        docWidth: document.documentElement.scrollWidth,
      };
    });
    assert.equal(got.display, 'grid');
    assert.equal(got.transform, 'none');
    assert.equal(got.pin, 'static');
    assert.ok(got.cards.every(([l, r]) => l >= 0 && r <= got.innerWidth), JSON.stringify(got.cards));
    assert.ok(got.docWidth <= got.innerWidth);
    assert.deepEqual(problems, []);
  } finally { await context.close(); }
});

test('print from the middle of the stage: today\'s grid, no transform, the first card on the page', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  const { page, context } = await openPage(url, { reducedMotion: 'no-preference' });
  try {
    await atStop(page, 0.5);
    await page.emulateMedia({ media: 'print' });
    await frames(page, 2);
    const got = await readCards(page);
    assert.equal(got.transform, 'none');
    assert.ok(got.cards[0].left >= 0, `first card left ${got.cards[0].left}`);
    assert.ok(got.cards.every((c) => c.right <= got.innerWidth + 1), JSON.stringify(got.cards));
  } finally { await context.close(); }
});

test('three short cards in a very wide window: the cards are wide, so the reel still pins and travels, with every card whole at its stop', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const spec = {
    title: 'Three', layout: 'story', theme: 'dusk',
    sections: [{ type: 'cards', title: 'Three short cards', id: 'few', items: ['One', 'Two', 'Three'].map((title) => ({ title, text: `${title} is short.` })), scroll: { moment: 'reel' } }],
  };
  const { url } = buildSpec(spec, { name: 'reel-few' });
  const { page, context } = await openPage(url, { width: 1800, height: 900, reducedMotion: 'no-preference' });
  try {
    await frames(page, 2);
    // a card is up to 32rem wide and the page column is 76rem, so three cards never fit side by side: the reel travels
    for (const [i, f] of [[0, 0], [1, 0.5], [2, 1]]) {
      await atStop(page, f);
      const wide = await readCards(page);
      assert.equal(wide.off, false, 'the reel is pinned');
      assert.ok(wide.cards[i].inside, `card ${i} is whole at stop ${f}: ${JSON.stringify(wide.cards[i])} in ${JSON.stringify(wide.pin)}`);    }
    // and back: narrow the window and the same stage pins again
    await page.setViewportSize({ width: 600, height: 900 });
    await page.waitForFunction(() => !document.querySelector('.pa-stage').classList.contains('pa-off'), null, { timeout: 5000 });
    await atStop(page, 1);
    const narrow = await readCards(page);
    assert.ok(narrow.cards[2].inside, `the last card is inside at the end: ${JSON.stringify(narrow.cards[2])} in ${JSON.stringify(narrow.pin)}`);
  } finally { await context.close(); }
});

test('cards taller than a short phone: the stage unpins and the last card scrolls into view', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const long = 'Each of these cards carries a sentence long enough to wrap onto many lines on a narrow screen, so one of them is taller than the window. '.repeat(3);
  const spec = {
    title: 'Long cards', layout: 'story', theme: 'dusk',
    sections: [{ type: 'cards', title: 'Four long cards', id: 'long', items: Array.from({ length: 4 }, (_, i) => ({ title: `Card ${i + 1}`, text: long })), scroll: { moment: 'reel' } }],
  };
  const { url } = buildSpec(spec, { name: 'reel-long' });
  const { page, context } = await openPage(url, { width: 390, height: 360, reducedMotion: 'no-preference' });
  try {
    const got = await page.evaluate(async () => {
      const stage = document.querySelector('.pa-stage');
      const last = stage.querySelector('[data-pa-reel] > :last-child');
      last.scrollIntoView({ block: 'end', behavior: 'instant' });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const r = last.getBoundingClientRect();
      return { off: stage.classList.contains('pa-off'), left: r.left, right: r.right, bottom: r.bottom, innerWidth: window.innerWidth, innerHeight: window.innerHeight, pinPosition: getComputedStyle(stage.querySelector('.pa-pin')).position };
    });
    assert.equal(got.off, true, 'the engine took it out of the pin');
    assert.equal(got.pinPosition, 'static');
    assert.ok(got.left >= 0 && got.right <= got.innerWidth, `the card is on screen sideways: ${got.left}..${got.right} of ${got.innerWidth}`);
  } finally { await context.close(); }
});

test('a deep link to the section puts its heading and first card on screen', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  for (const [width, height] of SIZES) {
    const { page, context } = await openPage(`${url}#checks`, { width, height, reducedMotion: 'no-preference' });
    try {
      await frames(page, 2);
      const got = await page.evaluate(() => {
        const sec = document.getElementById('checks');
        const rect = (el) => el.getBoundingClientRect();
        const heading = rect(sec.querySelector('.sec-title'));
        const first = rect(sec.querySelector('[data-pa-reel] > li'));
        return { headingTop: heading.top, headingBottom: heading.bottom, firstLeft: first.left, firstRight: first.right, innerWidth: window.innerWidth, innerHeight: window.innerHeight };
      });
      assert.ok(got.headingTop >= 0 && got.headingBottom <= got.innerHeight, `${width}: heading ${got.headingTop}..${got.headingBottom}`);
      assert.ok(got.firstLeft >= 0 && got.firstRight <= got.innerWidth, `${width}: first card ${got.firstLeft}..${got.firstRight}`);
    } finally { await context.close(); }
  }
});

test('check.mjs is ok with one stage on the reel page', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(fileURLToPath(pathToFileURL(pageFor('dusk').file)));
  assert.deepEqual(result.problems, []);
  assert.equal(result.status, 'ok');
  assert.equal(result.stages, 1);
});

// The Simple English toggle swaps a hidden twin of the body in. The twin's track was not shown when story.js measured, so
// its travel must not depend on that: the last card of the twin has to come whole into view too, and a path twin has to
// draw itself once it shows.
test('Simple English twin: after the toggle the shown reel still reaches its last card, and a path twin is built', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const card = (title) => ({ title, text: `${title} says something.` });
  const spec = {
    title: 'Twins', layout: 'story', theme: 'dusk',
    sections: [
      { type: 'steps', title: 'Four steps', id: 'steps', items: ['A', 'B', 'C', 'D'].map((title) => ({ title, text: `${title} happens.` })), simple: { items: ['Uno', 'Dos', 'Tres', 'Cuatro'].map((title) => ({ title, text: `${title} pasa.` })) }, scroll: { moment: 'path' } },
    ],
  };
  const reelSpec = {
    title: 'Twins', layout: 'story', theme: 'dusk',
    sections: [{ type: 'cards', title: 'Six cards', id: 'six', items: ['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map(card), simple: { items: ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis'].map(card) }, scroll: { moment: 'reel' } }],
  };
  const reel = buildSpec(reelSpec, { name: 'reel-twin' });
  const { page, context } = await openPage(reel.url, { reducedMotion: 'no-preference' });
  try {
    await page.click('[data-simple-toggle]');
    await frames(page, 3);
    await atStop(page, 1);
    const got = await page.evaluate(() => {
      const track = [...document.querySelectorAll('[data-pa-reel]')].find((t) => t.getClientRects().length > 0);
      const pin = track.closest('.pa-pin').getBoundingClientRect();
      const last = track.lastElementChild.getBoundingClientRect();
      return { shown: track.closest('[data-text]').dataset.text, title: track.lastElementChild.querySelector('h3').textContent, left: last.left, right: last.right, pinLeft: pin.left, pinRight: pin.right, off: document.querySelector('.pa-stage').classList.contains('pa-off') };
    });
    assert.equal(got.shown, 'simple');
    assert.equal(got.off, false);
    assert.ok(got.left >= got.pinLeft - 1.5 && got.right <= got.pinRight + 1.5, `the last simple card is whole at the end: ${got.left}..${got.right} in ${got.pinLeft}..${got.pinRight}`);
  } finally { await context.close(); }

  const path = buildSpec(spec, { name: 'path-twin' });
  const second = await openPage(path.url, { reducedMotion: 'no-preference' });
  try {
    await second.page.click('[data-simple-toggle]');
    await frames(second.page, 3);
    const got = await second.page.evaluate(() => {
      const wrap = [...document.querySelectorAll('.st-trail')].find((w) => w.getClientRects().length > 0);
      const ink = wrap.querySelector('.st-ink');
      return { ready: wrap.classList.contains('st-ready'), d: ink.getAttribute('d').length, ks: [...wrap.querySelectorAll('li')].map((li) => li.style.getPropertyValue('--k')) };
    });
    assert.equal(got.ready, true);
    assert.deepEqual(got.ks, ['0', ...got.ks.slice(1)]);
    assert.ok(got.ks.slice(1).every((k, i) => Number(k) > Number(got.ks[i])), `the twin's --k values rise: ${got.ks}`);
  } finally { await second.context.close(); }
});

// The engine judges a pinned stage on the reel's own height and an unpinned one on the grid's, so on a short wide window the
// two answers can differ. refresh() must settle: the same answer every time, and a pinned reel must not be cut off.
test('a short wide window gives the same pin answer on every refresh, and a pinned reel is not cut off', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const text = 'Each card carries a sentence of about this length, long enough to take a few lines.';
  const spec = {
    title: 'Short', layout: 'story', theme: 'dusk',
    sections: [{ type: 'cards', title: 'Four cards', id: 'four', items: ['One', 'Two', 'Three', 'Four'].map((title) => ({ title, text })), scroll: { moment: 'reel' } }],
  };
  const { url } = buildSpec(spec, { name: 'reel-short' });
  for (const [width, height] of [[844, 390], [844, 460], [1024, 520], [700, 420], [700, 330], [844, 300], [1280, 360], [390, 400]]) {
    const { page, context } = await openPage(url, { width, height, reducedMotion: 'no-preference' });
    try {
      const answers = [];
      for (let i = 0; i < 5; i++) {
        answers.push(await page.evaluate(async () => {
          window.PAStory.stage.refresh();
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
          const stage = document.querySelector('.pa-stage');
          const pin = stage.querySelector('.pa-pin');
          return { off: stage.classList.contains('pa-off'), cut: pin.scrollHeight > pin.clientHeight + 1 };
        }));
      }
      assert.ok(answers.every((a) => a.off === answers[0].off), `${width}x${height}: pa-off flips between refreshes: ${JSON.stringify(answers)}`);
      if (!answers[0].off) assert.ok(answers.every((a) => !a.cut), `${width}x${height}: pinned but cut off`);
    } finally { await context.close(); }
  }
});

// The picture: on a desktop the cards are tall and wide enough to use the stage, with the number at the top and the title and
// text at the bottom; on a phone one card nearly fills the width and the next one peeks in.
const cardGeometry = (page) => page.evaluate(() => {
  const stage = document.querySelector('.pa-stage');
  const pin = stage.querySelector('.pa-pin').getBoundingClientRect();
  const cards = [...stage.querySelectorAll('[data-pa-reel] > li')];
  const rect = (el) => el.getBoundingClientRect();
  const first = cards[0];
  return {
    pin: { left: pin.left, right: pin.right, top: pin.top, bottom: pin.bottom, height: pin.height },
    cards: cards.map((li) => {
      const r = rect(li);
      const text = [...li.querySelectorAll('h3, p')].map(rect);
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, textBottom: Math.max(...text.map((x) => x.bottom)), headTop: Math.min(...text.map((x) => x.top)) };
    }),
    numeral: parseFloat(getComputedStyle(first, '::before').fontSize),
    title: parseFloat(getComputedStyle(first.querySelector('h3')).fontSize),
    body: parseFloat(getComputedStyle(document.body).fontSize),
  };
});

test('desktop: tall wide cards use the stage, numeral on top, title and text at the bottom', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  for (const [width, height] of [[1280, 900], [1440, 900]]) {
    const { page, context } = await openPage(url, { width, height, reducedMotion: 'no-preference' });
    try {
      await atStop(page, 0);
      const g = await cardGeometry(page);
      const card = g.cards[0];
      const h = card.bottom - card.top;
      assert.ok(h >= height * 0.5 && h <= height * 0.7, `${width}: a card is ${Math.round((h / height) * 100)}svh tall`);
      assert.ok(card.right - card.left >= 420, `${width}: a card is ${card.right - card.left}px wide`);
      assert.ok(g.numeral >= 48, `${width}: the numeral is ${g.numeral}px`);
      assert.ok(g.title >= 28, `${width}: the title is ${g.title}px`);
      for (const c of g.cards) {
        assert.ok(c.bottom - c.textBottom <= 40, `${width}: text sits at the bottom of its card (${c.bottom - c.textBottom}px below it)`);
        assert.ok(c.headTop - c.top >= g.numeral, `${width}: the numeral has room above the title`);
      }
    } finally { await context.close(); }
  }
});

test('phone: one card nearly fills the width and the next one peeks in', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { url } = pageFor('dusk');
  const { page, context } = await openPage(url, { width: 390, height: 844, reducedMotion: 'no-preference' });
  try {
    await atStop(page, 0);
    const g = await cardGeometry(page);
    const [a, b] = g.cards;
    const view = g.pin.right - g.pin.left;
    assert.ok(a.right - a.left >= view * 0.8, `the card is ${a.right - a.left}px of a ${view}px view`);
    const peek = g.pin.right - b.left;
    assert.ok(peek >= 16 && peek <= 64, `the next card peeks ${peek}px`);
    assert.ok(a.bottom - a.top >= 844 * 0.5, `the card is ${Math.round(((a.bottom - a.top) / 844) * 100)}svh tall`);
  } finally { await context.close(); }
});
