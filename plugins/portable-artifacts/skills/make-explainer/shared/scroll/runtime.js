// Scroll stages: tall blocks with a sticky child that report how far through them the reader is, as --p (0 to 1).
// Loaded as a classic script in the page and through node:vm in tests, so the maths needs no DOM; mount() does.
// On a browser with scroll timelines the CSS (stage.css) writes --p itself and this file only adds the step number
// and the callbacks. Elsewhere it writes --p inline from one requestAnimationFrame pass per scroll or resize event.
// Scrolling is the browser's own: this file only reads positions and moves the reader only in scrollToProgress and when reduced
// motion is switched while the page is open (to put the reader back where they were, see remember()).
(function (host) {
  'use strict';

  function clamp01(x) { return x > 0 ? (x < 1 ? x : 1) : 0; }

  // Where p sits inside the window [a, b]: 0 before it, 1 after it. A window of no width is a step at a.
  function range(p, a, b) { return b <= a ? (p >= a ? 1 : 0) : clamp01((p - a) / (b - a)); }

  // Which of n equal parts of 0..1 holds p, as 0 .. n-1.
  function stepAt(p, n) { return Math.max(0, Math.min(n - 1, Math.floor(clamp01(p) * n))); }

  // `top` is the stage's top edge relative to the scrollport. A stage no taller than the viewport cannot pin: it reads as done.
  function pinProgress(top, height, viewport) { return height <= viewport ? 1 : clamp01(-top / (height - viewport)); }

  function coverProgress(scrollTop, flowTop, viewport) { return clamp01((scrollTop - flowTop) / viewport); }

  var registry = new Map(); // stage element -> record, across mounts, so onProgress works on any mounted stage
  var current = null;

  function supportsTimeline() {
    return !!(host.CSS && host.CSS.supports && host.CSS.supports('((animation-timeline: scroll()) and (animation-range: 0% 100%))'));
  }

  function mount(options) {
    if (!host.document) throw new Error('PAScroll.mount needs a document');
    if (current) current.destroy();
    var doc = host.document;
    var html = doc.documentElement;
    var root = (options && options.root) || null;
    var armed = html.classList.contains('pa-scroll');
    function onCssPath() { return armed && !html.classList.contains('pa-fallback') && supportsTimeline(); }
    var cssPath = onCssPath();
    // Reduced motion switched on or off while the page is open (see onMotion). A page that loaded under reduced motion was never
    // armed, so it may be armed when the reader turns motion back on; a page disarmed for any other reason (a failed update, the
    // head script's two-second check) never is.
    var motion = host.matchMedia ? host.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var mayRearm = !armed && !!motion && motion.matches;
    var records = [];
    var listening = false; // frames write --p, steps or tell subscribers (see wantsScroll)
    var framed = false;
    var resizeQueued = false;
    var kept = null; // where the reader is, as content (see placeNow)
    var pinned = null; // where they last were in the stage they are in, while it was pinned
    var destroyed = false;
    var scroller = root || host;
    // The page's own layout (geometry it measures and writes as custom properties or classes, such as a reel's travel or a hero
    // title's fit) is a function of the window and of whether the page is armed. The page registers one function, mount({ layout }),
    // and the engine calls it with the armed state before it measures: when the page arms or disarms because the reader changed
    // reduced motion, and on a window resize or load while armed. It is not called from refresh(): that is the page asking the engine.
    var relayout = options && typeof options.layout === 'function' ? options.layout : null;

    Array.prototype.forEach.call(doc.querySelectorAll('.pa-stage'), function (el) {
      if (root && !root.contains(el)) return;
      var rec = { el: el, kind: el.getAttribute('data-pa-stage') || 'pin', pin: el.querySelector('.pa-pin'), steps: parseInt(el.getAttribute('data-pa-steps'), 10) || 0, subs: [], p: -1, step: -1 };
      records.push(rec);
      registry.set(el, rec);
    });

    function viewport() { return root ? root.clientHeight : host.innerHeight; }
    function scrollTop() { return root ? root.scrollTop : (host.pageYOffset || html.scrollTop || 0); }
    function topOf(el) {
      var top = el.getBoundingClientRect().top;
      if (!root) return top;
      var box = root.getBoundingClientRect();
      return top - box.top - root.clientTop;
    }

    // The stage's own rule for where the reader is in it.
    function flowTopOf(rec) {
      var next = rec.el.nextElementSibling;
      return next ? topOf(next) + scrollTop() - viewport() : null;
    }
    function compute(rec) {
      if (!armed || rec.el.classList.contains('pa-off')) return 1;
      var vh = viewport();
      if (rec.kind === 'cover') {
        var flowTop = flowTopOf(rec);
        return flowTop === null ? 1 : coverProgress(scrollTop(), flowTop, vh);
      }
      return pinProgress(topOf(rec.el), rec.el.getBoundingClientRect().height, vh);
    }

    // A stage whose content is taller than the viewport cannot sit pinned without clipping: it is laid out as a plain block.
    // The layout only changes when the answer does, and a resize or refresh keeps the reader's scroll offset. A stage's length is in
    // svh, though, so when the window's height changes the content under that same offset moves: a reader who is mid-stage can end
    // up nearer to or past its end (growing the window back restores the place).
    // A pinned child is tall when its content overflows it (that counts transformed and positioned layers too, so keep
    // decorative layers inside the pin box); an unpinned or cover stage is tall when its natural height is.
    // A stage marked data-pa-flat is always laid out as a plain block: a moment that has nothing to scroll through (a reel
    // whose cards all fit) sets it, then calls refresh(), and removes it again when that stops being true.
    // A stage that is off cannot tell from its plain layout whether it would fit pinned (a pinned layout is often shorter: the
    // CSS that sizes a chart or a diagram to the window applies only while pinned), so it is tried: pinned, measured, and put back
    // in the same task when it is still too tall. Nothing paints in between, and the reader's scroll position is restored.
    function stillTall(rec) {
      rec.el.classList.remove('pa-off');
      return rec.pin.scrollHeight > rec.pin.clientHeight + 1;
    }
    function measure() {
      if (!armed) return;
      var vh = viewport();
      var place = scrollTop();
      var tried = false;
      var changed = false;
      records.forEach(function (rec) {
        var off = rec.el.classList.contains('pa-off');
        var box = rec.pin || rec.el;
        var tall;
        if (rec.el.hasAttribute('data-pa-flat')) tall = true;
        else if (off && rec.pin && rec.kind === 'pin') { tried = true; tall = stillTall(rec); } else if (!off && rec.pin) tall = box.scrollHeight > box.clientHeight + 1;
        else tall = box.offsetHeight > vh + 1;
        if (tall !== rec.el.classList.contains('pa-off')) rec.el.classList.toggle('pa-off', tall);
        if (tall !== off) changed = true;
      });
      // Trying a stage and putting it back is not a layout change, so the reader stays where they were. Layout in between may have
      // moved them (scroll anchoring); a stage that really changes its layout is left to the browser's own anchoring.
      if (tried && !changed && scrollTop() !== place) setScroll(place);
    }

    function disarm() {
      html.classList.remove('pa-scroll', 'pa-fallback');
      destroy();
    }

    // Every position is read first and everything is written after, so a frame reads layout once, not once per stage. On the
    // timeline path the CSS writes --p itself; the engine writes it only where a stage has no timeline (a cover stage that is last
    // in its deck or taken out of the stack) and, for a cover stage, marks it covered when the next one has fully come over it.
    function writesInline(rec) {
      if (!armed) return false;
      if (!cssPath) return true;
      return rec.kind === 'cover' && !rec.animated;
    }
    // Whether the page's CSS runs a scroll timeline on this cover stage right now (the deck's does, except on its last slide and a
    // slide taken out of the stack); read once per measure, not per frame, because it flushes style.
    function markAnimated() {
      records.forEach(function (rec) {
        rec.animated = cssPath && rec.kind === 'cover' && typeof rec.el.getAnimations === 'function'
          && rec.el.getAnimations().some(function (a) { return a.timeline && a.timeline !== doc.timeline; });
      });
    }
    function update() {
      if (destroyed) return;
      try {
        var next = records.map(function (rec) { return Math.round(compute(rec) * 10000) / 10000; });
        var told = [];
        records.forEach(function (rec, i) {
          var p = next[i];
          var changed = p !== rec.p;
          rec.p = p;
          if (changed && writesInline(rec)) rec.el.style.setProperty('--p', String(p));
          if (changed && rec.kind === 'cover') rec.el.toggleAttribute('data-pa-covered', armed && p >= 1);
          if (rec.steps > 0) {
            var step = stepAt(p, rec.steps);
            if (step !== rec.step) { rec.step = step; rec.el.setAttribute('data-pa-step', String(step)); }
          }
          if (changed) told.push(rec);
        });
        told.forEach(function (rec) { rec.subs.slice().forEach(function (fn) { fn(rec.p, rec.el); }); });
      } catch (e) {
        disarm(); // a page that cannot be driven goes back to plain, readable blocks
        throw e;
      }
    }

    // One pass per scroll frame (and per details toggle): the reads first, then the writes. The reads are of clean layout, so a frame
    // on the timeline path costs the stage rectangles and one hit test and writes nothing.
    function onScroll() {
      if (framed || destroyed) return;
      framed = true;
      host.requestAnimationFrame(frame);
    }
    function frame() {
      framed = false;
      if (destroyed) return;
      remember();
      if (listening) update();
    }

    function refresh() {
      if (destroyed) return;
      measure();
      markAnimated();
      update();
      remember();
    }

    // The page lays itself out first; a page that throws goes back to plain blocks, as it does when a frame cannot be driven.
    function callLayout() {
      if (!relayout) return;
      try {
        relayout(armed);
      } catch (e) {
        disarm();
        throw e;
      }
    }

    function onResize() {
      if (resizeQueued || destroyed) return;
      resizeQueued = true;
      host.requestAnimationFrame(function () {
        resizeQueued = false;
        if (destroyed) return;
        if (armed) callLayout();
        refresh();
      });
    }

    // The scroll listener is needed when this file writes --p, writes a step, or tells a subscriber.
    function wantsScroll() {
      return !cssPath || records.some(function (rec) { return rec.steps > 0 || rec.subs.length > 0 || rec.kind === 'cover'; });
    }
    function listen() {
      if (listening || destroyed || !armed || !wantsScroll()) return;
      listening = true;
    }
    function unlisten() { listening = false; }

    // The reader's place, kept as content and never as a scroll offset (an offset goes stale whenever something changes height, and
    // when reduced motion is switched the browser has already unpinned the stages, and may have moved the offset, before the page hears
    // of it). It is one of three things: the stage at the window top and how far through it the reader is (0 to 1); a stage the reader is
    // leaving and how far down the window its end is; or else the first real block at or below the window top and its distance from it.
    // A cover stage (a deck slide) is the slide the offset is on, at 0 on its first row. It is read after each scroll frame, after a
    // details toggle, and on refresh and resize, and only while the page is in step with the media query: once the two disagree
    // (the switch has happened, the layout under the reader has changed) what the browser does to the offset is not the reader,
    // so nothing is recorded and the last place stands.
    function inStep() { return !motion || armed !== motion.matches; }
    function remember() {
      if (!inStep()) return;
      var now = placeNow();
      // A stage that fits the window has no range to say how far through it the reader is, so the last place in it while it was
      // pinned stands. That place is forgotten once the reader is out of the stage, and nothing read from the plain page replaces it.
      if (pinned && !(now && now.rec === pinned.rec)) pinned = null;
      if (armed && now && now.rec && !now.fits && !now.rec.el.classList.contains('pa-off')) pinned = now;
      kept = now && now.fits && pinned ? pinned : now;
    }
    // A stage that is not a box once the page is not armed (the layers hero: display contents) has no rectangle of its own: its
    // nearest ancestor with one stands for it.
    function boxOf(el) {
      var n = el;
      while (n.getClientRects().length === 0 && n.parentElement) n = n.parentElement;
      return n;
    }
    function holdsStage(n) {
      return n === html || n === doc.body || n.tagName === 'MAIN' || records.some(function (rec) { return n !== rec.el && n.contains(rec.el); });
    }
    // What sticks to the window or floats over the page (a checklist's bar, an open dialog) does not say where the reader is in it.
    function floats(n) {
      for (; n && n !== doc.body && n !== html; n = n.parentElement) {
        var position = host.getComputedStyle(n).position;
        if (position === 'sticky' || position === 'fixed') return true;
      }
      return false;
    }
    // The first block in the page's flow that ends below the window top and holds no stage, looking inside the ones that do.
    function firstBelow(n, depth) {
      for (var c = n.firstElementChild; c; c = c.nextElementSibling) {
        var height = c.getBoundingClientRect().height;
        if (height === 0 || topOf(c) + height <= 1 || floats(c)) continue;
        var found = !holdsStage(c) ? c : depth > 0 ? firstBelow(c, depth - 1) : null;
        if (found) return found;
      }
      return null;
    }
    function placeNow() {
      var vh = viewport();
      var y = scrollTop();
      var base = root ? root.getBoundingClientRect().top + root.clientTop : 0; // the scrollport's top in the window
      var end = 0; // where the slide of the cover stage before this one ends
      for (var i = 0; i < records.length; i++) {
        var rec = records[i];
        if (rec.kind === 'cover' && armed && !rec.el.classList.contains('pa-off')) {
          var flow = flowTopOf(rec); // null for the last slide, which nothing covers
          var from = flow === null ? end : flow;
          end = from + vh;
          if (y >= from && (flow === null || y < end)) return { rec: rec, p: clamp01((y - from) / vh) };
          continue;
        }
        var r = rec.el.getBoundingClientRect();
        if (r.height === 0) r = boxOf(rec.el).getBoundingClientRect();
        var top = r.top - base;
        var height = r.height;
        // a pixel of slack at both edges and in the height: a restored offset is rounded, and a zoomed window has fractions of a pixel
        if (top > 1 || top + height <= 1) continue;
        var fits = height <= vh + 1;
        if (rec.kind === 'cover') return { rec: rec, p: 0, fits: true }; // a slide in the plain deck: the reader is on it
        // a stage that is leaving: the reader is at its end, and what matters is where that end is in the window (a stage that fits the
        // window is leaving once more of it is past the window top than is left)
        if (fits ? -top > height / 2 : top + height < vh) return { rec: rec, p: 1, end: top + height, top: top, height: height };
        return { rec: rec, p: fits ? 0 : clamp01(-top / (height - vh)), fits: fits, top: top, height: height };
      }
      var hits = doc.elementsFromPoint ? doc.elementsFromPoint(Math.max(1, (root || html).clientWidth / 2), 1) : [];
      var n = null;
      hits.some(function (hit) { n = floats(hit) ? null : hit; return n !== null; });
      if (!n || holdsStage(n)) n = firstBelow(root || doc.body, 12);
      return n ? { el: n, top: topOf(boxOf(n)) } : null;
    }
    function restore(at) {
      if (!at) return;
      if (at.rec) {
        var cover = at.rec.kind === 'cover';
        if (cover) setScroll(0); // a cover stage sticks, so its own place in the flow is only readable with nothing stuck
        var box = boxOf(at.rec.el);
        var height = box.getBoundingClientRect().height;
        var span = cover ? viewport() : Math.max(0, height - viewport());
        var to = topOf(box) + scrollTop() + (at.end === undefined ? at.p * span : height - Math.min(at.end, height));
        if (!cover && Math.abs(height - at.height) <= 1) to = topOf(box) + scrollTop() - at.top; // the switch did not change this stage: nothing moves
        setScroll(cover ? to : Math.round(to)); // a slide's own offset exactly: rounded past it, a deck snaps to the next one
      } else if (at.el.isConnected) {
        setScroll(Math.round(scrollTop() + topOf(boxOf(at.el)) - at.top));
      }
    }

    // The reader switches reduced motion on or off while the page is open. Reduced motion unpins every stage by CSS at once, so the
    // engine follows: on, it takes the page out of the armed state (no --p, no steps, no beats; the stages stay mounted); off, it arms
    // the page again, as the head script would at load. The reader keeps their place (see remember).
    function setArmed(on) {
      var at = kept;
      armed = on;
      if (on) {
        html.classList.add('pa-scroll');
        if (!supportsTimeline()) html.classList.add('pa-fallback');
      } else {
        html.classList.remove('pa-scroll', 'pa-fallback');
      }
      cssPath = onCssPath();
      records.forEach(function (rec) {
        rec.el.classList.remove('pa-off');
        rec.el.style.removeProperty('--p');
        rec.el.removeAttribute('data-pa-covered');
        rec.el.removeAttribute('data-pa-step');
        rec.p = -1; // every subscriber is told again, so a diagram leaves or joins its story
        rec.step = -1;
      });
      if (on) listen(); else unlisten();
      callLayout(); // every stage is whole again (no pa-off), so the page measures the layout a fresh load would
      if (destroyed) return;
      measure();
      markAnimated();
      update();
      restore(at);
      remember();
    }
    function onMotion() {
      if (destroyed || !motion) return;
      if (motion.matches) {
        if (!armed) return;
        mayRearm = true;
        setArmed(false);
      } else if (!armed && mayRearm) {
        mayRearm = false;
        setArmed(true);
      }
    }

    function setScroll(top) { scroller.scrollTo({ top: top, behavior: 'instant' }); }

    current = {
      listen: listen,
      destroy: destroy,
      records: records,
      scrollTo: function (top) { scroller.scrollTo({ top: top, behavior: 'auto' }); },
      geometry: function () { return { vh: viewport(), scrollTop: scrollTop(), topOf: topOf, flowTopOf: flowTopOf }; },
      compute: compute,
    };

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      scroller.removeEventListener('scroll', onScroll);
      doc.removeEventListener('toggle', onScroll, true);
      host.removeEventListener('resize', onResize);
      host.removeEventListener('load', onResize);
      if (motion && motion.removeEventListener) motion.removeEventListener('change', onMotion);
      records.forEach(function (rec) {
        rec.el.classList.remove('pa-off');
        rec.el.style.removeProperty('--p');
        rec.el.removeAttribute('data-pa-step');
        rec.el.removeAttribute('data-pa-covered');
        registry.delete(rec.el);
      });
      if (current && current.records === records) current = null;
    }

    scroller.addEventListener('scroll', onScroll, { passive: true });
    doc.addEventListener('toggle', onScroll, true);
    host.addEventListener('resize', onResize, { passive: true });
    host.addEventListener('load', onResize, { passive: true });
    if (motion && motion.addEventListener) motion.addEventListener('change', onMotion);
    measure();
    markAnimated();
    update();
    listen();
    remember();
    host.PAScrollReady = true;
    return { stages: records.map(function (rec) { return rec.el; }), refresh: refresh, destroy: destroy };
  }

  function recordOf(stage) {
    var rec = registry.get(stage);
    if (!rec || !current) throw new Error('PAScroll: that element is not a mounted .pa-stage');
    return rec;
  }

  function onProgress(stage, callback) {
    var rec = recordOf(stage);
    rec.subs.push(callback);
    current.listen();
    return function unsubscribe() {
      var i = rec.subs.indexOf(callback);
      if (i >= 0) rec.subs.splice(i, 1);
    };
  }

  function progressOf(stage) { return current ? current.compute(recordOf(stage)) : 1; }

  // Scroll the stage's scroller so the stage sits at progress p. The page keeps its own scroll behaviour.
  function scrollToProgress(stage, p) {
    var rec = recordOf(stage);
    var g = current.geometry();
    var want = clamp01(p);
    var target;
    if (rec.el.classList.contains('pa-off')) {
      target = g.topOf(rec.el) + g.scrollTop;
    } else if (rec.kind === 'cover') {
      var flowTop = g.flowTopOf(rec);
      target = (flowTop === null ? g.scrollTop : flowTop) + want * g.vh;
    } else {
      target = g.topOf(rec.el) + g.scrollTop + want * Math.max(0, rec.el.getBoundingClientRect().height - g.vh);
    }
    current.scrollTo(Math.round(target));
  }

  host.PAScroll = {
    clamp01: clamp01,
    range: range,
    stepAt: stepAt,
    pinProgress: pinProgress,
    coverProgress: coverProgress,
    mount: mount,
    onProgress: onProgress,
    progressOf: progressOf,
    scrollToProgress: scrollToProgress,
  };
})(typeof window !== 'undefined' ? window : globalThis);
