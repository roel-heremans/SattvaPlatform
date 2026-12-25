import assert from "node:assert/strict";
import { test } from "node:test";
import { ballAt, layout, litCandles } from "../../assets/js/breath/shapes.js";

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
    assert.ok(ball.x >= step.x1 - 1e-6 && ball.x <= step.x2 + 1e-6, `sip ${k}`);
    assert.ok(Math.abs(ball.y - step.y) < 1e-6, `sip ${k}`);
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
