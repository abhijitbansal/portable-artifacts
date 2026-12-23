// shared/scroll: the pure math of the runtime (loaded the way the page does, into a bare context), the limits, and
// the rules the CSS and the script must keep (gated, safe under reduced motion and print, never taking over scrolling).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { SCROLL_CSS, SCROLL_JS, SCROLL_HEAD_JS, SCROLL_SUPPORTS, STAGE_LIMITS } from '../scroll/index.mjs';

const sandbox = {};
vm.runInNewContext(fs.readFileSync(new URL('../scroll/runtime.js', import.meta.url), 'utf8'), sandbox);
const { PAScroll } = sandbox;

// The body of the first `@media <query> { ... }` block, found by counting braces.
function mediaBlock(css, query) {
  const start = css.indexOf(`@media ${query}`);
  assert.ok(start >= 0, `an @media ${query} block exists`);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}' && --depth === 0) return css.slice(css.indexOf('{', start) + 1, i);
  }
  throw new Error(`unclosed @media ${query}`);
}

test('pinProgress: 0 before the pin, 1 after it, linear between, and 1 when nothing can pin', () => {
  assert.equal(PAScroll.pinProgress(0, 3000, 1000), 0);
  assert.equal(PAScroll.pinProgress(-1000, 3000, 1000), 0.5);
  assert.equal(PAScroll.pinProgress(-2500, 3000, 1000), 1);
  assert.equal(PAScroll.pinProgress(200, 3000, 1000), 0);
  assert.equal(PAScroll.pinProgress(0, 800, 1000), 1);
});

test('range: where p sits inside the window [a, b], clamped, and a zero-width window is a step', () => {
  assert.equal(PAScroll.range(0.5, 0.25, 0.75), 0.5);
  assert.equal(PAScroll.range(0.1, 0.25, 0.75), 0);
  assert.equal(PAScroll.range(1, 0.25, 0.75), 1);
  assert.equal(PAScroll.range(0.5, 0.5, 0.5), 1);
  assert.equal(PAScroll.range(0.4, 0.5, 0.5), 0);
});

test('clamp01 and stepAt', () => {
  assert.equal(PAScroll.clamp01(-3), 0);
  assert.equal(PAScroll.clamp01(7), 1);
  assert.equal(PAScroll.clamp01(0.25), 0.25);
  assert.equal(PAScroll.clamp01(Number.NaN), 0);
  assert.equal(PAScroll.stepAt(0, 4), 0);
  assert.equal(PAScroll.stepAt(0.49, 4), 1);
  assert.equal(PAScroll.stepAt(1, 4), 3);
  assert.equal(PAScroll.stepAt(0.7, 1), 0);
});

test('coverProgress: how far the next block has slid over a sticky cover', () => {
  assert.equal(PAScroll.coverProgress(1500, 1000, 1000), 0.5);
  assert.equal(PAScroll.coverProgress(900, 1000, 1000), 0);
  assert.equal(PAScroll.coverProgress(5000, 1000, 1000), 1);
});

test('STAGE_LIMITS holds the caps as named constants', () => {
  assert.deepEqual({ ...STAGE_LIMITS, lengthSvh: [...STAGE_LIMITS.lengthSvh] }, { stages: 3, totalSvh: 1500, lengthSvh: [120, 600], defaultLengthSvh: 300 });
  assert.ok(Object.isFrozen(STAGE_LIMITS) && Object.isFrozen(STAGE_LIMITS.lengthSvh));
});

test('SCROLL_SUPPORTS is the gate the CSS uses', () => {
  assert.equal(SCROLL_SUPPORTS, '((animation-timeline: scroll()) and (animation-range: 0% 100%))');
});

test('the CSS is gated and safe', () => {
  assert.ok(SCROLL_CSS.includes(`@supports ${SCROLL_SUPPORTS}`), 'the timeline rules sit behind the support gate');
  for (const query of ['(prefers-reduced-motion: reduce)', 'print']) {
    const block = mediaBlock(SCROLL_CSS, query);
    assert.match(block, /position:\s*static/, `${query} unpins`);
    assert.match(block, /height:\s*auto/, `${query} lets the stage take its natural height`);
    assert.match(block, /--p:\s*1\s*!important/, `${query} shows the final state whatever --p was`);
  }
  assert.match(SCROLL_CSS, /@property --p\s*\{[^}]*initial-value:\s*1/, 'the default of --p is the final state');
  for (const m of SCROLL_CSS.matchAll(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g)) {
    assert.doesNotMatch(m[0], /filter/, 'no keyframes animate filter or backdrop-filter');
  }
  assert.doesNotMatch(SCROLL_CSS, /url\(/);
  assert.doesNotMatch(SCROLL_CSS, /(?<![-\w])(?:backdrop-)?filter\s*:/, 'the engine never sets a filter');
});

test('the timeline animation names its timeline after the shorthand and has a non-zero duration (Firefox)', () => {
  const rule = SCROLL_CSS.match(/animation:\s*pa-p\s+([^;]*);\s*animation-timeline:/);
  assert.ok(rule, 'animation-timeline follows the animation shorthand');
  assert.match(rule[1], /\b\d+(?:\.\d+)?s\b/, 'the shorthand has a duration');
  assert.doesNotMatch(rule[1], /\b0s\b/);
});

test('the script never takes over scrolling and never calls out', () => {
  for (const banned of ['wheel', 'touchmove', 'preventDefault', 'fetch(', 'XMLHttpRequest', 'import(', "behavior: 'smooth'", 'behavior:"smooth"', '</script']) {
    assert.ok(!SCROLL_JS.includes(banned), `SCROLL_JS must not contain ${banned}`);
    assert.ok(!SCROLL_HEAD_JS.includes(banned), `SCROLL_HEAD_JS must not contain ${banned}`);
  }
});

test('the head script arms the page only when motion is allowed and disarms it after 2000 ms', () => {
  assert.match(SCROLL_HEAD_JS, /prefers-reduced-motion: reduce/);
  assert.match(SCROLL_HEAD_JS, /classList\.add\(['"]pa-scroll['"]/);
  assert.match(SCROLL_HEAD_JS, /2000/);
  assert.match(SCROLL_HEAD_JS, /PAScrollReady/);
  assert.doesNotThrow(() => new vm.Script(SCROLL_HEAD_JS), 'it parses');
  assert.doesNotThrow(() => new vm.Script(SCROLL_JS), 'the runtime parses');
});
