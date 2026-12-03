// Why the first page did or did not go still under the stepped clock, and what the take does about it. Scout writes the cause into
// scout.json `stepped`; the take reads it. A video that plays in real time, or a page that hung the stepper (stuck), cannot be filmed
// frame by frame and the take refuses, as it does a scout that predates the causes (legacy-time) or has no check (missing). Any other
// page (loop, requests, timers, or an error in scout's own load) is filmed, and the report carries a note; the rows still stop on their own.
import { agentText } from '../../shared/agent-text.mjs';

const REASON_MAX = 200;
const CAUSES = new Set(['still', 'loop', 'requests', 'timers', 'video', 'stuck', 'error', 'legacy-time', 'missing']);
const NOTED = new Set(['loop', 'requests', 'timers', 'error']);
const NO_CHECK = 'scout.json has no frame by frame check; run scout again';
const OLD_SCOUT = 'scout again: this scout predates the frame-by-frame causes';
const refusal = (why) => ({ path: 'scout.stepped', message: `this page cannot be filmed frame by frame; real-time capture is not built yet (scout said: ${why})` });

/** The cause of a `stepped` object from scout.json: the written one, else mapped from the 2.5.0 reason text. */
export function steppedCause(stepped) {
  if (stepped === undefined || stepped === null) return 'missing';
  if (typeof stepped.cause === 'string') return CAUSES.has(stepped.cause) ? stepped.cause : 'error';
  const reason = String(stepped.reason ?? '');
  if (reason === 'still') return 'still';
  if (reason.includes('(frames)')) return 'loop';
  if (reason.includes('(time)')) return 'legacy-time';
  if (reason === 'a video plays in real time') return 'video';
  return 'error';
}

/** The cause of a stepped load that ran to its end: `settle` is stepper.settle()'s result, `realTime` is stepper.report() (null when stuck: the page is closed). */
export function causeOfSettle(settle, realTime) {
  if (realTime?.playingVideos > 0) return 'video';
  if (settle.reason === 'stuck') return 'stuck';
  if (!settle.capped) return 'still';
  if (settle.pendingRequests > 0) return 'requests';
  if (settle.timersDue > 0) return 'timers';
  return 'loop';
}

/** { kind, cause } for what the owner is told before the take: kind is 'still', 'note' (filmed anyway) or 'refuse' (the take stops), as steppedVerdict decides. */
export function steppedForm(stepped) {
  const cause = steppedCause(stepped);
  if (cause === 'still') return { kind: 'still', cause };
  return { kind: steppedVerdict(stepped).refuse === null ? 'note' : 'refuse', cause };
}

/** { refuse, note }:`refuse` is { path, message } or null; `note` is the line for the take report, or null. */
export function steppedVerdict(stepped) {
  const cause = steppedCause(stepped);
  if (cause === 'still') return { refuse: null, note: null };
  if (NOTED.has(cause)) return { refuse: null, note: `note: the first page did not go still in scout (${cause}); rows may run to the settle cap` };
  if (cause === 'missing') return { refuse: { path: 'scout.stepped', message: NO_CHECK }, note: null };
  if (cause === 'legacy-time') return { refuse: { path: 'scout.stepped', message: OLD_SCOUT }, note: null };
  return { refuse: refusal(agentText(stepped.reason ?? 'no reason given', { max: REASON_MAX })), note: null }; // video, stuck
}
