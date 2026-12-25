// Breathe: the sound. A handpan-like tone made in the page, and a scheduler that plays the melody on the audio
// clock. Later, Roel's recorded notes replace the tone behind the same play(). Tests: npm test
import { SCALE, notesFor } from "./melody.js";

const LOOKAHEAD = 0.3; // seconds of notes handed to the audio clock ahead of time
const RING = 6.5;
const VOLUME = 0.25; // seconds a note rings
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

/** A soft handpan-like voice: a few sine partials with a quick strike and a long ring. */
export function createVoice(context) {
  const out = context.createGain();
  out.gain.value = VOLUME;
  out.connect(context.destination);
  return {
    /** Through the voice's own volume, so that notes that are already ringing go quiet too. */
    setMuted(muted) { out.gain.setTargetAtTime(muted ? 0 : VOLUME, context.currentTime, 0.05); },
    play(note, when, velocity) {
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
        level.connect(out);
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
        if (note.time >= elapsed - LOOKAHEAD) voice.play(note.note, origin + note.time, note.velocity);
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
export function createSound({ audio, timeline, shape, elapsed, voice = createVoice(audio), random = Math.random, muted = false }) {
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
