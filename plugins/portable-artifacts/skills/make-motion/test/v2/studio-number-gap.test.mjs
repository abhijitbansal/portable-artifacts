// The studio number's label clears the figure's comma. A figure with a thousands comma hangs the comma's ink below the
// baseline; the desk layout puts the label's ink `underGap` units under the baseline, and DESK.underGap (40) left the comma of
// "12,000" in studio's display face touching the label ("fact-1.label" and "fact-1.value.digits" overlap by 10.1 units, found
// rendering the make-demo gallery film). Studio now sets its own underGap in look data (marker does the same). In-process, no
// browser: the film is built with a fake measure, annotated as the page's __snapshot annotates it, and run through reviewFilm.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../engine/looks/index.mjs';
import '../../engine/modes/index.mjs';
import { annotate } from '../../engine/page/bounds.mjs';
import { buildTimeline } from '../../engine/script/timing.mjs';
import { buildFilm } from '../../engine/graph/film.mjs';
import { reviewFilm } from '../../scripts/v2/review.mjs';
import { FPS, measure as fakeMeasure, IMAGES, canvasOf, viralOf, filmOf } from './helpers/kinds.mjs';

// How far the comma of the studio display face (Geist Variable 700) reaches under the baseline, in em: set so the 16:9 shot
// below overlaps its label by the 10.1 units the render reported at the old 40-unit gap. Any ink in the fake measure that
// holds a comma descends this far (the figure's digits are one text with the comma among them).
const COMMA_DESCENT_EM = 0.1427;
const measure = (text, font) => {
  const m = fakeMeasure(text, font);
  return text.includes(',') ? { ...m, inkDescent: Math.max(m.inkDescent, COMMA_DESCENT_EM * font.size) } : m;
};
// the page's lineInkOf (engine/page/stage.mjs) over the fake measure: per line the ink above and below the baseline, per word its ink span
const lineInk = (n) => n.props.font && n.props.layout.lines.map((line) => {
  const whole = measure(line.words.map((word) => word.text).join(' '), n.props.font);
  return { ascent: whole.inkAscent, descent: whole.inkDescent, words: line.words.map((word) => { const w = measure(word.text, n.props.font); return { left: w.inkLeft, right: w.inkRight }; }) };
});

async function reviewShot(shot, format) {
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

const SHOTS = [
  { id: 'fact-1', show: 'number', value: 12000, label: 'boards planned this spring', say: 'Twelve thousand boards planned this spring.' },
  { id: 'fact-2', show: 'number', value: 4, label: 'minutes to a first shared plan', say: 'Four minutes to a first shared plan.' },
];

for (const format of ['16:9', '9:16']) {
  for (const shot of SHOTS) {
    // mechanical findings only: the fake measure's digit widths make a creative overflow or dead-space note of its own at 9:16
    test(`studio number ${shot.value} at ${format}: the label clears the figure, no mechanical finding on the shot`, async () => {
      const found = await reviewShot(shot, format);
      assert.deepEqual(found.filter((f) => f.rule === 'overlap').map((f) => f.message), [], 'the label clears the figure');
      assert.deepEqual(found.filter((f) => f.kind === 'mechanical').map((f) => `${f.rule}: ${f.message}`), [], 'no mechanical finding');
    });
  }
}
