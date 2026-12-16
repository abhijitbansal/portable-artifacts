// scripts/lib/signin-check.mjs: what one visit of the start address, signed in with the copied state, means for the save. No browser here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NothingSaved } from '../scripts/lib/session-store.mjs';
import * as signinCheck from '../scripts/lib/signin-check.mjs';
import { shouldCheck, signInOutcome, checkSignIn, unconfirmedLine } from '../scripts/lib/signin-check.mjs';

test('signInOutcome maps each visitPage result', () => {
  assert.deepEqual(signInOutcome({ ok: true }), { action: 'save' });
  assert.deepEqual(signInOutcome({ ok: false, wall: 'not signed in' }), { action: 'refuse', reason: 'not signed in' });
  assert.deepEqual(signInOutcome({ ok: false, wall: 'left to https://idp.test:9' }), { action: 'refuse', reason: 'left', to: 'https://idp.test:9' });
  assert.deepEqual(signInOutcome({ ok: false, wall: 'did not load (net::ERR_NAME_NOT_RESOLVED)' }), { action: 'warn', reason: 'did not load (net::ERR_NAME_NOT_RESOLVED)' });
  assert.deepEqual(signInOutcome({ ok: false, wall: 'status 503' }), { action: 'warn', reason: 'status 503' });
});

test('checkSignIn visits once, signed in, with the copied state', async () => {
  const calls = [];
  const visit = async (browser, options) => {
    calls.push({ browser, options });
    return { ok: true };
  };
  const browser = { name: 'b' };
  const state = { cookies: [], origins: [] };
  const outcome = await checkSignIn({ browser, url: 'https://app.example.test/home', origins: ['https://app.example.test'], state, visit });
  assert.deepEqual(outcome, { action: 'save' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].browser, browser);
  assert.equal(calls[0].options.state, state);
  assert.deepEqual(calls[0].options.viewport, { width: 1280, height: 720 });
  assert.equal(calls[0].options.url, 'https://app.example.test/home');
  assert.deepEqual(calls[0].options.origins, ['https://app.example.test']);
  assert.equal(calls[0].options.picture, false, 'the check uses no picture, so it takes none');
});

test('checkSignIn turns a refusing visit into a refuse outcome', async () => {
  const visit = async () => ({ ok: false, wall: 'not signed in' });
  assert.deepEqual(await checkSignIn({ browser: {}, url: 'https://a.test/', origins: ['https://a.test'], state: {}, visit }), { action: 'refuse', reason: 'not signed in' });
});

test('shouldCheck is false for a sign-in address', () => {
  for (const url of ['https://a.test/login/', 'https://a.test/sso/x', 'https://a.test/auth?next=/']) assert.equal(shouldCheck(url), false, url);
  assert.equal(shouldCheck('https://a.test/app/'), true);
});

test('unconfirmedLine is fixed text and the reason', () => {
  assert.equal(unconfirmedLine('status 503'), 'saved, but could not confirm the sign-in: status 503');
});

const ORIGINS = ['https://a.test', 'https://b.test'];
const START = 'https://a.test/app/';

test('the refusal texts are the fixed ones, for each command and each outcome', () => {
  const chrome = signinCheck.fromChromeRefusal(ORIGINS);
  assert.equal(chrome({ action: 'refuse', reason: 'not signed in' }), 'not signed in to https://a.test, https://b.test in Chrome? sign in there, then run this again');
  assert.equal(chrome({ action: 'refuse', reason: 'left', to: 'https://idp.test:9' }), 'the start page went to https://idp.test:9, likely a sign-in there: sign in to the site in Chrome, then run this again');
  const window = signinCheck.loginRefusal(ORIGINS);
  assert.equal(window({ action: 'refuse', reason: 'not signed in' }), 'the start page still asks for a sign-in at https://a.test, https://b.test: sign in before closing the window, then run this again');
  assert.equal(window({ action: 'refuse', reason: 'left', to: 'https://idp.test:9' }), 'the start page went to https://idp.test:9, likely a sign-in there: sign in before closing the window, then run this again');
});

/** The seams of verifyBeforeSave, with a log of what ran. */
function seams({ outcome = { action: 'save' }, live = [] } = {}) {
  const log = { launched: 0, closed: 0, checked: [] };
  const browser = { close: async () => { log.closed += 1; } };
  return {
    log,
    launch: async () => { log.launched += 1; return browser; },
    live: () => live,
    check: async (options) => { log.checked.push(options); if (outcome instanceof Error) throw outcome; return outcome; },
  };
}
const verify = (extra) => signinCheck.verifyBeforeSave({ url: START, origins: ORIGINS, state: { cookies: [], origins: [] }, refuse: () => 'why', ...extra });

test('verifyBeforeSave: a save outcome is silent, the browser is closed, and the check got the url, origins and state', async () => {
  const s = seams();
  assert.equal(await verify(s), null);
  assert.deepEqual([s.log.launched, s.log.closed], [1, 1]);
  assert.equal(s.log.checked[0].url, START);
  assert.deepEqual(s.log.checked[0].origins, ORIGINS);
  assert.deepEqual(s.log.checked[0].state, { cookies: [], origins: [] });
});

test('verifyBeforeSave: a refuse outcome throws NothingSaved with the caller\'s text, and the browser is still closed', async () => {
  const s = seams({ outcome: { action: 'refuse', reason: 'not signed in' } });
  await assert.rejects(verify({ ...s, refuse: (o) => `refused: ${o.reason}` }), (e) => e instanceof NothingSaved && e.message === 'refused: not signed in; nothing saved');
  assert.equal(s.log.closed, 1);
});

test('verifyBeforeSave: a warn outcome returns the unconfirmed line', async () => {
  assert.equal(await verify(seams({ outcome: { action: 'warn', reason: 'did not load' } })), 'saved, but could not confirm the sign-in: did not load');
});

test('verifyBeforeSave: a check that throws saves with a warning that holds none of the error, and still closes the browser', async () => {
  const s = seams({ outcome: new Error('boom sid=secret') });
  assert.equal(await verify(s), 'saved, but could not confirm the sign-in: the check could not run');
  assert.equal(s.log.closed, 1);
});

test('verifyBeforeSave: a browser that will not start saves with a warning', async () => {
  const s = seams();
  const launch = async () => { throw new Error('no browser could start'); };
  assert.equal(await verify({ ...s, launch }), 'saved, but could not confirm the sign-in: the check could not run');
});

test('verifyBeforeSave: a live-browser lookup that fails (no pgrep) launches nothing and saves with a warning', async () => {
  const s = seams();
  const live = () => { throw new Error('pgrep could not run'); };
  assert.equal(await verify({ ...s, live }), 'saved, but could not confirm the sign-in: the check could not run');
  assert.equal(s.log.launched, 0);
});

test('verifyBeforeSave skips a sign-in address without launching, and a live headless browser without launching', async () => {
  const skipped = seams();
  assert.equal(await verify({ ...skipped, url: 'https://a.test/login/' }), null);
  assert.equal(skipped.log.launched, 0);
  const busy = seams({ live: ['4242 chrome-headless-shell'] });
  assert.equal(await verify(busy), 'saved, but could not confirm the sign-in: a headless browser is running');
  assert.equal(busy.log.launched, 0);
});
