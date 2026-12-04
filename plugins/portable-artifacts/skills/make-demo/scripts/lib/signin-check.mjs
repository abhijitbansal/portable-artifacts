// Before a sign-in is saved: open the start address once in the bundled browser with the copied state, the way scout would, and say
// whether it still gets in. Pure mapping plus one visit through scout's own visitPage; the printed texts hold fixed words, origins and
// wall kinds, never page text or a stored value.
import { visitPage } from './scout-page.mjs';
import { isSignInPath, wallKind } from './wall.mjs';

// The same size scout-run.mjs and take-run.mjs use.
const DEFAULT_VIEWPORT = { width: 1280, height: 720 };
const LEFT_TO = 'left to ';

/** A start address that is itself a sign-in page cannot be checked: it would refuse by design. */
export const shouldCheck = (url) => !isSignInPath(url);

/** What a visitPage result means for the save: save it, refuse it, or save it with a warning. */
export function signInOutcome(result) {
  if (result.ok) return { action: 'save' };
  if (result.wall === 'not signed in') return { action: 'refuse', reason: 'not signed in' };
  if (typeof result.wall === 'string' && result.wall.startsWith(LEFT_TO)) return { action: 'refuse', reason: 'left', to: result.wall.slice(LEFT_TO.length) };
  return { action: 'warn', kind: wallKind(result.wall) };
}

/** One signed-in visit of `url` in `browser` with the copied `state`. */
export async function checkSignIn({ browser, url, origins, state, viewport = DEFAULT_VIEWPORT, visit = visitPage }) {
  return signInOutcome(await visit(browser, { url, origins, viewport, state, signedIn: true, id: 'start', mask: [] }));
}

export const unconfirmedLine = (kind) => `saved, but could not confirm the sign-in: ${kind}`;
