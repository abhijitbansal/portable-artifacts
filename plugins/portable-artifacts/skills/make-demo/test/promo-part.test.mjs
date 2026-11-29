// partOf and textNote: a step's box becomes a region of its frame, grown to a readable part and kept inside the frame; and the note for page text that
// would show too small. Pure numbers, no frame opened.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partOf, textNote, PART_MIN_CSS, PART_SHOWN_PX, PART_SHOWN_H, PART_ASPECT_MAX, TEXT_MIN_PX } from '../scripts/lib/promo-part.mjs';

const VIEW = { width: 960, height: 540 };
const cssWidth = (part) => part[2] * VIEW.width;
const cssHeight = (part) => part[3] * VIEW.height;
const EPS = 1e-9;

test('the measured constants are the phase 5 Task 1 values', () => {
  assert.deepEqual(PART_MIN_CSS, { '9:16': 320, '16:9': 480 });
  assert.deepEqual(PART_SHOWN_PX, { '9:16': 888, '16:9': 1380 });
  assert.deepEqual(PART_SHOWN_H, { '9:16': 1100, '16:9': 600 });
  assert.equal(PART_ASPECT_MAX, 4);
  assert.equal(TEXT_MIN_PX, 26);
});

test('a small box grows to the format minimum width about its centre, keeping its aspect', () => {
  const tab = { x: 127, y: 157, width: 76, height: 41.6 };
  for (const format of ['9:16', '16:9']) {
    const part = partOf(tab, VIEW, format);
    assert.ok(Math.abs(cssWidth(part) - PART_MIN_CSS[format]) < 0.1, `${format}: ${cssWidth(part)}`);
    assert.ok(Math.abs(cssWidth(part) / cssHeight(part) - 76 / 41.6) < 0.01, 'aspect kept');
    const centreX = (part[0] + part[2] / 2) * VIEW.width;
    assert.ok(Math.abs(centreX - 165) < 0.1 || part[0] === 0, `centre ${centreX}`);
  }
});

test('a box already wider than the minimum is not grown', () => {
  const part = partOf({ x: 100, y: 100, width: 600, height: 300 }, VIEW, '9:16');
  assert.deepEqual(part, [0.1042, 0.1852, 0.625, 0.5556]);
});

test('fractions are rounded to 4 places', () => {
  const part = partOf({ x: 260, y: 272.78125, width: 212, height: 121.796875 }, VIEW, '9:16');
  for (const f of part) assert.equal(f, Math.round(f * 1e4) / 1e4);
});

test('a box cut to under half of its area by the viewport edge gives null; 80 percent on screen is kept and shifted inside', () => {
  assert.equal(partOf({ x: 900, y: 100, width: 200, height: 50 }, VIEW, '9:16'), null, '60 of 200 wide is 30 percent');
  const kept = partOf({ x: 800, y: 100, width: 200, height: 50 }, VIEW, '9:16');
  assert.notEqual(kept, null);
  assert.ok(kept[0] + kept[2] <= 1 + EPS, 'kept inside the right edge');
  assert.ok(cssWidth(kept) >= 320 - 0.1);
});

test('a box wholly off the page, above it or left of it gives null', () => {
  assert.equal(partOf({ x: 100, y: 600, width: 100, height: 40 }, VIEW, '9:16'), null);
  assert.equal(partOf({ x: 100, y: -300, width: 100, height: 40 }, VIEW, '9:16'), null);
  assert.equal(partOf({ x: -500, y: 100, width: 100, height: 40 }, VIEW, '16:9'), null);
});

test('a hairline box gets a part no wider than 4 times its height, in CSS px of the frame', () => {
  for (const format of ['9:16', '16:9']) {
    const part = partOf({ x: 100, y: 100, width: 300, height: 2 }, VIEW, format);
    assert.ok(cssWidth(part) / cssHeight(part) <= PART_ASPECT_MAX, `${format}: ${cssWidth(part) / cssHeight(part)}`);
  }
});

test('a part is never wider or taller than the viewport', () => {
  const huge = partOf({ x: 0, y: 0, width: 1200, height: 600 }, VIEW, '16:9');
  assert.deepEqual(huge, [0, 0, 1, 1]);
  const tall = partOf({ x: 100, y: 0, width: 10, height: 540 }, VIEW, '9:16');
  assert.ok(tall[3] <= 1 && tall[2] <= 1);
});

test('50 random boxes: every fraction in 0..1, the part inside the frame, the aspect cap held', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  let kept = 0;
  for (let i = 0; i < 50; i += 1) {
    const box = { x: random() * 1400 - 300, y: random() * 900 - 200, width: 1 + random() * 600, height: 1 + random() * 400 };
    for (const format of ['9:16', '16:9']) {
      const part = partOf(box, VIEW, format);
      if (part === null) continue;
      kept += 1;
      const [x, y, w, h] = part;
      for (const f of part) assert.ok(f >= 0 && f <= 1, JSON.stringify({ box, part }));
      assert.ok(x + w <= 1 + EPS && y + h <= 1 + EPS, JSON.stringify({ box, part }));
      assert.ok(w > 0 && h > 0);
      assert.ok(cssWidth(part) / cssHeight(part) <= PART_ASPECT_MAX + EPS, JSON.stringify({ box, part }));
    }
  }
  assert.ok(kept > 20, 'the sample must keep enough boxes to mean something');
});

test('textNote: small text on a wide part is named; larger text on a small part is not; no textPx gives none', () => {
  const wide = partOf({ x: 20, y: 20, width: 900, height: 300 }, VIEW, '9:16');
  const note = textNote({ id: 'hover', textPx: 12 }, wide, VIEW, '9:16');
  assert.match(note, /^step hover: page text shows at about 12 px, under 26; pick a step with larger text or leave it out$/);
  const small = partOf({ x: 100, y: 100, width: 320, height: 100 }, VIEW, '9:16');
  assert.equal(textNote({ id: 'hover', textPx: 14 }, small, VIEW, '9:16'), null);
  assert.equal(textNote({ id: 'hover', textPx: null }, wide, VIEW, '9:16'), null);
});

test('textNote uses the format\'s shown width: the same part reads larger at 16:9', () => {
  const part = [0.1, 0.1, 0.9375, 0.5]; // 900 CSS px wide
  assert.match(textNote({ id: 's', textPx: 12 }, part, VIEW, '9:16'), /about 12 px/);
  assert.match(textNote({ id: 's', textPx: 12 }, part, VIEW, '16:9'), /about 18 px/);
});

test('textNote counts the shown height too: a tall narrow part with small text is named although its width would show it large', () => {
  const tall = { width: 320, height: 1200 };
  const part = partOf({ x: 0, y: 0, width: 1, height: 1000 }, tall, '9:16');
  assert.deepEqual(part, [0, 0, 1, 1]);
  assert.match(textNote({ id: 'tall', textPx: 12 }, part, tall, '9:16'), /^step tall: page text shows at about 11 px, under 26;/);
  assert.equal(textNote({ id: 'tall', textPx: 30 }, part, tall, '9:16'), null, 'text that is large enough in both directions gives none');
});
