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
  assert.deepEqual(film.shots[1], { id: 'fact-1', show: 'number', value: 3, label: 'Three clicks', say: '3 Three clicks.' });
  assert.deepEqual(film.shots[2], { id: 'fact-2', show: 'statement', say: 'No account needed.' });
  assert.deepEqual(film.shots.at(-1), { id: 'close', show: 'end', cut: 'cut', say: 'That is Shop.', ask: 'Try it today', mark: 'Shop' });
  assert.deepEqual(notes, ['look "keynote" takes no supers: the words stay on cards'], 'keynote draws no supers on a walk');
});

// make-motion times a number card's label by its say: a say that is the label alone ends the shot before the label settles (a real render ended ok: false).
test('a number card says the value, then the text, as one sentence; a card from a fact with no value says its text as one; a sentence end is never doubled', () => {
  const factShots = (facts) => draft(baseSpec({ opening: { hook: 'Hi.', facts } })).film.shots.filter((s) => s.id.startsWith('fact-'));
  const [boards, minutes, bare, asked, shout, pause] = factShots([
    { text: 'boards planned this spring', value: 12000, from: 'user' },
    { text: 'minutes to a first shared plan', value: 4, from: 'user' },
    { text: 'No account needed', from: 'user' },
    { text: 'Ready in how many minutes?', value: 4, from: 'user' },
    { text: 'Done!', from: 'user' },
    { text: 'And more...', from: 'user' },
  ]);
  assert.equal(boards.say, '12000 boards planned this spring.');
  assert.equal(boards.label, 'boards planned this spring', 'the label stays the text alone');
  assert.equal(minutes.say, '4 minutes to a first shared plan.');
  assert.equal(bare.say, 'No account needed.');
  assert.equal(asked.say, '4 Ready in how many minutes?');
  assert.equal(shout.say, 'Done!');
  assert.equal(pause.say, 'And more….');
  for (const shot of [boards, minutes, bare, asked, shout, pause]) assert.equal(sentences(shot.say), 1, shot.say);
  // word-checks never flags a fact card: only the walk shots' steps can be placeholders.
  const { film, placeholders } = draft(FULL);
  assert.ok(placeholders.length > 0 && placeholders.every((p) => film.shots[p.shot].show === 'walk'), JSON.stringify(placeholders));
  assert.deepEqual(wordNotes({ shots: film.shots, placeholders }).filter((n) => /fact-|shots\[[12]\]/.test(n)), []);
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
  assert.equal(fact.say, `5 ${text}.`);
});

// ---- the studio default: a spec with no look drafts studio (16:9 takes only; recaps, stills and 9:16 keep keynote) ----

const STUDIO_FULL = baseSpec({ ...FULL, look: undefined });
const studio = (over = {}) => draft(baseSpec({ ...FULL, look: undefined, ...over }));

test('with no look the film is studio: no hook or chapter card, bleed walk shots, voice, captions, sound on, one hard cut', () => {
  const { film, notes } = draft(STUDIO_FULL);
  assert.deepEqual(film.shots.map((s) => s.id), ['fact-1', 'fact-2', 'uc-a', 'uc-b', 'close']);
  assert.deepEqual({ version: film.version, mode: film.mode, look: film.look, format: film.format, accent: film.accent, cut: film.cut, captions: film.captions, sound: film.sound }, { version: 2, mode: 'pro', look: 'studio', format: '16:9', accent: '#1f6feb', cut: 'cut', captions: true, sound: 'on' });
  assert.deepEqual(film.voice, { name: 'af_heart' });
  assert.deepEqual(film.music, { bed: 'drift' });
  assert.deepEqual(film.shots.filter((s) => Object.hasOwn(s, 'cut')), [], 'the root cut makes every seam hard; no shot has its own');
  for (const walk of walks(film)) {
    assert.equal(walk.frame, 'bleed', walk.id);
    for (const key of ['title', 'lift', 'stops']) assert.equal(Object.hasOwn(walk, key), false, `${walk.id} has no ${key}`);
  }
  assert.equal(film.shots.some((s) => s.id.startsWith('ch-') || s.id === 'hook'), false);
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

test('a chunked use case has no chapter card; with one use case there is no chip either', () => {
  const { film } = longUseCase(20, { look: undefined });
  const ids = film.shots.map((s) => s.id);
  assert.deepEqual(ids.slice(0, 2), ['uc-a', 'uc-a-2']);
  assert.equal(ids.some((id) => id.startsWith('ch-')), false);
  assert.equal(walks(film).flatMap((s) => s.supers ?? []).some((s) => s.place === 'chip'), false);
});

test('a studio film with no opening starts on the first walk shot, which takes no cut', () => {
  const { film } = studio({ opening: undefined, ending: { ask: 'Go' } });
  assert.deepEqual(film.shots.map((s) => s.id), ['uc-a', 'uc-b', 'close']);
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

test('studio: the placeholders\' shot index counts the facts that stay cards and no hook or chapter card', () => {
  const { film, placeholders } = draft(withLines({ open: { say: 'Start here.' }, card: { say: 'See the card.' }, buy: { say: 'Buy it.' } }, STUDIO_FULL));
  assert.deepEqual(film.shots.map((s) => s.id), ['fact-1', 'fact-2', 'uc-a', 'uc-b', 'close']);
  assert.equal(walks(film)[0].say, 'Start here. See the card. Buy it.');
  assert.deepEqual(placeholders, [{ shot: 3, sentence: 1 }, { shot: 3, sentence: 2 }]);
});

test('with every step written there are no placeholders and no word note', () => {
  const lines = Object.fromEntries(ROWS.map((r) => [r.id, { say: `Do ${r.id}.` }]));
  const { film, placeholders } = draft(withLines(lines));
  assert.deepEqual(placeholders, []);
  assert.deepEqual(wordNotes({ shots: film.shots, placeholders }), []);
});

test('a written say with no sentence end gets a full stop, a trailing ellipsis too; each line is one sentence, so the later placeholders number on', () => {
  const { film, placeholders } = draft(withLines({ open: { say: 'Start here' }, card: { say: 'Wait...' } }));
  const [a] = walks(film);
  assert.equal(a.say, 'Start here. Wait…. Click Name buy.');
  assert.equal(sentences(a.say), a.steps.length, 'make-motion counts one sentence a step');
  assert.deepEqual(placeholders.filter((p) => p.shot === 3), [{ shot: 3, sentence: 3 }]);
});

test('wordNotes on a draft names the placeholders of a shot by their shot', () => {
  const lines = { card: { say: 'Find any order.' } };
  const { film, placeholders } = draft(withLines(lines));
  const notes = wordNotes({ shots: film.shots, placeholders });
  assert.ok(notes.includes('shots[3].say: 2 placeholder sentences: write them for the viewer'), notes.join('|'));
});

// ---- supers: the words ride on the product, not on cards (the walk's `supers`, studio only) ----

const HOOK_ONLY = baseSpec({ look: undefined, opening: { hook: 'Buying is *quick*.' }, ending: { ask: 'Try it today' } });
const supersOf = (film, id) => film.shots.find((s) => s.id === id).supers;

test('the studio hook is a lower super on the first step of the first walk shot, with no opening statement; the chapters are chips', () => {
  const { film, notes } = draft(HOOK_ONLY);
  assert.deepEqual(film.shots.map((s) => s.id), ['uc-a', 'uc-b', 'close']);
  assert.equal(film.shots.some((s) => s.show === 'statement'), false);
  assert.deepEqual(supersOf(film, 'uc-a'), [
    { text: 'Buying is quick.', step: 'open', place: 'lower' },
    { text: '1 of 2 · Buy a thing', step: 'open', place: 'chip' },
  ]);
  assert.deepEqual(supersOf(film, 'uc-b'), [{ text: '2 of 2 · Check the cart', step: 'open2', place: 'chip' }]);
  assert.equal(notes.some((n) => /stays a card/.test(n)), false, notes.join('|'));
});

test('a hook over 42 characters keeps its opening card, with the note', () => {
  const hook = 'Everything you buy arrives in two days, guaranteed.';
  assert.ok(hook.length > 42);
  const { film, notes } = draft(baseSpec({ ...HOOK_ONLY, opening: { hook } }));
  assert.deepEqual(film.shots[0], { id: 'hook', show: 'statement', say: hook });
  assert.ok(notes.includes('hook is over 42 characters: it stays a card'), notes.join('|'));
  assert.equal(supersOf(film, 'uc-a').some((s) => s.place === 'lower'), false);
  assert.equal(draft(HOOK_ONLY).notes.includes('hook is over 42 characters: it stays a card'), false);
});

test('a chip is cut at a word to 42 characters; a title with no word says the use case id; one use case has no chip', () => {
  const title = 'Find any order from the long archive in a second';
  const spec = baseSpec({ ...HOOK_ONLY, useCases: [{ id: 'a', title, steps: [] }, { id: 'b', title: '!!!', steps: [] }] });
  const { film } = draft(spec);
  const chip = supersOf(film, 'uc-a').find((s) => s.place === 'chip').text;
  assert.equal(chip, '1 of 2 · Find any order from the long');
  assert.ok(chip.length <= 42);
  assert.equal(supersOf(film, 'uc-b')[0].text, '2 of 2 · b');
  const one = draft(HOOK_ONLY, { steps: STEPS.slice(0, 3) }).film;
  assert.equal(supersOf(one, 'uc-a').some((s) => s.place === 'chip'), false, 'a use case the take left out leaves one chapter');
});

test('a fact with a step is a beside super on it; a fact with none, over 42 characters or on a step with no box stays a card', () => {
  const facts = [
    { text: 'Three clicks', value: 3, from: 'user', step: 'card' },
    { text: 'No account needed', from: START },
    { text: 'x'.repeat(43), from: 'user', step: 'buy' },
    { text: 'Typed live', from: 'user', step: 'open2' },
  ];
  const { film, notes } = draft(baseSpec({ ...HOOK_ONLY, opening: { hook: 'Hi', facts } }));
  assert.deepEqual(film.shots.map((s) => s.id), ['fact-2', 'fact-3', 'fact-4', 'uc-a', 'uc-b', 'close']);
  assert.ok(supersOf(film, 'uc-a').some((s) => s.step === 'card' && s.place === 'beside' && s.text === '3 Three clicks'), JSON.stringify(supersOf(film, 'uc-a')));
  assert.ok(notes.some((n) => /fact 4 stays a card: step open2 has no box/.test(n)), notes.join('|'));
});

test('a written super is beside its step; on a step with no box it is lower; the hook and a written super on one step both show', () => {
  const lines = { open: { super: 'Start page' }, card: { super: 'Pick one' } };
  const { film } = draft(withLines(lines, HOOK_ONLY));
  assert.deepEqual(supersOf(film, 'uc-a').filter((s) => s.place !== 'chip'), [
    { text: 'Buying is quick.', step: 'open', place: 'lower' },
    { text: 'Pick one', step: 'card', place: 'beside' },
  ]);
  const { notes } = draft(withLines(lines, HOOK_ONLY));
  assert.ok(notes.some((n) => /step open super left out/.test(n)), `the first step has no box, so lower is the hook's: ${notes.join('|')}`);
  const boxed = draft(withLines({ open: { super: 'Start page' } }, HOOK_ONLY), { steps: [stepOf('open', 'goto', true), ...STEPS.slice(1)] }).film;
  assert.deepEqual(supersOf(boxed, 'uc-a').filter((s) => s.step === 'open').map((s) => s.place), ['lower', 'chip', 'beside']);
});

test('a walk shot takes 8 supers: the first 8 in step order stay and a note counts the rest', () => {
  const rows = Array.from({ length: 10 }, (_, i) => row(`s${i}`, 'a'));
  const spec = baseSpec({ useCases: [{ id: 'a', title: 'A', steps: [] }], look: undefined, brief: { lines: Object.fromEntries(rows.map((r) => [r.id, { super: `Note ${r.id}` }])) } });
  const steps = rows.map((r) => stepOf(r.id, 'click', true));
  const { film, notes } = draftFilm({ spec, rows, scout: SCOUT, take: { ...takeOf(spec), steps, planKey: `demo-${planHash(spec, rows)}` } });
  const supers = supersOf(film, 'uc-a');
  assert.equal(supers.length, 8);
  assert.deepEqual(supers.map((s) => s.step), rows.slice(0, 8).map((r) => r.id));
  assert.ok(notes.some((n) => /left out 2 supers/.test(n) && /uc-a/.test(n)), notes.join('|'));
});

test('a fact whose super falls past the cap of 8 goes back to its card, so it is never lost', () => {
  const rows = Array.from({ length: 10 }, (_, i) => row(`s${i}`, 'a'));
  const lines = Object.fromEntries(rows.slice(0, 9).map((r) => [r.id, { super: `Note ${r.id}` }]));
  const opening = { hook: 'Hi', facts: [{ text: 'Last fact', from: 'user', step: 's9' }] };
  const spec = baseSpec({ useCases: [{ id: 'a', title: 'A', steps: [] }], look: undefined, opening, brief: { lines } });
  const steps = rows.map((r) => stepOf(r.id, 'click', true));
  const { film, notes } = draftFilm({ spec, rows, scout: SCOUT, take: { ...takeOf(spec), steps, planKey: `demo-${planHash(spec, rows)}` } });
  assert.equal(supersOf(film, 'uc-a').length, 8);
  assert.equal(JSON.stringify(supersOf(film, 'uc-a')).includes('Last fact'), false);
  assert.deepEqual(film.shots.find((s) => s.id === 'fact-1'), { id: 'fact-1', show: 'statement', say: 'Last fact.' });
  assert.ok(notes.some((n) => /fact 1 stays a card: .*cap/.test(n)), notes.join('|'));
});

test('a take with no walk shot keeps the hook card; keynote and desk keep the cards and say so', () => {
  const empty = draft(HOOK_ONLY, { steps: [] });
  assert.equal(empty.film.shots[0].id, 'hook');
  for (const look of ['keynote', 'desk']) {
    const { film, notes } = draft(baseSpec({ ...HOOK_ONLY, look, brief: { lines: { card: { super: 'Pick one' } } } }));
    assert.equal(JSON.stringify(film).includes('supers'), false, look);
    assert.equal(film.shots[0].id, 'hook', look);
    assert.ok(notes.includes(`look "${look}" takes no supers: the words stay on cards`), notes.join('|'));
  }
  const spec = baseSpec({ useCases: [FULL.useCases[0]] });
  const rows = ROWS.slice(0, 3);
  const bare = draft(spec, { steps: STEPS.slice(0, 3), planKey: `demo-${planHash(spec, rows)}` }, rows);
  assert.equal(bare.notes.some((n) => /takes no supers/.test(n)), false, 'nothing to place: no note');
});

const NO_SUPERS = /takes no supers: the words stay on cards/;
const noSupersNotes = (look, spec) => draft(baseSpec({ ...spec, look })).notes.filter((n) => NO_SUPERS.test(n));
const leftOutNotes = (look, spec, over = {}) => draft(baseSpec({ ...spec, look }), over).notes.filter((n) => /written supers? (is|are) left out/.test(n));

test('a written super in a look with no supers on a walk is never silent: one note a draft with the count; none when the look takes it or none is written', () => {
  const ending = { ending: { ask: 'Try it today' } };
  const one = { ...ending, brief: { lines: { card: { super: 'Pick one' } } } };
  const two = { ...ending, brief: { lines: { card: { super: 'Pick one' }, buy: { super: 'Then buy' }, field: { super: '  ' }, gone: { super: 'Not in the take' } } } };
  for (const look of ['keynote', 'desk']) {
    assert.deepEqual(leftOutNotes(look, one), [`look "${look}" takes no supers: 1 written super is left out; use --look studio to show them`], look);
    assert.deepEqual(leftOutNotes(look, two), [`look "${look}" takes no supers: 2 written supers are left out; use --look studio to show them`], look);
    assert.deepEqual(leftOutNotes(look, ending), [], `${look}: none written`);
  }
  for (const look of [undefined, 'midnight']) assert.deepEqual(leftOutNotes(look, two), [], `${look}: the look takes supers`);
  const unfinished = leftOutNotes('keynote', one, { steps: STEPS.filter((s) => s.id !== 'card') });
  assert.deepEqual(unfinished, [], 'a step the take did not finish plays nowhere');
});

test('a written super over 42 characters on a walk is never silent: one note a draft with the count, not one a step; an unfinished step is not counted', () => {
  const long = 'x'.repeat(43);
  const overNotes = (lines, over = {}) => draft(withLines(lines, STUDIO_FULL), over).notes.filter((n) => /over 42 characters and (is|are) left out/.test(n));
  assert.deepEqual(overNotes({ card: { super: long } }), ['1 written super is over 42 characters and is left out: shorten it']);
  assert.deepEqual(overNotes({ card: { super: long }, buy: { super: long }, field: { super: 'Fits' } }), ['2 written supers are over 42 characters and are left out: shorten them']);
  assert.deepEqual(overNotes({ card: { super: 'Fits' } }), [], 'none too long: no note');
  assert.deepEqual(overNotes({ card: { super: long } }, { steps: STEPS.filter((s) => s.id !== 'card') }), [], 'a step the take did not finish plays nowhere');
  const { notes } = draft(withLines({ card: { super: long } }, STUDIO_FULL));
  assert.equal(notes.some((n) => /step card super left out/.test(n)), false, 'the count replaces the per-step line');
});

test('the no-supers note is printed only for a card the draft kept that a look with supers would have placed: a hook that fits, or a fact on a step on screen', () => {
  const twoUseCases = { ending: { ask: 'Try it today' } }; // two use cases, no opening: no card was kept
  const longHook = 'This hook is far too long to ride a walk as a super';
  for (const look of ['keynote', 'desk']) {
    assert.deepEqual(noSupersNotes(look, twoUseCases), [], `${look}: two use cases and no opening`);
    assert.deepEqual(noSupersNotes(look, { ...twoUseCases, brief: { lines: { card: { super: 'Pick one' } } } }), [], `${look}: a written super has no card`);
    assert.deepEqual(noSupersNotes(look, { ...twoUseCases, opening: { hook: longHook } }), [], `${look}: a hook over 42 characters is a card in every look`);
    assert.equal(noSupersNotes(look, { ...twoUseCases, opening: { hook: 'Buying is quick.' } }).length, 1, `${look}: the hook card`);
    assert.equal(noSupersNotes(look, { ...twoUseCases, opening: { hook: longHook, facts: [{ text: 'Three clicks', value: 3, from: 'user', step: 'card' }] } }).length, 1, `${look}: a fact with a step`);
    assert.deepEqual(noSupersNotes(look, { ...twoUseCases, opening: { hook: longHook, facts: [{ text: 'Three clicks', value: 3, from: 'user' }] } }), [], `${look}: a fact with no step`);
  }
});

test('every walk shot of the studio draft keeps make-motion\'s super rules: at most 8, one a step and place, 1 to 42 characters, on a step of the shot', () => {
  const { film } = draft(HOOK_ONLY);
  for (const shot of film.shots.filter((s) => s.show === 'walk')) {
    assert.ok(shot.supers.length <= 8);
    const keys = shot.supers.map((s) => `${s.step}|${s.place}`);
    assert.equal(new Set(keys).size, keys.length, 'one super a step and place');
    for (const s of shot.supers) assert.ok(s.text.length >= 1 && s.text.length <= 42 && shot.steps.some((x) => x.id === s.step), JSON.stringify(s));
  }
});

// Pinned from the draft before brief.lines existed: a demo with no lines drafts the same bytes, film and notes. Both pins were taken again when the
// words moved onto the walk (keynote: the draft is the old one plus the note `look "keynote" takes no supers: the words stay on cards`; studio: no
// hook or chapter statement, and the walk shots carry the hook and the chips as `supers`). Both were taken again when a fact card's `say` became a sentence
// (`3 Three clicks.`, `No account needed.`); the only bytes that moved are those two says (checked by restoring the old says and matching the old digests).
const PINNED = { keynote: 'cf0685c88598e4f1708c050fa258b24fa765b9dba3926425401284b9b4e706f2', studio: 'a9f0addd28fdcb0d202530b835d1a04899900ab3c7693d7757ce8f75f83c9e78' };
const digest = ({ film, notes }) => crypto.createHash('sha256').update(JSON.stringify({ film, notes })).digest('hex');

test('with no brief.lines the film and its notes are byte for byte what they were', () => {
  const noLines = [draft(FULL), draft(STUDIO_FULL), draft(withLines({}, FULL)), draft(baseSpec({ ...FULL, brief: { product: 'A shop', length: 'short' } }))].map(digest);
  assert.deepEqual(noLines, [PINNED.keynote, PINNED.studio, PINNED.keynote, PINNED.keynote]);
});

// ---- more looks: `--look`, the audience's recommendation and the studio family (midnight, terminal and spark draw a walk the way studio does) ----

const NEW_LOOKS = ['midnight', 'terminal', 'spark'];
const withOptions = (spec, options) => draftFilm({ spec, rows: ROWS, scout: SCOUT, take: takeOf(spec) }, options);
const experimental = (look) => `look "${look}" is experimental: pass --look keynote for a listed look`;
const audience = (who, over = STUDIO_FULL) => baseSpec({ ...over, brief: { audience: { who } } });

test('a new look drafts the film as studio does: the same shots, supers, spots, root cut, captions and sound, with its own look name and the experimental note', () => {
  const base = draft(STUDIO_FULL);
  for (const look of NEW_LOOKS) {
    const { film, notes } = withOptions(STUDIO_FULL, { look });
    assert.equal(film.look, look);
    assert.deepEqual({ ...film, look: 'studio' }, base.film, look);
    assert.ok(notes.includes(experimental(look)), notes.join('|'));
    assert.equal(notes.includes(STUDIO_NOTE), false, look);
    assert.deepEqual(notes.filter((n) => n !== experimental(look)), base.notes.filter((n) => n !== STUDIO_NOTE), look);
  }
});

test('a demo.json naming a new look drafts it with no flag; the flag wins over demo.json, and studio asked for by name is the listed look with its own note', () => {
  for (const look of NEW_LOOKS) assert.equal(draft(baseSpec({ ...FULL, look })).film.look, look, look);
  assert.equal(withOptions(baseSpec({ ...FULL, look: 'desk' }), { look: 'terminal' }).film.look, 'terminal');
  const named = withOptions(baseSpec({ ...FULL, look: 'desk' }), { look: 'studio' });
  assert.equal(named.film.look, 'studio');
  assert.ok(named.notes.includes(STUDIO_NOTE));
  assert.equal(named.notes.some((n) => /is experimental: pass/.test(n)), false);
});

test('a film in keynote or desk by --look keeps its form and has no experimental note', () => {
  for (const look of ['keynote', 'desk']) {
    const { film, notes } = withOptions(STUDIO_FULL, { look });
    assert.equal(film.look, look);
    assert.equal(walks(film)[0].frame, 'window', look);
    assert.equal(notes.some((n) => /is experimental/.test(n)), false, look);
  }
});

test('a demo.json look outside the film looks (a stills look) draws the film in studio and says the look draws no walk', () => {
  for (const look of ['cosmos', 'ledger', 'poster']) {
    const { film, notes } = draft(baseSpec({ ...FULL, look }));
    assert.equal(film.look, 'studio', look);
    assert.equal(walks(film)[0].frame, 'bleed', look);
    assert.ok(notes.includes(`look "${look}" draws no walk: the film uses studio`), notes.join('|'));
    assert.ok(notes.includes(STUDIO_NOTE), 'the film is a studio film');
  }
  assert.equal(draft(STUDIO_FULL).notes.some((n) => /draws no walk/.test(n)), false);
});

test('with no --look and no demo.json look, the audience recommends: executive midnight, developer terminal, social spark, with the experimental note', () => {
  for (const [who, look] of [['executive', 'midnight'], ['developer', 'terminal'], ['social', 'spark']]) {
    const { film, notes } = draft(audience(who));
    assert.equal(film.look, look, who);
    assert.ok(notes.includes(experimental(look)), notes.join('|'));
    assert.equal(film.shots.filter((s) => s.show === 'walk')[0].frame, 'bleed', who);
  }
});

test('end-user and buyer, and a brief with no audience, draft the same bytes as no brief at all (the pinned studio film)', () => {
  const same = [STUDIO_FULL, audience('end-user'), audience('buyer'), baseSpec({ ...STUDIO_FULL, brief: { audience: { where: 'website' } } })].map((spec) => digest(draft(spec)));
  assert.deepEqual(same, Array(4).fill(PINNED.studio));
});

test('the recommendation yields to --look, and to a look demo.json names', () => {
  assert.equal(withOptions(audience('executive'), { look: 'desk' }).film.look, 'desk');
  assert.equal(draft(audience('executive', baseSpec({ ...FULL, look: 'keynote' }))).film.look, 'keynote');
  assert.equal(draft(audience('social', baseSpec({ ...FULL, look: 'studio' }))).film.look, 'studio');
});
