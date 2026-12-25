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
  assert.equal(await tab.run(() => document.querySelector('input[name="version"]:checked').value), "gentle");
  assert.ok(await tab.visible("#breathe-safety-note"));
  await tab.press("Begin");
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
  await tab.page.check('input[name="version"][value="full"]');
  await tab.press("Begin");
  await shows(tab, "Breathe in", 4);
  await later(tab, 4.2);
  await shows(tab, "Hold", 7);
  await tab.go("breathe/");
  await tab.heading("Breathe");
  assert.equal(await tab.run(() => document.querySelector('input[name="version"]:checked').value), "full");
  assert.equal(await tab.visible("#breathe-safety-note"), false);
});

scenario("breathe: 7 Candle Breath sips in seven steps", async (tab) => {
  await open(tab);
  await tab.page.check('input[name="practice"][value="viloma"]');
  await tab.press("Begin");
  await shows(tab, "Sip in", 7);
  await later(tab, 3.5);
  await shows(tab, "Sip in", 4);
  await later(tab, 4);
  await shows(tab, "Breathe out", 8);
  await tab.picture("breathe-stair");
});

scenario("breathe: a hidden page pauses, and going on carries on from where it was", async (tab) => {
  await open(tab);
  await tab.press("Begin");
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
  await tab.press("Begin");
  await shows(tab, "Breathe in", 4);
  await later(tab, 4.2);
  await shows(tab, "Hold", 2);
});

scenario("breathe: blocked storage changes nothing but the remembering", async (tab) => {
  await open(tab, () => {
    Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new Error("blocked"); } });
  });
  assert.equal(await tab.run(() => document.querySelector('input[name="version"]:checked').value), "gentle");
  await tab.press("Begin");
  await shows(tab, "Breathe in", 4);
});

scenario("breathe: the end leads on to Blissbody and Madeira", async (tab) => {
  await open(tab);
  await tab.press("Begin");
  await later(tab, 4 * 12 + 1);
  await until(() => tab.visible("#breathe-end"), "the end");
  assert.match(await tab.text("#breathe-end"), /Well done/);
  assert.equal(await tab.run(() => document.getElementById("breathe-word").textContent), ""); // nothing left behind it
  const links = await tab.run(() => [...document.querySelectorAll("#breathe-end a")].map((a) => a.textContent.trim()));
  assert.deepEqual(links, ["Practise with Nina at home", "Breathe with us on Madeira", "Make a free account"]);
  await tab.picture("breathe-end");
});
