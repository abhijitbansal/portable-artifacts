// Motion blur on a walk's camera moves (engine/graph/motion-blur.mjs, buildFilm().blurAt): which frames take sub-frames, and
// that no other frame, look or cut window does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { registries } from '../../engine/registry.mjs';
import { buildFilm, cutWindowAt } from '../../engine/graph/film.mjs';
import { stateKey } from '../../engine/graph/sample.mjs';
import { subframeTimes, cameraSpeed, MOTION_BLUR_KEYS } from '../../engine/graph/motion-blur.mjs';
import { validateLook } from '../../engine/looks/index.mjs';
import { loadFilm } from '../../scripts/v2/pipeline.mjs';
import { canvasOf, measure, FPS } from './helpers/kinds.mjs';
import { EXAMPLES_DIR } from './helpers/walk.mjs';
import { loadGateFilm } from './helpers/walk-gate.mjs';

const near = (a, b, eps = 1e-12) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);
const cam = (x = 0, y = 0, zoom = 1, rotate = 0) => ({ x, y, zoom, rotate });
const HD = { w: 1920, h: 1080 };

const buildOf = ({ film, timeline, prepared }) => buildFilm({ film, timeline, measure, canvas: canvasOf(film.format), prepared });
const studioLoaded = () => loadFilm(path.join(EXAMPLES_DIR, 'gate-walk-studio.json'));
const blurredFrames = (built, frameCount) => Array.from({ length: frameCount }, (_, i) => i).filter((i) => built.blurAt(i / FPS) !== null);
const shotAt = (timeline, t) => timeline.shots.findLast((s) => s.start <= t + 1e-9);

test('subframeTimes puts one sample in the middle of each slice of the shutter', () => {
  const times = subframeTimes(1, 30, 4);
  const want = [1 - 3 / 480, 1 - 1 / 480, 1 + 1 / 480, 1 + 3 / 480];
  assert.equal(times.length, 4);
  times.forEach((t, k) => near(t, want[k]));
});

test('cameraSpeed is 0 for a still camera', () => {
  assert.equal(cameraSpeed(() => cam(), 1, 30, HD), 0);
});

test('cameraSpeed of a pan of 10 px a frame on 1920x1080 at 30 fps is 300', () => {
  near(cameraSpeed((l) => cam(l * 30 * 10), 1, 30, HD), 300, 1e-6);
});

test('cameraSpeed does not depend on the format: 20 px a frame on 3840x2160 is 300', () => {
  near(cameraSpeed((l) => cam(l * 30 * 20), 1, 30, { w: 3840, h: 2160 }), 300, 1e-6);
});

test('cameraSpeed of a zoom from 1 to 1.01 over one frame on 1920x1080 is about 330.44', () => {
  const speed = cameraSpeed((l) => cam(0, 0, 1 + 0.01 * l * 30), 1, 30, HD);
  assert.ok(Math.abs(speed - 330.44) < 0.1, `${speed}`);
});

test('the studio gate film blurs only walk camera moves', () => {
  const loaded = studioLoaded();
  const built = buildOf(loaded);
  const frames = blurredFrames(built, loaded.timeline.frameCount);
  const tour = loaded.timeline.shots.find((s, k) => loaded.film.shots[k].id === 'tour');
  assert.ok(frames.length >= 1, 'at least one frame is blurred');
  for (const i of frames) {
    const t = i / FPS;
    assert.ok(t >= tour.start && t < tour.start + tour.duration, `frame ${i} is in the tour`);
    assert.ok(t >= tour.start + 0.5, `frame ${i} is not in the tour's first 0.5 s (the establish hold)`);
  }
  for (const id of ['open', 'close']) {
    const k = loaded.film.shots.findIndex((s) => s.id === id);
    const { start, duration } = loaded.timeline.shots[k];
    assert.ok(frames.every((i) => !(i / FPS >= start && i / FPS < start + duration)), `the "${id}" card has no blurred frame`);
  }
});

// studio and the three looks built on its walk direction (midnight, terminal, spark) blur a moving camera; no other look does
const BLUR_LOOKS = ['studio', 'midnight', 'terminal', 'spark'];

test('no blur in a look without motionBlur, and only studio and the looks built on it set motionBlur', () => {
  const keynote = loadFilm(path.join(EXAMPLES_DIR, 'gate-walk-keynote.json'));
  assert.equal(blurredFrames(buildOf(keynote), keynote.timeline.frameCount).length, 0);
  for (const name of registries.looks.names.all()) {
    const look = registries.looks.get(name);
    assert.doesNotThrow(() => validateLook(look), name);
    assert.equal(look.motionBlur !== undefined, BLUR_LOOKS.includes(name), `${name} motionBlur`);
  }
  assert.deepEqual(registries.looks.get('studio').motionBlur, { subframes: 4, minSpeed: 120 });
  assert.deepEqual(MOTION_BLUR_KEYS, ['subframes', 'minSpeed']);
});

test('no blur inside a cut window, and every sub-frame lies inside its shot', () => {
  const edited = loadGateFilm('gate-walk-studio.json', (s) => ({ ...s, cut: 'slide' }));
  const built = buildOf(edited);
  let inWindow = 0;
  for (let i = 0; i < edited.timeline.frameCount; i += 1) {
    if (cutWindowAt(edited.film, edited.timeline, i) === null) continue;
    inWindow += 1;
    assert.equal(built.blurAt(i / FPS), null, `frame ${i} is inside the slide's window`);
  }
  assert.ok(inWindow > 0, 'the slide opens a window');
  for (const loaded of [edited, studioLoaded()]) {
    const b = buildOf(loaded);
    for (const i of blurredFrames(b, loaded.timeline.frameCount)) {
      const shot = shotAt(loaded.timeline, i / FPS);
      for (const t of b.blurAt(i / FPS)) assert.ok(t >= shot.start && t < shot.start + shot.duration, `frame ${i}: ${t}`);
    }
  }
});

test('a blurred frame\'s picture differs from the frame before it', () => {
  const loaded = studioLoaded();
  const built = buildOf(loaded);
  const keyAt = (i) => {
    const { background, sampled } = built.frameAt(i / FPS);
    return stateKey({ background, sampled });
  };
  for (const i of blurredFrames(built, loaded.timeline.frameCount)) assert.notEqual(keyAt(i), keyAt(i - 1), `frame ${i}`);
});

test('motionBlur is checked', () => {
  const studio = registries.looks.get('studio');
  const bad = (motionBlur) => () => validateLook({ ...studio, name: 'x', motionBlur });
  assert.throws(bad({ subframes: 1, minSpeed: 120 }), /look "x": motionBlur\.subframes must be a whole number from 2 to 8, got 1/);
  assert.throws(bad({ subframes: 4, minSpeed: 0 }), /look "x": motionBlur\.minSpeed must be a number above 0, got 0/);
  assert.throws(bad({ subframes: 4, minSpeed: 120, extra: 1 }), /look "x": motionBlur\.extra is not a field; it takes subframes, minSpeed/);
  assert.doesNotThrow(bad({ subframes: 8, minSpeed: 0.5 }));
});

test('make-motion\'s example take stays 960x540', () => {
  const take = JSON.parse(readFileSync(path.join(EXAMPLES_DIR, 'walk-take', 'take.json'), 'utf8'));
  assert.deepEqual(take.viewport, { width: 960, height: 540 });
});
