// draftFilm on hand-made inputs: shot order, the cut, one sentence per step, the lift rule, the third-party mark, and the refusals.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { draftFilm } from '../scripts/lib/film-draft.mjs';
import { planHash } from '../scripts/lib/plan-rows.mjs';
import { Refused } from '../scripts/lib/demo-out.mjs';
import { STUDIO_NOTE } from '../scripts/lib/schema.mjs';
import { wordNotes } from '../scripts/lib/word-checks.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { parseSay } = await import(pathToFileURL(path.join(SKILL, '..', 'make-motion', 'engine', 'script', 'say.mjs')).href);

const START = 'https://shop.example.test/';
const row = (id, useCase, over = {}) => ({ id, useCase, do: 'click', page: START, effect: 'look', target: { id: null, role: 'button', name: `Name ${id}`, css: `#${id}` }, control: { kind: 'button', href: null, formAction: null, formMethod: null }, value: null, intent: null, address: null, ...over });
const ROWS = [
  row('open', 'a', { do: 'goto', target: null, control: null, address: START }),
  row('card', 'a', { do: 'hover' }),
  row('buy', 'a', { do: 'click' }),
  row('open2', 'b', { do: 'goto', target: null, control: null, address: `${START}cart` }),
  row('field', 'b', { do: 'type', value: 'Ada' }),
];
const baseSpec = (over = {}) => ({
  version: 1,
  source: { url: START },
  rights: 'own',
  useCases: [{ id: 'a', title: 'Buy a thing', steps: [] }, { id: 'b', title: 'Check the cart', steps: [] }],
  look: 'keynote', // the tests below that are not about the studio default keep the keynote form; a spec with no look drafts studio
  ...over,
});
const VIEW = { width: 960, height: 540 };
const IN_VIEW = { x: 100, y: 120, width: 200, height: 60 };
const stepOf = (id, doVerb, hasBox, box = hasBox ? IN_VIEW : null) => ({ id, do: doVerb, hasBox, box });
const STEPS = [stepOf('open', 'goto', false), stepOf('card', 'hover', true), stepOf('buy', 'click', true), stepOf('open2', 'goto', false), stepOf('field', 'type', true)];
const SCOUT = { pages: [{ url: START }, { url: `${START}cart` }] };
const takeOf = (spec, over = {}) => ({ dir: '/x/demo/take-3', signedIn: false, stoppedAt: null, skipped: [], viewport: VIEW, steps: STEPS, planKey: `demo-${planHash(spec, ROWS)}`, ...over });
const draft = (spec, over = {}, rows = ROWS) => draftFilm({ spec, rows, scout: SCOUT, take: takeOf(spec, over) });
const sentences = (say) => parseSay(say).tokens.filter((t) => t.sentenceEnd).length;
const walks = (film) => film.shots.filter((s) => s.show === 'walk');

const FULL = baseSpec({
  opening: { hook: 'Buying is *quick*.', facts: [{ text: 'Three clicks', value: 3, from: 'user' }, { text: 'No account needed', from: START }] },
  ending: { ask: 'Try it today' },
  brand: { name: 'Shop', accent: '#1f6feb' },
});

test('the bed follows the place of play: social pulse; onboarding, a tour and every other film drift', () => {
  const bedOf = (brief) => draft(baseSpec({ brief })).film.music.bed;
  assert.equal(bedOf({ audience: { where: 'social' } }), 'pulse');
  assert.equal(bedOf({ audience: { where: 'onboarding' } }), 'drift');
  assert.equal(bedOf({ length: 'tour' }), 'drift');
  assert.equal(bedOf({ audience: { where: 'social' }, length: 'tour' }), 'pulse', 'the place of play wins over the length');
  for (const where of ['website', 'sales']) assert.equal(bedOf({ audience: { where } }), 'drift', where);
  assert.equal(bedOf({ length: 'standard' }), 'drift');
  assert.equal(draft(baseSpec()).film.music.bed, 'drift');
  assert.equal(draft(baseSpec({ look: undefined, brief: { audience: { where: 'social' } } })).film.music.bed, 'pulse', 'studio too');
});

test('the shot order is hook, facts, walk shots, close; the root carries the look, the accent, a made voice and the drift bed, and no cues', () => {
  const { film, notes } = draft(FULL);
  assert.deepEqual(film.shots.map((s) => s.id), ['hook', 'fact-1', 'fact-2', 'uc-a', 'uc-b', 'close']);
  assert.deepEqual({ version: film.version, mode: film.mode, look: film.look, format: film.format, accent: film.accent }, { version: 2, mode: 'pro', look: 'keynote', format: '16:9', accent: '#1f6feb' });
  assert.deepEqual(film.voice, { name: 'af_heart' });
  assert.deepEqual(film.music, { bed: 'drift' });
  assert.equal(film.sound, undefined);
  assert.deepEqual(film.shots[0], { id: 'hook', show: 'statement', say: 'Buying is *quick*.' });
  assert.deepEqual(film.shots[1], { id: 'fact-1', show: 'number', value: 3, label: 'Three clicks', say: 'Three clicks' });
  assert.deepEqual(film.shots[2], { id: 'fact-2', show: 'statement', say: 'No account needed' });
  assert.deepEqual(film.shots.at(-1), { id: 'close', show: 'end', cut: 'cut', say: 'That is Shop.', ask: 'Try it today', mark: 'Shop' });
  assert.deepEqual(notes, []);
});

// The look gate (phase 4) found a dissolve laid the opening's type over the page and a fade dipped to a blank frame: both seams are hard cuts.
test('the first walk shot and the closing card cut in hard in both looks; the second walk shot takes the look default', () => {
  const keynote = draft(FULL).film;
  assert.equal(walks(keynote)[0].cut, 'cut');
  assert.equal(walks(keynote)[1].cut, undefined);
  assert.equal(keynote.shots.at(-1).cut, 'cut');
  const film = draft(baseSpec({ ...FULL, look: 'desk' })).film;
  assert.equal(film.look, 'desk');
  assert.equal(walks(film)[0].cut, 'cut');
  assert.equal(film.shots.at(-1).cut, 'cut');
});

test('with no opening the first walk shot is the film\'s first shot and has no cut (make-motion refuses one there)', () => {
  const film = draft(baseSpec({ ending: { ask: 'Go' } })).film;
  assert.equal(film.shots[0].id, 'uc-a');
  assert.equal(Object.hasOwn(film.shots[0], 'cut'), false);
  assert.equal(Object.hasOwn(walks(film)[1], 'cut'), false);
});

test('a walk shot has the take folder name, the window frame, the use case title and one sentence per finished step', () => {
  const [a, b] = walks(draft(FULL).film);
  assert.deepEqual([a.src, a.frame, a.title], ['take-3', 'window', 'Buy a thing']);
  assert.deepEqual(a.steps, [{ id: 'open' }, { id: 'card' }, { id: 'buy' }]);
  assert.deepEqual(b.steps, [{ id: 'open2' }, { id: 'field' }]);
  assert.equal(a.stops, undefined);
  assert.equal(sentences(a.say), 3);
  assert.equal(sentences(b.say), 2);
  assert.equal(a.say, 'Open the start page. Point at Name card. Click Name buy.');
});

test('hostile control names still give one sentence per step', () => {
  const hostile = ROWS.map((r) => (r.target ? { ...r, target: { ...r.target, name: 'Save. Now? *all* (5) [x] _y_ (0.5)' } } : r));
  const { film } = draftFilm({ spec: FULL, rows: hostile, scout: SCOUT, take: takeOf(FULL, { planKey: `demo-${planHash(FULL, hostile)}` }) });
  const [a, b] = walks(film);
  assert.equal(sentences(a.say), a.steps.length);
  assert.equal(sentences(b.say), b.steps.length);
  assert.doesNotMatch(`${a.say}${b.say}`, /[*_([\]]/);
});

test('the lift goes on the last boxed hover, show, type or select step, never a click', () => {
  const lifts = (steps) => draftFilm({ spec: FULL, rows: ROWS, scout: SCOUT, take: takeOf(FULL, { steps }) }).film;
  const [a, b] = walks(draft(FULL).film);
  assert.deepEqual(a.lift, [{ step: 'card' }], 'the last boxed step of a is a click; the earlier hover gets the lift');
  assert.deepEqual(b.lift, [{ step: 'field' }], 'a typed field gets it');
  const onlyClicks = [stepOf('open', 'goto', false), stepOf('card', 'click', true), stepOf('buy', 'click', true), stepOf('open2', 'goto', false), stepOf('field', 'press', true)];
  const none = walks(lifts(onlyClicks));
  assert.equal(Object.hasOwn(none[0], 'lift'), false, 'only clicks have boxes: no lift');
  assert.equal(Object.hasOwn(none[1], 'lift'), false, 'a boxed press is not lifted either');
  const noBox = walks(lifts([stepOf('open', 'goto', false), stepOf('card', 'hover', false), stepOf('buy', 'click', true)]));
  assert.equal(Object.hasOwn(noBox[0], 'lift'), false, 'a hover with no box is not lifted');
});

// make-motion refuses a lift or a spot on a step whose box has no area or lies wholly off the viewport ("the take has no box for it"): the draft never picks one.
test('a lift or spot goes only on a step whose box has area and reaches into the viewport', () => {
  const below = { x: 100, y: VIEW.height + 40, width: 200, height: 60 };
  const flat = { x: 100, y: 120, width: 0, height: 60 };
  const asTake = (box, doVerb = 'hover') => [stepOf('open', 'goto', false), stepOf('card', doVerb, true, box), stepOf('buy', 'click', true), stepOf('open2', 'goto', false), stepOf('field', 'click', true)];
  for (const look of ['keynote', undefined]) {
    const key = look === undefined ? 'spot' : 'lift';
    const spec = baseSpec({ ...FULL, look });
    const film = (steps) => draftFilm({ spec, rows: ROWS, scout: SCOUT, take: takeOf(spec, { steps }) }).film;
    assert.equal(Object.hasOwn(walks(film(asTake(below)))[0], key), false, `${key}: a box below the fold`);
    assert.equal(Object.hasOwn(walks(film(asTake(flat)))[0], key), false, `${key}: a box with no width`);
    assert.deepEqual(walks(film(asTake({ x: 100, y: VIEW.height - 10, width: 200, height: 60 })))[0][key], [{ step: 'card' }], `${key}: a box partly in view stays`);
    assert.deepEqual(walks(film(asTake(IN_VIEW)))[0][key], [{ step: 'card' }], `${key}: a box in view stays`);
  }
});

test('a step below the fold is passed over for an earlier eligible step in view', () => {
  const below = { x: 100, y: VIEW.height + 40, width: 200, height: 60 };
  const steps = [stepOf('open', 'goto', false), stepOf('card', 'hover', true), stepOf('buy', 'select', true, below), stepOf('open2', 'goto', false), stepOf('field', 'type', true)];
  const spec = baseSpec({ ...FULL, look: undefined });
  const [a] = walks(draftFilm({ spec, rows: ROWS, scout: SCOUT, take: takeOf(spec, { steps }) }).film);
  assert.deepEqual(a.spot, [{ step: 'card' }]);
});

test('a skipped use case adds one note: use case <id> skipped from row <row>: <reason>', () => {
  const { notes } = draft(baseSpec(), { skipped: [{ useCase: 'b', row: 'open2', reason: 'not seen yet' }] });
  assert.ok(notes.includes('use case b skipped from row open2: not seen yet'), notes.join('|'));
  assert.ok(!draft(baseSpec()).notes.some((n) => /skipped from/.test(n)));
});

test('a take that stopped names the row only; a use case with no finished step is left out; a missing ending is noted', () => {
  const spec = baseSpec({ opening: { hook: 'Hello there' } });
  const { film, notes } = draft(spec, { steps: STEPS.slice(0, 3), stoppedAt: 'open2' });
  assert.deepEqual(walks(film).map((s) => s.id), ['uc-a']);
  assert.equal(film.shots.at(-1).show, 'walk');
  assert.ok(notes.some((n) => /use case b left out/.test(n)), notes.join('|'));
  assert.ok(notes.some((n) => /stopped at row open2/.test(n)));
  assert.ok(notes.some((n) => /no ending/.test(n)));
});

test('an ending with no brand says the URL host; ending.say wins', () => {
  assert.equal(draft(baseSpec({ ending: { ask: 'Go' } })).film.shots.at(-1).say, 'That is shop.example.test.');
  const own = draft(baseSpec({ ending: { ask: 'Go', say: 'Buy it now.' } })).film.shots.at(-1);
  assert.equal(own.say, 'Buy it now.');
  assert.equal(own.mark, undefined);
});

test('a third-party demo gets a source credit as the mark, keeps the ask and has no accent', () => {
  const spec = baseSpec({ rights: 'third-party', ending: { ask: 'See the real site' } });
  const { film } = draft(spec);
  assert.deepEqual(film.shots.at(-1), { id: 'close', show: 'end', cut: 'cut', say: 'That is shop.example.test.', ask: 'See the real site', mark: 'Source: shop.example.test' });
  assert.equal(film.accent, undefined);
});

test('a changed brand, step or origins after the take is refused as another plan, and the message says what to do', () => {
  const taken = takeOf(FULL);
  const spec = baseSpec({ ...FULL, brand: { name: 'Shop', accent: '#ff0000' } });
  assert.throws(() => draftFilm({ spec, rows: ROWS, scout: SCOUT, take: taken }), (e) => e instanceof Refused && e.errors[0].path === 'take.planKey' && /another plan.*plan, approve and take again/.test(e.message) && !/mask/.test(e.message));
  const origins = baseSpec({ ...FULL, origins: ['https://shop.example.test'] });
  assert.throws(() => draftFilm({ spec: origins, rows: ROWS, scout: SCOUT, take: taken }), (e) => e.errors[0].path === 'take.planKey');
  assert.throws(() => draftFilm({ spec: FULL, rows: ROWS.slice(0, 4), scout: SCOUT, take: taken }), (e) => e.errors[0].path === 'take.planKey');
  assert.throws(() => draft(FULL, { planKey: 'abc' }), (e) => e.errors[0].path === 'take.planKey');
});

test('a take step the plan does not have is refused by its position', () => {
  const steps = [...STEPS, stepOf('ghost', 'click', true)];
  assert.throws(() => draft(FULL, { steps }), (e) => e instanceof Refused && e.errors.some((x) => x.path === 'take.steps[5].id' && /step ghost/.test(x.message)));
});

test('a changed opening, ending or look is accepted: they are words, not bound by the plan', () => {
  const taken = takeOf(FULL);
  const edited = baseSpec({ ...FULL, opening: { hook: 'A new hook' }, ending: { ask: 'Another ask' }, look: 'desk' });
  const { film } = draftFilm({ spec: edited, rows: ROWS, scout: SCOUT, take: taken });
  assert.equal(film.shots[0].say, 'A new hook');
  assert.equal(film.look, 'desk');
});

test('a fact from an address scout did not read is refused; one it read is accepted', () => {
  const bad = baseSpec({ opening: { hook: 'Hi', facts: [{ text: 'Seen', from: `${START}elsewhere` }] } });
  assert.throws(() => draft(bad), (e) => e.errors[0].path === 'opening.facts[0].from');
  assert.doesNotThrow(() => draft(baseSpec({ opening: { hook: 'Hi', facts: [{ text: 'Seen', from: `${START}cart` }] } })));
});

// make-motion keeps these two caps as unexported constants (scripts/v2/spec.mjs SAY_MAX, engine/kinds/end.mjs MARK_MAX), so the tests read them
// from the source rather than copy a number.
const constantOf = (name, ...parts) => Number(new RegExp(`const ${name} = (\\d+);`).exec(fs.readFileSync(path.join(SKILL, '..', 'make-motion', ...parts), 'utf8'))[1]);
const SAY_MAX = constantOf('SAY_MAX', 'scripts', 'v2', 'spec.mjs');
const MARK_MAX = constantOf('MARK_MAX', 'engine', 'kinds', 'end.mjs');

function longUseCase(count, specOver = {}) {
  const verbs = ['hover', 'click', 'type'];
  const rows = Array.from({ length: count }, (_, i) => row(`s${i}`, 'a', {
    do: verbs[i % 3],
    value: 'Ada',
    target: { id: null, role: 'button', name: `Control number ${i} with a long descriptive name`, css: `#s${i}` },
  }));
  const spec = baseSpec({ useCases: [{ id: 'a', title: 'A long use case', steps: [] }], opening: { hook: 'Hello there' }, ...specOver });
  const steps = rows.map((r) => stepOf(r.id, r.do, true));
  const { film } = draftFilm({ spec, rows, scout: SCOUT, take: { ...takeOf(spec), steps, planKey: `demo-${planHash(spec, rows)}` } });
  return { film, rows };
}

test('a use case of 20 long steps splits into consecutive walk shots, each say within make-motion\'s cap, every step once in order', () => {
  const { film, rows } = longUseCase(20);
  const shots = walks(film);
  assert.ok(shots.length > 1, 'it needs more than one shot');
  assert.deepEqual(shots.map((s) => s.id), shots.map((_, i) => (i === 0 ? 'uc-a' : `uc-a-${i + 1}`)));
  for (const shot of shots) {
    assert.ok(shot.say.length <= SAY_MAX, `${shot.id}: ${shot.say.length} > ${SAY_MAX}`);
    assert.equal(sentences(shot.say), shot.steps.length);
    assert.equal(shot.title, 'A long use case');
  }
  assert.deepEqual(shots.flatMap((s) => s.steps.map((x) => x.id)), rows.map((r) => r.id));
  assert.deepEqual(shots.map((s) => s.cut), shots.map((_, i) => (i === 0 ? 'cut' : undefined)), 'only the first walk shot of the film cuts in');
});

test('each chunk gets its own lift, on its last boxed hover, show, type or select step', () => {
  const { film, rows } = longUseCase(20);
  const verbOf = new Map(rows.map((r) => [r.id, r.do]));
  for (const shot of walks(film)) {
    const want = shot.steps.map((s) => s.id).findLast((id) => ['hover', 'type'].includes(verbOf.get(id)));
    assert.equal(shot.lift?.[0]?.step, want, shot.id);
  }
});

test('a use case that fits in one shot keeps the id uc-<id> and is not split', () => {
  const { film } = longUseCase(1);
  assert.deepEqual(walks(film).map((s) => s.id), ['uc-a']);
  const { film: whole } = draft(FULL);
  assert.deepEqual(walks(whole).map((s) => s.id), ['uc-a', 'uc-b']);
});

test('a chunk id never collides with a use case id such as a-2', () => {
  const spec = baseSpec({ useCases: [{ id: 'a', title: 'A', steps: [] }, { id: 'a-2', title: 'B', steps: [] }] });
  const rows = [...Array.from({ length: 12 }, (_, i) => row(`s${i}`, 'a', { target: { id: null, role: 'button', name: `Control number ${i} with a long descriptive name`, css: '#x' } })), row('t0', 'a-2')];
  const steps = rows.map((r) => stepOf(r.id, r.do, true));
  const { film } = draftFilm({ spec, rows, scout: SCOUT, take: { ...takeOf(spec), steps, planKey: `demo-${planHash(spec, rows)}` } });
  const ids = film.shots.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, ids.join(','));
  assert.deepEqual(ids, ['uc-a', 'uc-a-3', 'uc-a-2'], 'the second chunk of a skips the number a-2 owns');
});

test('a brand name over the mark cap is cut at a word to the cap, with no trailing space', () => {
  const name = 'Northwind Traders Hardware Supply Company';
  assert.ok(name.length > MARK_MAX);
  const mark = draft(baseSpec({ ending: { ask: 'Go' }, brand: { name } })).film.shots.at(-1).mark;
  assert.equal(mark, 'Northwind Traders Hardware');
  const forty = draft(baseSpec({ ending: { ask: 'Go' }, brand: { name: 'x'.repeat(40) } })).film.shots.at(-1).mark;
  assert.equal(forty, 'x'.repeat(MARK_MAX));
  assert.equal(draft(baseSpec({ ending: { ask: 'Go' }, brand: { name: 'Acme' } })).film.shots.at(-1).mark, 'Acme');
});

test('the cut never leaves half of a \\u{...} escape', () => {
  const name = `${'a'.repeat(MARK_MAX - 3)}\\u{202e}more`;
  const mark = draft(baseSpec({ ending: { ask: 'Go' }, brand: { name } })).film.shots.at(-1).mark;
  assert.ok([...mark].length <= MARK_MAX);
  assert.doesNotMatch(mark, /\\(u(\{[0-9a-f]*)?)?$/i, mark);
});

test('a third-party source credit is cut in the host part and keeps "Source: "', () => {
  const host = 'docs.my-company-product-name.example.com';
  assert.ok(host.length > 24);
  const spec = baseSpec({ rights: 'third-party', source: { url: `https://${host}/` }, ending: { ask: 'See it' } });
  const mark = draftFilm({ spec, rows: ROWS, scout: SCOUT, take: takeOf(spec) }).film.shots.at(-1).mark;
  assert.ok(mark.startsWith('Source: docs.my-company'), mark);
  assert.ok(mark.length <= MARK_MAX, mark);
  assert.doesNotMatch(mark, /[\s.:-]$/);
});

test('a brand name blank after cleaning gives no mark and never an empty string', () => {
  for (const name of ['***', '   ', '()']) {
    const last = draft(baseSpec({ ending: { ask: 'Go' }, brand: { name } })).film.shots.at(-1);
    assert.equal(Object.hasOwn(last, 'mark'), false, JSON.stringify(name));
  }
});

test('a third-party demo with no ending still closes on a source credit and carries no ask', () => {
  const { film, notes } = draft(baseSpec({ rights: 'third-party' }));
  assert.deepEqual(film.shots.at(-1), { id: 'close', show: 'end', cut: 'cut', say: 'Shown from shop.example.test.', mark: 'Source: shop.example.test' });
  assert.ok(notes.some((n) => /no ending/.test(n)));
  assert.equal(draft(baseSpec()).film.shots.at(-1).show, 'walk', 'an own demo with no ending keeps no closing card');
});

test('a long fact text is cut to 40 characters in the number label', () => {
  const text = 'x'.repeat(80);
  const spec = baseSpec({ opening: { hook: 'Hi', facts: [{ text, value: 5, from: 'user' }] } });
  const fact = draft(spec).film.shots[1];
  assert.equal(fact.label.length, 40);
  assert.equal(fact.say, text);
});

// ---- the studio default: a spec with no look drafts studio (16:9 takes only; recaps, stills and 9:16 keep keynote) ----

const STUDIO_FULL = baseSpec({ ...FULL, look: undefined });
const studio = (over = {}) => draft(baseSpec({ ...FULL, look: undefined, ...over }));

test('with no look the film is studio: chapter card before each use case, bleed walk shots, voice, captions, sound on, one hard cut', () => {
  const { film, notes } = draft(STUDIO_FULL);
  assert.deepEqual(film.shots.map((s) => s.id), ['hook', 'fact-1', 'fact-2', 'ch-a', 'uc-a', 'ch-b', 'uc-b', 'close']);
  assert.deepEqual({ version: film.version, mode: film.mode, look: film.look, format: film.format, accent: film.accent, cut: film.cut, captions: film.captions, sound: film.sound }, { version: 2, mode: 'pro', look: 'studio', format: '16:9', accent: '#1f6feb', cut: 'cut', captions: true, sound: 'on' });
  assert.deepEqual(film.voice, { name: 'af_heart' });
  assert.deepEqual(film.music, { bed: 'drift' });
  assert.deepEqual(film.shots.filter((s) => Object.hasOwn(s, 'cut')), [], 'the root cut makes every seam hard; no shot has its own');
  for (const walk of walks(film)) {
    assert.equal(walk.frame, 'bleed', walk.id);
    for (const key of ['title', 'lift', 'stops']) assert.equal(Object.hasOwn(walk, key), false, `${walk.id} has no ${key}`);
  }
  assert.deepEqual(film.shots.find((s) => s.id === 'ch-a'), { id: 'ch-a', show: 'statement', say: 'Buy a thing.' });
  assert.equal(film.shots.find((s) => s.id === 'ch-b').say, 'Check the cart.');
  assert.ok(notes.includes(STUDIO_NOTE), notes.join('|'));
});

test('the studio spot goes on the step the lift rule picks', () => {
  const [a, b] = walks(draft(STUDIO_FULL).film);
  assert.deepEqual(a.spot, [{ step: 'card' }]);
  assert.deepEqual(b.spot, [{ step: 'field' }]);
});

test('a studio walk shot with no liftable step carries no spot', () => {
  const steps = [stepOf('open', 'goto', false), stepOf('card', 'click', true), stepOf('buy', 'click', true), stepOf('open2', 'goto', false), stepOf('field', 'press', true)];
  const film = draftFilm({ spec: STUDIO_FULL, rows: ROWS, scout: SCOUT, take: takeOf(STUDIO_FULL, { steps }) }).film;
  for (const walk of walks(film)) assert.equal(Object.hasOwn(walk, 'spot'), false, walk.id);
});

test('a chunked use case gets one chapter card', () => {
  const { film } = longUseCase(20, { look: undefined });
  const ids = film.shots.map((s) => s.id);
  assert.deepEqual(ids.slice(0, 4), ['hook', 'ch-a', 'uc-a', 'uc-a-2']);
  assert.equal(ids.filter((id) => id.startsWith('ch-')).length, 1, 'one use case, one card');
});

test('a studio film with no opening starts on the first chapter card, which takes no cut', () => {
  const { film } = studio({ opening: undefined, ending: { ask: 'Go' } });
  assert.deepEqual(film.shots.map((s) => s.id), ['ch-a', 'uc-a', 'ch-b', 'uc-b', 'close']);
  assert.equal(film.cut, 'cut');
});

test('a demo.json naming keynote or desk drafts the film as before', () => {
  for (const look of ['keynote', 'desk']) {
    const { film, notes } = draft(baseSpec({ ...FULL, look }));
    assert.equal(film.look, look);
    for (const key of ['cut', 'captions', 'sound']) assert.equal(Object.hasOwn(film, key), false, `${look}: no root ${key}`);
    for (const walk of walks(film)) {
      assert.equal(walk.frame, 'window', look);
      assert.ok(walk.title, look);
    }
    assert.deepEqual(walks(film)[0].lift, [{ step: 'card' }], look);
    assert.equal(film.shots.some((s) => s.id.startsWith('ch-')), false, look);
    assert.equal(notes.includes(STUDIO_NOTE), false, look);
  }
});

test('a chapter card\'s say is one sentence with no markup', () => {
  const spec = baseSpec({ ...FULL, look: undefined, useCases: [{ id: 'a', title: 'Pay *now*. (2) [x](/y/)', steps: [] }, FULL.useCases[1]] });
  const ch = draft(spec).film.shots.find((s) => s.id === 'ch-a');
  assert.equal(ch.say, 'Pay now 2 x y.');
  assert.equal(sentences(ch.say), 1);
});

function chapterOf(title, id = 'a') {
  const spec = baseSpec({ ...FULL, look: undefined, useCases: [{ id, title, steps: [] }, FULL.useCases[1]] });
  const rows = ROWS.map((r) => (r.useCase === 'a' ? { ...r, useCase: id } : r));
  return draft(spec, { planKey: `demo-${planHash(spec, rows)}` }, rows).film.shots.find((s) => s.id === `ch-${id}`);
}

test('a chapter card\'s line drops trailing punctuation before its period', () => {
  for (const [title, say] of [['Pay,', 'Pay.'], ['Pay, -', 'Pay.'], ['Pay \'', 'Pay.'], ['Sign-in:', 'Sign-in.'], ['Pay now;', 'Pay now.']]) {
    assert.equal(chapterOf(title).say, say, title);
  }
});

test('a chapter card for a title with no letter or digit says the use case id, not a placeholder', () => {
  assert.equal(chapterOf('!!!', 'buy-now').say, 'Buy-now.');
  assert.doesNotMatch(chapterOf('(*)', 'cart').say, /this step/i);
});

// ---- a signed-in demo drafts typed values like any other: nothing is covered in the pictures, so nothing is left out of the words ----

test('a demo with a session, or a take that was signed in, drafts the type line with the typed value', () => {
  const session = draft(baseSpec({ ...FULL, look: undefined, session: 'work' })).film;
  assert.equal(walks(session)[1].say, 'Open cart. Type Ada into Name field.');
  assert.match(JSON.stringify(session), /Ada/);
  const signedIn = draft(STUDIO_FULL, { signedIn: true }).film;
  assert.equal(walks(signedIn)[1].say, 'Open cart. Type Ada into Name field.');
});

test('a session or signed-in demo drafts the select line with the chosen value, like any other', () => {
  const rows = ROWS.map((r) => (r.id === 'field' ? { ...r, do: 'select', value: 'Premium' } : r));
  const steps = STEPS.map((s) => (s.id === 'field' ? { ...s, do: 'select' } : s));
  const film = (spec, over = {}) => draftFilm({ spec, rows, scout: SCOUT, take: takeOf(spec, { steps, planKey: `demo-${planHash(spec, rows)}`, ...over }) }).film;
  assert.equal(walks(film(baseSpec({ ...FULL, look: undefined })))[1].say, 'Open cart. Choose Premium in Name field.');
  assert.equal(walks(film(baseSpec({ ...FULL, look: undefined, session: 'work' })))[1].say, 'Open cart. Choose Premium in Name field.');
  assert.equal(walks(film(STUDIO_FULL, { signedIn: true }))[1].say, 'Open cart. Choose Premium in Name field.');
});

test('a demo with no session keeps the typed value in its type line', () => {
  assert.equal(walks(draft(STUDIO_FULL).film)[1].say, 'Open cart. Type Ada into Name field.');
  assert.equal(walks(draft(FULL).film)[1].say, 'Open cart. Type Ada into Name field.');
});

// ---- brief.lines: the written words are the film's words ----

const withLines = (lines, base = FULL) => baseSpec({ ...base, brief: { lines } });

test('a written say is the step\'s sentence in the film; the other steps keep the placeholder', () => {
  const { film } = draft(withLines({ card: { say: 'Find any order in a second.' } }));
  const [a, b] = walks(film);
  assert.equal(a.say, 'Open the start page. Find any order in a second. Click Name buy.');
  assert.equal(b.say, 'Open cart. Type Ada into Name field.');
  assert.equal(sentences(a.say), a.steps.length);
});

test('the placeholders are listed beside the film by shot index and sentence number, and the film file is not marked', () => {
  const { film, placeholders } = draft(withLines({ card: { say: 'Find any order in a second.' } }));
  const at = (id) => film.shots.findIndex((s) => s.id === id);
  assert.deepEqual(placeholders, [{ shot: at('uc-a'), sentence: 1 }, { shot: at('uc-a'), sentence: 3 }, { shot: at('uc-b'), sentence: 1 }, { shot: at('uc-b'), sentence: 2 }]);
  assert.deepEqual(placeholders.map((p) => p.shot), [3, 3, 4, 4]);
  assert.doesNotMatch(JSON.stringify(film), /placeholder/i);
  assert.deepEqual(draft(FULL).placeholders.map((p) => p.shot), [3, 3, 3, 4, 4], 'with no lines every sentence is a placeholder');
});

test('studio: the placeholders\' shot index counts the chapter cards', () => {
  const { film, placeholders } = draft(withLines({ open: { say: 'Start here.' }, card: { say: 'See the card.' }, buy: { say: 'Buy it.' } }, STUDIO_FULL));
  assert.deepEqual(film.shots.map((s) => s.id), ['hook', 'fact-1', 'fact-2', 'ch-a', 'uc-a', 'ch-b', 'uc-b', 'close']);
  assert.equal(walks(film)[0].say, 'Start here. See the card. Buy it.');
  assert.deepEqual(placeholders, [{ shot: 6, sentence: 1 }, { shot: 6, sentence: 2 }]);
});

test('with every step written there are no placeholders and no word note', () => {
  const lines = Object.fromEntries(ROWS.map((r) => [r.id, { say: `Do ${r.id}.` }]));
  const { film, placeholders } = draft(withLines(lines));
  assert.deepEqual(placeholders, []);
  assert.deepEqual(wordNotes({ shots: film.shots, placeholders, lines }), []);
});

test('a written say with no sentence end gets a full stop; one with two sentences is kept and numbers the later placeholders on', () => {
  const { film, placeholders } = draft(withLines({ open: { say: 'Start here' }, card: { say: 'One. Two.' } }));
  assert.equal(walks(film)[0].say, 'Start here. One. Two. Click Name buy.');
  assert.deepEqual(placeholders.filter((p) => p.shot === 3), [{ shot: 3, sentence: 4 }]);
});

test('wordNotes on a draft names the placeholder and the multi-sentence line by their shot', () => {
  const lines = { card: { say: 'One. Two.' } };
  const { film, placeholders } = draft(withLines(lines));
  const notes = wordNotes({ shots: film.shots, placeholders, lines });
  assert.ok(notes.includes('shots[3].say: 2 placeholder sentences: write them for the viewer'), notes.join('|'));
  assert.ok(notes.includes('shots[3].say: the line for step "card" holds 2 sentences; a walk needs one per step'), notes.join('|'));
});

test('the film carries no supers: a super in brief.lines is not written yet', () => {
  const { film } = draft(withLines({ card: { say: 'Find any order in a second.', super: 'Order search' } }, STUDIO_FULL));
  assert.equal(JSON.stringify(film).includes('supers'), false);
  assert.equal(JSON.stringify(film).includes('Order search'), false);
});

// Pinned from the draft before brief.lines existed: a demo with no lines drafts the same bytes, film and notes.
const PINNED = { keynote: '353865cdf23a70ba45b171d931d57e64380119bb3e10e864b3e06de6aaa421fd', studio: '84d20c73213c2c20d4ab571039a774145c00d72e83f9178b8a2e08991ed9ce51' };
const digest = ({ film, notes }) => crypto.createHash('sha256').update(JSON.stringify({ film, notes })).digest('hex');

test('with no brief.lines the film and its notes are byte for byte what they were', () => {
  const noLines = [draft(FULL), draft(STUDIO_FULL), draft(withLines({}, FULL)), draft(baseSpec({ ...FULL, brief: { product: 'A shop', length: 'short' } }))].map(digest);
  assert.deepEqual(noLines, [PINNED.keynote, PINNED.studio, PINNED.keynote, PINNED.keynote]);
});
