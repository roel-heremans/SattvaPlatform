// Breathe: where in a practice we are at a given moment. Pure: no page, no sound. Tests: npm test
//
// A version (src/breathe.py) has rounds and phases; the timeline lays the rounds one after the other.
// The time always comes from one clock, never from adding up frames, so a long session doesn't drift.

/** The phases of every round, with their start and end in seconds from the beginning. */
export function buildTimeline(version) {
  const roundLength = version.phases.reduce((sum, phase) => sum + phase.seconds, 0);
  const offsets = [];
  let offset = 0;
  for (const phase of version.phases) {
    offsets.push(offset);
    offset += phase.seconds;
  }
  const segments = [];
  for (let round = 1; round <= version.rounds; round += 1) {
    const roundStart = (round - 1) * roundLength;
    version.phases.forEach((phase, index) => {
      const start = roundStart + offsets[index];
      segments.push({
        round, phase: index, kind: phase.kind, word: phase.word, seconds: phase.seconds,
        start, end: start + phase.seconds, steps: phase.steps || 0,
      });
    });
  }
  return { segments, total: roundLength * version.rounds, roundLength, rounds: version.rounds,
           perRound: version.phases.length };
}

/**
 * What the screen shows at `t` seconds: the round, the phase, how far into it (0..1), the whole seconds left
 * (at least 1 while it runs) and, during sips, which sip (0-based; otherwise null).
 */
export function stateAt(timeline, t) {
  const { segments, total, roundLength, rounds, perRound } = timeline;
  if (t >= total || !segments.length) {
    const last = segments[segments.length - 1];
    return { done: true, round: rounds, rounds, phase: last ? last.phase : 0, kind: null, word: "",
             progress: 1, count: 0, step: null, segment: null };
  }
  const time = Math.max(0, t);
  const roundIndex = Math.min(rounds - 1, Math.floor(time / roundLength));
  const first = roundIndex * perRound;
  let segment = segments[first];
  for (let i = first; i < first + perRound; i += 1) {
    if (time >= segments[i].start) segment = segments[i];
  }
  const into = time - segment.start;
  const left = segment.seconds - into;
  const step = segment.steps ? Math.min(segment.steps - 1, Math.floor((into / segment.seconds) * segment.steps)) : null;
  return {
    done: false, round: segment.round, rounds, phase: segment.phase, kind: segment.kind, word: segment.word,
    progress: into / segment.seconds, count: Math.max(1, Math.ceil(left - 1e-9)), step, segment,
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

/** How long a session of `rounds` rounds of this version takes, in seconds. */
export function sessionSeconds(version, rounds) {
  return version.phases.reduce((sum, phase) => sum + phase.seconds, 0) * rounds;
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
