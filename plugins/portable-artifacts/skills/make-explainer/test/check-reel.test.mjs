// check.mjs on a reel: a good reel passes (every card is whole at its own stop), and a reel with a card that never comes
// into view fails, naming that card's text. The bad page is the good one with the track's travel cut short.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildFile, haveBrowser, closeSharedBrowser } from './helpers/browser.mjs';
import { checkPage } from '../scripts/check.mjs';

after(closeSharedBrowser);
const FIXTURE = fileURLToPath(new URL('./fixtures/story-reel.explainer.json', import.meta.url));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

test('a good reel passes the motion pass at both widths', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { file } = buildFile(FIXTURE, { name: 'check-reel-good' });
  const result = await checkPage(file);
  assert.deepEqual(result.problems, []);
  assert.equal(result.status, 'ok');
  assert.equal(result.stages, 1);
});

test('a reel with cards that never come into view fails, and names a card that was never whole', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { file, html } = buildFile(FIXTURE, { name: 'check-reel-short' });
  // 22rem cards and 200px of travel: the first three cards come whole into view at 1280; the fourth is only ever half in
  // view (it is not clipped, so it is not reported) and the last two are never in view at all.
  const short = '<style>.pa-scroll .st-reel > .pa-pin { --reel-w: 22rem; } .pa-scroll .st-reel:not(.pa-off) [data-pa-reel] { transform: translateX(calc(var(--p, 1) * -200px)) !important; }</style>';
  assert.ok(html.includes('</head>'));
  fs.writeFileSync(file, html.replace('</head>', `${short}</head>`));
  const result = await checkPage(file);
  assert.equal(result.status, 'failed');
  const hidden = result.problems.filter((p) => p.includes('1280px (motion)') && p.includes('still hidden (clipped by <div.pa-pin>)'));
  assert.ok(hidden.length > 0, result.problems.join('\n'));
  assert.ok(hidden.some((p) => p.includes('"Trailers"')) && hidden.some((p) => p.includes('"Version guard"')), `the fifth and sixth cards are reported: ${hidden.join(' | ')}`);
  assert.ok(!hidden.some((p) => p.includes('"Manifests"') || p.includes('"Shared copies"')), 'a card that was whole at the first stop is not reported');
  // The fourth card is half in view at best: its text is not clipped outright, but a reader never sees the whole card.
  const never = result.problems.filter((p) => p.includes('1280px (motion)') && p.includes('never wholly in view'));
  assert.deepEqual(never, [
    '1280px (motion): stage 1 reel card 4 of 6 is never wholly in view',
    '1280px (motion): stage 1 reel card 5 of 6 is never wholly in view',
    '1280px (motion): stage 1 reel card 6 of 6 is never wholly in view',
  ]);
  assert.ok(!result.problems.some((p) => p.includes('never wholly in view') && p.includes('card 1 ')), 'the good first card is not named');
});
