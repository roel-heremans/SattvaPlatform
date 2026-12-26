// The Breathe page: choose a practice and a version, then breathe along with the ball and the handpan.
// The pieces are in assets/js/breath/. Browser tests: tests/e2e/breathe.test.js
import { siteRootPath } from "./account-logic.js";
import { NOTE_FILES, createSound, loadNotes, startAudio } from "./breath/handpan.js";
import { inAppBrowser, isMember, returnChoice, unlockAddress } from "./breath/members.js";
import { draw, layout } from "./breath/shapes.js";
import { buildTimeline, createClock, phasesOfRound, sayDuration, sessionSeconds, stateAt } from "./breath/timeline.js";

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
// One radio group for all practices: its value is "<practice id>/<gentle or full>".
const choice = () => form.elements.choice.value.split("/");
const chosenPractice = () => practiceById(choice()[0]);
const chosenVersion = () => choice()[1];

// The rounds: they start at the chosen version's own, stay between 1 and its safe most, and Begin says how long
// the session will take. Not remembered: each visit starts with the standard rounds.
const roundsField = $("breathe-rounds");
const chosenVersionData = () => chosenPractice().versions[chosenVersion()];
const withinRounds = (value) => {
  const version = chosenVersionData();
  const whole = Math.round(Number(value));
  return Number.isFinite(whole) && whole >= 1 ? Math.min(whole, version.max_rounds) : version.rounds;
};
const chosenRounds = () => withinRounds(roundsField.value);
function showLength() {
  const seconds = sessionSeconds(chosenVersionData(), chosenRounds());
  $("breathe-begin").textContent = words.begin_for.replace("{}", sayDuration(seconds, words));
}
function setRounds(value) {
  roundsField.max = String(chosenVersionData().max_rounds);
  roundsField.value = String(withinRounds(value));
  showLength();
}
roundsField.addEventListener("input", showLength);
roundsField.addEventListener("change", () => setRounds(roundsField.value));
$("breathe-fewer").addEventListener("click", () => setRounds(Math.max(1, chosenRounds() - 1)));
$("breathe-more").addEventListener("click", () => setRounds(chosenRounds() + 1));

/**
 * Each box shows, on its left, the picture its practice will show: drawn by the session's own draw(), in the
 * version chosen in that box (Gentle when the choice is in another box), a moment into the breath.
 */
function drawPreviews() {
  const ratio = window.devicePixelRatio || 1;
  for (const practice of data.practices) {
    const box = form.querySelector(`[data-practice="${practice.id}"]`);
    const canvas = box && box.querySelector("canvas.breathe-preview");
    if (!canvas || !canvas.getContext) continue;
    const picked = box.querySelector("input:checked");
    const version = practice.versions[picked ? picked.value.split("/")[1] : "gentle"];
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) continue;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(ctx, {
      width, height, shape: practice.shape, box: layout(practice.shape, width, height, { words: false, phases: version.phases }), state: stateAt(buildTimeline(version), previewMoment(practice, version)),
      phases: version.phases, labels: words.side_labels,
    });
  }
}

/**
 * A moment that shows the practice well: on the triangle and the square well into the hold, on the stair at the
 * fifth sip, on the beats at the fifth pump, otherwise well up the first in-breath.
 */
function previewMoment(practice, version) {
  const kind = { triangle: "hold-in", square: "hold-in", beats: "pump" }[practice.shape] || "in";
  const share = { "hold-in": 0.6, pump: 4.5 / ((version.phases.find((p) => p.kind === "pump") || {}).steps || 15) }[kind] || 0.65;
  let start = 0;
  for (const phase of version.phases) {
    if (phase.kind === kind) return start + phase.seconds * share;
    start += phase.seconds;
  }
  return version.phases[0].seconds * 0.6; // a triangle without a hold: up the first side
}

// The first practice starts in the version this device chose for it before.
const first = data.practices[0];
const firstChoice = () => `${first.id}/${store.get(versionKey(first.id)) === "full" ? "full" : "gentle"}`;
form.elements.choice.value = firstChoice();

// Rounds and Begin sit in the chosen box, so nobody has to scroll to the end of the list to begin. When they
// move to another box, the page keeps the chosen version where it was on the screen.
function placeGo() {
  const box = form.querySelector(`[data-practice="${chosenPractice().id}"]`);
  const go = $("breathe-go");
  if (!box || go.parentElement === box) return;
  const picked = form.querySelector('input[name="choice"]:checked');
  const before = picked.getBoundingClientRect().top;
  box.appendChild(go);
  const moved = picked.getBoundingClientRect().top - before;
  if (moved) window.scrollBy(0, moved);
}
placeGo();

function choiceChanged() {
  placeGo();
  store.set(versionKey(chosenPractice().id), chosenVersion());
  setRounds(chosenVersionData().rounds);
  askFirst();
  drawPreviews();
}

// A practice that asks first (Breath of Fire): its line says who it is not for, and Begin waits until
// "None of these apply to me" is ticked. Asked every time: the tick is never remembered.
const confirmBox = $("breathe-confirm");
function askFirst() {
  const practice = chosenPractice();
  const asks = Boolean(practice.confirm);
  $("breathe-confirm-box").hidden = !asks;
  confirmBox.checked = false;
  if (asks) {
    $("breathe-confirm-line").textContent = chosenVersionData().safety_line ?? practice.safety_line;
    $("breathe-confirm-text").textContent = practice.confirm;
  }
  $("breathe-begin").disabled = asks;
}
confirmBox.addEventListener("change", () => { $("breathe-begin").disabled = !confirmBox.checked; });
for (const input of form.elements.choice) input.addEventListener("change", choiceChanged);
if (store.get(SAFETY_SEEN) === "1") $("breathe-safety-note").hidden = true;
setRounds(chosenVersionData().rounds);
drawPreviews();
if (document.fonts) document.fonts.ready.then(drawPreviews); // the labels in the site's font

// Roel's handpan notes: fetched quietly once the start screen is drawn, decoded in the first session (sound
// needs the tap on Begin) and kept for the next. Until a note is there, its made-up tone plays instead.
const NOTES_AT = new URL("../audio/handpan/", import.meta.url);
let noteBytes = null;
function fetchNotes() {
  if (!noteBytes) {
    noteBytes = {};
    for (const file of Object.values(NOTE_FILES)) {
      const bytes = fetch(new URL(file, NOTES_AT)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))));
      bytes.catch(() => {}); // a missing note is not an error: its made-up tone plays
      noteBytes[file] = bytes;
    }
  }
  return noteBytes;
}
let handpanNotes = null; // Map of note → recording, filled in as the notes are decoded
function notesFor(audio) {
  if (!handpanNotes) {
    handpanNotes = new Map();
    const filled = handpanNotes;
    loadNotes(audio, (file) => fetchNotes()[file].then((bytes) => bytes.slice(0)))
      .then((loaded) => loaded.forEach((note, name) => filled.set(name, note)));
  }
  return handpanNotes;
}
setTimeout(fetchNotes, 800);

// The members' practices. Locked until we know that a member is here: Firebase is loaded only on a device where
// someone is signed in (the flag firebase.js keeps for the header), and only once the start screen is drawn.
// A change of who is here waits while a session runs, and reaches the start screen when it ends.
const root = siteRootPath(document.body.dataset.root, location.href);
for (const link of form.querySelectorAll("[data-members] a.breathe-unlock")) {
  link.href = unlockAddress(root, link.closest("[data-practice]").dataset.practice);
}
$("breathe-unlock-link").href = unlockAddress(root, "");
// In Instagram's or Facebook's own browser: no sign-up links that would fail there, but a way to open Breathe in
// the phone's browser.
const inApp = inAppBrowser(navigator.userAgent);
if (inApp) form.classList.add("breathe-in-app-browser");
const address = location.origin + location.pathname;
for (const button of document.querySelectorAll(".breathe-copy")) {
  button.addEventListener("click", async () => {
    const place = button.parentElement;
    const said = place.querySelector(".breathe-copied");
    try {
      await navigator.clipboard.writeText(address);
      said.textContent = words.copied;
    } catch {
      const field = place.querySelector(".breathe-address");
      field.value = address;
      field.hidden = false;
      field.select();
      said.textContent = words.copy_by_hand;
    }
  });
}
let membersOpen = false;
let waiting = null; // the answer that came during a session
let returnApplied = false;
function showMembers(open) {
  membersOpen = open;
  for (const box of form.querySelectorAll("[data-members]")) {
    box.classList.toggle("breathe-locked", !open);
    for (const input of box.querySelectorAll('input[name="choice"]')) input.disabled = !open;
  }
  const heading = form.querySelector(".breathe-members-heading");
  if (heading) heading.textContent = open ? heading.dataset.open : heading.dataset.locked;
  $("breathe-unlock-line").hidden = open || inApp;
  $("breathe-in-app").hidden = open || !inApp;
  $("breathe-in-app-end").hidden = open || !inApp;
  if (open && !returnApplied) {
    returnApplied = true;
    const back = returnChoice(location.hash, data.practices);
    if (back) {
      form.elements.choice.value = back;
      choiceChanged();
      form.querySelector(`[data-practice="${back.split("/")[0]}"]`).scrollIntoView({ block: "center" });
    }
  }
  if (!open && !chosenPractice().free) {
    form.elements.choice.value = firstChoice();
    choiceChanged();
  }
}
function setMembers(open) {
  if (session) waiting = open;
  else if (open !== membersOpen) showMembers(open);
}
const signedInHere = () => store.get("signedIn") === "yes";
let firebase = null;
let listening = false;
let asking = 0;
async function decide(user) {
  const turn = ++asking;
  const open = await isMember({ user, getMember: firebase.getMember });
  if (turn === asking) setMembers(open);
}
async function checkMembers() {
  if (!signedInHere()) {
    asking += 1;
    setMembers(false);
    return;
  }
  try {
    firebase = firebase || await import("./firebase.js");
    if (!firebase.isConfigured()) return;
    if (!listening) {
      listening = true;
      firebase.onUser(decide, () => {}); // can't reach Firebase: they stay as they are
      return;
    }
    const { user } = await firebase.signedInUser();
    await decide(user ? await firebase.refreshUser() : null); // a confirmation made elsewhere counts
  } catch {
    // offline, or blocked: they stay as they are
  }
}
$("breathe-unlock-line").hidden = inApp;
$("breathe-in-app").hidden = !inApp;
$("breathe-in-app-end").hidden = !inApp;
requestAnimationFrame(() => setTimeout(checkMembers, 0));
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkMembers(); });
window.addEventListener("storage", (event) => { if (event.key === "signedIn" || event.key === null) checkMembers(); });

// The session.
const canvas = $("breathe-canvas");
const context2d = canvas.getContext("2d");
let session = null;
let muted = false; // kept for the next session too: Roel may play live
const QUIET_AFTER_BEGIN = 400; // ms in which a tap on the session is the second half of the tap on Begin

// The screen stays on while someone breathes along (where the browser can), and may sleep when paused.
const screen = {
  lock: null,
  async keepOn() {
    if (!navigator.wakeLock || this.lock) return;
    try { this.lock = await navigator.wakeLock.request("screen"); } catch { this.lock = null; }
  },
  letGo() {
    if (this.lock) this.lock.release().catch(() => {});
    this.lock = null;
  },
};

function showSound() {
  const button = $("breathe-sound");
  button.textContent = muted ? button.dataset.off : button.dataset.on;
  button.setAttribute("aria-pressed", String(muted));
}

const seconds = () => performance.now() / 1000;

function begin(practice, versionName, rounds) {
  const version = { ...practice.versions[versionName], rounds };
  const timeline = buildTimeline(version);
  // The picture's clock is the page's own: a sound that the browser holds back must never stop the picture.
  const clock = createClock(seconds);
  const audio = startAudio(); // inside the tap, or browsers keep it silent
  const sound = audio ? createSound({ audio, timeline, shape: practice.shape, elapsed: () => clock.elapsed(), muted, notes: notesFor(audio) }) : null;
  session = { practice, version, round: 1, phases: version.phases, timeline, audio, sound, clock, frame: 0, said: "", box: null, done: false, began: performance.now() };
  showSound();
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
  screen.keepOn();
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
  session.box = layout(session.practice.shape, width, height, { phases: session.phases });
  session.size = { width, height };
}

function step() {
  if (!session || session.done) return;
  const elapsed = session.clock.elapsed();
  const state = stateAt(session.timeline, elapsed);
  if (!state.done && state.round !== session.round) {
    // a round whose phases are longer (the lengthening breath) has its own picture
    session.round = state.round;
    const phases = phasesOfRound(session.version, state.round);
    if (phases.some((p, i) => p.seconds !== session.phases[i].seconds)) {
      session.phases = phases;
      fitCanvas();
    }
  }
  if (session.sound && session.clock.running) session.sound.tick(elapsed);
  draw(context2d, {
    ...session.size, shape: session.practice.shape, state, reduceMotion, box: session.box,
    phases: session.phases, labels: words.side_labels,
  });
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
  screen.letGo();
  $("breathe-surface").hidden = true;
  $("breathe-controls").hidden = false;
  $("breathe-go-on").focus();
}

function goOn() {
  if (!session || session.clock.running) return;
  session.clock.resume();
  if (session.sound) session.sound.goOn(); // inside the tap: iPhones may have stopped the sound meanwhile
  screen.keepOn();
  $("breathe-controls").hidden = true;
  $("breathe-surface").hidden = false;
  $("breathe-surface").focus();
  session.frame = requestAnimationFrame(step);
}

function close() {
  if (!session) return;
  cancelAnimationFrame(session.frame);
  screen.letGo();
  if (session.audio && session.audio.close) session.audio.close().catch(() => {});
  session = null;
}

function finish() {
  const audio = session.audio;
  session.done = true;
  cancelAnimationFrame(session.frame);
  session.clock.pause();
  screen.letGo();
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
  askFirst();
  if (waiting !== null) {
    const open = waiting;
    waiting = null;
    if (open !== membersOpen) showMembers(open);
  }
  drawPreviews();
  $("breathe-start").querySelector("h1").focus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (chosenPractice().confirm && !confirmBox.checked) return;
  begin(chosenPractice(), chosenVersion(), chosenRounds());
});
$("breathe-surface").addEventListener("click", () => {
  if (session && performance.now() - session.began < QUIET_AFTER_BEGIN) return;
  pause();
});
$("breathe-go-on").addEventListener("click", goOn);
$("breathe-stop").addEventListener("click", backToStart);
$("breathe-again").addEventListener("click", backToStart);
$("breathe-sound").addEventListener("click", () => {
  muted = !muted;
  if (session && session.sound) session.sound.setMuted(muted);
  showSound();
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
  if (!$("breathe-start").hidden) drawPreviews();
  if (!session || session.done) return;
  fitCanvas();
  if (!session.clock.running) step();
});
