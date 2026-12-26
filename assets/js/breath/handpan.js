// Breathe: the sound. Roel's recorded handpan notes (assets/audio/handpan/, one strike of each of the 13 notes of
// his D Kurd), with a handpan-like tone made in the page for any note not loaded (yet), and a scheduler that
// plays the melody on the audio clock. Tests: npm test
import { SCALE, notesFor } from "./melody.js";

const LOOKAHEAD = 0.3; // seconds of notes handed to the audio clock ahead of time
const RING = 6.5; // seconds a made-up note rings
const HUSH = 0.6; // seconds the ringing notes take to fade when the plateau begins
const VOLUME = 0.25;
const PARTIALS = [[1, 1], [2, 0.35], [3, 0.12]]; // [multiple of the note, loudness]

/** An AudioContext, started inside the tap that began the session; null when there is no sound to be had. */
export function startAudio() {
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Context) return null;
  // On an iPhone this lets the handpan play with the silent switch on (Safari 16.4 and later).
  try { if (globalThis.navigator && globalThis.navigator.audioSession) globalThis.navigator.audioSession.type = "playback"; } catch { /* older */ }
  try {
    const context = new Context();
    if (context.resume) context.resume().catch(() => {});
    return context;
  } catch {
    return null;
  }
}

/** The file of each note in assets/audio/handpan/. */
export const NOTE_FILES = Object.fromEntries(Object.keys(SCALE).map((note) => [note, `${note}.mp3`]));
const SAMPLE_LEVEL = 2.4; // a recording at velocity 0.7 sounds about as loud as the made-up tone

/** Seconds into a recording where its sound starts (an encoder leaves a little silence first), 2 ms early. */
export function soundStart(buffer) {
  const samples = buffer.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
  if (peak === 0) return 0;
  for (let i = 0; i < samples.length; i += 1) {
    if (Math.abs(samples[i]) > peak * 0.01) return Math.max(0, i / buffer.sampleRate - 0.002);
  }
  return 0;
}

const decode = (context, bytes) => new Promise((resolve, reject) => {
  const promise = context.decodeAudioData(bytes, resolve, reject); // older Safari only calls back
  if (promise && promise.then) promise.then(resolve, reject);
});

/**
 * Loads and decodes the recorded notes: a Map of note → { buffer, start }. `bytesFor(file)` gives a file's
 * bytes (an ArrayBuffer). A note that fails to arrive or decode is left out; its made-up tone plays instead.
 */
export async function loadNotes(context, bytesFor) {
  const notes = new Map();
  await Promise.all(Object.entries(NOTE_FILES).map(async ([note, file]) => {
    try {
      const buffer = await decode(context, await bytesFor(file));
      notes.set(note, { buffer, start: soundStart(buffer) });
    } catch { /* the made-up tone for this note */ }
  }));
  return notes;
}

/**
 * The handpan voice: Roel's recording of a note when `notes` has it, else a soft handpan-like tone of a few
 * sine partials with a quick strike and a long ring. `notes` may fill in while a session runs.
 */
export function createVoice(context, { notes } = {}) {
  const out = context.createGain();
  out.gain.value = VOLUME;
  out.connect(context.destination);
  // Notes go through a group; hush(when) fades the group's notes and starts a new group for the notes after it.
  const newGroup = () => {
    const group = context.createGain();
    group.gain.value = 1;
    group.connect(out);
    return group;
  };
  let group = newGroup();
  return {
    /** From `when`, the notes that are ringing fade to silence; notes played after it sound as usual. */
    hush(when) {
      group.gain.setValueAtTime(1, when);
      group.gain.linearRampToValueAtTime(0, when + HUSH);
      group = newGroup();
    },
    /** Through the voice's own volume, so that notes that are already ringing go quiet too. */
    setMuted(muted) { out.gain.setTargetAtTime(muted ? 0 : VOLUME, context.currentTime, 0.05); },
    play(note, when, velocity) {
      const recorded = notes && notes.get(note);
      if (recorded) {
        const strike = context.createBufferSource();
        const level = context.createGain();
        strike.buffer = recorded.buffer;
        level.gain.value = velocity * SAMPLE_LEVEL;
        strike.connect(level);
        level.connect(group);
        strike.start(when, recorded.start);
        return;
      }
      const frequency = SCALE[note];
      if (!frequency) return;
      for (const [multiple, loudness] of PARTIALS) {
        const tone = context.createOscillator();
        const level = context.createGain();
        tone.frequency.value = frequency * multiple;
        const peak = Math.max(0.0001, velocity * loudness);
        level.gain.setValueAtTime(0.0001, when);
        level.gain.linearRampToValueAtTime(peak, when + 0.008);
        level.gain.exponentialRampToValueAtTime(0.0001, when + RING / multiple);
        tone.connect(level);
        level.connect(group);
        tone.start(when);
        tone.stop(when + RING / multiple + 0.05);
      }
    },
  };
}

/**
 * Plays the melody of a whole timeline: tick(elapsed) hands the audio clock every note due in the next
 * LOOKAHEAD seconds, once. `startAt` is the audio clock's time at elapsed 0. After a pause, skipTo(elapsed,
 * audioNow) passes over what was due during the pause and moves the session to the audio clock's present.
 */
export function createScheduler({ voice, timeline, shape, startAt, random = Math.random }) {
  const notes = [];
  for (const segment of timeline.segments) {
    // Viloma's hold on the plateau is silent: the sips fade as it begins (the ladder down comes with the out-breath).
    if (shape === "stair" && segment.kind === "hold-in") notes.push({ hush: true, time: segment.start });
    for (const note of notesFor(segment, shape, random)) notes.push({ ...note, time: segment.start + note.at });
  }
  notes.sort((a, b) => a.time - b.time);
  let next = 0;
  let origin = startAt;
  return {
    tick(elapsed) {
      while (next < notes.length && notes[next].time < elapsed + LOOKAHEAD) {
        const note = notes[next];
        next += 1;
        if (note.time < elapsed - LOOKAHEAD) continue;
        if (note.hush) { if (voice.hush) voice.hush(origin + note.time); } else voice.play(note.note, origin + note.time, note.velocity);
      }
    },
    skipTo(elapsed, audioNow) {
      while (next < notes.length && notes[next].time < elapsed) next += 1;
      origin = audioNow - elapsed;
    },
  };
}

/**
 * The sound of one session. The picture keeps its own clock (`elapsed`, in seconds); the notes follow it. While
 * the browser holds the sound back (an iPhone call, the lock screen: state "suspended" or "interrupted") no notes
 * are handed over, and when it runs again they are placed from the picture's present, never played late.
 */
export function createSound({ audio, timeline, shape, elapsed, notes, voice = createVoice(audio, { notes }), random = Math.random, muted = false }) {
  const scheduler = createScheduler({ voice, timeline, shape, startAt: audio.currentTime + 0.05 - elapsed(), random });
  const resync = () => scheduler.skipTo(elapsed(), audio.currentTime + 0.05);
  const onChange = () => { if (audio.state === "running") resync(); };
  if (audio.addEventListener) audio.addEventListener("statechange", onChange);
  else audio.onstatechange = onChange;
  if (voice.setMuted && muted) voice.setMuted(true);
  return {
    tick(now) { if (audio.state === "running") scheduler.tick(now); },
    /** After a pause: ask for the sound again (inside the tap, as iPhones need) and pick up from now. */
    goOn() {
      if (audio.state !== "running" && audio.resume) audio.resume().catch(() => {});
      resync();
    },
    setMuted(value) { if (voice.setMuted) voice.setMuted(value); },
  };
}
