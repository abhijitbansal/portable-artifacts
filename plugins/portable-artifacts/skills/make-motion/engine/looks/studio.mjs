// The `studio` look (experimental): a product walkthrough film. The take fills the frame on airy paper (a hairline sheet
// with two soft lights), the camera pushes in to each step and rests between, one accent. It spreads keynote and
// overrides only the ground, the type faces, the camera and the kinds: statement, number, end and walk, no other (the
// look-level `strictKinds` refuses a shot of any kind it has no data for). Plain data; index.mjs freezes and registers it.
import { keynote } from './keynote.mjs';

const { product, ...end } = keynote.kinds.end; // the closing picture beside the line is keynote's own composition: studio's end has none
const { lift, experimental, ...walk } = keynote.kinds.walk; // the lifted card is keynote's: the studio walk is full-bleed and pushes instead

export const studio = {
  ...keynote,
  name: 'studio',
  experimental: true,
  summary: 'Product walkthrough film: the take fills the frame on airy paper, the camera pushes in to each step (with motion blur) and a spot can hold one sharp, a statement is a chapter card, a walk has click, hover and move sounds, one accent.',
  fonts: {
    display: { family: 'Geist Variable', weight: 700, width: 'normal' },
    text: { family: 'Geist Variable', weight: 400, width: 'normal' },
    label: { family: 'JetBrains Mono', weight: 400, width: 'normal' },
  },
  palette: { ...keynote.palette, paper: '#edeae4', ink: '#141414', ink2: '#5e594f', accent: '#c8412f', accent2: '#5e594f', rule: '#d6d1c7', card: '#faf9f6' },
  field: { field: 'sheet', params: { cell: 48, alpha: 0.045, warm: 0.07 } },
  camera: { drift: 0, style: 'locked' }, // at zoom 1 the take is exactly canvas-wide: any drift shows ground
  strictKinds: true,
  post: { grain: 0, halftone: 0, bloom: 0 },
  motionBlur: { subframes: 4, minSpeed: 120 }, // a walk's camera moves: the mean of 4 sub-frames over half a frame while the camera runs over 120 canvas px/s at 1080p (4 px a frame at 30 fps)
  // a walk's clicks, hover arrivals and big camera moves (walk-sound.mjs); `open`: a whoosh on a cut into a chapter card (`peaks` places it)
  // and a chime `share` of the way into the closing card; `gains`: dB on CUE_GAIN_DB (scripts/v2/sound/cues.mjs); `samples`: click, tick,
  // whoosh, swoosh, chime and pop play the vendored CC0 recordings (scripts/v2/sound/samples.mjs) rather than the synth; `onsetGap`: a
  // planned cue keeps this many seconds off a heard word's onset (a film with a voice); `duck`: the cues duck under the voice
  sounds: {
    ...keynote.sounds,
    cut: Object.fromEntries(Object.keys(keynote.sounds.cut).map((name) => [name, null])), // the open whoosh is the only cut sound: no second whoosh on a zoom, blur or cross-zoom cut
    step: { click: 'click', hover: 'tick', move: 'swoosh' },
    open: { statement: { cue: 'whoosh' }, end: { cue: 'chime', share: 0.45 } },
    // `peaks`: a sampled cue is placed by its recording's peak, seconds after its event (cues.mjs peakShift): the whoosh peaks on the cut,
    // the swoosh in the middle of its move (half of walk.timing.move, 0.9 s)
    peaks: { whoosh: 0, swoosh: 0.45 },
    gains: { tick: -6, whoosh: -7.4, swoosh: -13.4, chime: -4.9, pop: -6 }, // dB on CUE_GAIN_DB: the spike's linear gains against click's 0.7
    samples: true, onsetGap: 0.08, duck: true,
  },
  kinds: {
    // a chapter card (kinds/chapter.mjs): a small line the camera pushes in on until its ink spans `span` of the width over
    // the first `push` of the shot; the accent wash sweeps over the emphasis from `wash.from` of the shot
    statement: { ...keynote.kinds.statement, chapter: { step: 2, span: 0.74, push: 0.72, maxZoom: 3, wash: { alpha: 0.2, from: 0.45, dur: 0.55 } } },
    number: { labelFace: 'text', underGap: 90 }, // the label's ink this far under the figure baseline (desk 40; marker sets 90 too): the display face's comma reaches about 50 units under it at 12,000 and further on the largest comma figure (four digits, about 422 units at 16:9), where a real render at 70 still sat on the label's ascenders; the review lets 4 units of overlap pass
    end: { ...end, sweep: false },
    walk: {
      ...walk, pushes: true, autoStops: true, frame: 'bleed',
      timing: { move: 0.9, establish: 1.0, resultHold: 0.6, glideWithin: 2.0, minRest: 0.5 },
      pushPad: 76, snap: 0.1, // pad, width and snap tuned on the gate film so no push hold slices a line of the fixture page
      context: { width: 0.69, height: 0.45, boxMargin: 1 }, // no `last`: in bleed, keynote's 0.99 width is zoom ~1.01, a push that moves nothing
      cursor: { size: 0.03, arc: 0.14, arcMax: 60, sizePower: 0.55 },
      // a spot (kinds/walk-spot.mjs): the step's box sharp in a picture blurred by `blur` and washed in paper at `wash`, outlined in
      // the accent; blur, radius and line are canvas px at 1080p, rowMargin is page px; it fades over `fade` s and holds `hold` s
      spot: { blur: 7, wash: 0.6, radius: 14, line: 2, lineAlpha: 0.55, fade: 0.5, hold: 2.5, rowMargin: 16 },
      // supers (kinds/supers.mjs): short text on a solid plate of `paper` (at `scrim` opacity) over the picture, the colour opposite
      // the page's; `type` is the font role at `weight`, `steps` the look's scale steps (lower 2 = 48, chip and beside 1 = 34 units),
      // `radius` and `pad` are units, `ink` and `leader` palette keys (the leader joins a beside super to its box); `chipCorner` is
      // the corner a chip stands in, the one opposite the logo's (overlays.logo.corner: top-right)
      supers: { type: 'display', steps: { lower: 2, chip: 1, beside: 1 }, weight: 700, ink: 'card', paper: 'ink', scrim: 1, radius: 10, pad: 16, leader: 'accent', chipCorner: 'top-left' },
    },
  },
};
