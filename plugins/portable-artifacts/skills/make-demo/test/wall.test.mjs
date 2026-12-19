// scripts/lib/wall.mjs: the wall check, moved out of test/feasibility so shipped code can use it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as wall from '../scripts/lib/wall.mjs';
import * as signals from './feasibility/signals.mjs';

test('signals.mjs re-exports the very functions of wall.mjs', () => {
  assert.equal(signals.wallProbe, wall.wallProbe);
  assert.equal(signals.wallReason, wall.wallReason);
});

test('a wall reason keeps what the page said: the quoted title and the path', () => {
  const named = wall.wallReason({ statuses: [200], title: 'Maria Ostrowski Verify you are human', headings: [], probe: { textLength: 5000, sample: '', controls: 9, consentCover: false } });
  assert.equal(named, 'reads like a bot check or wall: "Maria Ostrowski Verify you are human"');
  const redirected = wall.wallReason({ statuses: [200], title: 'Shop', headings: [], probe: { textLength: 5000, sample: '', controls: 9, consentCover: false }, requestedUrl: 'https://a.test/home', finalUrl: 'https://a.test/login/83920114' });
  assert.equal(redirected, 'redirected to a sign-in or consent address (/login/83920114)');
});

test('isSignInPath is true for /login/, /sign-in, /sso/x and /auth?next=/, false for /plain/ and /login-help', () => {
  for (const url of ['https://a.test/login/', 'https://a.test/sign-in', 'https://a.test/sso/x', 'https://a.test/auth?next=/']) assert.equal(wall.isSignInPath(url), true, url);
  for (const url of ['https://a.test/plain/', 'https://a.test/login-help']) assert.equal(wall.isSignInPath(url), false, url);
});

test('isConsentNote is true for the half-view consent notice and no other reason', () => {
  const reason = wall.wallReason({ statuses: [200], title: 'Shop', headings: [], probe: { textLength: 5000, sample: '', controls: 9, consentCover: true } });
  assert.equal(wall.isConsentNote(reason), true);
  assert.equal(wall.isConsentNote('status 403'), false);
  assert.equal(wall.isConsentNote(null), false);
});
