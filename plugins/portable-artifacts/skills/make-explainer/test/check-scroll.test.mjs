// check.mjs on pages with scroll stages: the motion-on pass (scroll stops, stalled stage), the no-JS pass and the
// print pass, and the promise that a page without a stage runs none of them. Pages are built here from the engine's
// own strings. Browser tests run one after another.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildFile, exampleFile, haveBrowser, scratchDir } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';
import { SCROLL_CSS, SCROLL_JS, SCROLL_HEAD_JS } from '../shared/scroll/index.mjs';

const CHECK = fileURLToPath(new URL('../scripts/check.mjs', import.meta.url));

const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

let counter = 0;
// A page with one 300 svh stage between two tall blocks. `css` is added after the engine's; `body` replaces the stage.
function stagePage({ css = '', body, runtime = SCROLL_JS, after = '', head = SCROLL_HEAD_JS, stageCss = SCROLL_CSS } = {}) {
  const stage = body ?? '<div class="pa-stage" data-pa-stage="pin" data-pa-steps="3" style="--stage-len:300"><div class="pa-pin"><h2 id="stage-h">The stage</h2><p id="stage-p">Text inside the stage.</p></div></div>';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Stage page</title>
<script>${head}</script>
<style>${stageCss}
html, body { margin: 0; }
.blk { height: 1400px; background: #eee; }
.pa-pin { background: #fff; display: flex; flex-direction: column; justify-content: center; }
${css}</style></head><body><div class="blk"><p>Before the stage.</p></div>${stage}<div class="blk"><p>After the stage.</p></div>
<script>${runtime}
${runtime ? 'PAScroll.mount();' : ''}
${after}
window.paReady = true;</script></body></html>`;
  const file = path.join(scratchDir(), `check-scroll-${process.pid}-${counter++}.html`);
  fs.writeFileSync(file, html);
  return file;
}

test('a good stage page passes and reports its stage', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(stagePage());
  assert.deepEqual(result.problems, []);
  assert.equal(result.status, 'ok');
  assert.equal(result.stages, 1);
  assert.equal(result.viewports, 3);
});

test('a stalled stage is reported: the page is armed but nothing drives --p', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  // The head script arms the page and the runtime reports in, but the timeline animation is removed and the runtime
  // is torn down after mounting, so --p never moves.
  const file = stagePage({ css: '.pa-scroll:not(.pa-fallback) .pa-stage { animation: none !important; }', after: 'PAScroll.mount().destroy(); window.PAScrollReady = true;' });
  const result = await checkPage(file);
  assert.equal(result.status, 'failed');
  assert.ok(result.problems.includes('1280px (motion): stage 1 did not move: --p stayed at 1 across its five stops'), result.problems.join('\n'));
  assert.ok(result.problems.includes('390px (motion): stage 1 did not move: --p stayed at 1 across its five stops'), result.problems.join('\n'));
});

test('content left at opacity 0 after the last stop is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const file = stagePage({ css: '.pa-scroll .pa-stage #stage-p { opacity: 0; }' });
  const result = await checkPage(file);
  assert.equal(result.status, 'failed');
  assert.ok(result.problems.includes('1280px (motion): after scrolling to the end <p#stage-p> "Text inside the stage." is still hidden (opacity 0)'), result.problems.join('\n'));
});

test('a page whose print CSS keeps sticky is reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const file = stagePage({ css: '@media print { .pa-stage .pa-pin { position: sticky !important; top: 0; } }' });
  const result = await checkPage(file);
  assert.equal(result.status, 'failed');
  assert.ok(result.problems.some((p) => /^1280px \(print\): .* is sticky; print must not pin$/.test(p)), result.problems.join('\n'));
});

test('text that only JS reveals is reported by the no-JS pass', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  // Hidden from the start by CSS, shown by a script: a reader without JS never sees it.
  const file = stagePage({ css: '#stage-p { opacity: 0; }', after: "document.getElementById('stage-p').style.opacity = '1';" });
  const result = await checkPage(file);
  assert.equal(result.status, 'failed');
  assert.ok(result.problems.some((p) => /^1280px \(no JS\): .* is hidden \(opacity 0\)$/.test(p)), result.problems.join('\n'));
  assert.ok(!result.problems.some((p) => p.includes('(motion)') || p.includes('(print)')), 'only the no-JS pass sees it');
});

// Text that is invisible in print until --p is nearly 1: a print from the middle of a stage loses it unless print forces --p to 1.
// (On screen it stays shown: the motion pass fails text hidden at any stop, so the ramp is scoped to print.)
const RAMP = '@media print { #stage-p { opacity: calc((var(--p, 1) - 0.9) * 10); } }';
// Makes CSS.supports refuse animation-timeline before the head script asks, so the page is armed as pa-fallback and the
// runtime writes --p inline. Only there does `--p: 1 !important` matter: on the CSS path `animation: none` alone restores 1.
const FALLBACK = "(function(){var o=CSS.supports.bind(CSS);CSS.supports=function(){return String(arguments[0]).indexOf('animation-timeline')>=0?false:o.apply(CSS,arguments)};})();";
const STRIP = 'animation: none !important; --p: 1 !important;';
const printWithoutOverride = () => {
  const at = SCROLL_CSS.lastIndexOf(STRIP); // the print block comes last
  assert.ok(at > 0, 'the print block carries the override');
  return SCROLL_CSS.slice(0, at) + SCROLL_CSS.slice(at + STRIP.length);
};

for (const [name, head] of [['CSS path', SCROLL_HEAD_JS], ['fallback path', FALLBACK + SCROLL_HEAD_JS]]) {
  test(`print from the middle of a stage shows the final state (${name})`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const result = await checkPage(stagePage({ css: RAMP, head }));
    assert.deepEqual(result.problems, []);
    assert.equal(result.status, 'ok');
  });
}

// Print makes the stage short. If the page then has to move the reader (the end of the page came nearer), that scroll makes the
// engine write --p = 1 a frame later, and the check may or may not read the text before it. A long tail keeps the page still.
const STILL = 'html { overflow-anchor: none; } .pa-stage + .blk { height: 4000px; }';
test('a print block that does not force --p to 1 is reported, where an inline --p is written (fallback path)', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(stagePage({ css: RAMP + STILL, head: FALLBACK + SCROLL_HEAD_JS, stageCss: printWithoutOverride() }));
  assert.equal(result.status, 'failed');
  assert.deepEqual(result.problems, ['1280px (print): <p#stage-p> "Text inside the stage." is hidden (opacity 0)']);
});

test('a page with no stage runs no extra pass', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const result = await checkPage(buildFile(exampleFile('concept')).file);
  assert.equal(result.status, 'ok', result.problems.join('\n'));
  assert.equal(result.viewports, 3);
  assert.ok(!('stages' in result), 'no stages key');
});

test('text hidden by design is not reported', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const body = '<h3 id="sec">Heading <a class="anchor" id="anchor-sec" href="#sec">link</a></h3>'
    + '<p class="simple-text" id="simple-twin">Plain words.</p>'
    + '<div class="pa-stage" data-pa-stage="pin" data-pa-steps="3" style="--stage-len:300"><div class="pa-pin"><h2 id="stage-h">The stage</h2></div></div>';
  const file = stagePage({ body, css: '.anchor { opacity: 0; } .simple-text { display: none; }' });
  const result = await checkPage(file);
  assert.deepEqual(result.problems, []);
  assert.equal(result.status, 'ok');
});

test('the CLI says how many stages it checked, and --json carries it', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const file = stagePage();
  const env = { ...process.env, EVAL_LOG: '' };
  const plain = spawnSync(process.execPath, [CHECK, file], { encoding: 'utf8', env });
  assert.equal(plain.status, 0, plain.stdout + plain.stderr);
  assert.equal(plain.stdout, 'check: ok (3 viewports, 1 stage, 1 pinned at 1280px)\n');
  const json = JSON.parse(spawnSync(process.execPath, [CHECK, file, '--json'], { encoding: 'utf8', env }).stdout);
  assert.equal(json.ok, true);
  assert.equal(json.stages, 1);
  assert.equal(json.pinned, 1);
});

test('the CLI lists the scroll pictures with the others when --shots is given', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const dir = fs.mkdtempSync(path.join(scratchDir(), 'cli-shots-'));
  const r = spawnSync(process.execPath, [CHECK, stagePage(), '--shots', dir, '--json'], { encoding: 'utf8', env: { ...process.env, EVAL_LOG: '' } });
  const json = JSON.parse(r.stdout);
  assert.equal(json.ok, true, r.stdout + r.stderr);
  assert.ok(json.shots.some((p) => p.endsWith('scroll-390-50.png')), json.shots.join('\n'));
  assert.ok(json.shots.some((p) => p.endsWith('scroll-1280-100.png')), json.shots.join('\n'));
  for (const p of json.shots) assert.ok(fs.existsSync(p), `${p} exists`);
});

test('--shots style stop pictures are written when a folder is given', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const dir = fs.mkdtempSync(path.join(scratchDir(), 'scroll-shots-'));
  const result = await checkPage(stagePage(), { shotsDir: dir });
  assert.equal(result.status, 'ok', result.problems.join('\n'));
  const names = fs.readdirSync(dir).sort();
  for (const width of [390, 1280]) for (const stop of [0, 25, 50, 75, 100]) assert.ok(names.includes(`scroll-${width}-${stop}.png`), `scroll-${width}-${stop}.png in ${names.join(', ')}`);
  assert.equal(result.scrollShots.length, 10);
});
