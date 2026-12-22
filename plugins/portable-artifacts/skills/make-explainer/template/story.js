// Story layout: lays out each moment's geometry, then starts the scroll engine (shared/scroll/runtime.js, inlined just
// before this file) on every stage of the page. The look is story.css. Nothing here listens for wheel or touch input; the
// page scrolls natively and the engine only reads where it is. The one time it moves the reader is a reel card that takes
// keyboard focus while off to the side.
(function () {
  var PAScroll = window.PAScroll;
  if (!PAScroll) return;
  var NS = 'http://www.w3.org/2000/svg';
  var handle = null;

  // ---- moment "path" -----------------------------------------------------------------------------
  // The svg line runs through the measured centre of each item's marker, as a curve with vertical tangents. Each item's --k is
  // how far along the line it sits, so its marker lights exactly when the ink gets there, whatever the item heights; --kn is
  // where the next item sits, so the CSS can single out the item the ink has just reached.
  // The geometry is worked out here, in px, and handed to the CSS as --st-x1, --st-x2, --st-gutter and --st-swing, so the
  // rings clear the text and stay inside the page at every width. Below WIDE_MIN the list is one column with the spine
  // wandering in a gutter on its left. From WIDE_MIN up the stage takes the page width and the items alternate either side of
  // a spine that swings across the middle (class st-wide on the stage); if that does not fit the window's height it is not
  // used, so the engine never has to unpin a stage because of it.
  var WIDE_MIN = 960;
  var RING = 5; // the ring stands this far outside the marker (story.css)
  var CLEAR = 14; // the gap kept between a ring and its item's text, a little over the 12px the check asks for
  function cssPx(el, name) { return parseFloat(window.getComputedStyle(el).getPropertyValue(name)) || 0; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function curve(a, b) {
    var mid = (a.y + b.y) / 2;
    return ' C ' + a.x + ' ' + mid + ' ' + b.x + ' ' + mid + ' ' + b.x + ' ' + b.y;
  }
  function setWide(stage, on) {
    stage.classList.toggle('st-wide', on);
    var sec = stage.closest('.sec');
    if (sec) sec.classList.toggle('st-wide-sec', on);
  }
  // does the wide layout fit the window? Heading top to the end of the list, against the pin's height
  function fitsWindow(wrap) {
    var pin = wrap.closest('.pa-pin');
    if (!pin) return true;
    var first = [].slice.call(pin.children).filter(function (el) { return el.getClientRects().length > 0; })[0];
    if (!first) return true;
    return wrap.getBoundingClientRect().bottom - first.getBoundingClientRect().top <= window.innerHeight - 48;
  }
  function place(wrap, wide) {
    var m = cssPx(wrap, '--st-m');
    var width = wrap.getBoundingClientRect().width;
    var x1;
    var x2;
    var gutter = 0;
    var swing = 0;
    if (wide) {
      swing = Math.round(clamp(width * 0.12, 48, 160));
      x1 = width / 2 - swing;
      x2 = width / 2 + swing;
    } else {
      x1 = m / 2 + RING + 3;
      x2 = x1 + Math.round(clamp(width * 0.07, 16, 36));
      gutter = Math.ceil(x2 + m / 2 + RING + CLEAR);
    }
    wrap.style.setProperty('--st-swing', swing + 'px');
    wrap.style.setProperty('--st-x1', x1 + 'px');
    wrap.style.setProperty('--st-x2', x2 + 'px');
    wrap.style.setProperty('--st-gutter', gutter + 'px');
  }
  function buildPath(wrap) {
    var svg = wrap.querySelector('.st-path-svg');
    var items = [].slice.call(wrap.querySelectorAll('.steps > li, .timeline > li'));
    if (!svg || items.length === 0) return;
    wrap.classList.add('st-ready');
    if (wrap.getBoundingClientRect().width < 1) return; // the hidden twin of a Simple English pair: measured when it shows
    var stage = wrap.closest('.pa-stage');
    var wide = !!stage && window.innerWidth >= WIDE_MIN;
    if (stage) setWide(stage, wide);
    place(wrap, wide);
    if (wide && document.documentElement.classList.contains('pa-scroll') && !fitsWindow(wrap)) {
      setWide(stage, false);
      place(wrap, false);
    }
    drawPath(wrap, svg, items);
  }
  function drawPath(wrap, svg, items) {
    var box = wrap.getBoundingClientRect();
    if (box.height < 1) return;
    var x1 = cssPx(wrap, '--st-x1');
    var x2 = cssPx(wrap, '--st-x2');
    var nodeY = cssPx(wrap, '--st-node-y');
    var nodes = items.map(function (li, i) { return { x: i % 2 === 0 ? x1 : x2, y: li.getBoundingClientRect().top - box.top + nodeY }; });
    var all = nodes.concat([{ x: (x1 + x2) / 2, y: Math.max(box.height, nodes[nodes.length - 1].y + 1) }]);
    var probe = document.createElementNS(NS, 'path');
    svg.appendChild(probe);
    var d = 'M ' + all[0].x + ' ' + all[0].y;
    var at = [0];
    var along = 0;
    for (var i = 1; i < all.length; i++) {
      var segment = curve(all[i - 1], all[i]);
      probe.setAttribute('d', 'M ' + all[i - 1].x + ' ' + all[i - 1].y + segment);
      along += probe.getTotalLength();
      at.push(along);
      d += segment;
    }
    svg.removeChild(probe);
    svg.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
    [].forEach.call(svg.querySelectorAll('path'), function (p) { p.setAttribute('d', d); });
    var ks = at.map(function (len) { return Math.round((len / along) * 10000) / 10000; });
    items.forEach(function (li, k) {
      li.style.setProperty('--k', String(ks[k]));
      li.style.setProperty('--kn', String(k + 1 < items.length ? ks[k + 1] : 2)); // the last item has no next: it stays singled out
    });
  }

  // ---- moment "reel" -----------------------------------------------------------------------------
  // The track is a row of equal cards, each no wider than the pin, that story.css slides left by --p * --reel-travel. The
  // travel is arithmetic, not a measured overflow: every card's width and the gap come from two hidden probes that read the
  // same custom properties the cards use, so it is right whether or not the stage is pinned at the moment. Card i is whole
  // inside the pin at p = i / (n - 1). A reel whose cards all fit has nothing to travel: it asks the engine to lay the stage
  // out as a plain block (data-pa-flat) and asks again, with the attribute removed, when the window narrows.
  function probe(pin, cls) {
    var el = pin.querySelector('.' + cls);
    if (el) return el;
    el = document.createElement('span');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    pin.appendChild(el);
    return el;
  }
  function measureReel(stage) {
    var pin = stage.querySelector('.pa-pin');
    // every track gets its travel, the hidden Simple English twin too: the pin's width is the same when it is swapped in
    var tracks = [].slice.call(stage.querySelectorAll('[data-pa-reel]'));
    var shown = tracks.filter(function (t) { return t.getClientRects().length > 0; });
    if (!pin || shown.length === 0) return;
    var w = probe(pin, 'st-reel-w').getBoundingClientRect().width;
    var gap = probe(pin, 'st-reel-g').getBoundingClientRect().width;
    var view = pin.clientWidth;
    if (!(w > 0) || !(view > 0)) return; // the reel rules are off here (print, reduced motion): nothing to travel
    var box = pin.getBoundingClientRect();
    // let the cards run to the window's edge only where both sides of the pin have the same margin; an offset column
    // (the press theme) keeps a hard clip at the pin so the cut does not fall at an arbitrary x
    var left = box.left;
    var right = document.documentElement.clientWidth - box.right;
    pin.style.setProperty('--reel-bleed', (Math.abs(left - right) <= 1 ? Math.max(0, Math.floor(left)) : 0) + 'px');
    var fits = true;
    tracks.forEach(function (track) {
      var n = track.children.length;
      var travel = n * w + (n - 1) * gap - view;
      track.style.setProperty('--reel-travel', Math.max(0, Math.round(travel * 100) / 100) + 'px');
      if (travel > 0.5 && shown.indexOf(track) >= 0) fits = false;
    });
    stage.toggleAttribute('data-pa-flat', fits);
  }
  // A card that takes focus while it is off to the side: scroll the page to where that card is whole. The pin clips with
  // overflow: clip, so the browser's own focus scroll cannot slide the track.
  // Only keyboard focus moves the page: a mouse or touch press focuses the link under the pointer before the click, and sliding the
  // card away at that moment would take the link out from under the pointer and lose the click.
  var pressing = false;
  function keyboardFocus(el) {
    if (pressing) return false;
    try { return el.matches(':focus-visible'); } catch (e) { return true; }
  }
  function reelFocus(stage) {
    stage.addEventListener('pointerdown', function () { pressing = true; }, true);
    window.addEventListener('pointerup', function () { pressing = false; }, true);
    window.addEventListener('pointercancel', function () { pressing = false; }, true);
    // a release the page never hears (the pointer left the window, the tab lost focus) must not block the keyboard for good
    window.addEventListener('keydown', function () { pressing = false; }, true);
    stage.addEventListener('focusin', function (event) {
      var root = document.documentElement;
      if (!root.classList.contains('pa-scroll') || stage.classList.contains('pa-off') || !keyboardFocus(event.target)) return;
      var card = event.target.closest ? event.target.closest('[data-pa-reel] > *') : null;
      if (!card) return;
      var n = card.parentElement.children.length;
      var at = [].indexOf.call(card.parentElement.children, card);
      var r = card.getBoundingClientRect();
      var pin = stage.querySelector('.pa-pin').getBoundingClientRect();
      if (n < 2 || (r.left >= pin.left - 1 && r.right <= pin.right + 1)) return;
      PAScroll.scrollToProgress(stage, at / (n - 1));
    });
  }

  // ---- moment "layers" ---------------------------------------------------------------------------
  // The hero title is set very large (story.css). A word that is wider than the title box is never split mid-word, and a long
  // title never fills the window: the type steps down (--fit, a factor on the size) until every word fits and the whole title
  // block takes no more than FIT_HEIGHT of the window, down to half size; past that the browser may break a word.
  var FIT_STEP = 0.04;
  var FIT_FLOOR = 0.5;
  var FIT_HEIGHT = 0.62;
  // The small viewport height (100svh, what the pinned hero is sized to). window.innerHeight changes while a phone's address bar shows
  // or hides, and the title must not change size then.
  function smallHeight() {
    var probeEl = document.createElement('div');
    probeEl.style.position = 'fixed';
    probeEl.style.visibility = 'hidden';
    probeEl.style.height = '100svh';
    document.body.appendChild(probeEl);
    var h = probeEl.getBoundingClientRect().height;
    document.body.removeChild(probeEl);
    return h > 0 ? h : window.innerHeight;
  }
  function fitTitle(stage) {
    var h1 = stage.querySelector('h1');
    var block = stage.querySelector('.mast-text');
    if (!h1 || !block || !document.documentElement.classList.contains('pa-scroll')) return;
    var fit = 1;
    var limit = smallHeight() * FIT_HEIGHT;
    var wide = function () { return h1.scrollWidth > h1.clientWidth + 1; };
    var tall = function () { return block.offsetHeight > limit; };
    h1.style.removeProperty('--fit');
    h1.style.removeProperty('overflow-wrap');
    h1.style.removeProperty('--hug');
    while ((wide() || tall()) && fit > FIT_FLOOR) {
      fit = Math.round((fit - FIT_STEP) * 100) / 100;
      h1.style.setProperty('--fit', String(fit));
    }
    if (wide()) h1.style.setProperty('overflow-wrap', 'anywhere');
    // The plate hugs its text: a wrapped title keeps the full width of its box, so shrink the box to its widest line, and let
    // the subtitle wrap at that width (never narrower than 18em), so the plate is as wide as the title and no wider.
    // (story.css reads the two widths from --hug and --hug-sub, inside the screen rules only, so print is untouched.)
    var sub = block.querySelector('.subtitle');
    if (sub) sub.style.removeProperty('--hug-sub');
    var range = document.createRange();
    range.selectNodeContents(h1);
    var lines = range.getClientRects();
    var widest = 0;
    for (var i = 0; i < lines.length; i++) widest = Math.max(widest, lines[i].width);
    if (widest > 0 && widest < h1.clientWidth) h1.style.setProperty('--hug', Math.ceil(widest) + 1 + 'px');
    if (sub && widest > 0) sub.style.setProperty('--hug-sub', Math.max(Math.ceil(widest) + 1, 18 * parseFloat(window.getComputedStyle(sub).fontSize)) + 'px');
  }

  // ---- moment "build" ----------------------------------------------------------------------------
  // The chart is a static svg drawn by Vega. Here each mark that arrives on its own gets data-st-mark and --s, the point of
  // the scroll (0 to 0.7) where it starts; story.css takes it from there (a mark takes 0.3 of the scroll to arrive, so the
  // last one is in before the end and the whole chart rests there). Bars are ordered by where they stand, not by their place in
  // the svg (a stacked chart lists its segments by series): the x of a mark is the sum of the translate() on it and above it
  // plus where its path starts, which needs no layout and so works on the svgs that are not shown. A bar column is one unit
  // (its segments grow together); a chart with one group of bars (a histogram) is ordered bar by bar. Dots, cells and arcs
  // arrive in the order they are drawn. A line is wiped in by story.css alone.
  var SPREAD = 0.7;
  function markX(el) {
    var x = 0;
    for (var n = el; n && n.nodeName !== 'svg'; n = n.parentNode) {
      var t = n.getAttribute && n.getAttribute('transform');
      var m = t && /translate\(\s*(-?[\d.]+(?:e-?\d+)?)/.exec(t);
      if (m) x += parseFloat(m[1]);
    }
    var d = el.nodeName === 'path' && el.getAttribute('d');
    var s = d && /^M\s*(-?[\d.]+(?:e-?\d+)?)/.exec(d);
    return s ? x + parseFloat(s[1]) : x;
  }
  function arrive(units, order) {
    var xs = units.map(order);
    var ranks = xs.filter(function (x, i) { return xs.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
    units.forEach(function (unit, i) {
      var rank = ranks.indexOf(xs[i]);
      unit.setAttribute('data-st-mark', '');
      unit.style.setProperty('--s', String(Math.round((rank / Math.max(1, ranks.length)) * SPREAD * 1000) / 1000));
      var own = unit.getAttribute('opacity'); // what the chart draws it at (0 on a hidden label, under 1 on a translucent dot)
      if (own !== null) unit.style.setProperty('--o', own);
    });
  }
  function orderBuild(stage) {
    var fig = stage.querySelector('figure.ch[data-build]');
    var mode = fig && fig.getAttribute('data-build');
    if (mode !== 'grow' && mode !== 'fade') return;
    [].slice.call(fig.querySelectorAll('.ch-svg svg')).forEach(function (svg) {
      var marks = [].slice.call(svg.querySelectorAll('g.role-mark'));
      if (mode === 'fade') {
        var kids = marks.reduce(function (all, g) { return all.concat([].slice.call(g.children)); }, []);
        arrive(kids, function (el) { return kids.indexOf(el); });
        return;
      }
      var bars = marks.filter(function (g) { return g.classList.contains('mark-rect'); });
      var units = bars.length > 1 ? bars : bars.reduce(function (all, g) { return all.concat([].slice.call(g.children)); }, []);
      arrive(units, function (el) { return Math.round(markX(el.nodeName === 'g' ? el.firstElementChild : el) * 2) / 2; });
      var labels = marks.filter(function (g) { return g.classList.contains('mark-text'); }).reduce(function (all, g) { return all.concat([].slice.call(g.children)); }, []);
      arrive(labels, function (el) { return Math.round(markX(el) * 2) / 2; });
    });
  }

  var paths = [].slice.call(document.querySelectorAll('.st-trail'));
  var reels = [].slice.call(document.querySelectorAll('.st-reel'));
  var heroes = [].slice.call(document.querySelectorAll('.st-layers'));
  var builds = [].slice.call(document.querySelectorAll('.st-build'));
  builds.forEach(orderBuild); // once: the order is in the svg, not in the layout
  // What the build wrote into each path (its viewBox, the d of its two paths, each item's --k), kept to put a saved copy back to it.
  function pathParts(wrap) {
    return { svg: wrap.querySelector('.st-path-svg'), items: [].slice.call(wrap.querySelectorAll('.steps > li, .timeline > li')) };
  }
  var builtPaths = paths.map(function (wrap) {
    var parts = pathParts(wrap);
    return {
      viewBox: parts.svg ? parts.svg.getAttribute('viewBox') : null,
      d: parts.svg ? [].map.call(parts.svg.querySelectorAll('path'), function (p) { return p.getAttribute('d'); }) : [],
      k: parts.items.map(function (li) { return li.style.getPropertyValue('--k'); }),
    };
  });

  // ---- moment "story" ----------------------------------------------------------------------------
  // On a phone the diagram would be too small to follow beat by beat, so the stage is not pinned there (data-pa-flat: the engine
  // lays it out as an ordinary section, where the caption list shows every beat). The attribute is set before mount, so the first
  // measure sees it, and follows the window across 640px. diagram.js (which runs after this file) follows the stage's progress.
  var stories = [].slice.call(document.querySelectorAll('.st-story'));
  var phone = window.matchMedia ? window.matchMedia('(max-width: 640px)') : null;
  function flatten() {
    stories.forEach(function (stage) {
      if (phone && phone.matches) stage.setAttribute('data-pa-flat', '');
      else stage.removeAttribute('data-pa-flat');
    });
  }
  flatten();
  function layout() {
    paths.forEach(buildPath);
    reels.forEach(measureReel);
    heroes.forEach(fitTitle);
  }
  layout(); // before mount, so the engine measures the final layout

  // The engine calls this before it measures when it arms or disarms the page (the reader switched reduced motion) and on a window
  // resize while armed. Everything below depends on the window and on whether the page is armed: a reel's travel is not measured
  // while its rules are off, the wide path layout and the hero title are only judged against the window while armed.
  handle = PAScroll.mount({ layout: function () { flatten(); layout(); } });
  window.PAStory = { stage: handle };
  reels.forEach(reelFocus);
  if (stories.length > 0 && phone && phone.addEventListener) phone.addEventListener('change', function () { flatten(); handle.refresh(); });

  // The hero's art layers are promoted to GPU layers (story.css, .st-near) only while the stage is within a screen of the window.
  if (heroes.length > 0 && 'IntersectionObserver' in window) {
    var near = new window.IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { entry.target.classList.toggle('st-near', entry.isIntersecting); });
    }, { rootMargin: '100% 0px' });
    heroes.forEach(function (stage) { near.observe(stage); });
  }

  // diagram.js (which runs after this file) mounts the viewer and moves a story stage to the scroll's beat: viewBox, the beat's
  // classes, the travelling dot, what mount adds. Each stage is kept as built, to put a saved copy back to it.
  var builtStages = [].map.call(document.querySelectorAll('.st-story [data-dg-stage]'), function (el) { return el.cloneNode(true); });

  // A plan page's Save as HTML serialises a deep clone of the root (plan.js). The engine, this file and diagram.js leave their state on the page
  // (html.pa-scroll, pa-off, --p, the path's st-ready, the beat marked on a caption and shown on its diagram); a copy that carried it would open without
  // scripts as an armed page, its pin sticky over a stage 2700 px tall. The clone is put back to a fresh page's state here, the way
  // simple.js does it, so plan.js (inlined in every plan page, story or not) needs no change.
  var cloneRoot = document.documentElement.cloneNode;
  document.documentElement.cloneNode = function (deep) {
    var copy = cloneRoot.call(this, deep);
    if (deep) freshCopy(copy);
    return copy;
  };
  function freshCopy(copy) {
    copy.classList.remove('pa-scroll', 'pa-fallback');
    ['pa-off', 'st-wide', 'st-wide-sec', 'st-ready', 'st-near', 'is-on'].forEach(function (name) {
      [].forEach.call(copy.querySelectorAll('.' + name), function (el) { el.classList.remove(name); });
    });
    ['data-pa-flat', 'data-pa-step', 'data-pa-covered'].forEach(function (name) {
      [].forEach.call(copy.querySelectorAll('[' + name + ']'), function (el) { el.removeAttribute(name); });
    });
    [].forEach.call(copy.querySelectorAll('.pa-stage'), function (el) { el.style.removeProperty('--p'); });
    [].forEach.call(copy.querySelectorAll('.st-story [data-dg-stage]'), function (el, i) {
      if (builtStages[i]) el.parentNode.replaceChild(builtStages[i].cloneNode(true), el);
    });
    // what layout() measured: the path's geometry and --kn, a reel's travel, bleed and two probes, the hero title's fit and hug
    [].forEach.call(copy.querySelectorAll('.st-reel-w, .st-reel-g'), function (el) { el.parentNode.removeChild(el); });
    [].forEach.call(copy.querySelectorAll('[style]'), function (el) {
      MEASURED.forEach(function (name) { el.style.removeProperty(name); });
      if (el.nodeName === 'H1' && el.closest('.st-layers')) el.style.removeProperty('overflow-wrap');
      if (el.getAttribute('style') === '') el.removeAttribute('style');
    });
    [].forEach.call(copy.querySelectorAll('.st-trail'), function (wrap, i) {
      var was = builtPaths[i];
      var parts = pathParts(wrap);
      if (!was || !parts.svg) return;
      if (was.viewBox !== null) parts.svg.setAttribute('viewBox', was.viewBox);
      [].forEach.call(parts.svg.querySelectorAll('path'), function (p, j) { if (was.d[j] !== undefined && was.d[j] !== null) p.setAttribute('d', was.d[j]); });
      parts.items.forEach(function (li, j) { if (was.k[j]) li.style.setProperty('--k', was.k[j]); });
    });
  }
  var MEASURED = ['--kn', '--st-x1', '--st-x2', '--st-gutter', '--st-swing', '--reel-travel', '--reel-bleed', '--fit', '--hug', '--hug-sub'];

  var again = function () { layout(); window.requestAnimationFrame(function () { handle.refresh(); }); };
  if (paths.length + reels.length + heroes.length > 0) {
    if ('ResizeObserver' in window) {
      var seen = new window.ResizeObserver(again);
      paths.forEach(function (wrap) { seen.observe(wrap); });
      heroes.forEach(function (stage) { seen.observe(stage.querySelector('.mast-text')); });
      // a reel's travel depends on the pin's width only; its height changes whenever the engine pins or unpins it
      var widths = new window.WeakMap();
      var seenWidth = new window.ResizeObserver(function (entries) {
        var moved = entries.filter(function (entry) {
          var w = Math.round(entry.contentRect.width);
          var was = widths.get(entry.target);
          widths.set(entry.target, w);
          return was !== undefined && was !== w;
        });
        if (moved.length > 0) again();
      });
      reels.forEach(function (stage) { seenWidth.observe(stage.querySelector('.pa-pin')); });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
  }
  // The Simple English toggle swaps in text of another height (simple.js flips [hidden] and aria-pressed): measure the layout again,
  // on a page with any stage (a build or a story stage has no layout of its own, but it may stop fitting the window)
  if (window.MutationObserver && handle.stages.length > 0) {
    [].forEach.call(document.querySelectorAll('[data-simple-toggle]'), function (button) {
      new window.MutationObserver(again).observe(button, { attributes: true, attributeFilter: ['aria-pressed'] });
    });
  }
})();
