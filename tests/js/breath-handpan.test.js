import assert from "node:assert/strict";
import { test } from "node:test";
import { createScheduler, createVoice, startAudio } from "../../assets/js/breath/handpan.js";
import { buildTimeline } from "../../assets/js/breath/timeline.js";

const FULL_478 = { label: "4-7-8", rounds: 4, phases: [
  { kind: "in", seconds: 4, word: "in" }, { kind: "hold-in", seconds: 7, word: "hold" }, { kind: "out", seconds: 8, word: "out" },
] };
const NOTES_PER_ROUND = 5 + 6; // rising in, nothing on the hold, falling out

function recordingVoice() {
  const played = [];
  return { played, play(note, when, velocity) { played.push({ note, when, velocity }); } };
}
const fixed = () => 0.5;

test("a note is played once, also when the same moment is looked at twice", () => {
  const voice = recordingVoice();
  const scheduler = createScheduler({ voice, timeline: buildTimeline(FULL_478), shape: "triangle", startAt: 100, random: fixed });
  scheduler.tick(0);
  scheduler.tick(0);
  assert.deepEqual(voice.played.map((n) => n.note), ["D3"]);
  assert.equal(voice.played[0].when, 100);
});

test("every note of the first round is played exactly once, at its time on the audio clock", () => {
  const voice = recordingVoice();
  const scheduler = createScheduler({ voice, timeline: buildTimeline(FULL_478), shape: "triangle", startAt: 100, random: fixed });
  for (let t = 0; t <= 19 - 0.3; t += 0.1) scheduler.tick(t);
  assert.equal(voice.played.length, NOTES_PER_ROUND);
  assert.deepEqual(voice.played.map((n) => n.note), ["D3", "A3", "D4", "F4", "A4", "G4", "F4", "E4", "D4", "A3", "D3"]);
  assert.ok(voice.played.every((n, i, all) => i === 0 || n.when >= all[i - 1].when));
  assert.ok(voice.played.every((n) => n.when >= 100 && n.when < 119));
});

test("after a pause, the notes that were due during it are not played", () => {
  const voice = recordingVoice();
  const scheduler = createScheduler({ voice, timeline: buildTimeline(FULL_478), shape: "triangle", startAt: 100, random: fixed });
  scheduler.tick(0);
  // Paused at 0.1 s; going on 30.5 s into the session, when the audio clock says 200.
  scheduler.skipTo(30.5, 200);
  scheduler.tick(30.5);
  assert.deepEqual(voice.played.map((n) => n.note), ["D3"]); // round 2's out-breath began at 30: missed, not played
  for (let t = 30.5; t <= 37.5; t += 0.1) scheduler.tick(t); // round 3 begins at 38
  assert.deepEqual(voice.played.slice(1).map((n) => n.note), ["F4", "E4", "D4", "A3", "D3"]);
  // On the audio clock, 30.5 s into the session is now 200.
  assert.ok(voice.played.slice(1).every((n) => n.when > 200 && n.when < 200 + 8));
});

test("no sound is no error: without Web Audio, or when it refuses, there is simply no audio", () => {
  const saved = { a: globalThis.AudioContext, w: globalThis.webkitAudioContext };
  try {
    delete globalThis.AudioContext;
    delete globalThis.webkitAudioContext;
    assert.equal(startAudio(), null);
    globalThis.AudioContext = class { constructor() { throw new Error("no"); } };
    assert.equal(startAudio(), null);
  } finally {
    globalThis.AudioContext = saved.a;
    globalThis.webkitAudioContext = saved.w;
  }
});

test("the handpan voice starts at the given moment and has rung out within 7 seconds", () => {
  const starts = [];
  const stops = [];
  const node = () => ({
    connect() {}, frequency: { value: 0 },
    gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
    start(when) { starts.push(when); }, stop(when) { stops.push(when); },
  });
  const context = { currentTime: 0, destination: {}, createOscillator: node, createGain: node };
  createVoice(context).play("D3", 1, 0.7);
  assert.ok(starts.length >= 1 && starts.every((when) => when === 1));
  assert.ok(stops.length === starts.length && stops.every((when) => when > 1 && when <= 8));
});
