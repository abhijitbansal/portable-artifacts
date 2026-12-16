// Supers on a walk shot (engine/kinds/supers.mjs, supers-time.mjs): short text laid over the moving product picture. Their hold
// seconds, the refusals, the one-at-a-time schedule per place, the nodes (pinned `lower` and `chip`, a `beside` that follows its
// box through the camera), the shot stretching to the last one, and the `super-covers` check. Pure: the committed take, expanded
// in studio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import { sample } from '../../engine/time/track.mjs';
import { sampleGraph } from '../../engine/graph/sample.mjs';
import { layeredCamera, pointThroughCamera } from '../../engine/graph/camera.mjs';
import { pathBox, walkPlaced } from '../../engine/review/marks.mjs';
import { pinnedCards } from '../../engine/captions/index.mjs';
import { walkSetup } from '../../engine/kinds/walk-layout.mjs';
import { walkPlan, walkProblems, superSpans } from '../../engine/kinds/walk-time.mjs';
import { holdSeconds, superProblems, scheduleSupers, superNodes, isSuperCard, TEXT_MAX, SUPERS_MAX, FADE, WAIT } from '../../engine/kinds/supers.mjs';
import { validateFilm } from '../../scripts/v2/spec.mjs';
import { all } from './helpers/kinds.mjs';
import { EXAMPLES_DIR, STEPS, committed, expandWalk, walkFilm, walkShot } from './helpers/walk.mjs';

const near = (actual, wanted, label) => assert.ok(Math.abs(actual - wanted) < 1e-9, `${label}: ${actual} is not ${wanted}`);
const walk = registries.kinds.get('walk');
const studio = registries.looks.get('studio');
const lookData = studio.kinds.walk;
const byId = (out, id) => all(out.nodes).find((n) => n.id === id);
const problems = (shot) => superProblems(shot, { stepIds: STEPS, lookData, lookName: 'studio', kind: 'walk' });

// The canvas box of a card's text-card paper at second t (camera not applied: a super is pinned), or null when it is off.
function paperAt(group, t) {
  let box = null;
  walkPlaced(sampleGraph([group], t), (n, m, parent) => { if (n.props.textCard === true && parent !== null) box = pathBox(n, m); });
  return box;
}

// The second a card is fully on, in the middle of its span (its opacity track: off, fade in, on, fade out, off).
const midOf = (group) => { const k = group.tracks.opacity.points; return (k[1].t + k[3].t) / 2; };

// A picture-space box as it stands on the canvas through camera `cam`.
function screenBox([x, y, w, h], cam, canvas) {
  const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map((p) => pointThroughCamera(p, cam, canvas));
  const [xs, ys] = [corners.map((c) => c[0]), corners.map((c) => c[1])];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

// the shot expanded in studio with its setup (the plan's steps, the boxes)
function superShot(supers) {
  const shot = walkShot({ supers });
  const out = expandWalk(walkFilm(shot, { look: 'studio' }), { w: committed() });
  return { shot, out, setup: walkSetup(shot, out.ctx) };
}

// ---- seconds ----

test('holdSeconds is the longer of 1.5 s and a twentieth of a second a character plus half a second', () => {
  near(holdSeconds('Every order, one search'), 1.65, 'a 23 character text');
  assert.equal(holdSeconds('Hi'), 1.5);
  near(holdSeconds('x'.repeat(TEXT_MAX)), 2.6, 'a 42 character text');
});

// ---- refusals ----

test('a super of 42 characters passes; 43 is refused at its text', () => {
  assert.deepEqual(problems({ supers: [{ text: 'x'.repeat(42), step: 'tab' }] }), []);
  assert.deepEqual(problems({ supers: [{ text: 'x'.repeat(43), step: 'tab' }] }), [{ path: 'supers[0].text', message: 'text is 43 characters; at most 42: shorten it' }]);
});

test('nine supers are refused; eight pass', () => {
  const eight = Array.from({ length: SUPERS_MAX }, (_, i) => ({ text: `Number ${i}`, step: STEPS[i % 5], place: ['lower', 'chip', 'beside'][Math.floor(i / 5)] }));
  assert.deepEqual(problems({ supers: eight }), []);
  const nine = [...eight, { text: 'One more', step: 'hover', place: 'chip' }];
  assert.deepEqual(problems({ supers: nine }), [{ path: 'supers', message: '9 supers; at most 8' }]);
});

test('a step the shot lacks is refused with a did-you-mean; a place that is not beside, lower or chip is refused', () => {
  assert.deepEqual(problems({ supers: [{ text: 'Hi there', step: 'hovr' }] }), [{ path: 'supers[0].step', message: 'no step "hovr" in this shot; did you mean "hover"? (steps: open, tab, search, hover, add)' }]);
  assert.deepEqual(problems({ supers: [{ text: 'Hi there', step: 'tab', place: 'above' }] }), [{ path: 'supers[0].place', message: 'place "above" is not one of beside, lower, chip' }]);
});

test('two supers on one step in one place are refused (the place defaults to lower); in two places they pass', () => {
  const twice = problems({ supers: [{ text: 'First', step: 'tab' }, { text: 'Second', step: 'tab', place: 'lower' }] });
  assert.deepEqual(twice, [{ path: 'supers[1].place', message: 'step "tab" already has a lower super (supers[0]); keep one' }]);
  assert.deepEqual(problems({ supers: [{ text: 'First', step: 'tab' }, { text: 'Second', step: 'tab', place: 'chip' }] }), []);
});

test('a look with no supers data refuses supers; a shot with none is never judged', () => {
  const found = superProblems({ supers: [{ text: 'Hi there', step: 'tab' }] }, { stepIds: STEPS, lookData: {}, lookName: 'keynote', kind: 'walk' });
  assert.deepEqual(found, [{ path: 'supers', message: 'look "keynote" draws no supers on walk: leave supers out' }]);
  assert.deepEqual(superProblems({}, { stepIds: STEPS, lookData: {}, lookName: 'keynote', kind: 'walk' }), []);
});

test('the walk kind refuses supers in keynote and desk with the look message, and accepts them in studio', () => {
  const shot = walkShot({ supers: [{ text: 'Every order, one search', step: 'search' }] });
  for (const name of ['keynote', 'desk']) {
    const found = walk.validate(shot, { look: registries.looks.get(name), format: '16:9' }).filter((p) => p.path.startsWith('supers'));
    assert.deepEqual(found, [{ path: 'supers', message: `look "${name}" draws no supers on walk: leave supers out` }], name);
  }
  assert.deepEqual(walk.validate(shot, { look: studio, format: '16:9' }).filter((p) => p.path.startsWith('supers')), []);
});

test('the film validator reaches the kind\'s refusals (the schema leaves count, length and place to them) and refuses a stray field', () => {
  const check = (supers) => validateFilm(walkFilm(walkShot({ supers }), { look: 'studio' }), { specDir: EXAMPLES_DIR }).errors.map((e) => `${e.path}: ${e.message}`);
  assert.deepEqual(check([{ text: 'Every order, one search', step: 'search', place: 'chip' }]), []);
  assert.ok(check([{ text: 'x'.repeat(43), step: 'tab' }]).some((e) => e.includes('at most 42')), 'a long text reads the kind\'s message');
  assert.ok(check([{ text: 'Hi there', step: 'tab', side: 'left' }]).length > 0, 'an unknown field is refused');
  assert.ok(check([{ text: '   ', step: 'tab' }]).length > 0, 'a blank text is refused');
});

test('a beside super on a step the take has no box for is refused where the take is read', () => {
  const found = walkProblems({ ...walkShot(), supers: [{ text: 'Open', step: 'open', place: 'beside' }, { text: 'Open', step: 'open', place: 'chip' }] }, {}, committed());
  assert.deepEqual(found.filter((p) => p.path.startsWith('supers')), [{ path: 'supers[0].step', message: 'beside super on step open: the take has no box for it' }]);
});

// ---- schedule ----

test('a super starts where startOf says; a later one in the same place waits for the earlier one\'s end plus 0.2 s', () => {
  const supers = [{ text: 'Every order, one search', step: 'tab' }, { text: 'Pick a tab', step: 'search' }];
  const [first, second] = scheduleSupers(supers, (s) => (s.step === 'tab' ? 4 : 4.5));
  near(first.from, 4, 'first from');
  near(first.to, 4 + holdSeconds(supers[0].text), 'first to');
  near(second.from, first.to + WAIT, 'the second waits');
  near(second.to, second.from + holdSeconds(supers[1].text), 'second to');
  assert.equal(second.place, 'lower', 'the place is filled in');
});

test('supers in different places overlap in time, and one that starts after the wait starts on its own second', () => {
  const [lower, chip, late] = scheduleSupers([{ text: 'Lower one', step: 'a' }, { text: 'Chip one', step: 'b', place: 'chip' }, { text: 'Lower two', step: 'c' }], (s) => ({ a: 1, b: 1.2, c: 9 })[s.step]);
  near(chip.from, 1.2, 'a chip does not wait for a lower');
  assert.ok(chip.from < lower.to, 'they overlap in time');
  near(late.from, 9, 'a later start beyond the wait stands');
});

test('the schedule keeps the order the supers were given and does not change them', () => {
  const given = [{ text: 'Second step', step: 'b' }, { text: 'First step', step: 'a' }];
  const out = scheduleSupers(given, (s) => ({ a: 1, b: 3 })[s.step]);
  assert.deepEqual(out.map((s) => s.text), ['Second step', 'First step']);
  assert.equal(given[0].from, undefined);
});

// ---- the shot's seconds ----

test('a super on the last step stretches the shot to its end', () => {
  const { out, setup } = superShot([{ text: 'x'.repeat(42), step: 'add' }]);
  const [span] = superSpans(walkShot({ supers: [{ text: 'x'.repeat(42), step: 'add' }] }), setup.plan);
  near(span.from, setup.plan.steps[4].act, 'from the act');
  assert.ok(span.to > setup.plan.steps[4].end + 0.5, 'longer than the step\'s own hold');
  assert.ok(out.timing.duration >= span.to - 1e-9, `the shot lasts ${out.timing.duration} s, the super ends at ${span.to} s`);
  assert.ok(setup.plan.end >= span.to - 1e-9, 'the plan counts it');
});

test('a super longer than its step\'s hold holds the next step back, as a lift does', () => {
  const plain = superShot([]).setup.plan;
  const held = superShot([{ text: 'x'.repeat(42), step: 'tab' }]).setup.plan;
  assert.ok(held.steps[1].until >= held.steps[1].act + holdSeconds('x'.repeat(42)) - 1e-9, 'until covers the super');
  assert.ok(held.steps[2].start >= plain.steps[2].start, 'no step starts sooner');
});

test('a film with no supers plans exactly as before: an empty list changes nothing', () => {
  const none = superShot(undefined).setup.plan;
  const empty = superShot([]).setup.plan;
  assert.deepEqual(empty, none);
  assert.ok(!all(expandWalk(walkFilm(walkShot(), { look: 'studio' }), { w: committed() }).nodes).some((n) => /\.super\d/.test(n.id)), 'no super node');
});

test('the plan\'s hold and the schedule agree: scheduleSupers over the finished plan ends where walkPlan stretched to', () => {
  const supers = [{ text: 'Every order, one search', step: 'tab' }, { text: 'Add it in one click', step: 'search' }, { text: 'x'.repeat(40), step: 'hover' }];
  const shot = walkShot({ supers });
  const out = expandWalk(walkFilm(shot, { look: 'studio' }), { w: committed() });
  const setup = walkSetup(shot, out.ctx);
  const spans = superSpans(shot, setup.plan);
  spans.forEach((span, k) => {
    const step = setup.plan.steps.find((s) => s.id === supers[k].step);
    assert.ok(step.until >= span.to - 1e-9, `step ${step.id} holds until ${step.until}, its super ends at ${span.to}`);
  });
  const again = walkPlan(shot, out.timing, committed(), {});
  assert.ok(again.end >= Math.max(...spans.map((s) => s.to)) - 1e-9);
});

// ---- the nodes ----

test('supers sit above the spot and below the cursor', () => {
  const shot = walkShot({ spot: [{ step: 'hover' }], supers: [{ text: 'Every order, one search', step: 'search' }] });
  const out = expandWalk(walkFilm(shot, { look: 'studio' }), { w: committed() });
  const ids = out.nodes.map((n) => n.id);
  assert.ok(ids.indexOf('w.super0') > ids.indexOf('w.spot0'), 'after the spot');
  assert.ok(ids.indexOf('w.super0') < ids.indexOf('w.cursor'), 'before the cursor');
});

test('a lower super is a pinned card: fixed, holding a text-card paper, so captions step round it', () => {
  const { out, setup } = superShot([{ text: 'Every order, one search', step: 'search' }]);
  const group = byId(out, 'w.super0');
  assert.equal(group.props.fixed, true);
  const paper = group.children.find((c) => c.props.textCard === true);
  assert.ok(paper, 'a text-card paper');
  assert.equal(paper.props.fill, studio.palette.ink, 'a solid plate in the colour opposite the page\'s');
  assert.equal(paper.props.opacity, 1);
  assert.equal(group.children.find((c) => c.type === 'text').props.fill, studio.palette.card);
  const [span] = superSpans(walkShot({ supers: [{ text: 'Every order, one search', step: 'search' }] }), setup.plan);
  const found = pinnedCards(out.nodes, out.timing.duration);
  assert.ok(found.length > 0, 'pinnedCards (what the caption styles avoid) finds the paper');
  const box = paperAt(group, (span.from + span.to) / 2);
  assert.ok(found.some((b) => b.every((v, i) => Math.abs(v - box[i]) < 1e-6)), 'and it is the one the super draws');
  assert.ok(box[0] >= 60 - 1e-6 && box[0] + box[2] <= 1920 - 60 + 1e-6, 'inside the side margins');
  assert.ok(box[1] > 1080 / 2, 'in the lower half');
  assert.ok(box[3] >= 70, `a plate ${Math.round(box[3])} px tall holds a 48 px line with padding`);
  assert.equal(paperAt(group, span.from - 1), null, 'not found while the super is off, so a caption may use the room');
});

test('a lower super stands in screen space above the caption band, in the lower-left safe area; the caption zone is clear of it', () => {
  const shot = walkShot({ supers: [{ text: 'Every order, one search', step: 'search' }] });
  const out = expandWalk(walkFilm(shot, { look: 'studio', captions: true }), { w: committed() });
  assert.equal(out.ctx.captions, true);
  const group = byId(out, 'w.super0');
  const box = paperAt(group, midOf(group));
  const style = registries.captions.get(out.ctx.look.captions);
  const free = style.zone({ ...out.ctx, avoid: [], marks: [] });
  assert.ok(box[0] >= 60 - 1e-6 && box[0] < 1920 / 4, `at the left: ${Math.round(box[0])}`);
  assert.ok(box[1] + box[3] <= free[1] + 1e-6, `ends at ${Math.round(box[1] + box[3])}, the caption band starts at ${Math.round(free[1])}`);
  const avoid = pinnedCards(out.nodes, out.timing.duration);
  assert.ok(![style.zone({ ...out.ctx, avoid, marks: [] })].some((zone) => zone[0] < box[0] + box[2] && box[0] < zone[0] + zone[2] && zone[1] < box[1] + box[3] && box[1] < zone[1] + zone[3]), 'a caption and a lower super share no band');
});

test('a super is the film\'s on-screen copy: a lower is 48 units, a chip and a beside 34 (the look\'s scale), sized by the unit', () => {
  const { out } = superShot([{ text: 'Every order, one search', step: 'search' }, { text: 'New', step: 'tab', place: 'chip' }, { text: 'One click', step: 'hover', place: 'beside' }]);
  const size = (g) => (g.children.find((c) => c.type === 'text') ?? g.children.find((c) => c.id.endsWith('.label')).children.find((c) => c.type === 'text')).props.font.size;
  assert.deepEqual([size(byId(out, 'w.super0')), size(byId(out, 'w.super1')), size(byId(out, 'w.super2'))], [48, 34, 34]);
  assert.equal(out.ctx.unit, 1);
});

test('a super fades in and out over 0.3 s and is off before and after', () => {
  const { out, setup } = superShot([{ text: 'Every order, one search', step: 'search' }]);
  const [span] = superSpans(walkShot({ supers: [{ text: 'Every order, one search', step: 'search' }] }), setup.plan);
  const { opacity } = byId(out, 'w.super0').tracks;
  near(sample(opacity, span.from), 0, 'off at from');
  near(sample(opacity, span.from + FADE), 1, 'on after the fade');
  near(sample(opacity, span.to - FADE), 1, 'on until the fade out');
  near(sample(opacity, span.to), 0, 'off at to');
  near(sample(opacity, span.from - 0.5), 0, 'off before');
});

test('a chip is a pill in the title-safe top left corner the look names (opposite the logo), on a solid plate, in screen space', () => {
  const { out } = superShot([{ text: 'New', step: 'tab', place: 'chip' }, { text: 'Every order, one search', step: 'search' }]);
  const chip = byId(out, 'w.super0');
  assert.equal(lookData.supers.chipCorner, 'top-left');
  assert.equal(chip.props.fixed, true);
  const [x, y, w, h] = paperAt(chip, midOf(chip));
  near(x, 60, 'chip left: the 60 px title-safe margin');
  near(y, 60, 'chip top');
  assert.ok(w > h, 'a pill is wider than tall');
  assert.ok(chip.children.find((c) => c.type === 'text').props.font.size >= 28, 'at least the 28 unit floor');
  assert.equal(chip.children.find((c) => c.props.textCard === true).props.opacity, 1, 'a solid plate');
});

test('a beside super stands off its step\'s box on the side with more room, inside the frame, with a leader to the box', () => {
  const { out, setup } = superShot([{ text: 'Every order, one search', step: 'hover', place: 'beside' }]);
  const group = byId(out, 'w.super0');
  assert.equal(group.props.fixed, true);
  const paper = group.children.find((c) => c.props.textCard === true);
  assert.ok(paper, 'a plate under the text');
  const label = group.children.find((c) => c.id === 'w.super0.label');
  assert.ok(label, 'built on the label device');
  assert.ok(all([label]).some((n) => n.id === 'w.super0.label.leader'), 'a leader line');
  const [span] = superSpans(walkShot({ supers: [{ text: 'Every order, one search', step: 'hover', place: 'beside' }] }), setup.plan);
  const cam = layeredCamera(out.camera, 'test');
  const { canvas } = out.ctx;
  const [x, y, w, h] = paperAt(group, span.from + FADE);
  assert.ok(x >= 60 - 1e-6 && x + w <= canvas.w - 60 + 1e-6 && y >= 60 - 1e-6 && y + h <= canvas.h - 60 + 1e-6, 'inside the safe area');
  // the box where the camera has it, over the whole span: the plate stays off it
  const times = Array.from({ length: 11 }, (_, i) => span.from + FADE + (i / 10) * (span.to - FADE - span.from - FADE));
  for (const t of times) {
    const [bx, by, bw, bh] = screenBox(setup.geo.stepBoxes.get('hover'), cam(t), canvas);
    const [px, py, pw, ph] = paperAt(group, t);
    const clear = px + pw <= bx + 1e-6 || px >= bx + bw - 1e-6 || py + ph <= by + 1e-6 || py >= by + bh - 1e-6;
    assert.ok(clear, `at ${t.toFixed(2)} s the plate ${[px, py, pw, ph].map(Math.round)} is off the box ${[bx, by, bw, bh].map(Math.round)}`);
  }
});

test('a beside super rides the camera: its leader end stays on its box\'s edge while the camera moves', () => {
  const { out, setup } = superShot([{ text: 'Every order, one search', step: 'hover', place: 'beside' }]);
  const group = byId(out, 'w.super0');
  const [span] = superSpans(walkShot({ supers: [{ text: 'Every order, one search', step: 'hover', place: 'beside' }] }), setup.plan);
  const cam = layeredCamera(out.camera, 'test');
  const { canvas } = out.ctx;
  const picture = setup.geo.stepBoxes.get('hover');
  near(sample(group.tracks.x, span.from), 0, 'no carry where it was laid out');
  near(sample(group.tracks.y, span.from), 0, 'no carry where it was laid out (y)');
  const [px] = paperAt(group, span.from + FADE);
  const [bx, , bw] = screenBox(picture, cam(span.from), canvas);
  const edgeX = px >= bx + bw / 2 ? picture[0] + picture[2] : picture[0]; // the side the plate stands on
  const at = (t) => pointThroughCamera([edgeX, picture[1] + picture[3] / 2], cam(t), canvas);
  let moved = false;
  for (const t of [span.from + 0.4, (span.from + span.to) / 2, span.to - 0.4].map((s) => Math.round(s * out.ctx.fps) / out.ctx.fps)) { // keyed at film frames
    near(sample(group.tracks.x, t), at(t)[0] - at(span.from)[0], `x carry at ${t.toFixed(2)}`);
    near(sample(group.tracks.y, t), at(t)[1] - at(span.from)[1], `y carry at ${t.toFixed(2)}`);
    moved ||= Math.abs(at(t)[1] - at(span.from)[1]) > 1;
  }
  assert.ok(moved, 'the camera does move the box while this super is up, so the carry is exercised');
});

test('a beside super names the box it points at, in the picture node\'s own space, for the frame review; a lower names none', () => {
  const { out, setup } = superShot([{ text: 'Every order, one search', step: 'hover', place: 'beside' }, { text: 'Add it', step: 'add' }]);
  assert.deepEqual(byId(out, 'w.super0').props.target, { picture: 'w.screen.image', space: setup.geo.image, box: setup.geo.stepBoxes.get('hover'), step: 'hover' });
  const picture = byId(out, 'w.screen.image');
  assert.deepEqual([picture.type, picture.props.x, picture.props.y, picture.props.w, picture.props.h], ['image', ...setup.geo.image], 'the space is where that node is drawn');
  assert.equal(byId(out, 'w.super1').props.target, undefined);
});

test('a plate that cannot clear its box (a frame with no room either side) is still laid out inside the safe area', () => {
  const { out } = superShot([]);
  const scheduled = scheduleSupers([{ text: 'Every order, one search', step: 'hover', place: 'beside' }], () => 1);
  const wide = [60, 400, 1800, 200]; // a box across the whole frame: neither side has room
  const nodes = superNodes(scheduled, { id: 'w', style: lookData.supers, look: out.ctx.look, unit: out.ctx.unit, canvas: out.ctx.canvas, measure: out.ctx.measure, seed: out.ctx.seed, fps: out.ctx.fps, boxOf: () => wide, cam: () => ({ x: 0, y: 0, zoom: 1, rotate: 0 }) });
  const [x, y, w, h] = paperAt(nodes[0], 1.5);
  assert.ok(x >= 60 - 1e-6 && x + w <= 1920 - 60 + 1e-6 && y >= 60 - 1e-6 && y + h <= 1080 - 60 + 1e-6, `${[x, y, w, h].map(Math.round)} is inside the safe area`);
});

test('superNodes with no supers gives no nodes; ids end in .super<k> for the card', () => {
  const { out } = superShot([]);
  assert.deepEqual(superNodes([], { id: 'w' }), []);
  assert.ok(out.nodes.every((n) => !isSuperCard(n.id)));
  assert.equal(isSuperCard('w.super0'), true);
  assert.equal(isSuperCard('w.super12'), true);
  assert.equal(isSuperCard('w.superb'), false);
  assert.equal(isSuperCard('w.slug'), false);
});

test('the text of a super is found at its field: supers[k].text', () => {
  const shot = walkShot({ supers: [{ text: 'Every order, one search', step: 'search' }, { text: 'Pick', step: 'tab', place: 'beside' }] });
  assert.equal(walk.nodeField(shot, 'w.super0.text'), 'supers[0].text');
  assert.equal(walk.nodeField(shot, 'w.super1.label.text'), 'supers[1].text');
  assert.equal(walk.nodeField(shot, 'w.title'), 'title');
});

test('studio\'s caption zone keeps clear of a lower super: it is told to avoid its paper', () => {
  const { out } = superShot([{ text: 'Every order, one search', step: 'search' }]);
  const style = registries.captions.get(out.ctx.look.captions);
  const free = style.zone({ ...out.ctx, avoid: [], marks: [] });
  const avoid = pinnedCards(out.nodes, out.timing.duration);
  const steps = style.zone({ ...out.ctx, avoid, marks: [] });
  const meets = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  assert.ok(avoid.every((box) => !meets(steps, box)), `the zone ${steps.map(Math.round)} is off every paper ${JSON.stringify(avoid.map((b) => b.map(Math.round)))}`);
  assert.ok(avoid.some((box) => meets(free, box)) || steps.every((v, i) => v === free[i]), 'and either it had to move, or the super was never in its way');
});
