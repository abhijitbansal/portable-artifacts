// Moment "layers", the look: the composed layers are the flat drawing's colours (no grey film), the scene changes plainly
// between 0, 50 and 100 % (thumbnail pixel difference, horizon from two thirds to half, near strokes travel further than the
// far land, the sky deepens under a veil while the burning horizon stays), and the title plate hugs its text. Serial; skips
// without a browser.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSpec, haveBrowser, openPage, closeSharedBrowser } from './helpers/browser.mjs';
import { artSvg } from '../shared/art.mjs';

after(closeSharedBrowser);
const FIXTURE = fileURLToPath(new URL('./fixtures/story-layers.explainer.json', import.meta.url));
const SPEC = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
const skipUnlessBrowser = async (t) => {
  if (await haveBrowser()) return false;
  t.skip('no browser (bundled Chromium or system Chrome)');
  return true;
};
let page1;
const pageUrl = () => (page1 ??= buildSpec(SPEC, { name: 'layers-look' })).url;

const ART = { width: 1500, height: 1000 }; // LAYERS_ART_SIZE in scripts/lib/story.mjs

const atStop = (page, fraction) => page.evaluate(async (f) => {
  const stage = document.querySelector('.pa-stage');
  const r = stage.getBoundingClientRect();
  window.scrollTo({ top: r.top + window.scrollY + f * Math.max(0, r.height - window.innerHeight), behavior: 'instant' });
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
}, fraction);

const shoot = async (page) => (await page.screenshot({ type: 'png' })).toString('base64');

// Pixel work happens in a blank page of the same browser: draw the PNG on a canvas and read it back.
const regionMeans = (page, b64, width, height, regions) => page.evaluate(async ([data, rs, W, H]) => {
  const img = new Image();
  img.src = `data:image/png;base64,${data}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const out = {};
  for (const [name, [x0, y0, x1, y1]] of Object.entries(rs)) {
    const d = ctx.getImageData(Math.round(x0 * W), Math.round(y0 * H), Math.round((x1 - x0) * W), Math.round((y1 - y0) * H)).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; }
    out[name] = sum.map((s) => s / (d.length / 4));
  }
  return out;
}, [b64, regions, width, height]);

// mean absolute difference (0 to 255, over the three channels) of two screenshots, both scaled to 300 px wide
const thumbDiff = (page, a, b, width, height) => page.evaluate(async ([one, two, W, H]) => {
  const w = 300;
  const h = Math.round((300 * H) / W);
  const read = async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const [x, y] = [await read(one), await read(two)];
  let sum = 0;
  for (let i = 0; i < x.length; i += 4) sum += Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]);
  return sum / ((x.length / 4) * 3);
}, [a, b, width, height]);

// ---- no grey film: the layers are the flat drawing's colours -------------------------------------------------------
// Six regions, by share of the window, outside the title plate. The layered hero is read at 0 % with its transforms, its
// veil, its title plate and its toggle switched off, so what is compared is the composed drawing against artSvg() drawn in the
// same box; the flat drawing carries its soft-light grain, the layers do not (artLayers), which is worth up to 7 on any
// channel here (measured). The film this guards against moved the same regions by 17 to 56.
const REGIONS = { skyL: [0.03, 0.04, 0.2, 0.2], skyR: [0.86, 0.1, 0.97, 0.4], burn: [0.1, 0.54, 0.9, 0.62], landL: [0.05, 0.75, 0.45, 0.95], landM: [0.4, 0.7, 0.6, 0.97], landR: [0.55, 0.75, 0.95, 0.95] };
const COLOUR_TOLERANCE = 12;

for (const mode of ['light', 'dark']) {
  test(`${mode}: the layered hero at 0 % has the flat drawing's colours in six regions, within ${COLOUR_TOLERANCE}`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(pageUrl(), { width: 1440, height: 900, reducedMotion: 'no-preference', colorScheme: mode });
    try {
      await atStop(page, 0);
      await page.addStyleTag({ content: '.hero-art .art-layer, .hero-art .art-veil { transform: none !important; } .hero-art .art-veil { opacity: 0 !important; } .mast-text, .theme-toggle { visibility: hidden !important; }' });
      const layered = await shoot(page);
      const flatPage = await context.newPage();
      await flatPage.setViewportSize({ width: 1440, height: 900 });
      const box = await page.evaluate(() => { const r = [...document.querySelectorAll('.hero-art .art-layer')].find((el) => getComputedStyle(el).display !== 'none').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; });
      const svg = artSvg({ theme: 'dusk', seed: SPEC.title, ...ART, mode });
      const placed = svg.replace('style="isolation:isolate"', `style="isolation:isolate;position:absolute;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px"`);
      await flatPage.setContent(`<body style="margin:0"><div style="position:relative;width:1440px;height:900px;overflow:hidden">${placed}</div></body>`);
      const flat = await shoot(flatPage);
      const a = await regionMeans(flatPage, layered, 1440, 900, REGIONS);
      const b = await regionMeans(flatPage, flat, 1440, 900, REGIONS);
      for (const name of Object.keys(REGIONS)) {
        const dist = Math.max(...a[name].map((v, i) => Math.abs(v - b[name][i])));
        assert.ok(dist <= COLOUR_TOLERANCE, `${mode} ${name}: layered ${a[name].map(Math.round)} against flat ${b[name].map(Math.round)}, distance ${dist.toFixed(1)}`);
      }
    } finally { await context.close(); }
  });
}

// ---- the scene is plainly different at 0, 50 and 100 % --------------------------------------------------------------------
// Mean absolute difference (0 to 255 over the three channels) of the frames at a 300 px thumbnail. Measured: the finished look
// gives 22 to 47 for neighbouring stops and 32 to 78 for 0 against 100 (the smallest is dark at 1440); the look before this
// revision gave 9.9 to 12.3 for dark (0 against 50, 50 against 100 and 0 against 100). The floors sit between the two.
const THUMB_MIN = { near: 16, far: 24 }; // 0 against 50 and 50 against 100, then 0 against 100

for (const [width, height, colorScheme] of [[1440, 900, 'dark'], [1440, 900, 'light'], [390, 844, 'dark'], [390, 844, 'light']]) {
  test(`${colorScheme} ${width}x${height}: the frames at 0, 50 and 100 % differ plainly at thumbnail size`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(pageUrl(), { width, height, reducedMotion: 'no-preference', colorScheme });
    try {
      const frames = [];
      for (const f of [0, 0.5, 1]) {
        await atStop(page, f);
        frames.push(await shoot(page));
      }
      const blank = await context.newPage();
      const d01 = await thumbDiff(blank, frames[0], frames[1], width, height);
      const d12 = await thumbDiff(blank, frames[1], frames[2], width, height);
      const d02 = await thumbDiff(blank, frames[0], frames[2], width, height);
      t.diagnostic(`thumbnail difference 0|50 ${d01.toFixed(1)}, 50|100 ${d12.toFixed(1)}, 0|100 ${d02.toFixed(1)}`);
      assert.ok(d01 >= THUMB_MIN.near && d12 >= THUMB_MIN.near && d02 >= THUMB_MIN.far, `0|50 ${d01.toFixed(1)}, 50|100 ${d12.toFixed(1)}, 0|100 ${d02.toFixed(1)}`);
    } finally { await context.close(); }
  });
}

// ---- the scene: horizon, parallax, veil -------------------------------------------------------------------------------------
const readScene = (page) => page.evaluate(() => {
  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height }; };
  const pin = document.querySelector('.pa-pin');
  const shown = (el) => getComputedStyle(el).display !== 'none';
  const opacity = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  const layers = Object.fromEntries([...document.querySelectorAll('.hero-art .art-layer')].filter(shown).filter((el) => el.querySelector(':scope > g')).map((el) => [el.dataset.role, { marks: rectOf(el.querySelector(':scope > g')), opacity: opacity(el), transform: getComputedStyle(el).transform }]));
  const veil = [...document.querySelectorAll('.hero-art .art-veil')].filter(shown)[0];
  return { pin: rectOf(pin), layers, veil: veil ? { opacity: opacity(veil), colour: getComputedStyle(veil).backgroundColor } : null };
});

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`${width}x${height}: the horizon rises from two thirds of the stage to half, the land grows, near strokes travel further than the far land`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(pageUrl(), { width, height, reducedMotion: 'no-preference' });
    try {
      await atStop(page, 0);
      const a = await readScene(page);
      await atStop(page, 1);
      const b = await readScene(page);
      const horizon = (s) => ((s.layers.burn.marks.top + s.layers.burn.marks.bottom) / 2 - s.pin.top) / s.pin.height;
      const landShare = (s) => (s.pin.bottom - s.layers.land.marks.top) / s.pin.height;
      assert.ok(Math.abs(horizon(a) - 0.66) <= 0.06, `the horizon starts near two thirds down: ${horizon(a).toFixed(3)}`);
      assert.ok(Math.abs(horizon(b) - 0.5) <= 0.06, `and ends near the middle: ${horizon(b).toFixed(3)}`);
      assert.ok(landShare(a) <= 0.4 && landShare(b) >= 0.44, `the land takes ${landShare(a).toFixed(3)} of the stage at 0 and ${landShare(b).toFixed(3)} at 100`);
      const travel = (role) => Math.abs(b.layers[role].marks.bottom - a.layers[role].marks.bottom);
      assert.ok(travel('near') > travel('land') + 40, `near strokes travel ${travel('near').toFixed(0)}px, the far land ${travel('land').toFixed(0)}px`);
      assert.ok(travel('land') > 0, 'the far land moves too');
    } finally { await context.close(); }
  });
}

for (const colorScheme of ['light', 'dark']) {
  test(`${colorScheme}: the sky deepens under a veil by opacity while the burning horizon stays at full strength`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(pageUrl(), { width: 1440, height: 900, reducedMotion: 'no-preference', colorScheme });
    try {
      const seen = [];
      for (const f of [0, 0.25, 0.5, 0.75, 1]) {
        await atStop(page, f);
        const s = await readScene(page);
        assert.ok(s.veil, 'there is a veil');
        seen.push(s.veil.opacity);
        assert.equal(s.layers.burn.opacity, 1, `the burn is at full strength at ${f}`);
        assert.equal(s.layers.sky.opacity, 1, `the sky changes by the veil, not its own opacity, at ${f}`);
      }
      assert.ok(seen[0] < 0.02 && seen.at(-1) >= 0.4 && seen.every((o, i) => i === 0 || o > seen[i - 1]), `the veil rises with the scroll: ${seen}`);
      const names = await page.evaluate(() => document.getAnimations().map((a) => String(a.animationName ?? a.transitionProperty ?? '')));
      assert.ok(names.every((n) => !/filter|background|color/.test(n)), `nothing but transform and opacity moves: ${names}`);
    } finally { await context.close(); }
  });
}

// ---- the plate hugs its text ----------------------------------------------------------------------------------------------
for (const [width, height] of [[1440, 900], [1280, 800], [390, 844]]) {
  test(`${width}x${height}: the title plate ends where its text ends, and the title is large`, async (t) => {
    if (await skipUnlessBrowser(t)) return;
    const { page, context } = await openPage(pageUrl(), { width, height, reducedMotion: 'no-preference' });
    try {
      await atStop(page, 0);
      const got = await page.evaluate(() => {
        const mast = document.querySelector('.mast-text');
        const cs = getComputedStyle(mast);
        const kids = [...mast.children].filter((el) => getComputedStyle(el).display !== 'none');
        const box = mast.getBoundingClientRect();
        const lastBottom = Math.max(...kids.map((el) => el.getBoundingClientRect().bottom));
        const firstTop = Math.min(...kids.map((el) => el.getBoundingClientRect().top));
        const pin = document.querySelector('.pa-pin').getBoundingClientRect();
        // the widest line of text in the plate (the meta row counts by its box), to see how much empty plate is left at the side
        const lineRight = (el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return Math.max(...[...range.getClientRects()].map((r) => r.right));
        };
        const rightmost = Math.max(...kids.map(lineRight));
        return {
          below: box.bottom - lastBottom - parseFloat(cs.paddingBottom),
          above: firstTop - box.top - parseFloat(cs.paddingTop),
          beside: box.right - rightmost - parseFloat(cs.paddingRight),
          area: (box.width * box.height) / (pin.width * pin.height),
          width: box.width, height: box.height, pinWidth: pin.width, pinHeight: pin.height,
          h1: parseFloat(getComputedStyle(document.querySelector('h1')).fontSize),
        };
      });
      assert.ok(Math.abs(got.below) <= 3, `${got.below.toFixed(1)}px of empty plate under the last line`);
      assert.ok(Math.abs(got.above) <= 3, `${got.above.toFixed(1)}px of empty plate above the first line`);
      assert.ok(got.beside >= -1 && got.beside <= 8, `${got.beside.toFixed(1)}px of empty plate beside the longest line`);
      assert.ok(got.h1 >= (width >= 1280 ? 112 : 38), `the title is ${got.h1}px at ${width}`);
      assert.ok(got.area <= 0.3, `the plate covers ${(got.area * 100).toFixed(0)}% of the stage`);
    } finally { await context.close(); }
  });
}
