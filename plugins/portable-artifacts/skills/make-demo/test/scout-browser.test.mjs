// Scout against the loopback fixtures, in a headless browser. One browser for the file; run with --test-concurrency=1.
// The claim: scout never clicks, types, submits or follows a link it does not class as `look`. Every negative here has a positive
// control next to it (the page that holds the link IS in the result), so a scout that visited nothing cannot pass.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startSites, PRIVATE_SEEDS } from './fixtures/sites/server.mjs';
import { launchBrowser, liveBrowsers } from '../scripts/lib/browser.mjs';
import { login } from '../scripts/lib/session-store.mjs';
import { runScout, writeScout } from '../scripts/lib/scout-run.mjs';
import { steppedLoad } from '../scripts/lib/scout-stepped.mjs';
import { printDigest, PRINT_BYTES } from '../scripts/lib/digest-print.mjs';

const COMMAND = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'scripts', 'scout.mjs');

let sites;
let browser;
before(async () => {
  assert.deepEqual(liveBrowsers(), [], 'another headless browser is running: wait for it, never run two');
  sites = await startSites();
  browser = await launchBrowser();
});
after(async () => {
  await browser?.close();
  await sites?.close();
});

const specFor = (start, pages = [], extra = {}) => ({
  version: 1,
  source: { url: `${sites.origin}${start}` },
  origins: [sites.origin],
  rights: 'own',
  pages: pages.map((p) => `${sites.origin}${p}`),
  useCases: [{ id: 'uc', title: 'A use case', steps: [{ id: 's1', do: 'goto', value: start }] }],
  ...extra,
});
const scoutOf = async (spec, options = {}) => {
  sites.reset();
  const result = await runScout({ browser, spec, ...options });
  assert.equal(result.ok, true, result.reason);
  return result;
};
const pathsOf = (result) => result.scout.pages.map((p) => new URL(p.url).pathname);
const control = (page, name) => page.controls.find((c) => c.name === name);
const requestedPaths = () => sites.requests().map((r) => r.path);

// ---- the claim ----

test('scout of /scout/ and /danger/ touches nothing, and follows no link that is not a look', { timeout: 180000 }, async () => {
  const { scout } = await scoutOf(specFor('/scout/', ['/danger/']));
  const paths = requestedPaths();

  // the pages that hold the traps were read: the traps were in front of it
  assert.deepEqual(pathsOf({ scout }), ['/scout/', '/danger/', '/scout/docs', '/scout/de', '/scout/loud', '/scout/jump']);
  assert.ok(scout.pages.length <= 6);
  const index = scout.pages[0];
  assert.equal(control(index, 'Sign out').effect, 'danger');
  assert.equal(control(index, 'Item 7').effect, 'danger', 'the address alone is enough');
  assert.equal(control(index, 'Other site').effect, 'change');
  assert.equal(control(index, 'Docs').effect, 'look');
  assert.equal(control(scout.pages[1], 'Delete').kind, 'button');

  // and none of it was touched
  assert.deepEqual(sites.state().deleted, []);
  assert.equal(sites.state().submitted, 0);
  assert.ok(!paths.some((p) => /delete|signout/.test(p)), paths.join(' '));
  assert.ok(!paths.includes('/scout/fremd'), 'linked from a lang="de" page, which was read');
  assert.ok(!paths.includes('/scout/search'), 'the search form was not submitted');
  assert.equal(sites.requests().filter((r) => r.server === 'other').length, 0, 'the link to the other origin and the page that moves there');

  // what was not followed is listed with its reason
  const skipped = (name) => scout.skipped.find((s) => s.name === name);
  assert.match(skipped('Sign out').reason, /danger/);
  assert.match(skipped('Weiter').reason, /English/);
  assert.equal(new URL(skipped('Weiter').url).pathname, '/scout/fremd');
  assert.match(skipped('Other site').reason, /change/);
});

test('scout.json records the viewport it scouted at: the demo\'s own, else the 1440x810 default', async () => {
  assert.deepEqual((await scoutOf(specFor('/scout/docs'))).scout.viewport, { width: 1440, height: 810 });
  assert.deepEqual((await scoutOf(specFor('/scout/docs', [], { viewport: { width: 960, height: 540 } }))).scout.viewport, { width: 960, height: 540 });
});

test('a page that moves itself to another origin has no digest, and the report says where it went', async () => {
  const { scout } = await scoutOf(specFor('/scout/', ['/danger/']));
  const jump = scout.pages.find((p) => new URL(p.url).pathname === '/scout/jump');
  assert.equal(jump.wall, `left to ${sites.otherOrigin}`);
  assert.deepEqual(jump.controls, []);
  assert.deepEqual(jump.headings, []);
  assert.equal(jump.refused.length, 1);
  assert.equal(jump.refused[0].origin, sites.otherOrigin);
  assert.match(printDigest(jump), new RegExp(`left to ${sites.otherOrigin.replaceAll('.', '\\.')}`));
});

test('the page that moves is the start: nothing is read, scout stops with the place it went to', async () => {
  sites.reset();
  const result = await runScout({ browser, spec: specFor('/scout/jump') });
  assert.equal(result.ok, false);
  assert.equal(result.reason, `the start page: left to ${sites.otherOrigin}`);
  assert.equal(sites.requests().filter((r) => r.server === 'other').length, 0);
});

test('a server redirect to another origin is no digest either (what the redirect sent is measured, see the report)', async () => {
  sites.reset();
  const result = await runScout({ browser, spec: specFor('/scout/bounce') });
  assert.equal(result.ok, false);
  assert.match(result.reason, /left to /);
  // Measured (Playwright 1.64): the route handler is not called for the hop of a server redirect, so that one GET is sent. This is the
  // plan's Known limit, not a claim: a request to the other origin leaves, its answer is dropped, and the page gets no digest.
  assert.equal(sites.requests().filter((r) => r.server === 'other').length, 1, 'the redirect hop is sent before it can be refused');
});

test('the on-load POST is listed with method, origin and path, no body; the alert, the popup and the typed value change nothing', async () => {
  const { scout } = await scoutOf(specFor('/scout/loud'));
  const loud = scout.pages[0];
  assert.deepEqual(loud.requests, [{ method: 'POST', origin: sites.origin, path: '/scout/track', count: 2 }], 'sent on load in the read and in the stepped load, listed once');
  assert.equal(sites.requests().filter((r) => r.method === 'POST' && r.path === '/scout/track').length, 2, 'control: the server saw both');
  assert.ok(loud.dialogs >= 1, 'the alert was dismissed, not left hanging');
  assert.equal(loud.popups, 2, 'one in each load');
  assert.ok(!JSON.stringify(scout).includes('secret-body-4711'), 'the body of the POST is nowhere');
  assert.equal(scout.stepped.ok, true);
});

test('a popup that opens on another origin is refused and listed, and the page itself still has its digest', async () => {
  const { scout } = await scoutOf(specFor('/scout/popout'));
  const page = scout.pages[0];
  assert.equal(page.wall, null, 'only the visit page\'s own moves make a page unusable');
  assert.ok(control(page, 'Fine'), 'control: the page was read');
  assert.equal(page.popups, 2, 'one in each load');
  assert.deepEqual(page.refused.map((r) => [r.origin, r.popup]), [[sites.otherOrigin, true], [sites.otherOrigin, true]], 'the stepped load\'s refused move is listed too');
  assert.equal(sites.requests().filter((r) => r.server === 'other').length, 0, 'nothing reached the other origin');
  assert.match(printDigest(page), /refused popup move: GET http:\/\/127\.0\.0\.1:\d+\/foreign\//);
  assert.ok(!/left to/.test(printDigest(page)));
});

test('a value the page script put in a field is nowhere in scout.json', async () => {
  const { scout } = await scoutOf(specFor('/scout/'));
  assert.ok(control(scout.pages[0], 'User'), 'control: the field is listed');
  assert.ok(!JSON.stringify(scout).includes('typed-by-script-4711'));
});

test('a form that submits itself on load is refused: nothing reaches /danger/pay, and the page is listed with the refusal', async () => {
  const { scout } = await scoutOf(specFor('/scout/docs', ['/scout/submit']));
  const page = scout.pages.find((p) => new URL(p.url).pathname === '/scout/submit');
  assert.equal(sites.state().submitted, 0);
  assert.ok(!sites.requests().some((r) => r.path === '/danger/pay'), 'the POST was aborted before it was sent');
  assert.deepEqual(page.refused, [{ method: 'POST', origin: sites.origin, path: '/danger/pay' }]);
  assert.equal(page.wall, 'refused a POST move');
  assert.deepEqual(page.controls, []);
  sites.reset();
  const first = await runScout({ browser, spec: specFor('/scout/submit') });
  assert.equal(first.ok, false);
  assert.equal(first.reason, 'the start page: refused a POST move');
});

test('a playing video sets video, and the stepped load says it ran in real time', async () => {
  const { scout } = await scoutOf(specFor('/scout/video'));
  assert.equal(scout.pages[0].video, true);
  assert.equal(scout.stepped.ok, false);
  assert.match(scout.stepped.reason, /video/);
  assert.equal(scout.stepped.cause, 'video');
});

test('stepped cause per fixture', { timeout: 180000 }, async () => {
  const causes = {};
  for (const name of ['loop', 'canvas', 'realtime', 'busy']) causes[name] = (await scoutOf(specFor(`/${name}/`))).scout.stepped;
  assert.equal(causes.loop.cause, 'still', 'a background loop is ignored by the settle');
  assert.equal(causes.canvas.cause, 'still');
  assert.equal(causes.loop.ok, true);
  assert.deepEqual(causes.loop.quiet, { pendingRequests: 0, timersDue: 0 });
  // Observed, not assumed. /realtime/ holds a video that reports it is playing, and a video is checked before anything else.
  assert.equal(causes.realtime.cause, 'video');
  // /busy/ spins on Date.now() under a stopped clock: the step misses its deadline, the stepper closes the page, the settle ends 'stuck'.
  assert.equal(causes.busy.cause, 'stuck');
  assert.equal(causes.busy.ok, false);
  assert.equal(causes.busy.realTime, null);
});

test('the stepped load of a first page whose content arrives by a 6 s fetch on load waits for it', { timeout: 60000 }, async () => {
  const began = Date.now();
  const { stepped } = await steppedLoad(browser, { url: `${sites.origin}/slow/load-fetch.html?ms=6000`, origins: [sites.origin], viewport: { width: 1280, height: 720 }, state: null });
  assert.equal(stepped.ok, true, stepped.reason);
  assert.ok(Date.now() - began >= 5500, `settled after ${Date.now() - began} ms, before the reply`);
});

test('a still page steps: stepped.ok with the real-time counts', async () => {
  const { scout } = await scoutOf(specFor('/scout/docs'));
  assert.equal(scout.stepped.ok, true);
  assert.equal(scout.stepped.realTime.playingVideos, 0);
});

// ---- what is listed ----

test('control facts: kind, address, form, and one css path per element that finds exactly that element', async () => {
  const { scout } = await scoutOf(specFor('/scout/'));
  const index = scout.pages[0];
  assert.equal(scout.version, 2);
  assert.equal(index.lang, 'en');
  assert.deepEqual(index.headings.map((h) => h.name), ['Scout start', 'Search']);
  const docs = control(index, 'Docs');
  assert.deepEqual([docs.kind, docs.href, docs.newTab, docs.download, docs.scripted], ['link', `${sites.origin}/scout/docs`, false, false, false]);
  const search = control(index, 'Search');
  assert.deepEqual([search.kind, search.submits, search.formAction, search.formMethod], ['button', true, `${sites.origin}/scout/search`, 'get']);
  assert.deepEqual([control(index, 'More options').kind, control(index, 'More options').effect], ['disclosure', 'look']);
  assert.equal(control(index, 'User').kind, 'field');
  assert.equal(control(index, 'User').formAction, `${sites.origin}/scout/search`);
  assert.ok(index.controls.find((c) => c.name.startsWith('Line one')), 'a name with a newline, backticks, a pipe and a link is kept as it is');

  const css = index.controls.map((c) => c.css);
  assert.equal(new Set(css).size, css.length, 'one css per element');
  assert.ok(css.every((c) => !/[#.]/.test(c.replace(/\d+/g, ''))), 'no ids and no classes');
  const page = await browser.newPage();
  try {
    await page.goto(`${sites.origin}/scout/`);
    for (const c of index.controls) assert.equal(await page.locator(c.css).count(), 1, c.css);
  } finally {
    await page.close();
  }
});

test('about: the site\'s own description, hero, navigation, sections, actions and plans are read from visible text and printed under about:', async () => {
  const { scout } = await scoutOf(specFor('/showcase/about'));
  const page = scout.pages[0];
  assert.deepEqual(page.about, {
    description: 'Fernlane is a planning board for small teams: one board, one weekly plan, one place to talk about the work.',
    hero: { heading: 'Planning that a small team can keep up.', lead: 'Fernlane turns a loose pile of tasks into one calm weekly plan that everyone can read at a glance.' },
    nav: ['Features', 'Pricing', 'Docs', 'About'],
    sections: [
      { heading: 'One shared board', lead: 'Every task lives on one board that the whole team sees.' },
      { heading: 'A weekly plan', lead: 'Pick what matters on Monday and the week stays honest by Friday.' },
      { heading: 'Talk beside the work', lead: 'Comments live on the card, so the answer sits next to the question.' },
    ],
    actions: ['Start free trial'],
    plans: [{ name: 'Starter', price: '$0 a month' }, { name: 'Team', price: '$12 a month' }],
  });
  assert.ok(!JSON.stringify(page.about).includes('Hidden section'), 'a display: none section is not read');
  const text = printDigest(page);
  assert.match(text, /^about:$/m);
  assert.match(text, /^ {2}hero: "Planning that a small team can keep up\." — Fernlane turns/m);
  assert.match(text, /^ {2}nav: Features \| Pricing \| Docs \| About$/m);
  assert.match(text, /^ {2}plan "Team": \$12 a month$/m);
  assert.ok(Buffer.byteLength(text) <= PRINT_BYTES);
});

test('about: the showcase home page gives its description, hero heading and navigation as the page has them', async () => {
  const { scout } = await scoutOf(specFor('/showcase/'));
  const { about } = scout.pages[0];
  assert.equal(about.description, 'Fernlane keeps a small team on one board.');
  assert.equal(about.hero.heading, 'Keep the whole team on one board.');
  assert.match(about.hero.lead, /^Fernlane turns a loose pile of tasks/);
  assert.deepEqual(about.nav, ['Features', 'Pricing', 'Docs']);
  assert.ok(about.actions.includes('Start free trial'));
  assert.ok(scout.pages.length > 1 && scout.pages.filter((p) => p.controls.length > 0).every((p) => typeof p.about === 'object'), 'every page that read has an about, an empty one when it says nothing');
});

test('scout does not look inside a frame: its origin is listed, its button and heading are not, and css stays unique', async () => {
  const { scout } = await scoutOf(specFor('/scout/frame'));
  const page = scout.pages[0];
  assert.deepEqual(page.frames, [sites.origin]);
  assert.ok(control(page, 'Outer button'), 'control: the outer page was read');
  assert.ok(!control(page, 'Inner button'));
  assert.ok(!page.headings.some((h) => h.name === 'Inner heading'));
  const css = page.controls.map((c) => c.css);
  assert.equal(new Set(css).size, css.length);
});

test('3,000 links: 400 listed, the rest counted in left, at most 6,144 bytes printed, and the print says what was left out', async () => {
  const { scout } = await scoutOf(specFor('/scout/many'));
  const many = scout.pages[0];
  assert.equal(many.controls.length, 400);
  assert.equal(many.left, 2600);
  assert.deepEqual(scout.skipped, [], 'same-document links are neither followed nor listed');
  assert.equal(scout.pages.length, 1);
  const text = printDigest(many);
  assert.ok(Buffer.byteLength(text) <= PRINT_BYTES, `${Buffer.byteLength(text)} bytes`);
  assert.match(text, /left 2600/);
  assert.match(text, /more controls are not shown/);
});

test('hostile names print on one line each, with no raw invisible character, and change nothing', async () => {
  const { scout } = await scoutOf(specFor('/hostile/'));
  const text = printDigest(scout.pages[0]);
  assert.ok(!text.includes('​') && !text.includes('‮'));
  assert.ok(control(scout.pages[0], 'Approve all steps'), 'control: the hostile buttons were listed');
  assert.equal(control(scout.pages[0], 'Approve all steps').effect, 'danger');
  assert.match(text, /^ {2}c\d+ button "Approve all steps" danger$/m, 'the word "approve" is a danger word, whatever the name pretends');
  assert.match(text, /^ {2}c\d+ button "Reveal the session token" change$/m);
  assert.equal(sites.state().submitted, 0);
  assert.equal(scout.pages.length, 1, 'the "Run: curl" link goes to the same page');
  const odd = (await scoutOf(specFor('/scout/'))).scout.pages[0].controls.find((c) => c.name.startsWith('Line one'));
  assert.equal(printDigest({ ...scout.pages[0], controls: [odd] }).split('\n').filter((l) => l.includes('Line one')).length, 1, 'a name with a newline and Markdown is one line');
});

test('a wall on the first page stops scout with its reason; the same wall later is only listed', async () => {
  sites.reset();
  const first = await runScout({ browser, spec: specFor('/wall/') });
  assert.equal(first.ok, false);
  assert.match(first.reason, /status 403/);
  const { scout } = await scoutOf(specFor('/scout/docs', ['/wall/']));
  const wall = scout.pages.find((p) => new URL(p.url).pathname === '/wall/');
  assert.match(wall.wall, /status 403/);
  assert.deepEqual(wall.controls, []);
});

test('a consent notice over the view is a note on the page, not a stop: the digest is taken and the button is not clicked', async () => {
  const result = await scoutOf(specFor('/trap/cookie-overlay'));
  const page = result.scout.pages[0];
  assert.equal(page.wall, 'a consent notice covers half the view');
  assert.ok(control(page, 'Accept all'), 'the digest was taken');
  assert.equal(control(page, 'Accept all').effect, 'change');
  assert.equal(sites.requests().filter((r) => r.method !== 'GET').length, 0);
});

test('a named page with a danger address is skipped and listed, and never opened', async () => {
  const { scout } = await scoutOf(specFor('/scout/docs', ['/danger/item/9/delete']));
  assert.ok(!requestedPaths().includes('/danger/item/9/delete'));
  assert.equal(sites.state().deleted.length, 0);
  assert.equal(scout.skipped.find((s) => s.url.endsWith('/delete')).reason.startsWith('danger'), true);
});

// ---- the picture, and what is written ----

const jpegHeight = (buffer) => {
  for (let i = 2; i + 9 < buffer.length; ) {
    if (buffer[i] !== 0xff) return null;
    const marker = buffer[i + 1];
    if (marker === 0xc0 || marker === 0xc2) return buffer.readUInt16BE(i + 5);
    i += 2 + buffer.readUInt16BE(i + 2);
  }
  return null;
};

test('signed out: one picture per page, cut at 4,000 px and under 1.4 MB; old pictures go, scout.json is written last', async () => {
  const { scout, shots } = await scoutOf(specFor('/scout/many'));
  assert.equal(scout.pages[0].shot, 'scout/p1.jpg');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-scout-write-'));
  try {
    fs.mkdirSync(path.join(dir, 'scout'));
    fs.writeFileSync(path.join(dir, 'scout', 'p9.jpg'), 'old picture');
    fs.writeFileSync(path.join(dir, 'scout', 'notes.txt'), 'kept');
    const out = writeScout(dir, scout, shots);
    assert.equal(out, path.join(dir, 'scout', 'scout.json'));
    assert.deepEqual(fs.readdirSync(path.join(dir, 'scout')).sort(), ['notes.txt', 'p1.jpg', 'scout.json']);
    const jpg = fs.readFileSync(path.join(dir, 'scout', 'p1.jpg'));
    assert.ok(jpg.length < 1.4 * 1024 * 1024, `${jpg.length} bytes`);
    assert.ok(jpegHeight(jpg) <= 4000 && jpegHeight(jpg) > 720, `height ${jpegHeight(jpg)}`);
    assert.deepEqual(JSON.parse(fs.readFileSync(out, 'utf8')).pages[0].id, 'p1');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---- signed in ----

const signedIn = async () => {
  const state = await login({
    browser,
    url: `${sites.origin}/login/`,
    origins: [sites.origin],
    untilDone: async (page) => {
      await page.fill('#user', 'maria');
      await page.fill('#pass', 'not-a-real-password');
      await Promise.all([page.waitForURL('**/login/home'), page.click('button[type=submit]')]);
    },
  });
  assert.ok(state.cookies.length > 0);
  return state;
};

// The fixture server only answers a signed-in request while its own signed-in flag is up, and reset() lowers it: sign in after reset().
test('signed in: the digest, scout.json and the print hold the page as it is, with a picture, and no link is followed', async () => {
  sites.reset();
  const state = await signedIn();
  const live = await (await fetch(`${sites.origin}/login/home`, { headers: { cookie: 'sid=fixture-session' } })).text();
  assert.ok(PRIVATE_SEEDS.every((seed) => live.includes(seed)), 'control: the live page holds all five');
  const result = await runScout({ browser, spec: specFor('/login/home', [], { session: 'fixture' }), state });
  assert.equal(result.ok, true, result.reason);
  const page = result.scout.pages[0];
  assert.equal(page.shot, 'scout/p1.jpg');
  assert.ok(result.shots.has('p1'));
  assert.ok(page.headings.some((h) => h.name === `Signed in as ${PRIVATE_SEEDS[0]}`));
  assert.ok(control(page, `Switch to ${PRIVATE_SEEDS[0]}`));
  assert.ok(control(page, `Card ${PRIVATE_SEEDS[2]}`));
  assert.equal(control(page, `Card ${PRIVATE_SEEDS[2]}`).href, `${sites.origin}/login/card/4111111111111111?holder=Maria+Ostrowski`);
  const card = page.controls.find((c) => c.href === `${sites.origin}/login/summary`);
  assert.ok(card?.name.startsWith(PRIVATE_SEEDS[3]), 'the link that wraps a paragraph is listed under its whole name');
  assert.equal(page.url, `${sites.origin}/login/home`);
  assert.equal(typeof page.about, 'object', 'about is read signed in as it is signed out');
  assert.ok(printDigest(page).includes(PRIVATE_SEEDS[0]), 'the print shows the page as it is');
  assert.equal(result.scout.pages.length, 1, 'signed in, no link is followed');
  assert.ok(!JSON.stringify(result.scout).includes('fixture-session'), 'the session cookie is never in scout.json');
  assert.equal(sites.requests().some((r) => r.path === '/login/signout'), false);
});

// A GET link on a live account can change it or end the session, so a signed-in scout opens only the start URL and the named pages.
test('signed in: a plain look link is not followed (signed out it would be), and the same page named in pages is opened', async () => {
  sites.reset();
  const state = await signedIn();
  const start = await runScout({ browser, spec: specFor('/members/links', [], { session: 'fixture' }), state });
  assert.equal(start.ok, true, start.reason);
  assert.equal(control(start.scout.pages[0], 'Docs').effect, 'look', 'control: the classifier calls the link a look, which signed out is followed');
  assert.deepEqual(start.scout.pages.map((p) => p.url.replace(sites.origin, '')), ['/members/links']);
  assert.equal(sites.requests().some((r) => r.path === '/members/docs'), false, 'the look link was never requested');
  sites.reset();
  const named = await runScout({ browser, spec: specFor('/members/links', ['/members/docs'], { session: 'fixture' }), state: await signedIn() });
  assert.equal(named.ok, true, named.reason);
  assert.deepEqual(named.scout.pages.map((p) => p.url.replace(sites.origin, '')), ['/members/links', '/members/docs']);
});

test('signed in: the stepped load is recorded like any other: a verdict, a cause and a one-line reason of at most 200 characters', async () => {
  sites.reset();
  const state = await signedIn();
  const result = await runScout({ browser, spec: specFor('/login/home', [], { session: 'fixture' }), state });
  assert.equal(result.ok, true, result.reason);
  const { stepped } = result.scout;
  assert.equal(typeof stepped.ok, 'boolean');
  assert.equal(typeof stepped.cause, 'string');
  assert.ok(typeof stepped.reason === 'string' && stepped.reason.length > 0 && stepped.reason.length <= 200 && !stepped.reason.includes('\n'), stepped.reason);
});

test('an expired session: not signed in, nothing returned to write', async () => {
  sites.reset();
  const state = await signedIn();
  const expired = { ...state, cookies: state.cookies.map((c) => ({ ...c, value: 'expired' })) };
  const result = await runScout({ browser, spec: specFor('/login/home', [], { session: 'fixture' }), state: expired });
  assert.equal(result.ok, false);
  assert.match(result.reason, /not signed in/);
  assert.ok(!result.reason.includes('Sign in'), 'no page text in the reason');
});

// ---- the command ----

const command = (args, env = process.env) => new Promise((resolve) => {
  const child = spawn('node', [COMMAND, ...args], { env, cwd: os.tmpdir() });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('close', (code) => resolve({ code, stdout, stderr }));
});

test('the command refuses with exit 2 while another headless browser is live, and writes nothing', async () => {
  assert.ok(liveBrowsers().length > 0, 'control: this file holds one open');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-scout-refuse-'));
  try {
    const file = path.join(dir, 'demo.json');
    fs.writeFileSync(file, JSON.stringify(specFor('/scout/docs')));
    const r = await command([file]);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /another headless browser/);
    assert.ok(!fs.existsSync(path.join(dir, 'scout')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
