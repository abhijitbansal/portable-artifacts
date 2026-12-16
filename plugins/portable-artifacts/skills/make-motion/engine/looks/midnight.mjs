// The `midnight` look (experimental): studio's product walkthrough dressed for an executive or a launch. A cool near-black
// ground (not pure black), off-white text in the variable sans keynote uses, one cool accent. It spreads studio, so the take
// still fills the frame, the camera still pushes to each step with motion blur, a spot still holds one box sharp and supers
// still ride on the picture; it changes the ground, the palette, the plate the supers stand on and the spot's outline (the
// accent at low alpha: the look's soft glow, no new engine part), and it adds the screen, media and free kinds from keynote,
// retuned to the dark ground. No gradient, no sweep, no bloom, no second hue. Plain data; index.mjs freezes and registers it.
import { keynote } from './keynote.mjs';
import { studio } from './studio.mjs';

// paper is the ground; card the panel a supers plate, a caption pill, a tag and a screen's frame stand on, one step lighter;
// shade the colour of a card's soft shadow, darker than the ground; accent2 is ink2: there is no second hue
const PALETTE = Object.freeze({
  paper: '#0b0f1a', ink: '#e9edf5', ink2: '#9aa4b8', accent: '#4cc2ff', accent2: '#9aa4b8', rule: '#232a3b', card: '#151b2b', shade: '#02040a',
});

// supers (kinds/supers.mjs) on a dark plate (the card colour) with off-white text, whatever the picture: studio's entry, its plate retuned
const SUPERS = Object.freeze({ ...studio.kinds.walk.supers, ink: 'ink', paper: 'card' });
// the spot's outline: the accent at low alpha and a wide line, so the box glows softly instead of being ruled round
const SPOT = Object.freeze({ ...studio.kinds.walk.spot, blur: 8, wash: 0.55, line: 6, lineAlpha: 0.3, fade: 0.6 });
const CARD_LAYERS = Object.freeze([{ color: 'shade', alpha: 0.5, reach: 10, dy: 4 }, { color: 'shade', alpha: 0.45, reach: 64, dy: 28 }]);

export const midnight = {
  ...studio,
  name: 'midnight',
  experimental: true,
  summary: 'Product walkthrough film for an executive or a launch: the studio walk (the take fills the frame, the camera pushes, a spot holds one box sharp, supers ride on the picture) on a cool near-black ground, off-white type and one cool accent.',
  fonts: keynote.fonts,
  palette: PALETTE,
  // a flat ground: the paper field with every texture off (the sheet field paints a white light, which on a dark ground is a grey bloom)
  field: { field: 'paper', params: { blotches: 0, fibres: 0, specks: 0, grainAlpha: 0 } },
  shadow: { dx: 0, dy: 0, blur: 0, alpha: 0, color: PALETTE.shade },
  devices: {
    ...studio.devices,
    // the close-up cut of a screen's region: barely a punch, as in ledger
    punch: { scale: 1.04, dur: 0.2 },
    card: { ...studio.devices.card, fill: 'card', layers: CARD_LAYERS },
    label: { text: 'ink', line: 'ink2', width: 2 },
  },
  // a shot's kicker stands on the slug card at the top right, level (no turn), as desk sets it: studio's tag slug at the top left
  // runs through a number's big figure (kinds/slug.mjs, kinds/number.mjs)
  slug: { turn: 0 },
  kinds: {
    ...studio.kinds,
    walk: { ...studio.kinds.walk, spot: SPOT, supers: SUPERS },
    // keynote's screen, media and free, drawn on the dark ground: the band of light that crosses a screen once is off (the look has none)
    screen: { ...keynote.kinds.screen, sweep: false, supers: SUPERS },
    media: { ...keynote.kinds.media, supers: SUPERS },
    free: { ...keynote.kinds.free },
  },
};
