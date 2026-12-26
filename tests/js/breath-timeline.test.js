import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTimeline, createClock, phasesOfRound, sayDuration, sessionSeconds, stateAt } from "../../assets/js/breath/timeline.js";

const FULL_478 = { label: "4-7-8", rounds: 4, phases: [
  { kind: "in", seconds: 4, word: "Breathe in" },
  { kind: "hold-in", seconds: 7, word: "Hold" },
  { kind: "out", seconds: 8, word: "Breathe out" },
] };
const VILOMA = { label: "Viloma", rounds: 5, phases: [
  { kind: "in", seconds: 7, steps: 7, word: "Sip in" },
  { kind: "hold-in", seconds: 3, word: "Hold" },
  { kind: "out", seconds: 8, word: "Breathe out" },
] };

test("4-7-8: the rounds follow each other, each phase counts down its own seconds", () => {
  const timeline = buildTimeline(FULL_478);
  assert.equal(timeline.total, 4 * 19);
  assert.equal(timeline.segments.length, 12);
  assert.deepEqual(pick(stateAt(timeline, 0)), { done: false, round: 1, rounds: 4, kind: "in", word: "Breathe in", count: 4, progress: 0 });
  assert.deepEqual(pick(stateAt(timeline, 4.5)), { done: false, round: 1, rounds: 4, kind: "hold-in", word: "Hold", count: 7, progress: 0.5 / 7 });
  assert.equal(stateAt(timeline, 3.2).count, 1);
  assert.deepEqual([stateAt(timeline, 19).round, stateAt(timeline, 19).kind], [2, "in"]);
  assert.equal(stateAt(timeline, 76).done, true);
  assert.equal(stateAt(timeline, 500).done, true);
});

test("Viloma: the in-breath is seven sips; other phases have no sip", () => {
  const timeline = buildTimeline(VILOMA);
  assert.equal(stateAt(timeline, 0.2).step, 0);
  assert.equal(stateAt(timeline, 3.5).step, 3);
  assert.equal(stateAt(timeline, 6.9).step, 6);
  assert.equal(stateAt(timeline, 8).step, null);
  assert.equal(stateAt(timeline, 12).step, null);
});

test("a long session: after 10 minutes the phase is still exactly right", () => {
  const version = { label: "long", rounds: 1000, phases: [
    { kind: "in", seconds: 4.3, word: "in" }, { kind: "hold-in", seconds: 1.7, word: "hold" }, { kind: "out", seconds: 6.1, word: "out" },
  ] };
  const timeline = buildTimeline(version);
  const roundLength = 4.3 + 1.7 + 6.1;
  const into = 600 - Math.floor(600 / roundLength) * roundLength; // 7.1 s into round 50: the out-breath
  const state = stateAt(timeline, 600);
  assert.equal(state.round, Math.floor(600 / roundLength) + 1);
  assert.equal(state.kind, "out");
  assert.ok(Math.abs(state.progress - (into - 6) / 6.1) < 1e-9);
});

test("the clock counts only the time it ran, not the pauses", () => {
  let now = 10;
  const clock = createClock(() => now);
  assert.equal(clock.elapsed(), 0);
  clock.start();
  now = 13;
  clock.pause();
  clock.pause();
  now = 50;
  assert.equal(clock.elapsed(), 3);
  assert.equal(clock.running, false);
  clock.resume();
  clock.resume();
  now = 52;
  assert.equal(clock.elapsed(), 5);
  assert.equal(clock.running, true);
});

function pick({ done, round, rounds, kind, word, count, progress }) {
  return { done, round, rounds, kind, word, count, progress };
}

const WORDS = { minutes: "min", seconds: "s" };

test("a session's length: its rounds times one round", () => {
  assert.equal(sessionSeconds(FULL_478, 10), 190);
  assert.equal(sessionSeconds(FULL_478, 1), 19);
});

test("the length said briefly: minutes and seconds, leaving out what is 0", () => {
  assert.equal(sayDuration(135, WORDS), "2 min 15 s");
  assert.equal(sayDuration(120, WORDS), "2 min");
  assert.equal(sayDuration(45, WORDS), "45 s");
  assert.equal(sayDuration(59.6, WORDS), "1 min"); // whole seconds
});

const LENGTHENING = { rounds: 3, phases: [
  { kind: "in", seconds: 4, word: "in" }, { kind: "out", seconds: 4, word: "out", grow: { by: 1, most: 6 } }] };
const FIRE = { rounds: 1, phases: [
  { kind: "pump", seconds: 30, steps: 15, word: "Out" }, { kind: "in", seconds: 4, word: "in" }, { kind: "out", seconds: 6, word: "out" }] };

test("a growing out-breath: one second longer each round, up to its most", () => {
  const t = buildTimeline({ ...LENGTHENING, rounds: 5 });
  assert.deepEqual(t.segments.filter((s) => s.kind === "out").map((s) => s.seconds), [4, 5, 6, 6, 6]);
  assert.equal(t.total, 5 * 4 + 4 + 5 + 6 + 6 + 6);
});

test("rounds of different lengths: the state is found by time", () => {
  const t = buildTimeline(LENGTHENING); // rounds of 8, 9, 10 s
  assert.deepEqual([stateAt(t, 8.5).round, stateAt(t, 8.5).kind], [2, "in"]);
  assert.deepEqual([stateAt(t, 17.5).round, stateAt(t, 17.5).kind, stateAt(t, 21.5).count], [3, "in", 6]);
  assert.equal(stateAt(t, 27).done, true);
});

test("pumps: the number counts the beats left", () => {
  const t = buildTimeline(FIRE);
  assert.equal(stateAt(t, 0).count, 15);
  assert.equal(stateAt(t, 2.1).step, 1);
  assert.equal(stateAt(t, 29.9).count, 1);
  assert.equal(stateAt(t, 30.5).count, 4); // then the in-breath counts its seconds again
});

test("the session's length counts the growth", () => {
  assert.equal(sessionSeconds(LENGTHENING, 3), 27);
  assert.equal(sessionSeconds(LENGTHENING, 5), 47); // rounds 4 and 5 stay at 6
});

test("phasesOfRound: that round's seconds", () => {
  assert.equal(phasesOfRound(LENGTHENING, 1)[1].seconds, 4);
  assert.equal(phasesOfRound(LENGTHENING, 3)[1].seconds, 6);
  assert.equal(phasesOfRound(FIRE, 1)[0].steps, 15);
});

test("a quiet phase stays quiet in every round", () => {
  const t = buildTimeline({ rounds: 2, phases: [{ kind: "in", seconds: 4, word: "in" }, { kind: "hold-out", seconds: 2, word: "h", quiet: true }] });
  assert.deepEqual(t.segments.map((s) => Boolean(s.quiet)), [false, true, false, true]);
});
