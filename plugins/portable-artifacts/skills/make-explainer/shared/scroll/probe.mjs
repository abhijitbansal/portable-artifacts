// Browser checks for scroll stages, run against a Playwright page (see scripts/check.mjs in make-explainer). Like
// nowrap-probe.mjs this module imports no browser library: callers pass the page. A function exported as a
// `...Probe` runs in the page through page.evaluate, so it holds no closure over this file.

/** The stops, in percent of a stage's own range, that the motion pass samples. */
export const SCROLL_STOPS = Object.freeze([0, 25, 50, 75, 100]);

const PINNED_TOLERANCE_PX = 2;
const FINAL_TOLERANCE = 0.05;
const MOVED_MIN_SPAN = 0.01;

/**
 * Runs in the page. One entry per `.pa-stage`: { index, kind, top, height, pinTop, p, off, scroller, scrollTop, viewport, range }.
 * `top` and `pinTop` are relative to the stage's scroller (the window, or the nearest scrolling ancestor, named by `scroller`:
 * a selector, null for the window). `p` is the computed --p (1 when the page defines none). `range` is [from, to], the
 * scrollTop values at which the stage starts and ends, or null where the stage has none (a stage taken out of the pin).
 * `reelCards` is how many cards the stage's shown reel track holds (0 when it has none).
 */
export const stagesProbe = () => {
  const selectorOf = (el) => (el.id ? `#${el.id}` : el.classList.length ? `.${el.classList[0]}` : el.tagName.toLowerCase());
  const scrollerOf = (el) => {
    for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      const overflow = getComputedStyle(a).overflowY;
      if ((overflow === 'auto' || overflow === 'scroll') && a.scrollHeight > a.clientHeight + 1) return a;
    }
    return null;
  };
  return [...document.querySelectorAll('.pa-stage')].map((el, index) => {
    const kind = el.getAttribute('data-pa-stage') || 'pin';
    const pin = el.querySelector('.pa-pin');
    const scroller = scrollerOf(el);
    const base = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
    const scrollTop = scroller ? scroller.scrollTop : window.scrollY;
    const viewport = scroller ? scroller.clientHeight : window.innerHeight;
    const rect = el.getBoundingClientRect();
    const raw = parseFloat(getComputedStyle(el).getPropertyValue('--p'));
    const off = el.classList.contains('pa-off');
    let range = null;
    if (!off && kind === 'pin') {
      const from = rect.top - base + scrollTop;
      range = rect.height > viewport ? [from, from + rect.height - viewport] : null;
    } else if (!off && kind === 'cover' && el.nextElementSibling) {
      const from = el.nextElementSibling.getBoundingClientRect().top - base + scrollTop - viewport;
      range = [from, from + viewport];
    }
    return {
      index,
      kind,
      top: rect.top - base,
      height: rect.height,
      pinTop: (pin ?? el).getBoundingClientRect().top - base,
      p: Number.isFinite(raw) ? raw : 1,
      off,
      scroller: scroller ? selectorOf(scroller) : null,
      scrollTop,
      viewport,
      range,
      reelCards: [...el.querySelectorAll('[data-pa-reel]')].find((t) => t.getClientRects().length > 0)?.children.length ?? 0,
    };
  });
};

/**
 * Runs in the page. Every element with text of its own that a reader cannot see: [{ key, what, why }]. Hidden means
 * display none, content-visibility hidden, visibility hidden, opacity 0 through any ancestor, an element that is not
 * rendered (a closed <details>), a zero-size box, or a box wholly outside an ancestor that clips it. `key` is the closest
 * [id], the tag and the first 60 characters of the element's own text, so the same element has the same key in every pass.
 * Text inside a [data-pa-swap] item is not reported while a sibling [data-pa-swap] item shows (a caption list that shows one
 * item at a time). Text inside a closed <dialog>, or inside a [data-pa-cond] element (shown by script only while a condition holds),
 * is not reported at all.
 */
export const hiddenTextProbe = () => {
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TITLE', 'HEAD', 'META', 'LINK']);
  const FADED = 0.01;
  const styles = new Map();
  const styleOf = (el) => {
    if (!styles.has(el)) styles.set(el, getComputedStyle(el));
    return styles.get(el);
  };
  const chain = new Map(); // element -> { opacity, blocked } from the element and every ancestor
  const chainOf = (el) => {
    if (!el || el.nodeType !== 1) return { opacity: 1, blocked: null };
    if (chain.has(el)) return chain.get(el);
    const up = chainOf(el.parentElement);
    const cs = styleOf(el);
    const blocked = up.blocked ?? (cs.display === 'none' ? 'display none' : cs.contentVisibility === 'hidden' ? 'content-visibility hidden' : null);
    const value = { opacity: up.opacity * Number(cs.opacity), blocked };
    chain.set(el, value);
    return value;
  };
  const describe = (el) => `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : el.classList.length ? `.${el.classList[0]}` : ''}>`;
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(' ').replace(/\s+/g, ' ').trim();
  const clips = (cs) => ({ x: cs.overflowX === 'hidden' || cs.overflowX === 'clip', y: cs.overflowY === 'hidden' || cs.overflowY === 'clip' });
  const scrolls = (cs) => ({ x: cs.overflowX === 'auto' || cs.overflowX === 'scroll', y: cs.overflowY === 'auto' || cs.overflowY === 'scroll' });
  const inside = (rect, box, axes) => (!axes.x || (rect.right > box.left && rect.left < box.right)) && (!axes.y || (rect.bottom > box.top && rect.top < box.bottom));
  // The ancestor whose clip hides all of the element's boxes. A fixed element escapes every clip; an absolute one only
  // those between it and its containing block. On an axis where a scroll container (overflow auto or scroll) sits between
  // the element and a clipping ancestor, the reader scrolls the element into view: that clip hides nothing, so a deck's
  // later slides are not "clipped by <body>" just because the deck is scrolled to its first slide.
  let lastClipper = null; // the element behind the most recent "clipped by", for the reel card note below
  const clippedBy = (el, rects) => {
    lastClipper = null;
    let skipping = false;
    let own = styleOf(el).position;
    if (own === 'fixed') return null;
    skipping = own === 'absolute';
    const reach = { x: false, y: false };
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = styleOf(a);
      if (skipping) {
        if (cs.position !== 'static') skipping = false;
        else continue;
      }
      if (cs.position === 'fixed') return null;
      const axes = clips(cs);
      const live = { x: axes.x && !reach.x, y: axes.y && !reach.y };
      const roll = scrolls(cs);
      reach.x = reach.x || roll.x;
      reach.y = reach.y || roll.y;
      if (!live.x && !live.y) continue;
      const box = a.getBoundingClientRect();
      if (!rects.some((r) => inside(r, box, live))) {
        lastClipper = a;
        return describe(a);
      }
      if (cs.position === 'absolute') skipping = true;
    }
    return null;
  };
  const why = (el) => {
    const up = chainOf(el);
    if (up.blocked) return up.blocked;
    const cs = styleOf(el);
    if (cs.visibility === 'hidden' || cs.visibility === 'collapse') return 'visibility hidden';
    if (up.opacity <= FADED) return 'opacity 0';
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility()) return 'not rendered';
    if (cs.display === 'contents') return null;
    const rects = [...el.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    if (rects.length === 0) return 'zero-size box';
    const by = clippedBy(el, rects);
    return by ? `clipped by ${by}` : null;
  };
  // An element inside a reel card (the card list marked data-pa-reel) that is clipped by that stage's own pin is noted with its
  // card, "track:card" counted in document order, so the caller can excuse it when the card was whole at some stop.
  const tracks = [...document.querySelectorAll('[data-pa-reel]')];
  const cardOf = (el) => {
    const card = el.closest('[data-pa-reel] > *');
    if (!card || !lastClipper || !lastClipper.classList.contains('pa-pin') || !lastClipper.contains(card.parentElement)) return null;
    return `${tracks.indexOf(card.parentElement)}:${[...card.parentElement.children].indexOf(card)}`;
  };
  // An item of a swap group (a [data-pa-swap] caption among its siblings, shown one at a time as a stage moves) is not hidden
  // text while another item of its group shows. A group with nothing showing is still reported.
  const shownNow = (el) => {
    const up = chainOf(el);
    return up.blocked === null && styleOf(el).visibility === 'visible' && up.opacity > FADED && el.getClientRects().length > 0;
  };
  const swappedOut = (el) => {
    const item = el.closest('[data-pa-swap]');
    return item !== null && item.parentElement !== null && [...item.parentElement.children].some((s) => s !== item && s.hasAttribute('data-pa-swap') && shownNow(s));
  };
  const found = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (SKIP.has(el.tagName.toUpperCase())) continue;
    const text = ownText(el);
    if (text === '') continue;
    // A closed <dialog> is chrome that is out of sight by design, and a viewer inside it may repaint its text as a stage
    // moves (a diagram's transport line), so its text is never part of what a pass compares.
    if (el.closest('dialog:not([open])')) continue;
    // [data-pa-cond] marks text that script shows only while a condition holds (a cue for a drawing that scrolls sideways).
    if (el.closest('[data-pa-cond]')) continue;
    lastClipper = null;
    const reason = why(el);
    if (!reason || swappedOut(el)) continue;
    const entry = { key: `${el.closest('[id]')?.id ?? ''}|${el.tagName.toLowerCase()}|${text.slice(0, 60)}`, what: `${describe(el)} "${text.slice(0, 40)}"`, why: reason };
    const card = reason.startsWith('clipped by') ? cardOf(el) : null;
    found.push(card === null ? entry : { ...entry, card });
  }
  return found;
};

/**
 * Runs in the page. The reel cards that are wholly inside their pin right now, as "track:card" keys (document order; a track
 * that is not shown, such as the hidden twin of a Simple English pair, has none). A reel card is excused for being clipped
 * only if it was whole at some stop, so the motion pass collects these at every stop. Pass a stage's 0-based index to look
 * at that stage's reel only; the track numbers stay those of the whole document.
 */
export const reelCardsProbe = (stageIndex) => {
  const TOLERANCE = 2;
  const found = [];
  const stage = stageIndex === undefined ? null : document.querySelectorAll('.pa-stage')[stageIndex];
  [...document.querySelectorAll('[data-pa-reel]')].forEach((track, t) => {
    const pin = track.closest('.pa-pin');
    if (!pin || track.getClientRects().length === 0 || (stage && !stage.contains(track))) return;
    const box = pin.getBoundingClientRect();
    [...track.children].forEach((card, c) => {
      const r = card.getBoundingClientRect();
      if (r.width > 0 && r.left >= box.left - TOLERANCE && r.right <= box.right + TOLERANCE && r.top >= box.top - TOLERANCE && r.bottom <= box.bottom + TOLERANCE) found.push(`${t}:${c}`);
    });
  });
  return found;
};

/** Of the `count` cards of one reel, the 0-based indexes that `keys` (reelCardsProbe results for that reel's stage) never list. */
export function unseenCards(count, keys) {
  const list = [...keys];
  const track = list.length > 0 ? list[0].split(':')[0] : null;
  const whole = new Set(list.filter((key) => key.split(':')[0] === track).map((key) => Number(key.split(':')[1])));
  return Array.from({ length: count }, (_, i) => i).filter((i) => !whole.has(i));
}

/** The stops, in percent of a stage's own range, at which each of `count` reel cards is whole: p = i / (n - 1). None for fewer than two. */
export function reelStops(count) {
  if (!(count >= 2)) return [];
  return Array.from({ length: count }, (_, i) => Math.round((i / (count - 1)) * 1e6) / 1e4);
}

/**
 * `found` (a hiddenTextProbe result) without the entries clipped inside a reel card that `seen` (an array or Set of
 * "track:card" keys from reelCardsProbe) says was wholly in view at some stop. A card that was never whole stays reported;
 * so does anything hidden any other way (opacity, display) and anything clipped outside a card.
 */
export function settleReels(found, seen) {
  const whole = new Set(seen);
  return found.filter((entry) => !(entry.card !== undefined && entry.why.startsWith('clipped by') && whole.has(entry.card)));
}

/** The entries of `found` whose key is not in `baseline` (both are hiddenTextProbe results). */
export function newlyHidden(found, baseline) {
  const known = new Set(baseline.map((entry) => entry.key));
  return found.filter((entry) => !known.has(entry.key));
}

/**
 * Runs in the page. Elements inside a stage or a deck whose computed position is sticky or fixed: [{ what, position }].
 * A deck slide (a cover stage) scrolls inside itself, so a table head or a checklist bar that sticks inside it moves with
 * the slide and pins nothing: only the slide itself is judged, never what it holds. The deck's own chrome (progress bar,
 * counter, outline, theme button) sits beside the deck, not in it.
 */
export const stuckProbe = () => {
  const describe = (el) => `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : el.classList.length ? `.${el.classList[0]}` : ''}>`;
  const found = [];
  for (const el of document.querySelectorAll('.pa-stage, .pa-stage *, [data-deck], [data-deck] *')) {
    if (el.parentElement?.closest('[data-pa-stage="cover"], [data-deck] > .slide')) continue;
    const { position } = getComputedStyle(el);
    if (position === 'sticky' || position === 'fixed') found.push({ what: describe(el), position });
  }
  return found;
};

/**
 * Scroll to `top` (px) in half-viewport steps, two animation frames per step, so code that reacts to scrolling sees the
 * positions between. `scroller` is a selector, or null for the window. It stops early when the scroller cannot move further.
 */
export async function scrollTo(page, { scroller = null, top }) {
  await page.evaluate(async ({ scroller: selector, top: target }) => {
    const el = selector ? document.querySelector(selector) : null;
    const at = () => (el ? el.scrollTop : window.scrollY);
    const height = el ? el.clientHeight : window.innerHeight;
    const set = (y) => (el ? el.scrollTo({ top: y, behavior: 'instant' }) : window.scrollTo({ top: y, behavior: 'instant' }));
    const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    for (let guard = 0; guard < 600 && Math.abs(at() - target) > 1; guard++) {
      const before = at();
      const distance = target - before;
      set(Math.abs(distance) <= height / 2 ? target : before + Math.sign(distance) * (height / 2));
      await frames();
      if (at() === before) break; // the end of the scroller
    }
    await frames();
  }, { scroller, top });
}

const shown = (v) => String(Number(v.toFixed(2)));

/**
 * Problems for one stage from its samples at the five stops: [{ stop, p, pinTop }]. `index` is the stage's 0-based index;
 * messages say stage index + 1. A stage taken out of the pin (pa-off) is not passed in.
 */
export function stopProblems(label, index, samples) {
  const n = index + 1;
  const found = [];
  const values = samples.map((s) => (Number.isFinite(s.p) ? s.p : 1));
  if (values.length > 0 && Math.max(...values) - Math.min(...values) < MOVED_MIN_SPAN) {
    found.push(`${label} (motion): stage ${n} did not move: --p stayed at ${shown(values[0])} across its five stops`);
  }
  for (const s of samples) {
    if (s.stop > 0 && s.stop < 100 && Number.isFinite(s.pinTop) && Math.abs(s.pinTop) > PINNED_TOLERANCE_PX) {
      found.push(`${label} (motion): stage ${n} is not pinned at ${s.stop}% of its range`);
    }
  }
  const last = values.at(-1);
  if (last !== undefined && Math.abs(last - 1) > FINAL_TOLERANCE) found.push(`${label} (motion): stage ${n} ends at --p ${shown(last)}, expected 1`);
  return found;
}
