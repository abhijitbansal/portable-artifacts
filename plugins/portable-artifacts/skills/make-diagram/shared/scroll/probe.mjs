// Browser checks for scroll stages, run against a Playwright page (see scripts/check.mjs in make-explainer). Like
// nowrap-probe.mjs this module imports no browser library: callers pass the page. A function exported as a
// `...Probe` runs in the page through page.evaluate, so it holds no closure over this file.

/** The stops, in percent of a stage's own range, that the motion pass samples. */
export const SCROLL_STOPS = Object.freeze([0, 25, 50, 75, 100]);

const PINNED_TOLERANCE_PX = 2;
const FINAL_TOLERANCE = 0.05; // how near 1 the last sample must be, and how near 0 the first
const MOVED_MIN_SPAN = 0.01;
const FALL_TOLERANCE = 0.02; // --p only rises as the reader scrolls down; a sample this much under the one before is a fall

/**
 * Runs in the page. One entry per `.pa-stage`: { index, name, kind, top, height, pinTop, p, off, scroller, scrollTop, viewport, range }.
 * `name` is "#id" of the stage or its closest ancestor with an id, '' when none has one.
 * `top` and `pinTop` are relative to the stage's scroller (the window, or the nearest scrolling ancestor, named by `scroller`:
 * a selector, null for the window). `p` is the computed --p (1 when the page defines none). `range` is [from, to], the
 * scrollTop values at which the stage starts and ends, or null where the stage has none (a stage taken out of the pin).
 * `reelCards` is how many cards the stage's shown reel track holds (0 when it has none). `swapItems` is how many items the stage's
 * swap group holds (the captions of a diagram story, of which one shows at a time; 0 when it has none).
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
      name: el.id ? `#${el.id}` : (el.closest('[id]')?.id ? `#${el.closest('[id]').id}` : ''),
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
      swapItems: (() => {
        const first = el.querySelector('[data-pa-swap]');
        return first ? [...first.parentElement.children].filter((c) => c.hasAttribute('data-pa-swap')).length : 0;
      })(),
    };
  });
};

/**
 * Runs in the page. Every element with text of its own that a reader cannot see: [{ key, what, why }]. Hidden means
 * display none, content-visibility hidden, visibility hidden, opacity 0 through any ancestor, an element that is not
 * rendered (a closed <details>), a zero-size box, or a box wholly outside an ancestor that clips it. `key` is the closest
 * [id], the tag and the first 60 characters of the element's own text; the same element has the same key in every pass, but
 * a key is not unique (a chart ships a light, a dark and a narrow drawing with the same words), so callers compare how many
 * entries carry a key (newlyHidden), never only whether it occurs.
 * Pass a stage's 0-based index to look inside that stage only, or { index, stop } to say which stop it is scrolled to. The named
 * exceptions, each with a rule that catches a broken page:
 * - Text inside a [data-pa-swap] item is not reported while a sibling [data-pa-swap] item shows (a caption list that shows one
 *   item at a time); swapProbe and unseenCards then require that every item showed at some stop.
 * - Text inside a closed <dialog> is chrome that is out of sight by design; check.mjs opens one overlay with motion on.
 * - Text inside a [data-pa-cond] element (shown by script only while a condition holds) is not reported; check.mjs judges the
 *   condition itself (a diagram that scrolls sideways must show its cue).
 * - Text inside the deck bar is not reported: its counter is rewritten as the deck moves, so no baseline can hold its key.
 * - A scene whose host says data-scene-state="ready" (the 3D view runs) is judged as one thing, since the runtime draws its text
 *   table out of sight and closes its explore panel by design: its canvas must show, or else its table (print), and a scene with
 *   neither is reported as "3D view". One that says "fallback" (no WebGL) has its controls taken away by the runtime, so text in
 *   [data-scene-controls] is not reported there; its table is judged like any text, and so is a scene in any other state.
 * - An entry carries `arrives: true` when it is inside a [data-st-mark] element (a chart's marks and value labels arrive over
 *   the scroll) or clipped by the diagram's own svg (the story camera has not brought it into frame yet); settleStop excuses
 *   them before the last stop only, where the whole chart and the whole diagram show.
 * - An entry clipped inside a reel card carries `card`; see settleReels.
 */
export const hiddenTextProbe = (which) => {
  // `which` is a stage's 0-based index, or { index, stop }: the stop (0 to 100) the stage is scrolled to, when the caller knows it.
  const stageIndex = which !== null && typeof which === 'object' ? which.index : which;
  const atStop = which !== null && typeof which === 'object' ? which.stop : undefined;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TITLE', 'HEAD', 'META', 'LINK']);
  const FADED = 0.01;
  // Text at a stop is meant to be fully opaque. A reading a little under 1 is a fade caught in its last frames (the runs wait for
  // a section's rise to reach 0.99), so 0.95 is the line: text drawn at less than that is reported as faded.
  const MIN_OPACITY = 0.95;
  const MIN_SHOWN_PX = 4; // a box smaller than this in either direction is visually hidden, not shown (a screen-reader-only caption)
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
      // A scroll container reaches what lies after its start, never what lies before it: text moved above or left of the
      // origin of the container that scrolls it cannot be scrolled to.
      if (roll.x || roll.y) {
        const edge = a.getBoundingClientRect();
        const startY = edge.top + a.clientTop - a.scrollTop;
        const startX = edge.left + a.clientLeft - a.scrollLeft;
        if ((roll.y && rects.every((r) => r.bottom <= startY)) || (roll.x && rects.every((r) => r.right <= startX))) return `before the start of ${describe(a)}`;
      }
      reach.x = reach.x || roll.x;
      reach.y = reach.y || roll.y;
      if (!live.x && !live.y) continue;
      const box = a.getBoundingClientRect();
      if (!rects.some((r) => inside(r, box, live))) {
        lastClipper = a;
        return `clipped by ${describe(a)}`;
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
    // A diagram dims the nodes and edges that are not on the beat it is showing (its player's own design), so its labels may be
    // drawn under MIN_OPACITY; text of a diagram that is not drawn at all (up to FADED) is still reported above. A deck slide that
    // the next one is covering recedes by design (the `scale` transition dims it to 0.7 and then 0.4), so a slide of a stages deck is
    // the other exception, but only at a stop above 0: at its own 0 % stop nothing is covering it, and one that is not drawn at all is
    // still reported.
    const covered = atStop !== 0 && el.closest('[data-pa-stage="cover"]') !== null;
    if (up.opacity < MIN_OPACITY && !covered && !el.closest('svg.pa-diagram')) return `opacity ${Number(up.opacity.toFixed(2))}`;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility()) return 'not rendered';
    if (cs.display === 'contents') return null;
    const rects = [...el.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    if (rects.length === 0) return 'zero-size box';
    return clippedBy(el, rects);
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
    if (up.blocked !== null || styleOf(el).visibility !== 'visible' || up.opacity <= FADED) return false;
    return [...el.getClientRects()].some((r) => r.width >= MIN_SHOWN_PX && r.height >= MIN_SHOWN_PX);
  };
  const swappedOut = (el) => {
    const item = el.closest('[data-pa-swap]');
    return item !== null && item.parentElement !== null && [...item.parentElement.children].some((s) => s !== item && s.hasAttribute('data-pa-swap') && shownNow(s));
  };
  const found = [];
  const scope = stageIndex === undefined ? document.body : document.querySelectorAll('.pa-stage')[stageIndex];
  for (const el of scope ? scope.querySelectorAll('*') : []) {
    if (SKIP.has(el.tagName.toUpperCase())) continue;
    const text = ownText(el);
    if (text === '') continue;
    // A closed <dialog> is chrome that is out of sight by design, and a viewer inside it may repaint its text as a stage
    // moves (a diagram's transport line), so its text is never part of what a pass compares.
    if (el.closest('dialog:not([open])')) continue;
    // [data-pa-cond] marks text that script shows only while a condition holds (a cue for a drawing that scrolls sideways).
    if (el.closest('[data-pa-cond]')) continue;
    // The deck bar's counter is rewritten as the deck moves, so its text has no stable key.
    if (el.closest('.deck-bar')) continue;
    // A scene's chrome does not exist before the view starts, so no baseline holds it. A running scene is judged as a whole below.
    const sceneState = el.closest('[data-pa-scene]')?.getAttribute('data-scene-state');
    if (sceneState === 'ready' || (sceneState === 'fallback' && el.closest('[data-scene-controls]'))) continue;
    lastClipper = null;
    const reason = why(el);
    if (!reason || swappedOut(el)) continue;
    const entry = { key: `${el.closest('[id]')?.id ?? ''}|${el.tagName.toLowerCase()}|${text.slice(0, 60)}`, what: `${describe(el)} "${text.slice(0, 40)}"`, why: reason };
    const card = reason.startsWith('clipped by') ? cardOf(el) : null;
    // Arrives over the scroll: a chart's marks and value labels, and a diagram's text that its camera has not brought into frame yet.
    const arrives = el.closest('[data-st-mark]') !== null || (lastClipper !== null && lastClipper.matches('svg.pa-diagram'));
    found.push({ ...entry, ...(card === null ? {} : { card }), ...(arrives ? { arrives } : {}) });
  }
  for (const host of scope ? scope.querySelectorAll('[data-pa-scene][data-scene-state="ready"]') : []) {
    const reason = why(host.querySelector('canvas') ?? host);
    const table = host.querySelector('[data-scene-fallback]');
    if (reason && !(table && shownNow(table))) found.push({ key: `${host.id}|scene|3D view`, what: `${describe(host)} "3D view"`, why: reason });
  }
  return found;
};

/**
 * Runs in the page. How a stage's swap group (the [data-pa-swap] captions of a diagram story, shown one at a time) looks right now:
 * { count, keys }, the number of items in the group and the "0:i" key of each item that shows (a box of at least 4 by 4 px that is
 * not faded or hidden). { count: 0, keys: [] } for a stage with none. The motion pass unions `keys` over the stops and names the
 * items that never showed (unseenCards).
 */
export const swapProbe = (stageIndex) => {
  const stage = document.querySelectorAll('.pa-stage')[stageIndex];
  const items = stage ? [...stage.querySelectorAll('[data-pa-swap]')] : [];
  if (items.length === 0) return { count: 0, keys: [] };
  const group = items[0].parentElement;
  const siblings = items.filter((el) => el.parentElement === group);
  const shown = (el) => {
    let opacity = 1;
    for (let a = el; a && a.nodeType === 1; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.display === 'none' || cs.contentVisibility === 'hidden') return false;
      opacity *= Number(cs.opacity);
    }
    return getComputedStyle(el).visibility === 'visible' && opacity > 0.01 && [...el.getClientRects()].some((r) => r.width >= 4 && r.height >= 4);
  };
  return { count: siblings.length, keys: siblings.flatMap((el, i) => (shown(el) ? [`0:${i}`] : [])) };
};

/**
 * Runs in the page. What lies over a stage's text that must be clear by now (hit-testing is not attempted): the story haze (the
 * ::after of every `.sec.in`, opacity 1 until the section's reveal ends, 0 after) and, for the 0-based stage index of a deck
 * slide at its first stop, that slide's own veil. [{ what, opacity }] for each one still above 0.01.
 */
export const veilProbe = (stageIndex) => {
  const found = [];
  const describe = (el) => `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : el.classList.length ? `.${el.classList[0]}` : ''}>`;
  if (document.documentElement.classList.contains('rise-ready')) {
    for (const sec of document.querySelectorAll('.sec.in')) {
      const cs = getComputedStyle(sec, '::after');
      if (cs.content !== 'none' && cs.display !== 'none' && Number(cs.opacity) > 0.01) found.push({ what: `the haze over ${describe(sec)}`, opacity: Number(cs.opacity) });
    }
  }
  const slide = stageIndex === undefined ? null : document.querySelectorAll('.pa-stage')[stageIndex];
  const veil = slide ? slide.querySelector(':scope > .slide-veil') : null;
  if (veil && getComputedStyle(veil).display !== 'none' && Number(getComputedStyle(veil).opacity) > 0.01) found.push({ what: `the veil of ${describe(slide)}`, opacity: Number(getComputedStyle(veil).opacity) });
  return found;
};

/**
 * Runs in the page. What lies over the heading of the 0-based stage `stageIndex` right now: [{ what, by }], empty when the first heading
 * (h1, h2 or h3) that shows is what the browser's hit test finds at its centre, or one of its own children. One point per heading, so
 * this is a smoke test for a layer drawn over the text and not a proof that all the text can be read. It sees only what takes pointer
 * events: a cover with `pointer-events: none` (the story haze, a decorative wash) is invisible to it, and veilProbe names the ones the
 * page itself draws. A heading whose centre is outside the window is skipped.
 */
export const coverProbe = (stageIndex) => {
  const stage = document.querySelectorAll('.pa-stage')[stageIndex];
  if (!stage) return [];
  const describe = (el) => `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : el.classList.length ? `.${el.classList[0]}` : ''}>`;
  const heading = [...stage.querySelectorAll('h1, h2, h3')].find((h) => {
    const r = h.getBoundingClientRect();
    return h.getClientRects().length > 0 && r.width > 4 && r.height > 4 && getComputedStyle(h).visibility === 'visible' && Number(getComputedStyle(h).opacity) > 0.01;
  });
  if (!heading) return [];
  const r = heading.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return [];
  const top = document.elementFromPoint(x, y);
  if (top === null || heading.contains(top)) return [];
  return [{ what: describe(heading), by: describe(top) }];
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
    const within = (r) => r.left >= box.left - TOLERANCE && r.right <= box.right + TOLERANCE && r.top >= box.top - TOLERANCE && r.bottom <= box.bottom + TOLERANCE;
    const hasOwnText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim() !== '');
    [...track.children].forEach((card, c) => {
      const r = card.getBoundingClientRect();
      if (!(r.width > 0 && within(r))) return;
      // The card's box is not enough: its text must lie inside the pin too (a card whose paragraphs are moved out of it is not whole).
      const texts = [card, ...card.querySelectorAll('*')].filter((el) => hasOwnText(el) && el.getClientRects().length > 0);
      if (texts.every((el) => [...el.getClientRects()].every(within))) found.push(`${t}:${c}`);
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

/**
 * The entries of `found` that the baseline does not account for (both are hiddenTextProbe results). A key is the closest id,
 * the tag and the start of the text, and a page repeats it (a chart's light, dark and narrow drawings carry the same labels, one
 * shown and the rest hidden), so the baseline excuses only as many entries per key as it holds: with two hidden twins in the
 * baseline, a third entry with that key is the visible drawing that has just vanished.
 */
export function newlyHidden(found, baseline) {
  const excused = new Map();
  for (const entry of baseline) excused.set(entry.key, (excused.get(entry.key) ?? 0) + 1);
  return found.filter((entry) => {
    const left = excused.get(entry.key) ?? 0;
    if (left === 0) return true;
    excused.set(entry.key, left - 1);
    return false;
  });
}

/**
 * What a hiddenTextProbe result still counts as hidden when the reader is `stop` percent through a stage: marks and value labels
 * of a chart that arrive over the scroll (`arrives`) may be hidden before the last stop, never at it; then the reel rule
 * (settleReels) with the cards that were whole at some stop of that stage.
 */
export function settleStop(found, stop, seen) {
  return settleReels(found.filter((entry) => !(entry.arrives === true && stop < 100)), seen);
}

/** The stops, in percent of a stage's range, that show each of `count` swap items at least once: three per item, so an item that holds a tenth of the range is hit. */
export function swapStops(count) {
  if (!(count >= 2)) return [];
  const n = count * 3;
  return Array.from({ length: n }, (_, i) => Math.round((i / (n - 1)) * 1e6) / 1e4);
}

/**
 * Runs in the page. Elements inside a stage or a deck whose computed position is sticky or fixed: [{ what, position }].
 * A deck slide (a cover stage) scrolls inside itself, so a table head or a checklist bar that sticks inside it moves with
 * the slide and pins nothing: a sticky element inside a slide is not reported (the slide itself is). A fixed one is, wherever
 * it sits: fixed escapes the slide. The deck's own chrome (progress bar, counter, outline, theme button) sits beside the deck, not in it.
 */
export const stuckProbe = () => {
  const describe = (el) => `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : el.classList.length ? `.${el.classList[0]}` : ''}>`;
  const found = [];
  for (const el of document.querySelectorAll('.pa-stage, .pa-stage *, [data-deck], [data-deck] *')) {
    const { position } = getComputedStyle(el);
    // Only a table head or a bar that sticks is excused inside a slide (it moves with the slide); fixed escapes the slide, so it is judged there too.
    if (position === 'sticky' && el.parentElement?.closest('[data-pa-stage="cover"], [data-deck] > .slide')) continue;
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
  const stalled = values.length > 0 && Math.max(...values) - Math.min(...values) < MOVED_MIN_SPAN;
  if (stalled) found.push(`${label} (motion): stage ${n} did not move: --p stayed at ${shown(values[0])} across its five stops`);
  for (const s of samples) {
    if (s.stop > 0 && s.stop < 100 && Number.isFinite(s.pinTop) && Math.abs(s.pinTop) > PINNED_TOLERANCE_PX) {
      found.push(`${label} (motion): stage ${n} is not pinned at ${s.stop}% of its range`);
    }
  }
  // A stage that stalled has said so; one that moves must start at 0 and only rise (the stall already covers a stage stuck at one value).
  if (!stalled && values[0] !== undefined && Math.abs(values[0]) > FINAL_TOLERANCE) found.push(`${label} (motion): stage ${n} starts at --p ${shown(values[0])}, expected 0`);
  for (let i = 1; !stalled && i < samples.length; i++) {
    if (values[i] < values[i - 1] - FALL_TOLERANCE) found.push(`${label} (motion): stage ${n} --p falls from ${shown(values[i - 1])} at ${samples[i - 1].stop}% to ${shown(values[i])} at ${samples[i].stop}% of its range`);
  }
  const last = values.at(-1);
  if (last !== undefined && Math.abs(last - 1) > FINAL_TOLERANCE) found.push(`${label} (motion): stage ${n} ends at --p ${shown(last)}, expected 1`);
  return found;
}
