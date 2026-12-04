// Borrow the sign-in of the person's running Chrome (stable, default profile) over CDP, for the demo's origins only.
// Chrome shows its own Allow dialog before it answers. Nothing here prints cookies, storage or an error text from the browser.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UsageError } from '../../shared/cli.mjs';
import { NothingSaved } from './session-store.mjs';

export const CHROME_NOT_OPEN = 'Chrome is not open for this, or remote debugging is off: open chrome://inspect/#remote-debugging in Chrome 144 or later, turn it on, then run this again.';
export const CHROME_PORT_UNREADABLE = 'this program may not read Chrome\'s DevToolsActivePort (permission denied; on a Mac a privacy or security setting can do this): ask the user for the port shown at chrome://inspect/#remote-debugging (usually 9222), then run this again with --endpoint ws://127.0.0.1:<port>/devtools/browser';
export const ALLOW_PROMPT = 'Chrome will ask to allow remote debugging: choose Allow.';
/** Printed after a refusal or a silence: Chrome shows its dialog in a window the person may not be looking at. */
export const NO_ANSWER = 'no answer from Chrome: look for the Allow dialog in a Chrome window, then run this again';
export const NOT_ALLOWED = 'Chrome did not allow the connection';
export const CONNECT_TIMEOUT_MS = 60000;
/** After Allow, the whole read (tab, visits, cookies) gets this long; a tab that never settles must not hold the command forever. */
export const READ_TIMEOUT_MS = 30000;
export const READ_TOO_SLOW = 'Chrome took too long to answer';

/** Nothing listens on the port (Chrome is closed, a stale DevToolsActivePort, remote debugging off). The text is fixed; the command prints it. */
export class ChromeNotOpen extends Error {
  constructor() {
    super(CHROME_NOT_OPEN);
    this.name = 'ChromeNotOpen';
  }
}

/** DevToolsActivePort is there but the operating system will not let this program read it. The text is fixed; the command prints it. */
export class PortFileUnreadable extends Error {
  constructor() {
    super(CHROME_PORT_UNREADABLE);
    this.name = 'PortFileUnreadable';
  }
}

const BROWSER_PATH = '/devtools/browser/';
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Chrome stable's default user-data folder; null when there is no home folder to look under. */
export function chromeUserDataDir({ platform = process.platform, env = process.env, homedir = os.homedir() } = {}) {
  if (platform === 'win32') return env.LOCALAPPDATA ? path.win32.join(env.LOCALAPPDATA, 'Google', 'Chrome', 'User Data') : null;
  if (!homedir) return null;
  if (platform === 'darwin') return path.join(homedir, 'Library', 'Application Support', 'Google', 'Chrome');
  return path.join(homedir, '.config', 'google-chrome');
}

/** `DevToolsActivePort` of a user-data folder: the port, then the browser path. Null unless both lines look right. */
export function readActivePort(dir, { readFile = fs.readFileSync } = {}) {
  let text;
  try {
    text = String(readFile(path.join(dir, 'DevToolsActivePort'), 'utf8'));
  } catch (error) {
    if (error?.code === 'EPERM' || error?.code === 'EACCES') throw new PortFileUnreadable();
    return null;
  }
  const [portLine = '', pathLine = ''] = text.split(/\r?\n/);
  const port = /^\d+$/.test(portLine.trim()) ? Number(portLine.trim()) : 0;
  if (port < 1 || port > 65535 || !pathLine.trim().startsWith(BROWSER_PATH)) return null;
  return { port, path: pathLine.trim() };
}

/** The address to connect to, or null when Chrome left none. An `endpoint` is a port or a ws/http address on this computer. */
export function endpointOf({ endpoint, dir, readFile } = {}) {
  if (endpoint !== undefined) return checkEndpoint(endpoint);
  if (!dir) return null;
  const found = readActivePort(dir, { readFile });
  return found ? `ws://127.0.0.1:${found.port}${found.path}` : null;
}

function checkEndpoint(endpoint) {
  const hint = '--endpoint is a port, or a ws:// or http:// address on this computer (127.0.0.1 or localhost)';
  if (typeof endpoint === 'number' || /^\d+$/.test(String(endpoint))) {
    const port = Number(endpoint);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new UsageError(hint);
    return `http://127.0.0.1:${port}`;
  }
  let url;
  try {
    url = new URL(String(endpoint));
  } catch {
    throw new UsageError(hint);
  }
  if (!['ws:', 'http:'].includes(url.protocol) || !LOOPBACK.has(url.hostname)) throw new UsageError(hint);
  return String(endpoint);
}

/**
 * The cookies the demo's origins would be sent: a domain cookie (".example.test") covers that host and its subdomains, a host-only cookie
 * (no leading dot) only its exact host. No path rule (a sign-in cookie may sit under /admin) and no port rule. Stricter than the store's
 * own filter, which also lets a parent's host-only cookie through; Playwright's context.cookies(urls) is no better, so it is not used.
 */
export function cookiesOf(cookies, origins) {
  const hosts = origins.map((o) => new URL(o).hostname);
  return cookies.filter((c) => {
    const domain = String(c.domain ?? '');
    if (domain === '' || domain === '.') return false;
    if (!domain.startsWith('.')) return hosts.includes(domain);
    const bare = domain.slice(1);
    return hosts.some((host) => host === bare || host.endsWith(domain));
  });
}

const defaultConnect = async (endpoint, options) => (await import('playwright')).chromium.connectOverCDP(endpoint, options);

/** connect() raced against our own timer. Playwright's 30 s would fire before a person finds the Allow dialog, so it is switched off. */
async function connectWithin(connect, endpoint, timeoutMs) {
  let timer;
  let timedOut = false;
  // noDefaults: this is the person's everyday browser, so Playwright must not redirect its downloads or force focus and media settings.
  const pending = connect(endpoint, { timeout: 0, noDefaults: true });
  const silence = new Promise((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      reject(new NothingSaved(NOT_ALLOWED));
    }, timeoutMs);
  });
  // An answer after we gave up is disconnected, never used.
  pending.then((late) => { if (timedOut) late.close().catch(() => {}); }, () => {});
  try {
    return await Promise.race([pending, silence]);
  } catch (error) {
    if (error instanceof NothingSaved) throw error;
    // The error is looked at here and never printed. Refused outright means nothing is listening; anything else is Chrome not answering yes.
    if (error?.code === 'ECONNREFUSED' || /ECONNREFUSED/.test(String(error?.message))) throw new ChromeNotOpen();
    throw new NothingSaved(NOT_ALLOWED);
  } finally {
    clearTimeout(timer);
  }
}

const EMPTY_PAGE = { status: 200, contentType: 'text/html', body: '<!doctype html><title></title>' };

/** localStorage of the page's origin as Playwright saves it; a page that may not use storage gives none. Runs in the page. */
const readLocalStorage = () => {
  try {
    return Object.keys(localStorage).map((name) => ({ name, value: localStorage.getItem(name) }));
  } catch {
    return [];
  }
};

/**
 * Storage of each listed origin, read in `page`: it visits `<origin>/` and reads localStorage there. Every request of the page is answered
 * with an empty document, so no request reaches the site, no frame or script of the site runs, and a redirect never happens.
 * Not covered: page.route does not see what a service worker the site installed in this Chrome answers (deferred, see
 * the 2.6.0 notes). IndexedDB is not read.
 */
async function readStorage(page, origins) {
  try {
    await page.route('**/*', (route) => route.fulfill(EMPTY_PAGE));
  } catch {
    throw new NothingSaved('Chrome could not be read');
  }
  const found = [];
  for (const origin of origins) {
    try {
      await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
    } catch {
      throw new NothingSaved('the page did not open in Chrome');
    }
    let entries = [];
    try {
      entries = await page.evaluate(readLocalStorage);
    } catch {
      // storage that cannot be read counts as none
    }
    if (entries.length > 0) found.push({ origin, localStorage: entries });
  }
  return found;
}

/** Cookies of the whole profile (in memory only), cut to the ones the origins would be sent. */
async function readCookies(context, origins) {
  let all;
  try {
    all = await context.cookies();
  } catch {
    throw new NothingSaved('Chrome could not be read');
  }
  return cookiesOf(all, origins);
}

/**
 * Read the default context of the connected Chrome through one tab, opened and closed here, and return cookies and localStorage cut down to
 * `origins`. The tab never loads a site's own page (see readStorage), and no other tab is opened or closed. The whole read is cut at
 * `readTimeoutMs`. `browser.close()` over CDP disconnects; Chrome keeps running.
 */
export async function importFromChrome({ connect = defaultConnect, endpoint, origins, timeoutMs = CONNECT_TIMEOUT_MS, readTimeoutMs = READ_TIMEOUT_MS }) {
  const browser = await connectWithin(connect, endpoint, timeoutMs);
  try {
    const context = browser.contexts()[0];
    if (!context) throw new NothingSaved('Chrome gave no profile to read');
    let page;
    try {
      page = await context.newPage();
    } catch {
      throw new NothingSaved('Chrome did not open a tab for the page');
    }
    let timer;
    const tooSlow = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new NothingSaved(READ_TOO_SLOW)), readTimeoutMs);
    });
    const work = (async () => ({ origins: await readStorage(page, origins), cookies: await readCookies(context, origins) }))();
    work.catch(() => {}); // when the timer wins, closing the tab ends this too
    try {
      return await Promise.race([work, tooSlow]);
    } finally {
      clearTimeout(timer);
      await page.close().catch(() => {});
    }
  } finally {
    await browser.close().catch(() => {});
  }
}
