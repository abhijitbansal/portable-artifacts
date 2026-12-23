// The quote band and what shares a page with it: link and ring colours on the inverted band, print, the tone ink,
// chapter numerals, user-added themes and the print and contents-list rules around media groups (CSS text and
// specificity here; quote-band-browser.test.mjs measures the same in a browser).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildPage } from '../scripts/lib/page.mjs';
import { listThemes, loadTheme } from '../shared/theme.mjs';
import { contrastRatio, mixHex } from '../shared/contrast.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const FIXTURES = path.join(SKILL, 'test/fixtures');
const OUT = path.join(SKILL, '.unused', 'quote-band.html');
const TONES = ['accent', 'good', 'warn', 'bad'];
const ENV = { ...process.env, SOURCE_DATE_EPOCH: '1792000000' };
const build = (spec, opts = {}) => buildPage(spec, { dir: FIXTURES, out: OUT, env: ENV, ...opts });
const quote = (extra = {}) => ({ type: 'quote', text: 'Read [the rule](https://example.com).', by: '[Ada](https://example.com)', ...extra });
const text = (n) => ({ type: 'text', title: `Claim ${n}`, text: `Body ${n}.` });
const spec = (theme) => ({ title: 'T', theme, sections: [text(1), quote({ title: 'The line', tone: 'good' }), text(2)] });

// ---- a small CSS reader: flat rules in sheet order, each with the at-rules around it --------------------------------

function parseCss(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)|url\([^)"]*\)/g, 'url(x)');
  const rules = [];
  const walk = (from, at) => {
    let start = from;
    for (let i = from; i < src.length; i++) {
      if (src[i] === '}') return i;
      if (src[i] === ';') { start = i + 1; continue; }
      if (src[i] !== '{') continue;
      const prelude = src.slice(start, i).trim();
      if (/^@(media|supports)/.test(prelude)) {
        i = walk(i + 1, [...at, prelude]);
      } else {
        let depth = 1;
        let end = i + 1;
        for (; depth > 0; end++) depth += src[end] === '{' ? 1 : src[end] === '}' ? -1 : 0;
        if (!prelude.startsWith('@')) {
          const decls = Object.fromEntries(src.slice(i + 1, end - 1).split(';').filter((d) => d.includes(':')).map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]));
          for (const selector of splitList(prelude)) rules.push({ selector, decls, at: at.join(' '), order: rules.length });
        }
        i = end - 1;
      }
      start = i + 1;
    }
    return src.length;
  };
  walk(0, []);
  return rules;
}

function splitList(list) {
  const out = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i <= list.length; i++) {
    if (list[i] === '(') depth++;
    else if (list[i] === ')') depth--;
    else if (i === list.length || (list[i] === ',' && depth === 0)) { out.push(list.slice(from, i).trim()); from = i + 1; }
  }
  return out;
}

/** [ids, classes, elements]; :is(), :not() and :has() count as their strongest argument. */
function specificity(selector) {
  const total = [0, 0, 0];
  let rest = '';
  for (let i = 0; i < selector.length; i++) {
    const fn = /^:(is|not|has|nth-child|nth-last-child)\(/.exec(selector.slice(i));
    if (!fn) { rest += selector[i]; continue; }
    let depth = 1;
    let j = i + fn[0].length;
    for (; depth > 0; j++) depth += selector[j] === '(' ? 1 : selector[j] === ')' ? -1 : 0;
    if (fn[1].startsWith('nth')) total[1]++;
    else splitList(selector.slice(i + fn[0].length, j - 1)).map(specificity).sort(compare).at(-1).forEach((v, k) => { total[k] += v; });
    i = j - 1;
  }
  const count = (re) => { const n = (rest.match(re) ?? []).length; rest = rest.replace(re, ' '); return n; };
  total[2] += count(/::[a-z-]+/g);
  total[1] += count(/\[[^\]]*\]/g) + count(/\.[A-Za-z_][\w-]*/g) + count(/:[a-z-]+/g);
  total[0] += count(/#[\w-]+/g);
  total[2] += count(/(^|[\s>+~])[a-z][\w-]*/g);
  return total;
}
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
/** `a` wins over `b` when both match and set one property. */
const beats = (a, b) => (compare(specificity(a.selector), specificity(b.selector)) || a.order - b.order) > 0;

const rulesOf = async (input) => {
  const { html } = await build(input);
  return parseCss([...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n'));
};
const isPrint = (r) => /@media\s+print/.test(r.at);
const find = (rules, selector, prop, where = () => true) => {
  const hit = rules.filter((r) => r.selector === selector && prop in r.decls && where(r)).at(-1);
  assert.ok(hit, `a rule "${selector}" that sets ${prop}`);
  return hit;
};

test('the css reader counts specificity as the cascade does', () => {
  assert.deepEqual(specificity('html[data-flavor] .sec-group > .sec'), [0, 3, 1]);
  assert.deepEqual(specificity(':root[data-flavor="poster"] :is(.sec-alt, .sec-band)'), [0, 3, 0]);
  assert.deepEqual(specificity('.sec-full a:not(.anchor)'), [0, 2, 1]);
  assert.deepEqual(specificity('html[data-flavor] .sec-num::before'), [0, 2, 2]);
});

// ---- 1: links and the ring on the inverted band --------------------------------------------------------------------

test('the accent fails on the inverted band, so it cannot be a link colour there', () => {
  for (const name of listThemes()) {
    for (const mode of ['light', 'dark']) {
      const t = loadTheme(name)[mode];
      assert.ok(contrastRatio(t.page, t.text) >= 4.5, `${name} ${mode}: page on text`);
    }
  }
  assert.ok(contrastRatio(loadTheme('poster').dark.accent, loadTheme('poster').dark.text) < 4.5);
});

for (const theme of ['paper', 'dusk', 'press', 'poster']) {
  test(`${theme}: a link on the quote band takes the band ink, underlined, at rest, hovered and visited`, async () => {
    const rules = await rulesOf(spec(theme));
    const link = find(rules, '.sec-full a:not(.anchor)', 'color', (r) => r.at === '');
    assert.equal(link.decls.color, 'inherit');
    assert.equal(link.decls['text-decoration-color'], 'currentColor');
    // the underline itself is the shared prose-link rule's (shared/type.mjs): the quote's text is .prose, its by-line a figcaption
    for (const s of ['.prose a', 'figcaption a']) assert.equal(find(rules, s, 'text-decoration-line').decls['text-decoration-line'], 'underline');
    // every shared or flavor rule that could reach a link in a blockquote or a by-line, hover and visited included
    const rivals = rules.filter((r) => r !== link && !isPrint(r) && /(^|\s)(figcaption )?a(:hover|:visited)?$/.test(r.selector) && !/\.(toc|outline-list|hero-tldr|kpi|slide)/.test(r.selector)
      && ('color' in r.decls || 'text-decoration-color' in r.decls));
    assert.ok(rivals.length > 0, 'the shared link rules are in the page');
    for (const r of rivals) assert.ok(beats(link, r), `${link.selector} beats ${r.selector}`);
  });

  test(`${theme}: inline code on the quote band has no plate (the plate is a page tint, the text on it the page colour)`, async () => {
    const rules = await rulesOf(spec(theme));
    const code = find(rules, '.sec-full .prose code', 'background', (r) => r.at === '');
    assert.equal(code.decls.background, 'none');
    assert.match(code.decls['box-shadow'], /currentColor/, 'an outline in the text colour');
    assert.equal(code.decls['box-decoration-break'], 'clone', 'closed on each line where the code wraps');
    for (const r of rules.filter((x) => x !== code && !isPrint(x) && /(^|[\s>])code$/.test(x.selector) && !/\.(sec-full|hero-tldr|slide|code|plan)/.test(x.selector) && 'background' in x.decls)) assert.ok(beats(code, r), r.selector);
  });

  test(`${theme}: the focus ring on the quote band is the page colour`, async () => {
    const rules = await rulesOf(spec(theme));
    const ring = find(rules, '.sec-full :focus-visible', 'outline-color', (r) => r.at === '');
    assert.equal(ring.decls['outline-color'], 'var(--page)');
    assert.ok(beats(ring, find(rules, ':focus-visible', 'outline', (r) => r.at === '')));
  });
}

// ---- 2: the quote in print -----------------------------------------------------------------------------------------

test('a printed quote does not take the page colour for its marks and rule', async () => {
  const rules = await rulesOf(spec('paper'));
  const pageInk = rules.filter((r) => /var\(--page\)/.test(r.decls['--qc'] ?? ''));
  assert.ok(pageInk.length > 0);
  for (const r of pageInk) assert.match(r.at, /@media screen/, `${r.selector} sets --qc from --page outside screen media`);
  assert.equal(find(rules, '.quote', '--qc').decls['--qc'], 'var(--tc, var(--accent))');
  assert.equal(find(rules, '.quote.tone-neutral', '--qc').decls['--qc'], 'var(--accent)');
});

for (const theme of ['dusk', 'press', 'poster', 'depot']) {
  test(`${theme}: print drops the quote band padding`, async () => {
    const rules = await rulesOf(spec(theme));
    const flat = find(rules, ':root[data-flavor] .sec-full', 'padding', isPrint);
    assert.equal(flat.decls.padding, '0');
    const padding = rules.filter((r) => !isPrint(r) && /\.sec-full$|:is\(\.sec-alt, \.sec-band\)$/.test(r.selector)
      && ['padding', 'padding-block', 'padding-top'].some((p) => p in r.decls));
    assert.ok(padding.length > 1);
    for (const r of padding) assert.ok(beats(flat, r), `print beats ${r.selector} ${r.at}`);
  });
}

// ---- 5: the tone ---------------------------------------------------------------------------------------------------

const toneShare = async () => {
  const rules = await rulesOf(spec('paper'));
  const rule = find(rules, '.sec-full figure.quote:not(.tone-neutral)', '--qc');
  const m = /^color-mix\(in srgb, var\(--tc, var\(--page\)\) (\d+)%, var\(--page\)\)$/.exec(rule.decls['--qc']);
  assert.ok(m, rule.decls['--qc']);
  assert.match(rule.at, /@media screen/);
  assert.match(rule.at, /@supports/);
  assert.ok(beats(rule, find(rules, '.sec-full figure.quote', '--qc')), 'the tone beats the band ink');
  return Number(m[1]) / 100;
};

test('every tone ink holds 3:1 on the band in every theme and mode, and stays a visible tint', async () => {
  const share = await toneShare();
  assert.ok(share >= 0.4, `a share of ${share} is hardly a tint`);
  for (const name of listThemes()) {
    for (const mode of ['light', 'dark']) {
      const t = loadTheme(name)[mode];
      for (const tone of TONES) {
        const ink = mixHex(t[tone], t.page, share);
        const ratio = contrastRatio(ink, t.text);
        assert.ok(ratio >= 3, `${name} ${mode} ${tone}: ${ink} on ${t.text} is ${ratio.toFixed(2)}:1`);
        assert.notEqual(ink, t.page, `${name} ${mode} ${tone} is tinted`);
      }
      const [good, bad] = [mixHex(t.good, t.page, share), mixHex(t.bad, t.page, share)];
      const channels = (c) => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
      const apart = Math.hypot(...channels(good).map((v, i) => v - channels(bad)[i]));
      assert.ok(apart >= 50, `${name} ${mode}: good ${good} and bad ${bad} look alike (${apart.toFixed(0)})`);
    }
  }
});

// print keeps the theme's light tone tokens (base.css resets only --accent, to black)
test('in print every tone holds 3:1 on white', () => {
  for (const name of listThemes()) {
    for (const tone of ['good', 'warn', 'bad']) {
      const ratio = contrastRatio(loadTheme(name).light[tone], '#ffffff');
      assert.ok(ratio >= 3, `${name} ${tone}: ${ratio.toFixed(2)}:1`);
    }
  }
});

// ---- 3: chapter numerals -------------------------------------------------------------------------------------------

test('a titled quote draws no numeral, so the chapter numbers do not skip', async () => {
  const cards = (title) => ({ type: 'cards', title, items: [{ title: 'A', text: 'a' }] });
  const { html } = await build({ title: 'T', sections: [cards('One'), quote({ title: 'Said' }), cards('Two')] });
  const classes = [...html.matchAll(/<section class="([^"]*)"/g)].map((m) => m[1].split(' '));
  assert.deepEqual(classes.map((c) => c.includes('sec-num')), [true, false, true]);
});

// ---- 4: a user-added theme -----------------------------------------------------------------------------------------

const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

// A copy of the skill with its own shared/themes, so no file is left in the real one.
async function skillWithTheme(edit) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'explainer-theme-')));
  made.push(root);
  const copy = path.join(root, 'make-explainer');
  fs.mkdirSync(copy);
  for (const name of ['scripts', 'shared', 'template', 'references', 'package.json']) fs.cpSync(path.join(SKILL, name), path.join(copy, name), { recursive: true });
  fs.symlinkSync(path.join(SKILL, 'node_modules'), path.join(copy, 'node_modules'));
  const acme = JSON.parse(fs.readFileSync(path.join(SKILL, 'shared/themes/paper.json'), 'utf8'));
  edit(acme);
  fs.writeFileSync(path.join(copy, 'shared/themes/acme.json'), JSON.stringify(acme));
  const load = (rel) => import(pathToFileURL(path.join(copy, rel)).href);
  return { dir: root, copy, page: await load('scripts/lib/page.mjs'), spec: await load('scripts/lib/spec.mjs') };
}

const NAMES = { 'a display name': (t) => { t.name = 'Acme Corp'; }, 'no name': (t) => { delete t.name; } };
for (const [label, edit] of Object.entries(NAMES)) {
  test(`a user-added theme with ${label} validates, then builds a page and a deck`, async () => {
    const skill = await skillWithTheme(edit);
    for (const extra of [{ mode: 'slides' }, {}]) {
      const input = { title: 'T', theme: 'acme', generatedBy: { model: 'm', effort: 'e', agent: 'a' }, sections: [text(1), quote()], ...extra };
      const file = path.join(skill.dir, 'spec.explainer.json');
      fs.writeFileSync(file, JSON.stringify(input));
      const checked = await skill.spec.validateSpec(input, { dir: skill.dir });
      assert.deepEqual(checked.errors, []);
      const run = spawnSync(process.execPath, [path.join(skill.copy, 'scripts/build.mjs'), file, '--out', path.join(skill.dir, 'cli.html')], { encoding: 'utf8', env: { ...ENV, EVAL_LOG: '' } });
      assert.equal(run.status, 0, run.stdout + run.stderr);
      const { html } = await skill.page.buildPage(input, { dir: skill.dir, out: path.join(skill.dir, 'out.html'), env: ENV });
      assert.match(html, /data-theme-name="acme"/);
      assert.match(html, /data-flavor="classic"/);
      assert.ok(!/Theme: undefined/.test(html));
    }
  });
}

// ---- 6: smaller faults ---------------------------------------------------------------------------------------------

const media = (n) => ({ type: 'image', title: `Shot ${n}`, src: 'pixel.png', alt: 'A pixel' });
const grouped = (theme) => ({ title: 'T', theme, sections: [media(1), media(2), text(1)] });

test('printed media-group items keep a gap in a flavored theme', async () => {
  const rules = await rulesOf(grouped('dusk'));
  const gap = find(rules, 'html[data-flavor] .sec-group > .sec + .sec', 'margin-top', isPrint);
  assert.equal(gap.decls['margin-top'], '24px');
  for (const r of rules.filter((x) => x !== gap && x.selector === 'html[data-flavor] .sec-group > .sec' && 'margin-top' in x.decls)) assert.ok(beats(gap, r));
});

for (const theme of ['poster', 'depot']) {
  test(`${theme}: the printed media-group frame has padding`, async () => {
    const rules = await rulesOf(grouped(theme));
    const pad = find(rules, ':root[data-flavor="poster"] .sec-group', 'padding', isPrint);
    assert.equal(pad.decls.padding, '16px');
    for (const r of rules.filter((x) => x !== pad && /:is\(\.sec-alt, \.sec-band\)$/.test(x.selector) && ('padding' in x.decls || 'padding-top' in x.decls))) assert.ok(beats(pad, r), r.selector);
  });
}

test('the contents list lines up when the first section is a quote or a media group', async () => {
  const rules = await rulesOf(grouped('paper'));
  const margin = (selector) => find(rules, selector, 'margin-top', (r) => /min-width: 1100px/.test(r.at)).decls['margin-top'];
  assert.equal(margin('.layout:has(.sections > .sec-group:first-child) .toc'), 'calc(24px + var(--band-y))');
  assert.equal(margin('.layout:has(.sections > .sec-full:first-child) .toc'), 'calc(24px + var(--band-y) * 1.6)');
});

for (const theme of ['dusk', 'press', 'poster']) {
  test(`${theme}: the print numeral reset wins over the screen numeral rules`, async () => {
    const rules = await rulesOf(spec(theme));
    const reset = find(rules, ':root[data-numeral] .sec-num::before', 'color', isPrint);
    assert.equal(reset.decls.color, 'var(--text-3)');
    assert.equal(reset.decls['-webkit-text-stroke'], '0');
    const screen = rules.filter((r) => !isPrint(r) && /\.sec-num::before$/.test(r.selector) && ('color' in r.decls || '-webkit-text-stroke' in r.decls));
    assert.ok(screen.length > 0);
    for (const r of screen) assert.ok(beats(reset, r), r.selector);
  });
}
