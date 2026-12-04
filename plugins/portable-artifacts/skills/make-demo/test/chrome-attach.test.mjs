// from-chrome without a browser: the folder and endpoint lookup, and the import against a fake CDP connection.
// The real CDP browser is in chrome-attach-browser.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { UsageError } from '../shared/cli.mjs';
import { NothingSaved } from '../scripts/lib/session-store.mjs';
import {
  CHROME_NOT_OPEN, CHROME_PORT_UNREADABLE, ALLOW_PROMPT, READ_TOO_SLOW, ChromeNotOpen, PortFileUnreadable, cookiesOf, chromeUserDataDir, readActivePort, endpointOf, importFromChrome,
} from '../scripts/lib/chrome-attach.mjs';

const ORIGIN = 'https://app.example.test';
const ENDPOINT = 'ws://127.0.0.1:1/devtools/browser/x';
const cookie = (domain, value) => ({ name: 'sid', value, domain, path: '/', expires: -1, httpOnly: true, secure: false, sameSite: 'Lax' });
/** The arguments of importFromChrome for a test, with the fields a test changes. */
const job = (extra = {}) => ({ endpoint: ENDPOINT, origins: [ORIGIN], ...extra });

test('the fixed texts are the ones the spec gives', () => {
  assert.equal(CHROME_NOT_OPEN, 'Chrome is not open for this, or remote debugging is off: open chrome://inspect/#remote-debugging in Chrome 144 or later, turn it on, then run this again.');
  assert.equal(ALLOW_PROMPT, 'Chrome will ask to allow remote debugging: choose Allow.');
  assert.equal(CHROME_PORT_UNREADABLE, 'this program may not read Chrome\'s DevToolsActivePort (permission denied; on a Mac a privacy or security setting can do this): ask the user for the port shown at chrome://inspect/#remote-debugging (usually 9222), then run this again with --endpoint ws://127.0.0.1:<port>/devtools/browser');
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

test('readActivePort: a file that cannot be read (EPERM, EACCES) throws PortFileUnreadable; a missing one is null', () => {
  const failing = (code) => () => { throw Object.assign(new Error('x'), { code }); };
  for (const code of ['EPERM', 'EACCES']) {
    assert.throws(() => readActivePort('/d', { readFile: failing(code) }), (e) => e instanceof PortFileUnreadable && e.name === 'PortFileUnreadable' && e.message === CHROME_PORT_UNREADABLE, code);
    assert.throws(() => endpointOf({ dir: '/d', readFile: failing(code) }), PortFileUnreadable, `endpointOf ${code}`);
  }
  assert.equal(readActivePort('/d', { readFile: failing('ENOENT') }), null);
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

/**
 * A fake of what connectOverCDP gives: one default context with one tab of the person already open, and a log of what was done.
 * The context has cookies() but no storageState(): the import must read storage through its own tab, so calling storageState() throws.
 * `storage` maps an origin to the localStorage entries a page on it would show; `pageOptions` changes the tab (a goto that never ends).
 */
function fakeChrome({ cookies = [], storage = {}, pageOptions = {} } = {}) {
  const log = { pagesOpened: 0, pagesClosed: 0, browserClosed: 0, userTabClosed: 0, routes: [], visited: [], gotoOptions: [], routeHandler: null };
  const context = {
    newPage: async () => {
      log.pagesOpened += 1;
      let at = '';
      return {
        route: async (pattern, handler) => { log.routes.push(pattern); log.routeHandler = handler; },
        goto: async (url, options) => { log.visited.push(url); log.gotoOptions.push(options); at = new URL(url).origin; },
        evaluate: async () => storage[at] ?? [],
        close: async () => { log.pagesClosed += 1; },
        ...pageOptions,
      };
    },
    cookies: async () => cookies,
    pages: () => [{ close: async () => { log.userTabClosed += 1; } }],
  };
  const browser = { contexts: () => [context], close: async () => { log.browserClosed += 1; } };
  return { log, connect: async () => browser };
}

test('importFromChrome keeps only the origin\'s cookies, closes only its own page, and disconnects once', async () => {
  const { log, connect } = fakeChrome({
    cookies: [cookie('.example.test', 'mine'), cookie('other.test', 'theirs')],
    storage: { [ORIGIN]: [{ name: 'theme', value: 'dark' }], 'https://other.test': [{ name: 'x', value: 'y' }] },
  });
  const state = await importFromChrome(job({ connect }));
  assert.deepEqual(state.cookies.map((c) => c.value), ['mine']);
  assert.deepEqual(state.origins, [{ origin: ORIGIN, localStorage: [{ name: 'theme', value: 'dark' }] }]);
  assert.equal(log.pagesOpened, 1, 'one tab');
  assert.equal(log.pagesClosed, 1, 'the page it opened');
  assert.equal(log.userTabClosed, 0, 'no tab of the person');
  assert.equal(log.browserClosed, 1, 'disconnected once');
});

test('importFromChrome visits every listed origin in its one tab, so a site with no open tab and a second origin both keep their storage', async () => {
  const other = 'https://auth.example.test';
  const { log, connect } = fakeChrome({ storage: { [ORIGIN]: [{ name: 'a', value: '1' }], [other]: [{ name: 'b', value: '2' }], 'https://third.test': [{ name: 'c', value: '3' }] } });
  const state = await importFromChrome(job({ connect, origins: [ORIGIN, other] }));
  assert.deepEqual(log.visited, [`${ORIGIN}/`, `${other}/`], 'each listed origin once, in order, and nothing else');
  assert.deepEqual(state.origins.map((o) => o.origin), [ORIGIN, other]);
  assert.equal(log.pagesOpened, 1, 'no second tab');
});

test('importFromChrome answers every request of its tab with an empty page, so nothing reaches the site', async () => {
  const { log, connect } = fakeChrome();
  await importFromChrome(job({ connect }));
  assert.deepEqual(log.routes, ['**/*']);
  const seen = [];
  await log.routeHandler({
    fulfill: async (response) => seen.push(['fulfill', response]),
    continue: async () => seen.push(['continue']),
    fallback: async () => seen.push(['fallback']),
    abort: async () => seen.push(['abort']),
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0][0], 'fulfill');
  assert.equal(seen[0][1].status, 200);
  assert.match(seen[0][1].body, /^<!doctype html>/i);
});

test('importFromChrome leaves out an origin with no storage, and one whose storage cannot be read', async () => {
  const other = 'https://auth.example.test';
  const { connect } = fakeChrome({ storage: { [ORIGIN]: [{ name: 'a', value: '1' }] } });
  let state = await importFromChrome(job({ connect, origins: [ORIGIN, other] }));
  assert.deepEqual(state.origins.map((o) => o.origin), [ORIGIN]);
  const blocked = fakeChrome({ pageOptions: { evaluate: async () => { throw new Error('SecurityError: storage is disabled'); } } });
  state = await importFromChrome(job({ connect: blocked.connect }));
  assert.deepEqual(state.origins, []);
});

test('cookiesOf: a domain cookie covers the host and its subdomains, a host-only cookie only its own host, with no path or port rule', () => {
  const c = (domain, path = '/') => ({ name: 'sid', value: domain + path, domain, path });
  const kept = (cookies, origin = ORIGIN) => cookiesOf(cookies, [origin]).map((x) => x.value);
  assert.deepEqual(kept([c('.example.test')]), ['.example.test/'], 'a .parent domain cookie covers the subdomain');
  assert.deepEqual(kept([c('.app.example.test')]), ['.app.example.test/'], 'and the host itself');
  assert.deepEqual(kept([c('example.test')]), [], 'a host-only cookie of the parent host is not sent to the subdomain');
  assert.deepEqual(kept([c('app.example.test')]), ['app.example.test/'], 'a host-only cookie of the exact host is kept');
  assert.deepEqual(kept([c('app.example.test', '/admin'), c('.example.test', '/wp-admin')]), ['app.example.test/admin', '.example.test/wp-admin'], 'any path');
  assert.deepEqual(kept([c('.ample.test'), c('www.example.test'), c('.other.test'), c('')]), [], 'other hosts, a lookalike suffix and no domain');
  assert.deepEqual(kept([c('app.example.test')], 'http://app.example.test:3000'), ['app.example.test/'], 'no port rule');
  assert.deepEqual(cookiesOf([c('.example.test'), c('.other.test')], [ORIGIN, 'https://x.other.test']).length, 2, 'any of several origins');
});

test('importFromChrome keeps what cookiesOf keeps (a path-scoped cookie too)', async () => {
  const { connect } = fakeChrome({
    cookies: [cookie('example.test', 'host-only-parent'), cookie('.example.test', 'mine'), { ...cookie('app.example.test', 'admin-path'), path: '/admin' }],
  });
  const state = await importFromChrome(job({ connect }));
  assert.deepEqual(state.cookies.map((c) => c.value), ['mine', 'admin-path']);
});

test('importFromChrome connects with no Playwright timeout of its own', async () => {
  let seen;
  const { connect } = fakeChrome();
  await importFromChrome(job({ connect: async (endpoint, options) => { seen = options; return connect(); } }));
  assert.equal(seen.timeout, 0);
  assert.equal(seen.noDefaults, true, 'Playwright must not override the person\'s downloads, focus or media settings');
});

test('importFromChrome: a connect that never answers ends with NothingSaved at timeoutMs', async () => {
  const started = Date.now();
  await assert.rejects(
    importFromChrome(job({ connect: () => new Promise(() => {}), timeoutMs: 50 })),
    (e) => e instanceof NothingSaved && /Chrome did not allow the connection; nothing saved/.test(e.message),
  );
  assert.ok(Date.now() - started < 2000);
});

test('importFromChrome: a connect error that is not a refusal is NothingSaved, with nothing from the error in it', async () => {
  await assert.rejects(
    importFromChrome(job({ connect: async () => { throw new Error('socket hang up cookie=hunter2'); } })),
    (e) => e instanceof NothingSaved && e.message === 'Chrome did not allow the connection; nothing saved',
  );
});

test('importFromChrome: nothing listening on the port is ChromeNotOpen, with fixed text', async () => {
  await assert.rejects(
    importFromChrome(job({ connect: async () => { throw new Error('connect ECONNREFUSED 127.0.0.1:9 cookie=hunter2'); } })),
    (e) => e instanceof ChromeNotOpen && e.message === CHROME_NOT_OPEN && !e.message.includes('hunter2'),
  );
  await assert.rejects(
    importFromChrome(job({ connect: async () => { throw Object.assign(new Error('x'), { code: 'ECONNREFUSED' }); } })),
    ChromeNotOpen,
  );
});

test('importFromChrome: a browser that answers after the time ran out is disconnected', async () => {
  const { log, connect } = fakeChrome();
  let release;
  const late = new Promise((resolve) => { release = resolve; });
  await assert.rejects(importFromChrome(job({ connect: () => late, timeoutMs: 20 })), NothingSaved);
  release(await connect());
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(log.browserClosed, 1);
  assert.deepEqual(log.visited, [], 'it read nothing');
});

test('importFromChrome: a navigation that never ends is cut at readTimeoutMs, with a fixed line, the tab closed and Chrome disconnected', async () => {
  const { log, connect } = fakeChrome({ pageOptions: { goto: () => new Promise(() => {}) } });
  const started = Date.now();
  await assert.rejects(
    importFromChrome(job({ connect, readTimeoutMs: 50 })),
    (e) => e instanceof NothingSaved && e.message === `${READ_TOO_SLOW}; nothing saved`,
  );
  assert.ok(Date.now() - started < 2000);
  assert.equal(log.pagesClosed, 1, 'its own tab');
  assert.equal(log.userTabClosed, 0);
  assert.equal(log.browserClosed, 1);
});

test('importFromChrome: a page that will not open ends with NothingSaved, and the browser is still disconnected', async () => {
  const { log, connect } = fakeChrome({ pageOptions: { goto: async () => { throw new Error('boom'); } } });
  await assert.rejects(importFromChrome(job({ connect })), NothingSaved);
  assert.equal(log.browserClosed, 1);
  assert.equal(log.pagesClosed, 1);
});

test('importFromChrome: a browser with no context ends with NothingSaved', async () => {
  const log = { closed: 0 };
  const browser = { contexts: () => [], close: async () => { log.closed += 1; } };
  await assert.rejects(importFromChrome(job({ connect: async () => browser })), NothingSaved);
  assert.equal(log.closed, 1);
});

test('importFromChrome: cookies that cannot be read end with NothingSaved, with nothing from the error in it', async () => {
  const { log, connect } = fakeChrome();
  const browser = await connect();
  browser.contexts()[0].cookies = async () => { throw new Error('Protocol error cookie=hunter2'); };
  await assert.rejects(
    importFromChrome(job({ connect: async () => browser })),
    (e) => e instanceof NothingSaved && !e.message.includes('hunter2'),
  );
  assert.equal(log.browserClosed, 1);
  assert.equal(log.pagesClosed, 1);
});

test('importFromChrome: a tab that cannot be opened ends with NothingSaved, and the browser is still disconnected', async () => {
  const log = { closed: 0 };
  const context = { newPage: async () => { throw new Error('Target closed cookie=hunter2'); } };
  const browser = { contexts: () => [context], close: async () => { log.closed += 1; } };
  await assert.rejects(
    importFromChrome(job({ connect: async () => browser })),
    (e) => e instanceof NothingSaved && !e.message.includes('hunter2'),
  );
  assert.equal(log.closed, 1);
});
