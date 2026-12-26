import assert from "node:assert/strict";
import { test } from "node:test";
import { buildTimeline, createClock, sayDuration, sessionSeconds, stateAt } from "../../assets/js/breath/timeline.js";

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
