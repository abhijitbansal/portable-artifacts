import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSpec, validateSpec, originsOf } from '../scripts/lib/spec.mjs';
import {
  ID_PATTERN, AUDIENCES, PLACES, LENGTH_TIERS, LOOKS, FILM_LOOKS, STILLS_LOOKS, TALL_LOOKS, isStudioFamily, recommendedLook, looksFor, stillsLook, lookNote, experimentalNote, STUDIO_NOTE,
} from '../scripts/lib/schema.mjs';
import { planHash } from '../scripts/lib/plan-rows.mjs';
import { siblingDir, SiblingError, siblingScript } from '../scripts/lib/siblings.mjs';

const EXAMPLE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../references/examples/walkthrough.demo.json');
const example = () => structuredClone(loadSpec(EXAMPLE).spec);
// The example without look, opening, ending and brand: for a test about another rule, where a changed origin, rights or session
// would also trip a rule those fields carry (a fact's address, a third party's brand, a signed-in fact).
const plain = () => { const { look, opening, ending, brand, ...rest } = example(); return rest; };
const step = (extra) => ({ id: 'a-step', do: 'click', target: { css: '#x' }, ...extra });
// The example's brief and fact step name its own use cases and steps: they go with them.
const withSteps = (steps) => {
  const { brief, opening, ...rest } = example();
  const facts = opening.facts.map(({ step: _step, ...fact }) => fact);
  return { ...rest, opening: { ...opening, facts }, useCases: [{ id: 'uc', title: 'A use case', steps: [{ id: 'go', do: 'goto', value: '/' }, ...steps] }] };
};
const errorsOf = (spec) => validateSpec(spec).errors;
const messages = (spec) => errorsOf(spec).map((e) => `${e.path}: ${e.message}`).join('\n');
const failsAt = (spec, pathPart) => assert.ok(errorsOf(spec).some((e) => e.path.includes(pathPart)), `expected an error at ${pathPart}, got:\n${messages(spec)}`);

test('the example is valid and loads with its folder', () => {
  const { spec, dir } = loadSpec(EXAMPLE);
  assert.equal(path.basename(dir), 'examples');
  assert.deepEqual(validateSpec(spec), { ok: true, errors: [] });
});

test('loadSpec says so for a missing file and for bad JSON', () => {
  assert.throws(() => loadSpec('/no/such/dir/x.demo.json'), /cannot read/);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-spec-')), 'bad.demo.json');
  fs.writeFileSync(file, '{ nope');
  assert.throws(() => loadSpec(file), /not valid JSON/);
});

test('an empty object, null and a list give errors and never throw', () => {
  for (const bad of [{}, null, [], 'x', 7]) {
    const result = validateSpec(bad);
    assert.equal(result.ok, false);
    assert.ok(result.errors.length > 0);
  }
  assert.ok(errorsOf({}).some((e) => e.path === 'rights' || e.path === 'source'));
});

test('the schema is closed: an unknown root key, step key and target key are errors', () => {
  failsAt({ ...example(), extra: 1 }, 'extra');
  failsAt(withSteps([step({ extra: 1 })]), 'extra');
  failsAt(withSteps([step({ target: { css: '#x', role: 'link' } })]), 'target');
});

test('version must be 1', () => failsAt({ ...example(), version: 2 }, 'version'));

test('mask is refused with one message: it is no longer used', () => {
  for (const mask of [[{ css: 'footer' }], [], 'all']) {
    assert.deepEqual(errorsOf({ ...example(), mask }), [{ path: 'mask', message: 'mask is no longer used: remove it' }], JSON.stringify(mask));
  }
});

test('a spec with mask and another fault reports both: the schema fault, and a fault found after the schema', () => {
  const schema = errorsOf({ ...example(), mask: 'all', version: 2 });
  assert.ok(schema.some((e) => e.path === 'mask' && e.message === 'mask is no longer used: remove it'), JSON.stringify(schema));
  assert.ok(schema.some((e) => e.path === 'version'), JSON.stringify(schema));
  const later = errorsOf({ ...example(), mask: [], origins: ['https://other.example.test'] });
  assert.ok(later.some((e) => e.path === 'mask'), JSON.stringify(later));
  assert.ok(later.some((e) => e.path === 'origins'), JSON.stringify(later));
});

test('source.url is http or https', () => {
  for (const url of ['ftp://shop.example.test/', 'javascript:alert(1)', 'not a url', 'constructor']) {
    failsAt({ ...example(), source: { url } }, 'source.url');
  }
});

test('origins: 1 to 5 bare origins, and the URL origin is one of them', () => {
  failsAt({ ...example(), origins: [] }, 'origins');
  failsAt({ ...example(), origins: Array.from({ length: 6 }, (_, i) => `https://s${i}.example.test`) }, 'origins');
  failsAt({ ...example(), origins: ['https://shop.example.test/pricing'] }, 'origins[0]');
  failsAt({ ...example(), origins: ['ftp://shop.example.test'] }, 'origins[0]');
  failsAt({ ...example(), origins: ['https://other.example.test'] }, 'origins');
});

test('originsOf defaults to the URL origin and returns what the file says otherwise', () => {
  assert.deepEqual(originsOf(example()), ['https://shop.example.test']);
  const spec = plain();
  delete spec.origins;
  spec.source.url = 'https://shop.example.test:8443/a/b';
  assert.deepEqual(originsOf(spec), ['https://shop.example.test:8443']);
  assert.deepEqual(originsOf({}), []);
  assert.deepEqual(validateSpec(spec).errors, []);
});

test('rights is required and one of own, permitted, third-party', () => {
  const spec = example();
  delete spec.rights;
  failsAt(spec, 'rights');
  failsAt({ ...example(), rights: 'mine' }, 'rights');
  for (const rights of ['own', 'permitted', 'third-party']) assert.deepEqual(errorsOf({ ...plain(), rights }), []);
});

test('viewport is 320 to 1920 wide and 320 to 1200 high', () => {
  assert.deepEqual(errorsOf({ ...example(), viewport: { width: 320, height: 1200 } }), []);
  assert.deepEqual(errorsOf({ ...example(), viewport: { width: 1920, height: 320 } }), []);
  failsAt({ ...example(), viewport: { width: 319, height: 720 } }, 'viewport.width');
  failsAt({ ...example(), viewport: { width: 1921, height: 720 } }, 'viewport.width');
  failsAt({ ...example(), viewport: { width: 1280, height: 1201 } }, 'viewport.height');
});

test('session is a short lower-case name', () => {
  assert.deepEqual(errorsOf({ ...plain(), session: 'shop-owner' }), []);
  for (const session of ['Owner', '-x', '', 'a'.repeat(42), 'a/b', '../x']) failsAt({ ...example(), session }, 'session');
});

test('pages: up to 5, each on an allowed origin', () => {
  assert.deepEqual(errorsOf({ ...example(), pages: ['/a', '/b', 'https://shop.example.test/c'] }), []);
  failsAt({ ...example(), pages: ['/a', '/b', '/c', '/d', '/e', '/f'] }, 'pages');
  failsAt({ ...example(), pages: ['https://evil.example.test/'] }, 'pages[0]');
});

test('useCases: 1 to 5, each with id, title and 1 to 20 steps', () => {
  failsAt({ ...example(), useCases: [] }, 'useCases');
  const one = example().useCases[0];
  failsAt({ ...example(), useCases: Array.from({ length: 6 }, (_, i) => ({ ...one, id: `uc-${i}`, steps: [{ id: `go-${i}`, do: 'goto', value: '/' }] })) }, 'useCases');
  failsAt({ ...example(), useCases: [{ id: 'uc', steps: one.steps }] }, 'title');
  failsAt({ ...example(), useCases: [{ id: 'uc', title: 't', steps: [] }] }, 'steps');
  const many = Array.from({ length: 21 }, (_, i) => step({ id: `s-${i}` }));
  failsAt(withSteps(many.slice(0, 20)), 'steps');
  assert.deepEqual(errorsOf(withSteps(many.slice(0, 19))), []);
});

test('ids are lower-case words and unique across the whole file', () => {
  failsAt(withSteps([step({ id: 'Bad_Id' })]), 'id');
  failsAt(withSteps([step({ id: '1st' })]), 'id');
  failsAt(withSteps([step({ id: 'go' })]), 'id'); // the goto above
  failsAt(withSteps([step({ id: 'uc' })]), 'id'); // the use case's own id
  const spec = withSteps([step({ id: 'one' }), step({ id: 'two' })]);
  assert.deepEqual(errorsOf(spec), []);
});

test('each use case starts with goto', () => {
  const spec = example();
  spec.useCases[0].steps.shift();
  failsAt(spec, 'useCases[0].steps[0]');
});

test('goto needs a value inside origins', () => {
  assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: 'goto', value: 'https://shop.example.test/pricing' }])), []);
  failsAt(withSteps([{ id: 'b', do: 'goto', value: 'https://other.example.test/' }]), 'value');
  failsAt(withSteps([{ id: 'b', do: 'goto' }]), 'value');
  failsAt(withSteps([{ id: 'b', do: 'goto', value: 5 }]), 'value');
});

test('click, hover and show need a target or an intent', () => {
  for (const verb of ['click', 'hover', 'show']) {
    assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: verb, target: { role: 'link', name: 'Docs' } }])), [], verb);
    assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: verb, intent: 'the docs link' }])), [], verb);
    failsAt(withSteps([{ id: 'b', do: verb }]), 'steps[1]');
  }
});

test('type and select need target and value, or an intent alone', () => {
  for (const verb of ['type', 'select']) {
    assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: verb, target: { css: '#q' }, value: 'x' }])), [], verb);
    assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: verb, intent: 'the search box' }])), [], verb);
    failsAt(withSteps([{ id: 'b', do: verb, target: { css: '#q' } }]), 'value');
    failsAt(withSteps([{ id: 'b', do: verb, value: 'x' }]), 'target');
    failsAt(withSteps([{ id: 'b', do: verb }]), 'steps[1]');
  }
});

test('press needs a value that is a key or chord name; Enter and Space also need a target', () => {
  assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: 'press', value: 'Enter', target: { css: '#q' } }])), []);
  for (const key of ['Tab', 'Escape', 'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown', 'ArrowDown', 'ArrowLeft', 'F1', 'F12', 'a', '7', 'Control+a', 'Meta+Shift+z', 'Alt+ArrowUp']) {
    assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: 'press', value: key }])), [], key);
  }
  for (const key of ['Enter', 'Space', 'Shift+Enter', 'Control+Space']) failsAt(withSteps([{ id: 'b', do: 'press', value: key }]), 'target');
  for (const key of ['Enter', 'Space']) assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: 'press', value: key, intent: 'the form' }])).filter((e) => /target/.test(e.path)), [], 'an intent stands alone');
  for (const value of ['hunter2', 'hello world', 'F13', 'Ctrl+a', 'Enter+', '', 'ab']) failsAt(withSteps([{ id: 'b', do: 'press', value, target: { css: '#q' } }]), 'value');
  failsAt(withSteps([{ id: 'b', do: 'press' }]), 'value');
  failsAt(withSteps([{ id: 'b', do: 'press', value: 7 }]), 'value');
});

test('a type or select value may not hold a control character or run past 300 characters', () => {
  for (const verb of ['type', 'select']) {
    for (const value of ['tent\n', 'a\tb', 'bell\u0007', `x${'y'.repeat(300)}`]) failsAt(withSteps([{ id: 'b', do: verb, target: { css: '#q' }, value }]), 'value');
    assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: verb, target: { css: '#q' }, value: 'y'.repeat(300) }])), [], 'exactly 300 is allowed');
  }
});

test('an address with a user name or password is an error in source.url, pages and goto', () => {
  failsAt({ ...example(), source: { url: 'https://user:hunter2@shop.example.test/' } }, 'source.url');
  failsAt({ ...example(), pages: ['https://user:hunter2@shop.example.test/a'] }, 'pages[0]');
  failsAt(withSteps([{ id: 'b', do: 'goto', value: 'https://u:p@shop.example.test/x' }]), 'value');
  assert.ok(!messages({ ...example(), source: { url: 'https://user:hunter2@shop.example.test/' } }).includes('hunter2'), 'the password is not echoed');
});

test('scroll takes a target, or a value in pixels', () => {
  assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: 'scroll', target: { css: '#end' } }])), []);
  assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: 'scroll', value: 400 }])), []);
  failsAt(withSteps([{ id: 'b', do: 'scroll' }]), 'steps[1]');
  failsAt(withSteps([{ id: 'b', do: 'scroll', value: 'far' }]), 'value');
});

test('wait takes seconds from 0.1 to 10', () => {
  for (const value of [0.1, 3, 10]) assert.deepEqual(errorsOf(withSteps([{ id: 'b', do: 'wait', value }])), [], String(value));
  for (const value of [0, 0.05, 10.5, '2']) failsAt(withSteps([{ id: 'b', do: 'wait', value }]), 'value');
  failsAt(withSteps([{ id: 'b', do: 'wait' }]), 'value');
});

test('an intent excludes a target and a value', () => {
  failsAt(withSteps([{ id: 'b', do: 'click', intent: 'a thing', target: { css: '#x' } }]), 'intent');
  failsAt(withSteps([{ id: 'b', do: 'click', intent: 'a thing', value: 'x' }]), 'intent');
});

test('a target is { role, name } or { css }, not both and not neither', () => {
  assert.deepEqual(errorsOf(withSteps([step({ target: { role: 'button', name: 'Go' } })])), []);
  failsAt(withSteps([step({ target: { role: 'button' } })]), 'target');
  failsAt(withSteps([step({ target: {} })]), 'target');
  failsAt(withSteps([step({ target: { css: '' } })]), 'target');
});

test('an unknown verb is an error that names the verbs', () => {
  const found = errorsOf(withSteps([{ id: 'b', do: 'drag', target: { css: '#x' } }]));
  assert.ok(found.some((e) => e.path.endsWith('.do') && /click/.test(e.message)), messages(withSteps([{ id: 'b', do: 'drag' }])));
});

// ---- look, opening, ending, brand (phase 4) ----

const FACT = { text: 'Plans start at 5 dollars', value: 5, from: 'https://shop.example.test/pricing' };

test('the example carries opening, ending and brand, names no look or viewport (the defaults apply), and is valid', () => {
  const spec = example();
  for (const key of ['opening', 'ending', 'brand']) assert.ok(Object.hasOwn(spec, key), `the example holds ${key}`);
  for (const key of ['look', 'viewport']) assert.ok(!Object.hasOwn(spec, key), `the example leaves out ${key}`);
  assert.deepEqual(validateSpec(spec), { ok: true, errors: [] });
});

test('look is any of the film and stills looks; pop, marker and a number are refused', () => {
  for (const look of ['keynote', 'desk', 'studio', 'cosmos', 'ledger', 'poster', 'midnight', 'terminal', 'spark']) assert.deepEqual(errorsOf({ ...example(), look }), [], look);
  failsAt({ ...example(), look: 'pop' }, 'look');
  failsAt({ ...example(), look: 'marker' }, 'look');
  failsAt({ ...example(), look: 7 }, 'look');
});

test('the film takes six looks and the stills promo and the recording eight; LOOKS is their union', () => {
  assert.deepEqual(FILM_LOOKS, ['studio', 'keynote', 'desk', 'midnight', 'terminal', 'spark']);
  assert.deepEqual(STILLS_LOOKS, ['keynote', 'desk', 'cosmos', 'ledger', 'poster', 'midnight', 'terminal', 'spark']);
  assert.deepEqual([...LOOKS].sort(), [...new Set([...FILM_LOOKS, ...STILLS_LOOKS])].sort());
  assert.equal(LOOKS.length, 9);
});

test('the studio family is studio and the three new looks, which draw a walk the way studio does', () => {
  for (const look of ['studio', 'midnight', 'terminal', 'spark']) assert.equal(isStudioFamily(look), true, look);
  for (const look of ['keynote', 'desk', 'cosmos', 'ledger', 'poster', 'pop', undefined]) assert.equal(isStudioFamily(look), false, String(look));
});

test('the audience recommends a look only for executive, developer and social; every other spec recommends none', () => {
  const withWho = (who) => ({ brief: { audience: { who } } });
  assert.equal(recommendedLook(withWho('executive')), 'midnight');
  assert.equal(recommendedLook(withWho('developer')), 'terminal');
  assert.equal(recommendedLook(withWho('social')), 'spark');
  for (const spec of [withWho('end-user'), withWho('buyer'), {}, { brief: {} }, { brief: { audience: { where: 'social' } } }]) assert.equal(recommendedLook(spec), undefined, JSON.stringify(spec));
  for (const who of AUDIENCES) assert.ok(['midnight', 'terminal', 'spark', undefined].includes(recommendedLook(withWho(who))), who);
});

test('at 9:16 the audience recommends only spark: executive and developer get none (the form\'s own default), because midnight and terminal are not drawn there', () => {
  const withWho = (who) => ({ brief: { audience: { who } } });
  assert.equal(recommendedLook(withWho('social'), { format: '9:16' }), 'spark');
  for (const who of ['executive', 'developer', 'end-user', 'buyer']) assert.equal(recommendedLook(withWho(who), { format: '9:16' }), undefined, who);
  assert.equal(recommendedLook(withWho('executive'), { format: '16:9' }), 'midnight');
  assert.equal(recommendedLook(withWho('developer')), 'terminal', 'no format is the film or 16:9 form');
});

test('--look takes the film looks for a film, every look for a 16:9 promo (a walk or stills) and six stills looks for a 9:16 promo', () => {
  assert.deepEqual(TALL_LOOKS, ['keynote', 'desk', 'cosmos', 'ledger', 'poster', 'spark']);
  assert.ok(TALL_LOOKS.every((look) => STILLS_LOOKS.includes(look)), 'every tall look is a stills look');
  assert.deepEqual(looksFor({ promo: false }), FILM_LOOKS);
  assert.deepEqual(looksFor({ promo: false, format: '9:16' }), FILM_LOOKS, 'a film has no format flag');
  assert.deepEqual(looksFor({ promo: true, format: '16:9' }), LOOKS);
  assert.deepEqual(looksFor({ promo: true, format: '9:16' }), TALL_LOOKS);
  assert.deepEqual(looksFor({ promo: true }), TALL_LOOKS, '9:16 is the promo default');
  for (const list of [FILM_LOOKS, STILLS_LOOKS, LOOKS, TALL_LOOKS]) assert.ok(list.includes('keynote'), `keynote, the listed look the notes name, is in ${list.join(',')}`);
});

test('stillsLook is the look when stills draw it, else keynote; a list narrows it', () => {
  for (const look of STILLS_LOOKS) assert.equal(stillsLook({ look }), look, look);
  for (const look of ['studio', undefined]) assert.equal(stillsLook({ look }), 'keynote', String(look));
  for (const look of TALL_LOOKS) assert.equal(stillsLook({ look }, TALL_LOOKS), look, look);
  for (const look of ['midnight', 'terminal', 'studio']) assert.equal(stillsLook({ look }, TALL_LOOKS), 'keynote', look);
});

test('the look notes: studio keeps its note, the three new looks are experimental and name keynote, a look make-motion lists', () => {
  assert.equal(lookNote('studio'), STUDIO_NOTE);
  assert.equal(lookNote('midnight'), 'look "midnight" is experimental: pass --look keynote for a listed look');
  assert.equal(experimentalNote('terminal'), 'look "terminal" is experimental: pass --look keynote for a listed look');
  assert.equal(lookNote('spark'), 'look "spark" is experimental: pass --look keynote for a listed look');
  for (const look of ['keynote', 'desk', 'cosmos', 'ledger', 'poster']) assert.equal(lookNote(look), null, look);
});

test('opening: a hook of 1 to 120 characters, up to 3 facts, the object closed', () => {
  const hook = 'Find a plan in two clicks';
  assert.deepEqual(errorsOf({ ...example(), opening: { hook } }), [], 'a hook alone');
  assert.deepEqual(errorsOf({ ...example(), opening: { hook: 'x'.repeat(120) } }), [], '120 characters');
  failsAt({ ...example(), opening: { hook: 'x'.repeat(121) } }, 'opening.hook');
  failsAt({ ...example(), opening: { hook: '' } }, 'opening.hook');
  failsAt({ ...example(), opening: { facts: [FACT] } }, 'opening');
  failsAt({ ...example(), opening: { hook, extra: 1 } }, 'opening');
  failsAt({ ...example(), opening: { hook, facts: [] } }, 'opening.facts');
  const fact = (n) => ({ text: `Fact ${n}`, from: 'user' });
  assert.deepEqual(errorsOf({ ...example(), opening: { hook, facts: [fact(1), fact(2), fact(3)] } }), [], 'three facts');
  failsAt({ ...example(), opening: { hook, facts: [fact(1), fact(2), fact(3), fact(4)] } }, 'opening.facts');
});

test('a fact: text 1 to 80 characters, value a finite number, from user or an http(s) address, closed', () => {
  const opening = (fact) => ({ ...example(), opening: { hook: 'A hook', facts: [fact] } });
  assert.deepEqual(errorsOf(opening({ text: 'x'.repeat(80), from: 'user' })), [], '80 characters');
  failsAt(opening({ text: 'x'.repeat(81), from: 'user' }), 'facts[0].text');
  failsAt(opening({ text: '', from: 'user' }), 'facts[0].text');
  failsAt(opening({ text: 'A fact' }), 'facts[0]');
  failsAt(opening({ text: 'A fact', from: 'the internet' }), 'facts[0].from');
  failsAt(opening({ text: 'A fact', from: 'ftp://shop.example.test/x' }), 'facts[0].from');
  failsAt(opening({ text: 'A fact', from: 'user', value: '5' }), 'facts[0].value');
  failsAt(opening({ text: 'A fact', from: 'user', extra: 1 }), 'facts[0]');
  assert.deepEqual(errorsOf(opening({ text: 'A fact', from: 'user', value: 0.5 })), [], 'a value of 0.5');
});

test('ending: an ask of 1 to 60 characters, an optional say of 1 to 120, the object closed', () => {
  assert.deepEqual(errorsOf({ ...example(), ending: { ask: 'x'.repeat(60) } }), [], '60 characters');
  assert.deepEqual(errorsOf({ ...example(), ending: { ask: 'Try it free', say: 'x'.repeat(120) } }), [], 'a say of 120');
  failsAt({ ...example(), ending: { ask: 'x'.repeat(61) } }, 'ending.ask');
  failsAt({ ...example(), ending: { ask: '' } }, 'ending.ask');
  failsAt({ ...example(), ending: { say: 'Bye' } }, 'ending');
  failsAt({ ...example(), ending: { ask: 'Go', say: 'x'.repeat(121) } }, 'ending.say');
  failsAt({ ...example(), ending: { ask: 'Go', extra: 1 } }, 'ending');
});

test('brand: a name of 1 to 40 characters and an accent of six lower-case hex digits, at least one key', () => {
  assert.deepEqual(errorsOf({ ...example(), brand: { name: 'Harbor' } }), [], 'a name alone');
  assert.deepEqual(errorsOf({ ...example(), brand: { accent: '#1f6feb' } }), [], 'an accent alone');
  assert.deepEqual(errorsOf({ ...example(), brand: { name: 'x'.repeat(40) } }), [], '40 characters');
  failsAt({ ...example(), brand: { name: 'x'.repeat(41) } }, 'brand.name');
  failsAt({ ...example(), brand: { name: '' } }, 'brand.name');
  failsAt({ ...example(), brand: {} }, 'brand');
  for (const accent of ['#FFF', 'red', '#1F6FEB', '#12345', '#1f6febff', '1f6feb']) failsAt({ ...example(), brand: { accent } }, 'brand.accent');
  failsAt({ ...example(), brand: { name: 'Harbor', logo: 'x.png' } }, 'brand');
});

test('a third-party demo carries no brand', () => {
  const found = errorsOf({ ...example(), rights: 'third-party', brand: { name: 'Harbor' } });
  assert.deepEqual(found.filter((e) => e.path === 'brand'), [{ path: 'brand', message: "a third party's brand is not taken: remove brand" }]);
  const { brand, ...without } = example();
  assert.deepEqual(errorsOf({ ...without, rights: 'third-party' }), [], 'no brand is fine');
});

test('a fact from an address must sit on an allowed origin', () => {
  const opening = (from) => ({ ...example(), opening: { hook: 'A hook', facts: [{ text: 'A fact', from }] } });
  assert.deepEqual(errorsOf(opening('https://shop.example.test/plans')), [], 'an allowed origin');
  failsAt(opening('https://other.example.test/plans'), 'opening.facts[0].from');
});

test('signed in, a fact may come from the user or from a page address, as signed out', () => {
  const opening = (from) => ({ ...example(), session: 'my-shop', opening: { hook: 'A hook', facts: [{ text: 'A fact', from }] } });
  assert.deepEqual(errorsOf(opening('user')), [], 'user is fine');
  assert.deepEqual(errorsOf(opening('https://shop.example.test/pricing')), [], 'a page address is fine');
  failsAt(opening('https://other.example.test/plans'), 'opening.facts[0].from');
});

// ---- brief (word field: audience, length, stories, written lines) ----

const BRIEF = () => ({
  product: 'A shop for outdoor gear',
  audience: { who: 'buyer', knows: 'has camped before', where: 'website', action: 'Start free' },
  length: 'standard',
  stories: [{ useCase: 'find-pricing', why: 'Buyers ask about cost first', evidence: '/pricing#plans' }],
  lines: { 'open-pricing': { say: 'One click to the plans.', super: 'Plans' } },
});
const withBrief = (brief) => ({ ...example(), brief });
const problemsAt = (spec, at) => errorsOf(spec).filter((e) => e.path === at).map((e) => e.message);

test('the schema exports the audiences, places and length tiers', () => {
  assert.deepEqual(AUDIENCES, ['end-user', 'buyer', 'executive', 'developer', 'social']);
  assert.deepEqual(PLACES, ['website', 'social', 'sales', 'onboarding']);
  assert.deepEqual(LENGTH_TIERS, ['teaser', 'standard', 'tour']);
});

test('brief: a full valid brief is valid, and so is an empty one or none', () => {
  assert.deepEqual(validateSpec(withBrief(BRIEF())), { ok: true, errors: [] });
  assert.deepEqual(errorsOf(withBrief({})), [], 'an empty brief');
  assert.deepEqual(errorsOf(example()), [], 'no brief');
});

test('brief: the object and its audience, stories and lines are closed', () => {
  failsAt(withBrief({ extra: 1 }), 'brief');
  failsAt(withBrief({ audience: { extra: 1 } }), 'brief.audience');
  failsAt(withBrief({ stories: [{ extra: 1 }] }), 'brief.stories[0]');
  failsAt(withBrief({ lines: { 'open-pricing': { extra: 1 } } }), 'brief.lines');
});

test('brief: product, knows and action have length limits, audience.who and where are enums', () => {
  assert.deepEqual(errorsOf(withBrief({ product: 'x'.repeat(160), audience: { knows: 'x'.repeat(120), action: 'x'.repeat(60) } })), [], 'at the limits');
  failsAt(withBrief({ product: 'x'.repeat(161) }), 'brief.product');
  failsAt(withBrief({ audience: { knows: 'x'.repeat(121) } }), 'brief.audience.knows');
  failsAt(withBrief({ audience: { action: 'x'.repeat(61) } }), 'brief.audience.action');
  for (const who of AUDIENCES) assert.deepEqual(errorsOf(withBrief({ audience: { who } })), [], who);
  for (const where of PLACES) assert.deepEqual(errorsOf(withBrief({ audience: { where } })), [], where);
  failsAt(withBrief({ audience: { who: 'pirate' } }), 'brief.audience.who');
  failsAt(withBrief({ audience: { where: 'moon' } }), 'brief.audience.where');
});

test('brief.length: a tier, or a whole number of seconds from 10 to 300', () => {
  for (const length of [...LENGTH_TIERS, 10, 90, 300]) assert.deepEqual(errorsOf(withBrief({ length })), [], String(length));
  for (const length of [9, 301, 'long', 12.5, true]) failsAt(withBrief({ length }), 'brief.length');
});

const storyOf = (extra) => ({ useCase: 'find-pricing', why: 'Buyers ask about cost first', ...extra });

test('brief.stories: up to 5, with why up to 160 characters', () => {
  const story = storyOf();
  assert.deepEqual(errorsOf(withBrief({ stories: Array(5).fill(story) })), [], 'five stories');
  failsAt(withBrief({ stories: Array(6).fill(story) }), 'brief.stories');
  assert.deepEqual(errorsOf(withBrief({ stories: [storyOf({ why: 'x'.repeat(160) })] })), [], 'why of 160');
  failsAt(withBrief({ stories: [storyOf({ why: 'x'.repeat(161) })] }), 'brief.stories[0].why');
});

test('brief.stories: useCase and why are required, evidence is optional', () => {
  assert.deepEqual(errorsOf(withBrief({ stories: [storyOf()] })), [], 'no evidence is fine');
  const { useCase: _u, ...noUseCase } = storyOf();
  const { why: _w, ...noWhy } = storyOf();
  assert.deepEqual(problemsAt(withBrief({ stories: [storyOf(), noUseCase] }), 'brief.stories[1].useCase'), ['a story needs a use case: the id of a use case in this file']);
  assert.deepEqual(problemsAt(withBrief({ stories: [noWhy] }), 'brief.stories[0].why'), ['a story needs a why: one line on why this viewer cares']);
  assert.equal(problemsAt(withBrief({ stories: [{}] }), 'brief.stories[0].useCase').length, 1, 'an empty story lacks both');
  assert.equal(problemsAt(withBrief({ stories: [{}] }), 'brief.stories[0].why').length, 1, 'an empty story lacks both');
  assert.deepEqual(problemsAt(withBrief({ stories: [storyOf()] }), 'brief.stories[0].useCase'), []);
});

test('brief.stories: a use case that does not exist is a problem', () => {
  assert.deepEqual(problemsAt(withBrief({ stories: [{ useCase: 'find-pricing' }, { useCase: 'no-such' }] }), 'brief.stories[1].useCase'), ['no use case "no-such"']);
  assert.deepEqual(problemsAt(withBrief({ stories: [{ useCase: 'find-pricing' }] }), 'brief.stories[0].useCase'), []);
  assert.deepEqual(problemsAt(withBrief({ stories: [{ useCase: 'open-home' }] }), 'brief.stories[0].useCase'), ['no use case "open-home"'], 'a step id is not a use case id');
});

test('brief.stories: evidence is user, a path, or an address on the demo origins', () => {
  const evidence = (value) => withBrief({ stories: [storyOf({ evidence: value })] });
  const good = ['user', '/', '/pricing', '/features#waitlist', 'https://shop.example.test/pricing'];
  for (const value of good) assert.deepEqual(errorsOf(evidence(value)), [], value);
  const bad = ['https://other.example.test/x', '//other.example.test/x', 'http://shop.example.test/x', 'pricing', 'the internet', 'ftp://shop.example.test/x'];
  for (const value of bad) assert.deepEqual(problemsAt(evidence(value), 'brief.stories[0].evidence'), ["not on this demo's origins"], value);
});

test('brief.stories: evidence may use an extra origin, and may not carry a user name or password', () => {
  const spec = { ...example(), origins: ['https://shop.example.test', 'https://docs.example.test'], brief: { stories: [storyOf({ evidence: 'https://docs.example.test/start' })] } };
  assert.deepEqual(errorsOf(spec), [], 'an extra origin');
  const secret = withBrief({ stories: [storyOf({ evidence: 'https://me:pw@shop.example.test/x' })] });
  assert.match(problemsAt(secret, 'brief.stories[0].evidence').join(), /user name or password/);
  assert.ok(!messages(secret).includes('pw@'), 'the password is never echoed');
});

test('brief.stories: a full address is accepted when its origin is one of the demo origins, whatever the scheme', () => {
  const { opening: _opening, ...rest } = example(); // its facts cite the example's own https origin
  const local = (evidence, origins) => ({ ...rest, source: { url: 'http://localhost:4000/home' }, origins, brief: { stories: [storyOf({ evidence })] } });
  assert.deepEqual(errorsOf(local('http://localhost:4000/pricing', ['http://localhost:4000'])), [], 'an http demo cites its own page');
  assert.deepEqual(errorsOf(local('http://docs.example.test/start', ['http://localhost:4000', 'http://docs.example.test'])), [], 'an http extra origin');
  assert.deepEqual(problemsAt(local('https://localhost:4000/pricing', ['http://localhost:4000']), 'brief.stories[0].evidence'), ["not on this demo's origins"], 'another scheme is another origin');
  assert.deepEqual(problemsAt(local('http://localhost:4001/pricing', ['http://localhost:4000']), 'brief.stories[0].evidence'), ["not on this demo's origins"], 'another port');
});

test('brief.lines: keys are step ids of any use case; say up to 200 and super up to 42', () => {
  assert.deepEqual(errorsOf(withBrief({ lines: { 'open-home': { say: 'x'.repeat(200), super: 'x'.repeat(42) }, 'type-query': {}, 'open-first-result': { say: 'Hi' } } })), [], 'steps of both use cases');
  failsAt(withBrief({ lines: { 'open-home': { say: 'x'.repeat(201) } } }), 'brief.lines.open-home.say');
  failsAt(withBrief({ lines: { 'open-home': { super: 'x'.repeat(43) } } }), 'brief.lines.open-home.super');
  failsAt(withBrief({ lines: { 'open-home': { say: '' } } }), 'brief.lines.open-home.say');
});

test('brief.lines: a super is counted as make-motion counts it, in UTF-16 units: an astral character is two', () => {
  const smile = String.fromCodePoint(0x1f600);
  const super_ = (text) => problemsAt(withBrief({ lines: { 'open-home': { super: text } } }), 'brief.lines.open-home.super');
  assert.deepEqual(super_(smile.repeat(21)), [], '42 units');
  assert.equal(super_(smile.repeat(22)).length, 1, '22 characters but 44 units: make-motion would refuse it');
  assert.match(super_(smile.repeat(22))[0], /44 characters.*at most 42/);
});

test('brief.lines: a say holds one sentence by make-motion\'s rule; none is fine (the drafter adds the full stop)', () => {
  const at = 'brief.lines.open-home.say';
  const say = (text) => problemsAt(withBrief({ lines: { 'open-home': { say: text } } }), at);
  assert.deepEqual(say('One. Two.'), ['2 sentences; write one sentence a step']);
  assert.deepEqual(say('Find it. Then go? Now!'), ['3 sentences; write one sentence a step']);
  assert.deepEqual(say('Use e.g. the filter.'), ['2 sentences; write one sentence a step']);
  assert.deepEqual(say('Ask "why?" then go.'), ['2 sentences; write one sentence a step']);
  assert.deepEqual(say('Click "Save." now'), ['2 sentences; write one sentence a step'], 'make-motion counts the words after the last end as a sentence');
  for (const fine of ['Find it', 'Find it.', 'Wait... then go.', 'Wait...', 'Click "Save."', 'Save 3.5 percent on v2.0 now.', 'Find *any* order.', 'snake_case and 2 * 3.']) {
    assert.deepEqual(say(fine), [], fine);
  }
});

test('brief.lines: a say with a * or _ that does not pair is a problem', () => {
  const at = 'brief.lines.open-home.say';
  for (const text of ['Use _drafts to save.', 'Find *any order.', 'Use *a *b* c*.']) {
    assert.deepEqual(problemsAt(withBrief({ lines: { 'open-home': { say: text } } }), at), ['an unpaired * or _'], text);
  }
  assert.deepEqual(problemsAt(withBrief({ lines: { 'open-home': { say: 'Escape \\* here.' } } }), at), []);
});

test('brief.lines: a super is not read as a say; a line with no say has no say problem', () => {
  assert.deepEqual(errorsOf(withBrief({ lines: { 'open-home': { super: 'One. Two. *x' } } })), []);
});

test('brief.lines: a key that is no step is a problem', () => {
  assert.deepEqual(problemsAt(withBrief({ lines: { 'open-home': { say: 'Hi' }, 'no-step': { say: 'Hi' } } }), 'brief.lines.no-step'), ['no step "no-step"']);
  assert.deepEqual(problemsAt(withBrief({ lines: { 'find-pricing': { say: 'Hi' } } }), 'brief.lines.find-pricing'), ['no step "find-pricing"'], 'a use case id is not a step id');
});

test('the example carries a brief, one fact with a step and one line, and its plan hash is the same without them', () => {
  const spec = example();
  assert.ok(spec.brief?.lines && Object.keys(spec.brief.lines).length >= 1, 'the example has a line');
  assert.ok(spec.opening.facts.some((f) => f.step !== undefined), 'the example has a fact with a step');
  const { brief, ...rest } = spec;
  const bare = { ...rest, opening: { ...rest.opening, facts: rest.opening.facts.map(({ step: _step, ...fact }) => fact) } };
  assert.equal(planHash(spec, []), planHash(bare, []));
});

test('opening.facts[].step is optional and names a step', () => {
  const opening = (fact) => ({ ...example(), opening: { hook: 'A hook', facts: [fact] } });
  assert.deepEqual(errorsOf(opening({ text: 'A fact', from: 'user', step: 'open-pricing' })), [], 'a real step');
  assert.deepEqual(problemsAt(opening({ text: 'A fact', from: 'user', step: 'no-step' }), 'opening.facts[0].step'), ['no step "no-step"']);
  failsAt(opening({ text: 'A fact', from: 'user', step: 7 }), 'opening.facts[0].step');
});

test('siblingDir is the folder next to this skill; a missing sibling names the install command', () => {
  assert.equal(path.basename(siblingDir('make-explainer')), 'make-explainer');
  assert.throws(() => siblingDir('../etc'), TypeError);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-sib-'));
  assert.throws(() => siblingScript('make-explainer', 'scripts/build.mjs', { root }), (e) => e instanceof SiblingError && /npx --yes skills@.* add .*make-explainer/.test(e.message) && /make-explainer/.test(e.command));
});

test('siblingScript is the absolute path of a script that exists; a folder without it is a SiblingError that says which script', () => {
  assert.equal(siblingScript('make-explainer', 'scripts/build.mjs'), path.join(siblingDir('make-explainer'), 'scripts', 'build.mjs'));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-sib-'));
  fs.mkdirSync(path.join(root, 'make-explainer'));
  assert.throws(() => siblingScript('make-explainer', 'scripts/build.mjs', { root }), (e) => e instanceof SiblingError && /scripts\/build\.mjs not found/.test(e.message));
  assert.throws(() => siblingScript('make-explainer', '../../etc/passwd', { root }), TypeError);
  assert.throws(() => siblingScript('make-explainer', '/etc/passwd', { root }), TypeError);
});

// make-motion refuses a film whose take has a step id of 41 characters, so a demo.json must stop at 40 (make-motion's take.mjs and walk.mjs).
const ID_40 = `a${'b'.repeat(39)}`;

test('a step id of 41 characters is a spec error naming the 40-character limit; 40 is valid', () => {
  assert.equal(ID_40.length, 40);
  assert.deepEqual(errorsOf(withSteps([step({ id: ID_40 })])), [], '40 characters');
  const errors = errorsOf(withSteps([step({ id: `${ID_40}c` })]));
  assert.ok(errors.some((e) => e.path.includes('steps') && /40 characters/.test(e.message)), `expected a 40-character error, got:\n${messages(withSteps([step({ id: `${ID_40}c` })]))}`);
});

test('the step id limit equals make-motion\'s, so the two cannot drift', () => {
  const motion = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../make-motion');
  const patterns = [
    [path.join(motion, 'scripts/v2/take.mjs'), /const STEP_ID = \/(.+)\/;/],
    [path.join(motion, 'engine/kinds/walk.mjs'), /const ID_PATTERN = '(.+)';/],
  ];
  for (const [file, re] of patterns) {
    const found = re.exec(fs.readFileSync(file, 'utf8'));
    assert.ok(found, `no id pattern found in ${file}`);
    assert.equal(ID_PATTERN, found[1], path.basename(file));
  }
});
