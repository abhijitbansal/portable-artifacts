// The compare page, by rule: a make-explainer spec (a `table` timing sheet, a `motion` section for the film, then one `motion` per range as recorded).
// Pure: no file, no ffmpeg, no clock. Every video path is relative to the folder that holds compare.json (the import-<n>/ folder, which also holds
// the clip files and the film). The page is not synced: the sheet gives each shot's time in both videos, so a viewer can find it in each.
//   compareSpec({ cuts, film, outline, video, clips, sizes }) -> { spec, notes }
// `outline` is [{ id, start, end }], the shot times make-motion prints (make.mjs <film> --outline --json, under "outline"); statements and the end card
// are timed by their words, so a sum of holds would drift. `clips` is [{ src, from, to }] in range order; `sizes` maps a clip's src to its bytes.
import { VIDEO_MAX_BYTES } from './guide-video.mjs';

const TITLE_MAX = 90; // make-explainer's page title limit
const ROWS_MAX = 60; // make-explainer's table row limit
const MB = 1024 * 1024;
const NONE = '—';
const TENTHS = 10;
const TENTHS_PER_MINUTE = 600;

/** Seconds as m:ss.s, rounded to a tenth first so 119.96 reads 2:00.0, never 1:60.0. */
function clock(seconds) {
  const tenths = Math.round(seconds * TENTHS);
  const rest = ((tenths % TENTHS_PER_MINUTE) / TENTHS).toFixed(1).padStart(4, '0');
  return `${Math.floor(tenths / TENTHS_PER_MINUTE)}:${rest}`;
}

const span = (a, b) => `${clock(a)} to ${clock(b)}`;

// Where a shot sits in the recording: a clip shot is its range's start plus its in and out, a zoom still is the zoom's time, anything else has none.
function recordedAt(shot, { clips, cuts }) {
  const clip = clips.find((c) => c.src === shot.src);
  if (shot.show === 'media' && clip !== undefined) return span(clip.from + shot.in, clip.from + shot.out);
  const zoom = /^zoom-(\d+)$/.exec(shot.id);
  const at = zoom === null ? undefined : cuts.zooms?.[Number(zoom[1]) - 1]?.at;
  return at === undefined ? NONE : clock(at);
}

function timingRows({ film, outline, clips, cuts }) {
  const times = new Map(outline.map((o) => [o.id, o]));
  return film.shots.map((shot) => {
    const at = times.get(shot.id);
    return [shot.id, recordedAt(shot, { clips, cuts }), at === undefined ? NONE : span(at.start, at.end), shot.caption ?? shot.say ?? NONE];
  });
}

/** -> { spec, notes }; see the header. */
export function compareSpec({ cuts, film, outline, video, clips, sizes }) {
  const notes = [];
  const rows = timingRows({ film, outline, clips, cuts });
  if (rows.length > ROWS_MAX) notes.push(`the film has ${rows.length} shots: the timing sheet shows the first ${ROWS_MAX}`);
  const table = {
    type: 'table',
    title: 'Timing sheet',
    caption: 'Playback is not synced: use these times to find each shot in both videos.',
    columns: ['Shot', 'In the recording', 'In the film', 'Words'],
    rows: rows.slice(0, ROWS_MAX),
  };
  const sections = [table, { type: 'motion', title: 'The film', video }];
  clips.forEach((clip, i) => {
    const size = sizes[clip.src] ?? 0;
    if (size > VIDEO_MAX_BYTES) {
      notes.push(`range ${i + 1} left out of the page: ${clip.src} is ${(size / MB).toFixed(1)} MB; the limit is ${VIDEO_MAX_BYTES / MB} MB`);
      return;
    }
    sections.push({ type: 'motion', title: `Range ${i + 1} as recorded (${span(clip.from, clip.to)})`, video: clip.src });
  });
  return { spec: { title: [...(cuts.title ?? 'The recording and the film')].slice(0, TITLE_MAX).join(''), sections }, notes };
}
