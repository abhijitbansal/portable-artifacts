// Scroll stages: tall blocks with a sticky child that report how far through them the reader is, as --p (0 to 1).
// Loaded as a classic script in the page and through node:vm in tests, so the maths needs no DOM; mount() does.
// On a browser with scroll timelines the CSS (stage.css) writes --p itself and this file only adds the step number
// and the callbacks. Elsewhere it writes --p inline from one requestAnimationFrame pass per scroll or resize event.
// Scrolling is the browser's own: this file only reads positions and never moves the reader except scrollToProgress.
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
    var listening = false;
    var queued = false;
    var resizeQueued = false;
    var destroyed = false;
    var scroller = root || host;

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
    // The layout only changes when the answer does, so a resize or refresh never moves a reader who is mid-stage.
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
      queued = false;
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

    function request() {
      if (queued || destroyed) return;
      queued = true;
      host.requestAnimationFrame(update);
    }

    function refresh() {
      if (destroyed) return;
      measure();
      markAnimated();
      update();
    }

    function onResize() {
      if (resizeQueued || destroyed) return;
      resizeQueued = true;
      host.requestAnimationFrame(function () { resizeQueued = false; refresh(); });
    }

    // The scroll listener is needed when this file writes --p, writes a step, or tells a subscriber.
    function wantsScroll() {
      return !cssPath || records.some(function (rec) { return rec.steps > 0 || rec.subs.length > 0 || rec.kind === 'cover'; });
    }
    function listen() {
      if (listening || destroyed || !armed || !wantsScroll()) return;
      listening = true;
      scroller.addEventListener('scroll', request, { passive: true });
    }
    function unlisten() {
      if (!listening) return;
      listening = false;
      scroller.removeEventListener('scroll', request);
    }

    // The reader switches reduced motion on or off while the page is open. Reduced motion unpins every stage by CSS at once, so the
    // engine follows: on, it takes the page out of the armed state (no --p, no steps, no beats; the stages stay mounted); off, it arms
    // the page again, as the head script would at load. The reader keeps their place: inside a stage, the same fraction of it; elsewhere,
    // the same content at the top of the window.
    function anchor() {
      var inside = records.filter(function (rec) { return armed && rec.p > 0 && rec.p < 1; })[0];
      if (inside) return { rec: inside, p: inside.p };
      var el = doc.elementFromPoint ? doc.elementFromPoint(Math.max(1, (root || html).clientWidth / 2), 1) : null;
      return { el: el, top: el ? topOf(el) : 0 };
    }
    function restore(at) {
      if (at.rec) {
        var box = at.rec.el.getBoundingClientRect();
        setScroll(Math.round(topOf(at.rec.el) + scrollTop() + at.p * Math.max(0, box.height - viewport())));
      } else if (at.el && at.el.isConnected) {
        setScroll(Math.round(scrollTop() + topOf(at.el) - at.top));
      }
    }
    function setArmed(on) {
      var at = anchor();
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
      measure();
      markAnimated();
      update();
      restore(at);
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
      scroller.removeEventListener('scroll', request);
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

    host.addEventListener('resize', onResize, { passive: true });
    host.addEventListener('load', onResize, { passive: true });
    if (motion && motion.addEventListener) motion.addEventListener('change', onMotion);
    measure();
    markAnimated();
    update();
    listen();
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
