import assert from "node:assert/strict";
import { test } from "node:test";
import { ballAt, layout, litCandles, triangleMarks } from "../../assets/js/breath/shapes.js";

const state = (kind, progress, step = null) => ({ done: false, kind, progress, step, segment: { steps: step === null ? 0 : 7 } });
const near = (a, b) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6;

test("triangle, point down: up the left side in, along the top on the hold, down the right side out", () => {
  const box = layout("triangle", 390, 700);
  const [bottom, topLeft, topRight] = box.points;
  assert.ok(bottom.y > topLeft.y && topLeft.y === topRight.y && topLeft.x < topRight.x);
  assert.ok(near(ballAt("triangle", box, state("in", 0)), bottom));
  assert.ok(near(ballAt("triangle", box, state("in", 1)), topLeft));
  const half = ballAt("triangle", box, state("hold-in", 0.5));
  assert.ok(near(half, { x: (topLeft.x + topRight.x) / 2, y: topLeft.y }));
  assert.ok(near(ballAt("triangle", box, state("out", 1)), bottom));
  assert.ok(near(ballAt("triangle", box, state("hold-out", 0.5)), bottom));
});

test("stair: the ball is on the step of each sip, and at the bottom right after the long breath out", () => {
  const box = layout("stair", 390, 700);
  for (let k = 0; k < 7; k += 1) {
    const ball = ballAt("stair", box, state("in", (k + 0.5) / 7, k));
    const step = box.steps[k];
    assert.ok(ball.x >= step.x0 - 1e-6 && ball.x <= step.x2 + 1e-6, `sip ${k}`);
    const below = k ? box.steps[k - 1].y : box.start.y;
    assert.ok(ball.y <= below + 1e-6 && ball.y >= step.y - 1e-6, `sip ${k}`);
    assert.ok(near(ballAt("stair", box, state("in", (k + 1) / 7 - 1e-9, k)), { x: step.x2, y: step.y }), `sip ${k} ends on its step`);
  }
  assert.ok(near(ballAt("stair", box, state("out", 1)), box.end));
  assert.ok(box.steps.every((step, k) => k === 0 || step.y < box.steps[k - 1].y)); // rising
});

test("with reduce motion, the ball stays put within a phase", () => {
  for (const shape of ["triangle", "stair"]) {
    const box = layout(shape, 390, 700);
    const a = ballAt(shape, box, state("out", 0.1), { reduceMotion: true });
    const b = ballAt(shape, box, state("out", 0.9), { reduceMotion: true });
    assert.ok(near(a, b), shape);
  }
});

test("the candles light with the sips, all burn on the hold, and go out on the breath out", () => {
  assert.equal(litCandles(state("in", 2.5 / 7, 2)), 3);
  assert.equal(litCandles(state("hold-in", 0.5)), 7);
  assert.equal(litCandles(state("out", 0)), 7);
  assert.equal(litCandles(state("out", 0.5)), 4);
  assert.equal(litCandles(state("out", 1)), 0);
  assert.equal(litCandles({ done: true }), 0);
});

test("every point fits on a phone and on a projector", () => {
  for (const [width, height] of [[390, 700], [1920, 1080], [320, 480]]) {
    for (const shape of ["triangle", "stair"]) {
      const box = layout(shape, width, height);
      const points = [...box.points, ...(box.steps || []).flatMap((s) => [{ x: s.x1, y: s.y }, { x: s.x2, y: s.y }])];
      for (const p of points) assert.ok(p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height, `${shape} ${width}x${height}`);
    }
  }
});

test("triangle marks: each side says its seconds and word, outside the triangle, with a tick per second", () => {
  const box = layout("triangle", 390, 700);
  const [bottom, topLeft, topRight] = box.points;
  const phases = [{ kind: "in", seconds: 4 }, { kind: "hold-in", seconds: 7 }, { kind: "out", seconds: 8 }];
  const marks = triangleMarks(box, phases, { in: "In", "hold-in": "Hold", out: "Out" });
  assert.deepEqual(marks.map((m) => m.text), ["4 In", "7 Hold", "8 Out"]);
  const centre = { x: (bottom.x + topLeft.x + topRight.x) / 3, y: (bottom.y + topLeft.y + topRight.y) / 3 };
  const dist = (a) => Math.hypot(a.x - centre.x, a.y - centre.y);
  const sides = [[bottom, topLeft], [topLeft, topRight], [topRight, bottom]];
  marks.forEach((mark, i) => {
    const [a, b] = sides[i];
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    assert.ok(dist(mark.at) > dist(middle) + 10, `${mark.text} sits outside its side`);
    assert.equal(mark.ticks.length, phases[i].seconds - 1, `${mark.text}: a tick between each second`);
    mark.ticks.forEach((tick, k) => {
      const t = (k + 1) / phases[i].seconds;
      const centreOfTick = { x: (tick.from.x + tick.to.x) / 2, y: (tick.from.y + tick.to.y) / 2 };
      assert.ok(near(centreOfTick, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }));
      const along = (b.x - a.x) * (tick.to.x - tick.from.x) + (b.y - a.y) * (tick.to.y - tick.from.y);
      assert.ok(Math.abs(along) < 1e-6, "ticks cross the side at a right angle");
    });
  });
});

test("triangle marks: no marks without the side words, and none for a stair", () => {
  const phases = [{ kind: "in", seconds: 4 }, { kind: "hold-in", seconds: 7 }, { kind: "out", seconds: 8 }];
  assert.deepEqual(triangleMarks(layout("triangle", 390, 700), phases, undefined), []);
  assert.deepEqual(triangleMarks(layout("stair", 390, 700), phases, { in: "In" }), []);
});

test("a small picture without words: the triangle and its side marks fit inside the picture", () => {
  const [width, height] = [150, 200];
  const box = layout("triangle", width, height, { words: false });
  const phases = [{ kind: "in", seconds: 4 }, { kind: "hold-in", seconds: 7 }, { kind: "out", seconds: 8 }];
  const marks = triangleMarks(box, phases, { in: "In", "hold-in": "Hold", out: "Out" });
  const xs = box.points.map((p) => p.x);
  const side = Math.max(...xs) - Math.min(...xs);
  assert.ok(side > width * 0.45, "the triangle uses the picture");
  assert.ok(box.markSize < 14, "smaller words in a small picture");
  for (const mark of marks) {
    const half = (mark.text.length * box.markSize * 0.6) / 2; // the text's half width, roughly
    assert.ok(mark.at.x - half >= 0 && mark.at.x + half <= width, `${mark.text} fits across`);
    assert.ok(mark.at.y - box.markSize / 2 >= 0 && mark.at.y + box.markSize / 2 <= height, `${mark.text} fits down`);
  }
  const stair = layout("stair", width, height, { words: false });
  assert.ok(stair.end.x - stair.start.x > width * 0.6, "the stair uses the picture too");
});

test("a small picture without words: the shape sits in the middle, top to bottom", () => {
  for (const shape of ["triangle", "stair"]) {
    const box = layout(shape, 150, 200, { words: false });
    const ys = box.points.concat(box.steps ? box.steps.map((s) => ({ y: s.y })) : []).map((p) => p.y);
    const middle = (Math.min(...ys) + Math.max(...ys)) / 2;
    assert.ok(Math.abs(middle - 100) < 25, `${shape}: middle at ${middle}`);
  }
});

const VILOMA_FULL = [{ kind: "in", seconds: 7, steps: 7 }, { kind: "hold-in", seconds: 3 }, { kind: "out", seconds: 8 }];
const VILOMA_GENTLE = [{ kind: "in", seconds: 7, steps: 7 }, { kind: "out", seconds: 8 }];

test("stair: each step's edge leans a little to the right, and the steps join up", () => {
  const box = layout("stair", 390, 700, { phases: VILOMA_FULL });
  box.steps.forEach((step, k) => {
    assert.equal(step.x0, k ? box.steps[k - 1].x2 : box.start.x, `step ${k} starts where the last one ended`);
    assert.ok(step.x1 > step.x0 && step.x1 - step.x0 < (step.x2 - step.x0) / 2, `step ${k} leans right, a little`);
  });
});

test("stair: a plateau after the last sip, the hold travels along it, then the slope down", () => {
  const box = layout("stair", 390, 700, { phases: VILOMA_FULL });
  const last = box.steps[box.steps.length - 1];
  assert.equal(box.plateau.y, last.y);
  assert.equal(box.plateau.x1, last.x2);
  assert.ok(box.plateau.x2 - box.plateau.x1 > box.stepWidth, "wider than a step");
  assert.ok(near(ballAt("stair", box, state("hold-in", 0.5)), { x: (box.plateau.x1 + box.plateau.x2) / 2, y: last.y }));
  assert.ok(near(ballAt("stair", box, state("out", 0)), { x: box.plateau.x2, y: last.y }));
  assert.ok(near(ballAt("stair", box, state("out", 1)), box.end));
});

test("stair without a hold (Gentle): the breath out crosses the plateau first, so the ball never jumps", () => {
  const box = layout("stair", 390, 700, { phases: VILOMA_GENTLE });
  const last = box.steps[box.steps.length - 1];
  assert.ok(near(ballAt("stair", box, state("out", 0)), { x: last.x2, y: last.y }));
  const early = ballAt("stair", box, state("out", 0.05));
  assert.ok(Math.abs(early.y - last.y) < 1e-6 && early.x > last.x2, "along the plateau first");
  assert.ok(near(ballAt("stair", box, state("out", 1)), box.end));
});

// --- The members' pictures ---
const at = (kind, progress, phase, step = null) => ({ done: false, kind, progress, phase, step, segment: {} });
const BOX = [{ kind: "in", seconds: 4 }, { kind: "hold-in", seconds: 4 }, { kind: "out", seconds: 4 }, { kind: "hold-out", seconds: 4 }];
const NADI = [{ kind: "in", seconds: 4, side: "left" }, { kind: "hold-in", seconds: 4 }, { kind: "out", seconds: 6, side: "right" },
  { kind: "in", seconds: 4, side: "right" }, { kind: "hold-in", seconds: 4 }, { kind: "out", seconds: 6, side: "left" }];
const HUM = (out) => [{ kind: "in", seconds: 4 }, { kind: "out", seconds: out }];
const FIRE = [{ kind: "pump", seconds: 30, steps: 15 }, { kind: "in", seconds: 4 }, { kind: "out", seconds: 6 }];

test("square: up the left side in, along the top on the hold, down the right side out, back along the bottom", () => {
  const box = layout("square", 390, 700, { phases: BOX });
  const [bottomLeft, topLeft, topRight, bottomRight] = box.points;
  assert.ok(Math.abs((topRight.x - topLeft.x) - (bottomLeft.y - topLeft.y)) < 1e-6, "a square");
  const corners = [[bottomLeft, topLeft], [topLeft, topRight], [topRight, bottomRight], [bottomRight, bottomLeft]];
  BOX.forEach((phase, i) => {
    assert.ok(near(ballAt("square", box, at(phase.kind, 0, i)), corners[i][0]), `${phase.kind} starts`);
    assert.ok(near(ballAt("square", box, at(phase.kind, 1, i)), corners[i][1]), `${phase.kind} ends`);
  });
  assert.equal(triangleMarks(box, BOX, { in: "In", "hold-in": "Hold", out: "Out", "hold-out": "Hold" }).length, 4);
});

test("two sides: in up from the foot of its side, a hold at the top, out down to the foot of its side", () => {
  const box = layout("sides", 390, 700, { phases: NADI });
  const [leftFoot, top, rightFoot] = box.points;
  assert.ok(leftFoot.x < top.x && top.x < rightFoot.x && top.y < leftFoot.y);
  assert.ok(near(ballAt("sides", box, at("in", 0, 0)), leftFoot));
  assert.ok(near(ballAt("sides", box, at("in", 1, 0)), top));
  assert.ok(near(ballAt("sides", box, at("hold-in", 0.5, 1)), top));
  assert.ok(near(ballAt("sides", box, at("out", 1, 2)), rightFoot));
  assert.ok(near(ballAt("sides", box, at("in", 0, 3)), rightFoot));
  assert.ok(near(ballAt("sides", box, at("out", 1, 5)), leftFoot));
});

test("wave: the peak splits the width as the in-breath and the out-breath split the time", () => {
  for (const [out, share] of [[8, 1 / 3], [4, 1 / 2]]) {
    const box = layout("wave", 390, 700, { phases: HUM(out) });
    const [start, peak, end] = box.points;
    assert.ok(Math.abs((peak.x - start.x) / (end.x - start.x) - share) < 1e-6, `out ${out}`);
    assert.ok(peak.y < start.y && Math.abs(start.y - end.y) < 1e-6);
    assert.ok(near(ballAt("wave", box, at("in", 0, 0)), start));
    assert.ok(near(ballAt("wave", box, at("in", 1, 0)), peak));
    assert.ok(near(ballAt("wave", box, at("out", 1, 1)), end));
  }
});

test("beats: one pulse per pump along the line, the ball on the pump that is due, then up and down", () => {
  const box = layout("beats", 390, 700, { phases: FIRE });
  assert.equal(box.pulses.length, 15);
  assert.ok(box.pulses.every((p, k) => k === 0 || p.x > box.pulses[k - 1].x));
  assert.ok(near(ballAt("beats", box, at("pump", 0.3, 0, 4)), box.pulses[4]));
  assert.ok(near(ballAt("beats", box, at("in", 1, 1)), box.points[1]));
  assert.ok(near(ballAt("beats", box, at("out", 1, 2)), box.points[2]));
});

test("the new pictures fit in the small boxes of the start screen", () => {
  const all = { square: BOX, sides: NADI, wave: HUM(6), beats: FIRE };
  for (const [shape, phases] of Object.entries(all)) {
    for (const [width, height] of [[150, 200], [96, 128], [390, 700]]) {
      const box = layout(shape, width, height, { words: false, phases });
      for (const p of [...box.points, ...(box.pulses || [])]) {
        assert.ok(p.x >= 0 && p.x <= width && p.y >= 0 && p.y <= height, `${shape} ${width}×${height}`);
      }
    }
  }
});

test("with reduce motion, the ball on the new pictures stays at the start of its phase", () => {
  const box = layout("square", 390, 700, { phases: BOX });
  assert.ok(near(ballAt("square", box, at("out", 0.8, 2), { reduceMotion: true }), box.points[2]));
});
