// The Breathe page: choose a practice and a version, then breathe along with the ball and the handpan.
// The pieces are in assets/js/breath/. Browser tests: tests/e2e/breathe.test.js
import { createScheduler, createVoice, startAudio } from "./breath/handpan.js";
import { draw, layout } from "./breath/shapes.js";
import { buildTimeline, createClock, stateAt } from "./breath/timeline.js";

const $ = (id) => document.getElementById(id);
const data = JSON.parse($("breathe-data").textContent);
const words = data.text;
const form = $("breathe-form");
const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// The device remembers the chosen version per practice and that the safety note was read. When storage is
// blocked (private browsing), everything simply starts from the beginning.
const store = {
  get(key) { try { return window.localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { window.localStorage.setItem(key, value); } catch { /* not kept */ } },
};
const versionKey = (id) => `sattva.breathe.version.${id}`;
const SAFETY_SEEN = "sattva.breathe.safety-seen";

const practiceById = (id) => data.practices.find((p) => p.id === id);
const chosenPractice = () => practiceById(form.elements.practice.value);
const chosenVersion = () => form.elements.version.value;

/** Shows the chosen practice's versions and safety line, and the version this device chose before. */
function showChoice({ remembered = true } = {}) {
  const practice = chosenPractice();
  if (remembered) {
    const kept = store.get(versionKey(practice.id));
    form.elements.version.value = kept === "full" ? "full" : "gentle";
  }
  for (const label of document.querySelectorAll("[data-version-label]")) {
    label.textContent = `(${practice.versions[label.dataset.versionLabel].label})`;
  }
  $("breathe-safety-line").textContent = practice.safety_line;
}

for (const input of form.elements.practice) input.addEventListener("change", () => showChoice());
for (const input of form.elements.version) {
  input.addEventListener("change", () => store.set(versionKey(chosenPractice().id), chosenVersion()));
}
if (store.get(SAFETY_SEEN) === "1") $("breathe-safety-note").hidden = true;
showChoice();

// The session.
const canvas = $("breathe-canvas");
const context2d = canvas.getContext("2d");
let session = null;

const seconds = () => performance.now() / 1000;

function begin(practice, versionName) {
  const version = practice.versions[versionName];
  const timeline = buildTimeline(version);
  const audio = startAudio(); // inside the tap, or browsers keep it silent
  const voice = audio ? createVoice(audio) : null;
  let muted = false;
  const scheduler = voice ? createScheduler({
    voice: { play: (...note) => { if (!muted) voice.play(...note); } },
    timeline, shape: practice.shape, startAt: audio.currentTime + 0.05,
  }) : null;
  // The picture's clock is the page's own: a sound that the browser holds back must never stop the picture.
  const clock = createClock(seconds);
  session = {
    practice, timeline, audio, scheduler, clock, frame: 0, said: "", box: null,
    toggleSound() { muted = !muted; return muted; },
  };
  store.set(SAFETY_SEEN, "1");
  $("breathe-safety-note").hidden = true;
  $("breathe-start").hidden = true;
  $("breathe-end").hidden = true;
  $("breathe-controls").hidden = true;
  $("breathe-surface").hidden = false;
  $("breathe-session").hidden = false;
  document.body.classList.add("breathe-open");
  fitCanvas();
  clock.start();
  $("breathe-surface").focus();
  session.frame = requestAnimationFrame(step);
}

function fitCanvas() {
  if (!session) return;
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context2d.setTransform(ratio, 0, 0, ratio, 0, 0);
  session.box = layout(session.practice.shape, width, height);
  session.size = { width, height };
}

function step() {
  if (!session) return;
  const elapsed = session.clock.elapsed();
  const state = stateAt(session.timeline, elapsed);
  if (session.scheduler && session.clock.running) session.scheduler.tick(elapsed);
  draw(context2d, { ...session.size, shape: session.practice.shape, state, reduceMotion, box: session.box });
  if (state.done) {
    finish();
    return;
  }
  $("breathe-word").textContent = state.word;
  $("breathe-count").textContent = String(state.count);
  $("breathe-round").textContent = words.round.replace("{}", state.round).replace("{}", state.rounds);
  const say = `${state.word}.${state.phase === 0 ? ` ${$("breathe-round").textContent}.` : ""}`;
  const key = `${state.round}-${state.phase}`;
  if (key !== session.said) {
    session.said = key;
    $("breathe-say").textContent = say; // once per phase, for screen readers
  }
  if (session.clock.running) session.frame = requestAnimationFrame(step);
}

function pause() {
  if (!session || !session.clock.running) return;
  session.clock.pause();
  cancelAnimationFrame(session.frame);
  $("breathe-surface").hidden = true;
  $("breathe-controls").hidden = false;
  $("breathe-go-on").focus();
}

function goOn() {
  if (!session || session.clock.running) return;
  session.clock.resume();
  if (session.scheduler) session.scheduler.skipTo(session.clock.elapsed(), session.audio.currentTime + 0.05);
  $("breathe-controls").hidden = true;
  $("breathe-surface").hidden = false;
  $("breathe-surface").focus();
  session.frame = requestAnimationFrame(step);
}

function close() {
  if (!session) return;
  cancelAnimationFrame(session.frame);
  if (session.audio && session.audio.close) session.audio.close().catch(() => {});
  session = null;
}

function finish() {
  const audio = session.audio;
  cancelAnimationFrame(session.frame);
  session.clock.pause();
  // Let the last note ring out before the sound stops.
  if (audio && audio.close) setTimeout(() => audio.close().catch(() => {}), 7000);
  session.audio = null;
  for (const id of ["breathe-word", "breathe-count", "breathe-round"]) $(id).textContent = "";
  $("breathe-surface").hidden = true;
  $("breathe-end").hidden = false;
  $("breathe-end").querySelector("h2").focus();
}

function backToStart() {
  close();
  $("breathe-session").hidden = true;
  document.body.classList.remove("breathe-open");
  $("breathe-start").hidden = false;
  showChoice();
  $("breathe-start").querySelector("h1").focus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  begin(chosenPractice(), chosenVersion());
});
$("breathe-surface").addEventListener("click", pause);
$("breathe-go-on").addEventListener("click", goOn);
$("breathe-stop").addEventListener("click", backToStart);
$("breathe-again").addEventListener("click", backToStart);
$("breathe-sound").addEventListener("click", (event) => {
  if (!session) return;
  const muted = session.toggleSound();
  event.currentTarget.textContent = muted ? event.currentTarget.dataset.off : event.currentTarget.dataset.on;
});
document.addEventListener("keydown", (event) => {
  if (!session || !session.clock.running) return;
  if (event.key === "Escape" || (event.key === " " && document.activeElement === $("breathe-surface"))) {
    event.preventDefault();
    pause();
  }
});
// A phone that sleeps, or another tab: pause, and go on only after a tap.
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
window.addEventListener("resize", () => {
  fitCanvas();
  if (session && !session.clock.running) step();
});
