// Breathe: the sound. A handpan-like tone made in the page, and a scheduler that plays the melody on the audio
// clock. Later, Roel's recorded notes replace the tone behind the same play(). Tests: npm test
import { SCALE, notesFor } from "./melody.js";

const LOOKAHEAD = 0.3; // seconds of notes handed to the audio clock ahead of time
const RING = 6.5; // seconds a note rings
const PARTIALS = [[1, 1], [2, 0.35], [3, 0.12]]; // [multiple of the note, loudness]

/** An AudioContext, started inside the tap that began the session; null when there is no sound to be had. */
export function startAudio() {
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Context) return null;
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
  out.gain.value = 0.25;
  out.connect(context.destination);
  return {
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
