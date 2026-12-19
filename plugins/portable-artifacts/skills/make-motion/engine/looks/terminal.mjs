// The `terminal` look (experimental): studio's product walkthrough dressed for a developer. A dark slate ground with a faint
// column grid, JetBrains Mono in every role (the one mono the engine bundles, at weight 400 only: hierarchy is size, not
// weight), one amber accent and square corners. It spreads studio, so the take still fills the frame, the camera still
// pushes to each step with motion blur, a spot still holds one box sharp and supers still ride on the picture; it changes the
// ground, the type, the palette, the corners (the supers plate, the spot, the card, the tag) and adds the screen, media and
// free kinds from keynote, retuned. No gradient, no sweep, no glow, no second hue. Plain data; index.mjs freezes and registers it.
import { keynote } from './keynote.mjs';
import { studio } from './studio.mjs';

const { sweep, captionWeight, ...base } = studio; // the weight sweep and the caption's weight step need a face with a second weight: the mono has one

const MONO = Object.freeze({ family: 'JetBrains Mono', weight: 400, width: 'normal' });
const WEIGHT = MONO.weight;
const DISPLAY_TIGHT_FROM = 120; // units: display type at or above this size is tracked in (a mono's advance is wide)
const DISPLAY_TIGHT = -0.03; // em
const ROLES = ['display', 'text', 'label'];
// the grid per format (gridTall: index.mjs lookForFormat); the field draws its hairlines on the same column edges
const GRID = Object.freeze({ columns: 12, margin: 120, gutter: 24 });
const GRID_TALL = Object.freeze({ columns: 12, margin: 72, gutter: 20 });
const RULE_ALPHA = 0.5; // the grid's hairlines in the rule colour at this alpha

// tracking(sizeUnits, role = 'display') -> em
function tracking(sizeUnits, role = 'display') {
  if (role === 'display') return sizeUnits >= DISPLAY_TIGHT_FROM ? DISPLAY_TIGHT : 0;
  if (role === 'text' || role === 'label') return 0;
  throw new Error(`tracking role must be one of ${ROLES.join(', ')}, got ${JSON.stringify(role)}`);
}

// paper is the ground, a slate lit enough not to be black; card the panel a supers plate, a caption pill, a tag and a screen's
// frame stand on, one step lighter; shade the colour of a card's soft shadow; accent2 is ink2: there is no second hue
const PALETTE = Object.freeze({
  paper: '#14181d', ink: '#e8e6df', ink2: '#a3acb5', accent: '#ffb000', accent2: '#a3acb5', rule: '#2a323b', card: '#1d242c', shade: '#05070a',
});

// supers (kinds/supers.mjs): the mono label face at its one weight on a square card-coloured plate, the leader in the accent
const SUPERS = Object.freeze({ type: 'label', steps: Object.freeze({ lower: 2, chip: 1, beside: 1 }), weight: WEIGHT, ink: 'ink', paper: 'card', scrim: 1, radius: 0, pad: 16, leader: 'accent', chipCorner: 'top-left' });
// the spot: a square box in a hard amber outline, as a cursor's box
const SPOT = Object.freeze({ ...studio.kinds.walk.spot, radius: 0, line: 2, lineAlpha: 0.9 });
const CARD_LAYERS = Object.freeze([{ color: 'shade', alpha: 0.5, reach: 10, dy: 4 }, { color: 'shade', alpha: 0.45, reach: 64, dy: 28 }]);

export const terminal = {
  ...base,
  name: 'terminal',
  experimental: true,
  summary: 'Product walkthrough film for a developer: the studio walk (the take fills the frame, the camera pushes, a spot holds one box sharp, supers ride on the picture) on a dark slate ground, in JetBrains Mono with square corners and one amber accent.',
  fonts: { display: MONO, text: MONO, label: MONO },
  palette: PALETTE,
  scale: [34, 48, 80, 144, 232],
  grid: GRID,
  gridTall: GRID_TALL,
  tracking,
  lineHeight: { display: 1.12, text: 1.4 },
  emphasis: 'recolor', // the weight sweep is gone with the mono's one weight: an emphasised word turns the accent
  field: { field: 'grid', params: { margin: GRID.margin, gutter: GRID.gutter, marginTall: GRID_TALL.margin, gutterTall: GRID_TALL.gutter, alpha: RULE_ALPHA } },
  shadow: { dx: 0, dy: 0, blur: 0, alpha: 0, color: PALETTE.shade },
  devices: {
    ...studio.devices,
    // the close-up cut of a screen's region: barely a punch, as in ledger
    punch: { scale: 1.04, dur: 0.2 },
    // a square card with a hairline edge: the media caption, the lifted region and the caption pill's plate fill (devices.card.fill)
    card: { edge: 'hairline', fill: 'card', line: 'rule', width: 1, radius: 0, layers: CARD_LAYERS },
    tag: { fill: 'card', text: 'ink2' }, // no `shape`: a square plate
    circle: { color: 'accent', width: 3, cap: 'butt', shape: 'box', pad: 0, split: true },
    label: { text: 'ink', line: 'ink2', width: 2 },
  },
  // a shot's kicker stands on the slug card at the top right, level (no turn), as desk sets it: studio's tag slug at the top left
  // runs through a number's big figure (kinds/slug.mjs, kinds/number.mjs)
  slug: { turn: 0 },
  kinds: {
    ...studio.kinds,
    end: { ...studio.kinds.end, titleWeight: WEIGHT, max: 232 },
    walk: { ...studio.kinds.walk, spot: SPOT, supers: SUPERS },
    screen: { ...keynote.kinds.screen, sweep: false, supers: SUPERS },
    media: { ...keynote.kinds.media, supers: SUPERS },
    free: { ...keynote.kinds.free },
  },
};
