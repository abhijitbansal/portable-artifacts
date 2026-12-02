// Exercise a real exhausted localStorage quota: reads and storage events can still work when writes fail.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildSpec, haveBrowser, openServed, closeSharedBrowser } from './helpers/browser.mjs';
import { exhaustQuota, freeQuota, deafToStorage } from './helpers/quota.mjs';

after(closeSharedBrowser);

const STORE = 'pa-plan:quota-review';
const plan = {
  title: 'Quota review', key: 'quota-review', sections: [
    { type: 'text', text: 'Review the rollout.' },
    { type: 'approval', id: 'rollout', item: 'Start the rollout', why: 'The checks passed.' },
    { type: 'question', id: 'owner', text: 'Who owns the rollout?' },
    { type: 'verdict', text: 'Ship it?' },
  ],
};
const exported = (page) => page.evaluate(() => window.PA.planExport());
const answer = (data, id) => data.answers.find((row) => row.id === id);
const ready = (page) => page.waitForFunction(() => window.paReady === true);
const rawEntry = (page) => page.evaluate((key) => localStorage.getItem(key), STORE);
const warningShown = (page) => page.locator('[data-plan-unsaved]').isVisible();
const staleShown = (page) => page.locator('[data-plan-stale]').isVisible();

async function openFullStore(t) {
  if (!await haveBrowser()) { t.skip('no browser (bundled Chromium or system Chrome)'); return null; }
  const opened = await openServed(buildSpec(plan).url);
  t.after(() => opened.context.close());
  const { page } = opened;
  await page.locator('input[name="plan-rollout"][value="approve"]').check();
  await page.locator('[data-id="owner"] [data-answer]').fill('Dana');
  await page.locator('[data-id="rollout"] [data-comment]').fill('Keep the rollback ready');
  await page.locator('[data-reviewer]').fill('Sam');
  // The radio change flushes all pending text edits before filling storage.
  await page.locator('input[name="plan-verdict"][value="approve"]').check();
  const before = await exported(page);
  const raw = await rawEntry(page);
  await exhaustQuota(page);
  await page.reload();
  await ready(page);
  return { ...opened, before, raw };
}

test('full storage still restores readable review answers and exports them unchanged', async (t) => {
  const opened = await openFullStore(t);
  if (!opened) return;
  const { page, before, raw, problems } = opened;
  assert.equal(await warningShown(page), true);
  assert.equal(await rawEntry(page), raw, 'loading preserves the stored review');
  assert.deepEqual(await exported(page), before, 'readable answers survive a failed startup write probe');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-plan-download]').click()]);
  assert.deepEqual(JSON.parse(fs.readFileSync(await download.path(), 'utf8')), before);
  assert.deepEqual(problems, []);
});

test('after quota recovery a successful edit clears the warning, and an edit made while full is carried by it', async (t) => {
  const opened = await openFullStore(t);
  if (!opened) return;
  const { page, raw, problems } = opened;
  assert.equal(await warningShown(page), true, 'the warning is visible before recovery');
  // An edit made while the store is full cannot be saved; it stays on the page and in the warning. The new verdict is
  // longer than the saved one: a replacement of equal or shorter length would still fit.
  await page.locator('input[name="plan-verdict"][value="approve-with-changes"]').check();
  assert.equal(await warningShown(page), true);
  assert.equal(await rawEntry(page), raw, 'the failed edit left the stored review as it was');
  await freeQuota(page);
  await page.locator('input[name="plan-rollout"][value="changes"]').check();
  assert.equal(await warningShown(page), false, 'a successful save clears the startup warning');
  const beforeReload = await exported(page);
  await page.reload();
  await ready(page);
  const after = await exported(page);
  assert.deepEqual(after, beforeReload);
  assert.equal(after.verdict, 'approve-with-changes', 'the edit made while full was saved by the recovery save');
  assert.equal(answer(after, 'rollout').choice, 'changes');
  assert.equal(answer(after, 'owner').text, 'Dana');
  assert.deepEqual(problems, []);
});

test('a tab opened with full storage still receives another tab\'s saved answers', async (t) => {
  const opened = await openFullStore(t);
  if (!opened) return;
  const { page, context, problems } = opened;
  const other = await openServed(page.url(), { context });
  await freeQuota(other.page);
  await other.page.locator('input[name="plan-rollout"][value="reject"]').check();
  await page.waitForFunction(() => document.querySelector('input[name="plan-rollout"][value="reject"]').checked);
  const received = await exported(page);
  assert.equal(answer(received, 'rollout').choice, 'reject', 'the other tab\'s answer is shown');
  assert.deepEqual(received, await exported(other.page));
  assert.deepEqual([...problems, ...other.problems], []);
});

test('a successful save over a stale-plan entry hides the stale note', async (t) => {
  if (!await haveBrowser()) { t.skip('no browser (bundled Chromium or system Chrome)'); return; }
  const stale = JSON.stringify({ hash: 'old', answers: {} });
  const { page, context, problems } = await openServed(buildSpec(plan).url, { seed: { [STORE]: stale } });
  t.after(() => context.close());
  assert.equal(await staleShown(page), true, 'the stale entry is noted on load');
  await page.locator('input[name="plan-rollout"][value="approve"]').check();
  assert.equal(await staleShown(page), false, 'the save replaced the old entry, so its note is gone');
  assert.notEqual(await rawEntry(page), stale);
  assert.deepEqual(problems, []);
});

async function downloaded(page, selector) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]);
  return fs.readFileSync(await download.path(), 'utf8');
}

async function openSavedReview(t, { full = false, missEvents = false, olderEntry = false } = {}) {
  if (!await haveBrowser()) { t.skip('no browser (bundled Chromium or system Chrome)'); return null; }
  const built = buildSpec(plan);
  const author = await openServed(built.url);
  t.after(() => author.context.close());
  await author.page.locator('[data-id="owner"] [data-answer]').fill('Dana');
  await author.page.locator('[data-id="rollout"] [data-comment]').fill('Keep the rollback ready');
  await author.page.locator('[data-reviewer]').fill('Sam');
  await author.page.locator('input[name="plan-rollout"][value="approve"]').check();
  await author.page.locator('input[name="plan-verdict"][value="approve"]').check();
  const before = await exported(author.page);
  const html = await downloaded(author.page, '[data-plan-save-html]');
  const file = path.join(path.dirname(built.file), 'answered.html');
  fs.writeFileSync(file, html);
  const seed = {};
  if (olderEntry) {
    const old = JSON.parse(await rawEntry(author.page));
    delete old.edits; // Written by a page built before browser edit revisions existed.
    old.updatedAt = 1;
    old.answers.owner.text = 'Earlier owner';
    old.answers.rollout.comment = 'Earlier comment';
    old.reviewer = 'Earlier reviewer';
    old.verdict = 'not-yet';
    seed[STORE] = JSON.stringify(old);
  }
  const other = await openServed(built.url, { seed });
  t.after(() => other.context.close());
  if (full) await exhaustQuota(other.page);
  const reader = await openServed(pathToFileURL(file).href, {
    context: other.context, ...(missEvents ? { init: deafToStorage } : {}),
  });
  t.after(() => assert.deepEqual([...author.problems, ...other.problems, ...reader.problems], []));
  assert.deepEqual(await exported(reader.page), before, 'the saved file is the starting review');
  return { ...reader, other: other.page, before, html, file };
}

async function saveOwner(page, owner) {
  await page.locator('[data-id="owner"] [data-answer]').fill(owner);
  await page.waitForFunction(({ key, owner }) => JSON.parse(localStorage.getItem(key) || '{}').answers?.owner?.text === owner,
    { key: STORE, owner });
}

async function nextReviewSave(page) {
  await page.evaluate((key) => {
    window.reviewSaveSeen = false;
    const listener = (event) => {
      if (event.storageArea !== localStorage || event.key !== key) return;
      window.reviewSaveSeen = true;
      window.removeEventListener('storage', listener);
    };
    window.addEventListener('storage', listener);
  }, STORE);
  return () => page.waitForFunction(() => window.reviewSaveSeen);
}

for (const [field, selector] of [
  ['answer', '[data-id="owner"] [data-answer]'],
  ['comment', '[data-id="rollout"] [data-comment]'],
  ['reviewer', '[data-reviewer]'],
]) {
  test(`saved-file adoption receives a first-save explicit ${field} clear`, async (t) => {
    const opened = await openSavedReview(t);
    if (!opened) return;
    const { page, context, file, before } = opened;
    const writer = await openServed(pathToFileURL(file).href, { context });
    assert.deepEqual(await exported(writer.page), before, 'both tabs start from the same saved review');
    assert.equal(await rawEntry(page), null, 'neither tab has adopted the file into browser storage');
    const received = await nextReviewSave(page);
    await writer.page.locator(selector).fill('');
    await received();
    const expected = structuredClone(before);
    if (field === 'answer') {
      answer(expected, 'owner').answered = false;
      answer(expected, 'owner').text = null;
    } else if (field === 'comment') {
      answer(expected, 'rollout').comment = null;
    } else {
      expected.reviewer = '';
    }
    assert.notEqual(await rawEntry(page), null, 'the first save succeeded');
    assert.deepEqual(await exported(writer.page), expected, 'the writer cleared only the intended field');
    assert.deepEqual(await exported(page), expected, 'the other tab must receive the deliberate clear');
    assert.deepEqual(JSON.parse(await downloaded(page, '[data-plan-download]')), expected);
    await page.locator('input[name="plan-verdict"][value="approve-with-changes"]').check();
    expected.verdict = 'approve-with-changes';
    await page.reload();
    await ready(page);
    assert.deepEqual(await exported(page), expected, 'a subsequent save must not resurrect the cleared field');
    assert.deepEqual(writer.problems, []);
  });
}

// PR #13: opening a downloaded review must not turn another tab's partial save into a deletion of file answers.
for (const full of [false, true]) {
  test(`saved-file answers survive a partial cross-tab save (${full ? 'full' : 'available'} storage)`, async (t) => {
    const opened = await openSavedReview(t, { full });
    if (!opened) return;
    const { page, other, before, file, html, problems } = opened;
    assert.equal(await warningShown(page), full);
    assert.equal(await rawEntry(page), null, 'opening the file does not adopt it into storage');
    if (full) await freeQuota(other);
    await saveOwner(other, 'Riley');
    await page.waitForFunction(() => document.querySelector('[data-id="owner"] [data-answer]').value === 'Riley');
    const expected = structuredClone(before);
    answer(expected, 'owner').text = 'Riley';
    assert.deepEqual(await exported(page), expected, 'unrelated file answers are still present');
    assert.deepEqual(JSON.parse(await downloaded(page, '[data-plan-download]')), expected);
    assert.equal(fs.readFileSync(file, 'utf8'), html, 'the original HTML bytes are untouched');
    assert.equal(JSON.parse(await rawEntry(page)).answers.rollout, undefined, 'receiving is not an implicit save');
    await page.locator('input[name="plan-rollout"][value="changes"]').check();
    answer(expected, 'rollout').choice = 'changes';
    assert.equal(await warningShown(page), false);
    await page.reload();
    await ready(page);
    assert.deepEqual(await exported(page), expected, 'the first edit persists both sources of answers');
    assert.deepEqual(problems, []);
  });
}

test('saved-file adoption reads concurrent changes even if their storage event was missed', async (t) => {
  const opened = await openSavedReview(t, { missEvents: true });
  if (!opened) return;
  const { page, other, before } = opened;
  await saveOwner(other, 'Riley');
  assert.equal(answer(await exported(page), 'owner').text, 'Dana', 'the reader missed the event');
  await page.locator('input[name="plan-rollout"][value="changes"]').check();
  const expected = structuredClone(before);
  answer(expected, 'owner').text = 'Riley';
  answer(expected, 'rollout').choice = 'changes';
  await page.reload();
  await ready(page);
  assert.deepEqual(await exported(page), expected, 'the first write must not erase the unseen concurrent answer');
});

test('saved-file adoption compares changes to the older browser entry, not the file answers', async (t) => {
  const opened = await openSavedReview(t, { olderEntry: true });
  if (!opened) return;
  const { page, other, before } = opened;
  const received = await nextReviewSave(page);
  await saveOwner(other, 'Riley');
  await received();
  const expected = structuredClone(before);
  answer(expected, 'owner').text = 'Riley';
  assert.deepEqual(await exported(page), expected, 'unchanged older fields must not replace newer file answers');
  await page.locator('input[name="plan-rollout"][value="changes"]').check();
  answer(expected, 'rollout').choice = 'changes';
  await page.reload();
  await ready(page);
  assert.deepEqual(await exported(page), expected);
});

async function checkRepeatedClear(t, legacyWrite) {
  const opened = await openSavedReview(t);
  if (!opened) return;
  const { page, other, context, file, before } = opened;
  const owner = '[data-id="owner"] [data-answer]';
  const firstSave = await nextReviewSave(other);
  await page.locator(owner).fill('');
  await firstSave();
  // Age only the browser timestamp so this same answered file represents the newer review.
  await other.evaluate((key) => {
    const entry = JSON.parse(localStorage.getItem(key));
    entry.updatedAt = 1;
    localStorage.setItem(key, JSON.stringify(entry));
  }, STORE);
  const url = pathToFileURL(file).href;
  const reader = await openServed(url, { context, init: deafToStorage });
  const writer = await openServed(url, { context });
  assert.deepEqual(await exported(reader.page), before);
  assert.deepEqual(await exported(writer.page), before);
  if (legacyWrite) {
    // A pre-revision page saves a different field and drops metadata after both tabs observed the first clear.
    await other.evaluate((key) => {
      const entry = JSON.parse(localStorage.getItem(key));
      entry.answers.rollout.comment = 'Legacy note';
      delete entry.edits;
      localStorage.setItem(key, JSON.stringify(entry));
    }, STORE);
  }
  const secondSave = await nextReviewSave(other);
  await writer.page.locator(owner).fill('');
  await secondSave();
  await other.locator('input[name="plan-rollout"][value="reject"]').check();
  assert.deepEqual(await exported(reader.page), before, 'the reader missed both writes');
  await reader.page.locator('input[name="plan-verdict"][value="not-yet"]').check();
  const expected = structuredClone(before);
  answer(expected, 'owner').answered = false;
  answer(expected, 'owner').text = null;
  answer(expected, 'rollout').choice = 'reject';
  expected.verdict = 'not-yet';
  if (legacyWrite) answer(expected, 'rollout').comment = 'Legacy note';
  assert.deepEqual(JSON.parse(await downloaded(reader.page, '[data-plan-download]')), expected);
  const html = await downloaded(reader.page, '[data-plan-save-html]');
  const payload = await reader.page.evaluate((contents) =>
    JSON.parse(new DOMParser().parseFromString(contents, 'text/html').getElementById('pa-plan-saved').textContent), html);
  assert.deepEqual(Object.keys(payload).sort(), ['entry', 'export', 'savedAt', 'schema']);
  assert.equal(payload.schema, 'plan-saved/1');
  assert.deepEqual(Object.keys(payload.entry).sort(), ['answers', 'hash', 'reviewer', 'verdict']);
  assert.deepEqual(payload.export, expected);
  await reader.page.reload();
  await ready(reader.page);
  assert.deepEqual(await exported(reader.page), expected);
  assert.deepEqual([...reader.problems, ...writer.problems], []);
}
for (const legacyWrite of [false, true]) {
  test(`a newer file receives a repeated clear after missed events (${legacyWrite ? 'legacy write drops revisions' : 'current writers'})`,
    (t) => checkRepeatedClear(t, legacyWrite));
}

test('a missed edit back to the original nonempty value survives a later unrelated write', async (t) => {
  const opened = await openSavedReview(t, { olderEntry: true, missEvents: true });
  if (!opened) return;
  const { page, other, before } = opened;
  await saveOwner(other, 'Intermediate owner');
  await saveOwner(other, 'Earlier owner');
  await other.locator('input[name="plan-rollout"][value="reject"]').check();
  assert.deepEqual(await exported(page), before, 'the reader missed all three writes');
  await page.locator('input[name="plan-verdict"][value="approve-with-changes"]').check();
  const expected = structuredClone(before);
  answer(expected, 'owner').text = 'Earlier owner';
  answer(expected, 'rollout').choice = 'reject';
  expected.verdict = 'approve-with-changes';
  await page.reload();
  await ready(page);
  assert.deepEqual(await exported(page), expected, 'the older unchanged comment and reviewer stay in the file');
});

test('malformed optional revisions on an older-style write do not replace unchanged file fields', async (t) => {
  const opened = await openSavedReview(t, { olderEntry: true });
  if (!opened) return;
  const { page, other, before } = opened;
  for (const edits of [[], { 'owner.text': -1, 'rollout.comment': [], reviewer: 'invalid', verdict: 1.5 }]) {
    const received = await nextReviewSave(page);
    await other.evaluate(({ key, edits }) => {
      const entry = JSON.parse(localStorage.getItem(key));
      entry.edits = edits;
      localStorage.setItem(key, JSON.stringify(entry));
    }, { key: STORE, edits });
    await received();
    assert.deepEqual(await exported(page), before);
  }
  await saveOwner(other, 'Riley');
  await page.waitForFunction(() => document.querySelector('[data-id="owner"] [data-answer]').value === 'Riley');
  const expected = structuredClone(before);
  answer(expected, 'owner').text = 'Riley';
  assert.deepEqual(await exported(page), expected);
});

test('saved-file adoption honours later cross-tab changes and clears without clearing unrelated file fields', async (t) => {
  const opened = await openSavedReview(t);
  if (!opened) return;
  const { page, other, before } = opened;
  await saveOwner(other, 'Riley');
  await page.waitForFunction(() => document.querySelector('[data-id="owner"] [data-answer]').value === 'Riley');
  await other.locator('[data-reviewer]').fill('Lee');
  await other.locator('input[name="plan-rollout"][value="reject"]').check();
  await page.waitForFunction(() => document.querySelector('[data-reviewer]').value === 'Lee');
  assert.equal(answer(await exported(page), 'rollout').comment, answer(before, 'rollout').comment,
    'the other tab changed the choice, not the file-carried comment');
  await other.locator('[data-id="owner"] [data-answer]').fill('');
  await other.locator('[data-reviewer]').fill('');
  await other.locator('input[name="plan-verdict"][value="not-yet"]').check();
  await page.waitForFunction(() => document.querySelector('input[name="plan-verdict"][value="not-yet"]').checked);
  const state = await exported(page);
  assert.equal(answer(state, 'owner').answered, false, 'a later deletion is not replaced by the file fallback');
  assert.equal(state.reviewer, '', 'an explicitly cleared reviewer stays clear');
  assert.equal(answer(state, 'rollout').choice, 'reject');
  assert.equal(answer(state, 'rollout').comment, 'Keep the rollback ready');
  await page.locator('input[name="plan-verdict"][value="approve-with-changes"]').check();
  await page.reload();
  await ready(page);
  assert.equal(answer(await exported(page), 'owner').answered, false);
  assert.equal((await exported(page)).reviewer, '');
});

test('a failed saved-file edit protects only the edited item, including an intentional empty answer', async (t) => {
  const opened = await openSavedReview(t, { full: true });
  if (!opened) return;
  const { page, other, before } = opened;
  const observer = await openServed(page.url(), { context: opened.context });
  await page.locator('[data-id="owner"] [data-answer]').fill('');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  assert.equal(await rawEntry(page), null, 'the edit really failed to persist');
  await freeQuota(other);
  const received = await nextReviewSave(page);
  await other.locator('input[name="plan-rollout"][value="reject"]').check();
  await received();
  const state = await exported(page);
  assert.equal(answer(state, 'rollout').choice, 'reject', 'an unrelated item receives the other tab\'s edit');
  assert.equal(answer(state, 'owner').answered, false, 'the locally cleared item is still dirty');
  assert.equal(answer(state, 'rollout').comment, answer(before, 'rollout').comment);
  assert.equal(state.reviewer, before.reviewer);
  const recovered = await nextReviewSave(observer.page);
  await page.locator('input[name="plan-verdict"][value="approve-with-changes"]').check();
  await recovered();
  assert.equal(answer(await exported(observer.page), 'owner').answered, false,
    'the recovery save tells another adopting tab about the previously unsaved clear');
  assert.deepEqual(observer.problems, []);
  await page.reload();
  await ready(page);
  assert.equal(answer(await exported(page), 'owner').answered, false);
  assert.equal(answer(await exported(page), 'rollout').choice, 'reject');
});

for (const stale of [false, true]) {
  test(`a failed first edit does not erase a concurrent answer (${stale ? 'stale' : 'absent'} initial entry)`, async (t) => {
    if (!await haveBrowser()) { t.skip('no browser (bundled Chromium or system Chrome)'); return; }
    const seed = stale ? { [STORE]: JSON.stringify({ hash: 'old', answers: {} }) } : {};
    const { page, context, problems } = await openServed(buildSpec(plan).url, { seed });
    t.after(() => context.close());
    await exhaustQuota(page);
    await page.locator('input[name="plan-rollout"][value="approve"]').check();
    assert.equal(await warningShown(page), true);
    assert.equal(await rawEntry(page), seed[STORE] || null);
    const other = await openServed(page.url(), { context });
    await freeQuota(other.page);
    const received = await nextReviewSave(page);
    await saveOwner(other.page, 'Riley');
    await received();
    assert.equal(answer(await exported(page), 'owner').text, 'Riley', 'the unrelated concurrent answer is applied');
    await page.locator('input[name="plan-verdict"][value="approve"]').check();
    await page.reload();
    await ready(page);
    const state = await exported(page);
    assert.equal(answer(state, 'owner').text, 'Riley');
    assert.equal(answer(state, 'rollout').choice, 'approve');
    assert.equal(state.verdict, 'approve');
    assert.deepEqual([...problems, ...other.problems], []);
  });
}
