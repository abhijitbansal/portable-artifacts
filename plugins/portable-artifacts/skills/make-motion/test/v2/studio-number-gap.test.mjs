// The studio number's label clears the figure's comma. A figure with a thousands comma hangs the comma's ink below the
// baseline; the desk layout puts the label's ink `underGap` units under the baseline, and DESK.underGap (40) left the comma of
// "12,000" in studio's display face touching the label ("fact-1.label" and "fact-1.value.digits" overlap by 10.1 units, found
// rendering the make-demo gallery film). Studio now sets its own underGap in look data (marker does the same). In-process, no
// browser: the film is built with a fake measure, annotated as the page's __snapshot annotates it, and run through reviewFilm.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../engine/looks/index.mjs';
import '../../engine/modes/index.mjs';
import { studio } from '../../engine/looks/studio.mjs';
import { annotate } from '../../engine/page/bounds.mjs';
import { buildTimeline } from '../../engine/script/timing.mjs';
import { buildFilm } from '../../engine/graph/film.mjs';
import { reviewFilm } from '../../scripts/v2/review.mjs';
import { FPS, measure as fakeMeasure, IMAGES, canvasOf, viralOf, filmOf } from './helpers/kinds.mjs';

// How far the comma of the studio display face (Geist Variable 700) reaches under the baseline, in em: set so the 16:9 12000
// shot below overlaps its label by the 10.1 units the render reported at the old 40-unit gap. Any ink in the fake measure that
// holds a comma descends this far (the figure's digits are one text with the comma among them). Calibrated, not read from the font.
const COMMA_DESCENT_EM = 0.1427;
// A comma deeper than that (0.2 em), for the 9:16 stress case: no figure that fits at 9:16 is large enough for the calibrated
// comma to pass 40 + the review's 4 units there (1,200 is about 295 units, comma 42), so the format is guarded by a deeper comma.
const DEEP_COMMA_EM = 0.2;
const measureWith = (commaEm) => (text, font) => {
  const m = fakeMeasure(text, font);
  return text.includes(',') ? { ...m, inkDescent: Math.max(m.inkDescent, commaEm * font.size) } : m;
};
// the page's lineInkOf (engine/page/stage.mjs) over the fake measure: per line the ink above and below the baseline, per word its ink span
const lineInkWith = (measure) => (n) => n.props.font && n.props.layout.lines.map((line) => {
  const whole = measure(line.words.map((word) => word.text).join(' '), n.props.font);
  return { ascent: whole.inkAscent, descent: whole.inkDescent, words: line.words.map((word) => { const w = measure(word.text, n.props.font); return { left: w.inkLeft, right: w.inkRight }; }) };
});

async function reviewShot(shot, format, commaEm) {
  const measure = measureWith(commaEm), lineInk = lineInkWith(measure);
  const film = filmOf([shot], 'studio', format);
  const timeline = buildTimeline(film, { fps: FPS });
  const canvas = canvasOf(format);
  const movie = buildFilm({ film, timeline, measure, assets: IMAGES, canvas, viralInsets: viralOf(canvas) });
  const page = {
    evaluate: async (_fn, arg) => (Array.isArray(arg[0])
      ? arg.map(([, frame]) => annotate(movie.sampleAt(frame / FPS), { lineInk }))
      : Array.from({ length: arg[1] - arg[0] + 1 }, () => false)),
  };
  return reviewFilm({ session: { film, timeline, page, info: {}, errors: [] } });
}

const BOARDS = { show: 'number', label: 'boards planned this spring' };
const CASES = [
  // guards: fails on an underGap that is too small (checked by setting studio's underGap back to 40: 12000 overlaps by 10.1, 1200 by 20.2)
  { shot: { id: 'fact-1', ...BOARDS, value: 12000, say: 'Twelve thousand boards planned this spring.' }, format: '16:9', commaEm: COMMA_DESCENT_EM, role: 'guards the gap' },
  { shot: { id: 'fact-3', ...BOARDS, value: 1200, say: 'Twelve hundred boards planned this spring.' }, format: '16:9', commaEm: COMMA_DESCENT_EM, role: 'guards the gap: the largest comma figure, 422 units' },
  { shot: { id: 'fact-3', ...BOARDS, value: 1200, say: 'Twelve hundred boards planned this spring.' }, format: '9:16', commaEm: DEEP_COMMA_EM, role: 'guards the gap with a 0.2 em comma' },
  // label stays clear: cannot fail on a small gap under the calibrated comma (12000 overflows to the 264-unit floor at 9:16: comma 37.7 units)
  { shot: { id: 'fact-1', ...BOARDS, value: 12000, say: 'Twelve thousand boards planned this spring.' }, format: '9:16', commaEm: COMMA_DESCENT_EM, role: 'label stays clear, not a regression guard' },
  { shot: { id: 'fact-3', ...BOARDS, value: 1200, say: 'Twelve hundred boards planned this spring.' }, format: '9:16', commaEm: COMMA_DESCENT_EM, role: 'label stays clear, not a regression guard' },
  // control: no comma
  { shot: { id: 'fact-2', show: 'number', value: 4, label: 'minutes to a first shared plan', say: 'Four minutes to a first shared plan.' }, format: '16:9', commaEm: COMMA_DESCENT_EM, role: 'control, no comma' },
  { shot: { id: 'fact-2', show: 'number', value: 4, label: 'minutes to a first shared plan', say: 'Four minutes to a first shared plan.' }, format: '9:16', commaEm: COMMA_DESCENT_EM, role: 'control, no comma' },
];

// The look data itself. The cases above run on a fake measure, which cannot tell 70 from 90: real renders at 70 still put the
// largest comma figure's comma on the label's ascenders, so a drop of the value below 90 would pass every case. Pin it here.
test('studio sets kinds.number.underGap to 90', () => {
  assert.equal(studio.kinds.number.underGap, 90);
});

for (const { shot, format, commaEm, role } of CASES) {
  // mechanical findings only: the fake measure's digit widths make a creative overflow or dead-space note of its own at 9:16
  test(`studio number ${shot.value} at ${format} (${role}): the label clears the figure, no mechanical finding on the shot`, async () => {
    const found = await reviewShot(shot, format, commaEm);
    assert.deepEqual(found.filter((f) => f.rule === 'overlap').map((f) => f.message), [], 'the label clears the figure');
    assert.deepEqual(found.filter((f) => f.kind === 'mechanical').map((f) => `${f.rule}: ${f.message}`), [], 'no mechanical finding');
  });
}
