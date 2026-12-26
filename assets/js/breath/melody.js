// Breathe: the melody that follows the breath, on Roel's D Kurd 13 handpan. Pure. Tests: npm test
//
// In-breath: notes rise. Hold: the last note rings on, nothing new. Out-breath: notes fall back to the ding.
// On the 7 Candle stair, each sip is one note higher. A hum (Bhramari) has one low D ringing under it; pumps
// (Breath of Fire) a soft low D each. Small variations keep it from sounding mechanical.

/** The handpan's notes in Hz (equal temperament, A4 = 440): ding D3; bottom notes F3, G3 and D5. */
export const SCALE = Object.fromEntries(
  [["F3", -16], ["G3", -14], ["D3", -19], ["A3", -12], ["Bb3", -11], ["C4", -9], ["D4", -7], ["E4", -5],
   ["F4", -4], ["G4", -2], ["A4", 0], ["C5", 3], ["D5", 5]].map(([name, steps]) => [name, 440 * 2 ** (steps / 12)]),
);

const RISE = ["D3", "A3", "D4", "F4", "A4"];
const FALL = ["G4", "F4", "E4", "D4", "A3", "D3"];
const SIPS = ["D4", "E4", "F4", "G4", "A4", "C5", "D5"];
const STAIR_FALL = ["C5", "A4", "G4", "F4", "E4", "D4", "D3"];
const JITTER = 0.06; // seconds, either way
const LAST_BEFORE_END = { in: 0.6, out: 1 }; // the last note leaves this much of the phase to ring

/**
 * The notes of one phase: [{ at: seconds from the phase's start, note: a SCALE name, velocity: 0..1 }].
 * `random` is Math.random, or a fixed one in tests.
 */
export function notesFor(segment, shape, random = Math.random) {
  const { kind, seconds } = segment;
  let names;
  let times;
  if (kind === "pump") {
    return Array.from({ length: segment.steps }, (_, k) => ({
      at: Math.max(0, (k * seconds) / segment.steps + (random() - 0.5) * 2 * JITTER),
      note: "D3",
      velocity: 0.3 + random() * 0.1,
    }));
  }
  if (segment.sound === "hum") {
    names = ["D3"];
    times = [0];
  } else if (shape === "stair" && kind === "in" && segment.steps) {
    names = SIPS.slice(0, segment.steps);
    times = names.map((_, k) => (k * seconds) / segment.steps);
  } else if (kind === "in" || kind === "out") {
    names = kind === "in" ? RISE : shape === "stair" ? STAIR_FALL : FALL;
    const span = Math.max(0, seconds - LAST_BEFORE_END[kind]);
    times = names.map((_, k) => (names.length > 1 ? (k * span) / (names.length - 1) : 0));
  } else {
    return [];
  }
  return names.map((note, k) => ({
    at: Math.max(0, times[k] + (random() - 0.5) * 2 * JITTER),
    note,
    velocity: 0.55 + random() * 0.25,
  }));
}
