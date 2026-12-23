// The story layout in a real browser, the second review's findings: G1 (a mouse click on a link in a partly visible reel card),
// G8 (Simple English on a pinned reel), G9 (Save as HTML on a story plan), G10 (reduced motion switched on mid-story),
// G11 (every beat stays in the accessibility tree), G17 (a covered blur slide drops its veil) and G26 (will-change only near the
// window). Pages are built here from the repo's fixtures. Browser tests run one after another.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFile, buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';

after(closeSharedBrowser);

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.explainer.json`), 'utf8'));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
const settle = async (page) => { await frames(page); await page.waitForTimeout(150); await frames(page); };
const toY = async (page, y) => { await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y); await settle(page); };
const stageTop = (page, selector = '.pa-stage') => page.evaluate((s) => Math.round(document.querySelector(s).getBoundingClientRect().top + window.scrollY), selector);

// ---- G1 -----------------------------------------------------------------------------------------------------------------
test('G1: a mouse click on a link in a partly visible reel card lands, and the page stays where it is', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const spec = fixture('story-reel');
  spec.sections[1].items.forEach((card) => { card.text = '[release notes](https://example.com/n) carry the rule for this one check, and the rest of the line is here only to wrap.'; });
  const { page, context } = await openPage(buildSpec(spec, { name: 'reel-links' }).url, { width: 1280, height: 900, reducedMotion: 'no-preference' });
  await toY(page, await stageTop(page, '.st-reel'));
  const target = await page.evaluate(() => {
    const pin = document.querySelector('.st-reel .pa-pin').getBoundingClientRect();
    for (const a of document.querySelectorAll('[data-pa-reel] a')) {
      const card = a.closest('[data-pa-reel] > *').getBoundingClientRect();
      const r = a.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      if ((card.right > pin.right + 1 || card.left < pin.left - 1) && cx > pin.left && cx < pin.right && r.width > 0) return { x: cx, y: r.top + r.height / 2 };
    }
    return null;
  });
  assert.ok(target, 'a link in a card that is not whole is on screen');
  await page.evaluate(() => {
    window.__clicks = 0;
    document.addEventListener('click', (e) => { if (e.target.closest('a')) { e.preventDefault(); window.__clicks++; } }, true);
  });
  const before = await page.evaluate(() => Math.round(window.scrollY));
  await page.mouse.click(target.x, target.y);
  await settle(page);
  assert.equal(await page.evaluate(() => window.__clicks), 1, 'the click reached the link');
  assert.ok(Math.abs(await page.evaluate(() => Math.round(window.scrollY)) - before) <= 2, 'and the page did not jump');
  await context.close();
});

test('G1: keyboard focus on a link in a card that is off to the side still brings the card into view', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const spec = fixture('story-reel');
  spec.sections[1].items.forEach((card) => { card.text = '[release notes](https://example.com/n) carry the rule for this one check, and the rest of the line is here only to wrap.'; });
  const { page, context } = await openPage(buildSpec(spec, { name: 'reel-links-kbd' }).url, { width: 1280, height: 900, reducedMotion: 'no-preference' });
  await toY(page, await stageTop(page, '.st-reel'));
  const before = await page.evaluate(() => Math.round(window.scrollY));
  await page.evaluate(() => { const links = document.querySelectorAll('[data-pa-reel] a'); links[links.length - 1].focus(); });
  await settle(page);
  assert.ok(await page.evaluate(() => Math.round(window.scrollY)) - before > 200, 'the page scrolled to the last card');
  await context.close();
});

// ---- G8 -----------------------------------------------------------------------------------------------------------------
test('G8: Simple English on a pinned reel measures the new text, so no card is cut off', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const long = 'This card says the same thing in plain words. It uses short words and short lines. It takes more room than the text it stands for. ';
  const spec = fixture('story-reel');
  spec.sections[1].simple = { items: spec.sections[1].items.map((c) => ({ title: c.title, text: long.repeat(6) })) };
  const { page, context } = await openPage(buildSpec(spec, { name: 'reel-simple' }).url, { width: 390, height: 780, reducedMotion: 'no-preference' });
  await page.click('[data-simple-toggle]');
  await settle(page);
  const state = await page.evaluate(() => {
    const stage = document.querySelector('.st-reel');
    const pin = stage.querySelector('.pa-pin').getBoundingClientRect();
    const track = [...stage.querySelectorAll('[data-pa-reel]')].find((x) => x.getClientRects().length > 0);
    const cards = [...track.children].map((c) => c.getBoundingClientRect());
    return { off: stage.classList.contains('pa-off'), pinBottom: pin.bottom, cardBottom: Math.max(...cards.map((r) => r.bottom)) };
  });
  assert.ok(state.off || state.cardBottom <= state.pinBottom + 1, `cards end at ${state.cardBottom}, the pin at ${state.pinBottom}, and the stage is not unpinned`);
  await context.close();
});

// ---- G9 -----------------------------------------------------------------------------------------------------------------
test('G9: Save as HTML on a story plan saves a page with no scroll state, which pins nothing without scripts', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const spec = { title: 'Releases now ship themselves', layout: 'story', theme: 'dusk', preset: 'plan', key: 'gate-two', sections: [
    { type: 'text', title: 'Shipping used to take a day', text: 'Every release was a checklist someone had to remember.' },
    { type: 'steps', title: 'From merge to live in five steps', id: 'pipeline', scroll: { moment: 'path', length: 300 }, items: [
      { title: 'Merge to main', text: 'A reviewed change lands.' }, { title: 'Build and test', text: 'Every skill is built.' }, { title: 'Check the page', text: 'A real browser opens it.' }, { title: 'Publish', text: 'The site is staged.' } ] },
    { type: 'question', id: 'q-one', title: 'One question', text: 'Is this right?' },
    { type: 'verdict', id: 'v-one', title: 'Verdict' },
  ] };
  const built = buildSpec(spec, { name: 'plan-story' });
  const { page, context } = await openPage(built.url, { width: 1280, height: 900, reducedMotion: 'no-preference' });
  await toY(page, (await stageTop(page, '.pa-stage')) + 600);
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('pa-scroll')), 'the page is armed while it is read');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-plan-save-html]').click()]);
  const saved = fs.readFileSync(await download.path(), 'utf8');
  const root = /<html[^>]*>/.exec(saved)[0];
  assert.doesNotMatch(root, /pa-scroll|pa-fallback/, `the root of the saved page: ${root}`);
  assert.doesNotMatch(saved, /class="[^"]*\b(pa-off|st-wide|st-ready)\b/, 'no stage state is baked in');
  assert.doesNotMatch(saved, /<div class="pa-stage[^>]*style="[^"]*--p:/, 'no inline --p on a stage');
  const copy = path.join(path.dirname(built.file), 'saved.html');
  fs.writeFileSync(copy, saved);
  const plain = await openPage(`file://${copy}`, { width: 1280, height: 900, reducedMotion: 'no-preference', javaScript: false });
  const flat = await plain.page.evaluate(() => {
    const pin = document.querySelector('.pa-pin');
    return { position: getComputedStyle(pin).position, stage: document.querySelector('.pa-stage').getBoundingClientRect().height };
  });
  assert.notEqual(flat.position, 'sticky', 'nothing pins without scripts');
  assert.ok(flat.stage < 2000, `the stage is as tall as its content (${flat.stage}px), not 300 svh`);
  await plain.context.close();
  await context.close();
});

// ---- G10 on a diagram story -------------------------------------------------------------------------------------------------
test('G10: reduced motion switched on mid-story leaves every beat showing, and scrolling changes none', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(buildFile(path.join(FIXTURES, 'story-diagram.explainer.json'), { name: 'story-diagram' }).url, { width: 1280, height: 560, reducedMotion: 'no-preference' });
  const top = await stageTop(page, '.st-story');
  await toY(page, top + 900);
  const live = await page.evaluate(() => [...document.querySelectorAll('.st-captions > li')].map((li) => li.classList.contains('is-on')));
  assert.ok(live.some(Boolean), 'a beat is on while the story is armed');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settle(page);
  const seen = new Set();
  for (const y of [top, top + 400, top + 900, top + 1400, top + 2000]) {
    await toY(page, y);
    seen.add(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.st-captions > li')].map((li) => [li.classList.contains('is-on'), li.getBoundingClientRect().height > 8]))));
  }
  assert.equal(seen.size, 1, 'the same state at every position');
  const [state] = [...seen].map((s) => JSON.parse(s));
  assert.ok(state.every(([on, shown]) => on === false && shown === true), 'no beat is picked and every caption shows');
  await context.close();
});

// ---- G11 ----------------------------------------------------------------------------------------------------------------
test('G11: every beat of an armed diagram story is in the accessibility tree, and only the current one shows to the eye', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(buildFile(path.join(FIXTURES, 'story-diagram.explainer.json'), { name: 'story-diagram' }).url, { width: 1280, height: 900, reducedMotion: 'no-preference' });
  await toY(page, await stageTop(page, '.st-story'));
  const snapshot = await page.locator('.st-captions').ariaSnapshot();
  const items = snapshot.split('\n').filter((line) => /^\s*- listitem/.test(line));
  const count = await page.locator('.st-captions > li').count();
  assert.ok(count >= 4);
  assert.equal(items.length, count, `every caption is a list item in the tree:\n${snapshot}`);
  const shown = await page.evaluate(() => [...document.querySelectorAll('.st-captions > li')].filter((li) => li.getBoundingClientRect().width > 4 && li.getBoundingClientRect().height > 4).length);
  assert.equal(shown, 1, 'one caption shows');
  await context.close();
});

// ---- G17 ----------------------------------------------------------------------------------------------------------------
test('G17: a blur deck keeps a veil only on a slide that is partly covered', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(buildFile(path.join(FIXTURES, 'deck-scroll.explainer.json'), { name: 'deck-scroll' }).url, { width: 1280, height: 900, reducedMotion: 'no-preference' });
  const veils = () => page.evaluate(() => [...document.querySelectorAll('.deck > .slide > .slide-veil')].map((v) => getComputedStyle(v).display !== 'none'));
  const scrollDeck = async (y) => { await page.evaluate((v) => document.querySelector('.deck').scrollTo({ top: v, behavior: 'instant' }), y); await settle(page); };
  const total = await page.evaluate(() => document.querySelectorAll('.deck > .slide').length);
  assert.ok(total >= 5);
  await scrollDeck(await page.evaluate(() => document.querySelector('.deck').scrollHeight));
  assert.deepEqual((await veils()).filter(Boolean), [], 'on the last slide every earlier slide is covered, so no veil is left');
  await scrollDeck(await page.evaluate(() => Math.round(document.querySelector('.deck').clientHeight * 1.5)));
  const mid = await veils();
  assert.equal(mid[0], false, 'half way over slide 2, slide 1 is covered and has no veil');
  assert.equal(mid[1], true, 'and slide 2, the one being covered, keeps its veil');
  await context.close();
});

// ---- G26 ----------------------------------------------------------------------------------------------------------------
test('G26: the hero art layers carry will-change only while the stage is near the window', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const spec = fixture('story-layers');
  spec.sections = [...spec.sections, ...spec.sections, ...spec.sections, ...spec.sections].map((s, i) => ({ ...s, title: `${s.title ?? 'Section'} ${i}` }));
  const { page, context } = await openPage(buildSpec(spec, { name: 'layers-long' }).url, { width: 1280, height: 600, reducedMotion: 'no-preference' });
  const hint = () => page.evaluate(() => ({ near: document.querySelector('.st-layers').classList.contains('st-near'), will: getComputedStyle(document.querySelector('.st-layers .art-layer')).willChange }));
  await settle(page);
  assert.deepEqual(await hint(), { near: true, will: 'transform' });
  const far = await page.evaluate(() => { window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); return -document.querySelector('.st-layers').getBoundingClientRect().bottom; });
  await settle(page);
  assert.ok(far > 600 + 50, `the stage is more than a window above (${far}px)`);
  assert.deepEqual(await hint(), { near: false, will: 'auto' });
  await context.close();
});
