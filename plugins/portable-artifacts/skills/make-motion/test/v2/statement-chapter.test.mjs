// The chapter card (make-demo studio, phase 2, Task 5): in the studio look a statement is a small line the camera pushes in
// on until its ink spans 74% of the width at 72% of the shot, with an accent wash sweeping over the emphasis and an
// optional mono kicker. Every other look's statement is untouched (kinds-statement.test.mjs and the goldens prove it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { registries } from '../../engine/registry.mjs';
import { sample } from '../../engine/time/track.mjs';
import { sizeAt } from '../../engine/kinds/shared.mjs';
import { blockInkWidth } from '../../engine/kinds/chapter.mjs';
import { auditFrame } from '../../engine/review/frame.mjs';
import { regionMarkIds } from '../../engine/review/regions.mjs';
import { lookOfShot } from '../../engine/graph/film.mjs';
import { safeRectFor } from '../../scripts/v2/review.mjs';
import { snapshotOf } from './helpers/bar.mjs';
import { expandShot, all, textNode, measure, filmOf, filmFor } from './helpers/kinds.mjs';

const studio = () => registries.looks.get('studio');
const SAY = 'Every project, on one *board*.';
const shotOf = (extra = {}) => ({ id: 'c', show: 'statement', say: SAY, ...extra });
const wash = (r, k = 0) => all(r.nodes).find((n) => n.id === `c.wash${k}`);
const WIDTH = 1920;

test('a studio statement is a chapter card: the whole line from frame 0, at its scale step (2, see below), centred', () => {
  const r = expandShot(shotOf(), 'studio');
  const hero = textNode(r.nodes, 'c.text');
  // the brief's step 3 left the zoom at 1.10, under the 1.3 the camera test asks, so studio's chapter step is 2
  assert.equal(studio().kinds.statement.chapter.step, 2);
  assert.equal(hero.props.font.size, sizeAt(studio(), 2, r.ctx.unit));
  assert.deepEqual(hero.wordTracks ?? [], [], 'no word tracks');
  assert.equal(hero.tracks?.opacity, undefined, 'no entrance on the line');
  const [x, y, w, h] = r.boxes.text;
  assert.ok(Math.abs(x + w / 2 - r.canvas.w / 2) < 1, `centre x ${x + w / 2}`);
  assert.ok(Math.abs(y + h / 2 - r.canvas.h / 2) < 1, `centre y ${y + h / 2}`);
});

test('the camera pushes from 1 at 0 s until the text spans 0.74 of the width at 72% of the shot', () => {
  const r = expandShot(shotOf(), 'studio');
  assert.equal(r.camera.length, 1);
  const [from, to] = r.camera[0];
  assert.deepEqual(from, { t: 0, x: 0, y: 0, zoom: 1 });
  assert.equal(to.t, 0.72 * r.timing.duration);
  assert.equal(to.ease, 'inOutCubic');
  const hero = textNode(r.nodes, 'c.text');
  const ink = blockInkWidth(hero.props.layout, hero.props.font, measure);
  assert.ok(Math.abs(to.zoom * ink - 0.74 * WIDTH) < 1, `${to.zoom} * ${ink}`);
  assert.ok(to.zoom > 1.3, `zoom ${to.zoom}: the line is set small`);
});

test('the emphasis gets an accent wash at 0.2, revealed left to right from 45% of the shot over 0.55 s, under the text', () => {
  const r = expandShot(shotOf(), 'studio');
  const w = wash(r);
  assert.equal(w.type, 'path');
  assert.equal(w.props.fill, '#c8412f');
  assert.equal(w.props.opacity, 0.2);
  const d = r.timing.duration, from = 0.45 * d;
  assert.equal(sample(w.tracks.reveal, from - 0.01), 0);
  const mid = sample(w.tracks.reveal, from + 0.275);
  assert.ok(mid > 0 && mid < 1, `mid ${mid}`);
  assert.equal(sample(w.tracks.reveal, from + 0.55), 1);
  assert.ok(r.nodes.indexOf(w) >= 0 && r.nodes.indexOf(w) < r.nodes.indexOf(textNode(r.nodes, 'c.text')), 'before the text');
});

test('no emphasis, no wash; two separate runs, two washes', () => {
  assert.equal(wash(expandShot(shotOf({ say: 'Every project on one board.' }), 'studio')), undefined);
  const two = expandShot(shotOf({ say: 'Every *project* on one *board*.' }), 'studio');
  assert.ok(wash(two, 0) && wash(two, 1), 'two washes');
  assert.equal(wash(two, 2), undefined);
});

test('the kicker is mono, in ink2, above the line', () => {
  const r = expandShot(shotOf({ kicker: 'Chapter one' }), 'studio');
  const kicker = textNode(r.nodes, 'c.kicker');
  const hero = textNode(r.nodes, 'c.text');
  assert.equal(kicker.props.font.family, 'JetBrains Mono');
  assert.equal(kicker.props.fill, '#5e594f');
  const capLine = hero.props.y + hero.props.layout.lines[0].y - 0.7 * hero.props.font.size;
  assert.ok(kicker.props.y + kicker.props.layout.lines[0].y < capLine, 'baseline above the cap line');
});

test('a long line wraps inside 74% of the width and never zooms out', () => {
  const text = 'Every project, every board and every single card lives in one place that the whole team can open at any time, '
    + 'so nothing is lost between the people who plan the work and the people who do it.';
  assert.ok(text.length >= 180 && text.length <= 200, `${text.length} chars`);
  const r = expandShot(shotOf({ say: undefined, text }), 'studio');
  const hero = textNode(r.nodes, 'c.text');
  assert.ok(hero.props.layout.lines.length > 1, 'wraps');
  hero.props.layout.lines.forEach((line) => assert.ok(line.width <= 0.74 * WIDTH + 1e-6, `line ${line.width}`));
  assert.ok(r.camera[0][1].zoom >= 1);
});

// The hero-ratio findings the frame review (auditFrame, every rule) gives a one-shot film at the start, middle and end.
function heroFindings(look, shot) {
  const film = filmOf([shot], look, '16:9', { mode: 'pro' });
  const built = filmFor([shot], look, '16:9', { mode: 'pro' });
  const canvas = { w: 1920, h: 1080 };
  const shotLook = lookOfShot(film, 0);
  const ctx = { look: shotLook, canvas, mode: registries.modes.get('pro'), shotId: shot.id, shotIndex: 0, isFirstShot: true, safe: safeRectFor(canvas, shotLook), regionMarks: regionMarkIds(shot), background: built.backgrounds[0] };
  return [0, built.duration / 2, built.duration].flatMap((t) => auditFrame(snapshotOf(built.sampleShot(0, t)), { ...ctx, t }).filter((f) => f.rule === 'hero'));
}

test('a chapter card with a kicker raises no hero-ratio finding in the review', () => {
  assert.deepEqual(heroFindings('studio', shotOf({ kicker: 'Chapter one' })), []);
});

test('on is refused on a chapter card; keynote draws devices as before', () => {
  const shot = shotOf({ on: [{ at: 'word:board', do: 'highlight' }] });
  const refusal = { path: 'on', message: 'a chapter card (look "studio") draws no devices: leave on out' };
  const kind = registries.kinds.get('statement');
  assert.deepEqual(kind.validate(shot, { look: studio() }).filter((p) => p.path === 'on'), [refusal]);
  assert.deepEqual(kind.validate(shot, { look: registries.looks.get('keynote') }).filter((p) => p.path === 'on'), []);
  assert.deepEqual(kind.validate(shotOf(), { look: studio() }), []);
});

test("keynote's statement does not move: no wash, no chapter camera", () => {
  const r = expandShot(shotOf(), 'keynote');
  assert.equal(wash(r), undefined);
  assert.equal(r.camera.some((layer) => layer.some((k) => k.zoom !== undefined)), false);
});
