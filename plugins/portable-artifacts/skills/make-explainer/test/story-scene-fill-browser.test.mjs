// A scene section on a story page: make-scene's full-screen fallback (.sc-fill, a fixed layer) must cover the sections after
// it. The story layout gives every section its own stacking context, and a classic theme loads no flavor rule that lets the
// filled one out. Runs serially; skips without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';

after(closeSharedBrowser);

const rows = [
  { group: 'api', t: '2026-W30', value: 12 }, { group: 'web', t: '2026-W30', value: 5 },
  { group: 'api', t: '2026-W31', value: 7 }, { group: 'web', t: '2026-W31', value: 9 },
];
const filler = (n) => ({ type: 'text', title: `Later section ${n}`, text: 'Words that fill the viewport. '.repeat(40) });
const spec = (theme) => ({
  title: 'Doc',
  theme,
  layout: 'story',
  sections: [
    { type: 'text', title: 'Before', text: 'Intro. '.repeat(40) },
    { type: 'scene', title: 'The city', scene: { title: 'Commits', world: 'city', data: { rows } } },
    filler(1),
    filler(2),
  ],
});

for (const theme of ['paper', 'mono']) {
  test(`${theme}, story layout: a scene host in fill mode is the topmost thing in the window`, async (t) => {
    if (!(await haveBrowser())) return t.skip('no browser (bundled Chromium or system Chrome)');
    const built = buildSpec(spec(theme), { name: `story-fill-${theme}` });
    const { page, context } = await openPage(built.url, { width: 1000, height: 700, reducedMotion: 'no-preference' });
    try {
      // the next section starts at 40% of the viewport, and every section has finished rising in
      await page.evaluate(() => {
        const next = document.querySelector('.sc-frame').closest('.sec').nextElementSibling;
        window.scrollBy({ top: next.getBoundingClientRect().top - window.innerHeight * 0.4, behavior: 'instant' });
      });
      await page.waitForTimeout(1400);
      const got = await page.evaluate(() => {
        const host = document.querySelector('.sc-frame .pa-scene');
        const next = host.closest('.sec').nextElementSibling;
        host.classList.add('sc-fill');
        const w = window.innerWidth;
        const h = window.innerHeight;
        const points = { centre: [w / 2, h / 2], bottomCentre: [w / 2, h - 12], topLeft: [12, 12], bottomRight: [w - 12, h - 12] };
        return {
          flavor: document.documentElement.dataset.flavor ?? 'classic',
          laterTop: next.getBoundingClientRect().top,
          viewport: h,
          at: Object.fromEntries(Object.entries(points).map(([name, [x, y]]) => {
            const el = document.elementFromPoint(x, y);
            return [name, el === host || host.contains(el) ? 'host' : `${el?.tagName}.${el?.className}`];
          })),
        };
      });
      assert.equal(got.flavor, 'classic', 'a classic theme');
      assert.ok(got.laterTop < got.viewport, `a later section paints inside the viewport (top ${Math.round(got.laterTop)}px of ${got.viewport}px)`);
      assert.deepEqual(got.at, { centre: 'host', bottomCentre: 'host', topLeft: 'host', bottomRight: 'host' });
    } finally {
      await context.close();
    }
  });
}
