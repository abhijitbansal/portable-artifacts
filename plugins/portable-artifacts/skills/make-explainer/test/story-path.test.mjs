// Moment "path": the markup a staged steps or timeline section gets, and that the same section without scroll is today's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from '../scripts/lib/page.mjs';
import { validateSpec } from '../scripts/lib/spec.mjs';
import { SECTIONS } from '../scripts/lib/sections.mjs';
import { pathSvg, pathK } from '../scripts/lib/story.mjs';

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const OUT = path.join(FIXTURES, '..', '.unused', 'story-path.html');
const FIXTURE = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'story-path.explainer.json'), 'utf8'));
const build = async (spec) => (await buildPage(spec, { dir: FIXTURES, out: OUT })).html;
const sectionOf = (html, id) => html.slice(html.indexOf(`id="${id}"`), html.indexOf('</section>', html.indexOf(`id="${id}"`)));

const steps = (scroll) => ({ type: 'steps', title: 'How it runs', items: ['One', 'Two', 'Three', 'Four'].map((title) => ({ title, text: `${title} happens.` })), ...(scroll ? { scroll } : {}) });
const timeline = (scroll) => ({ type: 'timeline', title: 'How it grew', items: [['2025', 'Started'], ['2026', 'Shipped'], ['2027', 'Scaled']].map(([date, title]) => ({ date, title, text: `${title} here.` })), ...(scroll ? { scroll } : {}) });

test('the fixture is a valid spec', async () => {
  const r = await validateSpec(FIXTURE, { dir: FIXTURES });
  assert.deepEqual(r.errors, []);
});

test('a staged steps section holds the path svg and every item in order', async () => {
  const html = await build(FIXTURE);
  const sec = sectionOf(html, 'pipeline');
  assert.match(sec, /<svg class="st-path-svg" aria-hidden="true" focusable="false"/);
  assert.match(sec, /<path class="st-ghost"/);
  assert.match(sec, /<path class="st-ink" pathLength="1"/);
  assert.ok(sec.indexOf('<svg class="st-path-svg"') < sec.indexOf('<ol class="steps">'), 'the svg comes before the list');
  const titles = FIXTURE.sections[1].items.map((s) => s.title);
  const at = titles.map((t) => sec.indexOf(`>${t}<`));
  assert.ok(at.every((n, i) => n > 0 && (i === 0 || n > at[i - 1])), at.join(' '));
  assert.match(sec, /class="pa-stage st-path" data-pa-stage="pin" data-pa-steps="5" style="--stage-len:300"/);
});

test('each item carries --k = i / n', async () => {
  const sec = sectionOf(await build(FIXTURE), 'pipeline');
  const ks = [...sec.matchAll(/<li class="step" style="--k:([0-9.]+)">/g)].map((m) => Number(m[1]));
  assert.deepEqual(ks, [0, 0.2, 0.4, 0.6, 0.8]);
  assert.equal(pathK(1, 3), 0.3333);
  assert.equal(pathK(0, 4), 0);
});

test('pathSvg(n) draws a ghost and an ink path through n nodes and nothing else', () => {
  const svg = pathSvg(4);
  assert.equal((svg.match(/<path /g) ?? []).length, 2);
  assert.equal((svg.match(/ C /g) ?? []).length, 8, 'ghost and ink each: one curve to each next node and one to the end');
  assert.ok(!/<text|<circle|url\(|id=/.test(svg), 'decorative: no text, no ids, no url references');
  assert.equal(pathSvg(4), svg, 'pure');
});

test('the same section without scroll renders exactly as today', async () => {
  const section = steps();
  const today = SECTIONS.steps.render(section);
  assert.equal(SECTIONS.steps.render(section, { story: true }), today, 'a story page without scroll');
  assert.ok(!today.includes('st-trail') && !today.includes('st-path'));
  const staged = SECTIONS.steps.render(steps({ moment: 'path' }), { story: true });
  const stripped = staged.replace(/<div class="st-trail">\n?<svg class="st-path-svg".*?<\/svg>\n?/s, '').replace(/\n?<\/div>$/, '').replaceAll(/ style="--k:[0-9.]+"/g, '');
  assert.equal(stripped, today, 'only the svg, its wrapper and --k are added');
  const unstory = SECTIONS.steps.render(steps({ moment: 'path' }), { story: false });
  assert.equal(unstory, today, 'a standard page ignores scroll');
});

test('timeline works the same way', async () => {
  const section = timeline();
  const today = SECTIONS.timeline.render(section);
  assert.equal(SECTIONS.timeline.render(section, { story: true }), today);
  const staged = SECTIONS.timeline.render(timeline({ moment: 'path' }), { story: true });
  assert.match(staged, /^<div class="st-trail st-tl">/);
  assert.deepEqual([...staged.matchAll(/<li class="tl-item" style="--k:([0-9.]+)">/g)].map((m) => Number(m[1])), [0, 0.3333, 0.6667]);
  const page = await build({ title: 'T', layout: 'story', sections: [timeline({ moment: 'path' })] });
  assert.match(page, /data-pa-steps="3"/);
  assert.match(page, /<path class="st-ink" pathLength="1"/);
});

test('path on a cards section is the type error', async () => {
  const cards = { type: 'cards', title: 'What changed', items: [{ title: 'A', text: 'a.' }], scroll: { moment: 'path' } };
  const r = await validateSpec({ title: 'T', layout: 'story', sections: [cards] });
  assert.deepEqual(r.errors.map((e) => `${e.path}: ${e.message}`), ['sections[0].scroll.moment: moment "path" works on steps and timeline sections, not on cards; move it or remove scroll']);
});

test('the simple English twin of a staged section carries its own path markup', async () => {
  const spec = { title: 'T', layout: 'story', sections: [{ ...steps({ moment: 'path' }), simple: { items: [{ title: 'Uno' }, { title: 'Dos' }, { title: 'Tres' }, { title: 'Cuatro' }] } }] };
  const page = await build(spec);
  assert.equal((page.match(/<div class="st-trail">/g) ?? []).length, 2, 'normal and simple');
});
