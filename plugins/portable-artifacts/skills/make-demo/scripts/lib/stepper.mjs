// Stepped page clock: the page's own time (Date, performance.now, timers, requestAnimationFrame) and its animations move only
// when step() says so, so the same steps give the same frames.
//
// How: Playwright's clock is stopped and run for one frame at a time. The animation timeline is frozen over CDP
// (Animation.setPlaybackRate 0, kept across navigations), and after each clock run every running animation on the document
// timeline, in every frame and every open shadow root, gains the frame's time. No animation is ever paused by us, so a pause,
// a seek, a replay or a rate change made by the page behaves as it would. Chromium's virtual time was tried and rejected: it
// moves neither CSS animations nor requestAnimationFrame, and a busy wait hangs it.
//
// Limits a test shows:
//  - A page that blocks its thread waiting for Date.now() never ends: each step has a deadline, and past it the context is
//    closed and step() throws StepTimeout (settle() returns it as capped, reason 'stuck').
//  - report() names what still runs in real time: workers, playing video, animated images, SMIL, Web Audio, closed shadow
//    roots and smooth scrolling. None of them is stepped.
//  - A document loaded after film time T sees performance.now() near T and Date.now() at startTime + 1000 + T.
//  - Not tested: a cross-site (out-of-process) frame. It is frozen through its own CDP session, but loopback frames share a
//    process, so no fixture reaches that path.

const CLOCK_LEAD_MS = 1000;
const NETWORK_WAIT_MS = 2000;
const OLD_REQUEST_MS = 2000;
const NETWORK_POLL_MS = 5;
const STEP_DEADLINE_MS = 4000;
const CLOSE_GRACE_MS = 5000;
const SHORT_TIMER_MS = 2000;
const MS_PER_SECOND = 1000;
const SETTLE_SECONDS = 1;
const SETTLE_CAP_SECONDS = 8;
const SETTLE_REAL_CAP_MS = 20000;
const SETTLE_SHOT = { type: 'jpeg', quality: 70, scale: 'css' };
const NO_SEPARATE_SESSION = /does not have a separate CDP session/;

/** A step or settle that did not finish in time: the page is stuck (a busy wait on a stopped clock). The context is closed. */
export class StepTimeout extends Error {
  constructor(message, closeError) {
    super(message);
    this.name = 'StepTimeout';
    this.closeError = closeError ?? null;
  }
}

// ---- Code that runs in the page ----

/** Init script, before the page's own: keep the real requestAnimationFrame, and count what the stepper cannot move. */
function setupPage() {
  window.__nativeRAF = window.requestAnimationFrame.bind(window);
  window.__nativeSetTimeout = window.setTimeout.bind(window);
  const counts = (window.__makeDemoCounts = { workers: 0, audioContexts: 0, closedShadowRoots: 0, smoothScrolls: 0 });
  const counted = (name, key) => {
    if (typeof window[name] !== 'function') return;
    window[name] = new Proxy(window[name], { construct(target, args, newTarget) { counts[key] += 1; return Reflect.construct(target, args, newTarget); } });
  };
  counted('Worker', 'workers');
  counted('SharedWorker', 'workers');
  counted('AudioContext', 'audioContexts');
  counted('webkitAudioContext', 'audioContexts');
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function attachShadow(init) {
    if (init && init.mode === 'closed') counts.closedShadowRoots += 1;
    return attach.call(this, init);
  };
  const smooth = (owner, name) => {
    const original = owner[name];
    if (typeof original !== 'function') return;
    owner[name] = function wrapped(...args) {
      if (args[0] && typeof args[0] === 'object' && args[0].behavior === 'smooth') counts.smoothScrolls += 1;
      return original.apply(this, args);
    };
  };
  for (const name of ['scrollTo', 'scrollBy', 'scroll']) { smooth(window, name); smooth(Element.prototype, name); }
  smooth(Element.prototype, 'scrollIntoView');
  // Any change to the DOM sets the flag; settle reads and clears it after each frame (readMutated), to tell background motion from a change.
  window.__makeDemoMutated = false;
  new MutationObserver(() => { window.__makeDemoMutated = true; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
}

/** Whether this frame's DOM changed since the last call; clears the flag. */
const readMutated = () => {
  const mutated = window.__makeDemoMutated === true;
  window.__makeDemoMutated = false;
  return mutated;
};

/** Add `dt` ms (times the playback rate) to every running animation on the document timeline: the document and open shadow roots. */
async function syncAnimations(dt) {
  const roots = [document];
  for (let i = 0; i < roots.length; i += 1) {
    for (const element of roots[i].querySelectorAll('*')) if (element.shadowRoot) roots.push(element.shadowRoot);
  }
  const seen = new Set();
  for (const root of roots) for (const animation of root.getAnimations()) seen.add(animation);
  // A play(), reverse() or rate change the page made is pending until a frame: its rate is not the new one yet, so wait for
  // `ready` (a few real frames at most, in case a frozen timeline never settles it, and at most 250 ms: a frame that is off
  // screen or hidden gets no frames from the browser, so a frame callback alone would wait for ever).
  const pending = [...seen].filter((animation) => animation.pending);
  if (pending.length > 0 && typeof window.__nativeRAF === 'function') {
    const frames = (n) => new Promise((resolve) => window.__nativeRAF(() => (n > 1 ? frames(n - 1).then(resolve) : resolve())));
    const giveUp = new Promise((resolve) => window.__nativeSetTimeout(resolve, 250));
    await Promise.race([Promise.all(pending.map((animation) => animation.ready)), frames(5), giveUp]);
  }
  for (const animation of seen) {
    if (animation.playState !== 'running' || animation.timeline !== document.timeline || animation.playbackRate === 0) continue;
    // An infinite loop is background motion: it holds the first frame it reached, so the picture can settle.
    if (animation.effect?.getComputedTiming().iterations === Infinity) continue;
    animation.currentTime = (animation.currentTime ?? 0) + dt * animation.playbackRate;
  }
}

/** Real macrotask turns, so a fetch's `.then` has run before we look. */
const flushPage = () => new Promise((resolve) => {
  let turns = 4;
  const channel = new MessageChannel();
  channel.port1.onmessage = () => { turns -= 1; if (turns > 0) channel.port2.postMessage(0); else resolve(); };
  channel.port2.postMessage(0);
});

/** One real rendered frame (the page's own requestAnimationFrame is fake), so finish events and style changes are delivered. */
const nativeFrame = () => new Promise((resolve) => {
  if (typeof window.__nativeRAF === 'function') window.__nativeRAF(() => resolve());
  else resolve();
});

/** Timeouts due within `limit` ms of film on this frame's fake clock: the page has said it will do something soon. */
function timersDue(limit) {
  const clock = globalThis.__pwClock?.controller;
  if (!clock) return 0;
  return [...clock._timers.values()].filter((t) => (t.type === 'Timeout' || t.type === 'IdleCallback') && t.callAt - clock._now.ticks <= limit).length;
}

/** What this frame runs in real time. */
function scanRealTime() {
  const counts = window.__makeDemoCounts ?? {};
  const animatedSrc = /\.(gif|apng|webp)([?#]|$)|^data:image\/(gif|apng|webp)/i;
  return {
    workers: counts.workers ?? 0,
    audioContexts: counts.audioContexts ?? 0,
    closedShadowRoots: counts.closedShadowRoots ?? 0,
    smoothScrolls: counts.smoothScrolls ?? 0,
    smoothScrollCss: getComputedStyle(document.documentElement).scrollBehavior === 'smooth',
    playingVideos: [...document.querySelectorAll('video')].filter((v) => !v.paused && !v.ended).length,
    animatedImages: [...document.images].filter((i) => animatedSrc.test(i.currentSrc || i.src)).length,
    smil: document.querySelectorAll('svg animate, svg animateTransform, svg animateMotion, svg set').length,
  };
}

// ---- Node side ----

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** `promise`, or a StepTimeout after `ms`. The promise stays attached, so a late rejection is not left unhandled. */
function withDeadline(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new StepTimeout(`${label} did not finish in ${ms} ms: the page is stuck`)), ms);
    promise.then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
  });
}

const liveFrames = (page) => page.frames().filter((frame) => !frame.isDetached());
const inEveryFrame = (page, fn, arg) => Promise.all(liveFrames(page).map((frame) => frame.evaluate(fn, arg)));

/**
 * Requests started (a running count), ended (a running count) and not yet finished (request to { seq, at, responded }: its number,
 * the wall time it started and whether its headers have come), so a step can wait for the ones it caused. `step` is the request
 * number at the mark of the current step (markStep, or null); `navSeq` is the number of the last main-frame navigation request.
 * While a settle runs, `agingUpTo` is the number up to which a request can be background. `counted()` leaves out, once it has been
 * open OLD_REQUEST_MS (a stream, a long poll):
 *   - a request at or before `agingUpTo` (it began before the step), and
 *   - a request on a page the step navigated to (it began after that navigation, which began after the mark) that has its headers.
 * Every other request is the step's own (its act or its settle) and counts until it ends: a slow fetch still waiting for its headers
 * is waited for, on a new page too.
 */
function watchRequests(page) {
  const watch = { started: 0, ended: 0, pending: new Map(), step: null, agingUpTo: null, navSeq: 0 };
  const end = (r) => { if (watch.pending.delete(r)) watch.ended += 1; };
  const isMainNavigation = (r) => {
    try {
      return r.isNavigationRequest() && r.frame() === page.mainFrame();
    } catch {
      return false; // a request with no frame (a popup's first)
    }
  };
  page.on('request', (r) => {
    watch.started += 1;
    watch.pending.set(r, { seq: watch.started, at: Date.now(), responded: false });
    if (isMainNavigation(r)) watch.navSeq = watch.started;
  });
  page.on('response', (r) => {
    const entry = watch.pending.get(r.request());
    if (entry) entry.responded = true;
  });
  page.on('requestfinished', end);
  page.on('requestfailed', end);
  const isBackground = ({ seq, at, responded }, now) => {
    if (watch.agingUpTo === null || now - at < OLD_REQUEST_MS) return false;
    if (seq <= watch.agingUpTo) return true;
    return responded && watch.navSeq > watch.agingUpTo && seq > watch.navSeq;
  };
  watch.counted = () => {
    const now = Date.now();
    return [...watch.pending.values()].filter((entry) => !isBackground(entry, now));
  };
  return watch;
}

/** Freeze the document timeline of the page and of every frame that has a CDP session of its own. */
async function freezeTimeline(page, warnings) {
  const context = page.context();
  const freeze = async (target) => {
    const session = await context.newCDPSession(target);
    await session.send('Animation.enable');
    await session.send('Animation.setPlaybackRate', { playbackRate: 0 });
  };
  await freeze(page);
  const onFrame = async (frame) => {
    if (frame === page.mainFrame()) return;
    try {
      await freeze(frame);
    } catch (error) {
      if (!NO_SEPARATE_SESSION.test(error.message)) warnings.push(`frame ${frame.url()}: ${error.message}`);
    }
  };
  page.on('frameattached', onFrame);
  page.on('framenavigated', onFrame);
}

const sumReports = (reports) => reports.reduce((all, one) => Object.fromEntries(Object.entries(one).map(([key, value]) => [key, typeof value === 'boolean' ? (all[key] ?? false) || value : (all[key] ?? 0) + value])), {});

/**
 * The page's clock, stepped. Install before `goto`. `fps` frames make a second: the step lengths are the whole
 * milliseconds between rounded frame times, so `fps` steps always add to exactly 1000.
 */
export async function installStepper(page, { fps = 30, startTime = 0, stepDeadlineMs = STEP_DEADLINE_MS } = {}) {
  if (!Number.isFinite(fps) || fps <= 0) throw new RangeError(`fps must be a positive number, got ${fps}`);
  await page.context().addInitScript(setupPage);
  await page.clock.install({ time: startTime });
  await page.clock.pauseAt(startTime + CLOCK_LEAD_MS);
  const warnings = [];
  await freezeTimeline(page, warnings);
  const watch = watchRequests(page);
  const driver = createDriver(page, watch, { fps, stepDeadlineMs });
  const countTimersDue = async () => (await inEveryFrame(page, timersDue, SHORT_TIMER_MS)).reduce((a, b) => a + b, 0);
  const { advanceOnce, guarded } = driver;
  return {
    warnings,
    now: driver.now,
    timerErrors: driver.timerErrors,
    async step(n = 1) {
      for (let i = 0; i < n; i += 1) await guarded(advanceOnce, 'a step');
    },
    // A step's act begins here, for the next settle(): a request started after this call is the step's own, and the settle waits for
    // it however long the act ran. A request from before it ages into background (2 s open). If the act opens a page, the requests
    // of that page age only once they have their headers (a stream), so a slow fetch is still waited for. With no mark, the step
    // starts when settle() is called (scout's load marks before it opens the page).
    markStep() {
      watch.step = watch.started;
    },
    async report() {
      return sumReports(await inEveryFrame(page, scanRealTime));
    },
    // `onStep`, when given, is awaited after each advance (a take stores its frame there). If it returns a Buffer, that is the picture
    // settle compares and it takes no shot of its own; any other result leaves settle its own cheap shot.
    async settle({ stillFrames = Math.round(fps * SETTLE_SECONDS), maxFrames = Math.round(fps * SETTLE_CAP_SECONDS), maxRealMs = SETTLE_REAL_CAP_MS, onStep = null } = {}) {
      return settleLoop({ stillFrames, maxFrames, maxRealMs }, { page, watch, guarded, advanceOnce, countTimersDue, onStep });
    },
  };
}

/** The film clock of one page: how far it has run, one step of it, and a deadline around any call into the page. */
function createDriver(page, watch, { fps, stepDeadlineMs }) {
  const state = { frames: 0, drained: 0, timerErrors: [], crashed: false };
  const filmMs = (n) => Math.round((n * MS_PER_SECOND) / fps);

  // The fake clock catches an exception a timer callback throws and rethrows it from runFor, after the whole step has run. Real
  // time reports it as a page error and carries on, so the stepper keeps it (timerErrors) and carries on too, whatever the text says.
  // A lost page is a closed page or a crash, nothing else. Real time's page error has no class name, so the prefix is dropped.
  page.on('crash', () => { state.crashed = true; });
  async function runClock(dt) {
    try {
      await page.clock.runFor(dt);
    } catch (error) {
      if (page.isClosed() || state.crashed) throw error;
      state.timerErrors.push(String(error.message).split('\n')[0].replace(/^clock\.runFor: (\w*Error: )?/, ''));
    }
  }

  // Waits only for requests started since the last step: a request that never ends (a stream) must not stall every frame.
  async function waitForNetwork() {
    const deadline = Date.now() + NETWORK_WAIT_MS;
    const caused = () => watch.counted().some(({ seq }) => seq > state.drained);
    while (caused() && Date.now() < deadline) await wait(NETWORK_POLL_MS);
  }

  async function advanceOnce() {
    const from = filmMs(state.frames);
    state.frames += 1;
    const dt = filmMs(state.frames) - from;
    await runClock(dt);
    await waitForNetwork();
    await page.evaluate(flushPage);
    await inEveryFrame(page, syncAnimations, dt);
    await page.evaluate(nativeFrame);
    const startedRequests = watch.started - state.drained;
    state.drained = watch.started;
    return { startedRequests };
  }

  /** Run `work()` against the step deadline; past it, close the context so nothing is left running, and throw. */
  async function guarded(work, label) {
    try {
      return await withDeadline(work(), stepDeadlineMs, label);
    } catch (error) {
      if (!(error instanceof StepTimeout)) throw error;
      const closing = page.context().close().then(() => null, (closeError) => closeError);
      throw new StepTimeout(error.message, await Promise.race([closing, wait(CLOSE_GRACE_MS)]));
    }
  }

  return { advanceOnce, guarded, now: () => filmMs(state.frames), timerErrors: () => [...state.timerErrors] };
}

/**
 * Step until the page is at rest for `stillFrames` frames, or a cap. Never throws for a stuck page. Two ways to be at rest, both with
 * no request started, ended or open, and no timer due. Which open requests count is in watchRequests (a stream open 2 s or more is
 * background); `pendingRequests` is the number that count:
 *   'still'  the picture is the same every frame;
 *   'quiet'  the DOM did not change either: pixels that move with no DOM, request or timer activity are background motion.
 * A reason of 'frames' or 'time' (the real-time cap, page open) is a cap with the page still busy; 'stuck' is a step that missed its
 * deadline (the context is closed). `onStep()` may return the frame's picture (a Buffer): settle then compares it, and takes none.
 */
async function settleLoop({ stillFrames, maxFrames, maxRealMs }, { page, watch, guarded, advanceOnce, countTimersDue, onStep }) {
  const began = Date.now();
  let previous = null;
  let still = 0;
  let quiet = 0;
  let used = 0;
  let lastTimersDue = 0;
  let lastEnded = watch.ended;
  // The mark is for one settle: once it returns, a later settle with no mark starts its step when it is called. A settle that throws
  // (a navigation destroyed the page under it) keeps the mark, so the retry still belongs to the same step.
  const result = (capped, reason) => {
    const outcome = { frames: used, capped, reason, pendingRequests: watch.counted().length, timersDue: capped ? lastTimersDue : 0 };
    watch.step = null;
    return outcome;
  };
  watch.agingUpTo = watch.step ?? watch.started;
  try {
    while (still < stillFrames && quiet < stillFrames) {
      if (used >= maxFrames) return result(true, 'frames');
      if (Date.now() - began >= maxRealMs) return result(true, 'time');
      const { startedRequests } = await guarded(advanceOnce, 'a settle step');
      used += 1;
      const mutated = (await guarded(() => inEveryFrame(page, readMutated), 'reading changes')).some(Boolean);
      const kept = onStep ? await onStep() : undefined;
      // The take's own cover is drawn and removed inside onStep: that is not the page changing.
      if (onStep) await guarded(() => inEveryFrame(page, readMutated), 'reading changes');
      const shot = Buffer.isBuffer(kept) ? kept : await guarded(() => page.screenshot(SETTLE_SHOT), 'a settle screenshot');
      lastTimersDue = await guarded(countTimersDue, 'reading timers');
      const idle = startedRequests === 0 && watch.counted().length === 0 && watch.ended === lastEnded && lastTimersDue === 0;
      lastEnded = watch.ended;
      still = previous !== null && idle && shot.equals(previous) ? still + 1 : 0;
      quiet = previous !== null && idle && !mutated ? quiet + 1 : 0;
      previous = shot;
    }
    return result(false, still >= stillFrames ? 'still' : 'quiet');
  } catch (error) {
    if (error instanceof StepTimeout) return result(true, 'stuck');
    throw error;
  } finally {
    watch.agingUpTo = null;
  }
}

/** Start an eased scroll to `y` over `seconds`, driven by requestAnimationFrame so it follows the page clock or real time. */
export function scrollTo(page, y, seconds) {
  return page.evaluate(({ to, ms }) => {
    const from = window.scrollY;
    const t0 = performance.now();
    const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
    const at = (p) => window.scrollTo({ top: from + (to - from) * ease(p), behavior: 'instant' });
    (function frame() {
      const p = Math.min(1, (performance.now() - t0) / ms);
      at(p);
      if (p < 1) requestAnimationFrame(frame);
    })();
    setTimeout(() => at(1), ms);
  }, { to: y, ms: seconds * MS_PER_SECOND });
}
