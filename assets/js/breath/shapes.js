// Breathe: the shapes the ball travels along, and drawing them. layout/ballAt/litCandles are pure.
// Tests: npm test (draw() is looked at in the browser tests' pictures).

const GOLD = "#D9A84E";
const CANDLES = 7;

/**
 * Where the shape sits in a width × height box, with a margin of 8% of the shorter side. With words (the
 * session) the word and number sit below the shape; without (the small pictures on the start screen) the
 * shape has the whole box, and smaller side marks.
 */
export function layout(shape, width, height, { words = true, phases } = {}) {
  const shorter = Math.min(width, height);
  const markSize = words ? Math.max(14, shorter / 24) : Math.max(8, shorter / 14);
  const margin = 0.08 * shorter;
  let top = words ? margin + height * 0.06 : shape === "triangle" ? markSize * 3.2 : margin;
  const room = words
    ? { width: width - 2 * margin, height: height * 0.56 - margin } // the word and number sit below
    : { width: width - 2 * margin, height: height - top - margin };
  if (shape === "triangle") {
    const side = Math.min(room.width, room.height / 0.866);
    // without words the triangle, with the hold's label above it, sits in the middle of the box
    if (!words) top = Math.max(top, (height - side * 0.866 + markSize * 3.2) / 2);
    const cx = width / 2;
    const topLeft = { x: cx - side / 2, y: top };
    const topRight = { x: cx + side / 2, y: top };
    const bottom = { x: cx, y: top + side * 0.866 };
    return { width, height, markSize, points: [bottom, topLeft, topRight] };
  }
  // The stair: seven steps whose edges lean a little to the right, a plateau at the top (the hold, if the
  // version has one), and the slope down to the bottom right.
  const span = Math.min(room.width, room.height * 1.8);
  const left = (width - span) / 2;
  const rise = Math.min(room.height, span * 0.5);
  if (!words) top = Math.max(top, (height - rise) / 2); // in the middle of the box
  const bottomY = top + rise;
  const stepWidth = (span * 0.62) / CANDLES;
  const lean = stepWidth * 0.3;
  const steps = [];
  for (let k = 0; k < CANDLES; k += 1) {
    const x0 = k ? steps[k - 1].x2 : left; // exactly where the last step ended
    steps.push({ x0, x1: x0 + lean, x2: x0 + stepWidth, y: bottomY - ((k + 1) * rise) / (CANDLES + 1) });
  }
  const last = steps[CANDLES - 1];
  const plateau = { x1: last.x2, x2: last.x2 + span * 0.13, y: last.y };
  const end = { x: left + span, y: bottomY };
  const start = { x: left, y: bottomY };
  const hold = !phases || phases.some((p) => p.kind === "hold-in");
  return { width, height, markSize, points: [start, end], steps, plateau, hold, start, end, stepWidth };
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
  const { at, length } = stairPath(box);
  const p = (from, to, t) => length[from] + (length[to] - length[from]) * t;
  const n = box.steps.length;
  const top = 2 * n; // the point where the last sip ends; top + 1 is the plateau's end, top + 2 the bottom
  if (state.kind === "in") {
    const k = Math.min(state.step ?? 0, n - 1);
    const within = reduceMotion ? 0 : Math.min(1, Math.max(0, state.progress * n - k));
    return at(p(2 * k, 2 * k + 2, within));
  }
  if (state.kind === "hold-in") return at(p(top, top + 1, progress));
  if (state.kind === "out") return at(box.hold ? p(top + 1, top + 2, progress) : p(top, top + 2, progress));
  return { ...box.end };
}

/** The stair's outline as a path: `at(distance)` is the point that far along it, `length[i]` how far point i is. */
function stairPath(box) {
  const points = outlineOf("stair", box);
  const length = [0];
  for (let i = 1; i < points.length; i += 1) {
    length.push(length[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  const at = (distance) => {
    for (let i = 1; i < points.length; i += 1) {
      if (distance <= length[i] || i === points.length - 1) {
        const t = length[i] === length[i - 1] ? 0 : Math.min(1, (distance - length[i - 1]) / (length[i] - length[i - 1]));
        return between(points[i - 1], points[i], Math.max(0, t));
      }
    }
    return { ...points[0] };
  };
  return { points, length, at };
}

/** How many of the seven candles burn. */
export function litCandles(state) {
  if (state.done) return 0;
  if (state.kind === "in") return (state.step ?? 0) + 1;
  if (state.kind === "hold-in") return CANDLES;
  if (state.kind === "out") return Math.max(0, Math.ceil(CANDLES * (1 - state.progress) - 1e-9));
  return 0;
}

/**
 * The triangle's side marks: for each phase the count and word ("4 In") just outside its side, and a tick
 * between each second, across the side. labels maps a phase kind to its word; none, or a stair: no marks.
 */
export function triangleMarks(box, phases, labels) {
  if (!labels || box.steps) return [];
  const [bottom, topLeft, topRight] = box.points;
  const sides = { in: [bottom, topLeft], "hold-in": [topLeft, topRight], out: [topRight, bottom] };
  const centre = { x: (bottom.x + topLeft.x + topRight.x) / 3, y: (bottom.y + topLeft.y + topRight.y) / 3 };
  const size = markSize(box);
  return phases.filter((p) => sides[p.kind] && labels[p.kind]).map((phase) => {
    const [a, b] = sides[phase.kind];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    let normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
    const middle = between(a, b, 0.5);
    if (normal.x * (middle.x - centre.x) + normal.y * (middle.y - centre.y) < 0) normal = { x: -normal.x, y: -normal.y };
    const half = size * 0.45;
    const ticks = [];
    for (let k = 1; k < phase.seconds; k += 1) {
      const p = between(a, b, k / phase.seconds);
      ticks.push({ from: { x: p.x - normal.x * half, y: p.y - normal.y * half }, to: { x: p.x + normal.x * half, y: p.y + normal.y * half } });
    }
    const away = size * 2.3; // clear of the glowing ball
    return { text: `${phase.seconds} ${labels[phase.kind]}`, at: { x: middle.x + normal.x * away, y: middle.y + normal.y * away }, ticks };
  });
}

const markSize = (box) => box.markSize ?? Math.max(14, Math.min(box.width, box.height) / 24);

// A few stars, always in the same places (fractions of the box).
const STARS = Array.from({ length: 60 }, (_, i) => ({
  x: ((i * 7919) % 1000) / 1000, y: ((i * 104729) % 1000) / 1000, r: 0.4 + ((i * 31) % 10) / 10,
}));

/** Draws the night, the shape, the travelled part in gold, the candles, the triangle's side marks and the glowing ball. */
export function draw(ctx, { width, height, shape, state, reduceMotion = false, box = layout(shape, width, height), phases = [], labels }) {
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
  const marks = shape === "triangle" ? triangleMarks(box, phases, labels) : [];
  ctx.lineWidth = Math.max(1.5, line * 0.75);
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  for (const mark of marks) for (const tick of mark.ticks) stroke(ctx, [tick.from, tick.to]);
  ctx.fillStyle = "rgba(255,244,218,0.85)";
  ctx.font = `${Math.round(markSize(box))}px Inter, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const mark of marks) ctx.fillText(mark.text, mark.at.x, mark.at.y);
  ctx.lineWidth = line;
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
  points.push({ x: box.plateau.x2, y: box.plateau.y }, box.end);
  return points;
}

/** The part of the outline the ball has already travelled in this round. */
function travelled(shape, box, state, ball) {
  const outline = outlineOf(shape, box);
  if (shape === "triangle") {
    const upTo = { in: 1, "hold-in": 2, out: 3 }[state.kind];
    return upTo ? [...outline.slice(0, upTo), ball] : outline;
  }
  // everything up to the ball: the points before it on the path, then the ball
  const { length, at } = stairPath(box);
  let distance = 0;
  for (let i = 1; i < outline.length; i += 1) {
    const d = Math.hypot(ball.x - outline[i - 1].x, ball.y - outline[i - 1].y);
    const piece = length[i] - length[i - 1];
    const along = Math.hypot(outline[i].x - ball.x, outline[i].y - ball.y);
    if (Math.abs(d + along - piece) < 1e-6) { distance = length[i - 1] + d; break; }
  }
  return [...outline.filter((_, i) => length[i] < distance - 1e-9), at(distance)];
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
