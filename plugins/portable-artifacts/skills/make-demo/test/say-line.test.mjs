// sayLine: one sentence per step, with nothing from the page that make-motion reads as markup. The parser under test's reader is make-motion's own
// parseSay, imported from the sibling skill, so "one sentence" is what make-motion counts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sayLine, sayable, lineOf, superOf, sentenceCount as endsIn, unpairedMark, plainSay } from '../scripts/lib/say-line.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { parseSay } = await import(pathToFileURL(path.join(SKILL, '..', 'make-motion', 'engine', 'script', 'say.mjs')).href);

const HOSTILE = [
  'Save. Now? *all* (5) [x]',
  'Done!!! Really?',
  '_aside_ and *bold* text',
  'Wait... (0.5) then go',
  'Read [word](/ipa/) now',
  '…',
  '*',
  '"quoted." (and) {braces}',
  'a.b.c. d?e!',
  'Line one.\nLine two.',
  '‮RTL​. end',
  'x'.repeat(300),
  '(2.5) (0.1)',
  '**bold** __init__ snake_case',
];

const row = (over) => ({ do: 'click', target: { role: 'button', name: 'Save' }, value: null, intent: null, address: null, ...over });
const sentenceCount = (line) => parseSay(line).tokens.filter((t) => t.sentenceEnd).length;
const endsOnce = (line) => {
  const { tokens } = parseSay(line);
  return sentenceCount(line) === 1 && tokens.at(-1).sentenceEnd;
};

test('a name with sentence marks, emphasis marks and a pause gives the plain words', () => {
  assert.equal(sayLine(row({ target: { role: 'button', name: 'Save. Now? *all* (5) [x]' } })), 'Click Save Now all 5 x.');
});

test('each verb gives its sentence', () => {
  const named = { role: 'textbox', name: 'Search' };
  assert.equal(sayLine(row({ do: 'goto', target: null, address: 'https://a.test/walk/' })), 'Open walk.');
  assert.equal(sayLine(row({ do: 'goto', target: null, address: 'https://a.test/' })), 'Open the start page.');
  assert.equal(sayLine(row({ do: 'hover' })), 'Point at Save.');
  assert.equal(sayLine(row({ do: 'type', target: named, value: '42' })), 'Type 42 into Search.');
  assert.equal(sayLine(row({ do: 'select', target: named, value: 'Blue' })), 'Choose Blue in Search.');
  assert.equal(sayLine(row({ do: 'press', target: named, value: 'Control+a' })), 'Press Control a.');
  assert.equal(sayLine(row({ do: 'scroll' })), 'Scroll to Save.');
  assert.equal(sayLine(row({ do: 'scroll', target: null, value: 400 })), 'Scroll down.');
  assert.equal(sayLine(row({ do: 'wait', target: null, value: 2 })), 'Wait a moment.');
  assert.equal(sayLine(row({ do: 'show' })), 'Here is Save.');
  assert.equal(sayLine(row({ do: 'click', target: null, intent: 'open the (*menu*)' })), 'Open the menu.');
});

test('an empty name or a name of marks only says this step', () => {
  assert.equal(sayLine(row({ target: { role: 'button', name: '' } })), 'Click this step.');
  assert.equal(sayLine(row({ target: { role: 'button', name: '*...*' } })), 'Click this step.');
  assert.equal(sayable(null), 'this step');
});

test('a hostile name gives exactly one sentence with no markup, for every verb that names it', () => {
  for (const name of HOSTILE) {
    for (const verb of ['click', 'hover', 'show', 'scroll']) {
      const line = sayLine(row({ do: verb, target: { role: 'button', name } }));
      assert.ok(endsOnce(line), `${verb} ${JSON.stringify(name)} -> ${JSON.stringify(line)}`);
      assert.doesNotMatch(parseSay(line).plain, /[*_([\]]/, line);
      assert.match(line, /^[\p{Lu}\p{N}]/u, `capitalised: ${line}`);
    }
    const typed = sayLine(row({ do: 'type', value: name, target: { role: 'textbox', name } }));
    assert.ok(endsOnce(typed), `type ${JSON.stringify(name)} -> ${JSON.stringify(typed)}`);
    const opened = sayLine(row({ do: 'goto', target: null, address: `https://a.test/${encodeURIComponent(name)}` }));
    assert.ok(endsOnce(opened), `goto ${JSON.stringify(name)} -> ${JSON.stringify(opened)}`);
  }
});

test('sentences joined by a space stay one per step', () => {
  const lines = HOSTILE.map((name) => sayLine(row({ target: { role: 'button', name } })));
  assert.equal(sentenceCount(lines.join(' ')), lines.length);
});

test('a 300-character typed value cuts to 60 characters', () => {
  const line = sayLine(row({ do: 'type', value: 'a'.repeat(300), target: { role: 'textbox', name: 'Search' } }));
  assert.equal(line, `Type ${'a'.repeat(60)} into Search.`);
  const words = sayable('word '.repeat(40));
  assert.ok(words.length <= 60 && words.endsWith('word'), words);
});

// ---- lineOf and superOf: the written lines of brief.lines, else the placeholder ----

const step = { id: 'search' };

test('lineOf with no lines, or no line for the step, gives the placeholder and written false', () => {
  const placeholder = { say: 'Click Save.', written: false };
  assert.deepEqual(lineOf(step, row()), placeholder);
  assert.deepEqual(lineOf(step, row(), {}), placeholder);
  assert.deepEqual(lineOf(step, row(), { lines: {} }), placeholder);
  assert.deepEqual(lineOf(step, row(), { lines: { other: { say: 'Hi.' } } }), placeholder);
  assert.deepEqual(lineOf(step, row(), { lines: { search: { super: 'Order search' } } }), placeholder, 'a line with only a super has no say');
});

test('lineOf uses a written say as it is, trimmed, and says written true', () => {
  const lines = { search: { say: '  Find any order in a second.  ' } };
  assert.deepEqual(lineOf(step, row(), { lines }), { say: 'Find any order in a second.', written: true });
});

test('lineOf leaves markup and extra sentences in a written say alone', () => {
  const lines = { search: { say: 'Find *any* order. (0.5) Then go?' } };
  assert.equal(lineOf(step, row(), { lines }).say, 'Find *any* order. (0.5) Then go?');
});

test('lineOf adds a full stop to a written say with no sentence end', () => {
  assert.equal(lineOf(step, row(), { lines: { search: { say: 'Find any order' } } }).say, 'Find any order.');
  assert.equal(lineOf(step, row(), { lines: { search: { say: 'Find any order?' } } }).say, 'Find any order?');
  assert.equal(lineOf(step, row(), { lines: { search: { say: 'Wow!' } } }).say, 'Wow!');
});

test('superOf gives the trimmed super, else undefined', () => {
  assert.equal(superOf(step, { lines: { search: { super: '  Order search ' } } }), 'Order search');
  assert.equal(superOf(step, { lines: { search: { say: 'Hi.' } } }), undefined);
  assert.equal(superOf(step, { lines: {} }), undefined);
  assert.equal(superOf(step), undefined);
});

test('sentenceCount counts the words that end a sentence, and a run of words after the last end as one more', () => {
  assert.equal(endsIn('One. Two? Three!'), 3);
  assert.equal(endsIn('Wait... then go.'), 1, 'an ellipsis is a pause, not an end');
  assert.equal(endsIn('Save 3.5 percent'), 1, 'a run with no end is one sentence, as make-motion counts it');
  assert.equal(endsIn('One. and more'), 2, 'the words after the last end are a sentence');
  assert.equal(endsIn(''), 0);
});

// make-motion's reading (engine/script/say.mjs and timing.mjs groupSentences), pinned against its own parser: the same count (each word that ends a
// sentence, and a run after the last end as one more), and the same refusal of a mark that does not pair.
const sentencesOf = (text) => {
  const { tokens } = parseSay(text);
  return tokens.filter((t) => t.sentenceEnd).length + (tokens.at(-1).sentenceEnd ? 0 : 1);
};
const READS = [
  'Wait...', 'Wait…', 'Wait... then go.', 'Really...?', 'Wait.. then go.', 'a....b', 'Wait (0.5) then go.', 'Wait (0.5).', 'Wait (0.5)',
  'Click "Save." now', 'Ask "why?" then go.', 'Done.)', '(Done.) Next.', "He said 'go.' Then left.", 'Say “go.” Then wait.',
  'v2.0 ships', 'Save 3.5 percent on fees.', 'See example.com now.', 'Use e.g. the filter.', 'One. Two? Three!', 'ok (0.4), then', 'ok . then', 'Hi. .',
  'Find *any* order.', 'Find *any order*.', 'Find *any order.*', 'Use _drafts_ here.', '*a*_b_ done.', 'snake_case and 2 * 3 and a*b.', '**bold** __init__ done.',
  'Escape \\* and \\_ here.', 'Read [word](/ipa/) now.', '(2024) was a year.', 'Wait...!', '...', '…', 'No end', 'Line one.\nLine two.',
  'Find *any order', 'Use _drafts to save', 'Find any* order', 'Use *a *b* c*', 'Use _a _b_ c_', '*a (*"b"*) c*',
];

test('sentenceCount and unpairedMark give what make-motion\'s parseSay gives, on a corpus of lines', () => {
  for (const text of READS) {
    let expected;
    try {
      expected = { count: sentencesOf(text), unpaired: false };
    } catch (e) {
      assert.match(e.message, /^(?:unclosed|nested|empty say)/, text);
      if (e.message.startsWith('empty say')) continue; // a line of pauses only: no word, no mark
      expected = { unpaired: true };
    }
    assert.equal(unpairedMark(text), expected.unpaired, `unpaired: ${JSON.stringify(text)}`);
    if (!expected.unpaired) assert.equal(endsIn(text), expected.count, `count: ${JSON.stringify(text)}`);
  }
});

test('sentenceCount: ellipsis, closing quotes and brackets, decimals and versions as make-motion reads them', () => {
  assert.equal(endsIn('Wait...'), 1, 'a pause is no end: the run is one sentence');
  assert.equal(endsIn('Click "Save." now'), 2, 'the closing quote ends one; "now" is a run after it');
  assert.equal(endsIn('Click "Save."'), 1);
  assert.equal(endsIn('Ask "why?" then go.'), 2);
  assert.equal(endsIn('(Done.) Next.'), 2);
  assert.equal(endsIn('v2.0 ships'), 1, 'a version is no end');
  assert.equal(endsIn('Use e.g. the filter.'), 2, 'make-motion ends a sentence after e.g.');
});

test('unpairedMark is true only for a * or _ that opens and never closes', () => {
  assert.equal(unpairedMark('Use _drafts to save'), true);
  assert.equal(unpairedMark('Find *any order'), true);
  assert.equal(unpairedMark('Find *any* order.'), false);
  assert.equal(unpairedMark('snake_case and 2 * 3.'), false);
});

test('plainSay drops the marks make-motion would read and keeps the words, the dots and every literal mark', () => {
  assert.equal(plainSay('Find *any* _quick_ order.'), 'Find any quick order.');
  assert.equal(plainSay('Wait (0.5) then go... now'), 'Wait then go... now');
  assert.equal(plainSay('Read [word](/ipa/) now.'), 'Read word now.');
  assert.equal(plainSay('Escape \\* and \\_ here.'), 'Escape * and _ here.');
  assert.equal(plainSay('snake_case and 2 * 3 and a*b.'), 'snake_case and 2 * 3 and a*b.');
  assert.equal(plainSay('**bold** __init__ done.'), '**bold** __init__ done.');
  assert.equal(plainSay('Find *any order.'), 'Find *any order.', 'an unpaired mark is left as written: spec.mjs refuses the line');
  assert.equal(plainSay('Plain words.'), 'Plain words.');
});

test('lineOf gives a trailing ellipsis a full stop that make-motion reads as the end', () => {
  for (const say of ['Wait...', 'Wait…', 'Wait...  ']) {
    const out = lineOf(step, row(), { lines: { search: { say } } }).say;
    const { tokens } = parseSay(out);
    assert.equal(tokens.filter((t) => t.sentenceEnd).length, 1, out);
    assert.equal(tokens.at(-1).sentenceEnd, true, out);
  }
  assert.equal(lineOf(step, row(), { lines: { search: { say: 'Wait... then go' } } }).say, 'Wait... then go.');
  assert.equal(lineOf(step, row(), { lines: { search: { say: 'Wait... then go.' } } }).say, 'Wait... then go.', 'an ellipsis inside a line does not call for a stop');
  assert.equal(lineOf(step, row(), { lines: { search: { say: 'Ask "why?"' } } }).say, 'Ask "why?"', 'a closing quote after a stop already ends the line');
});
