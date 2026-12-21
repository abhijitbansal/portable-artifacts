import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { artSvg, artLayers, LAYERED_ART, seedFrom, assertHex, ART_STYLES } from '../art.mjs';
import { ThemeError, listThemes, loadTheme } from '../theme.mjs';

const THEMES = listThemes();
// The themes whose art is pinned byte for byte are the ones named in the pin fixture; every other theme is held to its tokens.
const PINS = JSON.parse(fs.readFileSync(new URL('./fixtures/art-pins.json', import.meta.url), 'utf8'));
const ORIGINAL = [...new Set(Object.keys(PINS).map((key) => key.split('|')[0]))];
const NEW_STYLES = THEMES.filter((t) => !ORIGINAL.includes(t));
const MODES = ['light', 'dark'];
const base = { theme: 'dusk', seed: 'Launch review', width: 1280, height: 720, mode: 'dark' };

const XMLNS = ' xmlns="http://www.w3.org/2000/svg"';
const ids = (svg) => [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const refs = (svg) => [...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);

test('same arguments give byte-identical SVG; a different seed gives a different one', () => {
  for (const theme of THEMES) {
    const a = artSvg({ ...base, theme });
    assert.equal(a, artSvg({ ...base, theme }), theme);
    assert.notEqual(a, artSvg({ ...base, theme, seed: 'Launch review 2' }), theme);
  }
});

test('mode defaults to dark', () => {
  for (const theme of THEMES) {
    const { mode, ...noMode } = base;
    assert.equal(artSvg({ ...noMode, theme }), artSvg({ ...base, theme, mode: 'dark' }), theme);
    assert.notEqual(artSvg({ ...base, theme, mode: 'light' }), artSvg({ ...base, theme, mode: 'dark' }), theme);
  }
});

test('every theme and mode: standalone svg, viewBox, no external refs, one filter, under 60 KB', () => {
  for (const theme of THEMES) {
    for (const mode of MODES) {
      const svg = artSvg({ ...base, theme, mode });
      const label = `${theme}/${mode}`;
      assert.ok(svg.startsWith('<svg'), label);
      assert.ok(svg.endsWith('</svg>'), label);
      assert.match(svg, /viewBox="0 0 1280 720"/, label);
      assert.equal(svg.split(XMLNS).length, 2, `${label} has exactly one xmlns`);
      const rest = svg.replace(XMLNS, '');
      for (const bad of ['http', 'href', 'url(http', '<script', '<foreignObject', '<image', 'var(']) {
        assert.ok(!rest.includes(bad), `${label} contains ${bad} outside the xmlns`);
      }
      assert.equal((svg.match(/<filter\b/g) || []).length, 1, `${label} filter count`);
      assert.ok(Buffer.byteLength(svg) < 60 * 1024, `${label} is ${Buffer.byteLength(svg)} bytes`);
    }
  }
});

test('the root <svg> carries the SVG namespace so <img>, data: URIs and .svg files render', () => {
  for (const theme of THEMES) assert.ok(artSvg({ ...base, theme }).startsWith(`<svg${XMLNS} `), theme);
});

test('extreme aspect ratios and the size limits: no throw, under 60 KB, for every theme and mode', () => {
  const sizes = [[1920, 200], [200, 1920], [3000, 100], [100, 3000], [8192, 16], [16, 8192], [16, 16], [8192, 8192]];
  for (const theme of THEMES) {
    for (const mode of MODES) {
      for (const [width, height] of sizes) {
        for (const seed of ['Launch review', 'Q3 roadmap', 'Design refresh']) {
          const svg = artSvg({ theme, mode, seed, width, height });
          const label = `${theme}/${mode} ${width}x${height} ${seed}`;
          assert.ok(Buffer.byteLength(svg) < 60 * 1024, `${label} is ${Buffer.byteLength(svg)} bytes`);
          assert.ok(!/NaN|Infinity|undefined/.test(svg), label);
        }
      }
    }
  }
});

test('small 400x300 renders within budget too', () => {
  for (const theme of THEMES) {
    const svg = artSvg({ ...base, theme, width: 400, height: 300 });
    assert.match(svg, /viewBox="0 0 400 300"/);
    assert.ok(Buffer.byteLength(svg) < 60 * 1024);
  }
});

test('only #rrggbb colours appear, and they come from the theme tokens', () => {
  for (const theme of THEMES) {
    for (const mode of MODES) {
      const svg = artSvg({ ...base, theme, mode });
      const colours = [...svg.matchAll(/(?:fill|stroke|stop-color|flood-color)="([^"]+)"/g)].map((m) => m[1]).filter((c) => !c.startsWith('url(') && c !== 'none');
      assert.ok(colours.length > 0, `${theme}/${mode}`);
      for (const c of colours) assert.match(c, /^#[0-9a-f]{6}$/, `${theme}/${mode}: ${c}`);
    }
  }
});

test('assertHex accepts #rrggbb and throws on anything else', () => {
  assert.equal(assertHex('#a1b2c3', 'k'), '#a1b2c3');
  for (const bad of ['red', '#abc', '#a1b2c3"/><script>', 'url(http://x)', undefined, 42]) {
    assert.throws(() => assertHex(bad, 'k'), TypeError, String(bad));
  }
});

test('every theme has its own style and an unknown theme still throws ThemeError', () => {
  assert.throws(() => artSvg({ ...base, theme: 'nope' }), ThemeError);
  assert.throws(() => artSvg({ ...base, theme: '../themes/dusk' }), ThemeError);
  assert.deepEqual(Object.keys(ART_STYLES).sort(), THEMES, 'one style per shipped theme');
  for (const theme of THEMES) {
    assert.equal(ART_STYLES[theme], theme, theme);
    assert.match(artSvg({ ...base, theme }), new RegExp(`data-art="${theme}"`), theme);
  }
});

test('no two themes give the same bytes for the same seed, in either mode', () => {
  for (const mode of MODES) {
    for (const seed of ['Launch review', 'cover-7']) {
      const seen = new Map();
      for (const theme of THEMES) {
        // the style name and the theme are both in the id prefix; strip ids so only the drawing is compared
        const drawing = artSvg({ ...base, theme, mode, seed }).replace(/\bid="[^"]+"|url\(#[^)]+\)|data-art="[^"]+"/g, '');
        assert.ok(!seen.has(drawing), `${theme} draws the same as ${seen.get(drawing)} (${mode}, ${seed})`);
        seen.set(drawing, theme);
      }
    }
  }
});

test('press and poster keep their pinned bytes; dusk is pinned to the method drawing', () => {
  assert.equal(Object.keys(PINS).length, 90);
  for (const [key, sha] of Object.entries(PINS)) {
    const [theme, mode, size, seed] = key.split('|');
    const [width, height] = size.split('x').map(Number);
    const got = crypto.createHash('sha256').update(artSvg({ theme, mode, width, height, seed })).digest('hex');
    assert.equal(got, sha, key);
  }
});

test('the six new styles paint only their own theme tokens, in both modes', () => {
  for (const theme of NEW_STYLES) {
    for (const mode of MODES) {
      const tokens = new Set(Object.values(loadTheme(theme)[mode]).map((v) => v.toLowerCase()));
      const svg = artSvg({ ...base, theme, mode });
      const colours = [...svg.matchAll(/(?:fill|stroke|stop-color|flood-color)="([^"]+)"/g)].map((m) => m[1]).filter((c) => !c.startsWith('url(') && c !== 'none');
      assert.ok(colours.length > 0, `${theme}/${mode} paints something`);
      for (const c of colours) assert.ok(tokens.has(c), `${theme}/${mode}: ${c} is not a ${mode} token`);
    }
  }
});

test('bad mode, size or seed type is rejected', () => {
  assert.throws(() => artSvg({ ...base, mode: 'dim' }), TypeError);
  for (const width of [NaN, Infinity, '1280', undefined]) assert.throws(() => artSvg({ ...base, width }), TypeError, String(width));
  for (const width of [0, -1, 1e-9, 15.9, 8192.1, 1e6]) assert.throws(() => artSvg({ ...base, width }), RangeError, String(width));
  assert.throws(() => artSvg({ ...base, height: 0 }), RangeError);
  assert.throws(() => artSvg({ ...base, width: NaN }), /got NaN/, 'NaN is named, not "null"');
  assert.throws(() => artSvg({ ...base, width: 10 }), /between 16 and 8192/);
  assert.ok(artSvg({ ...base, width: 16, height: 8192 }).startsWith('<svg'));
  assert.throws(() => artSvg({ ...base, seed: 42 }), TypeError);
});

test('artSvg() with no argument throws the module error, not a destructuring error', () => {
  assert.throws(() => artSvg(), ThemeError);
});

test('seedFrom is a stable non-negative 32-bit integer', () => {
  assert.notEqual(seedFrom('a'), seedFrom('b'));
  for (const s of ['a', '', 'Launch review', 'emoji \u{1F305} <tag>']) {
    const n = seedFrom(s);
    assert.ok(Number.isInteger(n) && n >= 0 && n <= 0xffffffff, `${s} -> ${n}`);
    assert.equal(seedFrom(s), n);
  }
  assert.equal(seedFrom('a'), 0xe40c292c, 'FNV-1a 32 of "a" is pinned');
});

test('ids are unique within an SVG, disjoint across seeds and themes, and every url(#) resolves', () => {
  const svgs = THEMES.flatMap((theme) => MODES.flatMap((mode) => ['first', 'second'].map((seed) => artSvg({ ...base, theme, mode, seed }))));
  for (const svg of svgs) {
    const own = ids(svg);
    assert.ok(own.length > 0);
    assert.equal(new Set(own).size, own.length, 'unique within one SVG');
    for (const r of refs(svg)) assert.ok(own.includes(r), `dangling url(#${r})`);
  }
  const all = svgs.flatMap(ids);
  assert.equal(new Set(all).size, all.length, 'no id shared between SVGs on one page');
});

test('seed text is never interpolated into the SVG', () => {
  const seed = '<script>alert("x")</script>\'&\u{1F305}';
  for (const theme of THEMES) {
    const svg = artSvg({ ...base, theme, seed });
    for (const bad of ['<script', 'alert', '"x"', "'", '&', '\u{1F305}']) assert.ok(!svg.includes(bad), `${theme} leaks ${bad}`);
  }
});

// ---- dusk: a children's crayon drawing (antialgorithm seed method), drawn in layers ----

const SEEDS = ['Launch review', 'Q3 roadmap', 'Design refresh'];
const LAYER_SIZES = [[1280, 720], [1920, 1080], [1920, 200], [200, 1920], [3000, 100], [100, 3000], [8192, 16], [16, 8192], [16, 16], [8192, 8192]];
// the SVG between the root tag and the closing tag, split into its <defs> content and the drawing that follows
const parts = (svg) => {
  const m = /^<svg[^>]*><defs>(.*?)<\/defs>(.*)<\/svg>$/s.exec(svg);
  assert.ok(m, 'svg has the shape <svg ...><defs>...</defs>...</svg>');
  return { defs: m[1], body: m[2] };
};

test('dusk draws in wax, not in gradients: no radial gradient, at most one linear one, gaps in the strokes', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      const svg = artSvg({ ...base, theme: 'dusk', mode, seed });
      assert.ok(!svg.includes('<radialGradient'), `${mode}/${seed} has a radial gradient`);
      assert.ok((svg.match(/<linearGradient/g) || []).length <= 1, `${mode}/${seed} has more than one linear gradient`);
      assert.ok(svg.includes('stroke-dasharray'), `${mode}/${seed}: wax strokes break where the paper shows through`);
      assert.ok(!/<circle|<ellipse/.test(svg), `${mode}/${seed}: a field of light has no round object`);
    }
  }
});

test('dusk paints only its own warm tokens, in both modes and at every size', () => {
  for (const mode of MODES) {
    const tokens = new Set(Object.values(loadTheme('dusk')[mode]).map((v) => v.toLowerCase()));
    for (const [width, height] of [[1280, 720], [16, 16], [8192, 16]]) {
      const svg = artSvg({ ...base, theme: 'dusk', mode, width, height });
      const colours = [...svg.matchAll(/(?:fill|stroke|stop-color|flood-color)="([^"]+)"/g)].map((m) => m[1]).filter((c) => !c.startsWith('url(') && c !== 'none');
      assert.ok(colours.length > 0, `dusk/${mode}`);
      for (const c of colours) assert.ok(tokens.has(c), `dusk/${mode} ${width}x${height}: ${c} is not a ${mode} token`);
    }
  }
});

test('dusk source is deterministic: no Math.random, no Date', () => {
  const src = fs.readFileSync(new URL('../art/dusk.mjs', import.meta.url), 'utf8');
  assert.ok(!/Math\.random|Date\b/.test(src.replace(/\/\/.*$/gm, '')));
});

test('artLayers: 3 to 5 standalone layers, each under 60 KB, ids unique across the set, no layer has a filter', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      for (const [width, height] of LAYER_SIZES) {
        const label = `${mode} ${width}x${height} ${seed}`;
        const set = artLayers({ ...base, theme: 'dusk', mode, seed, width, height });
        assert.ok(set.length >= 3 && set.length <= 5, `${label}: ${set.length} layers`);
        const allIds = [];
        set.forEach((svg, i) => {
          assert.ok(Buffer.byteLength(svg) < 60 * 1024, `${label} layer ${i} is ${Buffer.byteLength(svg)} bytes`);
          assert.equal(svg.split(XMLNS).length, 2, `${label} layer ${i} has exactly one xmlns`);
          assert.match(svg, new RegExp(`viewBox="0 0 ${width} ${height}"`), `${label} layer ${i} viewBox`);
          assert.match(svg, /preserveAspectRatio="xMidYMid slice"/, `${label} layer ${i} crops like artSvg`);
          assert.match(svg, new RegExp(`data-art-layer="${i}"`), `${label} layer ${i} counts from 0`);
          assert.ok(!/NaN|Infinity|undefined/.test(svg), `${label} layer ${i}`);
          const own = ids(svg);
          for (const r of refs(svg)) assert.ok(own.includes(r), `${label} layer ${i}: dangling url(#${r})`);
          assert.equal((svg.match(/<filter\b/g) || []).length, 0, `${label} layer ${i} filter count`);
          allIds.push(...own);
        });
        assert.equal(new Set(allIds).size, allIds.length, `${label}: ids shared between layers`);
      }
    }
  }
});

test('artLayers: no layer blends with what is under it (a blend inside a layer that is isolated paints as flat grey)', () => {
  for (const mode of MODES) {
    for (const [width, height] of [[1280, 720], [390, 844]]) {
      for (const [i, svg] of artLayers({ ...base, theme: 'dusk', mode, seed: 'Launch review', width, height }).entries()) {
        assert.ok(!svg.includes('mix-blend-mode'), `${mode} ${width}x${height} layer ${i} has mix-blend-mode`);
      }
    }
  }
});

test('artLayers: the layers are the flat drawing in order without its grain, ground first', () => {
  for (const mode of MODES) {
    const args = { ...base, theme: 'dusk', mode, seed: 'Launch review' };
    const flat = parts(artSvg(args));
    const set = artLayers(args).map(parts);
    const defs = set.map((l) => l.defs).join('');
    const body = set.map((l) => l.body).join('');
    // what the flat drawing adds is only the grain: its filter, then its one soft-light rect, both after the layers' own
    assert.ok(flat.defs.startsWith(defs), `${mode}: defs`);
    assert.match(flat.defs.slice(defs.length), /^<filter\b.*<\/filter>$/s, `${mode}: the flat defs add only the grain filter`);
    assert.ok(flat.body.startsWith(body), `${mode}: body`);
    assert.match(flat.body.slice(body.length), /^<rect\b[^>]*mix-blend-mode:soft-light[^>]*\/>$/, `${mode}: the flat body adds only the grain rect`);
    assert.ok(set[0].body.includes(`<rect width="1280" height="720" fill="${loadTheme('dusk')[mode].page}"/>`), `${mode}: the first layer holds the paper`);
    assert.ok(set.slice(1).every((l) => !l.body.includes(`fill="${loadTheme('dusk')[mode].page}"/>`) || !l.body.startsWith('<rect')), `${mode}: only the first layer is ground`);
  }
});

test('artLayers: a style without layers gives its one flat drawing; LAYERED_ART names the layered themes', () => {
  for (const theme of ['press', 'poster']) {
    const args = { ...base, theme };
    assert.deepEqual(artLayers(args), [artSvg(args)], theme);
  }
  assert.ok(Object.isFrozen(LAYERED_ART));
  assert.ok(LAYERED_ART.includes('dusk'));
  for (const theme of LAYERED_ART) assert.ok(THEMES.includes(theme), `${theme} is a shipped theme`);
  for (const theme of THEMES) {
    assert.equal(artLayers({ ...base, theme }).length > 1, LAYERED_ART.includes(theme), `${theme}: layered exactly when named`);
  }
});

test('artLayers rejects what artSvg rejects', () => {
  assert.throws(() => artLayers({ ...base, theme: 'nope' }), ThemeError);
  assert.throws(() => artLayers({ ...base, mode: 'dim' }), TypeError);
  assert.throws(() => artLayers({ ...base, width: 8193 }), RangeError);
  assert.throws(() => artLayers(), ThemeError);
});

// ---- depot: a split-flap board seen close, drawn as rows of flaps, one row caught mid-swap ----

const depotArt = (over = {}) => artSvg({ ...base, theme: 'depot', ...over });
// the foreshortened flaps: each caught mid-turn is one <g transform="translate(x y) scale(sx sy)"> hung on its hinge
const flaps = (svg) => [...svg.matchAll(/<g transform="translate\(([\d.-]+) ([\d.-]+)\) scale\(([\d.-]+) ([\d.-]+)\)"/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), sx: Number(m[3]), sy: Number(m[4]) }));

test('depot draws a board of flaps, not gradients, letters or round objects', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      const svg = depotArt({ mode, seed });
      assert.ok(!/<(radialGradient|linearGradient|text|tspan|circle|ellipse|image)\b/.test(svg), `${mode}/${seed}`);
      assert.ok(!/font-family|font-size/.test(svg), `${mode}/${seed}: nothing is set in a typeface`);
      assert.ok(/<path\b[^>]*stroke-width=/.test(svg), `${mode}/${seed}: hinge lines and stroke fragments`);
      assert.ok(Buffer.byteLength(svg) > 6000, `${mode}/${seed}: a board of flaps is many marks, got ${Buffer.byteLength(svg)} bytes`);
    }
  }
});

test('depot catches one row mid-swap: several foreshortened flaps hang on one row, none taller than its half-cell', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      const hung = flaps(depotArt({ mode, seed }));
      assert.ok(hung.length >= 3, `${mode}/${seed}: ${hung.length} flaps caught mid-turn`);
      const rows = new Map();
      for (const { y } of hung) rows.set(y, (rows.get(y) ?? 0) + 1);
      assert.ok(Math.max(...rows.values()) >= 3, `${mode}/${seed}: the swap is one row (rows: ${[...rows.values()].join(', ')})`);
      for (const { sy } of hung) assert.ok(Math.abs(sy) > 0.04 && Math.abs(sy) < 1, `${mode}/${seed}: a flap turning has a height of ${sy}`);
    }
  }
});

test('depot still shows a swap on a thin strip and a thin column', () => {
  for (const [width, height] of [[1920, 200], [200, 1920], [1100, 176], [390, 844]]) {
    const hung = flaps(depotArt({ width, height }));
    assert.ok(hung.length >= 1, `${width}x${height}: ${hung.length} flaps caught mid-turn`);
  }
});

test('depot source is deterministic: no Math.random, no Date', () => {
  const src = fs.readFileSync(new URL('../art/depot.mjs', import.meta.url), 'utf8');
  assert.ok(!/Math\.random|Date\b/.test(src.replace(/\/\/.*$/gm, '')));
});

// ---- exposure: a long exposure, one light trace across a large empty field, built from thin offsets of one path ----

const exposureArt = (over = {}) => artSvg({ ...base, theme: 'exposure', ...over });
// the trace strands are polylines (M and L only); the frame ticks are the one path of short v and h segments
const strands = (svg) => [...svg.matchAll(/<path d="(M[^"]*)"([^>]*)\/>/g)].filter((m) => !/[vhVHcCqQzZ]/.test(m[1])).map((m) => ({ d: m[1], attrs: m[2], points: [...m[1].matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((p) => [Number(p[1]), Number(p[2])]) }));
const tickPaths = (svg) => [...svg.matchAll(/<path d="(M[^"]*)"([^>]*)\/>/g)].filter((m) => /[vh]/.test(m[1]) && !/[cCqQzZ]/.test(m[1]));
const attr = (attrs, name) => (new RegExp(`${name}="([^"]+)"`).exec(attrs) || [])[1];

test('exposure draws light, not gradients, glow filters, letters or round objects', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      const svg = exposureArt({ mode, seed });
      assert.ok(!/<(radialGradient|linearGradient|text|tspan|circle|ellipse|image)\b/.test(svg), `${mode}/${seed}`);
      assert.ok(!/font-family|font-size|blur|feGaussian/i.test(svg), `${mode}/${seed}: nothing is set in a typeface, nothing is blurred`);
      assert.ok(Buffer.byteLength(svg) > 4000 && Buffer.byteLength(svg) < 40 * 1024, `${mode}/${seed}: ${Buffer.byteLength(svg)} bytes`);
    }
  }
});

test('exposure builds the glow from many thin offsets of one path: at least 20 hairline strands, none thicker than 3.4 and most under 2.5', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      const found = strands(exposureArt({ mode, seed }));
      assert.ok(found.length >= 20, `${mode}/${seed}: ${found.length} strands`);
      for (const s of found) assert.ok(Number(attr(s.attrs, 'stroke-width')) <= 3.4, `${mode}/${seed}: stroke ${attr(s.attrs, 'stroke-width')} is not a hairline`);
      assert.ok(found.filter((s) => Number(attr(s.attrs, 'stroke-width')) <= 2.5).length >= found.length * 0.8, `${mode}/${seed}: most strands stay thin`);
      assert.ok(found.some((s) => Number(attr(s.attrs, 'opacity') ?? 1) < 0.5), `${mode}/${seed}: the offsets are faint where they overlap`);
    }
  }
});

test('exposure runs one trace across the field, and leaves most of the field empty', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      const pts = strands(exposureArt({ mode, seed })).flatMap((s) => s.points);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      assert.ok(Math.min(...xs) <= 1280 * 0.1 && Math.max(...xs) >= 1280 * 0.9, `${mode}/${seed}: the trace crosses the frame (x ${Math.min(...xs)}..${Math.max(...xs)})`);
      assert.ok(Math.max(...ys) - Math.min(...ys) <= 720 * 0.7, `${mode}/${seed}: the trace keeps to a band, the rest of the field is empty (${Math.max(...ys) - Math.min(...ys)} tall)`);
    }
  }
});

test('exposure clashes two colours: the trace doubles into a second branch in the second category colour', () => {
  for (const mode of MODES) {
    const c = loadTheme('exposure')[mode];
    const used = new Set(strands(exposureArt({ mode })).map((s) => attr(s.attrs, 'stroke')));
    assert.ok(used.has(c.accent), `${mode}: the main trace is the accent`);
    assert.ok(used.has(c.cat2), `${mode}: the branch is cat2, the safelight red`);
  }
});

test('exposure marks the frame edge with sparse ticks, never digits', () => {
  for (const mode of MODES) {
    const ticks = tickPaths(exposureArt({ mode }));
    assert.equal(ticks.length, 1, `${mode}: one tick path`);
    const segments = (ticks[0][1].match(/[vh]/g) || []).length;
    assert.ok(segments >= 6 && segments <= 40, `${mode}: ${segments} ticks is sparse but present`);
  }
});

// Revision: on a deck cover the trace is the event of the slide. The title sits left and its page-coloured glow hides
// whatever runs behind it, so the trace stays low on the left, climbs in the right half and lingers there.
const WIDE = { width: 1920, height: 1080 };
const spanOf = (s) => { const xs = s.points.map((p) => p[0]); return [Math.min(...xs), Math.max(...xs)]; };

test('exposure revision: on a wide frame the loop and its bloom sit in the right half, clear of the title on the left', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      const found = strands(exposureArt({ mode, seed, ...WIDE }));
      const c = loadTheme('exposure')[mode];
      const flare = found.filter((s) => attr(s.attrs, 'stroke') === c.accent && spanOf(s)[1] - spanOf(s)[0] < WIDE.width * 0.4);
      assert.ok(flare.length >= 12, `${mode}/${seed}: ${flare.length} bloom strands`);
      for (const s of flare) {
        const [lo, hi] = spanOf(s);
        assert.ok(lo >= WIDE.width * 0.55 && hi <= WIDE.width * 0.92, `${mode}/${seed}: bloom strand runs x ${lo}..${hi}, outside the visible right half`);
      }
      for (const s of found) for (const [x, y] of s.points) {
        if (x < WIDE.width * 0.58) assert.ok(y >= WIDE.height * 0.76, `${mode}/${seed}: the trace crosses the title area at ${x},${y}`);
      }
    }
  }
});

test('exposure revision: more strands, ink that is stronger where the light lingers, and a branch that clearly leaves', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      const c = loadTheme('exposure')[mode];
      const found = strands(exposureArt({ mode, seed, ...WIDE }));
      const own = (colour) => found.filter((s) => attr(s.attrs, 'stroke') === colour);
      assert.ok(own(c.accent).length >= 40, `${mode}/${seed}: ${own(c.accent).length} accent strands`);
      assert.ok(own(c.cat2).length >= 10, `${mode}/${seed}: ${own(c.cat2).length} branch strands`);
      const strong = own(c.accent).filter((s) => Number(attr(s.attrs, 'opacity') ?? 1) >= 0.5 && spanOf(s)[1] - spanOf(s)[0] < WIDE.width * 0.4);
      assert.ok(strong.length >= 4, `${mode}/${seed}: ${strong.length} strong strands where it lingers`);
      const end = (s) => s.points[s.points.length - 1][1];
      const mainCore = own(c.accent).find((s) => attr(s.attrs, 'opacity') === '1' && spanOf(s)[1] - spanOf(s)[0] > WIDE.width * 0.8);
      const branchCore = own(c.cat2).find((s) => attr(s.attrs, 'opacity') === '1');
      assert.ok(mainCore && branchCore, `${mode}/${seed}: both cores found`);
      assert.ok(Math.abs(end(mainCore) - end(branchCore)) >= WIDE.height * 0.1, `${mode}/${seed}: the branch ends ${Math.abs(end(mainCore) - end(branchCore))} apart from the trace`);
    }
  }
});

test('exposure revision: the frame ticks are visible, and sit on the top edge of a wide frame where the deck chrome does not cover them', () => {
  for (const mode of MODES) {
    const [tick] = tickPaths(exposureArt({ mode, ...WIDE }));
    assert.ok(Number(attr(tick[2], 'stroke-width')) >= 1.4, `${mode}: tick stroke ${attr(tick[2], 'stroke-width')} is too fine to see`);
    assert.ok(Number(attr(tick[2], 'opacity')) >= 0.8, `${mode}: tick opacity ${attr(tick[2], 'opacity')} is too faint`);
    const ys = [...tick[1].matchAll(/M[\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
    assert.ok(ys.every((y) => y <= WIDE.height * 0.1), `${mode}: ticks start at y ${Math.max(...ys)}, not on the top edge`);
  }
});

test('exposure holds on a thin strip and a thin column: a trace, strands and ticks, in bounds', () => {
  for (const [width, height] of [[1920, 200], [200, 1920], [1100, 176], [390, 844], [3000, 100], [100, 3000]]) {
    const svg = exposureArt({ width, height });
    const found = strands(svg);
    assert.ok(found.length >= 20, `${width}x${height}: ${found.length} strands`);
    assert.equal(tickPaths(svg).length, 1, `${width}x${height}: ticks`);
    const pts = found.flatMap((s) => s.points);
    const slack = Math.min(width, height) * 0.5;
    for (const [x, y] of pts) assert.ok(x >= -slack && x <= width + slack && y >= -slack && y <= height + slack, `${width}x${height}: point ${x},${y} runs far off the canvas`);
    assert.ok(Buffer.byteLength(svg) < 40 * 1024, `${width}x${height}: ${Buffer.byteLength(svg)} bytes`);
  }
});

test('exposure source is deterministic: no Math.random, no Date', () => {
  const src = fs.readFileSync(new URL('../art/exposure.mjs', import.meta.url), 'utf8');
  assert.ok(!/Math\.random|Date\b/.test(src.replace(/\/\/.*$/gm, '')));
});

// ---- copper: a folded sheet of copper under one raking light, drawn in deep layers, patina stippled in from the edges ----

const copperArt = (over = {}) => artSvg({ ...base, theme: 'copper', ...over });
const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
// the drawing is a stack of <g data-layer="n"> groups, far to near
const layerGroups = (svg) => [...svg.matchAll(/<g data-layer="(\d+)"[^>]*>(.*?)<\/g>/gs)].map((m) => ({ n: Number(m[1]), html: m[2] }));
const pathsOf = (html) => [...html.matchAll(/<path d="([^"]*)"([^>]*)\/>/g)].map((m) => ({ d: m[1], attrs: m[2] }));
// facets are closed polygons filled in one flat token; each tone is one path of many polygons
const facetPaths = (html) => pathsOf(html).filter((p) => /z/i.test(p.d) && /fill="#/.test(p.attrs) && !/opacity/.test(p.attrs));
const polygonCount = (p) => (p.d.match(/z/gi) || []).length;
// patina dots are zero-length strokes with square caps: `Mx yh.1` repeated, in the verdigris colour
const dots = (svg, c) => pathsOf(svg).filter((p) => attr(p.attrs, 'stroke') === c.cat2 && /^(M-?[\d.]+ -?[\d.]+h\.1)+$/.test(p.d)).flatMap((p) => [...p.d.matchAll(/M(-?[\d.]+) (-?[\d.]+)h/g)].map((m) => [Number(m[1]), Number(m[2])]));

test('copper draws flat planes, not gradients, glow filters, letters or round objects', () => {
  for (const mode of MODES) {
    for (const seed of SEEDS) {
      const svg = copperArt({ mode, seed });
      assert.ok(!/<(radialGradient|linearGradient|text|tspan|circle|ellipse|image)\b/.test(svg), `${mode}/${seed}`);
      assert.ok(!/font-family|font-size|blur|feGaussian/i.test(svg), `${mode}/${seed}: nothing is set in a typeface, nothing is blurred`);
      assert.ok(Buffer.byteLength(svg) > 12000 && Buffer.byteLength(svg) < 55 * 1024, `${mode}/${seed}: ${Buffer.byteLength(svg)} bytes`);
    }
  }
});

test('copper is deep layers front to back: at least three sheets, each with many flat facets in several tones of the copper ramp', () => {
  for (const mode of MODES) {
    const c = loadTheme('copper')[mode];
    const ramp = new Set([1, 2, 3, 4, 5, 6, 7].map((n) => c[`seq${n}`]));
    for (const seed of SEEDS) {
      const groups = layerGroups(copperArt({ mode, seed }));
      assert.ok(groups.length >= 3, `${mode}/${seed}: ${groups.length} layers`);
      assert.deepEqual(groups.map((g) => g.n), groups.map((_, i) => i), `${mode}/${seed}: layers run far to near`);
      for (const g of groups) {
        const facets = facetPaths(g.html);
        const tones = new Set(facets.map((p) => attr(p.attrs, 'fill')));
        assert.ok(facets.reduce((n, p) => n + polygonCount(p), 0) >= 8, `${mode}/${seed}/layer ${g.n}: facets`);
        assert.ok(tones.size >= 3, `${mode}/${seed}/layer ${g.n}: ${tones.size} tones; planes at different angles to the light differ`);
        for (const t of tones) assert.ok(ramp.has(t), `${mode}/${seed}/layer ${g.n}: ${t} is not a seq tone`);
      }
    }
  }
});

test('copper lights every plane from one side: the tone of a facet follows its angle, so the brightest and darkest tones both appear in the nearest sheet', () => {
  for (const mode of MODES) {
    const c = loadTheme('copper')[mode];
    const near = layerGroups(copperArt({ mode })).at(-1);
    const fills = new Set(facetPaths(near.html).map((p) => attr(p.attrs, 'fill')));
    const byLum = [1, 2, 3, 4, 5, 6, 7].map((n) => c[`seq${n}`]).sort((a, b) => lum(a) - lum(b));
    assert.ok([...fills].some((f) => byLum.indexOf(f) >= 5), `${mode}: a plane faces the light`);
    assert.ok([...fills].some((f) => byLum.indexOf(f) <= 2), `${mode}: a plane turns from it`);
  }
});

test('copper puts a thin bright burr along the folds and a cast shadow under each sheet above the first', () => {
  for (const mode of MODES) {
    const c = loadTheme('copper')[mode];
    const burr = mode === 'light' ? c.surface : c.text;
    assert.ok(lum(burr) > 0.6, `${mode}: the burr ${burr} is bright`);
    const groups = layerGroups(copperArt({ mode }));
    for (const g of groups) {
      const burrs = pathsOf(g.html).filter((p) => attr(p.attrs, 'stroke') === burr);
      assert.ok(burrs.length >= 1 && burrs.reduce((n, p) => n + (p.d.match(/M/g) || []).length, 0) >= 6, `${mode}/layer ${g.n}: fold burrs`);
      for (const p of burrs) assert.ok(Number(attr(p.attrs, 'stroke-width')) <= 3, `${mode}/layer ${g.n}: a burr is a hairline, got ${attr(p.attrs, 'stroke-width')}`);
      const cast = pathsOf(g.html).some((p) => attr(p.attrs, 'fill') === c.shadow && Number(attr(p.attrs, 'opacity')) > 0);
      assert.equal(cast, g.n > 0, `${mode}/layer ${g.n}: only a sheet lying over another casts a shadow`);
    }
  }
});

test('copper stipples patina in from the edges: many small squares in the verdigris colour, thick in some places and thin in others', () => {
  for (const mode of MODES) {
    const c = loadTheme('copper')[mode];
    for (const seed of SEEDS) {
      const found = dots(copperArt({ mode, seed }), c);
      assert.ok(found.length >= 300 && found.length <= 2400, `${mode}/${seed}: ${found.length} dots`);
      for (const [x, y] of found) assert.ok(x >= -4 && x <= 1284 && y >= -4 && y <= 724, `${mode}/${seed}: dot ${x},${y} off the canvas`);
      // stippled, not sprinkled: the densest tenth of an 8x8 grid holds far more than a tenth of the dots
      const cells = new Array(64).fill(0);
      for (const [x, y] of found) cells[Math.min(7, Math.max(0, Math.floor((y / 720) * 8))) * 8 + Math.min(7, Math.max(0, Math.floor((x / 1280) * 8)))]++;
      const top = cells.sort((a, b) => b - a).slice(0, 6).reduce((a, b) => a + b, 0);
      assert.ok(top / found.length >= 0.3, `${mode}/${seed}: the patina is even (${(top / found.length * 100).toFixed(0)}% in the densest six cells)`);
    }
  }
});

test('copper holds on a thin strip, a thin column and a deck cover: facets in several tones, dots, in bounds, under budget', () => {
  for (const [width, height] of [[1920, 200], [200, 1920], [1100, 176], [390, 844], [3000, 100], [100, 3000], [1920, 1080]]) {
    for (const mode of MODES) {
      const svg = copperArt({ width, height, mode });
      const groups = layerGroups(svg);
      assert.ok(groups.length >= 3, `${width}x${height}/${mode}: ${groups.length} layers`);
      const tones = new Set(groups.flatMap((g) => facetPaths(g.html).map((p) => attr(p.attrs, 'fill'))));
      assert.ok(tones.size >= 3, `${width}x${height}/${mode}: ${tones.size} tones`);
      assert.ok(dots(svg, loadTheme('copper')[mode]).length >= 40, `${width}x${height}/${mode}: patina`);
      assert.ok(Buffer.byteLength(svg) < 56 * 1024, `${width}x${height}/${mode}: ${Buffer.byteLength(svg)} bytes`);
    }
  }
});

test('copper is flat: the explainer\'s layers moment knows only dusk\'s layer roles, so artLayers gives copper its one drawing', () => {
  assert.ok(!LAYERED_ART.includes('copper'));
  assert.equal(artLayers({ ...base, theme: 'copper' }).length, 1);
});

test('copper source is deterministic: no Math.random, no Date', () => {
  const src = fs.readFileSync(new URL('../art/copper.mjs', import.meta.url), 'utf8');
  assert.ok(!/Math\.random|Date\b/.test(src.replace(/\/\/.*$/gm, '')));
});