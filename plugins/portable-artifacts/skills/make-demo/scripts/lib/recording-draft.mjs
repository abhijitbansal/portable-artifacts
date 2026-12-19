// The film over a screen recording, by rule, from the cut list, the recording's probe, the cut files and the zoom stills, and the subtitle cues. Pure: no file,
// no ffmpeg, no clock, no model. The film uses shipped kinds only: `media` clips (each range at real speed, split at its zooms and at cue edges so a
// caption holds a stretch of its own), `screen` stills zoomed on a box and the `end` card. A range's title is a `lower` super on its first clip, and the film's
// title a `chip` there, 0.4 s in (a clip is never stretched, so a title that would outlast its clip, or is over 42 characters, or a look that takes no
// supers on a clip, keeps a `statement` card and a note: draft-supers.mjs). The values come from the phase 6 plan, Task 1
// (probe record): the film's format follows the recording's shape, a clip bleeds only when its aspect is near the film's, and a still shows no frame. Every shot,
// the first too, takes the hard cut (make-motion accepts "cut" on the first shot).
//   draftRecordingFilm({ cuts, probe, clips, stills, cues, look }) -> { film, notes }
// `look` is `--look` (one of the stills looks, checked by import.mjs); it wins over the cut list's `look`, and keynote is the default. `clips` is [{ src, from, to, audio }] in range order; `stills` [{ src, at, box: [x, y, w, h] }] in zoom order, the box in the probe's px; `cues` the
// parseCues cues. The zoom's region is made here (the box scaled to a 960 px-wide viewport, then the promo's partOf), so a still carries a box, not a region.
import { DEFAULT_LOOK, EXPERIMENTAL_LOOKS, experimentalNote } from './schema.mjs';
import { partOf } from './promo-part.mjs';
import { noSupersNote, takesSupers, titleOnMedia } from './draft-supers.mjs';

export const FIT_ASPECT_TOLERANCE = 0.12; // |recording aspect / film aspect - 1| up to this: the clip bleeds (the plan's CLIP_FIT rule), else it is a cut-out
export const STILL_FRAME = 'none'; // desk's window frame draws browser chrome over a recording
// A bled clip's focus: make-motion enlarges a bled picture to lift the band 0.25 of its height either side of `focus` clear of a caption card
// (media-layout.mjs liftedBox). At the default 0.5 a captioned segment is cropped larger than an uncaptioned one beside it, a jump at every cue edge
// (phase 6 look check); at 0.3 the band clears the card and every segment of a range keeps one crop.
export const CLIP_FOCUS = Object.freeze([0.5, 0.3]);
const FILM_ASPECT = { '16:9': 16 / 9, '9:16': 9 / 16 };
const SEGMENT_MIN = 1; // s: a shorter segment joins its neighbour
const SEGMENT_MAX = 30; // s: a longer one is split evenly
const ZOOM_HOLD = 2.5; // s
const ZOOM_VIEW_WIDTH = 960; // px: the box is scaled to a viewport this wide before partOf
const PLACES = 1000; // in, out and hold are written to 3 places
const CUT = 'cut';

const round = (v) => Math.round(v * PLACES) / PLACES;
const cutIn = (shot) => ({ ...shot, cut: CUT });

/** 'bleed' when the recording's aspect is within FIT_ASPECT_TOLERANCE of the film's, else 'cutout'. */
export function clipFit(probe, format) {
  return Math.abs(probe.width / probe.height / FILM_ASPECT[format] - 1) <= FIT_ASPECT_TOLERANCE ? 'bleed' : 'cutout';
}

/** The film's format: the cut list's, else the recording's shape. */
export const formatOf = (cuts, probe) => cuts.format ?? (probe.width > probe.height ? '16:9' : '9:16');

function regionOf(box, probe, format) {
  const k = ZOOM_VIEW_WIDTH / probe.width;
  const [x, y, width, height] = box.map((v) => v * k);
  return partOf({ x, y, width, height }, { width: ZOOM_VIEW_WIDTH, height: probe.height * k }, format);
}

// Segments of one stretch [a, b] (no zoom inside it): split at the cue edges, a short one joins the one before it (the first joins the next), a long one is split evenly.
function stretchSegments(a, b, cues) {
  const edges = [...new Set(cues.flatMap((c) => [c.start, c.end]).filter((t) => t > a && t < b))].sort((x, y) => x - y);
  const points = [a, ...edges, b];
  const joined = [];
  points.slice(1).forEach((end, i) => {
    const piece = { a: points[i], b: end };
    if (joined.length > 0 && end - piece.a < SEGMENT_MIN) joined.at(-1).b = end;
    else joined.push(piece);
  });
  if (joined.length > 1 && joined[0].b - joined[0].a < SEGMENT_MIN) {
    joined[1].a = joined[0].a;
    joined.shift();
  }
  return joined.flatMap(({ a: from, b: to }) => {
    const parts = Math.ceil((to - from) / SEGMENT_MAX);
    return Array.from({ length: parts }, (_, i) => ({ a: from + ((to - from) * i) / parts, b: i === parts - 1 ? to : from + ((to - from) * (i + 1)) / parts }));
  });
}

// A range as an ordered list of { a, b } segments and { zoom } items: a zoom stands where it is, between the two stretches it splits.
function itemsOf({ from, to }, zooms, cues) {
  const items = [];
  let cursor = from;
  for (const zoom of [...zooms].sort((x, y) => x.at - y.at)) {
    if (zoom.at > cursor) items.push(...stretchSegments(cursor, zoom.at, cues));
    items.push({ zoom });
    cursor = Math.max(cursor, zoom.at);
  }
  if (to > cursor) items.push(...stretchSegments(cursor, to, cues));
  return items;
}

const captionAt = (cues, a, b) => cues.find((c) => c.start <= (a + b) / 2 && (a + b) / 2 < c.end)?.text;

// A title as a super on the first shot of `shots` when that is a clip and the look takes supers on a clip; else as a card ahead of them, with a note
// (none when the look takes no supers: the film says so once). -> { shots, note }.
function withTitle(shots, { text, place, card, name, supersOn }) {
  if (!supersOn) return { shots: [card, ...shots], note: null };
  const placed = titleOnMedia(shots[0], { text, place });
  if (placed.shot !== undefined) return { shots: [placed.shot, ...shots.slice(1)], note: null };
  return { shots: [card, ...shots], note: `${name} ${placed.why}` };
}

// -> { shots, note }: the range's shots in order, its title a `lower` super on its first clip (or a card, see withTitle).
function rangeShots({ k, clip, range, zooms, cues, fit, supersOn }) {
  const shots = [];
  let j = 0;
  for (const item of itemsOf(clip, zooms, cues)) {
    if (item.zoom !== undefined) {
      const { n, still, region, hold } = item.zoom;
      shots.push({ id: `zoom-${n}`, show: 'screen', src: still.src, frame: STILL_FRAME, regions: { part: region }, zoom: 'part', hold });
      continue;
    }
    j += 1;
    const [inAt, outAt] = [round(item.a - clip.from), round(item.b - clip.from)];
    const caption = captionAt(cues, item.a, item.b);
    shots.push({ id: `range-${k}-${j}`, show: 'media', src: clip.src, in: inAt, out: outAt, hold: round(outAt - inAt), fit, ...(fit === 'bleed' ? { focus: [...CLIP_FOCUS] } : {}), ...(range.muted === true ? { muted: true } : {}), ...(caption === undefined ? {} : { caption }) });
  }
  if (range.title === undefined) return { shots: shots.map(cutIn), note: null };
  const card = { id: `range-${k}-title`, show: 'statement', say: range.title };
  const titled = withTitle(shots, { text: range.title, place: 'lower', card, name: `range ${k} title`, supersOn });
  return { shots: titled.shots.map(cutIn), note: titled.note };
}

/** -> { film, notes }; see the header. */
export function draftRecordingFilm({ cuts, probe, clips, stills, cues, look: asked }) {
  const format = formatOf(cuts, probe);
  const fit = clipFit(probe, format);
  const look = asked ?? cuts.look ?? DEFAULT_LOOK; // `--look`, then the cut list's look
  const notes = [];
  const zooms = (cuts.zooms ?? []).map((zoom, i) => ({ n: i + 1, at: zoom.at, hold: zoom.hold ?? ZOOM_HOLD, still: stills[i], region: regionOf(stills[i].box, probe, format) }));
  const placed = new Map(); // zoom n -> whether its range keeps sound
  const supersOn = takesSupers(look, 'media');
  if (!supersOn && (cuts.title !== undefined || cuts.ranges.some((r) => r.title !== undefined))) notes.push(noSupersNote(look));
  if (EXPERIMENTAL_LOOKS.includes(look)) notes.push(experimentalNote(look));
  const ranged = cuts.ranges.map((range, i) => {
    const clip = clips[i];
    const here = zooms.filter((z) => z.region !== null && z.at >= clip.from && z.at <= clip.to);
    here.forEach((z) => placed.set(z.n, clip.audio === true));
    return rangeShots({ k: i + 1, clip, range, zooms: here, cues, fit, supersOn });
  });
  notes.push(...ranged.map((r) => r.note).filter((n) => n !== null));
  const head = cuts.title === undefined ? { shots: ranged.flatMap((r) => r.shots), note: null }
    : withTitle(ranged.flatMap((r) => r.shots), { text: cuts.title, place: 'chip', card: cutIn({ id: 'title', show: 'statement', say: cuts.title }), name: 'the film title', supersOn });
  if (head.note !== null) notes.push(head.note);
  zooms.forEach((z) => {
    if (placed.get(z.n) === true) notes.push(`sound breaks at ${z.at} s for the still`);
    if (placed.has(z.n)) return;
    notes.push(`zoom ${z.n} left out: ${z.region === null ? 'its box is off screen' : 'it is not inside a range'}`);
  });
  const outside = cues.filter((c) => !clips.some((clip) => c.end > clip.from && c.start < clip.to)).length;
  if (outside > 0) notes.push(`${outside} subtitle cue${outside === 1 ? '' : 's'} fall${outside === 1 ? 's' : ''} outside every range and show nowhere`);
  const silent = !clips.some((c) => c.audio);
  notes.push(silent ? 'no range has sound: the pulse bed plays' : 'a range keeps its own sound: the bed plays under it, ducked');
  if (cuts.end === undefined) notes.push('the cut list has no end: the film has no closing card');
  const all = [
    ...head.shots,
    ...(cuts.end === undefined ? [] : [cutIn({ id: 'close', show: 'end', say: cuts.end.say, ...(cuts.end.ask === undefined ? {} : { ask: cuts.end.ask }), ...(cuts.end.mark === undefined ? {} : { mark: cuts.end.mark }) })]),
  ];
  const film = { version: 2, mode: 'pro', look, format, music: { bed: 'pulse' }, shots: all };
  return { film, notes };
}
