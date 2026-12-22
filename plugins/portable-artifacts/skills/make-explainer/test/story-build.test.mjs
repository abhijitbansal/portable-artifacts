// Moment "build": a static chart whose marks arrive in reading order as the reader scrolls. This file covers the spec
// rule and the markup (no browser): the stage around the chart, the data-build mode, and that the chart's own markup is
// the same bytes as on a standard page. story-build-browser.test.mjs covers the behaviour.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSpec } from '../scripts/lib/spec.mjs';
import { buildPage } from '../scripts/lib/page.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_DIR = path.join(HERE, 'fixtures');
const read = (name) => JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, name), 'utf8'));
const BAR = read('story-build.explainer.json');
const LINE = read('story-build-line.explainer.json');

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });
const folder = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'explainer-build-')));
  made.push(dir);
  fs.cpSync(path.join(HERE, 'fixtures/chart'), dir, { recursive: true });
  return dir;
};

const chartIndex = (spec) => spec.sections.findIndex((s) => s.type === 'chart');
const withChart = (spec, patch) => {
  const sections = spec.sections.map((s) => (s.type === 'chart' ? { ...s, ...patch } : s));
  return { ...spec, sections };
};
const errorsOf = async (spec, dir) => (await validateSpec(spec, { dir })).errors;
const html = async (spec, dir = folder()) => (await buildPage(spec, { dir })).html;
const plain = (spec) => { const { layout, ...rest } = spec; return { ...rest, sections: spec.sections.map(({ scroll, ...s }) => s) }; };

test('both fixtures are valid specs', async () => {
  assert.deepEqual(await errorsOf(BAR, folder()), []);
  assert.deepEqual(await errorsOf(LINE, folder()), []);
});

test('an interactive chart cannot build: the error names the fix at sections[i].scroll', async () => {
  const i = chartIndex(BAR);
  const spec = { ...BAR, sections: BAR.sections.map((s, n) => (n === i
    ? { type: 'chart', title: 'By region', dashboard: 'sales.dashboard.json', chart: 'by-region', interactive: true, scroll: { moment: 'build' } }
    : s)) };
  const errors = await errorsOf(spec, folder());
  assert.deepEqual(errors.filter((e) => e.path === `sections[${i}].scroll`).map((e) => e.message), ['moment "build" works on a static chart; remove interactive or remove scroll']);
});

test('interactive: false is harmless, and a dashboard chart may build', async () => {
  const i = chartIndex(BAR);
  const dash = (extra) => ({ ...BAR, sections: BAR.sections.map((s, n) => (n === i ? { type: 'chart', title: 'By region', dashboard: 'sales.dashboard.json', chart: 'by-region', scroll: { moment: 'build' }, ...extra } : s)) });
  assert.deepEqual(await errorsOf(dash({ interactive: false }), folder()), []);
  assert.deepEqual(await errorsOf(dash({}), folder()), []);
});

test('a built chart sits on a stage: heading and figure under one pin, st-build class, no numeral, no band', async () => {
  const page = await html(BAR);
  const stage = page.match(/<section class="sec sec-chart[^"]*" id="[^"]+"[^>]*>\n(<div class="pa-stage st-build"[\s\S]*?)\n<\/section>/);
  assert.ok(stage, 'the chart section carries the stage');
  assert.match(stage[1], /^<div class="pa-stage st-build" data-pa-stage="pin" style="--stage-len:300"><div class="pa-pin"><h2 class="sec-title"/);
  assert.match(stage[1], /<figure class="ch"[^>]* data-build="grow">/);
  assert.match(page, /class="sec sec-chart sec-wide sec-staged"/);
});

test('the build mode follows what the marks are: bars grow, lines wipe, a bar chart with a negative wipes, scatter fades', async () => {
  const mode = async (spec) => (await html(spec)).match(/<figure class="ch"[^>]* data-build="(\w+)">/)?.[1];
  assert.equal(await mode(BAR), 'grow', 'stacked bars grow from their baseline');
  assert.equal(await mode(withChart(BAR, { kind: 'bar', color: undefined, data: BAR.sections[1].data.filter((r) => r.severity === 'Low') })), 'grow');
  assert.equal(await mode(LINE), 'wipe', 'a line is drawn left to right');
  const negative = withChart(BAR, { kind: 'bar', color: undefined, data: [{ team: 'Core', severity: 'Low', bugs: 5 }, { team: 'Web', severity: 'Low', bugs: -3 }] });
  assert.equal(await mode(negative), 'wipe', 'a bar below the baseline cannot grow from it, so the chart is wiped');
  const scatter = withChart(BAR, { kind: 'scatter', color: undefined, x: 'a', y: 'b', data: [{ a: 1, b: 2 }, { a: 2, b: 5 }, { a: 3, b: 3 }] });
  assert.equal(await mode(scatter), 'fade');
});

test('a bar chart make-dashboard draws sideways is wiped from its baseline on the left, not grown from the bottom', async () => {
  const mode = async (patch) => (await html(withChart(BAR, { x: 'name', y: 'n', color: undefined, ...patch }))).match(/<figure class="ch"[^>]* data-build="(\w+)">/)?.[1];
  const many = Array.from({ length: 30 }, (_, i) => ({ name: `T${i}`, n: 30 - i }));
  const long = ['Payments reconciliation and settlement', 'Customer identity and access management', 'Search indexing and ranking service'].map((name, i) => ({ name, n: 9 - i }));
  assert.equal(await mode({ kind: 'bar', data: many }), 'wipe', 'many categories');
  assert.equal(await mode({ kind: 'bar', data: long }), 'wipe', 'long category names');
  assert.equal(await mode({ kind: 'stacked-bar', color: 'part', data: long.flatMap((r) => [{ ...r, part: 'a' }, { ...r, part: 'b' }]) }), 'wipe', 'a stacked chart drawn sideways');
  assert.equal(await mode({ kind: 'grouped-bar', color: 'part', data: long.flatMap((r) => [{ ...r, part: 'a' }, { ...r, part: 'b' }]) }), 'wipe', 'a grouped chart drawn sideways');
  assert.equal(await mode({ kind: 'bar', data: many.slice(0, 3) }), 'grow', 'three short names stand upright');
});

test('a dashboard chart drawn sideways is wiped too', async () => {
  const dir = folder();
  fs.writeFileSync(path.join(dir, 'teams.csv'), `name,n\n${Array.from({ length: 30 }, (_, i) => `T${i},${30 - i}`).join('\n')}\n`);
  fs.writeFileSync(path.join(dir, 'teams.dashboard.json'), JSON.stringify({
    title: 'Teams',
    sources: { teams: { type: 'csv', path: 'teams.csv' } },
    queries: { all: 'SELECT name, n FROM teams ORDER BY n DESC' },
    charts: [{ id: 'by-team', title: 'By team', query: 'all', kind: 'bar', x: 'name', y: 'n' }],
  }));
  const i = chartIndex(BAR);
  const spec = { ...BAR, sections: BAR.sections.map((s, n) => (n === i ? { type: 'chart', title: 'By team', dashboard: 'teams.dashboard.json', chart: 'by-team', scroll: { moment: 'build' } } : s)) };
  assert.equal((await html(spec, dir)).match(/<figure class="ch"[^>]* data-build="(\w+)">/)?.[1], 'wipe');
});

test('the chart markup is the same bytes as on a standard page; only the figure tag gains data-build', async () => {
  const dir = folder();
  const story = await html(BAR, dir);
  const standard = await html(plain(BAR), dir);
  // Vega numbers its clip paths from a counter that runs across builds in one process; everything else must be equal.
  const card = (page) => page.match(/<div class="ch-card"[\s\S]*?<\/figure>/)[0].replace(/-([a-z]+)-clip\d+/g, '-$1-clipN');
  assert.equal(card(story), card(standard), 'the card, the caption and the data table are untouched');
  assert.equal(story.match(/<figure class="ch"[^>]*>/)[0], `${standard.match(/<figure class="ch"[^>]*>/)[0].slice(0, -1)} data-build="grow">`);
});

test('a standard page and a story page without a build moment carry no data-build', async () => {
  const dir = folder();
  const figure = /<figure class="ch"[^>]*data-build/;
  assert.doesNotMatch(await html(plain(BAR), dir), figure);
  const noMoment = { ...BAR, sections: BAR.sections.map(({ scroll, ...s }) => s) };
  assert.doesNotMatch(await html(noMoment, dir), figure);
});

test('the chart title, caption and data table stay in the document in reading order', async () => {
  const page = await html(BAR);
  const at = (needle) => page.indexOf(needle);
  assert.ok(at('Open bugs by team') > 0 && at('Open bugs by team') < at('<figure class="ch"'));
  assert.ok(at('<figure class="ch"') < at('Most of what is left sits with Core and Web') && at('Most of what is left') < at('Data table ('));
});
