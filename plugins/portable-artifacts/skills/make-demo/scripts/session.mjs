#!/usr/bin/env node
// node <skill-dir>/scripts/session.mjs login <url> --name <name> [--origin <origin>]...
// node <skill-dir>/scripts/session.mjs from-chrome <url> --name <name> [--origin <origin>]... [--endpoint <ws-url|port>]
// node <skill-dir>/scripts/session.mjs list [--origin <origin>]...
// node <skill-dir>/scripts/session.mjs forget <name>
// Sign in by hand once; the state is kept outside the project (see lib/session-store.mjs) and a demo names it with `session`.
// `login` opens a visible window of the bundled Chromium, waits until you close it, then saves cookies and storage of the listed origins.
// `from-chrome` borrows the sign-in of your running Chrome over CDP (Chrome asks you to Allow), copies only the listed origins, and disconnects.
// Both print the name, the origins and the number of cookies, and nothing else of what they saved. `list` and `forget` open no browser.
// exit 0 ok, 1 nothing saved or no such session, 2 usage
//
// Imports only built-ins and shared/ up here: the store (ajv) and Playwright load after preflight has found node_modules, so --help
// and a missing install are one line, not a stack.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UsageError, parseCli, exitUsage } from '../shared/cli.mjs';
import { agentText } from '../shared/agent-text.mjs';
import { preflight } from '../shared/preflight.mjs';
import { exitInternal } from './lib/internal-error.mjs';

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = 'node ' + path.join(SKILL_ROOT, 'scripts', 'session.mjs') + ' login <url> --name <name> [--origin <origin>]... | from-chrome <url> --name <name> [--origin <origin>]... [--endpoint <ws-url|port>] | list [--origin <origin>]... | forget <name>';
const OPTIONS = { name: { type: 'string' }, origin: { type: 'string', multiple: true }, endpoint: { type: 'string' } };
const say = (line) => process.stdout.write(`${line}\n`);
const complain = (line) => process.stderr.write(`${line}\n`);

function httpUrl(text, command) {
  try {
    const url = new URL(text);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url;
  } catch {
    // falls through to the same message
  }
  throw new UsageError(`${command} needs an http or https address, such as https://example.test/sign-in`);
}

/** The arguments of `login` and `from-chrome`, checked before any browser starts. */
async function loginArgs(command, values, rest) {
  const { checkName, checkOrigins } = await import('./lib/session-store.mjs');
  if (rest.length !== 1) throw new UsageError(`${command} takes one address; usage: ${USAGE}`);
  if (values.name === undefined) throw new UsageError(`${command} needs --name; usage: ${USAGE}`);
  const url = httpUrl(rest[0], command);
  const origins = checkOrigins(values.origin ?? [url.origin]);
  if (!origins.includes(url.origin)) throw new UsageError(`--origin must include the origin of the address, ${url.origin}`);
  return { url: url.href, name: checkName(values.name), origins };
}

async function login(values, rest) {
  const { url, name, origins } = await loginArgs('login', values, rest);
  const store = await import('./lib/session-store.mjs');
  const { launchBrowser } = await import('./lib/browser.mjs');
  const browser = await launchBrowser(undefined, { headed: true });
  say(`A browser window opened. Sign in, then close the window. Nothing is saved until you do (it waits ${store.LOGIN_TIMEOUT_MS / 60000} minutes).`);
  let state;
  try {
    state = await store.login({ browser, url, origins, untilDone: (page) => store.untilClosed(page) });
  } finally {
    await browser.close().catch(() => {});
  }
  // The visible window is closed first: the check opens a headless browser of its own, and only one may run at a time.
  const { verifyBeforeSave, loginRefusal } = await import('./lib/signin-check.mjs');
  const warning = await verifyBeforeSave({ url, origins, state, refuse: loginRefusal(origins) });
  const cookies = store.saveSession(name, { origins, state });
  say(store.savedLine(name, cookies, origins));
  if (warning) say(warning);
}

/** Borrow the sign-in of the running Chrome. The import must not race scout or a take, so a live headless browser stops it. */
async function fromChrome(values, rest) {
  // Playwright's protocol log (DEBUG=pw:protocol) would print every cookie of the whole profile to stderr. Cleared before Playwright loads.
  delete process.env.DEBUG;
  const { url, name, origins } = await loginArgs('from-chrome', values, rest);
  const store = await import('./lib/session-store.mjs');
  const attach = await import('./lib/chrome-attach.mjs');
  let endpoint;
  try {
    endpoint = attach.endpointOf({ endpoint: values.endpoint, dir: attach.chromeUserDataDir() });
  } catch (e) {
    if (!(e instanceof attach.PortFileUnreadable)) throw e;
    say(attach.CHROME_PORT_UNREADABLE);
    process.exitCode = 1;
    return;
  }
  if (endpoint === null) {
    say(attach.CHROME_NOT_OPEN);
    process.exitCode = 1;
    return;
  }
  const { liveBrowsers } = await import('./lib/browser.mjs');
  if (liveBrowsers().length > 0) throw new store.NothingSaved('a headless browser is running (scout or a take); wait for it to finish, then run this again');
  say(attach.ALLOW_PROMPT);
  let state;
  try {
    state = await attach.importFromChrome({ endpoint, origins });
  } catch (e) {
    if (!(e instanceof attach.ChromeNotOpen)) throw e;
    say(attach.CHROME_NOT_OPEN); // nothing listens on that port: no Allow dialog to look for
    process.exitCode = 1;
    return;
  }
  say('you can turn Remote debugging off again at chrome://inspect/#remote-debugging');
  // Nothing of the origins in Chrome: an empty file would replace a working session of the same name, so the store is left alone.
  if (!store.hasSignIn(state, origins)) throw new store.NothingSaved(`not signed in to ${origins.join(', ')} in Chrome? sign in there, then run this again`);
  // Cookies of the origin that do not make a session (an analytics cookie) pass the check above, so the start page is opened once with them.
  const { verifyBeforeSave, fromChromeRefusal } = await import('./lib/signin-check.mjs');
  const warning = await verifyBeforeSave({ url, origins, state, refuse: fromChromeRefusal(origins) });
  const cookies = store.saveSession(name, { origins, state });
  say(store.savedLine(name, cookies, origins));
  if (warning) say(warning);
}

async function list(values) {
  const { listSessions, checkOrigins } = await import('./lib/session-store.mjs');
  const origins = values.origin === undefined ? [] : checkOrigins(values.origin);
  const sessions = listSessions(process.env, { origins });
  if (sessions.length === 0) say('no saved sessions');
  for (const s of sessions) say(`${agentText(s.name)}  ${agentText(String(s.savedAt))}  ${s.origins.map((o) => agentText(String(o))).join(', ')}`);
}

async function forget(rest) {
  const { forgetSession } = await import('./lib/session-store.mjs');
  if (rest.length !== 1) throw new UsageError(`forget takes one name; usage: ${USAGE}`);
  if (forgetSession(rest[0])) say(`forgot session "${rest[0]}"`);
  else {
    complain(`no saved session named "${rest[0]}"`);
    process.exitCode = 1;
  }
}

const argv = process.argv.slice(2);
try {
  const { values, positionals } = parseCli(argv, OPTIONS, USAGE);
  const [command, ...rest] = positionals;
  if (!['login', 'from-chrome', 'list', 'forget'].includes(command)) throw new UsageError(`expected login, from-chrome, list or forget; usage: ${USAGE}`);
  if (preflight(SKILL_ROOT, { argv })) {
    const { NothingSaved } = await import('./lib/session-store.mjs');
    try {
      if (command === 'login') await login(values, rest);
      else if (command === 'from-chrome') await fromChrome(values, rest);
      else if (command === 'list') await list(values);
      else await forget(rest);
    } catch (e) {
      if (!(e instanceof NothingSaved)) throw e;
      complain(e.message);
      process.exitCode = 1;
      if (command === 'from-chrome') {
        const { NOT_ALLOWED, NO_ANSWER } = await import('./lib/chrome-attach.mjs');
        if (e.message.startsWith(NOT_ALLOWED)) {
          // A connection still waiting for the dialog would keep the process alive: leave once the lines are written.
          process.stderr.write(`${NO_ANSWER}\n`, () => process.exit(1));
        }
      }
    }
  }
} catch (e) {
  if (e instanceof UsageError) exitUsage(e);
  else exitInternal(e);
}
