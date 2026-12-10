// `frame: "bleed"` on the walk kind (engine/kinds/walk-layout.mjs, walk.mjs, walk-review.mjs): the take fills the canvas with no
// browser window, a take of another shape is cropped from its top, a push never frames ground, the review names the crop and a
// drifting look refuses it. Pure: the committed fixture take, or a hand-made one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import '../../engine/looks/index.mjs';
import { layeredCamera } from '../../engine/graph/camera.mjs';
import { walkFrame } from '../../engine/kinds/walk-layout.mjs';
import { walkReview } from '../../engine/kinds/walk-review.mjs';
import { committed, expandWalk, handShot, handTake, reviewCtx, walkFilm, walkShot } from './helpers/walk.mjs';

const walk = registries.kinds.get('walk');
const FOUR_THREE = { width: 960, height: 720 };
const GROUND = 1e-6;

// keynote with a still camera and pushes on, in bleed: the generic camera, before the studio camera timing
const PUSHING = 'bleed-pushing-test';
if (!registries.looks.has(PUSHING)) {
  const keynote = registries.looks.get('keynote');
  registries.looks.add(PUSHING, Object.freeze({
    ...keynote, name: PUSHING, camera: Object.freeze({ drift: 0, style: 'locked' }),
    kinds: Object.freeze({ ...keynote.kinds, walk: Object.freeze({ ...keynote.kinds.walk, pushes: true, frame: 'bleed' }) }),
  }));
}

const fourThree = () => handTake([30], [[40, 40, 120, 60]], { viewport: FOUR_THREE });
const filmIn = (data, look, extra) => walkFilm(handShot(data, extra), { look });

test('bleed in studio: a 16:9 take covers the 1920x1080 canvas at zoom 1, with no frame, chrome or shadow', () => {
  const out = expandWalk(walkFilm(walkShot(), { look: 'studio' }), { w: committed() });
  assert.deepEqual(out.boxes.image, [0, 0, 1920, 1080]);
  assert.deepEqual(out.boxes.screen, [0, 0, 1920, 1080]);
  const screen = out.nodes.find((n) => n.id === 'w.screen');
  assert.deepEqual(screen.children.map((n) => n.id), ['w.screen.image']);
  const ids = [];
  const collect = (n) => { ids.push(n.id); n.children?.forEach(collect); };
  out.nodes.forEach(collect);
  assert.deepEqual(ids.filter((id) => /^w\.(title|url|dot\d|pill|frame)/.test(id)), []);
});

test('a 4:3 take is cropped to fill from its top', () => {
  const data = fourThree();
  const out = expandWalk(filmIn(data, 'studio'), { w: data });
  assert.deepEqual(out.boxes.image, [0, 0, 1920, 1440]);
});

test('a 4:3 take: a push onto a box below the fold frames picture, never ground', () => {
  // the pushed step is not the last, so it gets the look's step context (the last step's is the whole page width)
  const data = handTake([30, 30, 30], [[40, 40, 120, 60], [400, 620, 120, 60], [760, 100, 120, 60]], { viewport: FOUR_THREE });
  const out = expandWalk(filmIn(data, PUSHING, { stops: [{ to: 'step:s1' }] }), { w: data });
  assert.deepEqual(out.boxes.image, [0, 0, 1920, 1440]);
  const { w, h } = out.ctx.canvas;
  const cam = layeredCamera(out.camera, 'test');
  const landing = out.camera.at(-1).at(-1).t;
  const c = cam(landing);
  assert.ok(c.zoom > 1, `the push zoomed: ${c.zoom}`);
  // drawn px of the frame's edges, as walk-gate.mjs maps them
  const drawn = (s, size, pan) => size / 2 + (s + pan - size / 2) / c.zoom;
  const window = [drawn(0, w, c.x), drawn(0, h, c.y), drawn(w, w, c.x), drawn(h, h, c.y)];
  assert.ok(window[0] >= -GROUND && window[1] >= -GROUND && window[2] <= 1920 + GROUND && window[3] <= 1440 + GROUND, `window ${window} inside the picture`);
  assert.ok(window[3] > 1080, `the push went down the picture: ${window}`);
});

test('a lift in a bleed shot in a still look expands without throwing', () => {
  const data = handTake([30, 30, 30], [[40, 40, 120, 60], [400, 200, 120, 60], [760, 100, 120, 60]]);
  const out = expandWalk(filmIn(data, PUSHING, { lift: [{ step: 's1' }] }), { w: data });
  const ids = [];
  const collect = (n) => { ids.push(n.id); n.children?.forEach(collect); };
  out.nodes.forEach(collect);
  assert.ok(ids.includes('w.lift0.dim') && ids.includes('w.lift0'), ids.join(', '));
});

test('the review notes the crop', () => {
  const data = fourThree();
  const film = filmIn(data, 'studio');
  const findings = walkReview(film.shots[0], reviewCtx(film, { w: data }));
  assert.equal(findings.length, 1, JSON.stringify(findings));
  assert.equal(findings[0].path, 'frame');
  assert.equal(findings[0].at, 0);
  assert.match(findings[0].message, /the take is 960x720 page px/);
  assert.match(findings[0].message, /25% of its height is out of frame/);
});

test('the review of a 16:9 take in bleed notes nothing', () => {
  const film = walkFilm(walkShot(), { look: 'studio' });
  assert.deepEqual(walkReview(film.shots[0], reviewCtx(film, { w: committed() })), []);
});

test('frame "bleed" in a drifting look is refused', () => {
  const keynote = registries.looks.get('keynote');
  const problems = walk.validate(walkShot({ frame: 'bleed' }), { look: keynote, format: '16:9' }).filter((p) => p.path === 'frame');
  assert.deepEqual(problems, [{ path: 'frame', message: 'frame "bleed" needs a still camera; look "keynote" drifts' }]);
  const still = walk.validate(walkShot({ frame: 'bleed' }), { look: registries.looks.get('studio'), format: '16:9' });
  assert.deepEqual(still.filter((p) => p.path === 'frame'), []);
});

test('keynote and desk keep the browser frame by default', () => {
  for (const name of ['keynote', 'desk']) assert.equal(walkFrame({}, registries.looks.get(name).kinds.walk), 'browser', name);
  assert.equal(walkFrame({}, registries.looks.get('studio').kinds.walk), 'bleed');
  assert.equal(walkFrame({ frame: 'none' }, registries.looks.get('studio').kinds.walk), 'none');
});
