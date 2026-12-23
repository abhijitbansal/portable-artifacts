// "layout": "story" in the built page: what a story page carries, what a standard page must not, and the staged section markup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from '../scripts/lib/page.mjs';
import { stageHtml } from '../scripts/lib/story.mjs';

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const OUT = path.join(FIXTURES, '..', '.unused', 'story-page.html');
const build = async (spec, opts = {}) => (await buildPage(spec, { dir: FIXTURES, out: OUT, ...opts })).html;

const cardItems = [1, 2, 3].map((n) => ({ title: `Card ${n}`, text: `Body ${n}.` }));
const cards = (scroll) => ({ type: 'cards', title: 'What changed', items: cardItems, ...(scroll ? { scroll } : {}) });
const steps = { type: 'steps', title: 'How it runs', items: [{ title: 'Read' }, { title: 'Build' }] };
const story = (sections, extra = {}) => ({ title: 'A story', layout: 'story', sections, ...extra });

test('a story page carries data-layout, the scroll CSS, the head script and the scroll script', async () => {
  const html = await build(story([steps, cards()]));
  assert.match(html, /<html [^>]*data-layout="story"/);
  assert.ok(html.includes('pa-stage'), 'the stage CSS');
  assert.ok(html.includes('--stage-len'), 'the stage CSS');
  assert.ok(html.includes('pa-scroll'), 'the head script arms the page');
  assert.ok(html.includes('PAScrollReady'), 'the runtime');
  assert.ok(html.includes('PAScroll.mount('), 'the story script mounts the engine');
  assert.ok(html.indexOf('PAScroll.mount(') < html.indexOf('window.paReady = true'), 'mount runs before the page reports ready');
});

test('a standard page carries none of it', async () => {
  const html = await build({ title: 'Plain', sections: [steps, cards()] });
  for (const needle of ['pa-stage', 'PAScroll', 'data-layout', 'pa-scroll', 'st-haze', 'sec-staged']) assert.ok(!html.includes(needle), `no ${needle}`);
  const explicit = await build({ title: 'Plain', layout: 'standard', sections: [steps, cards()] });
  assert.ok(!explicit.includes('PAScroll'), 'layout standard is the default');
});

test('a staged cards section has sec-staged, no sec-num and its heading inside .pa-pin', async () => {
  const html = await build(story([steps, cards({ moment: 'reel', length: 300 })]));
  const open = html.match(/<section class="([^"]*)" id="what-changed"/);
  assert.ok(open, 'the staged section is there');
  assert.ok(open[1].split(' ').includes('sec-staged'), open[1]);
  assert.ok(!open[1].split(' ').includes('sec-num'), 'a staged section draws no numeral');
  assert.ok(!open[1].split(' ').includes('sec-alt'), 'a staged section is never a surface band');
  const body = html.slice(html.indexOf(open[0]), html.indexOf('</section>', html.indexOf(open[0])));
  assert.ok(body.indexOf('class="pa-pin"') < body.indexOf('<h2 class="sec-title"'), 'the heading sits under the pin');
  assert.ok(body.indexOf('<h2 class="sec-title"') < body.indexOf('class="cards'), 'heading, then body');
  assert.match(body, /class="pa-stage st-reel"/);
  assert.match(body, /data-pa-stage="pin"/);
  assert.match(body, /style="--stage-len:300"/);
  // The same section without scroll keeps its numeral class.
  const plain = await build(story([steps, cards()]));
  assert.match(plain.match(/<section class="([^"]*)" id="what-changed"/)[1], /\bsec-num\b/);
  assert.ok(!/<section class="[^"]*sec-staged/.test(plain), 'no staged section without scroll');
});

test('stageHtml wraps its inner markup in the Task 10 contract', () => {
  assert.equal(
    stageHtml({ moment: 'path', length: 240, steps: 4, inner: '<p>x</p>' }),
    '<div class="pa-stage st-path" data-pa-stage="pin" data-pa-steps="4" style="--stage-len:240"><div class="pa-pin"><p>x</p></div></div>',
  );
  assert.ok(!stageHtml({ moment: 'reel', length: 300, inner: '' }).includes('data-pa-steps'), 'no step count, no attribute');
});

test('every story page keeps its words in the DOM in reading order', async () => {
  const html = await build(story([steps, cards({ moment: 'reel' })]));
  const order = ['How it runs', 'Read', 'Build', 'What changed', 'Card 1', 'Card 2', 'Card 3'].map((w) => html.indexOf(w, html.indexOf('<main')));
  assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), order.join(' '));
});

test('the story CSS keeps blur out of every keyframe and every scroll-driven rule', async () => {
  const html = await build(story([steps, cards()]));
  for (const block of html.match(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g) ?? []) assert.ok(!/filter/.test(block), block);
});

test('the page template carries the four story markers, none alone on a line (so a standard page leaves none behind)', () => {
  // This compares no golden; the golden tests own the proof that a standard page is byte for byte as before.
  const template = fs.readFileSync(fileURLToPath(new URL('../template/page.html', import.meta.url)), 'utf8');
  for (const marker of ['LAYOUTATTR', 'SCROLLHEAD', 'STORYCSS', 'STORYJS']) assert.ok(template.includes(`<!--@${marker}-->`), `${marker} marker`);
  assert.ok(!/^<!--@(?:LAYOUTATTR|SCROLLHEAD|STORYCSS|STORYJS)-->$/m.test(template), 'a story marker never sits alone on a line, so an empty one leaves the old bytes');
});
