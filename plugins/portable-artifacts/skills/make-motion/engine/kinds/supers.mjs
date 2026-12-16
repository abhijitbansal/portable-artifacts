// Supers: short text laid over the moving product picture, so the product stays on screen instead of giving way to a text
// card. A super is { text, step, place }: `lower` is a lower-third line, `chip` a small pill in a corner, `beside` a label next
// to its step's box with a leader to it. Each stands on a plate of the look's paper (the label device draws none, and the
// text must have what it reads against directly under it), pinned to the frame (props.fixed) and holding a text-card paper
// (props.textCard), so the caption styles step round it (captions/index.mjs pinnedCards). A `beside` super is pinned too but
// keyed to follow its box through the camera, so it keeps its size while the picture pushes in or pulls back.
// The seconds (holdSeconds, scheduleSupers) are supers-time.mjs's; the look's data is `kinds.<kind>.supers`:
// { type, size, weight, ink, paper, scrim, radius, pad, leader, chipCorner } (units, palette keys, and 0 to 1 for scrim).
// Pure and DOM-free; walk.mjs uses it, and any kind whose look carries `supers` data can.
import { node } from '../graph/node.mjs';
import { track } from '../time/track.mjs';
import { registries } from '../registry.mjs';
import { pointThroughCamera } from '../graph/camera.mjs';
import { layoutText } from '../text/layout.mjs';
import { roundedRect, colourOf } from '../devices/shared.mjs';
import { safeInsets } from '../formats.mjs';
import { didYouMean } from '../../shared/errors.mjs';
import { setCase, unionBox } from './shared.mjs';
import { FADE, PLACES, SUPERS_MAX, TEXT_MAX, placeOf } from './supers-time.mjs';

export { FADE, PLACES, SUPERS_MAX, TEXT_MAX, WAIT, DEFAULT_PLACE, holdSeconds, scheduleSupers, placeOf, isSuperCard } from './supers-time.mjs';

const HALF = 2;
const NO_WRAP = 1e6; // px: a super is one line
const LOWER_BOTTOM = 0.8; // the share of the canvas height a lower-third plate's bottom edge stands at (the caption band is under it)
const BESIDE_GAP = 24; // units between the plate and the box it points at: the leader's visible length
const LEADER_WIDTH = 2; // units

// ---- the refusals ----

function itemProblems(s, i, stepIds) {
  const found = [];
  if (typeof s.text === 'string' && s.text.length > TEXT_MAX) found.push({ path: `supers.${i}.text`, message: `text is ${s.text.length} characters; at most ${TEXT_MAX}: shorten it` });
  if (s.place !== undefined && !PLACES.includes(s.place)) found.push({ path: `supers.${i}.place`, message: `place ${JSON.stringify(s.place)} is not one of ${PLACES.join(', ')}` });
  if (!stepIds.includes(s.step)) {
    const hint = didYouMean(s.step, stepIds);
    found.push({ path: `supers.${i}.step`, message: `no step "${s.step}" in this shot${hint ? `; did you mean "${hint}"?` : ''} (steps: ${stepIds.join(', ')})` });
  }
  return found;
}

// A step shows one super in a place: the second one is refused at its place.
function duplicateProblems(supers) {
  const first = new Map(); // "<step>|<place>" -> the index of the first super there
  return supers.flatMap((s, i) => {
    const key = `${s.step}|${placeOf(s)}`;
    if (!first.has(key)) {
      first.set(key, i);
      return [];
    }
    return [{ path: `supers.${i}.place`, message: `step "${s.step}" already has a ${placeOf(s)} super (supers.${first.get(key)}); keep one` }];
  });
}

/**
 * What stops `shot.supers` from being drawn, as { path, message } with paths from the shot: more than SUPERS_MAX supers, a text
 * over TEXT_MAX characters, a step of `stepIds` the shot lacks (with a did-you-mean), a place that is not beside, lower or chip,
 * two supers on one step in one place, and a look that has no supers data (`lookData.supers`, the look `lookName` and the kind
 * `kind`). A shot with no supers is never judged. A `beside` super on a step the take has no box for is walk-time.mjs's to say:
 * it needs the take.
 */
export function superProblems(shot, { stepIds, lookData, lookName, kind }) {
  const supers = shot.supers ?? [];
  if (supers.length === 0) return [];
  if (lookData?.supers === undefined) return [{ path: 'supers', message: `look "${lookName}" draws no supers on ${kind}: leave supers out` }];
  const count = supers.length > SUPERS_MAX ? [{ path: 'supers', message: `${supers.length} supers; at most ${SUPERS_MAX}` }] : [];
  return [...count, ...supers.flatMap((s, i) => itemProblems(s, i, stepIds)), ...duplicateProblems(supers)];
}

// ---- layout ----

// The look as the supers read it: the type face at the super's weight and the label device in its ink and leader colour.
function superLook(look, style) {
  const font = { ...look.fonts[style.type], weight: style.weight };
  return { ...look, fonts: { ...look.fonts, [style.type]: font }, devices: { ...look.devices, label: { text: style.ink, line: style.leader, width: LEADER_WIDTH } } };
}

// The text laid out in one line, and the plate size round it: { font, layout, pad, w, h }.
function textParts(s, { look, style, unit, measure }) {
  const face = style.type;
  const size = style.size * unit;
  const { family, weight, width } = look.fonts[face];
  const font = { family, weight, width, size, tracking: look.tracking(size / unit, face) };
  const layout = layoutText({ text: face === 'text' ? s.text : setCase(look, face, s.text), font, maxWidth: NO_WRAP, measure });
  const pad = style.pad * unit;
  return { font, layout, pad, w: layout.width + HALF * pad, h: layout.height + HALF * pad };
}

const plateNode = (gid, rect, { look, style, unit }) => node('path', `${gid}.paper`, {
  d: roundedRect(...rect, style.radius * unit), fill: colourOf(look, style.paper), opacity: style.scrim, textCard: true,
});

const textNode = (gid, parts, [x, y], { look, style }) => node('text', `${gid}.text`, { x, y, layout: parts.layout, font: parts.font, fill: colourOf(look, style.ink), role: 'label' });

// 0 until `from`, 1 from `from` + FADE to `to` - FADE, 0 at `to`.
const fadeTrack = ({ from, to }) => track([{ t: 0, v: 0 }, { t: from, v: 0 }, { t: from + FADE, v: 1 }, { t: to - FADE, v: 1 }, { t: to, v: 0 }]);

// The plate's top-left corner for a lower or a chip: the lower third at the left margin, the chip in the look's corner.
function fixedCorner(place, parts, { canvas, style }) {
  const m = safeInsets([canvas.w, canvas.h]).left;
  if (place === 'lower') return [m, canvas.h * LOWER_BOTTOM - parts.h];
  const { chipCorner } = style;
  return [chipCorner.endsWith('left') ? m : canvas.w - m - parts.w, chipCorner.startsWith('top') ? m : canvas.h - m - parts.h];
}

// The page box [x, y, w, h] in picture space as it stands on the canvas through the camera `cam` (a turned camera gives the box round it).
function screenBox([x, y, w, h], cam, canvas) {
  return unionBox([[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map((p) => [...pointThroughCamera(p, cam, canvas), 0, 0]));
}

// A beside super laid out: { plate, built, delta(t), boxAt(t) } or null for a step with no box. It stands on the side of the box
// with more room, its leader on the box's edge at mid height, and is kept inside the safe area; `delta(t)` is how far the camera
// has carried that edge since the super began, `boxAt(t)` where the box stands on the canvas at second t.
function besideLayout(s, gid, parts, o) {
  const { canvas, cam, boxOf, look, style, unit } = o;
  const picture = boxOf(s);
  if (!picture) return null;
  const boxAt = (t) => screenBox(picture, cam(t), canvas);
  const m = safeInsets([canvas.w, canvas.h]).left;
  const box = boxAt(s.from);
  const side = canvas.w - m - (box[0] + box[2]) >= box[0] - m ? 'right' : 'left';
  const edge = [side === 'right' ? picture[0] + picture[2] : picture[0], picture[1] + picture[3] / HALF];
  const anchorAt = (t) => pointThroughCamera(edge, cam(t), canvas);
  const home = anchorAt(s.from);
  const inner = m + parts.pad;
  const area = [inner, inner, canvas.w - HALF * inner, canvas.h - HALF * inner];
  const built = registries.devices.get('label').build({
    id: `${gid}.label`, box: area, at: s.from + FADE, look, unit, seed: o.seed, measure: o.measure, text: s.text, anchor: home,
    size: parts.font.size, side, face: style.type, gap: style.pad + BESIDE_GAP, leader: 'joined',
  });
  const [tx, ty, tw, th] = built.boxes.label;
  const plate = [tx - parts.pad, ty - parts.pad, tw + HALF * parts.pad, th + HALF * parts.pad];
  // the carry is kept so the plate never leaves the safe area, however far the camera takes the box
  const keep = (v, at, size, limit) => Math.min(Math.max(v, m - at), limit - m - at - size);
  const delta = (t) => { const [x, y] = anchorAt(t); return [keep(x - home[0], plate[0], plate[2], canvas.w), keep(y - home[1], plate[1], plate[3], canvas.h)]; };
  return { plate, built, delta, boxAt };
}

// The film seconds a super is keyed at: its start, each film frame inside it, its end.
function frameTimes(from, to, fps) {
  const first = Math.ceil(from * fps), last = Math.floor(to * fps);
  const frames = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => (first + i) / fps);
  return [from, ...frames.filter((t) => t > from && t < to), to];
}

// The card of a lower or a chip: a pinned group at the plate's corner holding the plate and the text.
function fixedCard(s, gid, parts, o) {
  const [x, y] = fixedCorner(s.place, parts, o);
  const { look, style, unit } = o;
  const paint = { look, style, unit };
  return [node('group', gid, { x, y, fixed: true }, { tracks: { opacity: fadeTrack(s) }, children: [plateNode(gid, [0, 0, parts.w, parts.h], paint), textNode(gid, parts, [parts.pad, parts.pad], paint)] })];
}

// The card of a beside: a pinned group at the origin, keyed to move by the camera's carry of its box's edge, holding the plate
// and the label device's leader and text.
function besideCard(s, gid, parts, o) {
  const placed = besideLayout(s, gid, parts, o);
  if (placed === null) return [];
  const times = frameTimes(s.from, s.to, o.fps);
  const moves = times.map((t) => placed.delta(t));
  const keyed = (axis) => track([{ t: 0, v: 0 }, ...times.map((t, i) => ({ t, v: moves[i][axis] }))]);
  const paint = { look: o.look, style: o.style, unit: o.unit };
  // props.target: what the frame review keeps the plate off (engine/review/frame.mjs superRules): the box, in the space of the
  // picture node `picture.id` whose own rectangle is `picture.rect`
  const target = o.picture === undefined ? {} : { target: { picture: o.picture.id, space: o.picture.rect, box: o.boxOf(s), step: s.step } };
  return [node('group', gid, { x: 0, y: 0, fixed: true, ...target }, { tracks: { opacity: fadeTrack(s), x: keyed(0), y: keyed(1) }, children: [plateNode(gid, placed.plate, paint), ...placed.built.nodes] })];
}

/**
 * The nodes of scheduled supers ([{ text, step, place, from, to }] from scheduleSupers, in the shot's order): for super k a group
 * `<id>.super<k>` of its plate (`.paper`, a text card) and text, a `beside` one with the label device's group (`.label`) beside it.
 * `o` is { id: the shot id, style: the look's supers data, look, unit, canvas, measure, seed, fps, boxOf(super) -> the step's
 * box [x, y, w, h] in the picture's own space, or null, cam(t) -> { x, y, zoom, rotate }: the shot's camera, picture: { id, rect }
 * the picture node the boxes are in the space of and where it is drawn before the camera, so the frame review can find where
 * a box stands }. A `beside` super on a step with no box draws nothing (the preparer refuses it first).
 */
export function superNodes(scheduled, o) {
  return scheduled.flatMap((s, k) => {
    const look = superLook(o.look, o.style);
    const own = { ...o, look };
    const parts = textParts(s, own);
    const gid = `${o.id}.super${k}`;
    return s.place === 'beside' ? besideCard(s, gid, parts, own) : fixedCard(s, gid, parts, own);
  });
}

