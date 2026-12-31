// Moment "story", the places where the diagram is not on a beat: print, Save as HTML, the rest of a pinned stage (641 to 719px
// is the phone opening view of make-diagram, a crop), the Present overlay, and an older make-diagram beside this make-explainer.
// Runs serially; skips without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { buildSpec, haveBrowser, openPage as openRaw, closeSharedBrowser } from './helpers/browser.mjs';

after(closeSharedBrowser);
const SPEC = JSON.parse(fs.readFileSync(fileURLToPath(new URL('./fixtures/story-diagram.explainer.json', import.meta.url)), 'utf8'));
// The same page with a diagram in the older steps[] form, whose beats reveal and hide instead of dimming.
const STEPS_SPEC = {
  ...SPEC,
  sections: SPEC.sections.map((s) => (s.type !== 'diagram' ? s : {
    ...s,
    diagram: {
      title: 'Checkout', type: 'architecture', direction: 'right',
      nodes: [{ id: 'web', label: 'Web app' }, { id: 'api', label: 'Checkout API' }, { id: 'db', label: 'Orders DB' }, { id: 'pay', label: 'Payments' }],
      edges: [{ from: 'web', to: 'api' }, { from: 'api', to: 'db' }, { from: 'api', to: 'pay' }],
      steps: [{ title: 'The browser calls', show: ['web', 'api'] }, { title: 'The API writes', show: ['db'] }, { title: 'The API charges', show: ['pay'] }],
    },
  })),
};
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
let built;
const story = () => (built ??= buildSpec(SPEC, { name: 'story-rest' }));
/** The built page with `edit` applied to its source, written beside it. */
function variant(name, edit) {
  const html = edit(story().html);
  assert.notEqual(html, story().html, `the ${name} variant changed the page`);
  const file = path.join(path.dirname(story().file), `${name}.html`);
  fs.writeFileSync(file, html);
  return pathToFileURL(file).href;
}
const WHOLE = '-16 -16 2216 327'; // the fixture's canvas, 2184 x 295, with the fit's margin of 16
const BEATS = 6;
const REST_AT = 0.9;
const expectedBeat = (p) => Math.min(BEATS - 1, Math.floor(Math.min(1, p / REST_AT) * BEATS));
const MOTION = { width: 1280, height: 800, reducedMotion: 'no-preference' };

const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const atStop = async (page, fraction) => {
  await page.evaluate((f) => {
    const stage = document.querySelector('.st-story');
    const r = stage.getBoundingClientRect();
    window.scrollTo({ top: r.top + window.scrollY + f * Math.max(0, r.height - window.innerHeight), behavior: 'instant' });
  }, fraction);
  await frames(page);
  await page.waitForTimeout(80);
};
/** What the diagram's inline stage shows. Runs in the page. */
const diagramState = () => {
  const stage = document.querySelector('[data-dg-stage]');
  const svg = stage.querySelector('svg');
  const has = (cls) => svg.querySelectorAll(`.${cls}`).length;
  return {
    viewBox: svg.getAttribute('viewBox'),
    presenting: stage.classList.contains('pa-presenting'),
    dim: has('pa-dim'), hidden: has('pa-hidden'), hl: has('pa-hl'), active: has('pa-active'), dot: has('pa-dot-on'),
    off: document.querySelector('.st-story').classList.contains('pa-off'),
    armed: document.documentElement.classList.contains('pa-scroll'),
    on: [...document.querySelectorAll('.st-captions > li')].map((li, i) => (li.classList.contains('is-on') ? i : -1)).filter((i) => i >= 0),
    shown: [...document.querySelectorAll('.st-captions > li')].map((li, i) => (li.getBoundingClientRect().height > 8 ? i : -1)).filter((i) => i >= 0),
    p: window.PAScroll.progressOf(document.querySelector('.st-story')),
  };
};
const read = (page) => page.evaluate(diagramState);
const PLAIN = { presenting: false, dim: 0, hidden: 0, hl: 0, active: 0, dot: 0 };
const marks = ({ presenting, dim, hidden, hl, active, dot }) => ({ presenting, dim, hidden, hl, active, dot });
/** True when the viewBox holds the whole canvas, however the stage is shaped. */
const holdsAll = (viewBox) => {
  const [x, y, w, h] = viewBox.split(' ').map(Number);
  return x <= 0 && y <= 0 && x + w >= 2184 && y + h >= 295;
};
/** The whole drawing with the fit's own margin, give or take the part of a pixel a fit to a measured box leaves (it differs by platform). */
const isWhole = (viewBox) => {
  const want = WHOLE.split(' ').map(Number);
  return viewBox.split(' ').map(Number).every((v, i) => Math.abs(v - want[i]) <= 0.5);
};
const settledWhole = (page) => page.waitForFunction(() => {
  const [x, y, w, h] = document.querySelector('[data-dg-stage] svg').getAttribute('viewBox').split(' ').map(Number);
  return x <= 0 && y <= 0 && x + w >= 2184 && y + h >= 295 && w <= 2217;
}, null, { timeout: 4000 });

/** Waits for a viewBox that holds the whole canvas, in a stage of any shape (settledWhole wants the fit's own width). */
const wholeDrawing = (page) => page.waitForFunction(() => {
  const [x, y, w, h] = document.querySelector('[data-dg-stage] svg').getAttribute('viewBox').split(' ').map(Number);
  return x <= 0 && y <= 0 && x + w >= 2184 && y + h >= 295;
}, null, { timeout: 4000 });

async function open(url, options = MOTION) {
  const opened = await openRaw(url, options);
  return opened;
}

// ---- print ----------------------------------------------------------------------------------------------------------------
test('beforeprint gives the whole diagram at once, with no beat on it, and afterprint gives the beat back', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context, problems } = await open(story().url);
  try {
    await atStop(page, 0.54);
    await page.waitForTimeout(900);
    assert.equal((await read(page)).presenting, true, 'the story is on a beat');
    // read in the same task as the event: a print snapshot waits for no animation frame
    const got = await page.evaluate(`window.dispatchEvent(new Event('beforeprint')); (${diagramState})()`);
    assert.equal(got.viewBox, WHOLE);
    assert.deepEqual(marks(got), PLAIN);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await page.waitForTimeout(150);
    const back = await read(page);
    assert.equal(back.presenting, true, 'the story picks up its beat again');
    assert.deepEqual(back.on, [expectedBeat(back.p)]);
    assert.ok(back.dim > 0);
    assert.deepEqual(problems, []);
  } finally { await context.close(); }
});

test('real printing (page.pdf) sees the whole diagram', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(story().url);
  try {
    await atStop(page, 0.54);
    await page.waitForTimeout(900);
    // added after the page's own listeners, so it runs after them; a source string, as the page's CSP allows no eval of its own
    await page.evaluate(`window.addEventListener('beforeprint', () => { window.__print = (${diagramState})(); })`);
    await page.pdf();
    const got = await page.evaluate(() => window.__print);
    assert.ok(got, 'beforeprint fired');
    assert.equal(got.viewBox, WHOLE);
    assert.deepEqual(marks(got), PLAIN);
  } finally { await context.close(); }
});

test('emulated print media shows the whole diagram on every beat, and the story comes back with the screen', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(story().url);
  try {
    for (const f of [0, 0.22, 0.54, 0.83]) {
      await atStop(page, f);
      await page.emulateMedia({ media: 'print' });
      await frames(page);
      await page.waitForTimeout(150);
      const got = await read(page);
      assert.ok(isWhole(got.viewBox), `at ${f}: ${got.viewBox}`);
      assert.deepEqual(marks(got), PLAIN, `at ${f}`);
      await page.emulateMedia({ media: 'screen' });
      await frames(page);
      await page.waitForTimeout(150);
      const back = await read(page);
      assert.equal(back.presenting, true, `the story is back at ${f}`);
      assert.deepEqual(back.on, [expectedBeat(back.p)]);
    }
  } finally { await context.close(); }
});

test('a step diagram prints with nothing hidden', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(buildSpec(STEPS_SPEC, { name: 'story-steps' }).url);
  try {
    await atStop(page, 0.1);
    assert.ok((await read(page)).hidden > 0, 'the first step hides what it has not revealed');
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    assert.deepEqual(marks(await read(page)), PLAIN);
  } finally { await context.close(); }
});

// The fixture's figure is wide enough on a phone for its opening view to be the whole drawing. A small stage makes the two
// differ, as a diagram too big for its width floor would.
const smallStage = () => variant('small-phone-stage', (html) => html.replace('</head>', '<style>@media (max-width: 500px) { .dg-slot > .dg-stage { width: 300px !important; height: 300px !important; aspect-ratio: auto !important; } }</style></head>'));
const PHONE = { width: 390, height: 844, reducedMotion: 'no-preference' };

test('an unpinned story stage prints the whole diagram and then has its opening view back', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(smallStage(), PHONE);
  try {
    await page.waitForTimeout(500);
    const opening = (await read(page)).viewBox;
    assert.equal(holdsAll(opening), false, `the opening view is a part of the drawing: ${opening}`);
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    assert.equal((await read(page)).viewBox, WHOLE);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await page.waitForFunction((v) => document.querySelector('[data-dg-stage] svg').getAttribute('viewBox') === v, opening, { timeout: 4000 });
  } finally { await context.close(); }
});

// ---- Save as HTML -----------------------------------------------------------------------------------------------------
test('Save as HTML on a story beat saves the diagram as it was built', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const plan = { ...SPEC, preset: 'plan', key: 'story-save', sections: [...SPEC.sections, { type: 'question', id: 'q-one', title: 'One question', text: 'Is this right?' }, { type: 'verdict', id: 'v-one', title: 'Verdict' }] };
  const page1 = buildSpec(plan, { name: 'plan-story-diagram' });
  const { page, context } = await open(page1.url);
  try {
    await atStop(page, 0.54);
    await page.waitForTimeout(900);
    assert.equal((await read(page)).presenting, true, 'saved while the story is on a beat');
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-plan-save-html]').click()]);
    const saved = fs.readFileSync(await download.path(), 'utf8');
    const [builtStage, savedStage] = await page.evaluate((sources) => sources.map((html) => new DOMParser().parseFromString(html, 'text/html').querySelector('.st-story [data-dg-stage]').outerHTML), [page1.html, saved]);
    assert.equal(savedStage, builtStage, 'no beat view, no dimming, no dot, nothing the viewer added');
    assert.equal((await read(page)).presenting, true, 'and the open page still shows its beat');
  } finally { await context.close(); }
});

// ---- the rest of a pinned stage ---------------------------------------------------------------------------------------
const NARROW = { width: 680, height: 800, reducedMotion: 'no-preference' };

test('at 680px the pinned stage rests on the whole diagram, and stays there without gliding again', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(story().url, NARROW);
  try {
    await atStop(page, 0.5);
    await atStop(page, 0.95);
    assert.equal((await read(page)).off, false, 'the stage is pinned at 680px');
    await settledWhole(page);
    await page.waitForTimeout(500); // the glide has landed
    await page.evaluate(() => {
      window.__moves = 0;
      new MutationObserver((m) => { window.__moves += m.length; }).observe(document.querySelector('[data-dg-stage] svg'), { attributes: true, attributeFilter: ['viewBox'] });
    });
    for (const f of [0.97, 1, 0.93]) await atStop(page, f);
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.__moves), 0, 'scrolling inside the rest does not move the camera');
  } finally { await context.close(); }
});

test('at 680px a page that loads at the end of the stage rests on the whole diagram', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  // scrolls to the end of the stage between story.js and diagram.js, as a restored scroll position does
  const init = () => {
    let handle;
    Object.defineProperty(window, 'PAStory', {
      configurable: true,
      get: () => handle,
      set: (value) => {
        handle = value;
        const stage = document.querySelector('.st-story');
        window.scrollTo({ top: stage.getBoundingClientRect().bottom + window.scrollY - window.innerHeight, behavior: 'instant' });
      },
    });
  };
  const { page, context } = await open(story().url, { ...NARROW, init });
  try {
    await page.waitForTimeout(500);
    const got = await read(page);
    assert.equal(got.off, false);
    assert.ok(got.p >= REST_AT, `loaded in the rest, p ${got.p}`);
    assert.ok(holdsAll(got.viewBox), `the whole drawing: ${got.viewBox}`);
  } finally { await context.close(); }
});

test('at 680px closing Present in the rest goes back to the whole diagram', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(story().url, NARROW);
  try {
    await atStop(page, 0.95);
    await page.waitForTimeout(500);
    await page.locator('[data-dg-present]').click();
    await page.waitForFunction(() => document.querySelector('dialog.dg-overlay').open);
    await page.locator('[data-dg-close]').click();
    await page.waitForFunction(() => !document.querySelector('dialog.dg-overlay').open);
    await page.waitForTimeout(600);
    const got = await read(page);
    assert.ok(got.p >= REST_AT, `still in the rest, p ${got.p}`);
    assert.ok(holdsAll(got.viewBox), `the whole drawing: ${got.viewBox}`);
  } finally { await context.close(); }
});

test('a stage that stops being pinned while it rests goes back to the opening view', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const url = smallStage();
  const fresh = await open(url, PHONE);
  await fresh.page.waitForTimeout(500);
  const opening = (await read(fresh.page)).viewBox;
  await fresh.context.close();
  assert.equal(holdsAll(opening), false, `the opening view is a part of the drawing: ${opening}`);
  const { page, context } = await open(url, NARROW);
  try {
    await atStop(page, 0.95);
    await settledWhole(page);
    await page.setViewportSize(PHONE);
    await page.waitForFunction(() => document.querySelector('.st-story').classList.contains('pa-off'));
    await page.waitForFunction((v) => document.querySelector('[data-dg-stage] svg').getAttribute('viewBox') === v, opening, { timeout: 4000 });
  } finally { await context.close(); }
});

// ---- Present ----------------------------------------------------------------------------------------------------------
test('Present on a pinned stage fills the overlay', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(story().url);
  try {
    await atStop(page, 0.5);
    await page.locator('[data-dg-present]').click();
    await page.waitForFunction(() => document.querySelector('dialog.dg-overlay').open);
    const got = await page.evaluate(() => {
      const body = document.querySelector('.dg-overlay [data-dg-body]');
      return { body: body.getBoundingClientRect().height, stage: body.querySelector('[data-dg-stage]').getBoundingClientRect().height };
    });
    assert.ok(Math.abs(got.body - got.stage) <= 1, `the canvas is ${got.stage}px in a ${got.body}px body`);
  } finally { await context.close(); }
});

/** Present is open; the engine's resize pass (one animation frame after the resize) has run when this returns. */
const resizeTo = async (page, height) => {
  await page.setViewportSize({ width: MOTION.width, height });
  await page.waitForFunction((h) => window.innerHeight === h, height);
  await frames(page);
  await frames(page);
};
const openPresent = async (page) => {
  await page.locator('[data-dg-present]').click();
  await page.waitForFunction(() => document.querySelector('dialog.dg-overlay').open);
};
const closePresent = async (page) => {
  await page.locator('[data-dg-close]').click();
  await page.waitForFunction(() => !document.querySelector('dialog.dg-overlay').open);
  await frames(page);
};

test('a window made shorter while Present is open leaves the reader where the same resize does without Present', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const plain = await open(story().url, { ...MOTION, height: 1100 });
  await atStop(plain.page, 0.5);
  await resizeTo(plain.page, 700);
  const expected = await read(plain.page);
  await plain.context.close();
  assert.ok(expected.off === false && expected.p > 0 && expected.p < 1, `mid-stage without Present, p ${expected.p}`);
  const { page, context } = await open(story().url, { ...MOTION, height: 1100 });
  try {
    await atStop(page, 0.5);
    await openPresent(page);
    await resizeTo(page, 700);
    assert.equal((await read(page)).off, false, 'the empty slot does not push the stage out of the pin');
    await closePresent(page);
    const got = await read(page);
    assert.equal(got.off, false);
    assert.ok(Math.abs(got.p - expected.p) < 0.01, `p ${got.p}, without Present ${expected.p}`);
    assert.deepEqual(got.on, [expectedBeat(got.p)], 'the scroll runs the story');
  } finally { await context.close(); }
});

const SHORT = 420; // a window this stage does not fit in, so the engine lays it out as a plain block
/** Runs in the page: the stage is out of the pin, or everything in it fits. */
const nothingClipped = () => {
  const stage = document.querySelector('.st-story');
  const pin = stage.querySelector('.pa-pin');
  return stage.classList.contains('pa-off') || pin.scrollHeight <= pin.clientHeight + 1;
};

test('a window made taller while Present is open pins the stage that did not fit before', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(story().url, { ...MOTION, height: SHORT });
  try {
    assert.equal((await read(page)).off, true, 'too tall for the short window');
    await openPresent(page);
    await resizeTo(page, 800);
    assert.equal((await read(page)).off, false, 'pinned already behind the overlay');
    await closePresent(page);
    assert.equal((await read(page)).off, false);
  } finally { await context.close(); }
});

test('Present closed in print media does not pin a stage that is too tall for the window', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(story().url, { ...MOTION, height: SHORT });
  try {
    assert.equal((await read(page)).off, true);
    await openPresent(page);
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => document.querySelector('[data-dg-close]').click());
    await page.emulateMedia({ media: 'screen' });
    await frames(page);
    assert.equal(await page.evaluate(nothingClipped), true);
  } finally { await context.close(); }
});

test('Present closed while print is still on prints the whole diagram, and the beat comes back after it', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(story().url);
  try {
    await atStop(page, 0.5);
    await openPresent(page);
    const got = await page.evaluate(`
      window.dispatchEvent(new Event('beforeprint'));
      document.querySelector('[data-dg-close]').click();
      (${diagramState})()`);
    assert.equal(got.viewBox, WHOLE);
    assert.deepEqual(marks(got), PLAIN);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await frames(page);
    const back = await read(page);
    assert.equal(back.presenting, true);
    assert.deepEqual(back.on, [expectedBeat(back.p)]);
  } finally { await context.close(); }
});

// The print media's change event comes with a drawn frame, so on a slow machine it can be ahead of afterprint.
for (const [when, drawn] of [['', false], [', with the media change ahead of afterprint', true]]) {
  test(`print events that end before the print media does: the beat is right once the screen is back${when}`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    // a long tail and no anchoring: the page keeps its scroll offset through print, so no scroll puts the beat right by chance
    const url = variant('still-page', (html) => html.replace('</head>', '<style>html { overflow-anchor: none; } body { padding-bottom: 6000px; }</style></head>'));
    const { page, context } = await open(url);
    try {
      await atStop(page, 0.5);
      const before = await read(page);
      await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
      await page.emulateMedia({ media: 'print' });
      if (drawn) await frames(page);
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
      await frames(page);
      assert.ok(holdsAll((await read(page)).viewBox), 'still the whole diagram while the media is print');
      await page.emulateMedia({ media: 'screen' });
      await frames(page);
      const got = await read(page);
      assert.equal(got.presenting, true);
      assert.equal(got.p, before.p, 'the page did not move');
      assert.deepEqual(got.on, before.on);
    } finally { await context.close(); }
  });
}

test('a browser that cannot report the media change ends print at afterprint', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  // Safari before 14: a media query list with addListener only
  const { page, context } = await open(story().url, { ...MOTION, init: () => { delete MediaQueryList.prototype.addEventListener; Object.defineProperty(MediaQueryList.prototype, 'addEventListener', { value: undefined }); } });
  try {
    await atStop(page, 0.5);
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    await page.emulateMedia({ media: 'print' });
    await frames(page);
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await page.emulateMedia({ media: 'screen' });
    await atStop(page, 0.3);
    const got = await read(page);
    assert.equal(got.presenting, true);
    assert.deepEqual(got.on, [expectedBeat(got.p)]);
  } finally { await context.close(); }
});

test('a viewer whose reset throws still lets Present close at the first press', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const url = variant('throwing-reset-present', (html) => html.replace('closeSelection(null, false); }, reset: reset,', 'closeSelection(null, false); }, reset: function () { throw new Error("boom"); },'));
  const { page, context, problems } = await open(url);
  try {
    await atStop(page, 0.5);
    await openPresent(page);
    await page.evaluate(() => document.querySelector('[data-dg-close]').click());
    await frames(page);
    assert.equal(await page.evaluate(() => document.querySelector('dialog.dg-overlay').open), false);
    const got = await read(page);
    assert.deepEqual(got.on, [expectedBeat(got.p)], 'the story still follows the scroll');
    assert.deepEqual(problems, []);
  } finally { await context.close(); }
});

test('Present opened while print is on and closed after it: the story follows the scroll again', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await open(story().url);
  try {
    await atStop(page, 0.5);
    await page.evaluate(() => {
      window.dispatchEvent(new Event('beforeprint'));
      document.querySelector('[data-dg-present]').click();
      window.dispatchEvent(new Event('afterprint'));
      document.querySelector('[data-dg-close]').click();
    });
    await atStop(page, 0.22);
    const got = await read(page);
    assert.equal(got.presenting, true);
    assert.deepEqual(got.on, [expectedBeat(got.p)]);
  } finally { await context.close(); }
});

test('a viewer that throws in print leaves the page armed with every caption, and no error', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const url = variant('throwing-print', (html) => html.replace('fitNow: camera.fitNow, ', 'fitNow: function (any) { if (any) throw new Error("boom"); camera.fitNow(); }, '));
  const { page, context, problems } = await open(url);
  try {
    await atStop(page, 0.5);
    await page.evaluate(() => { window.dispatchEvent(new Event('beforeprint')); window.dispatchEvent(new Event('afterprint')); });
    await atStop(page, 0.22);
    const got = await read(page);
    assert.equal(got.armed, true);
    assert.deepEqual(got.shown, [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(problems, []);
  } finally { await context.close(); }
});

test('a viewer that throws when only the media turns to print leaves nothing clipped on the screen', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  // at this height one caption fits under the diagram, all six do not
  const url = variant('throwing-print-media', (html) => html.replace('fitNow: camera.fitNow, ', 'fitNow: function (any) { if (any) throw new Error("boom"); camera.fitNow(); }, '));
  const { page, context, problems } = await open(url, { ...MOTION, height: 620 });
  try {
    assert.equal((await read(page)).off, false, 'one beat at a time fits');
    await page.emulateMedia({ media: 'print' });
    await frames(page);
    await page.emulateMedia({ media: 'screen' });
    await frames(page);
    const got = await read(page);
    assert.equal(got.armed, true);
    assert.deepEqual(got.on, [0, 1, 2, 3, 4, 5]);
    assert.equal(got.off, true, 'all six captions do not fit, so the stage is out of the pin');
    assert.deepEqual(problems, []);
  } finally { await context.close(); }
});

test('a viewer whose reset throws in print raises no error on the page', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const url = variant('throwing-reset', (html) => html.replace('fitNow: camera.fitNow, ', 'fitNow: function (any) { if (any) { this.reset = function () { throw new Error("boom"); }; throw new Error("boom"); } camera.fitNow(); }, '));
  const { page, context, problems } = await open(url);
  try {
    await atStop(page, 0.5);
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
    assert.deepEqual((await read(page)).on, [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(problems, []);
  } finally { await context.close(); }
});

// ---- an older make-diagram (2.8.0: a controller with no setProgress and no fitNow) ------------------------------------------
const older = () => variant('older-diagram', (html) => html.replace('setProgress: story.setProgress, ', '').replace('fitNow: camera.fitNow, ', ''));

for (const [width, height] of [[1280, 800], [680, 800]]) {
  test(`with an older make-diagram at ${width}px the stage stays pinned on the whole diagram and the captions follow the scroll`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context, problems } = await open(older(), { width, height, reducedMotion: 'no-preference' });
    try {
      for (const f of [0, 0.22, 0.52, 0.95, 0.38]) {
        await atStop(page, f);
        await wholeDrawing(page); // the glide has no fixed end on a slow machine
        const got = await read(page);
        assert.equal(got.armed, true, `the page is still armed at ${f}`);
        assert.equal(got.off, false, `the stage is still pinned at ${f}`);
        assert.equal(got.presenting, false, 'the story does not run');
        assert.deepEqual(got.shown, [expectedBeat(got.p)], `the caption of the beat at ${f}`);
        assert.ok(holdsAll(got.viewBox), `the whole drawing at ${f}: ${got.viewBox}`);
      }
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });
}

const THROWS = {
  'from the start': 'setProgress: function () { throw new Error("boom"); }, ',
  'on a later scroll': 'setProgress: function (t) { if (t > 0.3) throw new Error("boom"); story.setProgress(t); }, ',
};
for (const [when, broken] of Object.entries(THROWS)) {
  test(`a viewer that throws ${when} leaves nothing subscribed: the page stays armed and every caption shows`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const url = variant(`throwing-diagram-${when.split(' ').join('-')}`, (html) => html.replace('setProgress: story.setProgress, ', broken));
    const { page, context, problems } = await open(url);
    try {
      for (const f of [0.52, 0.22, 0.95]) {
        await atStop(page, f);
        const got = await read(page);
        assert.equal(got.armed, true, `the page is still armed at ${f}`);
        assert.deepEqual(got.shown, [0, 1, 2, 3, 4, 5], `every beat shows at ${f}`);
      }
      await page.waitForTimeout(500);
      const after = await read(page);
      assert.deepEqual(marks(after), PLAIN, 'the diagram is left as the ordinary figure, on no beat');
      // nothing listens for print any more either: the event moves no camera
      assert.equal((await page.evaluate(`window.dispatchEvent(new Event('beforeprint')); (${diagramState})()`)).viewBox, after.viewBox);
      assert.deepEqual(problems, []);
    } finally { await context.close(); }
  });
}
