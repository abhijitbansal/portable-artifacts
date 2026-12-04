// from-chrome against a real CDP browser on loopback, in headless Chromium. One browser for the file; run with --test-concurrency=1.
// The stand-in for the person's Chrome is FULL Chromium in new headless (channel 'chromium'), never chrome-headless-shell: the command
// refuses while liveBrowsers() lists a headless-shell, so a shell would make it refuse itself. No real Chrome, profile or store is read.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startSites } from './fixtures/sites/server.mjs';
import { liveBrowsers } from '../scripts/lib/browser.mjs';
import { readSession, saveSession } from '../scripts/lib/session-store.mjs';
import { CHROME_NOT_OPEN, CHROME_PORT_UNREADABLE, NO_ANSWER, chromeUserDataDir } from '../scripts/lib/chrome-attach.mjs';

const COMMAND = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'scripts', 'session.mjs');
const SESSION_VALUE = 'fixture-session';

let sites;
let context;
let profile;
let data;
let env;
let port;
before(async () => {
  assert.deepEqual(liveBrowsers(), [], 'another headless browser is running: wait for it, never run two');
  profile = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-chrome-profile-'));
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-chrome-data-'));
  env = { ...process.env, CLAUDE_PLUGIN_DATA: data };
  sites = await startSites();
  context = await chromium.launchPersistentContext(profile, { channel: 'chromium', args: ['--remote-debugging-port=0', '--host-resolver-rules=MAP *.test 127.0.0.1'] });
  port = Number(fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]);
});
after(async () => {
  await context?.close();
  await sites?.close();
  for (const dir of [profile, data]) if (dir) fs.rmSync(dir, { recursive: true, force: true });
});

// Asynchronous on purpose: the fixture site runs in this process, and a blocked event loop would never answer the command's page.
const run = (args, extraEnv = {}) => new Promise((resolve) => {
  const child = spawn('node', [COMMAND, ...args], { env: { ...env, ...extraEnv }, cwd: os.tmpdir() });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.on('close', (status) => resolve({ status, stdout, stderr }));
});

test('from-chrome copies the sign-in of the listed origin, leaves other sites out, and leaves the browser and its tabs alone', async () => {
  sites.reset();
  const page = await context.newPage();
  await page.goto(`${sites.origin}/login/`);
  await page.fill('#user', 'maria');
  await page.fill('#pass', 'not-a-real-password');
  await Promise.all([page.waitForURL('**/login/home'), page.click('button[type=submit]')]);
  await page.evaluate(() => localStorage.setItem('theme', 'dark'));
  const second = await context.newPage();
  await second.goto(`${sites.origin}/plain/`);
  await context.addCookies([{ name: 'sid', value: 'other-secret', domain: 'other.test', path: '/' }]);
  const tabsBefore = context.pages().length;

  const r = await run(['from-chrome', `${sites.origin}/login/`, '--name', 't', '--endpoint', String(port)]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^saved session "t": [1-9]\d* cookies/m);
  assert.match(r.stdout, /turn Remote debugging off again at chrome:\/\/inspect\/#remote-debugging/);
  assert.ok(!r.stdout.includes(SESSION_VALUE) && !r.stderr.includes(SESSION_VALUE), 'no cookie value printed');
  for (const text of [r.stdout, r.stderr]) assert.ok(!text.includes('theme') && !text.includes('other-secret') && !text.includes(SESSION_VALUE), 'no session content on either stream');

  const state = readSession('t', [sites.origin], env);
  assert.ok(state.cookies.some((c) => c.name === 'sid' && c.value === SESSION_VALUE), 'the sign-in cookie');
  assert.ok(!JSON.stringify(state).includes('other-secret') && !state.cookies.some((c) => c.domain.includes('other.test')), 'no cookie of another site');
  assert.ok(state.origins.some((o) => o.origin === sites.origin && o.localStorage.some((e) => e.name === 'theme')), 'localStorage of the origin');

  assert.equal(context.pages().length, tabsBefore, 'its own tab is closed and no other tab was');
  assert.ok(context.pages().some((p) => p.url() === `${sites.origin}/plain/`), 'the /plain/ tab is still open');
  assert.equal(await second.evaluate(() => 1 + 1), 2, 'the browser still answers');
  await page.close();
  await second.close();
});

/** Put one localStorage entry on `origin` through a tab of the person's browser, then close the tab: no tab stays open on that origin. */
async function seedStorage(origin, pathname, name, value) {
  const tab = await context.newPage();
  await tab.goto(`${origin}${pathname}`);
  await tab.evaluate(([n, v]) => localStorage.setItem(n, v), [name, value]);
  await tab.close();
}

/** Run from-chrome and count the tabs that opened in the browser while it ran. */
async function runCountingTabs(args) {
  const opened = [];
  const onPage = (p) => opened.push(p);
  context.on('page', onPage);
  const tabsBefore = context.pages().length;
  const r = await run(args);
  await new Promise((resolve) => setTimeout(resolve, 300)); // a late page event
  context.off('page', onPage);
  return { ...r, opened: opened.length, tabsBefore, tabsAfter: context.pages().length };
}

const namesOf = (state, origin) => (state.origins.find((o) => o.origin === origin)?.localStorage ?? []).map((e) => e.name).sort();

test('from-chrome with the session saves after the check visit', async () => {
  sites.reset();
  await context.clearCookies();
  const page = await context.newPage();
  await page.goto(`${sites.origin}/login/`);
  await page.fill('#user', 'maria');
  await page.fill('#pass', 'not-a-real-password');
  await Promise.all([page.waitForURL('**/login/home'), page.click('button[type=submit]')]);
  const r = await run(['from-chrome', `${sites.origin}/account/home`, '--name', 'checked', '--endpoint', String(port)]);
  await page.close();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^saved session "checked": [1-9]\d* cookies/m);
  assert.doesNotMatch(r.stdout, /could not confirm/);
  assert.equal(sites.requests().filter((q) => q.path === '/account/home').length, 1, 'the check visit opened the start page once, and the Chrome tab did not');
  assert.ok(readSession('checked', [sites.origin], env).cookies.some((c) => c.value === SESSION_VALUE));
  await context.clearCookies();
});

test('from-chrome with only a stray cookie (no session) refuses: the start page asks for a sign-in', async () => {
  sites.reset();
  await context.clearCookies();
  await context.addCookies([{ name: 'analytics', value: 'a1', domain: '127.0.0.1', path: '/' }]);
  const r = await run(['from-chrome', `${sites.origin}/account/home`, '--name', 'stray', '--endpoint', String(port)]);
  await context.clearCookies();
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, /not signed in to .* in Chrome\? .*nothing saved/);
  assert.doesNotMatch(r.stdout, /saved session/);
  assert.throws(() => readSession('stray', [sites.origin], env), /no saved session/);
});

test('from-chrome saves the storage of every listed origin although no tab of the person is on it: the Chrome tab sends nothing', async () => {
  await seedStorage(sites.origin, '/plain/', 'tokenA', 'secret-a');
  await seedStorage(sites.otherOrigin, '/foreign/', 'tokenB', 'secret-b');
  sites.reset();
  const r = await runCountingTabs(['from-chrome', `${sites.origin}/plain/`, '--name', 'two', '--origin', sites.origin, '--origin', sites.otherOrigin, '--endpoint', String(port)]);
  assert.equal(r.status, 0, r.stderr);
  const state = readSession('two', [sites.origin, sites.otherOrigin], env);
  assert.ok(namesOf(state, sites.origin).includes('tokenA'), 'storage of the first origin'); // the profile may hold more on it (the first test's theme)
  assert.deepEqual(namesOf(state, sites.otherOrigin), ['tokenB'], 'storage of the second origin');
  assert.equal(r.opened, 1, 'its own tab and no second one');
  assert.equal(r.tabsAfter, r.tabsBefore, 'and it is closed');
  // The only request is the check visit of the start page, from the bundled browser: the Chrome tab sent none, and nothing of the second origin.
  const seen = sites.requests();
  assert.ok(seen.every((q) => q.server !== 'other' && q.path !== '/foreign/'), `no request to the other origin: ${JSON.stringify(seen)}`);
  assert.equal(seen.filter((q) => q.path === '/plain/').length, 1, '/plain/ was requested once: by the check visit, not by the Chrome tab');
  for (const text of [r.stdout, r.stderr]) assert.ok(!/secret-a|secret-b|tokenA|tokenB/.test(text), 'no storage printed');
});

test('from-chrome refuses when the start page goes to another origin (an SSO bounce), and the Chrome tab never asks the site', async () => {
  await seedStorage(sites.origin, '/plain/', 'tokenA', 'secret-a');
  sites.reset();
  const r = await runCountingTabs(['from-chrome', `${sites.origin}/scout/bounce`, '--name', 'hop', '--endpoint', String(port)]);
  assert.equal(r.status, 1, r.stdout);
  assert.ok(r.stderr.includes(`the start page went to ${sites.otherOrigin}`), r.stderr);
  assert.ok(r.stderr.includes('nothing saved'), r.stderr);
  assert.equal(r.opened, 1);
  // The check visit's own browser follows the server's redirect once (a server redirect goes out before the guard can refuse it, see visit.mjs);
  // the Chrome tab answers every request itself, so a second request of either kind would be the tab's.
  const seen = sites.requests();
  assert.equal(seen.filter((q) => q.path === '/scout/bounce').length, 1, 'the start page was asked for once, by the check visit');
  assert.ok(seen.filter((q) => q.path === '/foreign/').length <= 1, 'the redirect was followed at most once');
  assert.throws(() => readSession('hop', [sites.origin], env), /no saved session/);
});

test('from-chrome on a page with a cross-origin frame opens no second tab and reads nothing of the frame\'s origin', async () => {
  const frameOrigin = `http://localhost:${new URL(sites.origin).port}`; // localhost and 127.0.0.1 are different origins
  await seedStorage(frameOrigin, '/plain/', 'third', 'third-party-secret');
  await seedStorage(sites.origin, '/plain/', 'tokenA', 'secret-a');
  const user = await context.newPage();
  await user.goto(`${sites.origin}/oop/`);
  await user.waitForSelector('#far', { state: 'attached' });
  await new Promise((resolve) => setTimeout(resolve, 500)); // the frame loads
  sites.reset();
  const r = await runCountingTabs(['from-chrome', `${sites.origin}/oop/`, '--name', 'framed', '--endpoint', String(port)]);
  await user.close();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.opened, 1, 'only its own tab, not one for the frame\'s origin');
  // The check visit loads the page and its frame once each; the Chrome tab answers everything itself, so a second request would be the tab's.
  const seen = sites.requests();
  for (const asked of ['/oop/', '/oop/inner']) assert.equal(seen.filter((q) => q.path === asked).length, 1, `${asked} was requested once, by the check visit`);
  const state = readSession('framed', [sites.origin], env);
  assert.ok(namesOf(state, sites.origin).includes('tokenA'));
  assert.ok(!JSON.stringify(state).includes('third-party-secret'));
});

test('from-chrome picks cookies by domain: a .parent cookie and a non-root Path cookie are saved for a subdomain demo, a host-only parent cookie is not', async () => {
  const demo = `http://app.parent.test:${new URL(sites.origin).port}`; // *.test is mapped to loopback by the browser's resolver rules
  await context.clearCookies();
  await context.addCookies([
    { name: 'hostonly', value: 'parent-secret', url: 'http://parent.test/' },
    { name: 'wide', value: 'domain-secret', domain: '.parent.test', path: '/' },
    { name: 'admin', value: 'admin-secret', domain: 'app.parent.test', path: '/admin' },
    { name: 'elsewhere', value: 'other-secret', domain: 'other.test', path: '/' },
  ]);
  const r = await run(['from-chrome', `${demo}/plain/`, '--name', 'sub', '--endpoint', String(port)]);
  assert.equal(r.status, 0, r.stderr);
  const names = readSession('sub', [demo], env).cookies.map((c) => c.name).sort();
  assert.deepEqual(names, ['admin', 'wide']);
  for (const text of [r.stdout, r.stderr]) assert.ok(!/parent-secret|domain-secret|admin-secret|other-secret/.test(text), 'no cookie value printed');
  await context.clearCookies();
});

test('from-chrome with no sign-in in Chrome saves nothing, exits 1, says to sign in there, and leaves a saved session of that name alone', async () => {
  const blank = `http://blank.test:${new URL(sites.origin).port}`; // no cookie and no storage of this origin in the profile
  saveSession('kept', { origins: [blank], state: { cookies: [{ name: 'sid', value: 'earlier', domain: 'blank.test', path: '/' }], origins: [] } }, env);
  await context.clearCookies(); // the one browser of the file, signed out
  const r = await run(['from-chrome', `${blank}/plain/`, '--name', 'kept', '--endpoint', String(port)]);
  assert.equal(r.status, 1, r.stdout);
  assert.doesNotMatch(r.stdout, /saved session/);
  assert.match(r.stderr, new RegExp(`not signed in to ${blank.replace(/[\\.:/]/g, '\\$&')} in Chrome\\? sign in there, then run this again; nothing saved`));
  assert.ok(readSession('kept', [blank], env).cookies.some((c) => c.value === 'earlier'), 'the earlier session is still there');
});

test('from-chrome with storage and no cookie saves it, exits 0, and does not say "not signed in"', async () => {
  const token = `http://token.test:${new URL(sites.origin).port}`;
  await seedStorage(token, '/plain/', 'jwt', 'token-secret');
  await context.clearCookies();
  const r = await run(['from-chrome', `${token}/plain/`, '--name', 'token', '--endpoint', String(port)]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^saved session "token": 0 cookies/m);
  assert.match(r.stdout, /^saved, but could not confirm the sign-in: did not load/m);
  assert.doesNotMatch(r.stdout + r.stderr, /not signed in/);
  assert.deepEqual(namesOf(readSession('token', [token], env), token), ['jwt']);
});

test('from-chrome refuses while a headless browser is running, before it asks Chrome anything', async () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-chrome-bin-'));
  try {
    const fake = path.join(bin, 'pgrep');
    fs.writeFileSync(fake, '#!/bin/sh\necho "4242 chrome-headless-shell --headless"\n', { mode: 0o755 });
    const r = await run(['from-chrome', `${sites.origin}/login/`, '--name', 'busy', '--endpoint', String(port)], { PATH: `${bin}${path.delimiter}${process.env.PATH}` });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /a headless browser is running.*nothing saved/);
    assert.ok(!r.stdout.includes('Chrome will ask'), 'refused before the Allow prompt');
    assert.throws(() => readSession('busy', [sites.origin], env), /no saved session/);
  } finally {
    fs.rmSync(bin, { recursive: true, force: true });
  }
});

test('from-chrome without an endpoint prints the Chrome-not-open text and exits 1', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-chrome-home-'));
  try {
    const r = await run(['from-chrome', `${sites.origin}/login/`, '--name', 'none'], { HOME: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local') });
    assert.equal(r.status, 1);
    assert.ok(r.stdout.includes(CHROME_NOT_OPEN), r.stdout);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('from-chrome with a DevToolsActivePort it may not read prints the unreadable text, not the Chrome-not-open text, and exits 1', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'make-demo-chrome-home-'));
  const portFile = path.join(chromeUserDataDir({ homedir: home }), 'DevToolsActivePort');
  fs.mkdirSync(path.dirname(portFile), { recursive: true });
  fs.writeFileSync(portFile, '9222\n/devtools/browser/abc\n');
  fs.chmodSync(portFile, 0o000);
  try {
    const r = await run(['from-chrome', `${sites.origin}/login/`, '--name', 'unreadable'], { HOME: home });
    assert.equal(r.status, 1, r.stderr);
    assert.ok(r.stdout.includes(CHROME_PORT_UNREADABLE), r.stdout);
    assert.ok(!r.stdout.includes(CHROME_NOT_OPEN), r.stdout);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('from-chrome against a port nothing listens on (a stale DevToolsActivePort) prints the Chrome-not-open text and exits 1', async () => {
  const r = await run(['from-chrome', `${sites.origin}/login/`, '--name', 'refused', '--endpoint', 'ws://127.0.0.1:1/devtools/browser/none']);
  assert.equal(r.status, 1);
  assert.ok(r.stdout.includes(CHROME_NOT_OPEN), r.stdout);
  assert.ok(!r.stderr.includes(NO_ANSWER), 'no Allow-dialog hint when nothing is listening');
  assert.throws(() => readSession('refused', [sites.origin], env), /no saved session/);
});

test('from-chrome against a browser that answers and hangs up saves nothing, exits 1, and says where to look for the dialog', async () => {
  const server = net.createServer((socket) => socket.destroy());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const r = await run(['from-chrome', `${sites.origin}/login/`, '--name', 'hangup', '--endpoint', `ws://127.0.0.1:${server.address().port}/devtools/browser/x`]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Chrome did not allow the connection; nothing saved/);
    assert.ok(r.stderr.includes(NO_ANSWER), r.stderr);
    assert.throws(() => readSession('hangup', [sites.origin], env), /no saved session/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('from-chrome with DEBUG=pw:protocol in the environment still prints no cookie value on either stream', async () => {
  sites.reset();
  const page = await context.newPage();
  await page.goto(`${sites.origin}/login/`);
  await page.fill('#user', 'maria');
  await page.fill('#pass', 'not-a-real-password');
  await Promise.all([page.waitForURL('**/login/home'), page.click('button[type=submit]')]);
  await context.addCookies([{ name: 'sid', value: 'other-secret', domain: 'other.test', path: '/' }]);
  const r = await run(['from-chrome', `${sites.origin}/login/`, '--name', 'debugged', '--endpoint', String(port)], { DEBUG: 'pw:protocol,pw:api' });
  await page.close();
  assert.equal(r.status, 0, r.stderr);
  for (const text of [r.stdout, r.stderr]) assert.ok(!text.includes(SESSION_VALUE) && !text.includes('other-secret'), 'a protocol log would hold the whole profile\'s cookies');
});

test('from-chrome refuses an endpoint that is not on this computer, with exit 2', async () => {
  const r = await run(['from-chrome', `${sites.origin}/login/`, '--name', 'far', '--endpoint', 'ws://example.test:9222/devtools/browser/x']);
  assert.equal(r.status, 2);
});
