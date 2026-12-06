// The keys that say whether two frames look alike (engine/page/stage.mjs: __stateKey, __heldFlags). Apart from the page so a
// node test can read them.
import { registries } from '../registry.mjs';
import { stateKey } from '../graph/sample.mjs';
import { floodColor } from '../cuts/layers.mjs';
import { grainPhase } from './post.mjs';

// A field registered with `animated: true` paints from the time (mesh: the blobs sway), so its frames differ though the
// sampled tree is the same. The other fields are painted once and cached.
const isAnimatedField = (name) => registries.fields.has(name) && registries.fields.get(name).animated === true;
const hasAnimatedField = (nodes) => nodes.some((n) => (n.type === 'field' && isAnimatedField(n.props.field)) || hasAnimatedField(n.children));

const KEY_DECIMALS = 1e9; // a cut's progress in a key, rounded so float noise cannot split two equal frames

const keyOfP = (p) => Math.round(p * KEY_DECIMALS) / KEY_DECIMALS;

// The two grounds a cut window covers, the outgoing shot's then the incoming one's (a flood avoids both: floodColor).
export const groundsOf = (state) => [state.from.background, state.background];

// The key of a frame's 2D state. Inside a layer or shader window the sampled nodes are the incoming shot's alone, which
// can stand still while the cut moves: the key then carries the cut, its direction, its progress and the outgoing shot
// (and the second it stands at, when it is live).
// Inside a smeared window they are the still nodes alone (none for a punch): the key carries the smeared cut the same way.
function stateKeyOf(state, look) {
  const base = stateKey({ background: state.background, sampled: state.sampled });
  if (state.smear !== undefined) {
    const { name, direction, p } = state.smear.cut;
    return `${base}|smear:${name}:${direction}:${keyOfP(p)}`;
  }
  if (state.cut === undefined) return base;
  const { name, direction, p } = state.cut;
  // a live outgoing shot stands at a different second each frame: the key carries it, so no such frame reads as held
  const outgoing = state.from.live === true ? `:t${keyOfP(state.from.t)}` : '';
  // a flood paints the colour its look picks for these two grounds: the key carries it, so a held frame is judged by what is drawn
  const flood = name === 'flood' ? `|flood:${floodColor(look, groundsOf(state))}` : '';
  return `${base}|cut:${name}:${direction}:${keyOfP(p)}|from:${state.from.shot}${outgoing}${flood}`;
}

// The keys over `frameState(i)`. drawKey: the sampled state, plus the frame itself
// when a field on screen is painted from the time (the sampled state alone does not say such a field moved). captureKey:
// what frame i looks like once the post pass has run, the 2D key plus the grain pattern when there is grain.
// The film's overlays (the bar moves every frame) are in the captureKey alone, never the drawKey: the stillness rule asks
// whether the film itself holds still, and a bar that is always moving must not hide that.
// A motion-blurred frame (built.blurAt) is drawn from sub-frames its state does not hold, so its key carries the frame: no
// blurred frame is held as a copy of its neighbour (render.mjs, workers.mjs).
export function frameKeys({ frameState, fps, grainNow, look, overlays, blurred }) {
  const drawKey = (i) => {
    const state = frameState(i);
    const key = hasAnimatedField(state.sampled) ? `${stateKeyOf(state, look)}|frame${i}` : stateKeyOf(state, look);
    return blurred(i) ? `${key}|blur${i}` : key;
  };
  const overlayKey = (i) => (overlays.has ? `${drawKey(i)}|overlay:${overlays.key(i / fps)}` : drawKey(i));
  const captureKey = (i) => (grainNow() > 0 ? `${overlayKey(i)}|grain${grainPhase(i / fps)}` : overlayKey(i));
  return { drawKey, captureKey };
}
