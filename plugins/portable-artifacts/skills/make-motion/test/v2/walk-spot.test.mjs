// The studio walk's spot (engine/kinds/walk-spot.mjs): a step's box held sharp while the rest of the bleed picture is blurred and
// washed in the ground colour, outlined in the accent. Its seconds, its four layers, the hole's winding, the row box and the
// refusals. Pure: the committed take, expanded in studio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import { sample } from '../../engine/time/track.mjs';
import { walkSetup } from '../../engine/kinds/walk-layout.mjs';
import { walkProblems } from '../../engine/kinds/walk-time.mjs';
import { clipOf, grownBox } from '../../engine/kinds/walk-lift.mjs';
import { holePath, rowBox, spotSpans } from '../../engine/kinds/walk-spot.mjs';
import { validateFilm } from '../../scripts/v2/spec.mjs';
import { all } from './helpers/kinds.mjs';
import { EXAMPLES_DIR, committed, expandWalk, walkFilm, walkShot } from './helpers/walk.mjs';
import { gateTour } from './helpers/walk-gate.mjs';

const near = (actual, wanted, label) => assert.ok(Math.abs(actual - wanted) < 1e-9, `${label}: ${actual} is not ${wanted}`);
const walk = registries.kinds.get('walk');
const byId = (out, id) => all(out.nodes).find((n) => n.id === id);

// the shot expanded in studio, its setup, and its spans
function spotted(shot) {
  const out = expandWalk(walkFilm(shot, { look: 'studio' }), { w: committed() });
  const setup = walkSetup(shot, out.ctx);
  return { out, setup, spans: spotSpans(shot, out.timing, setup.plan, setup.look.spot) };
}

test('a spot fades in over 0.5 s from its step\'s act and holds until the next step starts or 2.5 s', () => {
  const shot = walkShot({ spot: [{ step: 'hover' }] });
  const { out, setup, spans } = spotted(shot);
  const { steps } = setup.plan;
  const [span] = spans;
  near(span.start, steps[3].act, 'start');
  near(span.held, Math.min(span.start + 2.5, steps[4].start), 'held');
  near(span.end, span.held + 0.5, 'end');
  const { opacity } = byId(out, 'w.spot0').tracks;
  assert.equal(byId(out, 'w.spot0').props.layer, true);
  near(sample(opacity, span.start), 0, 'opacity at start');
  near(sample(opacity, span.start + 0.5), 1, 'opacity once faded in');
  near(sample(opacity, span.held), 1, 'opacity at held');
  near(sample(opacity, span.end), 0, 'opacity at end');
});

test('a spot at past the next step\'s start fades in and straight out; the last step\'s spot holds 2.5 s', () => {
  const plan = walkSetup(walkShot(), expandWalk(walkFilm(walkShot(), { look: 'studio' }), { w: committed() }).ctx).plan;
  const shot = walkShot({ spot: [{ step: 'search', at: plan.steps[4].start + 0.5 }, { step: 'add' }, { step: 'open' }] });
  const { spans } = spotted(shot);
  const [late, last] = spans;
  near(late.held, late.start + 0.5, 'a late spot holds only its fade');
  near(late.end, late.start + 1, 'and is gone a fade later');
  near(last.held, last.start + 2.5, 'the last step has no next step');
  for (const span of spans) assert.ok(span.end > span.start, `spot ${span.k} has a span`);
});

test('a spot whose at lands past the take\'s last step stretches the shot so it fades in and out whole', () => {
  const shot = walkShot({ spot: [{ step: 'hover', at: 30 }] });
  const { out, spans } = spotted(shot);
  const [span] = spans;
  assert.equal(span.start, 30);
  assert.ok(out.timing.duration >= span.end, `the shot lasts ${out.timing.duration} s, the spot ends at ${span.end} s`);
  const { opacity } = byId(out, 'w.spot0').tracks;
  assert.ok(sample(opacity, span.start + 0.25) > 0, 'drawn inside its span');
  near(sample(opacity, span.held), 1, 'held');
  near(sample(opacity, span.end), 0, 'gone after its end');
});

test('a spot on the last step fades out before the shot ends', () => {
  const { out, spans } = spotted(walkShot({ spot: [{ step: 'add' }] }));
  assert.ok(spans[0].end <= out.timing.duration, `${spans[0].end} s is past the shot's ${out.timing.duration} s`);
});

test('the spot holds the box sharp in a blurred picture washed in paper at 0.6, outlined in accent with a 14 px corner at 1080p', () => {
  const shot = walkShot({ spot: [{ step: 'hover' }] });
  const { out, setup } = spotted(shot);
  assert.equal(out.ctx.canvas.h, 1080, 'a 16:9 canvas at 1080p: s is 1');
  const picture = byId(out, 'w.screen.image');
  const blur = byId(out, 'w.spot0.blur');
  assert.equal(blur.type, 'image');
  assert.deepEqual([blur.props.x, blur.props.y, blur.props.w, blur.props.h], [picture.props.x, picture.props.y, picture.props.w, picture.props.h]);
  assert.deepEqual(blur.tracks.frame, picture.tracks.frame, 'on the picture\'s own frames');
  assert.deepEqual(blur.tracks.blur.points.map((p) => p.v), [7]);
  const wash = byId(out, 'w.spot0.wash');
  assert.equal(wash.props.fill, '#edeae4');
  assert.equal(wash.props.opacity, 0.6);
  const box = grownBox(setup.geo.stepBoxes.get('hover'), setup.geo);
  const crop = byId(out, 'w.spot0.crop');
  assert.equal(crop.props.round, 14);
  assert.deepEqual(crop.props.clip, clipOf(box, setup.geo.image, setup.geo.picture));
  assert.deepEqual([crop.props.x, crop.props.y, crop.props.w, crop.props.h], box);
  assert.deepEqual(crop.tracks.frame, picture.tracks.frame);
  const line = byId(out, 'w.spot0.line');
  assert.deepEqual([line.props.stroke, line.props.strokeWidth, line.props.opacity], ['#c8412f', 2, 0.55]);
  assert.deepEqual(byId(out, 'w.spot0').children.map((c) => c.id), ['w.spot0.blur', 'w.spot0.wash', 'w.spot0.crop', 'w.spot0.line']);
});

// the shoelace area over the M/L/Q end points of a path's first subpath
function area(d) {
  const ends = [...d.matchAll(/[MLQ]([^MLQZ]+)/g)].map((m) => m[1].trim().split(/\s+/).map(Number).slice(-2));
  return ends.reduce((sum, [x, y], i) => sum + (x * ends[(i + 1) % ends.length][1] - ends[(i + 1) % ends.length][0] * y), 0) / 2;
}

test('the wash\'s hole winds against its outline', () => {
  const { out } = spotted(walkShot({ spot: [{ step: 'hover' }] }));
  const [outline, hole] = byId(out, 'w.spot0.wash').props.d.split('Z').filter((s) => s.length > 0);
  assert.ok(area(outline) * area(hole) < 0, `outline ${area(outline)} and hole ${area(hole)} wind opposite ways`);
  assert.ok(area(holePath([10, 10, 100, 50], 8)) * area(`${outline}Z`) < 0);
});

test('box "row" spans the picture\'s width less 16 page px a side, at the step box\'s height', () => {
  const { out, setup } = spotted(walkShot({ spot: [{ step: 'hover', box: 'row' }] }));
  const { geo } = setup;
  const stepBox = grownBox(geo.stepBoxes.get('hover'), geo);
  const m = (16 * geo.image[2]) / geo.viewport.width;
  const wanted = rowBox(stepBox, geo, 16);
  assert.deepEqual(wanted, [geo.image[0] + m, stepBox[1], geo.image[2] - 2 * m, stepBox[3]]);
  const crop = byId(out, 'w.spot0.crop');
  assert.deepEqual([crop.props.x, crop.props.y, crop.props.w, crop.props.h], wanted);
});

test('a spot on a step the take has no box for is refused', () => {
  const problems = walkProblems({ ...walkShot(), spot: [{ step: 'open' }] }, {}, committed());
  assert.deepEqual(problems.filter((p) => p.path.startsWith('spot')), [{ path: 'spot[0].step', message: 'spot on step open: the take has no box for it' }]);
});

test('spot in keynote is refused; a lift and a spot on one step is refused; a misspelt step gets did-you-mean', () => {
  const keynote = walk.validate(walkShot({ spot: [{ step: 'hover' }] }), { look: registries.looks.get('keynote'), format: '16:9' });
  assert.deepEqual(keynote.filter((p) => p.path.startsWith('spot')), [{ path: 'spot.0.step', message: 'look "keynote" draws no spot: leave spot out' }]);

  const studio = registries.looks.get('studio');
  const both = walk.validate(walkShot({ lift: [{ step: 'hover' }], spot: [{ step: 'hover' }] }), { look: studio, format: '16:9' });
  assert.deepEqual(both.filter((p) => p.path.startsWith('spot')), [{ path: 'spot.0.step', message: 'step "hover" has a lift and a spot; keep one' }]);
  assert.ok(both.some((p) => p.path === 'lift.0.step' && p.message === 'look "studio" draws no lift: leave lift out'));

  const typo = walk.validate(walkShot({ spot: [{ step: 'hovr' }] }), { look: studio, format: '16:9' });
  assert.deepEqual(typo.filter((p) => p.path.startsWith('spot')), [{ path: 'spot.0.step', message: 'no step "hovr" in this shot; did you mean "hover"? (steps: open, tab, search, hover, add)' }]);
});

test('seven spots are refused by the schema', () => {
  const spot = Array.from({ length: 7 }, () => ({ step: 'hover' }));
  const six = validateFilm(walkFilm(walkShot({ spot: spot.slice(0, 6) }), { look: 'studio' }), { specDir: EXAMPLES_DIR }).errors;
  assert.ok(!six.some((e) => e.path.includes('spot') && /max|at most|more than/i.test(e.message)), 'six pass the schema');
  const errors = validateFilm(walkFilm(walkShot({ spot }), { look: 'studio' }), { specDir: EXAMPLES_DIR }).errors;
  assert.ok(errors.some((e) => e.path.includes('spot')), `a spot error in: ${JSON.stringify(errors)}`);
});

test('the studio gate film\'s spot on hover expands and the slice tests still pass', () => {
  const tour = gateTour('gate-walk-studio.json');
  const group = byId(tour.out, `${tour.shot.id}.spot0`);
  assert.ok(group, 'the gate film draws spot 0');
  const hover = tour.setup.plan.steps[3];
  const { opacity } = group.tracks;
  near(sample(opacity, hover.act), 0, 'off at the act');
  near(sample(opacity, hover.act + 0.5), 1, 'on half a second later');
  near(sample(opacity, Math.min(hover.act + 2.5, tour.setup.plan.steps[4].start)), 1, 'held');
});
