// Supers on the stills (engine/kinds/supers-stills.mjs): the `screen` kind (a screenshot) and the `media` kind (a photo or a clip).
// The refusals, the seconds (a still stretches to its last super, a clip never does), the look gate (desk, cosmos, ledger, poster
// and keynote; pop and marker refuse), and the boxes: the plates stand in screen space inside the title-safe margin, a lower
// above the caption band and the media caption card, sizes from the look's scale times the unit. Pure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { registries } from '../../engine/registry.mjs';
import { sampleGraph } from '../../engine/graph/sample.mjs';
import { buildTimeline } from '../../engine/script/timing.mjs';
import { pinnedCards } from '../../engine/captions/index.mjs';
import { pathBox, walkPlaced } from '../../engine/review/marks.mjs';
import { safeMargin } from '../../engine/formats.mjs';
import { STILL_START, WAIT, holdSeconds, stillEnd, stillOverlaps, stillSpans } from '../../engine/kinds/supers-time.mjs';
import { isSuperCard } from '../../engine/kinds/supers.mjs';
import { clipSuperProblems, stillMinSeconds, stillSuperNodes, stillSuperProblems, superField } from '../../engine/kinds/supers-stills.mjs';
import { validateFilm } from '../../scripts/v2/spec.mjs';
import { IMAGES, FPS, all, expandIn, expandShot, filmOf, overlaps } from './helpers/kinds.mjs';

const GATED = ['desk', 'cosmos', 'ledger', 'poster', 'keynote'];
const SAY = 'This is the weekly report. The total sits at the bottom of the page.';
const LONG = 'x'.repeat(42);
const near = (a, b, label) => assert.ok(Math.abs(a - b) < 1e-6, `${label}: ${a} is not ${b}`);
const screen = (extra = {}) => ({ id: 's', show: 'screen', src: 'shot.png', say: SAY, ...extra });
const photo = (extra = {}) => ({ id: 'm', show: 'media', src: 'shot.png', say: SAY, ...extra });
const problems = (kind, shot, look = 'desk', extra = {}) => registries.kinds.get(kind).validate(shot, { look: registries.looks.get(look), format: '16:9', ...extra }).filter((p) => p.path.startsWith('supers'));
const own = (kind, shot) => stillSuperProblems(shot, { look: registries.looks.get('desk'), kind });
const captioned = (shot, look, format = '16:9') => expandIn(filmOf([shot], look, format, { captions: true }));

// The canvas box of a card's text-card paper at second t (the cards are pinned: no camera), or null when it is off.
function paperAt(group, t) {
  let box = null;
  walkPlaced(sampleGraph([group], t), (n, m, parent) => { if (n.props.textCard === true && parent !== null) box = pathBox(n, m); });
  return box;
}
const supersOf = (out) => out.nodes.filter((n) => isSuperCard(n.id));
const midOf = (group) => { const k = group.tracks.opacity.points; return (k[1].t + k[3].t) / 2; };

// ---- refusals ----

test('a screen or media shot with a lower super validates in the five looks that draw supers', () => {
  for (const look of GATED) {
    assert.deepEqual(problems('screen', screen({ supers: [{ text: 'The weekly total' }] }), look), [], `screen in ${look}`);
    assert.deepEqual(problems('media', photo({ supers: [{ text: 'The weekly total', place: 'chip' }] }), look), [], `media in ${look}`);
  }
});

test('pop and marker draw no supers: the look message on each kind they draw, and the kind support message where they lack the kind', () => {
  const shot = { supers: [{ text: 'The weekly total' }] };
  for (const [kind, look, make] of [['screen', 'pop', screen], ['media', 'pop', photo], ['media', 'marker', photo]]) {
    assert.deepEqual(problems(kind, make(shot), look), [{ path: 'supers', message: `look "${look}" draws no supers on ${kind}: leave supers out` }], `${kind} in ${look}`);
  }
  assert.deepEqual(problems('screen', screen(shot), 'marker'), [], 'marker has no screen: show says so, supers add nothing');
});

test('beside is refused with its reason, a step is refused, a place that is not lower or chip is named', () => {
  assert.deepEqual(own('screen', screen({ supers: [{ text: 'Hi there', place: 'beside' }] })), [{ path: 'supers[0].place', message: 'beside needs a walk step' }]);
  assert.deepEqual(own('media', photo({ supers: [{ text: 'Hi there', step: 'open' }] })), [{ path: 'supers[0].step', message: 'step is a walk field: time a super on this shot with at, the seconds from its start' }]);
  assert.deepEqual(own('screen', screen({ supers: [{ text: 'Hi there', place: 'above' }] })), [{ path: 'supers[0].place', message: 'place "above" is not one of lower, chip' }]);
});

test('at most 8 supers and 42 characters each; a film narrated by one recording cannot stretch a shot to them', () => {
  const eight = Array.from({ length: 8 }, (_, i) => ({ text: `Number ${i}`, at: i * 2 }));
  assert.deepEqual(own('screen', screen({ supers: eight })), []);
  assert.deepEqual(own('screen', screen({ supers: [...eight, { text: 'One more', at: 20 }] })), [{ path: 'supers', message: '9 supers; at most 8' }]);
  assert.deepEqual(own('screen', screen({ supers: [{ text: 'x'.repeat(43) }] })), [{ path: 'supers[0].text', message: 'text is 43 characters; at most 42: shorten it' }]);
  assert.match(problems('screen', screen({ supers: [{ text: 'Hi there' }] }), 'desk', { recording: true })[0].message, /one recording/);
});

test('the film validator reaches these refusals; a negative at, a blank text and a stray field are refused by the schema', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'mm-v2-supers-stills-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, 'shot.png'), 'x');
  const check = (supers) => validateFilm({ version: 2, look: 'desk', shots: [screen({ supers })] }, { specDir: dir }).errors.map((e) => `${e.path}: ${e.message}`);
  assert.deepEqual(check([{ text: 'The weekly total', at: 1, place: 'chip' }]), []);
  assert.ok(check([{ text: 'Hi there', place: 'beside' }]).some((e) => e.includes('beside needs a walk step')));
  assert.ok(check([{ text: 'Hi there', step: 'open' }]).some((e) => e.includes('walk field')));
  assert.ok(check([{ text: 'Hi there', at: -1 }]).length > 0, 'a negative at');
  assert.ok(check([{ text: '   ' }]).length > 0, 'a blank text');
  assert.ok(check([{ text: 'Hi there', side: 'left' }]).length > 0, 'an unknown field');
});

// ---- the seconds ----

test('supers without at play in their place\'s order from 0.4 s in; one with at starts there', () => {
  const [a, b, chip, timed] = stillSpans([{ text: 'First one' }, { text: 'Second one' }, { text: 'A chip', place: 'chip' }, { text: 'Timed', at: 9, place: 'chip' }]);
  near(a.from, STILL_START, 'the first lower');
  near(a.to, STILL_START + holdSeconds('First one'), 'its end');
  near(b.from, a.to + WAIT, 'the second lower follows it');
  near(chip.from, STILL_START, 'a chip is in its own place');
  near(timed.from, 9, 'at');
  near(timed.to, 9 + holdSeconds('Timed'), 'at, plus its hold');
});

test('two supers of one place that overlap in time are refused at the later one\'s at, naming the seconds; touching ones pass', () => {
  const clash = own('screen', screen({ supers: [{ text: 'First one', at: 1 }, { text: 'Second one', at: 2 }] }));
  assert.deepEqual(clash, [{ path: 'supers[1].at', message: 'starts at 2 s while supers[0] is still up in lower until 2.5 s: start it from 2.5 s, or give it the other place' }]);
  assert.deepEqual(own('screen', screen({ supers: [{ text: 'First one', at: 1 }, { text: 'Second one', at: 2, place: 'chip' }] })), [], 'another place');
  assert.deepEqual(own('screen', screen({ supers: [{ text: 'First one', at: 1 }, { text: 'Second one', at: 2.5 }] })), [], 'starts as the first ends');
  assert.deepEqual(stillOverlaps(stillSpans([{ text: 'A', at: 0 }, { text: 'B', at: 1 }])), [{ index: 1, other: 0 }]);
});

test('a still lasts until its last super is gone: the shot stretches, and a film with no supers is as long as before', () => {
  const films = (supers) => buildTimeline(filmOf([{ id: 'p', show: 'screen', src: 'shot.png', hold: 1, ...(supers ? { supers } : {}) }]), { fps: FPS });
  const supers = [{ text: LONG, at: 1 }];
  assert.ok(films(supers).duration >= 1 + holdSeconds(LONG) - 1e-9, `the shot lasts ${films(supers).duration} s`);
  assert.equal(films([]).duration, films(undefined).duration, 'an empty list changes nothing');
  assert.equal(stillMinSeconds({}), 0);
  near(stillEnd([{ text: LONG, at: 1 }]), 1 + holdSeconds(LONG), 'stillEnd');
  const media = buildTimeline(filmOf([{ id: 'p', show: 'media', src: 'shot.png', hold: 1, supers }]), { fps: FPS });
  assert.ok(media.duration >= 1 + holdSeconds(LONG) - 1e-9, 'a photo stretches too');
});

test('a clip is never stretched: a super past its out is refused naming the seconds, and the shot keeps its length', () => {
  const clip = (supers) => photo({ src: 'clip.mp4', hold: 2, in: 1, out: 3, supers });
  assert.deepEqual(problems('media', clip([{ text: 'Hi', at: 0.1 }])), []);
  assert.deepEqual(problems('media', clip([{ text: LONG, at: 0.1 }])), [{ path: 'supers[0].at', message: 'ends at 2.7 s, after the clip ends at 2 s; a clip shot is never stretched: start it sooner or shorten its text' }]);
  const timeline = buildTimeline(filmOf([clip([{ text: 'Hi', at: 0.1 }])]), { fps: FPS });
  assert.equal(timeline.duration, buildTimeline(filmOf([clip(undefined)]), { fps: FPS }).duration);
});

test('a clip whose decoded length is shorter than its supers is refused where it is drawn', () => {
  IMAGES.set('clip.mp4', { width: 1600, height: 1000, clip: { count: 60, from: 0, fps: FPS, duration: 2 } });
  try {
    const shot = (text) => ({ id: 'm', show: 'media', src: 'clip.mp4', hold: 3, supers: [{ text, at: 0.2 }] });
    assert.throws(() => expandShot(shot(LONG), 'keynote'), /supers\[0\]: ends at 2\.8 s, after the clip's shot ends at 2 s/);
    assert.ok(supersOf(expandShot(shot('Hi'), 'keynote')).length === 1, 'a short super is drawn');
  } finally {
    IMAGES.delete('clip.mp4');
  }
});

// The clip's real length is known only once it is decoded (scripts/v2/clips.mjs prepareClips hands clipSuperProblems the decode's
// from, count and fps): a super past it is a problem at that super, in the film's usual form, never the page's RangeError.
test('a super that outlasts its decoded clip is a problem at that super, with or without an out', () => {
  const decoded = { from: 0, count: 60, fps: FPS }; // 2 s
  const clip = (supers, extra = {}) => photo({ src: 'clip.mp4', ...extra, supers });
  const message = 'ends at 2.8 s but the clip lasts 2 s; shorten the text, move it earlier or trim less';
  assert.deepEqual(clipSuperProblems(clip([{ text: LONG, at: 0.2 }]), decoded), [{ path: 'supers[0]', message }], 'no out');
  assert.deepEqual(clipSuperProblems(clip([{ text: 'Hi', at: 0.2 }, { text: LONG, at: 0.2, place: 'chip' }]), decoded).map((p) => p.path), ['supers[1]'], 'the late one is named');
  assert.deepEqual(clipSuperProblems(clip([{ text: 'Hi', at: 0.2 }]), decoded), [], 'a short super fits');
  assert.deepEqual(clipSuperProblems(clip([{ text: LONG, at: 0.2 }], { in: 1, out: 4 }), { from: 1, count: 60, fps: FPS }).map((p) => p.message), [message], 'an out the decode falls short of');
  assert.deepEqual(clipSuperProblems(clip([{ text: LONG, at: 0.2 }], { in: 1, out: 2 }), { from: 1, count: 90, fps: FPS }).map((p) => p.message), [message.replace('lasts 2 s', 'lasts 1 s')], 'an out shorter than the decode');
  assert.deepEqual(clipSuperProblems(clip(undefined), decoded), [], 'no supers');
});

// A clip shot is never stretched: a super that would still be up when its SHOT ends (a short hold or narration over a longer clip) is
// a problem too, in the clip's form but naming the shot.
test('a super that outlasts its shot, though not its clip, is a problem at that super', () => {
  const decoded = { from: 0, count: 300, fps: FPS }; // 10 s
  const clip = (supers, extra = {}) => photo({ src: 'clip.mp4', in: 0, out: 10, ...extra, supers });
  const message = 'ends at 5.1 s but the shot lasts 3 s; shorten the text, move it earlier or hold the shot longer';
  const late = clip([{ text: LONG, at: 2.5 }]);
  assert.deepEqual(clipSuperProblems(late, { ...decoded, shotSeconds: 3 }), [{ path: 'supers[0]', message }], 'the shot is the shorter');
  assert.deepEqual(clipSuperProblems(late, decoded), [], 'no shot length given: only the clip is judged');
  assert.deepEqual(clipSuperProblems(late, { ...decoded, shotSeconds: 6 }), [], 'the shot is long enough');
  assert.deepEqual(clipSuperProblems(clip([{ text: LONG, at: 2.5 }]), { from: 0, count: 90, fps: FPS, shotSeconds: 8 }).map((p) => p.message), ['ends at 5.1 s but the clip lasts 3 s; shorten the text, move it earlier or trim less'], 'the clip is the shorter');
  assert.deepEqual(clipSuperProblems(clip([{ text: LONG, at: 0.2 }]), { from: 0, count: 60, fps: FPS, shotSeconds: 2 }).map((p) => p.message.includes('the clip lasts')), [true], 'both equal: the clip is named');
});

test('a super past the shot that reaches the page is a plain Error, which the run reports as a finding, never a RangeError fault', () => {
  IMAGES.set('clip.mp4', { width: 1600, height: 1000, clip: { count: 300, from: 0, fps: FPS, duration: 10 } });
  try {
    const shot = { id: 'm', show: 'media', src: 'clip.mp4', in: 0, out: 10, hold: 3, supers: [{ text: LONG, at: 2.5 }] };
    assert.throws(() => expandShot(shot, 'keynote'), (e) => e.constructor === Error && /supers\[0\]: ends at 5\.1 s, after the clip's shot ends at 3 s/.test(e.message));
  } finally {
    IMAGES.delete('clip.mp4');
  }
});

// ---- the boxes ----

test('a film with no supers is unchanged: no super node and the same nodes with an empty list', () => {
  for (const [make, look] of [[screen, 'desk'], [photo, 'keynote'], [photo, 'cosmos'], [screen, 'ledger']]) {
    const plain = expandShot(make(), look), empty = expandShot(make({ supers: [] }), look);
    assert.deepEqual(JSON.parse(JSON.stringify(empty.nodes)), JSON.parse(JSON.stringify(plain.nodes)), `${look}`);
    assert.equal(supersOf(plain).length, 0);
  }
});

test('lower and chip are pinned cards in screen space, inside the title-safe margin, and the chip stands top left', () => {
  for (const look of GATED) {
    for (const format of ['16:9', '9:16', '1:1']) {
      for (const make of [screen, photo]) {
        const out = captioned(make({ supers: [{ text: LONG }, { text: 'New', place: 'chip' }] }), look, format);
        const [lower, chip] = supersOf(out);
        const m = safeMargin([out.canvas.w, out.canvas.h]);
        for (const [group, name] of [[lower, 'lower'], [chip, 'chip']]) {
          assert.equal(group.props.fixed, true, `${look} ${format} ${name} is pinned`);
          const [x, y, w, h] = paperAt(group, midOf(group));
          assert.ok(x >= m - 1e-6 && y >= m - 1e-6 && x + w <= out.canvas.w - m + 1e-6 && y + h <= out.canvas.h - m + 1e-6, `${look} ${format} ${name} ${[x, y, w, h].map(Math.round)} inside the ${m} px margin`);
        }
        const [cx, cy] = paperAt(chip, midOf(chip));
        // the top left of the area: the margin, or the platform zone's edge where the look composes in it (cosmos on a tall frame)
        assert.ok(cx < out.canvas.w / 4 && cy < out.canvas.h / 3, `${look} ${format}: the chip stands at ${Math.round(cx)}, ${Math.round(cy)}`);
      }
    }
  }
});

test('a lower super stands above the caption band, and the captions\' zone keeps clear of it', () => {
  for (const look of GATED) {
    const out = captioned(screen({ supers: [{ text: 'The weekly total' }] }), look);
    const [lower] = supersOf(out);
    const box = paperAt(lower, midOf(lower));
    const style = registries.captions.get(out.ctx.look.captions);
    const free = style.zone({ ...out.ctx, avoid: [], marks: [] });
    assert.ok(box[1] + box[3] <= free[1] + 1e-6, `${look}: the lower ends at ${box[1] + box[3]}, the caption zone starts at ${free[1]}`);
    const avoid = pinnedCards(out.nodes, out.timing.duration);
    assert.ok(avoid.some((b) => b.every((v, i) => Math.abs(v - box[i]) < 1e-6)), `${look}: the caption placer is told the super's real box`);
    assert.ok(!overlaps(style.zone({ ...out.ctx, avoid, marks: [] }), box), `${look}: the zone and the super do not meet`);
  }
});

test('a lower super is at least a lower third\'s size and a chip is a pill: sizes come from the look\'s scale, in units', () => {
  for (const look of GATED) {
    const out = captioned(screen({ supers: [{ text: 'The weekly total' }, { text: 'New', place: 'chip' }] }), look);
    const [lower, chip] = supersOf(out);
    const size = (g) => g.children.find((c) => c.type === 'text').props.font.size;
    const { scale } = registries.looks.get(look);
    near(size(lower), scale[1], `${look} lower`);
    near(size(chip), scale[0], `${look} chip`);
    assert.ok(size(lower) >= 44 && size(chip) >= 28, `${look}: ${size(lower)} and ${size(chip)} units`);
    const [, , w, h] = paperAt(chip, midOf(chip));
    assert.ok(w > h, 'a chip is wider than tall');
  }
});

test('sizes and positions scale with the frame: doubled on a canvas twice the size', () => {
  const shot = { id: 's', supers: [{ text: 'The weekly total' }, { text: 'New', place: 'chip' }] };
  const ctx = { ...captioned(screen(), 'keynote').ctx, captions: false };
  const one = stillSuperNodes(shot, ctx, { kind: 'screen' });
  const two = stillSuperNodes(shot, { ...ctx, canvas: { w: 3840, h: 2160 }, unit: 2 }, { kind: 'screen' });
  assert.equal(one.length, 2);
  one.forEach((g, i) => {
    const a = paperAt(g, midOf(g)), b = paperAt(two[i], midOf(two[i]));
    a.forEach((v, k) => near(b[k], 2 * v, `box ${i} value ${k}`));
    near(two[i].children.find((c) => c.type === 'text').props.font.size, 2 * g.children.find((c) => c.type === 'text').props.font.size, `font ${i}`);
  });
});

test('a long super wraps inside the area of a tall frame, and one unbreakable word is set smaller, instead of leaving it', () => {
  for (const look of GATED) {
    const [wrapped, word] = supersOf(captioned(screen({ supers: [{ text: 'Every single order, one search, one click' }, { text: LONG, place: 'chip' }] }), look, '9:16'));
    for (const [group, name] of [[wrapped, 'wrapped'], [word, 'word']]) {
      const [x, , w] = paperAt(group, midOf(group));
      assert.ok(x >= 60 - 1e-6 && x + w <= 1080 - 60 + 1e-6, `${look} ${name}: ${Math.round(x)} to ${Math.round(x + w)}`);
    }
    assert.ok(wrapped.children.find((c) => c.type === 'text').props.layout.lines.length >= 2, `${look}: the lower wraps to two lines`);
  }
});

test('a media caption card and a lower super are two text cards that never overlap, in bleed and as a cut-out', () => {
  for (const look of ['desk', 'keynote', 'cosmos']) {
    for (const fit of ['bleed', 'cutout']) {
      for (const format of ['16:9', '9:16']) {
        const out = captioned(photo({ fit, caption: 'The harbour at dawn', supers: [{ text: LONG }] }), look, format);
        const [lower] = supersOf(out);
        const box = paperAt(lower, midOf(lower));
        assert.ok(out.boxes.caption, `${look} ${fit}: the caption has a box`);
        assert.ok(!overlaps(out.boxes.caption, box), `${look} ${fit} ${format}: the card ${out.boxes.caption.map(Math.round)} and the super ${box.map(Math.round)} meet`);
      }
    }
  }
});

test('the text of a super is found at its field on both kinds; the shot\'s other nodes are not', () => {
  const shot = screen({ supers: [{ text: 'The weekly total' }] });
  assert.equal(registries.kinds.get('screen').nodeField(shot, 's.super0.text'), 'supers[0].text');
  assert.equal(registries.kinds.get('media').nodeField(photo(), 'm.super3.text'), 'supers[3].text');
  assert.equal(registries.kinds.get('media').nodeField(photo(), 'm.caption'), 'caption');
  assert.equal(superField(shot, 's.superb.text'), undefined);
  const out = expandShot(shot, 'desk');
  assert.ok(all(out.nodes).filter((n) => n.type === 'text' && n.id.includes('.super')).every((n) => registries.kinds.get('screen').nodeField(shot, n.id) === 'supers[0].text'));
});
