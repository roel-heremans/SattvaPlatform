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

// --- Roel's recorded notes ---
import { loadNotes, soundStart, NOTE_FILES } from "../../assets/js/breath/handpan.js";

function nodeContext() {
  const made = { sources: [], oscillators: [], gains: [] };
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const context = {
    currentTime: 0, destination: {}, made,
    createGain() { const g = { gain: param(), connect() {} }; made.gains.push(g); return g; },
    createOscillator() { const o = { frequency: { value: 0 }, connect() {}, start() {}, stop() {} }; made.oscillators.push(o); return o; },
    createBufferSource() {
      const s = { buffer: null, connect(to) { s.to = to; }, start(when, offset) { s.started = { when, offset }; }, stop() {} };
      made.sources.push(s); return s;
    },
  };
  return context;
}

test("with Roel's recording of a note, the voice plays that recording, from its first sound, at the note's time", () => {
  const context = nodeContext();
  const buffer = { duration: 7 };
  const voice = createVoice(context, { notes: new Map([["D3", { buffer, start: 0.02 }]]) });
  voice.play("D3", 5, 0.7);
  assert.equal(context.made.sources.length, 1);
  assert.equal(context.made.oscillators.length, 0, "no made-up tone on top");
  assert.equal(context.made.sources[0].buffer, buffer);
  assert.deepEqual(context.made.sources[0].started, { when: 5, offset: 0.02 });
});

test("a note without a recording (not loaded yet, or it failed) still sounds, with the made-up tone", () => {
  const context = nodeContext();
  const voice = createVoice(context, { notes: new Map([["D3", { buffer: { duration: 7 }, start: 0 }]]) });
  voice.play("A3", 1, 0.7);
  assert.equal(context.made.sources.length, 0);
  assert.ok(context.made.oscillators.length >= 1);
});

test("louder strikes play louder: the recording's level follows the velocity", () => {
  const context = nodeContext();
  const voice = createVoice(context, { notes: new Map([["D3", { buffer: { duration: 7 }, start: 0 }]]) });
  voice.play("D3", 1, 0.4);
  voice.play("D3", 2, 0.8);
  const levels = context.made.sources.map((s) => s.to.gain.value);
  assert.ok(levels[1] > levels[0] && Math.abs(levels[1] / levels[0] - 2) < 1e-9);
});

test("all 13 notes of the D Kurd have a file, named after the note", () => {
  assert.deepEqual(Object.keys(NOTE_FILES).sort(), ["A3", "A4", "Bb3", "C4", "C5", "D3", "D4", "D5", "E4", "F3", "F4", "G3", "G4"]);
  for (const [note, file] of Object.entries(NOTE_FILES)) assert.equal(file, `${note}.mp3`);
});

test("loading: every note that arrives and decodes is kept; one that fails is simply left out", async () => {
  const context = {
    decodeAudioData(bytes) {
      if (bytes === "broken") return Promise.reject(new Error("cannot decode"));
      return Promise.resolve({ sampleRate: 1000, getChannelData: () => new Float32Array([0, 0, 0, 0.5, 0.2]) });
    },
  };
  const bytesFor = async (file) => (file === "A3.mp3" ? "broken" : file === "G4.mp3" ? Promise.reject(new Error("offline")) : file);
  const notes = await loadNotes(context, bytesFor);
  assert.equal(notes.size, 11);
  assert.ok(!notes.has("A3") && !notes.has("G4") && notes.has("D3"));
  assert.ok(notes.get("D3").start >= 0 && notes.get("D3").start <= 0.003);
});

test("a recording's first sound: past the silence an encoder leaves at the start, a moment before the strike", () => {
  const samples = new Float32Array(48000);
  samples[2400] = 0.8; // the strike, 50 ms in
  const start = soundStart({ sampleRate: 48000, getChannelData: () => samples });
  assert.ok(start > 0.045 && start < 0.05, String(start));
  assert.equal(soundStart({ sampleRate: 48000, getChannelData: () => new Float32Array(10) }), 0);
});

// --- The Viloma plateau is quiet ---
const VILOMA = (hold, quiet = true) => ({ label: "viloma", rounds: 2, phases: [
  { kind: "in", seconds: 7, steps: 7, word: "sip" },
  ...(hold ? [{ kind: "hold-in", seconds: 3, word: "hold", quiet }] : []),
  { kind: "out", seconds: 8, word: "out" },
] });

function hushingVoice() {
  const voice = recordingVoice();
  voice.hushed = [];
  voice.hush = (when) => voice.hushed.push(when);
  return voice;
}

test("Viloma's hold on the plateau is silent: the sips fade as it begins, and the ladder down starts with the out-breath", () => {
  const voice = hushingVoice();
  const scheduler = createScheduler({ voice, timeline: buildTimeline(VILOMA(true)), shape: "stair", startAt: 100, random: fixed });
  for (let t = 0; t <= 36; t += 0.1) scheduler.tick(t);
  assert.deepEqual(voice.hushed, [107, 125], "once a round, as the hold begins");
  for (const start of [107, 125]) {
    assert.ok(voice.played.every((n) => n.when < start || n.when >= start + 3), "no note during the hold");
    assert.ok(voice.played.some((n) => Math.abs(n.when - (start + 3)) < 0.1), "the first note down comes with the out-breath");
  }
});

test("where there is no plateau hold (4-7-8, or Viloma Gentle), nothing is hushed", () => {
  for (const [timeline, shape] of [[buildTimeline(FULL_478), "triangle"], [buildTimeline(VILOMA(false)), "stair"]]) {
    const voice = hushingVoice();
    const scheduler = createScheduler({ voice, timeline, shape, startAt: 100, random: fixed });
    for (let t = 0; t <= 36; t += 0.1) scheduler.tick(t);
    assert.deepEqual(voice.hushed, [], shape);
  }
});

function wiredContext() {
  const made = { sources: [], gains: [] };
  const param = () => {
    const p = { value: 1, events: [] };
    for (const name of ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "setTargetAtTime"]) {
      p[name] = (value, time) => p.events.push({ name, value, time });
    }
    return p;
  };
  const node = (extra) => ({ connect(to) { this.to = to; }, ...extra });
  return {
    currentTime: 0, destination: {}, made,
    createGain() { const g = node({ gain: param() }); made.gains.push(g); return g; },
    createOscillator() { return node({ frequency: { value: 0 }, start() {}, stop() {} }); },
    createBufferSource() { const s = node({ buffer: null, start() {}, stop() {} }); made.sources.push(s); return s; },
  };
}

test("a quiet phase hushes where it begins, whatever the shape: the box's second hold", () => {
  const BOX = { rounds: 2, phases: [
    { kind: "in", seconds: 4, word: "in" }, { kind: "hold-in", seconds: 4, word: "hold" },
    { kind: "out", seconds: 4, word: "out" }, { kind: "hold-out", seconds: 4, word: "hold", quiet: true }] };
  const voice = hushingVoice();
  const scheduler = createScheduler({ voice, timeline: buildTimeline(BOX), shape: "square", startAt: 100, random: fixed });
  for (let t = 0; t <= 32; t += 0.1) scheduler.tick(t);
  assert.deepEqual(voice.hushed, [112, 128]);
});

test("a hold that is not quiet hushes nothing, also on the stair", () => {
  const voice = hushingVoice();
  const scheduler = createScheduler({ voice, timeline: buildTimeline(VILOMA(true, false)), shape: "stair", startAt: 100, random: fixed });
  for (let t = 0; t <= 36; t += 0.1) scheduler.tick(t);
  assert.deepEqual(voice.hushed, []);
});

test("hush: the notes already ringing fade to silence from that moment; a note after it sounds as usual", () => {
  const context = wiredContext();
  const voice = createVoice(context, { notes: new Map([["D3", { buffer: { duration: 7 }, start: 0 }]]) });
  voice.play("D3", 1, 0.7);
  voice.hush(4);
  voice.play("D3", 7, 0.7);
  const [before, after] = context.made.sources.map((s) => s.to.to); // the note's level, then what it goes through
  assert.notEqual(before, after);
  const fade = before.gain.events.find((e) => e.value === 0 || (e.name === "setTargetAtTime" && e.value < 0.001));
  assert.ok(fade && fade.time >= 4 && fade.time <= 4.8, "fades soon after 4");
  assert.ok(before.gain.events.every((e) => e.time >= 4), "untouched before 4");
  assert.deepEqual(after.gain.events, [], "the next note is not faded");
});
