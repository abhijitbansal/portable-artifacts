// The quote band in a real browser: link, hover, visited and ring colours, the tone ink, the printed quote, the
// printed media group and numerals, and the contents list beside a band that comes first.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSpec, haveBrowser, openPage, closeSharedBrowser, DECK_CONTRAST_JS } from './helpers/browser.mjs';
import { familyOf } from './helpers/themes.mjs';

after(closeSharedBrowser);

const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));
const FILES = [path.join(FIXTURES, 'pixel.png')];
const THEMES = ['dusk', 'press', 'poster', 'depot', 'paper'];

const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};

const quote = (id, tone, extra = {}) => ({
  type: 'quote', id, text: 'Read [the rule](https://example.com) and run `npm ci` first.', by: '[Ada](https://example.com)', ...(tone ? { tone } : {}), ...extra,
});
const cards = (title) => ({ type: 'cards', title, items: [{ title: 'A', text: 'a' }, { title: 'B', text: 'b' }] });
const image = (n) => ({ type: 'image', label: 'Screen', title: `Shot ${n}`, src: 'pixel.png', alt: 'A pixel' });
const TOC = [cards('Three'), cards('Four'), cards('Five')];
const built = new Map();
const probe = (theme, first = 'quote') => {
  const key = `${theme}-${first}`;
  if (!built.has(key)) {
    const lead = first === 'group' ? [image(1), image(2)] : [quote('good', 'good', { title: 'The rule' })];
    const sections = [...lead, cards('One'), quote('bad', 'bad'), quote('plain'), cards('Two'), ...(first === 'group' ? [] : [image(1), image(2)]), ...TOC];
    built.set(key, buildSpec({ title: 'Quote band', theme, sections }, { name: key, files: FILES }));
  }
  return built.get(key);
};

const open = async (url, options) => {
  const opened = await openPage(url, options);
  await opened.page.addScriptTag({ content: DECK_CONTRAST_JS });
  return opened;
};

// (:visited is not asked: a browser hides a visited link's colour from scripts)
test('a link on the band is the band ink and underlined, at rest and hovered; its ring is the page colour', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of THEMES) {
    for (const colorScheme of ['light', 'dark']) {
      const { page, context } = await open(probe(theme).url, { width: 1280, colorScheme });
      const read = () => page.evaluate(() => [...document.querySelectorAll('#good blockquote a, #good figcaption a')].map((a) => {
        const s = getComputedStyle(a);
        const band = getComputedStyle(a.closest('.sec'));
        return { color: s.color, band: band.color, line: s.textDecorationLine, rule: s.textDecorationColor, ratio: window.__deck.ratio(window.__deck.parse(s.color), window.__deck.parse(band.backgroundColor)) };
      }));
      for (const hover of [null, '#good figcaption a', '#good blockquote a']) {
        if (hover) await page.hover(hover);
        const links = await read();
        assert.equal(links.length, 2);
        for (const l of links) {
          const at = `${theme} ${colorScheme}${hover ? ' hover' : ''}`;
          assert.equal(l.color, l.band, at);
          assert.equal(l.line, 'underline', at);
          assert.equal(l.rule, l.band, at);
          assert.ok(l.ratio >= 4.5, `${at}: ${l.ratio}`);
        }
      }
      await page.focus('#good blockquote a');
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      const ring = await page.evaluate(() => {
        const el = document.activeElement;
        const probeEl = document.body.appendChild(document.createElement('span'));
        probeEl.style.color = 'var(--page)';
        return { at: el.textContent, outline: getComputedStyle(el).outlineColor, style: getComputedStyle(el).outlineStyle, page: getComputedStyle(probeEl).color };
      });
      assert.equal(ring.at, 'the rule');
      assert.notEqual(ring.style, 'none', `${theme} ${colorScheme}: a ring`);
      assert.equal(ring.outline, ring.page, `${theme} ${colorScheme}: ring`);
      await context.close();
    }
  }
});

const marks = (page) => page.evaluate(() => ['good', 'bad', 'plain'].map((id) => {
  const figure = document.querySelector(`#${id} figure`);
  const ink = getComputedStyle(figure).borderTopColor;
  return {
    id, ink, mark: getComputedStyle(figure.querySelector('blockquote'), '::before').color,
    band: getComputedStyle(figure.closest('.sec')).backgroundColor,
    ratio: window.__deck.ratio(window.__deck.parse(ink), window.__deck.parse(getComputedStyle(figure.closest('.sec')).backgroundColor)),
  };
}));

test('inline code in a quote is the band ink on the band, on no plate of its own', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of THEMES) {
    for (const colorScheme of ['light', 'dark']) {
      const { page, context } = await open(probe(theme).url, { width: 1280, colorScheme });
      const code = await page.evaluate(() => {
        const el = document.querySelector('#good blockquote code');
        const s = getComputedStyle(el);
        const band = getComputedStyle(el.closest('.sec'));
        return { plate: s.backgroundColor, color: s.color, band: band.color, ratio: window.__deck.ratio(window.__deck.parse(s.color), window.__deck.parse(band.backgroundColor)) };
      });
      assert.equal(code.plate, 'rgba(0, 0, 0, 0)', `${theme} ${colorScheme}`);
      assert.equal(code.color, code.band, `${theme} ${colorScheme}`);
      assert.ok(code.ratio >= 4.5, `${theme} ${colorScheme}: ${code.ratio}`);
      await context.close();
    }
  }
});

test('on screen the tones are three different inks at 3:1 or better on the band', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of THEMES) {
    for (const colorScheme of ['light', 'dark']) {
      const { page, context } = await open(probe(theme).url, { width: 1280, colorScheme });
      const found = await marks(page);
      assert.equal(new Set(found.map((m) => m.ink)).size, 3, `${theme} ${colorScheme}: ${found.map((m) => m.ink)}`);
      for (const m of found) {
        assert.equal(m.mark, m.ink, `${theme} ${colorScheme} ${m.id}`);
        assert.ok(m.ratio >= 3, `${theme} ${colorScheme} ${m.id}: ${m.ratio}`);
      }
      await context.close();
    }
  }
});

test('in print the marks and rule show on white, the band padding is gone and links are ink', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of THEMES) {
    const { page, context } = await open(probe(theme).url, { width: 800 });
    await page.emulateMedia({ media: 'print' });
    const white = [255, 255, 255, 1];
    for (const m of await marks(page)) {
      const ratio = await page.evaluate(([ink, ground]) => window.__deck.ratio(window.__deck.parse(ink), ground), [m.ink, white]);
      assert.ok(ratio >= 3, `${theme} ${m.id}: ${m.ink} on white is ${ratio}`);
      assert.equal(m.mark, m.ink, `${theme} ${m.id}`);
    }
    const box = await page.evaluate(() => [...document.querySelectorAll('.sec-full')].map((s) => {
      const c = getComputedStyle(s);
      return { padding: c.padding, color: c.color, link: getComputedStyle(s.querySelector('figcaption a')).color };
    }));
    for (const b of box) {
      assert.equal(b.padding, '0px', theme);
      assert.equal(b.link, b.color, theme);
    }
    await context.close();
  }
});

test('in print media-group items keep a gap, the poster frame has padding and numerals are plain ink', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of THEMES) {
    const { page, context } = await open(probe(theme).url, { width: 800 });
    await page.emulateMedia({ media: 'print' });
    const m = await page.evaluate(() => {
      const group = document.querySelector('.sec-group');
      const [a, b] = [...group.children].map((el) => el.getBoundingClientRect());
      const numeral = getComputedStyle(document.querySelector('.sec-num'), '::before');
      return { gap: b.top - a.bottom, pad: getComputedStyle(group).padding, content: numeral.content, color: numeral.color, stroke: numeral.webkitTextStrokeWidth };
    });
    assert.ok(Math.abs(m.gap - 24) < 1, `${theme}: gap ${m.gap}`);
    if (familyOf(theme) === 'poster') assert.equal(m.pad, '16px', theme);
    if (familyOf(theme) !== 'classic') {
      assert.equal(m.color, 'rgb(85, 85, 85)', theme);
      assert.equal(m.stroke, '0px', theme);
    }
    await context.close();
  }
});

test('a quote draws no numeral', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of THEMES) {
    const { page, context } = await open(probe(theme).url, { width: 1280 });
    const content = await page.evaluate(() => getComputedStyle(document.querySelector('#good'), '::before').content);
    assert.ok(content === 'none' || content === 'normal', `${theme}: ${content}`);
    await context.close();
  }
});

// (the images carry a label: the contents line up with a section's eyebrow)
// press offsets a media group by its own rule and padding (flavors.css), so it is left to that rule
test('the contents list starts level with the content of a quote or a media group that comes first', async (t) => {
  if (await skipUnlessBrowser(t)) return;
  for (const theme of ['dusk', 'poster', 'paper']) {
    for (const first of ['quote', 'group']) {
      const { page, context } = await open(probe(theme, first).url, { width: 1280 });
      const m = await page.evaluate(() => ({
        toc: document.querySelector('.toc summary').getBoundingClientRect().top,
        content: document.querySelector('.sections .sec > *').getBoundingClientRect().top,
      }));
      assert.ok(Math.abs(m.toc - m.content) <= 4, `${theme} ${first}: contents at ${m.toc}, content at ${m.content}`);
      await context.close();
    }
  }
});
