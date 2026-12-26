// The Breathe page: free, no account, gentle first. Time is Playwright's clock, so a minute takes no minute.
import assert from "node:assert/strict";
import { until } from "./helpers/browser.js";
import { scenario } from "./helpers/scenario.js";

const GOOGLE = /google|gstatic|9099|8080/;

async function open(tab, setUp) {
  if (setUp) await tab.page.addInitScript(setUp);
  await tab.page.clock.install();
  await tab.go("breathe/");
  await tab.heading("Breathe");
}

const word = (tab) => tab.text("#breathe-word");
const count = (tab) => tab.text("#breathe-count");
const later = (tab, seconds) => tab.page.clock.runFor(Math.round(seconds * 1000));

async function shows(tab, expectedWord, expectedCount) {
  await until(async () => await word(tab) === expectedWord && await count(tab) === String(expectedCount),
    `"${expectedWord}" with ${expectedCount}`);
}

scenario("breathe: a first visit breathes at once, gently, without an account", async (tab) => {
  await open(tab);
  assert.equal(await tab.run(() => document.querySelector('input[name="choice"]:checked').value), "4-7-8/gentle");
  assert.ok(await tab.visible("#breathe-safety-note"));
  await tab.click("#breathe-begin");
  await shows(tab, "Breathe in", 4);
  await later(tab, 4.2);
  await shows(tab, "Hold", 2);
  await later(tab, 2);
  await shows(tab, "Breathe out", 6);
  assert.deepEqual(tab.asked(GOOGLE), []);
  await tab.picture("breathe-triangle");
});

scenario("breathe: the full version is remembered, and the safety note is shown only once", async (tab) => {
  await open(tab);
  await tab.page.check('input[name="choice"][value="4-7-8/full"]');
  await tab.click("#breathe-begin");
  await shows(tab, "Breathe in", 4);
  await later(tab, 4.2);
  await shows(tab, "Hold", 7);
  await tab.go("breathe/");
  await tab.heading("Breathe");
  assert.equal(await tab.run(() => document.querySelector('input[name="choice"]:checked').value), "4-7-8/full");
  assert.equal(await tab.visible("#breathe-safety-note"), false);
});

scenario("breathe: 7 Candle Breath sips in seven steps", async (tab) => {
  await open(tab);
  await tab.page.check('input[name="choice"][value="viloma/gentle"]');
  await tab.click("#breathe-begin");
  await shows(tab, "Sip in", 7);
  await later(tab, 3.5);
  await shows(tab, "Sip in", 4);
  await later(tab, 4);
  await shows(tab, "Breathe out", 8);
  await tab.picture("breathe-stair");
});

scenario("breathe: one choice on the whole screen; Viloma's full version holds after the sips", async (tab) => {
  await open(tab);
  await tab.page.check('input[name="choice"][value="viloma/full"]');
  assert.deepEqual(await tab.run(() => [...document.querySelectorAll('input[type="radio"]:checked')].map((i) => i.value)),
    ["viloma/full"]);
  await tab.click("#breathe-begin");
  await shows(tab, "Sip in", 7);
  await later(tab, 7.2);
  await shows(tab, "Hold", 3);
});

scenario("breathe: each box shows a picture of what you will see, in the version chosen there", async (tab) => {
  await open(tab);
  const picture = (id) => tab.run((practice) => {
    const canvas = document.querySelector(`[data-practice="${practice}"] canvas.breathe-preview`);
    if (!canvas || canvas.width === 0) return null;
    const blank = document.createElement("canvas");
    blank.width = canvas.width; blank.height = canvas.height;
    return { drawn: canvas.toDataURL() !== blank.toDataURL(), image: canvas.toDataURL() };
  }, id);
  const triangleGentle = await picture("4-7-8");
  const stair = await picture("viloma");
  assert.ok(triangleGentle?.drawn, "the 4-7-8 box has its picture");
  assert.ok(stair?.drawn, "the Viloma box has its picture");
  assert.notEqual(triangleGentle.image, stair.image);
  await tab.page.check('input[name="choice"][value="4-7-8/full"]');
  const triangleFull = await picture("4-7-8");
  assert.notEqual(triangleFull.image, triangleGentle.image, "Full shows its own counts");
  await tab.picture("breathe-start-pictures");
});

scenario("breathe: without an account, the five more practices are shown locked, calmly", async (tab) => {
  await open(tab);
  const locked = await tab.run(() => [...document.querySelectorAll(".breathe-practice.breathe-locked")].map((box) => box.dataset.practice));
  assert.deepEqual(locked, ["box", "nadi-shodhana", "bhramari", "lengthening", "breath-of-fire"]);
  for (const id of locked) {
    assert.ok(await tab.run((practice) => {
      const canvas = document.querySelector(`[data-practice="${practice}"] canvas.breathe-preview`);
      const blank = document.createElement("canvas");
      blank.width = canvas.width; blank.height = canvas.height;
      return canvas.width > 0 && canvas.toDataURL() !== blank.toDataURL();
    }, id), `${id} has its picture`);
  }
  assert.ok(await tab.run(() => document.querySelector('input[value="box/gentle"]').disabled));
  assert.equal(await tab.run(() => document.querySelector('input[name="choice"]:checked').value), "4-7-8/gentle");
  assert.deepEqual(tab.asked(GOOGLE), []);
  await tab.picture("breathe-start-locked");
});

scenario("breathe: Roel's 13 handpan notes are fetched for the session, and nothing waits for them", async (tab) => {
  await open(tab);
  await tab.click("#breathe-begin");
  await shows(tab, "Breathe in", 4); // at once, also before the notes have arrived
  await until(async () => tab.asked(/assets\/audio\/handpan\/[A-G]b?\d\.mp3$/).length === 13, "the 13 notes asked for");
  const notes = tab.asked(/assets\/audio\/handpan\//).map((r) => r.url.split("/").pop()).sort();
  assert.deepEqual(notes, ["A3", "A4", "Bb3", "C4", "C5", "D3", "D4", "D5", "E4", "F3", "F4", "G3", "G4"].map((n) => `${n}.mp3`));
});

scenario("breathe: once the notes are in, the handpan plays Roel's recordings", async (tab) => {
  await open(tab, () => {
    window.strikes = 0;
    const make = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () { window.strikes += 1; return make.call(this); };
  });
  await tab.click("#breathe-begin");
  await tab.page.waitForTimeout(1500); // real time, for the notes to arrive and decode
  for (let s = 0; s < 14 && !(await tab.run(() => window.strikes)); s += 1) await later(tab, 1);
  assert.ok(await tab.run(() => window.strikes) > 0, "a recorded note was played");
});

scenario("breathe: choose the rounds; Begin says how long it takes; the session breathes that many", async (tab) => {
  await open(tab);
  const begin = () => tab.text("#breathe-begin");
  assert.equal(await begin(), "Begin · 48 s"); // 4-7-8 Gentle: 4 rounds of 12 s
  await tab.page.fill("#breathe-rounds", "10");
  await tab.page.locator("#breathe-rounds").dispatchEvent("change");
  assert.equal(await begin(), "Begin · 2 min");
  await tab.page.check('input[name="choice"][value="4-7-8/full"]');
  assert.equal(await tab.page.inputValue("#breathe-rounds"), "4", "another version starts at its own rounds");
  await tab.page.fill("#breathe-rounds", "20");
  await tab.page.locator("#breathe-rounds").dispatchEvent("change");
  assert.equal(await tab.page.inputValue("#breathe-rounds"), "8", "no more than the safe most");
  assert.equal(await begin(), "Begin · 2 min 32 s");
  await tab.click("#breathe-fewer");
  assert.equal(await tab.page.inputValue("#breathe-rounds"), "7");
  await tab.click("#breathe-begin");
  await shows(tab, "Breathe in", 4);
  assert.equal(await tab.text("#breathe-round"), "Round 1 of 7");
});

scenario("breathe: a hidden page pauses, and going on carries on from where it was", async (tab) => {
  await open(tab);
  await tab.click("#breathe-begin");
  await later(tab, 1.5);
  await shows(tab, "Breathe in", 3);
  await tab.run(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  assert.ok(await tab.visible("#breathe-controls"));
  await later(tab, 30);
  await shows(tab, "Breathe in", 3);
  await tab.press("Go on", "#breathe-session");
  await later(tab, 2.7);
  await shows(tab, "Hold", 2);
});

scenario("breathe: without sound it still guides", async (tab) => {
  await open(tab, () => { delete window.AudioContext; delete window.webkitAudioContext; });
  await tab.click("#breathe-begin");
  await shows(tab, "Breathe in", 4);
  await later(tab, 4.2);
  await shows(tab, "Hold", 2);
});

scenario("breathe: blocked storage changes nothing but the remembering", async (tab) => {
  await open(tab, () => {
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new Error("blocked"); } });
  });
  assert.equal(await tab.run(() => document.querySelector('input[name="choice"]:checked').value), "4-7-8/gentle");
  await tab.click("#breathe-begin");
  await shows(tab, "Breathe in", 4);
});

scenario("breathe: the end leads on to Blissbody and Madeira", async (tab) => {
  await open(tab);
  await tab.click("#breathe-begin");
  await later(tab, 4 * 12 + 1);
  await until(() => tab.visible("#breathe-end"), "the end");
  assert.match(await tab.text("#breathe-end"), /Well done/);
  assert.equal(await tab.run(() => document.getElementById("breathe-word").textContent), ""); // nothing left behind it
  const links = await tab.run(() => [...document.querySelectorAll("#breathe-end a")].map((a) => a.textContent.trim()));
  assert.deepEqual(links, ["Practise with Nina at home", "Breathe with us on Madeira", "Make a free account"]);
  await tab.picture("breathe-end");
});

// --- After the review ---

scenario("breathe: sound off stays off in the next session, and the button says so", async (tab) => {
  await open(tab);
  await tab.click("#breathe-begin");
  await later(tab, 1);
  await tab.click("#breathe-surface");
  await tab.press("Sound off", "#breathe-session");
  assert.equal((await tab.text("#breathe-sound")).trim(), "Sound on");
  assert.equal(await tab.run(() => document.getElementById("breathe-sound").getAttribute("aria-pressed")), "true");
  await tab.press("Stop", "#breathe-session");
  await tab.click("#breathe-begin");
  await later(tab, 1);
  await tab.click("#breathe-surface");
  assert.equal((await tab.text("#breathe-sound")).trim(), "Sound on");
});

scenario("breathe: the screen stays on while breathing, and may sleep when paused", async (tab) => {
  await open(tab, () => {
    window.locks = { asked: 0, released: 0 };
    Object.defineProperty(navigator, "wakeLock", { configurable: true, value: {
      request: async () => { window.locks.asked += 1; return { release: async () => { window.locks.released += 1; } }; },
    } });
  });
  await tab.click("#breathe-begin");
  await until(async () => (await tab.run(() => window.locks.asked)) === 1, "the screen kept on");
  await later(tab, 1);
  await tab.click("#breathe-surface");
  await until(async () => (await tab.run(() => window.locks.released)) === 1, "the screen let go when paused");
  await tab.press("Go on", "#breathe-session");
  await until(async () => (await tab.run(() => window.locks.asked)) === 2, "kept on again");
});

scenario("breathe: a quick second tap on Begin doesn't pause at once", async (tab) => {
  await open(tab);
  await tab.click("#breathe-begin");
  await tab.click("#breathe-surface");
  assert.equal(await tab.visible("#breathe-controls"), false);
  await later(tab, 0.6);
  await tab.click("#breathe-surface");
  assert.ok(await tab.visible("#breathe-controls"));
});

scenario("breathe: turning the phone on the end screen leaves the focus where it was", async (tab) => {
  await open(tab);
  await tab.click("#breathe-begin");
  await later(tab, 4 * 12 + 1);
  await until(() => tab.visible("#breathe-end"), "the end");
  await tab.run(() => document.querySelector("#breathe-end a[rel]").focus());
  await tab.run(() => window.dispatchEvent(new Event("resize")));
  await later(tab, 0.2);
  assert.equal(await tab.run(() => document.activeElement.textContent.trim()), "Breathe with us on Madeira");
});
