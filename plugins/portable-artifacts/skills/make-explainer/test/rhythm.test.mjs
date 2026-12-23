// Default page rhythm: section widths, bands, media groups and fewer numerals (markup only; the browser file measures it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage, mediaRuns } from '../scripts/lib/page.mjs';
import { SECTIONS } from '../scripts/lib/sections.mjs';
import { normalisedBody } from './helpers/golden.mjs';

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const GOLDEN_DIR = fileURLToPath(new URL('./golden/', import.meta.url));
const OUT = path.join(FIXTURES, '..', '.unused', 'rhythm.html');
const build = (spec, opts = {}) => buildPage(spec, { dir: FIXTURES, out: OUT, env: { ...process.env, SOURCE_DATE_EPOCH: '1792000000' }, ...opts });
const doc = (sections, extra = {}) => ({ title: 'T', sections, ...extra });
const text = (n) => ({ type: 'text', title: `Claim ${n}`, text: `Body ${n}.` });
const motion = (n) => ({ type: 'motion', title: `Clip ${n}`, video: 'demo.mp4', poster: 'poster.png' });
const image = (n) => ({ type: 'image', title: `Shot ${n}`, src: 'pixel.png', alt: 'A pixel' });
const cards = (title) => ({ type: 'cards', ...(title ? { title } : {}), items: [{ title: 'A', text: 'a' }, { title: 'B', text: 'b' }] });
const sectionTag = (html, id) => html.match(new RegExp(`<section class="([^"]*)" id="${id}"`))?.[1];

test('mediaRuns finds runs of two or more image or motion sections, mixed runs included', () => {
  const types = ['text', 'image', 'image', 'text', 'motion', 'image', 'motion', 'cards', 'image'];
  assert.deepEqual(mediaRuns(types.map((type) => ({ type }))), [{ start: 1, end: 3 }, { start: 4, end: 7 }]);
  assert.deepEqual(mediaRuns([]), []);
  assert.deepEqual(mediaRuns([{ type: 'image' }]), []);
});

test('the registry gives every type a width: wide visuals, a full quote, text for the rest', () => {
  for (const [type, def] of Object.entries(SECTIONS)) assert.ok(['text', 'wide', 'full'].includes(def.width), `${type} has width ${def.width}`);
  for (const type of ['cards', 'kpis', 'compare', 'table', 'risks', 'chart', 'diagram', 'scene', 'image', 'motion']) assert.equal(SECTIONS[type].width, 'wide', type);
  assert.equal(SECTIONS.quote.width, 'full');
  for (const type of ['text', 'steps', 'timeline', 'callout', 'code', 'diff', 'details', 'files', 'checklist', 'decision', 'tldr']) assert.equal(SECTIONS[type].width, 'text', type);
});

test('a cards section is sec-wide and a text section is not; the new classes come after the existing ones', async () => {
  const { html } = await build(doc([text(1), cards('Cards')]));
  assert.match(sectionTag(html, 'cards'), /^sec sec-cards\b.* sec-wide\b/);
  assert.ok(!/\bsec-(wide|full)\b/.test(sectionTag(html, 'claim-1')));
  assert.match(sectionTag(html, 'claim-1'), /^sec sec-text/);
});

test('a quote is sec-full sec-band', async () => {
  const { html } = await build(doc([text(1), { type: 'quote', text: 'One line.', by: 'Me' }]));
  const cls = html.match(/<section class="(sec sec-quote[^"]*)"/)[1];
  assert.match(cls, /\bsec-full\b/);
  assert.match(cls, /\bsec-band\b/);
});

test('two clips in a row share one sec-group with data-count; a single clip is not grouped', async () => {
  const { html } = await build(doc([text(1), motion(1), motion(2), text(2), image(1), text(3)]));
  assert.equal((html.match(/<div class="sec-group sec-band" data-count="2">/g) ?? []).length, 1);
  assert.equal((html.match(/class="sec-group/g) ?? []).length, 1, 'the lone image is not grouped');
  const group = html.slice(html.indexOf('<div class="sec-group'), html.indexOf('</div>', html.indexOf('<div class="sec-group')));
  assert.equal((group.match(/<section class="sec sec-motion/g) ?? []).length, 2, 'each section keeps its own section element');
  assert.match(group, /id="clip-1"/);
  assert.match(group, /id="clip-2"/);
});

test('a mixed run of image and clips groups too, and the group count is the run length', async () => {
  const { html } = await build(doc([text(1), motion(1), image(1), motion(2), text(2)]));
  assert.match(html, /<div class="sec-group sec-band" data-count="3">/);
});

test('numerals: a titled wide section has sec-num; a titled text section does not; an untitled wide section does not; a grouped section does not', async () => {
  const { html } = await build(doc([text(1), cards('Titled cards'), cards(), motion(1), motion(2)]));
  assert.match(sectionTag(html, 'titled-cards'), /\bsec-num\b/);
  assert.ok(!/\bsec-num\b/.test(sectionTag(html, 'claim-1')));
  assert.ok(!/\bsec-num\b/.test(sectionTag(html, 'section-3')));
  assert.ok(!/\bsec-num\b/.test(sectionTag(html, 'clip-1')), 'a clip inside a group draws no numeral');
});

test('a band never doubles up: a section in a group or a full section is not also sec-alt', async () => {
  const { html } = await build(doc([cards('One'), motion(1), motion(2), { type: 'quote', text: 'Q' }, cards('Two')]));
  for (const m of html.matchAll(/<section class="([^"]*)"/g)) {
    if (/\bsec-full\b/.test(m[1])) assert.ok(!/\bsec-alt\b/.test(m[1]), m[1]);
  }
  const group = html.slice(html.indexOf('<div class="sec-group'), html.indexOf('</div>', html.indexOf('<div class="sec-group')));
  assert.ok(!/\bsec-alt\b/.test(group));
});

test('section ids and the contents list are the same as in the committed core golden', async () => {
  const core = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'core.explainer.json'), 'utf8'));
  const { html } = await build(core);
  const golden = fs.readFileSync(path.join(GOLDEN_DIR, 'core.body.html'), 'utf8');
  const main = (h) => h.slice(h.indexOf('<main'));
  const ids = (h) => [...main(h).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const toc = (h) => [...h.matchAll(/<nav class="toc"[\s\S]*?<\/nav>/g)].flatMap((n) => [...n[0].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]));
  const body = normalisedBody(html);
  assert.deepEqual(ids(body), ids(golden));
  assert.deepEqual(toc(body), toc(golden));
});

test('the hero tldr is untouched by the rhythm classes', async () => {
  const { html } = await build(doc([{ type: 'tldr', label: 'Verdict', text: 'Lead.', points: ['a'] }, cards('Cards')]));
  assert.match(html, /<div class="hero-tldr[^"]*" id="section-1"/);
  assert.ok(!/<div class="hero-tldr[^"]*\bsec-/.test(html));
});

test('a deck is untouched: no width class and no group in slides', async () => {
  const slides = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'nowrap-slides.explainer.json'), 'utf8'));
  const { html } = await build(slides);
  assert.ok(!/class="[^"]*\bsec-(group|wide|full|num|band)\b/.test(html), 'no section class from the page layout appears in a deck');
});
