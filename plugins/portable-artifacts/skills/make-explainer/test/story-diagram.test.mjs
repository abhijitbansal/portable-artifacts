// Moment "story": a diagram whose story beats follow the scroll, one caption at a time. This file covers the spec rule and
// the markup (no browser): the stage around the diagram, the caption list with one swappable item per beat, and that a
// diagram with a single beat is refused. story-diagram-browser.test.mjs covers the behaviour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateSpec } from '../scripts/lib/spec.mjs';
import { buildPage, BuildError } from '../scripts/lib/page.mjs';

const SPEC = JSON.parse(fs.readFileSync(fileURLToPath(new URL('./fixtures/story-diagram.explainer.json', import.meta.url)), 'utf8'));
const at = SPEC.sections.findIndex((s) => s.type === 'diagram');
const withDiagram = (patch) => ({ ...SPEC, sections: SPEC.sections.map((s, i) => (i === at ? { ...s, ...patch } : s)) });
const withSpec = (patch) => withDiagram({ diagram: { ...SPEC.sections[at].diagram, ...patch } });
const html = async (spec) => (await buildPage(spec, { dir: process.cwd() })).html;
const captionList = (page) => page.match(/<ol class="st-captions"[^>]*>([\s\S]*?)<\/ol>/)?.[1];
const items = (list) => [...list.matchAll(/<li data-pa-swap[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1]);

test('the fixture is a valid spec', async () => {
  assert.deepEqual((await validateSpec(SPEC, { dir: process.cwd() })).errors, []);
});

test('a staged diagram sits on a stage: heading and figure under one pin, st-story class, the figure still a diagram', async () => {
  const page = await html(SPEC);
  const stage = page.match(/<section class="sec sec-diagram[^"]*" id="flow"[^>]*>\n(<div class="pa-stage st-story"[\s\S]*?)\n<\/section>/);
  assert.ok(stage, 'the diagram section carries the stage');
  assert.match(stage[1], /^<div class="pa-stage st-story" data-pa-stage="pin" style="--stage-len:400"><div class="pa-pin"><h2 class="sec-title"/);
  assert.match(stage[1], /<figure class="dg" data-diagram /);
  assert.match(page, /class="sec sec-diagram sec-wide sec-staged"/);
});

test('the captions are an ordered list with one data-pa-swap item per beat, in beat order, title then caption', async () => {
  const list = captionList(await html(SPEC));
  assert.ok(list, 'the figure holds an ol.st-captions');
  const beats = items(list);
  assert.equal(beats.length, 6, 'four beats in one chapter and two in the next');
  assert.match(beats[0], /The shopper taps Buy/);
  assert.match(beats[0], /The app builds the order from the basket\./);
  assert.match(beats[5], /The warehouse picks it up/);
  assert.match(beats[5], /Pick and pack starts from the event, not from a poll\./);
  assert.ok(beats[0].indexOf('The shopper taps Buy') < beats[0].indexOf('The app builds'), 'the title comes before its caption');
});

test('a beat with no caption is a title alone', async () => {
  const beats = items(captionList(await html(SPEC)));
  assert.match(beats[3], /The order is written/);
  assert.doesNotMatch(beats[3], /st-cap-text/);
});

test('beat text is escaped', async () => {
  const stories = [{ id: 's', title: 'S', beats: [{ title: 'A <b>bold</b> & "quoted" beat', from: 'shopper', to: 'app', caption: '1 < 2 && <script>x()</script>' }, { title: 'Next', from: 'app', to: 'gateway' }] }];
  const list = captionList(await html(withSpec({ stories })));
  assert.doesNotMatch(list, /<b>|<script/i);
  assert.match(list, /A &lt;b&gt;bold&lt;\/b&gt; &amp; &quot;quoted&quot; beat/);
  assert.match(list, /1 &lt; 2 &amp;&amp; &lt;script&gt;x\(\)&lt;\/script&gt;/);
});

test('a diagram with one beat is refused at sections[i].scroll, naming the count', async () => {
  const one = withSpec({ stories: undefined, steps: undefined, groups: undefined, nodes: [{ id: 'shopper', label: 'Shopper' }], edges: [] });
  await assert.rejects(buildPage(one, { dir: process.cwd() }), (e) => {
    assert.ok(e instanceof BuildError);
    assert.deepEqual(e.errors.map((x) => [x.path, x.message]), [[`sections[${at}].scroll`, 'moment "story" needs a diagram with a story of 2 or more beats; this one has 1']]);
    return true;
  });
});

test('the same diagram without a scroll moment, and a standard page, carry no caption list and the diagram bytes are the same', async () => {
  const { layout, ...rest } = SPEC;
  const standard = { ...rest, sections: SPEC.sections.map(({ scroll, ...s }) => s) };
  const plain = await html(standard);
  assert.equal(captionList(plain), undefined);
  const noMoment = await html({ ...SPEC, sections: SPEC.sections.map(({ scroll, ...s }) => s) });
  assert.equal(captionList(noMoment), undefined);
  const staged = await html(SPEC);
  const figure = (page) => page.match(/<figure class="dg"[\s\S]*?<\/figure>/)[0].replace(/<ol class="st-captions"[\s\S]*?<\/ol>\n?/, '');
  assert.match(figure(staged), /data-dg-cue data-pa-cond hidden/, 'the cue of a story figure is marked conditional for the scroll probe');
  assert.doesNotMatch(figure(plain), /data-pa-cond/);
  assert.equal(figure(staged).replace(' data-pa-cond', ''), figure(plain), 'the figure is the standard figure plus the caption list and the cue mark');
});

test('every beat of the story is in the document in reading order, so a reader without scripts or motion gets the whole story', async () => {
  const page = await html(SPEC);
  const order = ['The shopper taps Buy', 'The app calls the API', 'The gateway forwards it', 'The order is written', 'An event leaves the core', 'The warehouse picks it up'];
  const list = captionList(page);
  let last = -1;
  for (const title of order) {
    const found = list.indexOf(title);
    assert.ok(found > last, `${title} comes after the previous beat`);
    last = found;
  }
});
