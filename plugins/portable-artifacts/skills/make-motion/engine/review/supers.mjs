// The frame review's rules for supers (a group `<shot>.super<k>` with a paper child: engine/kinds/supers.mjs), both
// `super-covers`, both creative since the super is the author's to move. frame.mjs hands over the sampled tree, its finding
// maker and the overlap limit (so this file never imports frame.mjs back).
import { isSuperCard } from '../kinds/supers-time.mjs';
import { markBoxes, overlapBy } from './marks.mjs';

const CREATIVE = 'creative';
/** A mark's id on its shot: `<shot>.on<j>` (a highlight, circle, underline, bracket or focus ring); group 1 is the shot. */
const MARK_ID = /^(.*)\.on\d+$/;
const isBox = (box) => Array.isArray(box) && box.length === 4 && box.every(Number.isFinite);
const paperOf = (s) => (s.children ?? []).find((c) => c.props?.textCard === true && isBox(c.bbox));

/**
 * What is on screen (accumulated opacity above 0) in one walk of the sampled tree: the picture nodes by id, the supers that
 * point at a box (`beside`: props.target) and those that do not, and the mark ids of each shot.
 */
function onScreen(sampled) {
  const pictures = new Map(), beside = [], plain = [], marks = new Map();
  const walk = (n, opacity) => {
    const o = opacity * (n.opacity ?? 1);
    if (o <= 0) return;
    if (n.type === 'image' && isBox(n.bbox)) pictures.set(n.id, n);
    if (n.type === 'group' && isSuperCard(n.id)) (n.props?.target ? beside : plain).push(n);
    const shot = MARK_ID.exec(n.id)?.[1];
    if (shot !== undefined) marks.set(shot, [...(marks.get(shot) ?? []), n.id]);
    (n.children ?? []).forEach((child) => walk(child, o));
  };
  (Array.isArray(sampled) ? sampled : []).forEach((n) => walk(n, 1));
  return { pictures, beside, plain, marks };
}

// A `beside` super (props.target: { picture, space, box, step }) whose paper lies over the box it points at, by more than
// `limit` both ways. The box is in the space of the picture node `target.picture`, drawn at `space` before the camera: it
// stands where that node's measured box maps it.
function besideRules({ pictures, beside }, finding, limit) {
  return beside.flatMap((s) => {
    const { picture, space, box, step } = s.props.target;
    const image = pictures.get(picture), paper = paperOf(s);
    if (!image || !paper || !(space[2] > 0) || !(space[3] > 0)) return [];
    const [kx, ky] = [image.bbox[2] / space[2], image.bbox[3] / space[3]];
    const shown = [image.bbox[0] + (box[0] - space[0]) * kx, image.bbox[1] + (box[1] - space[1]) * ky, box[2] * kx, box[3] * ky];
    if (overlapBy(paper.bbox, shown) <= limit) return [];
    return [finding(CREATIVE, 'super-covers', `${s.id}|${step}`, `super "${s.id}" covers the box of step "${step}" it points at; shorten its text, put it on another step, or give it another place (lower or chip)`)];
  });
}

// A screen or media shot's super (no props.target) whose paper lies over a mark of its own shot, by more than `limit` both ways.
function markRules(sampled, { plain, marks }, finding, limit) {
  return plain.flatMap((s) => {
    const paper = paperOf(s);
    if (!paper) return [];
    const hit = markBoxes(sampled, marks.get(s.id.replace(/\.super\d+$/, '')) ?? []).find((m) => overlapBy(paper.bbox, m.box) > limit);
    if (!hit) return [];
    return [finding(CREATIVE, 'super-covers', `${s.id}|${hit.id}`, `super "${s.id}" covers the mark "${hit.id}" of its shot; shorten its text, give it another place (lower or chip), or start it when the mark is gone`)];
  });
}

/**
 * The super rules on one frame. `finding(kind, rule, node, message)` makes a finding with the frame's path; `limit` is the
 * overlap, in canvas units, a paper may share with what it covers before it is a finding.
 */
export function superFindings(sampled, finding, limit) {
  const seen = onScreen(sampled);
  return [...besideRules(seen, finding, limit), ...markRules(sampled, seen, finding, limit)];
}
