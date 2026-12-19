// Before a sign-in is saved: open the start address once in the bundled browser with the copied state, the way scout would, and say
// whether it still gets in. Pure mapping plus one visit through scout's own visitPage; the printed texts hold fixed words, origins and
// the wall reason (through agentText), never a stored value.
import { visitPage } from './scout-page.mjs';
import { agentText } from '../../shared/agent-text.mjs';
import { isSignInPath } from './wall.mjs';
import { launchBrowser, liveBrowsers } from './browser.mjs';
import { NothingSaved } from './session-store.mjs';

// Not the scout and take size (viewport.mjs, 1440x810 by default): this check keeps its own 1280x720 page.
const DEFAULT_VIEWPORT = { width: 1280, height: 720 };
const LEFT_TO = 'left to ';
const WALL_MAX = 200;

/** A start address that is itself a sign-in page cannot be checked: it would refuse by design. */
export const shouldCheck = (url) => !isSignInPath(url);

/** What a visitPage result means for the save: save it, refuse it, or save it with a warning. */
export function signInOutcome(result) {
  if (result.ok) return { action: 'save' };
  if (result.wall === 'not signed in') return { action: 'refuse', reason: 'not signed in' };
  if (typeof result.wall === 'string' && result.wall.startsWith(LEFT_TO)) return { action: 'refuse', reason: 'left', to: result.wall.slice(LEFT_TO.length) };
  return { action: 'warn', reason: agentText(String(result.wall), { max: WALL_MAX }) };
}

/** One signed-in visit of `url` in `browser` with the copied `state`. It uses no picture, so it takes none. */
export async function checkSignIn({ browser, url, origins, state, viewport = DEFAULT_VIEWPORT, visit = visitPage }) {
  return signInOutcome(await visit(browser, { url, origins, viewport, state, id: 'start', picture: false }));
}

export const unconfirmedLine = (reason) => `saved, but could not confirm the sign-in: ${reason}`;

/** The refusal text of `from-chrome` for a refuse outcome (the person fixes it in Chrome). */
export const fromChromeRefusal = (origins) => (outcome) => outcome.reason === 'left'
  ? `the start page went to ${outcome.to}, likely a sign-in there: sign in to the site in Chrome, then run this again`
  : `not signed in to ${origins.join(', ')} in Chrome? sign in there, then run this again`;

/** The refusal text of `login` for a refuse outcome (the person fixes it in the window, before closing it). */
export const loginRefusal = (origins) => (outcome) => outcome.reason === 'left'
  ? `the start page went to ${outcome.to}, likely a sign-in there: sign in before closing the window, then run this again`
  : `the start page still asks for a sign-in at ${origins.join(', ')}: sign in before closing the window, then run this again`;

/**
 * The one step both commands run after the state is read and before it is saved. Null: save, say nothing. A line: save, then print it.
 * A refusal throws NothingSaved with `refuse(outcome)`. The check opens a browser of its own, closed on every path; with another headless
 * browser live it launches nothing (one at a time) and warns instead. A check that cannot run (pgrep, launch or the visit throws) also
 * warns, so a sign-in is never lost to it.
 */
export async function verifyBeforeSave({ url, origins, state, refuse, launch = launchBrowser, live = liveBrowsers, check = checkSignIn }) {
  if (!shouldCheck(url)) return null;
  // A check that cannot run (no pgrep, no browser, a crash) is an unclear result: the sign-in is saved with a warning, never lost.
  // The error is not printed: it can hold what the browser said about the copied state.
  const couldNotRun = unconfirmedLine('the check could not run');
  let busy;
  try {
    busy = live().length > 0;
  } catch {
    return couldNotRun; // fails closed for launching: nothing starts
  }
  if (busy) return unconfirmedLine('a headless browser is running');
  let outcome;
  try {
    const browser = await launch();
    try {
      outcome = await check({ browser, url, origins, state });
    } finally {
      await browser.close().catch(() => {});
    }
  } catch {
    return couldNotRun;
  }
  if (outcome.action === 'refuse') throw new NothingSaved(refuse(outcome));
  return outcome.action === 'warn' ? unconfirmedLine(outcome.reason) : null;
}
