// G2: check.mjs failed a good diagram-story page at random ("diagram 1 scrolls sideways ... but shows no cue"). Cause, measured with a
// script that loads the page, emulates print and back, and reads the cue at once: 8 of 20 loads read a cue still in its print state,
// 0 of 20 after two animation frames, 0 of 20 on a page never switched. The cue is updated by a ResizeObserver, one frame late. So
// the print baseline is taken on a page of its own and the page the other probes use is never switched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFile, haveBrowser, launchBrowser, scratchDir } from './helpers/browser.mjs';
import { scrollBaseline } from '../scripts/lib/check-scroll.mjs';
import { VIEWPORTS } from '../scripts/lib/check-common.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/story-diagram.explainer.json', import.meta.url));

test('the scroll baseline never switches the page it hands back to print and back', async (t) => {
  if (!await haveBrowser()) { t.skip('no browser'); return; }
  const file = path.join(scratchDir(), `baseline-${process.pid}.html`);
  fs.writeFileSync(file, buildFile(FIXTURE, { name: 'story-diagram' }).html);
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({ viewport: VIEWPORTS[0], reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`file://${file}`);
    await page.waitForFunction(() => window.paReady === true);
    const emulated = [];
    const spy = new Proxy(page, {
      get(target, key) {
        if (key === 'emulateMedia') return (...args) => { emulated.push(args); return target.emulateMedia(...args); };
        const value = target[key];
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    const tally = { scroll: false, stages: 0, baseline: [], printBaseline: [] };
    await scrollBaseline(spy, VIEWPORTS[0], tally);
    assert.equal(tally.scroll, true);
    assert.ok(tally.baseline.length > 0, 'it still takes the screen baseline');
    assert.deepEqual(emulated, [], 'the baseline page is never switched to print and back');
    await context.close();
  } finally {
    await browser.close();
  }
});
