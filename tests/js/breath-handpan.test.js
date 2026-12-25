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

// --- After the review: sound that the browser stops, mute, and the iPhone's silent switch ---
import { createSound } from "../../assets/js/breath/handpan.js";

function fakeAudio(state = "running") {
  const listeners = [];
  return {
    state, currentTime: 0, destination: {},
    addEventListener(type, listener) { if (type === "statechange") listeners.push(listener); },
    change(state, currentTime) { this.state = state; this.currentTime = currentTime; listeners.forEach((l) => l()); },
    resumed: 0,
    resume() { this.resumed += 1; return Promise.resolve(); },
  };
}
function mutableVoice() {
  const voice = recordingVoice();
  voice.muted = [];
  voice.setMuted = (muted) => voice.muted.push(muted);
  return voice;
}

test("while the browser holds the sound back, no notes pile up; when it lets go, they follow the picture again", () => {
  const audio = fakeAudio("suspended");
  const voice = mutableVoice();
  let elapsed = 0;
  const sound = createSound({ audio, voice, timeline: buildTimeline(FULL_478), shape: "triangle", elapsed: () => elapsed, random: fixed });
  for (; elapsed < 5; elapsed += 0.1) sound.tick(elapsed);
  assert.equal(voice.played.length, 0);
  audio.change("running", 40); // the audio clock had stood still; now it runs again, at 40
  for (; elapsed < 10.5; elapsed += 0.1) sound.tick(elapsed);
  assert.deepEqual(voice.played.map((n) => n.note), []); // the hold: nothing new
  for (; elapsed < 16; elapsed += 0.1) sound.tick(elapsed);
  assert.deepEqual(voice.played.map((n) => n.note).slice(0, 2), ["G4", "F4"]); // the out-breath at 11 s
  // 11 s into the session is 6 s after the sound came back at elapsed 5 → audio time 40 + 6 (+ 0.05)
  assert.ok(Math.abs(voice.played[0].when - 46.05) < 0.11, String(voice.played[0].when));
});

test("going on after a pause asks the browser to start the sound again, inside the tap", () => {
  const audio = fakeAudio("interrupted");
  const sound = createSound({ audio, voice: mutableVoice(), timeline: buildTimeline(FULL_478), shape: "triangle", elapsed: () => 3, random: fixed });
  sound.goOn();
  assert.equal(audio.resumed, 1);
});

test("mute goes through the voice at once and is kept", () => {
  const voice = mutableVoice();
  const sound = createSound({ audio: fakeAudio(), voice, timeline: buildTimeline(FULL_478), shape: "triangle", elapsed: () => 0, random: fixed, muted: true });
  assert.deepEqual(voice.muted, [true]);
  sound.setMuted(false);
  assert.deepEqual(voice.muted, [true, false]);
});

test("the voice mutes through its own volume, so ringing notes stop too", () => {
  const targets = [];
  const node = () => ({
    connect() {}, frequency: { value: 0 },
    gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
            setTargetAtTime(value) { targets.push(value); } },
    start() {}, stop() {},
  });
  const voice = createVoice({ currentTime: 2, destination: {}, createOscillator: node, createGain: node });
  voice.setMuted(true);
  voice.setMuted(false);
  assert.deepEqual(targets, [0, 0.25]);
});

test("on an iPhone, the handpan plays also with the silent switch on", () => {
  const saved = { a: globalThis.AudioContext, n: Object.getOwnPropertyDescriptor(globalThis, "navigator") };
  try {
    globalThis.AudioContext = class { resume() { return Promise.resolve(); } };
    const audioSession = { type: "auto" };
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { audioSession } });
    assert.ok(startAudio());
    assert.equal(audioSession.type, "playback");
  } finally {
    globalThis.AudioContext = saved.a;
    if (saved.n) Object.defineProperty(globalThis, "navigator", saved.n);
  }
});
