// draftPromo on hand-made inputs: shot order, the screen stills and their parts, the options, the limits, and the refusals. No frame is opened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { draftPromo, PROMO_STEPS_MAX, PROMO_STEPS_DEFAULT } from '../scripts/lib/promo-draft.mjs';
import { BUDGETS } from '../scripts/lib/length.mjs';
import { chapterChip } from '../scripts/lib/draft-supers.mjs';
import { planHash } from '../scripts/lib/plan-rows.mjs';
import { Refused } from '../scripts/lib/demo-out.mjs';
import { STUDIO_NOTE } from '../scripts/lib/schema.mjs';
import { recapShot } from '../scripts/lib/promo-recap.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { parseSay } = await import(pathToFileURL(path.join(SKILL, '..', 'make-motion', 'engine', 'script', 'say.mjs')).href);
const sentences = (say) => parseSay(say).tokens.filter((t) => t.sentenceEnd).length;

const START = 'https://shop.example.test/';
const VIEW = { width: 960, height: 540 };
const row = (id, useCase, over = {}) => ({ id, useCase, do: 'click', page: START, effect: 'look', target: { id: null, role: 'button', name: `Name ${id}`, css: `#${id}` }, control: { kind: 'button', href: null, formAction: null, formMethod: null }, value: null, intent: null, address: null, ...over });
const BOX = { x: 100, y: 120, width: 200, height: 60 };
// startFrame and actFrame default to the picture of the settled index (frame k is frames[k - 1]), so a step that sets none shows its settled frame.
const stepOf = (id, doVerb, over = {}) => ({ id, do: doVerb, hasBox: true, settledIndex: 0, startFrame: (over.settledIndex ?? 0) + 1, actFrame: (over.settledIndex ?? 0) + 1, boxMoved: false, box: BOX, textPx: 20, ...over });
const goto = (id) => stepOf(id, 'goto', { hasBox: false, box: null, textPx: null });
const FRAMES = Array.from({ length: 12 }, (_, i) => `${String(i).padStart(15, '0')}${(i % 10).toString(16)}.png`);
const ROWS = [
  row('open', 'a', { do: 'goto', target: null, control: null, address: START }),
  row('card', 'a', { do: 'hover' }),
  row('buy', 'a'),
  row('open2', 'b', { do: 'goto', target: null, control: null, address: `${START}cart` }),
  row('field', 'b', { do: 'type', value: 'Ada' }),
  row('pay', 'c'),
];
const STEPS = [goto('open'), stepOf('card', 'hover', { settledIndex: 1 }), stepOf('buy', 'click', { settledIndex: 2 }), goto('open2'), stepOf('field', 'type', { settledIndex: 4 }), stepOf('pay', 'click', { settledIndex: 5 })];
const baseSpec = (over = {}) => ({
  version: 1,
  source: { url: START },
  rights: 'own',
  useCases: [{ id: 'a', title: 'Buy a thing', steps: [] }, { id: 'b', title: 'Check the cart', steps: [] }, { id: 'c', title: 'Pay', steps: [] }],
  ...over,
});
const SCOUT = { pages: [{ url: START }, { url: `${START}cart` }] };
const takeOf = (spec, rows, over = {}) => ({ dir: '/x/demo/take-3', signedIn: false, stoppedAt: null, skipped: [], frames: FRAMES, viewport: VIEW, steps: STEPS, planKey: `demo-${planHash(spec, rows)}`, ...over });
const promo = (spec, over = {}, options = {}, rows = ROWS) => draftPromo({ spec, rows, scout: SCOUT, take: takeOf(spec, rows, over) }, options);
const screens = (film) => film.shots.filter((s) => s.show === 'screen');
const FULL = baseSpec({ opening: { hook: 'Buying is *quick*.', facts: [{ text: 'Three clicks', value: 3, from: 'user' }] }, ending: { ask: 'Try it today' }, brand: { name: 'Shop', accent: '#1f6feb' } });

// A wide use case: n boxed click steps in use case 'a' only.
function many(n) {
  const rows = Array.from({ length: n }, (_, i) => row(`s${i}`, 'a'));
  const spec = baseSpec({ useCases: [{ id: 'a', title: 'A', steps: [] }], opening: { hook: 'Hello there' } });
  return { spec, rows, steps: rows.map((r, i) => stepOf(r.id, 'click', { settledIndex: i })) };
}

test('the shot order is step-1.., recap, close (the hook is a super on the first screen); the root is 9:16 keynote with the pulse bed and the made voice, no cues', () => {
  const { film } = promo(FULL);
  assert.deepEqual(film.shots.map((s) => s.id), ['step-1', 'step-2', 'recap', 'close']);
  assert.deepEqual({ version: film.version, mode: film.mode, look: film.look, format: film.format, accent: film.accent }, { version: 2, mode: 'pro', look: 'keynote', format: '9:16', accent: '#1f6feb' });
  assert.deepEqual(film.music, { bed: 'pulse' });
  assert.deepEqual(film.voice, { name: 'af_heart' });
  assert.equal(Object.hasOwn(film, 'sound'), false);
  assert.equal(Object.hasOwn(film, 'captions'), false, 'captions stay off for stills');
  assert.equal(film.shots.some((s) => s.show === 'statement'), false, 'no hook statement');
  assert.deepEqual(film.shots.at(-1), { id: 'close', show: 'end', cut: 'cut', say: 'That is Shop.', ask: 'Try it today', mark: 'Shop' });
});

test('the hook is a lower super on the first screen, which then takes no cut; a hook over 42 characters stays a statement with the note', () => {
  const { film, notes } = promo(FULL);
  const [first, second] = screens(film);
  assert.deepEqual(first.supers, [{ text: 'Buying is quick.', place: 'lower' }]);
  assert.equal(Object.hasOwn(first, 'cut'), false, 'the first screen is the first shot');
  assert.equal(second.cut, 'cut');
  assert.equal(Object.hasOwn(second, 'supers'), false);
  const hook = 'Everything you buy arrives in two days, guaranteed.';
  const long = promo(baseSpec({ ...FULL, opening: { hook } }));
  assert.deepEqual(long.film.shots[0], { id: 'hook', show: 'statement', say: hook });
  assert.ok(long.notes.includes('hook is over 42 characters: it stays a card'), long.notes.join('|'));
  assert.equal(Object.hasOwn(screens(long.film)[0], 'supers'), false);
  assert.equal(screens(long.film)[0].cut, 'cut');
});

test('a written super is a lower super on its screen, after the hook on the first; desk takes them too', () => {
  const spec = baseSpec({ ...FULL, look: 'desk', brief: { lines: { card: { super: 'Pick one' }, buy: { super: 'One click' } } } });
  const [first, second] = screens(promo(spec).film);
  assert.deepEqual(first.supers, [{ text: 'Buying is quick.', place: 'lower' }, { text: 'Pick one', place: 'lower' }]);
  assert.deepEqual(second.supers, [{ text: 'One click', place: 'lower' }]);
});

test('a screen shot is the settled frame of its step in the take folder, the window frame, the grown box as the part, its sentence, a hard cut', () => {
  const [, first] = screens(promo(FULL).film);
  assert.deepEqual(Object.keys(first).sort(), ['cut', 'frame', 'id', 'regions', 'say', 'show', 'src', 'zoom'], 'the sentence sets the length: a shot takes say or hold, never both');
  assert.deepEqual([first.show, first.src, first.frame, first.zoom, first.say, first.cut], ['screen', `take-3/frames/${FRAMES[2]}`, 'window', 'part', 'Click Name buy.', 'cut']);
  assert.deepEqual(Object.keys(first.regions), ['part']);
  assert.equal(first.regions.part.length, 4);
  assert.ok(first.regions.part[2] * 960 >= 320 - 0.1, 'grown to the 9:16 minimum');
});

test('no screen shot has a title: keynote at 9:16 makes a titled screen one whole card with no enlarged part', () => {
  for (const format of ['9:16', '16:9']) for (const s of screens(promo({ ...FULL, look: 'keynote' }, {}, { format }).film)) assert.equal(Object.hasOwn(s, 'title'), false, s.id);
});

test('format 16:9 is kept and grows the part to its own minimum', () => {
  const { film } = promo({ ...FULL, look: 'keynote' }, {}, { format: '16:9' });
  assert.equal(film.format, '16:9');
  assert.ok(screens(film)[0].regions.part[2] * 960 >= 480 - 0.1);
});

test('a look from the plan is carried over', () => {
  assert.equal(promo(baseSpec({ ...FULL, look: 'desk' })).film.look, 'desk');
});

test('the hook is the opening hook only: facts are left out with a note', () => {
  const { film, notes } = promo(FULL);
  assert.equal(film.shots.some((s) => s.id.startsWith('fact')), false);
  assert.ok(notes.some((n) => /facts are left out/.test(n)), notes.join('|'));
});

test('with no opening there is no hook, a note says so, and the first screen is the film\'s first shot with no cut (make-motion refuses one there)', () => {
  const { film, notes } = promo(baseSpec({ ending: { ask: 'Go' } }));
  assert.equal(film.shots[0].id, 'step-1');
  assert.equal(Object.hasOwn(film.shots[0], 'cut'), false);
  assert.equal(film.shots[1].cut, 'cut');
  assert.ok(notes.some((n) => /no opening/.test(n)), notes.join('|'));
});

test('the default is one use case, the first with a usable step; the others are left out with a note', () => {
  const { film, notes, uses } = promo(FULL);
  assert.deepEqual(screens(film).map((s) => s.src.split('/').at(-1)), [FRAMES[1], FRAMES[2]], 'card and buy of a');
  assert.deepEqual(uses, [{ id: 'a', steps: 2 }]);
  for (const id of ['b', 'c']) assert.ok(notes.some((n) => n.startsWith(`use case ${id} left out`) && /one use case/.test(n) && /--uses/.test(n)), notes.join('|'));
});

test('the default use case is the first story\'s when it has a step to show, else the first use case with one', () => {
  const story = (useCase) => ({ brief: { stories: [{ useCase, why: 'Why it matters.' }] } });
  const idsOf = (spec) => promo({ ...FULL, ...spec }).uses.map((u) => u.id);
  assert.deepEqual(idsOf(story('b')), ['b']);
  assert.deepEqual(idsOf(story('c')), ['c']);
  assert.deepEqual(idsOf({}), ['a'], 'no story: the first use case');
  const noBox = STEPS.map((s) => (s.id === 'field' ? goto('field') : s));
  const rows = ROWS.map((r) => (r.id === 'field' ? row('field', 'b', { do: 'goto', target: null, control: null, address: START }) : r));
  const fallback = promo({ ...FULL, ...story('b') }, { steps: noBox }, {}, rows);
  assert.deepEqual(fallback.uses.map((u) => u.id), ['a'], 'the story\'s use case has no step to show: the first use case with one');
  assert.ok(fallback.notes.includes('use case b left out: the take has no step of it with a box on screen'), fallback.notes.join('|'));
});

test('--uses picks the named use cases in that order', () => {
  const { film } = promo(FULL, {}, { uses: ['b'] });
  assert.deepEqual(screens(film).map((s) => s.src.split('/').at(-1)), [FRAMES[4]]);
  const two = promo(FULL, {}, { uses: ['c', 'a'] }).film;
  assert.deepEqual(screens(two).map((s) => s.src.split('/').at(-1)), [FRAMES[5], FRAMES[1], FRAMES[2]]);
});

test('uses naming an unknown use case, three use cases or a repeat is refused with the ids the plan has', () => {
  for (const uses of [['zz'], ['a', 'b', 'c'], ['a', 'a'], []]) {
    assert.throws(() => promo(FULL, {}, { uses }), (e) => e instanceof Refused && e.errors[0].path === 'uses', JSON.stringify(uses));
  }
  assert.throws(() => promo(FULL, {}, { uses: ['zz'] }), (e) => /a, b, c/.test(e.message));
});

test('a named use case with no usable step is refused', () => {
  assert.throws(() => promo(FULL, { steps: STEPS.slice(0, 3) }, { uses: ['b'] }), (e) => e instanceof Refused && e.errors[0].path === 'uses' && /use case b/.test(e.message));
});

test('a format other than 9:16 and 16:9 is refused', () => {
  assert.throws(() => promo(FULL, {}, { format: '4:5' }), (e) => e instanceof Refused && e.errors[0].path === 'format');
});

test('8 usable steps give 4 screen shots (the teaser budget) and one note naming the rest', () => {
  const { spec, rows, steps } = many(8);
  const { film, notes } = promo(spec, { steps }, {}, rows);
  assert.equal(PROMO_STEPS_DEFAULT, BUDGETS.teaser.steps);
  assert.equal(PROMO_STEPS_DEFAULT, 4);
  assert.equal(screens(film).length, 4);
  assert.ok(notes.some((n) => /at most 4/.test(n) && /s4/.test(n) && /s7/.test(n) && !/s3/.test(n)), notes.join('|'));
});

test('one named use case holds 4 steps, like the default', () => {
  const { spec, rows, steps } = many(8);
  assert.equal(screens(promo(spec, { steps }, { uses: ['a'] }, rows).film).length, 4);
});

test('a take with no boxed step is refused with the message that says so, not an empty promo', () => {
  const steps = STEPS.map((s) => ({ ...s, hasBox: false, box: null }));
  assert.throws(() => promo(FULL, { steps }), (e) => e instanceof Refused && /a promo needs at least one step with a box on screen; the chosen use cases have none/.test(e.message));
});

test('a box mostly off the page is skipped with a note, never a region outside 0..1', () => {
  const steps = STEPS.map((s) => (s.id === 'card' ? { ...s, box: { x: 900, y: 100, width: 200, height: 50 } } : s));
  const { film, notes } = promo(FULL, { steps });
  assert.equal(screens(film).length, 1);
  assert.ok(notes.some((n) => /step card/.test(n) && /off screen/.test(n)), notes.join('|'));
  for (const s of screens(film)) for (const f of s.regions.part) assert.ok(f >= 0 && f <= 1);
});

test('a step with no box is named in the notes', () => {
  const steps = STEPS.map((s) => (s.id === 'card' ? { ...s, hasBox: false, box: null } : s));
  assert.ok(promo(FULL, { steps }).notes.some((n) => /step card left out/.test(n) && /no box/.test(n)));
});

test('page text that would show under 26 px is named in the notes', () => {
  const steps = STEPS.map((s) => (s.id === 'buy' ? { ...s, box: { x: 20, y: 20, width: 900, height: 300 }, textPx: 12 } : s));
  const { notes } = promo(FULL, { steps });
  assert.ok(notes.some((n) => /^step buy: page text shows at about \d+ px, under 26/.test(n)), notes.join('|'));
});

test('a skipped use case adds one note: use case <id> skipped from row <row>: <reason>', () => {
  const { notes } = promo(baseSpec(), { skipped: [{ useCase: 'b', row: 'pay', reason: 'no match' }] });
  assert.ok(notes.includes('use case b skipped from row pay: no match'), notes.join('|'));
  assert.ok(!promo(baseSpec()).notes.some((n) => /skipped from/.test(n)));
});

test('a take that stopped names the row; a missing ending is noted', () => {
  const { notes } = promo(baseSpec({ opening: { hook: 'Hi there' } }), { stoppedAt: 'pay' });
  assert.ok(notes.some((n) => /stopped at row pay/.test(n)));
  assert.ok(notes.some((n) => /no ending/.test(n)));
});

test('a third-party promo has no accent and closes on the Source: credit', () => {
  const { film } = promo(baseSpec({ rights: 'third-party', brand: { name: 'Shop', accent: '#1f6feb' }, ending: { ask: 'See it' } }));
  assert.equal(Object.hasOwn(film, 'accent'), false);
  assert.equal(film.shots.at(-1).mark, 'Source: shop.example.test');
  assert.equal(film.shots.at(-1).show, 'end');
});

test('a changed brand, a step the plan lacks and an unread fact page are refused as the draft film refuses them', () => {
  const taken = takeOf(FULL, ROWS);
  const changed = baseSpec({ ...FULL, brand: { name: 'Shop', accent: '#ff0000' } });
  assert.throws(() => draftPromo({ spec: changed, rows: ROWS, scout: SCOUT, take: taken }), (e) => e instanceof Refused && e.errors[0].path === 'take.planKey');
  assert.throws(() => promo(FULL, { steps: [...STEPS, stepOf('ghost', 'click')] }), (e) => e.errors.some((x) => /step ghost/.test(x.message)));
  const bad = baseSpec({ opening: { hook: 'Hi', facts: [{ text: 'Seen', from: `${START}elsewhere` }] } });
  assert.throws(() => promo(bad), (e) => e.errors[0].path === 'opening.facts[0].from');
});

test('page text reaches the stills promo only in the spoken `say` of its screens, never in another field, a caption or a note', () => {
  const rows = ROWS.map((r) => (r.id === 'field' ? { ...r, value: 'SECRET-TYPED-VALUE' } : r.target ? { ...r, target: { ...r.target, name: 'SECRET-CONTROL-NAME' } } : r));
  const spec = FULL;
  const { film, notes } = draftPromo({ spec, rows, scout: SCOUT, take: takeOf(spec, rows) });
  assert.match(screens(film)[0].say, /SECRET-CONTROL-NAME/);
  const stripped = { ...film, shots: film.shots.map(({ say, ...rest }) => (rest.show === 'screen' ? rest : { say, ...rest })) };
  assert.doesNotMatch(JSON.stringify(stripped) + notes.join(' '), /SECRET/);
  assert.equal(Object.hasOwn(film, 'captions'), false, 'the spoken names are not burned on screen');
});

test('a goto step is not a skipped step: it gets no note', () => {
  const { notes } = promo(baseSpec());
  assert.equal(notes.some((n) => n.includes('step open ') || n.includes('step open2 ')), false);
});

test('uses lists each chosen use case with the steps the promo holds of it, after the cap', () => {
  assert.deepEqual(promo(FULL, {}, { uses: ['a', 'b'] }).uses, [{ id: 'a', steps: 2 }, { id: 'b', steps: 1 }]);
  const { spec, rows, steps } = many(PROMO_STEPS_MAX + 2);
  assert.deepEqual(promo(spec, { steps }, {}, rows).uses, [{ id: 'a', steps: PROMO_STEPS_DEFAULT }]);
});

// ---- Fix A: the picture of a step ----

const LONG = Array.from({ length: 20 }, (_, i) => String(i).padStart(15, '0') + (i % 10).toString(16) + '.png');
const srcOf = (film, k = 0) => screens(film)[k].src.split('/').at(-1);
const oneStep = (doVerb, over, rowOver = {}) => {
  const rows = [row('s', 'a', { do: doVerb, ...rowOver })];
  const spec = baseSpec({ useCases: [{ id: 'a', title: 'A', steps: [] }] });
  const steps = [stepOf('s', doVerb, { settledIndex: 9, startFrame: 4, actFrame: 8, ...over })];
  return promo(spec, { steps, frames: LONG }, {}, rows).film;
};

test('a click or press on a link or a form control shows the frame the act began at (actFrame): the settled frame may be another page', () => {
  const link = { control: { kind: 'link', href: 'https://shop.example.test/next', formAction: null, formMethod: null } };
  const form = { control: { kind: 'button', href: null, formAction: 'https://shop.example.test/pay', formMethod: 'post' } };
  assert.equal(srcOf(oneStep('click', {}, link)), LONG[7]);
  assert.equal(srcOf(oneStep('press', {}, form)), LONG[7]);
});

test('a click or press on a plain button keeps its settled result', () => {
  assert.equal(srcOf(oneStep('click')), LONG[9]);
  assert.equal(srcOf(oneStep('press')), LONG[9]);
});

test('a step whose box moved shows startFrame, where the box was; this wins over the verb', () => {
  assert.equal(srcOf(oneStep('click', { boxMoved: true })), LONG[3]);
  assert.equal(srcOf(oneStep('hover', { boxMoved: true })), LONG[3]);
});

test('hover, type, select and show keep their settled result', () => {
  for (const verb of ['hover', 'type', 'select', 'show']) assert.equal(srcOf(oneStep(verb)), LONG[9], verb);
});

test('frame 0 (before the first picture) reads as the first picture', () => {
  assert.equal(srcOf(oneStep('click', { boxMoved: true, startFrame: 0 })), LONG[0]);
});

// ---- Fix C: two named use cases share the 6 slots ----

function twoUses(nA, nB, options = {}) {
  const rows = [...Array.from({ length: nA }, (_, i) => row('a' + i, 'a')), ...Array.from({ length: nB }, (_, i) => row('b' + i, 'b'))];
  const spec = baseSpec({ useCases: [{ id: 'a', title: 'A', steps: [] }, { id: 'b', title: 'B', steps: [] }] });
  const steps = rows.map((r, i) => stepOf(r.id, 'click', { settledIndex: i }));
  return promo(spec, { steps, frames: LONG }, { uses: ['a', 'b'], ...options }, rows);
}

test('a use case of 7 steps and one of 2: a gets 3 and the 1 b cannot use, b gets 2; the note names the 3 left out', () => {
  const { film, uses, notes } = twoUses(7, 2);
  assert.deepEqual(uses, [{ id: 'a', steps: 4 }, { id: 'b', steps: 2 }]);
  assert.deepEqual(screens(film).map((s) => s.src.split('/').at(-1)), [0, 1, 2, 3, 7, 8].map((i) => LONG[i]), 'grouped by use case, in take order');
  assert.ok(notes.some((n) => /at most 6/.test(n) && n.endsWith('left out a4, a5, a6')), notes.join('|'));
});

test('two named use cases hold 6 steps in all', () => {
  assert.equal(PROMO_STEPS_MAX, 6);
  assert.equal(screens(twoUses(7, 7).film).length, 6);
});

test('6 steps and 6 steps give 3 and 3; 2 and 7 give 2 and 4; 1 and 7 give 1 and 5', () => {
  assert.deepEqual(twoUses(6, 6).uses, [{ id: 'a', steps: 3 }, { id: 'b', steps: 3 }]);
  assert.deepEqual(twoUses(2, 7).uses, [{ id: 'a', steps: 2 }, { id: 'b', steps: 4 }]);
  assert.deepEqual(twoUses(1, 7).uses, [{ id: 'a', steps: 1 }, { id: 'b', steps: 5 }]);
});

test('--uses b,a keeps that order and the same sharing; no chosen use case is held at 0 steps', () => {
  const { film, uses } = twoUses(7, 2, { uses: ['b', 'a'] });
  assert.deepEqual(uses, [{ id: 'b', steps: 2 }, { id: 'a', steps: 4 }]);
  assert.deepEqual(screens(film).map((s) => s.src.split('/').at(-1)), [7, 8, 0, 1, 2, 3].map((i) => LONG[i]));
  assert.ok(uses.every((u) => u.steps > 0));
});

test('a step showing the same picture and part as the step before it is left out with a note, and its slot is freed', () => {
  // card is a hover settled on frame 2; buy is a link click, so it shows its act frame, also frame 2, with the same box.
  const rows = ROWS.map((r) => (r.id === 'buy' ? { ...r, control: { kind: 'link', href: START, formAction: null, formMethod: null } } : r));
  const steps = STEPS.map((s) => (s.id === 'buy' ? { ...s, actFrame: 2 } : s));
  const { film, notes } = promo(FULL, { steps }, { uses: ['a', 'b'] }, rows);
  assert.deepEqual(screens(film).map((s) => s.src.split('/').at(-1)), [FRAMES[1], FRAMES[4]]);
  assert.ok(notes.some((n) => n === 'step buy left out: it shows the same picture as step card'), notes.join('|'));
});

// ---- The 16:9 studio promo ----

const WIDE = { format: '16:9' };
const WIDE_TWO = { ...WIDE, uses: ['a', 'b'] };
const walksOf = (film) => film.shots.filter((s) => s.show === 'walk');

test('a default 16:9 studio promo is one walk of the first use case: the hook is a super on it, no chapter chip, the close; a promo of two names both', () => {
  const { film, uses } = promo(FULL, {}, WIDE);
  assert.deepEqual(film.shots.map((s) => s.id), ['uc-a', 'close']);
  assert.deepEqual(film.shots[0].supers, [{ text: 'Buying is quick.', step: 'card', place: 'lower' }], 'no chip with one use case');
  assert.deepEqual(uses, [{ id: 'a', steps: 2 }]);
});

test('the studio promo hook is a lower super on the first step of the first walk; over 42 characters it stays a statement, with the note, and the walks shift down', () => {
  const hook = 'Everything you buy arrives in two days, guaranteed.';
  const { film, notes, placeholders } = promo(baseSpec({ ...FULL, opening: { hook } }), {}, WIDE_TWO);
  assert.deepEqual(film.shots.map((s) => s.id), ['hook', 'uc-a', 'uc-b', 'close']);
  assert.deepEqual(film.shots[0], { id: 'hook', show: 'statement', say: hook });
  assert.ok(notes.includes('hook is over 42 characters: it stays a card'), notes.join('|'));
  assert.deepEqual(walksOf(film).map((w) => w.supers.map((s) => s.place)), [['chip'], ['chip']], 'a chip each, no hook super');
  assert.deepEqual(placeholders, [{ shot: 1, sentence: 1 }, { shot: 1, sentence: 2 }, { shot: 2, sentence: 1 }], 'indexes count the hook card');
  const named = promo(FULL, {}, { ...WIDE, uses: ['b', 'a'] }).film;
  assert.equal(named.shots[0].supers.find((s) => s.place === 'lower').step, 'field', 'the hook is on the first walk played, on its first step');
  assert.equal(promo(FULL, {}, WIDE_TWO).notes.includes('hook is over 42 characters: it stays a card'), false);
});

test('a 16:9 promo with no look is the studio promo: walk excerpts of at most 2 steps with a spot, the hook and a chapter chip on supers, the close', () => {
  const { film, notes } = promo(FULL, {}, WIDE_TWO);
  assert.deepEqual(film.shots.map((s) => s.id), ['uc-a', 'uc-b', 'close']);
  const walks = walksOf(film);
  for (const w of walks) {
    assert.ok(w.steps.length <= 2, w.id);
    assert.equal(w.frame, 'bleed');
    assert.equal(w.spot.length, 1);
    assert.equal(sentences(w.say), w.steps.length, w.say);
    assert.equal(w.src, 'take-3');
  }
  assert.deepEqual(walks.map((w) => w.steps.map((s) => s.id)), [['card', 'buy'], ['field']]);
  assert.deepEqual(walks[0].supers, [{ text: 'Buying is quick.', step: 'card', place: 'lower' }, { text: '1 of 2 · Buy a thing', step: 'card', place: 'chip' }]);
  assert.deepEqual(walks[1].supers, [{ text: '2 of 2 · Check the cart', step: 'field', place: 'chip' }]);
  assert.equal(film.shots.some((s) => s.show === 'statement'), false, 'no hook or chapter card');
  assert.equal(film.look, 'studio');
  assert.equal(film.format, '16:9');
  assert.equal(film.accent, '#1f6feb');
  assert.equal(film.cut, 'cut');
  assert.equal(film.captions, true);
  assert.equal(film.sound, 'on');
  assert.deepEqual(film.voice, { name: 'af_heart' });
  assert.deepEqual(film.music, { bed: 'pulse' });
  assert.equal(film.shots.some((s) => s.show === 'screen' || s.show === 'free'), false);
  assert.equal(film.shots.some((s) => Object.hasOwn(s, 'cut')), false, 'the seams come from the film cut');
  assert.equal(notes[0], STUDIO_NOTE);
});

test('a studio promo excerpt ending on a click spots the hover before it, or nothing', () => {
  const { film } = promo(FULL, {}, WIDE_TWO);
  const [a, b] = walksOf(film);
  assert.deepEqual(a.steps.map((s) => s.id), ['card', 'buy'], 'a ends on the click buy');
  assert.deepEqual(a.spot, [{ step: 'card' }], 'the hover card, not the click');
  assert.deepEqual(b.spot, [{ step: 'field' }], 'a type step is spotted');
  const { spec, rows, steps } = many(2);
  const clicks = walksOf(promo(spec, { steps }, WIDE, rows).film)[0];
  assert.deepEqual(clicks.steps.map((s) => s.id), ['s0', 's1']);
  assert.equal(Object.hasOwn(clicks, 'spot'), false, 'two clicks: no spot');
});

// The chapter chip is the film's own (draft-supers.mjs chapterChip): the same line for a title with no letter or digit.
test('a studio promo chapter chip says the same line as the film\'s chapterChip', () => {
  const spec = baseSpec({ useCases: [{ id: 'a', title: 'buy a thing', steps: [] }, { id: 'b', title: 'pay,', steps: [] }, { id: 'c', title: '🛒', steps: [] }] });
  for (const [uses, id, text] of [[['a', 'b'], 'b', '2 of 2 · pay,'], [['a', 'c'], 'c', '2 of 2 · c']]) {
    const walk = promo(spec, {}, { ...WIDE, uses }).film.shots.find((s) => s.id === `uc-${id}`);
    const chip = walk.supers.find((s) => s.place === 'chip');
    assert.equal(chip.text, text);
    assert.equal(chip.text, chapterChip(2, 2, spec.useCases.find((u) => u.id === id)));
  }
});

test('the studio promo has no opening or ending shots when the demo has none, and uses lists the excerpt lengths', () => {
  const { film, uses, notes } = promo(baseSpec(), {}, WIDE_TWO);
  assert.deepEqual(film.shots.map((s) => s.id), ['uc-a', 'uc-b']);
  assert.deepEqual(walksOf(film).flatMap((w) => w.supers.map((s) => s.place)), ['chip', 'chip'], 'no hook super: no opening');
  assert.deepEqual(uses, [{ id: 'a', steps: 2 }, { id: 'b', steps: 1 }]);
  assert.ok(notes.some((n) => /no opening/.test(n)) && notes.some((n) => /no ending/.test(n)), notes.join('|'));
});

test('a use case with more than 2 usable steps is cut to its first 2 with a note; share and the 6-step cap do not apply', () => {
  const { spec, rows, steps } = many(8);
  const { film, notes, uses } = promo(spec, { steps }, WIDE, rows);
  assert.deepEqual(walksOf(film)[0].steps.map((s) => s.id), ['s0', 's1']);
  assert.deepEqual(uses, [{ id: 'a', steps: 2 }]);
  assert.ok(notes.includes('use case a: the studio promo plays its first 2 steps'), notes.join('|'));
  assert.equal(notes.some((n) => /at most 6/.test(n)), false);
  assert.equal(promo(FULL, {}, WIDE_TWO).notes.some((n) => /plays its first/.test(n)), false, 'a has 2 usable steps: no note');
});

test('a use case with no boxed step is left out of the studio promo; none at all is refused', () => {
  const rows = ROWS.map((r) => (r.id === 'field' ? row('field', 'b', { do: 'goto', target: null, control: null, address: START }) : r));
  const steps = STEPS.map((s) => (s.id === 'field' ? goto('field') : s));
  const { film, notes } = promo(FULL, { steps }, WIDE, rows);
  assert.deepEqual(film.shots.map((s) => s.id), ['uc-a', 'close']);
  assert.ok(notes.includes('use case b left out: the take has no step of it with a box on screen'), notes.join('|'));
  const named = promo(FULL, { steps }, { ...WIDE, uses: ['a', 'c'] }, rows).film;
  assert.deepEqual(named.shots.map((s) => s.id), ['uc-a', 'uc-c', 'close']);
  const none = STEPS.map((s) => ({ ...s, hasBox: false, box: null }));
  assert.throws(() => promo(FULL, { steps: none }, WIDE), (e) => e instanceof Refused && /a promo needs at least one step with a box on screen; the chosen use cases have none/.test(e.message));
});

test('a studio promo of a session or signed-in demo carries the typed value, like any other', () => {
  assert.equal(walksOf(promo(FULL, {}, WIDE_TWO).film)[1].say, 'Type Ada into Name field.');
  assert.equal(walksOf(promo({ ...FULL, session: 'work' }, {}, WIDE_TWO).film)[1].say, 'Type Ada into Name field.');
  assert.equal(walksOf(promo(FULL, { signedIn: true }, WIDE_TWO).film)[1].say, 'Type Ada into Name field.');
});

test('a studio promo of a session or signed-in demo carries the chosen select value, like any other', () => {
  const rows = ROWS.map((r) => (r.id === 'field' ? { ...r, do: 'select', value: 'Premium' } : r));
  const steps = STEPS.map((s) => (s.id === 'field' ? { ...s, do: 'select' } : s));
  const wide = (spec, over = {}) => promo(spec, { steps, ...over }, WIDE_TWO, rows).film;
  assert.equal(walksOf(wide(FULL))[1].say, 'Choose Premium in Name field.');
  assert.equal(walksOf(wide({ ...FULL, session: 'work' }))[1].say, 'Choose Premium in Name field.');
  assert.equal(walksOf(wide(FULL, { signedIn: true }))[1].say, 'Choose Premium in Name field.');
});

test('a 16:9 promo with look keynote or desk keeps the stills form', () => {
  for (const look of ['keynote', 'desk']) {
    const { film } = promo({ ...FULL, look }, {}, WIDE);
    assert.equal(film.look, look);
    assert.ok(screens(film).length > 0, look);
    assert.equal(walksOf(film).length, 0, look);
    assert.deepEqual(film.voice, { name: 'af_heart' }, look);
    assert.equal(Object.hasOwn(film, 'cut'), false, look);
  }
});

test('a 9:16 promo of a studio demo uses keynote and says so; with no look there is no such note', () => {
  const studio = promo({ ...FULL, look: 'studio' });
  assert.equal(studio.film.look, 'keynote');
  assert.ok(studio.notes.includes('the 9:16 promo is drawn in keynote: studio draws no stills'), studio.notes.join('|'));
  const recap = studio.film.shots.find((s) => s.id === 'recap');
  const viewport = { width: 960, height: 540 };
  const keynote = recapShot(screens(studio.film), { format: '9:16', viewport, look: 'keynote', accent: '#1f6feb' });
  assert.equal(recap.background, keynote.background, 'the recap is drawn on keynote paper');
  assert.notEqual(recap.background, recapShot(screens(studio.film), { format: '9:16', viewport, look: 'studio', accent: '#1f6feb' }).background);
  assert.equal(promo(FULL).notes.some((n) => /drawn in keynote/.test(n)), false);
  assert.equal(promo({ ...FULL, look: 'desk' }).notes.some((n) => /drawn in keynote/.test(n)), false);
  assert.equal(promo({ ...FULL, look: 'desk' }).film.look, 'desk');
});

test('--uses picks the studio excerpts in that order', () => {
  const { film, uses } = promo(FULL, {}, { ...WIDE, uses: ['b', 'a'] });
  assert.deepEqual(film.shots.map((s) => s.id), ['uc-b', 'uc-a', 'close']);
  assert.deepEqual(uses, [{ id: 'b', steps: 1 }, { id: 'a', steps: 2 }]);
});

test('the same picture with another box, or the same box on another picture, is kept', () => {
  const rows = ROWS.map((r) => (r.id === 'buy' ? { ...r, control: { kind: 'link', href: START, formAction: null, formMethod: null } } : r));
  const moved = STEPS.map((s) => (s.id === 'buy' ? { ...s, actFrame: 2, box: { ...BOX, x: 600 } } : s));
  const both = { uses: ['a', 'b'] };
  assert.equal(screens(promo(FULL, { steps: moved }, both, rows).film).length, 3);
  assert.equal(screens(promo(FULL, {}, both).film).length, 3, 'same BOX, frames 2 and 3');
});

// ---- brief.lines: the promo speaks the film's written words ----

const withLines = (lines, base = FULL) => baseSpec({ ...base, brief: { lines } });

test('a studio promo walk uses the written say of its steps; a step with no line keeps the placeholder', () => {
  const { film } = promo(withLines({ card: { say: 'Find any order in a second.' } }), {}, WIDE_TWO);
  const [a, b] = walksOf(film);
  assert.equal(a.say, 'Find any order in a second. Click Name buy.');
  assert.equal(b.say, 'Type Ada into Name field.');
});

test('a studio promo lists its placeholders by shot index and sentence number, beside the film', () => {
  const { film, placeholders } = promo(withLines({ card: { say: 'Find any order in a second.' } }), {}, WIDE_TWO);
  assert.deepEqual(film.shots.map((s) => s.id), ['uc-a', 'uc-b', 'close']);
  assert.deepEqual(placeholders, [{ shot: 0, sentence: 2 }, { shot: 1, sentence: 1 }]);
  assert.doesNotMatch(JSON.stringify(film), /placeholder/i);
});

test('a studio promo of written lines has no placeholders; a trailing ellipsis gets a full stop that ends its sentence', () => {
  const lines = { card: { say: 'One.' }, buy: { say: 'Wait...' }, field: { say: 'Three.' } };
  const { film, placeholders } = promo(withLines(lines), {}, WIDE_TWO);
  assert.deepEqual(placeholders, []);
  const [a] = walksOf(film);
  assert.equal(a.say, 'One. Wait….');
  assert.equal(sentences(a.say), a.steps.length);
});

// ---- a written super is never dropped silently in a promo ----

const OVER = 'x'.repeat(43);
const overNotes = ({ notes }) => notes.filter((n) => /over 42 characters and (is|are) left out/.test(n));

test('a studio promo places the written supers of the steps it keeps as the film does: beside a boxed step, after the hook and the chip', () => {
  const { film, notes } = promo(withLines({ card: { super: 'Pick one' }, buy: { super: 'One click' }, field: { super: 'Type a name' } }), {}, WIDE_TWO);
  const [a, b] = walksOf(film);
  assert.deepEqual(a.supers, [
    { text: 'Buying is quick.', step: 'card', place: 'lower' },
    { text: '1 of 2 · Buy a thing', step: 'card', place: 'chip' },
    { text: 'Pick one', step: 'card', place: 'beside' },
    { text: 'One click', step: 'buy', place: 'beside' },
  ]);
  assert.deepEqual(b.supers, [{ text: '2 of 2 · Check the cart', step: 'field', place: 'chip' }, { text: 'Type a name', step: 'field', place: 'beside' }]);
  assert.deepEqual(overNotes({ notes }), []);
});

test('a studio promo leaves out a written super over 42 characters (counted in UTF-16 units) with one counted note', () => {
  const smile = String.fromCodePoint(0x1f600);
  const { film, notes } = promo(withLines({ card: { super: OVER }, buy: { super: smile.repeat(22) }, field: { super: 'Fits' } }), {}, WIDE_TWO);
  assert.deepEqual(overNotes({ notes }), ['2 written supers are over 42 characters and are left out: shorten them']);
  assert.equal(JSON.stringify(film).includes('xxxx'), false);
  assert.equal(walksOf(film)[1].supers.some((s) => s.text === 'Fits'), true);
});

test('a studio promo does not count a written super of a step its excerpt leaves out', () => {
  const { spec, rows, steps } = many(8);
  const wrote = { ...spec, brief: { lines: { s5: { super: OVER }, s6: { super: 'Never shown' } } } };
  const { film, notes } = promo(wrote, { steps }, WIDE, rows);
  assert.deepEqual(walksOf(film)[0].steps.map((s) => s.id), ['s0', 's1']);
  assert.deepEqual(overNotes({ notes }), []);
  assert.equal(JSON.stringify(film).includes('Never shown'), false);
});

test('a stills promo counts the written supers over 42 characters of the steps it shows: one note, the screen keeps the rest; a step the cap leaves out is not counted', () => {
  const { film, notes } = promo(withLines({ card: { super: OVER }, buy: { super: 'One click' } }));
  assert.deepEqual(overNotes({ notes }), ['1 written super is over 42 characters and is left out: shorten it']);
  const [first, second] = screens(film);
  assert.deepEqual(first.supers, [{ text: 'Buying is quick.', place: 'lower' }]);
  assert.deepEqual(second.supers, [{ text: 'One click', place: 'lower' }]);
  const { spec, rows, steps } = many(8);
  const capped = promo({ ...spec, brief: { lines: { s6: { super: OVER } } } }, { steps }, {}, rows);
  assert.deepEqual(overNotes(capped), [], 's6 is past the 4-step cap');
  const smile = String.fromCodePoint(0x1f600);
  assert.deepEqual(overNotes(promo(withLines({ card: { super: smile.repeat(22) } }))), ['1 written super is over 42 characters and is left out: shorten it']);
  assert.deepEqual(overNotes(promo(withLines({ card: { super: smile.repeat(21) } }))), [], '42 units fit');
});

test('every screen of a stills promo speaks its step: the written say, else the placeholder; the recap has none', () => {
  const { film } = promo(withLines({ card: { say: 'Find any order in a second.' } }));
  assert.deepEqual(screens(film).map((s) => s.say), ['Find any order in a second.', 'Click Name buy.']);
  assert.equal(Object.hasOwn(film.shots.find((s) => s.id === 'recap'), 'say'), false);
  assert.equal(screens(film).every((s) => !Object.hasOwn(s, 'hold')), true);
});

test('a stills promo lists the placeholder sentence of each screen by shot index, beside the film', () => {
  const { film, placeholders } = promo(withLines({ card: { say: 'Find any order in a second.' } }));
  assert.deepEqual(film.shots.map((s) => s.id), ['step-1', 'step-2', 'recap', 'close']);
  assert.deepEqual(placeholders, [{ shot: 1, sentence: 1 }]);
  assert.doesNotMatch(JSON.stringify(film), /placeholder/i);
  assert.deepEqual(promo(withLines({ card: { say: 'One.' }, buy: { say: 'Two.' } })).placeholders, []);
});

test('a stills promo with no hook numbers its placeholder shots from the first screen', () => {
  const { film, placeholders } = promo(baseSpec({ ...FULL, opening: undefined }));
  assert.equal(film.shots[0].id, 'step-1');
  assert.deepEqual(placeholders, [{ shot: 0, sentence: 1 }, { shot: 1, sentence: 1 }]);
});

test('every promo has the pulse bed, whatever the place of play or the length', () => {
  for (const brief of [{ audience: { where: 'onboarding' } }, { length: 'tour' }, { audience: { where: 'social' } }]) {
    assert.deepEqual(promo(baseSpec({ ...FULL, brief })).film.music, { bed: 'pulse' });
    assert.deepEqual(promo(baseSpec({ ...FULL, brief }), {}, WIDE_TWO).film.music, { bed: 'pulse' });
  }
});

// Pinned from the promo before brief.lines existed: a demo with no lines drafts the same bytes, film, notes and uses. The studio pin is
// the original; the stills pin was taken again when the stills gained a voice and a sentence per screen (a placeholder sentence per step), and again
// when the hook moved onto the first screen as a super (no hook statement; step-1 gains `supers` and loses its `cut`; the rest is as it was). The studio
// pin was taken again (was ec1e22e0...) when the hook and the chapter card moved onto the walks as supers: no hook statement, no ch-b statement, uc-a gains a
// lower hook super and a chip `1 of 2 · Buy a thing` on step card, uc-b a chip `2 of 2 · Check the cart` on step field; notes and uses are as they were.
const PINNED = { stills: '2bc9e2b3a2beabd1a9bbfc21742bd9b57978708e3dc1f4eb60f40e78724bd96d', studio: '9047ae98cb483ef77327cce9ada9a52c6f53be2e356eb992958cf6f579e1a29f' };
const digest = ({ film, notes, uses }) => crypto.createHash('sha256').update(JSON.stringify({ film, notes, uses })).digest('hex');

test('with no brief.lines the promo is byte for byte what it was, stills and studio', () => {
  const brief = { product: 'A shop', length: 'short' };
  assert.deepEqual([promo(FULL), promo(withLines({})), promo(baseSpec({ ...FULL, brief }))].map(digest), [PINNED.stills, PINNED.stills, PINNED.stills]);
  assert.deepEqual([promo(FULL, {}, WIDE_TWO), promo(withLines({}), {}, WIDE_TWO), promo(baseSpec({ ...FULL, brief }), {}, WIDE_TWO)].map(digest), [PINNED.studio, PINNED.studio, PINNED.studio]);
});

// ---- more looks: `--look`, the audience's recommendation, the studio family and five stills looks ----

const NEW_LOOKS = ['midnight', 'terminal', 'spark'];
const experimental = (look) => `look "${look}" is experimental: pass --look keynote for a listed look`;
const audience = (who, base = FULL) => baseSpec({ ...base, brief: { audience: { who } } });
const ONE = { uses: ['c'] }; // one usable step: no recap board, which needs the look registered in make-motion
const { registries } = await import(pathToFileURL(path.join(SKILL, '..', 'make-motion', 'engine', 'registry.mjs')).href);

test('a 16:9 promo in a new look is the studio promo drawn in it: the same walks, supers, spots and seams; the experimental note comes first', () => {
  const base = promo(FULL, {}, WIDE_TWO);
  for (const look of NEW_LOOKS) {
    for (const drawn of [promo(baseSpec({ ...FULL, look }), {}, WIDE_TWO), promo(FULL, {}, { ...WIDE_TWO, look })]) {
      assert.equal(drawn.film.look, look);
      assert.deepEqual({ ...drawn.film, look: 'studio' }, base.film, look);
      assert.deepEqual(drawn.uses, base.uses);
      assert.deepEqual(drawn.placeholders, base.placeholders);
      assert.equal(drawn.notes[0], experimental(look));
      assert.deepEqual(drawn.notes.slice(1), base.notes.slice(1), look);
    }
  }
});

test('a 9:16 promo in each of its six looks draws that look: the hook rides the first screen as a super, the voice and the pulse bed are the same', () => {
  for (const look of ['keynote', 'desk', 'cosmos', 'ledger', 'poster', 'spark']) {
    const { film } = promo(FULL, {}, { ...ONE, look });
    assert.equal(film.look, look);
    assert.equal(film.format, '9:16');
    assert.deepEqual(screens(film)[0].supers, [{ text: 'Buying is quick.', place: 'lower' }], `${look}: supers on a screen`);
    assert.equal(film.shots.some((s) => s.show === 'statement'), false, look);
    assert.deepEqual(film.voice, { name: 'af_heart' });
    assert.deepEqual(film.music, { bed: 'pulse' });
  }
});

test('a stills promo in cosmos, ledger or poster, from the flag or from demo.json, draws its recap board in that look\'s paper', () => {
  for (const look of ['cosmos', 'ledger', 'poster']) {
    const flagged = promo(FULL, {}, { look });
    const named = promo(baseSpec({ ...FULL, look }));
    assert.equal(flagged.film.look, look);
    assert.deepEqual(named.film, flagged.film, look);
    const recap = flagged.film.shots.find((s) => s.id === 'recap');
    assert.equal(recap.background, recapShot(screens(flagged.film), { format: '9:16', viewport: { width: 960, height: 540 }, look, accent: '#1f6feb' }).background, look);
    assert.equal(flagged.notes.some((n) => /is experimental|drawn in keynote/.test(n)), false, look);
  }
});

test('a 9:16 stills promo in spark carries the experimental note naming keynote, a listed look; with two or more steps its recap is the look\'s own paper (when make-motion has registered the look)', () => {
  const look = 'spark';
  assert.ok(promo(FULL, {}, { ...ONE, look }).notes.includes(experimental(look)), look);
  if (!registries.looks.has(look)) return; // make-motion has not registered it yet: the recap board cannot take its palette
  const { film } = promo(FULL, {}, { look });
  const recap = film.shots.find((s) => s.id === 'recap');
  assert.equal(recap.background, recapShot(screens(film), { format: '9:16', viewport: { width: 960, height: 540 }, look, accent: '#1f6feb' }).background, look);
});

test('a 16:9 stills promo in midnight or terminal is the studio promo drawn in it, with the experimental note naming keynote', () => {
  for (const look of ['midnight', 'terminal']) assert.ok(promo(FULL, {}, { ...WIDE_TWO, look }).notes.includes(experimental(look)), look);
});

test('midnight and terminal are not drawn at 9:16: a demo.json that names one gets keynote, with a note naming the look; spark, desk and the rest are kept', () => {
  for (const look of ['midnight', 'terminal']) {
    const { film, notes } = promo(baseSpec({ ...FULL, look }), {}, ONE);
    assert.equal(film.look, 'keynote', look);
    assert.ok(notes.includes(`the 9:16 promo is drawn in keynote: look "${look}" is not drawn at 9:16`), notes.join('|'));
    assert.equal(notes.some((n) => /is experimental/.test(n)), false, `${look}: keynote is not experimental`);
  }
  assert.equal(promo(baseSpec({ ...FULL, look: 'spark' }), {}, ONE).film.look, 'spark');
});

test('the recommendation: executive midnight, developer terminal at 16:9; social spark at both forms; at 9:16 executive and developer keep keynote; the flag and demo.json win', () => {
  for (const [who, look] of [['executive', 'midnight'], ['developer', 'terminal'], ['social', 'spark']]) {
    assert.equal(promo(audience(who), {}, WIDE_TWO).film.look, look, who);
    assert.equal(walksOf(promo(audience(who), {}, WIDE_TWO).film).length, 2, who);
  }
  const social = promo(audience('social'), {}, ONE);
  assert.equal(social.film.look, 'spark');
  assert.ok(social.notes.includes(experimental('spark')));
  for (const who of ['executive', 'developer']) {
    const stills = promo(audience(who), {}, ONE);
    assert.equal(stills.film.look, 'keynote', who);
    assert.equal(stills.notes.some((n) => /is experimental|drawn in keynote/.test(n)), false, who);
    assert.equal(digest(promo(audience(who))), PINNED.stills, `${who} at 9:16 is the pinned default draft`);
  }
  assert.equal(promo(audience('executive'), {}, { ...WIDE_TWO, look: 'desk' }).film.look, 'desk');
  assert.equal(promo(audience('social', baseSpec({ ...FULL, look: 'desk' })), {}, ONE).film.look, 'desk');
  assert.equal(promo(audience('developer'), {}, { ...ONE, look: 'poster' }).film.look, 'poster');
});

test('end-user and buyer, and an audience with no who, draft the same bytes as no brief: the pinned stills and studio promos', () => {
  const briefs = [{ audience: { who: 'end-user' } }, { audience: { who: 'buyer' } }, { audience: { where: 'sales' } }];
  assert.deepEqual(briefs.map((brief) => digest(promo(baseSpec({ ...FULL, brief })))), Array(3).fill(PINNED.stills));
  assert.deepEqual(briefs.map((brief) => digest(promo(baseSpec({ ...FULL, brief }), {}, WIDE_TWO))), Array(3).fill(PINNED.studio));
});

test('a 9:16 promo asked for studio by the draft\'s option still falls back to keynote with the note', () => {
  const { film, notes } = promo(FULL, {}, { look: 'studio' });
  assert.equal(film.look, 'keynote');
  assert.ok(notes.includes('the 9:16 promo is drawn in keynote: studio draws no stills'), notes.join('|'));
});
