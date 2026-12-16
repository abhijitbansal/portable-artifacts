// The pure parts of what a page says about itself: trimming it to lines, counting the printed lines, capping them across pages.
// No browser here; test/scout-browser.test.mjs runs readAbout on the showcase fixture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trimAbout, capAbouts, aboutLines } from '../scripts/lib/page-about.mjs';

const sections = (n) => Array.from({ length: n }, (_, i) => ({ heading: `Section ${i + 1}`, lead: `Sentence ${i + 1}.` }));
const full = {
  description: 'Fernlane keeps a small team on one board.',
  hero: { heading: 'Keep the whole team on one board.', lead: 'Everyone sees what is next.' },
  nav: ['Features', 'Pricing', 'Docs'],
  sections: sections(2),
  actions: ['Start free trial'],
  plans: [{ name: 'Starter', price: '$0 a month' }, { name: 'Team', price: '$12 a month' }],
};

// ---- trimAbout ----

test('trimAbout cuts a 300-character lead to 160 characters ending in an ellipsis', () => {
  const about = trimAbout({ hero: { heading: 'Title', lead: 'x'.repeat(300) } });
  assert.equal([...about.hero.lead].length, 160);
  assert.ok(about.hero.lead.endsWith('…'));
  assert.equal(about.hero.heading, 'Title');
});

test('trimAbout lineMax is an option, and a string at the limit is not cut', () => {
  assert.equal(trimAbout({ description: 'a'.repeat(160) }).description, 'a'.repeat(160));
  assert.equal(trimAbout({ description: 'abcdefghij' }, { lineMax: 5 }).description, 'abcd…');
});

test('trimAbout caps the printed lines of a page at perPage (40 by default; the item caps keep a page under it)', () => {
  const about = trimAbout({ sections: sections(50) }, { perPage: 10 });
  assert.equal(about.sections.length, 10);
  assert.equal(aboutLines(about).length, 10);
  assert.equal(about.sections[0].heading, 'Section 1', 'the first ones stay');
});

test('trimAbout perPage is an option and counts printed lines of every kind', () => {
  const about = trimAbout({ ...full, sections: sections(10) }, { perPage: 5 });
  assert.equal(aboutLines(about).length, 5);
  assert.equal(about.description, full.description, 'the description is the last to go');
});

test('trimAbout collapses whitespace and trims, and keeps the text otherwise as the page has it', () => {
  const about = trimAbout({ description: '  Write to\n\n  ada@example.test   today \t', nav: ['  Docs \n'] });
  assert.equal(about.description, 'Write to ada@example.test today');
  assert.deepEqual(about.nav, ['Docs']);
});

test('trimAbout drops empty strings, empty items and missing keys; nothing at all is an empty object', () => {
  assert.deepEqual(trimAbout(undefined), {});
  assert.deepEqual(trimAbout(null), {});
  assert.deepEqual(trimAbout({ description: '  ', hero: { heading: '', lead: '' }, nav: ['', ' '], sections: [{ heading: '', lead: 'x' }], actions: [], plans: [{ name: '', price: '$1' }] }), {});
  assert.deepEqual(trimAbout({ hero: { heading: 'H', lead: '' } }), { hero: { heading: 'H', lead: '' } });
});

test('trimAbout does not change what it was given', () => {
  const raw = { nav: [' A '], sections: sections(3) };
  const before = JSON.stringify(raw);
  trimAbout(raw);
  assert.equal(JSON.stringify(raw), before);
});

test('trimAbout bounds hostile data in Node: 100,000 nav items and a 5,000,000-character description come back as 12 items and at most 160 characters', () => {
  const about = trimAbout({ description: 'd'.repeat(5_000_000), nav: Array.from({ length: 100_000 }, (_, i) => `Item ${i}`) });
  assert.equal(about.nav.length, 12);
  assert.ok([...about.description].length <= 160);
});

test('trimAbout caps sections at 12, actions at 6 and plans at 8 before it counts lines, and cuts nav, action and plan names to 60 characters', () => {
  const long = 'n'.repeat(500);
  const about = trimAbout({
    sections: sections(500),
    actions: Array.from({ length: 500 }, () => long),
    plans: Array.from({ length: 500 }, () => ({ name: long, price: '$1' })),
    nav: [long],
  });
  assert.equal(about.sections.length, 12);
  assert.equal(about.actions.length, 6);
  assert.equal(about.plans.length, 8);
  assert.equal([...about.actions[0]].length, 60);
  assert.equal([...about.plans[0].name].length, 60);
  assert.equal([...about.nav[0]].length, 60);
});

test('trimAbout takes only strings and arrays: numbers, null and nested objects become empty strings and arrays, and nothing throws', () => {
  const weird = { description: 5, hero: { heading: 7, lead: { x: 1 } }, nav: 3, sections: { a: 1 }, actions: 'Start', plans: null };
  assert.deepEqual(trimAbout(weird), {});
  assert.deepEqual(trimAbout({ description: null, hero: 4, nav: [1, null, { a: 1 }, ['x'], 'Docs'], sections: [5, { heading: 9, lead: 1 }, { heading: 'S', lead: { a: 1 } }], actions: [false], plans: [{ name: [], price: 3 }, { name: 'P', price: {} }] }), {
    nav: ['Docs'],
    sections: [{ heading: 'S', lead: '' }],
    plans: [{ name: 'P', price: '' }],
  });
});

// ---- aboutLines ----

test('aboutLines of an empty object is the one line "about: nothing found"', () => {
  assert.deepEqual(aboutLines({}), ['about: nothing found']);
  assert.deepEqual(aboutLines({ nav: [], sections: [] }), ['about: nothing found']);
});

test('aboutLines prints one line each for the description, the hero, the navigation, every section, the actions and every plan', () => {
  assert.deepEqual(aboutLines(full), [
    '  description: Fernlane keeps a small team on one board.',
    '  hero: "Keep the whole team on one board." — Everyone sees what is next.',
    '  nav: Features | Pricing | Docs',
    '  section "Section 1": Sentence 1.',
    '  section "Section 2": Sentence 2.',
    '  actions: Start free trial',
    '  plan "Starter": $0 a month',
    '  plan "Team": $12 a month',
  ]);
});

test('aboutLines leaves out what is missing: a hero with no lead, a section with no sentence, a plan with no price', () => {
  assert.deepEqual(aboutLines({ hero: { heading: 'H', lead: '' }, sections: [{ heading: 'S', lead: '' }], plans: [{ name: 'P', price: '' }] }), [
    '  hero: "H"', '  section "S"', '  plan "P"',
  ]);
});

// ---- capAbouts ----

const pageOf = (id, about) => ({ id, about, url: `http://h.test/${id}` });

test('capAbouts keeps three pages of 60 lines to 120 lines in all: the first two whole, the third nothing', () => {
  const pages = ['p1', 'p2', 'p3'].map((id) => pageOf(id, { sections: sections(60) }));
  const capped = capAbouts(pages);
  assert.equal(aboutLines(capped[0].about).length, 60);
  assert.equal(aboutLines(capped[1].about).length, 60);
  assert.deepEqual(capped[2].about, { leftOut: true });
  assert.deepEqual(capped.map((p) => p.id), ['p1', 'p2', 'p3']);
  assert.equal(capped[2].url, 'http://h.test/p3', 'only about changes');
});

test('capAbouts trims later pages first: a page past the cap keeps its description and hero only', () => {
  const big = { description: 'D', hero: { heading: 'H', lead: 'L' }, sections: sections(100) };
  const capped = capAbouts([pageOf('p1', big), pageOf('p2', big)]);
  assert.equal(aboutLines(capped[0].about).length, 102);
  assert.deepEqual(capped[1].about, { description: 'D', hero: { heading: 'H', lead: 'L' } });
});

test('capAbouts total is an option; pages without an about (a wall) pass through and cost nothing', () => {
  const capped = capAbouts([pageOf('p1', { sections: sections(5) }), { id: 'p2', url: 'x', wall: 'a wall' }, pageOf('p3', { sections: sections(5) })], 6);
  assert.equal(aboutLines(capped[0].about).length, 5);
  assert.equal('about' in capped[1], false);
  assert.deepEqual(capped[2].about, { leftOut: true }, 'one line is left and the page has no description or hero');
});

test('a page the total cap left out prints "about: left out (over the 120-line total)", not "nothing found"; a page that had nothing still says nothing found', () => {
  const capped = capAbouts([pageOf('p1', { sections: sections(120) }), pageOf('p2', { sections: sections(3) }), pageOf('p3', {})]);
  assert.deepEqual(aboutLines(capped[1].about), ['about: left out (over the 120-line total)']);
  assert.deepEqual(capped[2].about, {}, 'a page with nothing is not marked as left out');
  assert.deepEqual(aboutLines(capped[2].about), ['about: nothing found']);
  assert.deepEqual(aboutLines({}), ['about: nothing found']);
});

test('capAbouts does not change the pages it was given', () => {
  const pages = [pageOf('p1', { sections: sections(100) })];
  const before = JSON.stringify(pages);
  capAbouts(pages, 10);
  assert.equal(JSON.stringify(pages), before);
});
