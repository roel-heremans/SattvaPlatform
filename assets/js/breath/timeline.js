// Breathe: where in a practice we are at a given moment. Pure: no page, no sound. Tests: npm test
//
// A version (src/breathe.py) has rounds and phases; the timeline lays the rounds one after the other.
// The time always comes from one clock, never from adding up frames, so a long session doesn't drift.

/**
 * A round's phases with that round's seconds: an out-breath with `grow: { by, most }` is `by` seconds longer
 * each round, up to `most`. Round 1 is as written.
 */
export function phasesOfRound(version, round) {
  return version.phases.map((phase) => (phase.grow
    ? { ...phase, seconds: Math.min(phase.seconds + phase.grow.by * (round - 1), phase.grow.most) }
    : phase));
}

/** The phases of every round, with their start and end in seconds from the beginning. */
export function buildTimeline(version) {
  const segments = [];
  let start = 0;
  for (let round = 1; round <= version.rounds; round += 1) {
    phasesOfRound(version, round).forEach((phase, index) => {
      segments.push({
        round, phase: index, kind: phase.kind, word: phase.word, seconds: phase.seconds,
        start, end: start + phase.seconds, steps: phase.steps || 0, quiet: Boolean(phase.quiet), sound: phase.sound || null,
      });
      start += phase.seconds;
    });
  }
  return { segments, total: start, rounds: version.rounds, perRound: version.phases.length };
}

/**
 * What the screen shows at `t` seconds: the round, the phase, how far into it (0..1), the number and, during
 * sips or pumps, which one (0-based; otherwise null). The number is the whole seconds left (at least 1 while it
 * runs), and on pumps the pumps left.
 */
export function stateAt(timeline, t) {
  const { segments, total, rounds } = timeline;
  if (t >= total || !segments.length) {
    const last = segments[segments.length - 1];
    return { done: true, round: rounds, rounds, phase: last ? last.phase : 0, kind: null, word: "",
             progress: 1, count: 0, step: null, segment: null };
  }
  const time = Math.max(0, t);
  let low = 0; // the last segment that starts at or before `time`
  let high = segments.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (segments[middle].start <= time) low = middle;
    else high = middle - 1;
  }
  const segment = segments[low];
  const into = time - segment.start;
  const left = segment.seconds - into;
  const step = segment.steps ? Math.min(segment.steps - 1, Math.floor((into / segment.seconds) * segment.steps)) : null;
  const count = segment.kind === "pump" ? segment.steps - step : Math.max(1, Math.ceil(left - 1e-9));
  return {
    done: false, round: segment.round, rounds, phase: segment.phase, kind: segment.kind, word: segment.word,
    progress: into / segment.seconds, count, step, segment,
  };
}

/** A clock in seconds that only counts while it runs. `now` gives the current time in seconds. */
export function createClock(now) {
  let startedAt = null;
  let before = 0; // seconds counted before the last pause
  return {
    get running() { return startedAt !== null; },
    start() { before = 0; startedAt = now(); },
    pause() {
      if (startedAt === null) return;
      before += now() - startedAt;
      startedAt = null;
    },
    resume() { if (startedAt === null) startedAt = now(); },
    elapsed() { return before + (startedAt === null ? 0 : now() - startedAt); },
  };
}

/** How long a session of `rounds` rounds of this version takes, in seconds, growing phases included. */
export function sessionSeconds(version, rounds) {
  return buildTimeline({ ...version, rounds }).total;
}

/** "2 min 15 s", "2 min", "45 s": whole seconds, leaving out what is 0. `words` has minutes and seconds. */
export function sayDuration(seconds, words) {
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const parts = [];
  if (minutes) parts.push(`${minutes} ${words.minutes}`);
  if (rest || !minutes) parts.push(`${rest} ${words.seconds}`);
  return parts.join(" ");
}
