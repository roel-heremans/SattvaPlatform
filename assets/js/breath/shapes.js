// Breathe: the shapes the ball travels along, and drawing them. layout/ballAt/litCandles are pure.
// Tests: npm test (draw() is looked at in the browser tests' pictures).

const GOLD = "#D9A84E";
const CANDLES = 7;

/** Where the shape sits in a width × height box, with a margin of 8% of the shorter side. */
export function layout(shape, width, height) {
  const margin = 0.08 * Math.min(width, height);
  const top = margin + height * 0.06;
  const room = { width: width - 2 * margin, height: height * 0.56 - margin }; // the word and number sit below
  if (shape === "triangle") {
    const side = Math.min(room.width, room.height / 0.866);
    const cx = width / 2;
    const topLeft = { x: cx - side / 2, y: top };
    const topRight = { x: cx + side / 2, y: top };
    const bottom = { x: cx, y: top + side * 0.866 };
    return { width, height, points: [bottom, topLeft, topRight] };
  }
  const span = Math.min(room.width, room.height * 1.8);
  const left = (width - span) / 2;
  const rise = Math.min(room.height, span * 0.5);
  const bottomY = top + rise;
  const stepWidth = (span * 0.7) / CANDLES;
  const steps = [];
  for (let k = 0; k < CANDLES; k += 1) {
    const x1 = left + k * stepWidth;
    steps.push({ x1, x2: x1 + stepWidth, y: bottomY - ((k + 1) * rise) / (CANDLES + 1) });
  }
  const end = { x: left + span, y: bottomY };
  const start = { x: left, y: bottomY };
  return { width, height, points: [start, end], steps, start, end, stepWidth };
}

const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** The ball's place. With reduceMotion it stays at the start of its phase (or of its sip). */
export function ballAt(shape, box, state, { reduceMotion = false } = {}) {
  const progress = reduceMotion ? 0 : state.progress;
  if (shape === "triangle") {
    const [bottom, topLeft, topRight] = box.points;
    if (state.kind === "in") return between(bottom, topLeft, progress);
    if (state.kind === "hold-in") return between(topLeft, topRight, progress);
    if (state.kind === "out") return between(topRight, bottom, progress);
    return { ...bottom };
  }
  const last = box.steps[box.steps.length - 1];
  const peak = { x: last.x2, y: last.y };
  if (state.kind === "in") {
    const k = state.step ?? 0;
    const step = box.steps[Math.min(k, box.steps.length - 1)];
    const within = reduceMotion ? 0 : Math.min(1, Math.max(0, state.progress * box.steps.length - k));
    return { x: step.x1 + within * (step.x2 - step.x1), y: step.y };
  }
  if (state.kind === "hold-in") return peak;
  if (state.kind === "out") return between(peak, box.end, progress);
  return { ...box.end };
}

/** How many of the seven candles burn. */
export function litCandles(state) {
  if (state.done) return 0;
  if (state.kind === "in") return (state.step ?? 0) + 1;
  if (state.kind === "hold-in") return CANDLES;
  if (state.kind === "out") return Math.max(0, Math.ceil(CANDLES * (1 - state.progress) - 1e-9));
  return 0;
}

// A few stars, always in the same places (fractions of the box).
const STARS = Array.from({ length: 60 }, (_, i) => ({
  x: ((i * 7919) % 1000) / 1000, y: ((i * 104729) % 1000) / 1000, r: 0.4 + ((i * 31) % 10) / 10,
}));

/** Draws the night, the shape, the travelled part in gold, the candles and the glowing ball. No words. */
export function draw(ctx, { width, height, shape, state, reduceMotion = false, box = layout(shape, width, height) }) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#0E1F2A");
  sky.addColorStop(1, "#1C3A3A");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (const star of STARS) {
    ctx.beginPath();
    ctx.arc(star.x * width, star.y * height, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  const line = Math.max(2, Math.min(width, height) / 160);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = line;
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  const outline = outlineOf(shape, box);
  stroke(ctx, outline);
  const ball = ballAt(shape, box, state, { reduceMotion });
  if (!state.done) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = line * 1.6;
    stroke(ctx, travelled(shape, box, state, ball));
  }
  if (shape === "stair") drawCandles(ctx, box, litCandles(state), line);
  const radius = Math.max(8, Math.min(width, height) / 40);
  const glow = ctx.createRadialGradient(ball.x, ball.y, 0, ball.x, ball.y, radius * 3);
  glow.addColorStop(0, "rgba(255,236,190,0.95)");
  glow.addColorStop(0.35, "rgba(217,168,78,0.55)");
  glow.addColorStop(1, "rgba(217,168,78,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, radius * 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#FFF4DA";
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function outlineOf(shape, box) {
  if (shape === "triangle") {
    const [bottom, topLeft, topRight] = box.points;
    return [bottom, topLeft, topRight, bottom];
  }
  const points = [box.start];
  for (const step of box.steps) points.push({ x: step.x1, y: step.y }, { x: step.x2, y: step.y });
  points.push(box.end);
  return points;
}

/** The part of the outline the ball has already travelled in this round. */
function travelled(shape, box, state, ball) {
  const outline = outlineOf(shape, box);
  if (shape === "triangle") {
    const upTo = { in: 1, "hold-in": 2, out: 3 }[state.kind];
    return upTo ? [...outline.slice(0, upTo), ball] : outline;
  }
  if (state.kind === "in") return [...outline.slice(0, 2 * (state.step ?? 0) + 2), ball];
  if (state.kind === "hold-in") return outline.slice(0, outline.length - 1);
  if (state.kind === "out") return [...outline.slice(0, outline.length - 1), ball];
  return outline;
}

function stroke(ctx, points) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
}

function drawCandles(ctx, box, lit, line) {
  const w = box.stepWidth * 0.28;
  box.steps.forEach((step, k) => {
    const cx = (step.x1 + step.x2) / 2;
    const h = box.stepWidth * 0.55;
    ctx.fillStyle = k < lit ? "#F3E6CC" : "rgba(243,230,204,0.25)";
    ctx.fillRect(cx - w / 2, step.y - h - line, w, h);
    if (k < lit) {
      const flame = ctx.createRadialGradient(cx, step.y - h - w, 0, cx, step.y - h - w, w * 2.2);
      flame.addColorStop(0, "rgba(255,220,140,1)");
      flame.addColorStop(1, "rgba(255,180,80,0)");
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.arc(cx, step.y - h - w, w * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
