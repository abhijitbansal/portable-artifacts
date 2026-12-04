// The walk shot's spots (studio): from a step's act, the picture is blurred and washed in the ground colour everywhere but one
// box, which stays sharp inside a thin accent outline. A spot fades in over `fade` seconds, holds until the next step starts or
// `hold` seconds, and fades out. Four layers in one group, in the picture's own drawn px so they ride the camera: the blurred
// picture, the wash (the picture's rectangle with the box cut out), the sharp crop, the outline. Blur, corner and line are canvas
// px at 1080p, scaled by canvas.h / 1080. The crop is an image node on the take's frames (like the lift's), so the box shows the
// frame as stored. Pure and DOM-free.
import { node } from '../graph/node.mjs';
import { track } from '../time/track.mjs';
import { at2, polyline, roundedRect } from '../devices/shared.mjs';
import { walkFrameTrack, anchorOf } from './walk-time.mjs';
import { clipOf, grownBox } from './walk-lift.mjs';

const HALF = 2;
const BASE_HEIGHT = 1080; // the canvas height the look's px are given at

/**
 * The seconds each of `shot.spot` ([{ step, at?, box? }]) is up: [{ k, step, index, box, start, held, end }]. `spotData` is the
 * look's kinds.walk.spot ({ fade, hold }). A spot starts on its `at`, else its step's act; it holds until the next step starts,
 * at most `hold` s (never less than the fade in), and fades out. A spot on a step the shot lacks is left out.
 */
export function spotSpans(shot, timing, plan, spotData) {
  const anchor = anchorOf(shot, timing);
  const { fade, hold } = spotData;
  return (shot.spot ?? []).flatMap((spot, k) => {
    const index = shot.steps.findIndex((s) => s.id === spot.step);
    if (index < 0) return [];
    const start = spot.at === undefined ? plan.steps[index].act : anchor(spot.at);
    const next = plan.steps[index + 1]?.start ?? Infinity;
    const held = Math.max(start + fade, Math.min(start + hold, next));
    return [{ k, step: spot.step, index, box: spot.box ?? 'self', start, held, end: held + fade }];
  });
}

/** `box` as a row: the picture's width less `margin` page px a side, at the box's own height. */
export function rowBox([, y, , h], { image, viewport }, margin) {
  const m = (margin * image[2]) / viewport.width;
  return [image[0] + m, y, image[2] - HALF * m, h];
}

/** A rounded rectangle wound counter-clockwise (roundedRect's is clockwise), so a nonzero fill leaves it clear inside an outline. */
export function holePath([x, y, w, h], radius) {
  const r = Math.min(radius, w / HALF, h / HALF);
  if (r <= 0) return polyline([[x, y], [x, y + h], [x + w, y + h], [x + w, y]], true);
  const [r1, b1] = [x + w, y + h];
  return `M${at2([x + r, y])}Q${at2([x, y])} ${at2([x, y + r])}L${at2([x, b1 - r])}Q${at2([x, b1])} ${at2([x + r, b1])}`
    + `L${at2([r1 - r, b1])}Q${at2([r1, b1])} ${at2([r1, b1 - r])}L${at2([r1, y + r])}Q${at2([r1, y])} ${at2([r1 - r, y])}Z`;
}

// 0 at the start, 1 once faded in, held, 0 after the fade out.
const fadeTrack = ({ start, held, end }, fade) => track([{ t: 0, v: 0 }, { t: start, v: 0 }, { t: start + fade, v: 1 }, { t: held, v: 1 }, { t: end, v: 0 }]);

/**
 * The nodes of the shot's spots: for each `shot.spot` entry k, a group `<shot>.spot<k>` of `.blur`, `.wash`, `.crop` and `.line`.
 * `setup` is walkSetup's ({ geo, data, look, plan }), `ctx` a kind's ctx. A spot on a step with no box draws nothing (the
 * preparer refuses it first: walkProblems).
 */
export function spotNodes(shot, ctx, { geo, data, look, plan }) {
  const spot = look.spot;
  if (spot === undefined) return [];
  const s = ctx.canvas.h / BASE_HEIGHT;
  const palette = ctx.look.palette;
  const frames = walkFrameTrack(plan, data);
  const [ix, iy, iw, ih] = geo.image;
  const picture = (id, props, tracks) => node('image', id, { src: shot.src, video: { count: data.names.length }, ...props }, { tracks: { frame: frames, ...tracks } });
  return spotSpans(shot, ctx.timing, plan, spot).flatMap((span) => {
    const step = geo.stepBoxes.get(span.step);
    if (!step) return [];
    const grown = grownBox(step, geo);
    const box = span.box === 'row' ? rowBox(grown, geo, spot.rowMargin) : grown;
    const radius = spot.radius * s;
    const id = `${shot.id}.spot${span.k}`;
    const children = [
      picture(`${id}.blur`, { x: ix, y: iy, w: iw, h: ih }, { blur: track([{ t: 0, v: spot.blur * s }]) }),
      node('path', `${id}.wash`, { d: `${roundedRect(ix, iy, iw, ih, 0)}${holePath(box, radius)}`, fill: palette.paper, opacity: spot.wash }),
      picture(`${id}.crop`, { x: box[0], y: box[1], w: box[2], h: box[3], clip: clipOf(box, geo.image, geo.picture), round: radius }),
      node('path', `${id}.line`, { d: roundedRect(...box, radius), stroke: palette.accent, strokeWidth: spot.line * s, opacity: spot.lineAlpha }),
    ];
    return [node('group', id, { layer: true }, { tracks: { opacity: fadeTrack(span, spot.fade) }, children })];
  });
}
