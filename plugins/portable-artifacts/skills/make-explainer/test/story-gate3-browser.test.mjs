// The story layout in a real browser, the third review's findings, each against all five moments (path, reel, build, story, layers):
// H1 and H4 (a page that loaded under reduced motion and is then switched to motion must end up as a page loaded with motion),
// H5 (a window that changes height must end up as a fresh load at that height), H2 (the reader's place when reduced motion goes on,
// for a stage with no steps), H13 (a saved plan copy keeps no layout leftovers) and H17 (a missed pointerup does not block keyboard
// focus). The fixtures are the repo's own story pages. Browser tests run one after another.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildFile, buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';
import { reelCardsProbe } from '../shared/scroll/probe.mjs';

after(closeSharedBrowser);

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const MOMENTS = [['path', 'story-path'], ['reel', 'story-reel'], ['build', 'story-build'], ['story', 'story-diagram'], ['layers', 'story-layers']];
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
const settle = async (page) => { await frames(page); await page.waitForTimeout(150); await frames(page); };
const toY = async (page, y) => { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y); await settle(page); };

const built = new Map();
const pageOf = (fixture) => {
  if (!built.has(fixture)) built.set(fixture, buildFile(path.join(FIXTURES, `${fixture}.explainer.json`), { name: fixture }));
  return built.get(fixture);
};

// What a reader would call the state of the page's one stage: pinned or not, which layout, how far a reel travels, how a hero title is fitted.
const snapshot = (page) => page.evaluate(() => {
  const stage = document.querySelector('.pa-stage');
  const track = [...stage.querySelectorAll('[data-pa-reel]')].find((t) => t.getClientRects().length > 0);
  const pin = stage.querySelector('.pa-pin');
  const h1 = stage.querySelector('h1');
  return {
    armed: document.documentElement.classList.contains('pa-scroll'),
    stage: [...stage.classList].filter((c) => c !== 'pa-stage' && c !== 'st-near').sort().join(' '),
    flat: stage.hasAttribute('data-pa-flat'),
    height: Math.round(stage.getBoundingClientRect().height),
    travel: track ? track.style.getPropertyValue('--reel-travel') : null,
    bleed: pin ? pin.style.getPropertyValue('--reel-bleed') : null,
    fit: h1 ? [h1.style.getPropertyValue('--fit'), h1.style.getPropertyValue('--hug'), h1.style.getPropertyValue('overflow-wrap')].join('|') : null,
  };
});

// ---- H1 and H4: reduced motion off after a page loaded under it ------------------------------------------------------------------
for (const [moment, fixture] of MOMENTS) {
  test(`H1 and H4: ${moment}: a page loaded under reduced motion and switched to motion ends as a page loaded with motion (1280 and 390, three heights)`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { url } = pageOf(fixture);
    for (const width of [1280, 390]) {
      for (const height of [900, 700, 560]) {
        const live = await openPage(url, { width, height, reducedMotion: 'reduce' });
        await settle(live.page);
        await live.page.emulateMedia({ reducedMotion: 'no-preference' });
        await settle(live.page);
        const fresh = await openPage(url, { width, height, reducedMotion: 'no-preference' });
        await settle(fresh.page);
        assert.deepEqual(await snapshot(live.page), await snapshot(fresh.page), `${moment} ${width}x${height}`);
        await live.context.close();
        await fresh.context.close();
      }
    }
  });
}

test('H1: every reel card is wholly visible at some scroll position after reduced motion is switched off (1280 and 390)', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const width of [1280, 390]) {
    const { page, context } = await openPage(pageOf('story-reel').url, { width, height: 900, reducedMotion: 'reduce' });
    await settle(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await settle(page);
    const geo = await page.evaluate(() => { const r = document.querySelector('.pa-stage').getBoundingClientRect(); return { top: r.top + window.scrollY, height: r.height, vh: window.innerHeight, cards: [...document.querySelectorAll('[data-pa-reel]')].find((x) => x.getClientRects().length > 0).children.length }; });
    const whole = new Set();
    const steps = 30;
    for (let i = 0; i <= steps; i++) {
      await toY(page, Math.round(geo.top + (i / steps) * Math.max(0, geo.height - geo.vh)));
      for (const key of await page.evaluate(reelCardsProbe)) whole.add(key);
    }
    assert.equal(whole.size, geo.cards, `${width}: ${[...whole].join(' ')} of ${geo.cards} cards were whole`);
    await context.close();
  }
});

// ---- H5: a window that changes height ----------------------------------------------------------------------------------------
for (const [moment, fixture] of MOMENTS) {
  test(`H5: ${moment}: a window that changes height ends as a fresh load at that size (1280 and 390)`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { url } = pageOf(fixture);
    for (const width of [1280, 390]) {
      const live = await openPage(url, { width, height: 900, reducedMotion: 'no-preference' });
      await settle(live.page);
      for (const height of [700, 560, 440, 380]) {
        await live.page.setViewportSize({ width, height });
        await settle(live.page);
        const fresh = await openPage(url, { width, height, reducedMotion: 'no-preference' });
        await settle(fresh.page);
        assert.deepEqual(await snapshot(live.page), await snapshot(fresh.page), `${moment} ${width}: 900 then ${height}`);
        await fresh.context.close();
      }
      await live.context.close();
    }
  });
}

// ---- H2: a stage with no steps -------------------------------------------------------------------------------------------------
// The step count is what makes the engine listen to the scroll on a path, so it is taken out; the diagram story subscribes to its
// stage and so stays fresh whatever is done here (this row passes before the fix too).
// A spacer after the last section lets the reader stand well below the stage without the end of the page clamping the scroll.
function withoutSteps(fixture) {
  const page = pageOf(fixture);
  const file = path.join(path.dirname(page.file), 'no-steps.html');
  fs.writeFileSync(file, page.html.replace(/ data-pa-steps="\d+"/g, '').replace('</main>', '<div style="height:2400px" aria-hidden="true"></div></main>'));
  return pathToFileURL(file).href;
}
const stageGeometry = (page) => page.evaluate(() => { const r = document.querySelector('.pa-stage').getBoundingClientRect(); return { top: r.top + window.scrollY, height: r.height, vh: window.innerHeight }; });
const tailTop = (page) => page.evaluate(() => { const all = document.querySelectorAll('.sec'); return all[all.length - 1].getBoundingClientRect().top; });

for (const [moment, fixture] of MOMENTS) {
  test(`H2: ${moment}: with no steps, a reader below the stage keeps their place, and a reader inside it stays in it, when reduced motion goes on`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const url = withoutSteps(fixture);
    for (const width of [1280, 390]) {
      // case A: --p was read mid-stage (a resize or a reload there), then the reader went on to the last section
      const a = await openPage(url, { width, height: 900, reducedMotion: 'no-preference' });
      await settle(a.page);
      const g = await stageGeometry(a.page);
      await toY(a.page, Math.round(g.top + 0.5 * (g.height - g.vh)));
      await a.page.evaluate(() => window.PAStory.stage.refresh());
      await toY(a.page, Math.round((await a.page.evaluate(() => { const all = document.querySelectorAll('.sec'); return all[all.length - 1].getBoundingClientRect().top + window.scrollY; })) + 20)); // inside the last section, not under the stage
      const before = await tailTop(a.page);
      await a.page.emulateMedia({ reducedMotion: 'reduce' });
      await settle(a.page);
      // within a line of text: the same section's own spacing differs a few px between the pinned and the plain layout; a lost place is thousands
      assert.ok(Math.abs((await tailTop(a.page)) - before) <= 12, `${moment} ${width} case A: the last section was ${before}px from the top and is now ${await tailTop(a.page)}px`);
      await a.context.close();
      // case B: the reader is 60 % through the stage and nothing has read --p since the load
      const b = await openPage(url, { width, height: 900, reducedMotion: 'no-preference' });
      await settle(b.page);
      const h = await stageGeometry(b.page);
      await toY(b.page, Math.round(h.top + 0.6 * (h.height - h.vh)));
      await b.page.emulateMedia({ reducedMotion: 'reduce' });
      await settle(b.page);
      // the layers hero is not a box once the page is not armed (display: contents): its header stands for it
      const box = await b.page.evaluate(() => { const s = document.querySelector('.pa-stage'); const r = (s.getClientRects().length > 0 ? s : s.parentElement).getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
      assert.ok(box.top <= 2 && box.bottom > 0, `${moment} ${width} case B: the stage runs from ${box.top} to ${box.bottom}, so the reader is not in it`);
      await b.context.close();
    }
  });
}

// ---- H13: Save as HTML ---------------------------------------------------------------------------------------------------------
const LEFTOVERS = /style="[^"]*(?:--kn|--st-x1|--st-x2|--st-gutter|--st-swing|--reel-travel|--reel-bleed|--hug|--hug-sub|--fit)\s*:|class="st-reel-[wg]"|<h1[^>]*style="[^"]*overflow-wrap/;
for (const [moment, fixture] of MOMENTS) {
  test(`H13: ${moment}: a plan copy saved from the middle of the stage keeps no measured layout${moment === 'path' ? ' (the path is back to its built values)' : ''}`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const spec = JSON.parse(fs.readFileSync(path.join(FIXTURES, `${fixture}.explainer.json`), 'utf8'));
    spec.preset = 'plan';
    spec.key = `gate-three-${moment}`;
    spec.sections.push({ type: 'question', id: 'q-one', title: 'One question', text: 'Is this right?' }, { type: 'verdict', id: 'v-one', title: 'Verdict' });
    const plan = buildSpec(spec, { name: `plan-${moment}` });
    const { page, context } = await openPage(plan.url, { width: 1280, height: 900, reducedMotion: 'no-preference' });
    await settle(page);
    const g = await stageGeometry(page);
    await toY(page, Math.round(g.top + 0.5 * (g.height - g.vh)));
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-plan-save-html]').click()]);
    const saved = fs.readFileSync(await download.path(), 'utf8');
    const found = LEFTOVERS.exec(saved);
    assert.ok(found === null, `the saved copy keeps: ${found && found[0].slice(0, 200)}`);
    assert.match(saved, /--stage-len:\d+/, 'the stage keeps its own length');
    if (moment === 'path') {
      // what the path measured (its viewBox, the d of its two paths, each item's --k) is put back to what the build wrote
      const pathValues = async (file) => {
        const bare = await openPage(pathToFileURL(file).href, { javaScript: false });
        try {
          return await bare.page.evaluate(() => ({
            viewBox: document.querySelector('.st-path-svg').getAttribute('viewBox'),
            d: [...document.querySelectorAll('.st-path-svg path')].map((p) => p.getAttribute('d')),
            k: [...document.querySelectorAll('.st-trail .steps > li, .st-trail .timeline > li')].map((li) => li.style.getPropertyValue('--k')),
          }));
        } finally { await bare.context.close(); }
      };
      const savedFile = path.join(path.dirname(plan.file), 'saved-copy.html');
      fs.writeFileSync(savedFile, saved);
      const want = await pathValues(plan.file);
      assert.ok(want.d.length > 0 && want.k.length > 0 && want.k.every((k) => k !== ''), `the build wrote the path values: ${JSON.stringify(want).slice(0, 200)}`);
      assert.deepEqual(await pathValues(savedFile), want, 'the saved copy keeps the values the build wrote');
    }
    await context.close();
  });
}

// ---- H17: a pointerup that never comes -----------------------------------------------------------------------------------------
test('H17: a pointer press that is never released does not stop keyboard focus from bringing a reel card into view', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const spec = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'story-reel.explainer.json'), 'utf8'));
  spec.sections[1].items.forEach((card) => { card.text = '[release notes](https://example.com/n) carry the rule for this one check, and the rest of the line is here only to wrap.'; });
  const { page, context } = await openPage(buildSpec(spec, { name: 'reel-missed-up' }).url, { width: 1280, height: 900, reducedMotion: 'no-preference' });
  await settle(page);
  const g = await stageGeometry(page);
  await toY(page, Math.round(g.top));
  // a press whose release the page never hears (the pointer left the window, the tab lost focus)
  await page.evaluate(() => document.querySelector('.pa-stage').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'mouse' })));
  const start = await page.evaluate(() => Math.round(window.scrollY));
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(() => document.activeElement === [...document.querySelectorAll('[data-pa-reel] a')].pop())) break;
  }
  await settle(page);
  const state = await page.evaluate(() => {
    const links = [...document.querySelectorAll('[data-pa-reel] a')];
    const pin = document.querySelector('.pa-stage .pa-pin').getBoundingClientRect();
    const card = links.at(-1).closest('[data-pa-reel] > *').getBoundingClientRect();
    return { onLast: document.activeElement === links.at(-1), whole: card.left >= pin.left - 1 && card.right <= pin.right + 1, scrolled: Math.round(window.scrollY) };
  });
  assert.ok(state.onLast, 'Tab reached the last card link');
  assert.ok(state.whole && state.scrolled - start > 200, `the last card was brought into view: ${JSON.stringify(state)}`);
  await context.close();
});
