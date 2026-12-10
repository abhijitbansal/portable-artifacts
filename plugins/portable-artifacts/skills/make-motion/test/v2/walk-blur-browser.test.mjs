// Motion blur in the page: a studio walk frame on a camera move is the mean of its sub-frames, so __seek(i) differs from
// __seek(i, { blur: false }); the tour's first frame is no camera move and draws the same either way. Run with
// --test-concurrency=1; skips without a browser.
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { browserAvailable } from './helpers/session.mjs';
import { loadFilm } from '../../scripts/v2/pipeline.mjs';
import { openSession } from '../../scripts/v2/session.mjs';
import { buildFilm } from '../../engine/graph/film.mjs';
import { canvasOf, measure } from './helpers/kinds.mjs';
import { EXAMPLES_DIR } from './helpers/walk.mjs';

const GATE = path.join(EXAMPLES_DIR, 'gate-walk-studio.json');

let ready = false;
before(async () => { ready = await browserAvailable(); });

// the mean absolute difference per colour channel, over the whole source canvas, between frame i drawn as it is and drawn with
// blur: false (the page draws both, so the work stays out of the node process)
const blurDifference = (page, i) => page.evaluate(async (frame) => {
  const read = async (options) => {
    await window.__seek(frame, options);
    const { width, height } = window.__source;
    return window.__source.getContext('2d').getImageData(0, 0, width, height).data;
  };
  const blurred = await read({});
  const sharp = await read({ blur: false });
  let sum = 0;
  for (let k = 0; k < blurred.length; k += 4) sum += Math.abs(blurred[k] - sharp[k]) + Math.abs(blurred[k + 1] - sharp[k + 1]) + Math.abs(blurred[k + 2] - sharp[k + 2]);
  return sum / ((blurred.length / 4) * 3);
}, i);

test('a studio walk frame on a camera move differs from its sharp frame; the tour\'s first frame does not', async (t) => {
  if (!ready) { t.skip('no browser'); return; }
  const loaded = loadFilm(GATE);
  const { film, timeline, prepared } = loaded;
  const built = buildFilm({ film, timeline, measure, canvas: canvasOf(film.format), prepared });
  const fps = timeline.fps;
  // the middle of the first run of blurred frames: its first frame only just passes minSpeed (the move eases in), so the mean
  // barely differs from the sharp frame there (about 0.14 at frame 166)
  const blurred = Array.from({ length: timeline.frameCount }, (_, i) => i).filter((i) => built.blurAt(i / fps) !== null);
  assert.ok(blurred.length > 0, 'the gate film has a blurred frame');
  const run = blurred.findIndex((i, k) => k > 0 && i !== blurred[k - 1] + 1);
  const firstRun = blurred.slice(0, run === -1 ? blurred.length : run);
  const moving = firstRun[Math.floor(firstRun.length / 2)];
  const tour = timeline.shots[film.shots.findIndex((s) => s.id === 'tour')];
  const first = Math.round(tour.start * fps);
  assert.equal(built.blurAt(first / fps), null, 'the tour\'s first frame is sharp');

  const session = await openSession(loaded);
  t.after(() => session.close());
  const difference = await blurDifference(session.page, moving);
  assert.ok(difference > 0.5, `a blurred frame differs from its sharp frame: frame ${moving}, difference ${difference}`);
  assert.equal(await blurDifference(session.page, first), 0, 'a frame that is not blurred draws the same either way');
  // no blurred frame is held as a copy of the one before it (the render copies a held frame instead of drawing it)
  const [from, to] = [firstRun[0], firstRun.at(-1)];
  const held = await session.page.evaluate(([a, b]) => window.__heldFlags(a, b, true), [from, to]);
  assert.equal(held.length, firstRun.length);
  assert.deepEqual(held.filter(Boolean), [], `no frame of ${from}..${to} is held`);
  assert.deepEqual(session.errors, []);
});
