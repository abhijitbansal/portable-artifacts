// from-chrome without a browser: the folder and endpoint lookup, and the import against a fake CDP connection.
// The real CDP browser is in chrome-attach-browser.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { UsageError } from '../shared/cli.mjs';
import { NothingSaved } from '../scripts/lib/session-store.mjs';
import {
  CHROME_NOT_OPEN, ALLOW_PROMPT, ChromeNotOpen, chromeUserDataDir, readActivePort, endpointOf, importFromChrome,
} from '../scripts/lib/chrome-attach.mjs';

const ORIGIN = 'https://app.example.test';
const cookie = (domain, value) => ({ name: 'sid', value, domain, path: '/', expires: -1, httpOnly: true, secure: false, sameSite: 'Lax' });

test('the fixed texts are the ones the spec gives', () => {
  assert.equal(CHROME_NOT_OPEN, 'Chrome is not open for this, or remote debugging is off: open chrome://inspect/#remote-debugging in Chrome 144 or later, turn it on, then run this again.');
  assert.equal(ALLOW_PROMPT, 'Chrome will ask to allow remote debugging: choose Allow.');
});

test('chromeUserDataDir gives the stable Chrome folder per platform, and null with no home', () => {
  assert.equal(chromeUserDataDir({ platform: 'darwin', env: {}, homedir: '/Users/m' }), path.join('/Users/m', 'Library', 'Application Support', 'Google', 'Chrome'));
  assert.equal(chromeUserDataDir({ platform: 'linux', env: {}, homedir: '/home/m' }), path.join('/home/m', '.config', 'google-chrome'));
  assert.equal(chromeUserDataDir({ platform: 'win32', env: { LOCALAPPDATA: 'C:\\Users\\m\\AppData\\Local' }, homedir: '' }), 'C:\\Users\\m\\AppData\\Local\\Google\\Chrome\\User Data');
  assert.equal(chromeUserDataDir({ platform: 'darwin', env: {}, homedir: '' }), null);
  assert.equal(chromeUserDataDir({ platform: 'win32', env: {}, homedir: '' }), null);
});

const fileOf = (text) => () => text;
const unreadable = () => { throw Object.assign(new Error('nope'), { code: 'ENOENT' }); };

test('readActivePort reads port and browser path, and gives null for anything else', () => {
  assert.deepEqual(readActivePort('/d', { readFile: fileOf('9222\n/devtools/browser/abc-1\n') }), { port: 9222, path: '/devtools/browser/abc-1' });
  assert.deepEqual(readActivePort('/d', { readFile: fileOf('9222\r\n/devtools/browser/abc-1') }), { port: 9222, path: '/devtools/browser/abc-1' });
  for (const bad of ['abc\n/devtools/browser/x\n', '0\n/devtools/browser/x\n', '70000\n/devtools/browser/x\n', '9222\n', '9222', '9222\n/json/version\n', '92x2\n/devtools/browser/x\n', '']) {
    assert.equal(readActivePort('/d', { readFile: fileOf(bad) }), null, JSON.stringify(bad));
  }
  assert.equal(readActivePort('/d', { readFile: unreadable }), null);
});

test('endpointOf: a number is a loopback http address, ws and http addresses are kept, else the file decides', () => {
  assert.equal(endpointOf({ endpoint: 9333 }), 'http://127.0.0.1:9333');
  assert.equal(endpointOf({ endpoint: '9333' }), 'http://127.0.0.1:9333');
  assert.equal(endpointOf({ endpoint: 'ws://127.0.0.1:9333/devtools/browser/x' }), 'ws://127.0.0.1:9333/devtools/browser/x');
  assert.equal(endpointOf({ endpoint: 'http://localhost:9333' }), 'http://localhost:9333');
  assert.equal(endpointOf({ dir: '/d', readFile: fileOf('9222\n/devtools/browser/abc\n') }), 'ws://127.0.0.1:9222/devtools/browser/abc');
  assert.equal(endpointOf({ dir: '/d', readFile: unreadable }), null);
  assert.equal(endpointOf({}), null);
});

test('endpointOf refuses an endpoint that is not on this computer or not a port or a ws/http address', () => {
  for (const bad of ['ws://example.test:9222/devtools/browser/x', 'http://192.168.1.5:9222', 'file:///etc/passwd', 'banana', '0', '70000', 99999]) {
    assert.throws(() => endpointOf({ endpoint: bad }), UsageError, String(bad));
  }
});

/** A fake of what connectOverCDP gives: one default context with one tab already open, and a log of what was closed. */
function fakeChrome(state, urlCookies = state.cookies) {
  const log = { pagesOpened: [], pagesClosed: 0, browserClosed: 0, userTabClosed: 0, storageStateArgs: [], cookieUrls: [] };
  const context = {
    cookies: async (urls) => { log.cookieUrls.push(urls); return urlCookies; },
    newPage: async () => ({
      goto: async (url) => { log.pagesOpened.push(url); },
      close: async () => { log.pagesClosed += 1; },
    }),
    storageState: async (options) => { log.storageStateArgs.push(options); return state; },
    pages: () => [{ close: async () => { log.userTabClosed += 1; } }],
  };
  const browser = { contexts: () => [context], close: async () => { log.browserClosed += 1; } };
  return { log, connect: async () => browser };
}

test('importFromChrome keeps only the origin\'s cookies, closes only its own page, and disconnects once', async () => {
  const { log, connect } = fakeChrome({
    cookies: [cookie('.example.test', 'mine'), cookie('other.test', 'theirs')],
    origins: [{ origin: ORIGIN, localStorage: [{ name: 'theme', value: 'dark' }] }, { origin: 'https://other.test', localStorage: [] }],
  }, [cookie('.example.test', 'mine')]);
  const state = await importFromChrome({ connect, endpoint: 'ws://127.0.0.1:1/devtools/browser/x', url: `${ORIGIN}/`, origins: [ORIGIN] });
  assert.deepEqual(state.cookies.map((c) => c.value), ['mine']);
  assert.deepEqual(state.origins.map((o) => o.origin), [ORIGIN]);
  assert.deepEqual(log.pagesOpened, [`${ORIGIN}/`]);
  assert.deepEqual(log.cookieUrls, [[ORIGIN]], 'cookies come from the browser\'s own URL matching');
  assert.deepEqual(log.storageStateArgs, [{ indexedDB: true }]);
  assert.equal(log.pagesClosed, 1, 'the page it opened');
  assert.equal(log.userTabClosed, 0, 'no tab of the person');
  assert.equal(log.browserClosed, 1, 'disconnected once');
});

test('importFromChrome takes cookies by the browser\'s URL matching: a host-only parent-domain cookie is not saved, a domain cookie is', async () => {
  const { connect } = fakeChrome(
    { cookies: [cookie('example.test', 'host-only-parent'), cookie('.example.test', 'mine')], origins: [] },
    [cookie('.example.test', 'mine')], // what Chrome's cookies([url]) answers: it never sends a host-only parent cookie to a subdomain
  );
  const state = await importFromChrome({ connect, endpoint: 'ws://127.0.0.1:1/x', url: `${ORIGIN}/`, origins: [ORIGIN] });
  assert.deepEqual(state.cookies.map((c) => c.value), ['mine']);
});

test('importFromChrome connects with no Playwright timeout of its own', async () => {
  let seen;
  const { connect } = fakeChrome({ cookies: [], origins: [] });
  await importFromChrome({ connect: async (endpoint, options) => { seen = options; return connect(); }, endpoint: 'ws://127.0.0.1:1/x', url: `${ORIGIN}/`, origins: [ORIGIN] });
  assert.equal(seen.timeout, 0);
  assert.equal(seen.noDefaults, true, 'Playwright must not override the person\'s downloads, focus or media settings');
});

test('importFromChrome: a connect that never answers ends with NothingSaved at timeoutMs', async () => {
  const started = Date.now();
  await assert.rejects(
    importFromChrome({ connect: () => new Promise(() => {}), endpoint: 'ws://127.0.0.1:1/x', url: `${ORIGIN}/`, origins: [ORIGIN], timeoutMs: 50 }),
    (e) => e instanceof NothingSaved && /Chrome did not allow the connection; nothing saved/.test(e.message),
  );
  assert.ok(Date.now() - started < 2000);
});

test('importFromChrome: a refused connection is the same NothingSaved, with nothing from the error in it', async () => {
  await assert.rejects(
    importFromChrome({ connect: async () => { throw new Error('socket hang up cookie=hunter2'); }, endpoint: 'ws://127.0.0.1:1/x', url: `${ORIGIN}/`, origins: [ORIGIN] }),
    (e) => e instanceof NothingSaved && e.message === 'Chrome did not allow the connection; nothing saved',
  );
});

test('importFromChrome: nothing listening on the port is ChromeNotOpen, with fixed text', async () => {
  await assert.rejects(
    importFromChrome({ connect: async () => { throw new Error('connect ECONNREFUSED 127.0.0.1:9 cookie=hunter2'); }, endpoint: 'ws://127.0.0.1:9/x', url: `${ORIGIN}/`, origins: [ORIGIN] }),
    (e) => e instanceof ChromeNotOpen && e.message === CHROME_NOT_OPEN && !e.message.includes('hunter2'),
  );
  await assert.rejects(
    importFromChrome({ connect: async () => { throw Object.assign(new Error('x'), { code: 'ECONNREFUSED' }); }, endpoint: 'ws://127.0.0.1:9/x', url: `${ORIGIN}/`, origins: [ORIGIN] }),
    ChromeNotOpen,
  );
});

test('importFromChrome: a browser that answers after the time ran out is disconnected', async () => {
  const { log, connect } = fakeChrome({ cookies: [], origins: [] });
  let release;
  const late = new Promise((resolve) => { release = resolve; });
  await assert.rejects(
    importFromChrome({ connect: () => late, endpoint: 'ws://127.0.0.1:1/x', url: `${ORIGIN}/`, origins: [ORIGIN], timeoutMs: 20 }),
    NothingSaved,
  );
  release(await connect());
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(log.browserClosed, 1);
  assert.deepEqual(log.pagesOpened, [], 'it read nothing');
});

test('importFromChrome: a page that will not open ends with NothingSaved, and the browser is still disconnected', async () => {
  const log = { closed: 0, pageClosed: 0 };
  const context = { newPage: async () => ({ goto: async () => { throw new Error('boom'); }, close: async () => { log.pageClosed += 1; } }), storageState: async () => ({}) };
  const browser = { contexts: () => [context], close: async () => { log.closed += 1; } };
  await assert.rejects(importFromChrome({ connect: async () => browser, endpoint: 'ws://127.0.0.1:1/x', url: `${ORIGIN}/`, origins: [ORIGIN] }), NothingSaved);
  assert.equal(log.closed, 1);
  assert.equal(log.pageClosed, 1);
});

test('importFromChrome: a browser with no context ends with NothingSaved', async () => {
  const log = { closed: 0 };
  const browser = { contexts: () => [], close: async () => { log.closed += 1; } };
  await assert.rejects(importFromChrome({ connect: async () => browser, endpoint: 'ws://127.0.0.1:1/x', url: `${ORIGIN}/`, origins: [ORIGIN] }), NothingSaved);
  assert.equal(log.closed, 1);
});

test('importFromChrome: a tab that cannot be opened ends with NothingSaved, and the browser is still disconnected', async () => {
  const log = { closed: 0 };
  const context = { newPage: async () => { throw new Error('Target closed cookie=hunter2'); } };
  const browser = { contexts: () => [context], close: async () => { log.closed += 1; } };
  await assert.rejects(
    importFromChrome({ connect: async () => browser, endpoint: 'ws://127.0.0.1:1/x', url: `${ORIGIN}/`, origins: [ORIGIN] }),
    (e) => e instanceof NothingSaved && !e.message.includes('hunter2'),
  );
  assert.equal(log.closed, 1);
});
