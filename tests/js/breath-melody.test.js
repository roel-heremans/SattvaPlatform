import assert from "node:assert/strict";
import { test } from "node:test";
import { SCALE, notesFor } from "../../assets/js/breath/melody.js";

/** The same "random" numbers every run. */
function seeded(seed = 7) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}
const segment = (kind, seconds, steps = 0) => ({ kind, seconds, steps, start: 0, end: seconds });
const names = (notes) => notes.map((n) => n.note);

test("the D Kurd 13: ding D3, bottoms F3 G3 D5, tuned to A4 = 440 Hz", () => {
  assert.deepEqual(Object.keys(SCALE), ["F3", "G3", "D3", "A3", "Bb3", "C4", "D4", "E4", "F4", "G4", "A4", "C5", "D5"]);
  assert.equal(SCALE.A4, 440);
  assert.ok(Math.abs(SCALE.D3 - 146.832) < 0.01);
  assert.ok(Math.abs(SCALE.Bb3 - 233.082) < 0.01);
});

test("the in-breath rises from the ding, spread over the phase", () => {
  const notes = notesFor(segment("in", 4), "triangle", seeded());
  assert.deepEqual(names(notes), ["D3", "A3", "D4", "F4", "A4"]);
  assert.ok(notes[0].at < 0.1);
  assert.ok(notes[notes.length - 1].at <= 4 - 0.5);
});

test("the out-breath falls back to the ding, before the phase ends", () => {
  const notes = notesFor(segment("out", 8), "triangle", seeded());
  assert.deepEqual(names(notes), ["G4", "F4", "E4", "D4", "A3", "D3"]);
  assert.ok(notes[notes.length - 1].at < 8);
});

test("a hold is still: no new notes", () => {
  assert.deepEqual(notesFor(segment("hold-in", 7), "triangle", seeded()), []);
  assert.deepEqual(notesFor(segment("hold-out", 4), "stair", seeded()), []);
});

test("7 Candle Breath: one note higher for each sip, then all the way down", () => {
  const sips = notesFor(segment("in", 7, 7), "stair", seeded());
  assert.deepEqual(names(sips), ["D4", "E4", "F4", "G4", "A4", "C5", "D5"]);
  sips.forEach((note, k) => assert.ok(Math.abs(note.at - k) <= 0.06, `sip ${k} at ${note.at}`));
  assert.deepEqual(names(notesFor(segment("out", 8), "stair", seeded())), ["C5", "A4", "G4", "F4", "E4", "D4", "D3"]);
});

test("small variations, never before the phase starts, always on the handpan", () => {
  for (let seed = 1; seed < 40; seed += 1) {
    for (const [kind, seconds, steps, shape] of [["in", 4, 0, "triangle"], ["out", 6, 0, "triangle"], ["in", 7, 7, "stair"], ["out", 8, 0, "stair"]]) {
      const notes = notesFor(segment(kind, seconds, steps), shape, seeded(seed));
      const even = notesFor(segment(kind, seconds, steps), shape, () => 0.5);
      notes.forEach((note, i) => {
        assert.ok(note.at >= 0);
        assert.ok(Math.abs(note.at - even[i].at) <= 0.06 + 1e-9);
        assert.ok(note.velocity >= 0.55 && note.velocity <= 0.8);
        assert.ok(note.note in SCALE);
      });
    }
  }
});

test("Bhramari's hum: one low D at its start, ringing under the hum, and nothing else", () => {
  const notes = notesFor({ ...segment("out", 6), sound: "hum" }, "wave", seeded());
  assert.deepEqual(names(notes), ["D3"]);
  assert.ok(notes[0].at < 0.1);
});

test("pumps: one soft low D per pump, on the beat", () => {
  const notes = notesFor(segment("pump", 30, 15), "beats", seeded());
  assert.deepEqual(names(notes), Array(15).fill("D3"));
  notes.forEach((n, k) => assert.ok(Math.abs(n.at - k * 2) <= 0.06 + 1e-9, `pump ${k}`));
  assert.ok(notes.every((n) => n.velocity >= 0.3 && n.velocity <= 0.4));
});
