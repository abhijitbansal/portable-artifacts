// scripts/lib/signin-check.mjs: what one visit of the start address, signed in with the copied state, means for the save. No browser here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldCheck, signInOutcome, checkSignIn, unconfirmedLine } from '../scripts/lib/signin-check.mjs';

test('signInOutcome maps each visitPage result', () => {
  assert.deepEqual(signInOutcome({ ok: true }), { action: 'save' });
  assert.deepEqual(signInOutcome({ ok: false, wall: 'not signed in' }), { action: 'refuse', reason: 'not signed in' });
  assert.deepEqual(signInOutcome({ ok: false, wall: 'left to https://idp.test:9' }), { action: 'refuse', reason: 'left', to: 'https://idp.test:9' });
  assert.deepEqual(signInOutcome({ ok: false, wall: 'did not load (net::ERR_NAME_NOT_RESOLVED)' }), { action: 'warn', kind: 'did not load' });
  assert.deepEqual(signInOutcome({ ok: false, wall: 'status 503' }), { action: 'warn', kind: 'status 503' });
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
  assert.equal(calls[0].options.signedIn, true);
  assert.equal(calls[0].options.state, state);
  assert.deepEqual(calls[0].options.viewport, { width: 1280, height: 720 });
  assert.equal(calls[0].options.url, 'https://app.example.test/home');
  assert.deepEqual(calls[0].options.origins, ['https://app.example.test']);
});

test('checkSignIn turns a refusing visit into a refuse outcome', async () => {
  const visit = async () => ({ ok: false, wall: 'not signed in' });
  assert.deepEqual(await checkSignIn({ browser: {}, url: 'https://a.test/', origins: ['https://a.test'], state: {}, visit }), { action: 'refuse', reason: 'not signed in' });
});

test('shouldCheck is false for a sign-in address', () => {
  for (const url of ['https://a.test/login/', 'https://a.test/sso/x', 'https://a.test/auth?next=/']) assert.equal(shouldCheck(url), false, url);
  assert.equal(shouldCheck('https://a.test/app/'), true);
});

test('unconfirmedLine is fixed text and the kind', () => {
  assert.equal(unconfirmedLine('status 503'), 'saved, but could not confirm the sign-in: status 503');
});
