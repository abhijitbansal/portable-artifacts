// Diagram sections: mounts make-diagram's viewer (PADiagram, inlined just
// before this script) on each inline figure and runs the Present overlay.
//
// One SVG and one controller per figure. Inline, the viewer gives hover and
// focus tracing and click-to-select; wheel and drag are held back so the page
// still scrolls. Present opens a modal <dialog>, moves the stage into it and
// starts the story on its first beat. The dialog holds the whole viewer (the
// Play story / Explore tabs, Find, full screen, the transport with its chips,
// the side panel), on the same data-pa-* hooks make-diagram's own page uses;
// the viewer's keys element is that dialog, so its shortcuts exist only while
// it is open (and never reach a slide deck underneath). Full screen is asked for on the wrapper div
// inside the dialog (data-dg-root): browsers refuse it on a <dialog> itself. Esc closes the panel,
// then leaves full screen, then closes the dialog; focus goes back to the
// Present button.
(function () {
  var PAD = window.PADiagram;
  var REST_AT = 0.9; // a story stage: the beats run to here, the rest of the scroll shows the whole diagram

  function setup(figure) {
    var stage = figure.querySelector('[data-dg-stage]');
    var slot = figure.querySelector('[data-dg-slot]');
    var dialog = figure.querySelector('[data-dg-dialog]');
    var body = dialog.querySelector('[data-dg-body]');
    var presentButton = figure.querySelector('[data-dg-present]');
    var cue = figure.querySelector('[data-dg-cue]');
    var closeButton = dialog.querySelector('[data-dg-close]');
    var playButton = dialog.querySelector('[data-pa-play]');
    var fullButton = dialog.querySelector('[data-pa-full]');
    var findBox = dialog.querySelector('[data-pa-find]');
    var modes = {};
    [].forEach.call(dialog.querySelectorAll('[data-pa-mode]'), function (b) { modes[b.getAttribute('data-pa-mode')] = b; });
    // Present does nothing without a mounted viewer, so it is hidden unless mounting succeeds.
    presentButton.hidden = true;
    if (!PAD) return;
    var data;
    try { data = JSON.parse(figure.querySelector('script[data-dg-data]').textContent); } catch (e) { return; }
    var isOpen = false;
    var controller = null;
    var followScroll = null; // set below on a story-moment stage; restore() runs it once the overlay has closed

    // Capture phase on the figure, before the viewer's own listeners on the stage run. This also hides
    // wheel and pointermove over a figure from any listener further up the page (none exists today; the
    // viewer's listeners sit on the stage itself, so the hold-back cannot be narrower than a stop here).
    function holdBack(event) { if (!isOpen) event.stopPropagation(); }
    figure.addEventListener('wheel', holdBack, true);
    figure.addEventListener('pointermove', holdBack, true);

    // Registered before the viewer's key handler, so it runs first. Esc closes the overlay only when the
    // viewer has nothing of its own to close: a selection or route (the panel) and full screen come
    // first and the viewer handles them; the Find box handles its own Esc (defaultPrevented by then).
    dialog.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      var s = controller ? controller.state() : {};
      if (s.selected || s.route || s.fullscreen) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeOverlay();
    });
    // The browser's cancel (Esc with focus on the body, e.g. after Find) follows the same rule as the
    // keydown guard: close the panel or leave full screen first, the overlay last.
    dialog.addEventListener('cancel', function (event) {
      event.preventDefault();
      var s = controller ? controller.state() : {};
      if (s.selected || s.route) controller.closePanel();
      else if (s.fullscreen) controller.exitFullscreen();
      else closeOverlay();
    });

    // The tabs and the full-screen button mirror the controller.
    function sync(state) {
      if (modes.play) { modes.play.setAttribute('aria-pressed', String(state.presenting)); modes.play.disabled = state.steps === 0; }
      if (modes.explore) modes.explore.setAttribute('aria-pressed', String(!state.presenting));
      if (fullButton) {
        fullButton.textContent = state.fullscreen ? 'Exit full screen' : 'Full screen';
        fullButton.setAttribute('aria-pressed', String(state.fullscreen));
      }
    }
    controller = PAD.mount(stage, data, {
      keys: dialog, root: dialog.querySelector('[data-dg-root]'), onChange: sync,
      caption: dialog.querySelector('[data-pa-caption]'), chapters: dialog.querySelector('[data-pa-chapters]'),
      panel: dialog.querySelector('[data-pa-panel]'), tip: dialog.querySelector('[data-pa-tip]'),
      find: findBox, found: dialog.querySelector('[data-pa-found]'),
    });
    if (!controller) return;
    presentButton.hidden = false;
    if (modes.play) modes.play.addEventListener('click', function () { if (!controller.state().presenting) controller.present(0); });
    if (modes.explore) modes.explore.addEventListener('click', function () { controller.exit(); });
    if (fullButton) fullButton.addEventListener('click', function () { controller.toggleFullscreen(); });

    // Inline, nodes trace on hover and click but are not tab stops (a big diagram would add dozens
    // before the next section); in Present they are.
    var nodes = [].slice.call(stage.querySelectorAll('.pa-node'));
    function tabStops(on) { nodes.forEach(function (n) { n.tabIndex = on ? 0 : -1; }); }
    tabStops(false);

    // A diagram wider than the column keeps its text size and scrolls inside its slot: then the slot is a
    // labelled, focusable region (so the arrow keys scroll it, in a deck too), and a visible line says so (the
    // scroll bar alone is easy to miss, and a phone shows none).
    function syncRegion() {
      var scrolls = slot.scrollWidth > slot.clientWidth + 1;
      if (cue) cue.hidden = !scrolls;
      if (scrolls) {
        slot.setAttribute('role', 'region');
        slot.setAttribute('aria-label', slot.getAttribute('data-dg-label') + ' (scrolls sideways)');
        slot.tabIndex = 0;
      } else {
        slot.removeAttribute('role');
        slot.removeAttribute('aria-label');
        slot.tabIndex = -1;
      }
    }
    syncRegion();
    if (window.ResizeObserver) new window.ResizeObserver(syncRegion).observe(slot);
    else window.addEventListener('resize', syncRegion);

    // Play when it is showing, the Explore tab when there is a story but Play is not on (its transport
    // is hidden), else Close; keys work at once either way.
    function focusEntry() {
      var s = controller.state();
      if (s.presenting && playButton) playButton.focus();
      else if (s.steps > 0 && modes.explore) modes.explore.focus();
      else closeButton.focus();
    }
    // Find's Esc blurs the box to the body, outside the dialog: the dialog's keys go dead and the next
    // Esc arrives as a cancel. Hand focus back to the dialog.
    if (findBox) findBox.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && isOpen && document.activeElement !== findBox) focusEntry();
    });

    var sideways = 0; // the slot's scrollLeft while the stage is away
    function openOverlay() {
      if (isOpen) return;
      dialog.showModal();
      isOpen = true;
      sideways = slot.scrollLeft;
      slot.style.height = slot.offsetHeight + 'px'; // the page below does not jump while the stage is away
      slot.setAttribute('data-dg-away', ''); // on a pinned story stage story.css sizes the slot to the window instead
      body.appendChild(stage);
      tabStops(true);
      controller.present(0);
      focusEntry();
    }
    // The stage goes home before the presentation ends, so the final fit is measured inline. Full
    // screen goes too, and the viewer is reset (out of Play or Explore, selection, Find text, panel,
    // zoom), whichever tab the overlay closed from, so the inline figure and the next Present start clean.
    function restore() {
      if (!isOpen) return;
      isOpen = false;
      controller.exitFullscreen();
      slot.appendChild(stage);
      slot.style.height = '';
      slot.removeAttribute('data-dg-away');
      tabStops(false);
      resetQuietly(controller);
      syncRegion();
      slot.scrollLeft = sideways; // an empty slot scrolled back to 0; the reader's place is restored
      if (followScroll) followScroll(); // reset() left the story, so a pinned stage picks its beat (or its rest, or print's view) up again
    }
    function closeOverlay() {
      restore();
      if (dialog.open) dialog.close();
    }
    dialog.addEventListener('close', function () {
      restore();
      presentButton.focus();
    });
    presentButton.addEventListener('click', openOverlay);
    closeButton.addEventListener('click', closeOverlay);

    var stageEl = figure.closest ? figure.closest('.st-story') : null;
    if (stageEl && window.PAScroll) followScroll = storyMoment(figure, stageEl, controller, function () { return isOpen; });
  }

  // A viewer that fails here keeps the view it has: the overlay must still close, and a page that gave up must stay quiet.
  function resetQuietly(controller) {
    try { controller.reset(); } catch (e) { /* nothing left to undo */ }
  }

  // The story moment (a figure on a .st-story stage, story.js): while the stage is pinned, the scroll is the story's clock.
  // The viewer is handed the stage's progress (setProgress picks the beat and lights it) and the caption of that beat is
  // marked .is-on (story.css shows only that one). Where no beat runs the pinned stage rests on the whole diagram. A stage that
  // is not armed or not pinned (the engine reports p = 1 for it, and a phone is never pinned) leaves the story, keeps the
  // figure's opening view, and the caption list shows every beat. The engine tells subscribers only when the progress changes
  // and story.js has mounted already, so this runs once now; the stage's class is watched too, because a stage that is taken
  // out of the pin at progress 1 changes nothing else. The overlay (overlayOpen) owns the story while it is open. An older
  // make-diagram has no setProgress: no beat runs and the captions alone follow the scroll.
  // -> the function that brings the figure in step at once (after the overlay closes), or null when the stage cannot be followed.
  function storyMoment(figure, stageEl, controller, overlayOpen) {
    var PS = window.PAScroll;
    var captions = [].slice.call(figure.querySelectorAll('.st-captions > li'));
    var drives = typeof controller.setProgress === 'function';
    var resting = false; // on the whole diagram, so scrolling on inside the rest starts no new glide
    var printing = false;
    var broken = false; // following failed once: nothing follows the scroll any more
    var unsubscribe = null;
    var watch = null;

    // exit() alone goes to the opening view, which on a window up to 719px is a crop, so the whole drawing is asked for
    function rest(instant) {
      resting = true;
      if (controller.state().presenting) controller.exit();
      if (instant && controller.fitNow) controller.fitNow(); else controller.fit();
    }
    function follow(instant) {
      if (overlayOpen() || printing) return;
      var pinned = document.documentElement.classList.contains('pa-scroll') && !stageEl.classList.contains('pa-off');
      if (!pinned) {
        captions.forEach(function (li) { li.classList.remove('is-on'); });
        if (resting) { resting = false; controller.reset(); } // back to the ordinary figure's opening view
        else if (controller.state().presenting) controller.exit();
        return;
      }
      // the beats take the first REST_AT of the scroll; the rest holds the last caption over the whole diagram, so a reader
      // who leaves the stage leaves it with the whole picture, not a close-up of its last hop
      var p = PS.progressOf(stageEl);
      var t = Math.min(1, p / REST_AT);
      var at = PS.stepAt(t, captions.length);
      captions.forEach(function (li, i) { li.classList.toggle('is-on', i === at); });
      if (drives && p < REST_AT) { resting = false; controller.setProgress(t); }
      else if (instant || !resting) rest(instant);
    }
    // Print shows the whole diagram, and the screen then gets its beat back. It is done at once: no glide finishes before a
    // print snapshot. Printing fires beforeprint and afterprint, an emulated print media only flips the query, and either
    // may follow the other, so a repeat is ignored. While the overlay is open it keeps its own view and only the state is noted:
    // closing it brings the figure in step, in print too. An older make-diagram has no instant call; its pinned stage rests already.
    function setPrint(on) {
      if (on === printing) return;
      printing = on;
      if (!overlayOpen()) inStep();
    }
    function inStep() {
      if (printing && !broken) printView(); else attempt(true);
    }
    function printView() {
      resting = true;
      if (!controller.fitNow) return;
      try {
        controller.reset();
        controller.fitNow(true);
      } catch (e) {
        giveUp();
      }
    }
    var printMedia = window.matchMedia ? window.matchMedia('print') : null;
    function beforePrint() { setPrint(true); }
    // afterprint can come while the media is still print; its change event then brings the screen back, where the page can hear it
    function afterPrint() { setPrint(!!(printMedia && printMedia.addEventListener && printMedia.matches)); }
    function printChange(event) { setPrint(event.matches); }
    // Following failed (the engine did not mount this stage, or the viewer threw): nothing stays subscribed, watched or
    // listening, every beat shows, the engine lays the stage out again (unpinned if that is too tall) and the figure leaves the
    // story. Caught here, so it does not reach the engine, which would take the whole page out of its armed state.
    function giveUp() {
      broken = true;
      if (unsubscribe) unsubscribe();
      if (watch) watch.disconnect();
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
      if (printMedia && printMedia.removeEventListener) printMedia.removeEventListener('change', printChange);
      captions.forEach(function (li) { li.classList.add('is-on'); });
      // in print media every stage measures as one that fits, so the engine waits for the screen
      if (printMedia && printMedia.matches && printMedia.addEventListener) printMedia.addEventListener('change', layOut, { once: true });
      else layOut();
      resetQuietly(controller);
    }
    function layOut() { if (window.PAStory) window.PAStory.stage.refresh(); }
    function attempt(instant) {
      if (broken) return;
      try { follow(instant); } catch (e) { giveUp(); }
    }
    function onScroll() { attempt(false); }

    try {
      unsubscribe = PS.onProgress(stageEl, onScroll); // throws when the engine did not mount this stage
      if (window.MutationObserver) {
        watch = new window.MutationObserver(onScroll);
        watch.observe(stageEl, { attributes: true, attributeFilter: ['class'] });
      }
    } catch (e) {
      giveUp();
    }
    attempt(true);
    if (broken) return null;
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);
    if (printMedia && printMedia.addEventListener) printMedia.addEventListener('change', printChange);
    return inStep;
  }

  [].forEach.call(document.querySelectorAll('[data-diagram]'), setup);
})();
