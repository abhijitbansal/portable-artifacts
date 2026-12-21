// Default page rhythm in a real browser: wide sections beat the text column, groups are two columns on a desktop and one
// on a phone, nothing scrolls sideways at any width (1210 px is the width where a band's reach once met the page edge),
// the numeral count matches the sec-num classes, and print shows every section.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';
import { familyOf } from './helpers/themes.mjs';

after(closeSharedBrowser);

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const FILES = ['demo.mp4', 'poster.png', 'pixel.png'].map((f) => path.join(FIXTURES, f));
const THEMES = ['dusk', 'press', 'poster', 'paper'];
const WIDTHS = [1280, 1210, 1024, 700, 390];

const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

const clip = (n) => ({ type: 'motion', title: `Clip ${n}`, video: 'demo.mp4', poster: 'poster.png', caption: `Caption ${n}` });
const spec = (theme) => ({
  title: 'Rhythm probe',
  theme,
  sections: [
    { type: 'tldr', label: 'Verdict', text: 'Lead sentence.', points: ['One.', 'Two.'] },
    { type: 'kpis', title: 'Numbers', items: [{ label: 'n', value: 1 }, { label: 'm', value: 2 }, { label: 'k', value: 3 }] },
    { type: 'text', title: 'First claim', text: 'A paragraph of prose that stays in the text column.' },
    { type: 'cards', title: 'Cards', items: [{ title: 'A', text: 'a' }, { title: 'B', text: 'b' }, { title: 'C', text: 'c' }] },
    { type: 'steps', title: 'Steps', items: [{ title: 'One', text: 'x' }, { title: 'Two', text: 'y' }] },
    // clip 2's title is long, so its heading takes more lines than clip 3's in a half-width cell
    clip(1), { ...clip(2), title: 'A much longer clip title that runs over several lines in a half width cell of the group' }, clip(3),
    { type: 'quote', text: 'The model writes JSON, never markup.', by: 'The rule' },
    { type: 'compare', title: 'Compare', columns: [{ title: 'Old', points: ['a'] }, { title: 'New', points: ['b'] }] },
    { type: 'text', title: 'Last claim', text: 'Closing prose.' },
  ],
});
const probe = (theme) => buildSpec(spec(theme), { name: `rhythm-${theme}`, files: FILES });

test('a wide section is at least 120 px wider than a text section at 1280, with the contents list showing', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of THEMES) {
    const { page, context } = await openPage(probe(theme).url, { width: 1280 });
    const m = await page.evaluate(() => ({
      toc: document.querySelector('.toc') !== null && getComputedStyle(document.querySelector('.toc')).display !== 'none',
      text: document.querySelector('#first-claim').getBoundingClientRect().width,
      wide: document.querySelector('#cards').getBoundingClientRect().width,
      group: document.querySelector('.sec-group').getBoundingClientRect().width,
      quote: document.querySelector('.sec-quote').getBoundingClientRect().width,
    }));
    assert.ok(m.toc, `${theme}: the probe has a contents list`);
    assert.ok(m.wide >= m.text + 120, `${theme}: wide ${m.wide} vs text ${m.text}`);
    assert.ok(m.group >= m.text + 120, `${theme}: group ${m.group} vs text ${m.text}`);
    assert.ok(m.quote >= m.text + 120, `${theme}: quote ${m.quote} vs text ${m.text}`);
    await context.close();
  }
});

test('no sideways scroll and no section wider than the viewport, at every width and both colour modes', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of THEMES) {
    const { url } = probe(theme);
    for (const width of WIDTHS) {
      for (const colorScheme of ['light', 'dark']) {
        const { page, context } = await openPage(url, { width, colorScheme });
        const m = await page.evaluate(() => ({
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          vw: document.documentElement.clientWidth,
          wide: [...document.querySelectorAll('.sections > *')].filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5).map((el) => el.className),
        }));
        assert.equal(m.over, 0, `${theme} ${width} ${colorScheme}: page scrolls sideways by ${m.over}px`);
        assert.deepEqual(m.wide, [], `${theme} ${width} ${colorScheme}: sections past the viewport edge`);
        await context.close();
      }
    }
  }
});

test('a media group is two columns from 900 px and one column on a phone; an odd run opens with a full-width lead', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of THEMES) {
    const { url } = probe(theme);
    for (const [width, columns] of [[1280, 2], [390, 1]]) {
      const { page, context } = await openPage(url, { width });
      const m = await page.evaluate(() => {
        const group = document.querySelector('.sec-group');
        const kids = [...group.children].map((el) => Math.round(el.getBoundingClientRect().width));
        // each cell stacks its label, title and one picture in one column: a second body child would sit beside it
        const cells = [...group.children].map((sec) => ({ n: [...sec.children].filter((el) => !el.matches('.sec-eyebrow, .sec-title')).length, lefts: new Set([...sec.children].map((el) => Math.round(el.getBoundingClientRect().left))).size }));
        const tops = [...group.children].slice(1).map((sec) => Math.round(sec.querySelector('figure').getBoundingClientRect().top));
        return { cols: getComputedStyle(group).gridTemplateColumns.split(' ').length, kids, count: group.dataset.count, cells, tops };
      });
      assert.equal(m.count, '3');
      assert.deepEqual(m.cells, [{ n: 1, lefts: 1 }, { n: 1, lefts: 1 }, { n: 1, lefts: 1 }], `${theme} ${width}: one body child per cell, all in one column`);
      if (width === 1280) assert.equal(m.tops[0], m.tops[1], `${theme}: the pictures of a pair line up whatever their titles take (${m.tops})`);
      assert.equal(m.cols, columns, `${theme} ${width}`);
      if (width === 1280) assert.ok(m.kids[0] > m.kids[1] * 1.5, `${theme}: the first of three clips leads at full width (${m.kids})`);
      await context.close();
    }
  }
});

test('numerals: the sections that draw one equal the sec-num count, and a paper page draws none', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of THEMES) {
    const { page, context } = await openPage(probe(theme).url, { width: 1280 });
    const m = await page.evaluate(() => {
      const drawn = [...document.querySelectorAll('.sec')].filter((s) => {
        const c = getComputedStyle(s, '::before').content;
        return c && c !== 'none' && c !== 'normal';
      }).length;
      return { drawn, num: document.querySelectorAll('.sec-num').length, titled: document.querySelectorAll('.sec:has(> .sec-title)').length };
    });
    assert.ok(m.num > 0 && m.num < m.titled, `${theme}: some titled sections are numbered, not all (${m.num} of ${m.titled})`);
    assert.equal(m.drawn, familyOf(theme) === 'classic' ? 0 : m.num, `${theme}: numerals drawn`);
    await context.close();
  }
});

test('print: with the rise-in armed, every section shows after switching to print', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  const { page, context } = await openPage(probe('dusk').url, { width: 1280, reducedMotion: 'no-preference' });
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('rise-ready') || document.body.classList.contains('rise-ready')), 'the rise-in is armed');
  await page.emulateMedia({ media: 'print' });
  const hidden = await page.evaluate(() => [...document.querySelectorAll('.sec')].filter((s) => getComputedStyle(s).opacity !== '1').map((s) => s.id));
  assert.deepEqual(hidden, []);
  await context.close();
});
