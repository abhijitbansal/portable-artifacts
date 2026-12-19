// The `spark` look (experimental): studio's product walkthrough dressed for social, in mode pro or viral. One saturated flat
// ground (a hot yellow), near-black type in pop's heavy extra-condensed caps, one blue accent, large supers and pop's springy
// moves: a statement's words spring in, an emphasised word turns the accent. It spreads studio, so the take still fills the
// frame, the camera still pushes to each step with motion blur, a spot still holds one box sharp and supers still ride on
// the picture; it changes the ground, the type, the palette, the motion and the plates, and adds the screen, media and free
// kinds from keynote, retuned (a screen at 9:16 is keynote's tall composition in a near-black frame with a hard offset
// shadow). No chapter card (a statement is plain type), no gradient, no glow, no sweep, no second hue. Plain data; index.mjs
// freezes and registers it.
import { keynote } from './keynote.mjs';
import { pop } from './pop.mjs';
import { studio } from './studio.mjs';

// the chapter card's push, the gridTall (pop's one grid is its grid at every format), the opens-composed rule that would set every
// word from frame 0 (a spark statement springs in), the weight sweep (a recolour does the emphasis) and keynote's dissolve picks
// (pop cuts hard unless a film names a cut) are studio's and keynote's, not spark's
const { opens, sweep, gridTall, cutPick, cutStyle, ...base } = studio;

// paper is the one flat ground; ink the near-black type; card white, for a caption pill and a media card; rule a darker yellow, the
// progress bar's track (decoration); accent2 is ink2: there is no second hue
const PALETTE = Object.freeze({
  paper: '#ffd60a', ink: '#0d0d12', ink2: '#3d3a1f', accent: '#1f3bff', accent2: '#3d3a1f', rule: '#e6bd00', card: '#ffffff',
});

// supers (kinds/supers.mjs): pop's heavy face at its heaviest, large (lower at scale step 3, 96 units; chip and beside at step 2, 56),
// on a near-black plate in the ground's own colour, the leader in the accent
const SUPERS = Object.freeze({ type: 'display', steps: Object.freeze({ lower: 3, chip: 2, beside: 2 }), weight: 900, ink: 'paper', paper: 'ink', scrim: 1, radius: 6, pad: 14, leader: 'accent', chipCorner: 'top-left' });
// the spot: a quick fade, a thick accent outline at full alpha round the box that stays sharp
const SPOT = Object.freeze({ ...studio.kinds.walk.spot, blur: 9, wash: 0.5, radius: 8, line: 6, lineAlpha: 1, fade: 0.4 });

export const spark = {
  ...base,
  name: 'spark',
  experimental: true,
  summary: 'Product walkthrough film for social: the studio walk (the take fills the frame, the camera pushes, a spot holds one box sharp, supers ride on the picture) on one saturated flat ground, in heavy condensed caps with large supers, springy entrances and one blue accent. Draws screen at 9:16.',
  modes: ['pro', 'viral'],
  fonts: pop.fonts,
  palette: PALETTE,
  // pop's steps but the fourth: the number's label sits at step 4 (180 in pop) and its descenders ran into the delta under it;
  // 120 keeps the label under the figure and the step between the supers' 96 and the 320 figure
  scale: [pop.scale[0], pop.scale[1], pop.scale[2], 120, pop.scale[4]],
  grid: pop.grid,
  tracking: pop.tracking,
  caps: pop.caps,
  lineHeight: pop.lineHeight,
  maxLines: pop.maxLines,
  wordsPerLine: pop.wordsPerLine,
  // on 9:16 the composition band inside the platform sides (cosmos's, the editorial look serving both modes) and a viral hook opening at
  // full ink: frame 0 is the scroll-stopper and the thumbnail
  band: { top: 0.15, bottom: 0.84 },
  hookInk: true,
  emphasis: 'recolor',
  captionWeight: pop.fonts.display.weight,
  moves: pop.moves,
  // a flat ground: the paper field with every texture off
  field: { field: 'paper', params: { blotches: 0, fibres: 0, specks: 0, grainAlpha: 0 } },
  // a hard offset in the accent behind a screen's frame, pop's way (a screen at pro or viral)
  shadow: { dx: 10, dy: 10, blur: 0, alpha: 1, color: PALETTE.accent },
  cutPalette: ['cut', 'punch', 'slide', 'cover', 'zoom', 'cross-zoom'],
  cutStyle: pop.cutStyle,
  coverEdge: pop.coverEdge,
  cutMotion: pop.cutMotion,
  overlays: pop.overlays,
  devices: {
    ...studio.devices,
    // a flat white card with a near-black offset, square and level: the media caption, the lifted region and the caption pill's plate
    card: { edge: 'cut', fill: 'card', copy: 'ink', misregister: 6, turn: 0, radius: 0 },
    tag: { fill: 'accent', text: 'paper' }, // no `shape`: a flat square plate
    circle: { color: 'accent', width: 8, cap: 'round', shape: 'box', pad: 0, split: true },
    label: { text: 'ink', line: 'accent', width: 4 },
    numeral: { color: 'accent' },
    punch: pop.devices.punch,
  },
  sounds: { ...studio.sounds, emphasis: 'pop' },
  // a shot's kicker stands on the slug card at the top right, level (no turn), as desk sets it: studio's tag slug at the top left
  // runs through a number's big figure and its accent plate put the digits on the accent (kinds/slug.mjs, kinds/number.mjs)
  slug: { turn: 0 },
  kinds: {
    statement: { ...keynote.kinds.statement },
    number: { ...studio.kinds.number },
    end: { ...studio.kinds.end, titleWeight: pop.fonts.display.weight, max: pop.scale[4] },
    walk: { ...studio.kinds.walk, spot: SPOT, supers: SUPERS },
    // keynote's screen, media and free; a flat near-black frame (no elevated shadow, the look's hard one instead) in the ground's colour
    screen: { ...keynote.kinds.screen, elevated: false, sweep: false, fill: 'ink', line: 'ink', lineWidth: 6, dots: 'paper', pill: 'ink2', text: 'paper', urlText: 'paper', supers: SUPERS },
    media: { ...keynote.kinds.media, supers: SUPERS },
    free: { ...keynote.kinds.free },
  },
};
