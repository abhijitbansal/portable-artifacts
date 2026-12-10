// Motion blur of a camera move, in a look with `motionBlur` ({ subframes, minSpeed }). A frame whose camera moves faster than
// minSpeed is drawn as the mean of `subframes` whole sub-frames spread over the shutter (SMEAR_SHUTTER of one frame, centred on
// the frame's own time: engine/cuts/smear.mjs), the same shutter a smeared cut uses. Pure and DOM-free.
import { SMEAR_SHUTTER } from '../cuts/smear.mjs';
import { pointThroughCamera } from './camera.mjs';

/** The keys of a look's `motionBlur`. */
export const MOTION_BLUR_KEYS = Object.freeze(['subframes', 'minSpeed']);

const HALF = 2;
const REFERENCE_HEIGHT = 1080; // a speed is in canvas px per second at 1080p

/** The film second of each of `subframes` samples, at the middles of equal slices of the shutter centred on `t`. */
export function subframeTimes(t, fps, subframes) {
  return Array.from({ length: subframes }, (_, k) => t + ((k + 1 / HALF) / subframes - 1 / HALF) * (SMEAR_SHUTTER / fps));
}

/**
 * How fast the camera `cam` ((local) => { x, y, zoom, rotate }) moves at shot second `local`: the largest distance a corner of the
 * canvas travels through the camera between half a frame before and half a frame after, as canvas px per second at 1080p (so
 * the fps and the format do not change it).
 */
export function cameraSpeed(cam, local, fps, canvas) {
  const before = cam(local - 1 / (HALF * fps));
  const after = cam(local + 1 / (HALF * fps));
  const corners = [[0, 0], [canvas.w, 0], [0, canvas.h], [canvas.w, canvas.h]];
  const travel = Math.max(...corners.map((corner) => {
    const [x0, y0] = pointThroughCamera(corner, before, canvas);
    const [x1, y1] = pointThroughCamera(corner, after, canvas);
    return Math.hypot(x1 - x0, y1 - y0);
  }));
  return (travel * fps * REFERENCE_HEIGHT) / canvas.h;
}
