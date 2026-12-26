// The Breathe page: free, no account, gentle first. Time is Playwright's clock, so a minute takes no minute.
import assert from "node:assert/strict";
import { until } from "./helpers/browser.js";
import { confirmByEmail, makeAccount } from "./helpers/emulators.js";
import { enterAs, fillSignIn, signOut } from "./helpers/flows.js";
import { scenario } from "./helpers/scenario.js";

const GOOGLE = /google|gstatic|9099|8080/;

async function open(tab, setUp, argument) {
  if (setUp) await tab.page.addInitScript(setUp, argument);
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

// --- The members' practices ---
const MEMBERS = ["box", "nadi-shodhana", "bhramari", "lengthening", "breath-of-fire"];
const lockedBoxes = (tab) => tab.run(() => [...document.querySelectorAll(".breathe-practice.breathe-locked")].map((b) => b.dataset.practice));
const chosen = (tab) => tab.run(() => document.querySelector('input[name="choice"]:checked').value);
const opens = (tab) => until(async () => (await lockedBoxes(tab)).length === 0, "the members' practices open");

scenario("breathe: a member breathes them like the free ones", async (tab) => {
  await enterAs(tab, "member@example.com");
  await open(tab);
  await opens(tab);
  assert.equal(await tab.text(".breathe-members-heading"), "More practices");
  await tab.page.check('input[name="choice"][value="box/full"]');
  assert.equal(await tab.text("#breathe-begin"), "Begin · 1 min 36 s");
  await tab.click("#breathe-begin");
  await shows(tab, "Breathe in", 4);
  await later(tab, 4.2);
  await shows(tab, "Hold", 4);
  await later(tab, 4);
  await shows(tab, "Breathe out", 4);
  await later(tab, 4);
  await shows(tab, "Hold", 4);
  await later(tab, 16 * 6);
  await tab.waitFor("#breathe-end");
  assert.ok(!await tab.visible("#breathe-unlock-line"), "members don't see the unlock line");
});

scenario("breathe: signing up from a locked box comes back to Breathe with it chosen", async (tab) => {
  const email = "new@example.com";
  await open(tab);
  await tab.click('[data-practice="nadi-shodhana"] a.breathe-unlock');
  await tab.heading("Create your account");
  await tab.type("#create-email", email);
  await tab.type("#create-password", "longenough1");
  await tab.click("#create-form button");
  await tab.heading("Confirm your email address");
  await confirmByEmail(email);
  await tab.click("#confirmed-button");
  await tab.heading("Finish your account");
  await tab.type("#finish-name", "New");
  await tab.click("#finish-form button");
  await tab.heading("Breathe");
  assert.match(await tab.run(() => location.pathname + location.hash), /\/breathe\/#nadi-shodhana$/);
  await opens(tab);
  assert.equal(await chosen(tab), "nadi-shodhana/gentle");
  assert.equal(await tab.text("#breathe-begin"), "Begin · 1 min 40 s");
});

scenario("breathe: an unconfirmed or unfinished account stays locked", async (tab) => {
  for (const [email, options] of [["unconfirmed@example.com", { confirmed: false }], ["unfinished@example.com", { confirmed: true, finished: false }]]) {
    await makeAccount(email, options);
    await tab.go(`sign-in/`);
    await fillSignIn(tab, email);
    await tab.heading(options.confirmed ? "Finish your account" : "Confirm your email address");
    await open(tab);
    await tab.page.waitForTimeout(1500); // time for the answer
    assert.deepEqual(await lockedBoxes(tab), MEMBERS, email);
    await signOut(tab);
  }
});

scenario("breathe: when Firebase can't be reached, the free practices still breathe", async (tab) => {
  await enterAs(tab, "offline@example.com");
  await tab.page.route(/gstatic\.com|:9099|:8080/, (route) => route.abort("internetdisconnected"));
  await open(tab);
  await tab.click("#breathe-begin");
  await shows(tab, "Breathe in", 4);
  await later(tab, 1);
  await tab.click("#breathe-surface");
  await tab.click("#breathe-stop");
  assert.deepEqual(await lockedBoxes(tab), MEMBERS);
  assert.doesNotMatch(await tab.text("#breathe-start"), /error|problem/i);
});

scenario("breathe: signing out in another tab locks them when this tab is seen again", async (tab, visitor) => {
  await enterAs(tab, "two@example.com");
  await open(tab);
  await opens(tab);
  await tab.page.check('input[name="choice"][value="box/gentle"]');
  const other = await visitor.openTab();
  await signOut(other);
  await tab.page.bringToFront();
  await tab.run(() => document.dispatchEvent(new Event("visibilitychange")));
  await until(async () => (await lockedBoxes(tab)).length === 5, "locked again");
  assert.match(await chosen(tab), /^4-7-8\//);
});

scenario("breathe: a sign-out during a session waits until the session ends", async (tab, visitor) => {
  await enterAs(tab, "during@example.com");
  await open(tab);
  await opens(tab);
  await tab.page.check('input[name="choice"][value="box/gentle"]');
  await tab.click("#breathe-begin");
  await shows(tab, "Breathe in", 4);
  await signOut(await visitor.openTab());
  await tab.page.bringToFront();
  await tab.page.waitForTimeout(1500);
  assert.equal(await tab.visible("#breathe-start"), false);
  await later(tab, 4);
  assert.equal(await word(tab), "Hold", "the session goes on");
  await tab.click("#breathe-surface");
  await tab.click("#breathe-stop");
  await until(async () => (await lockedBoxes(tab)).length === 5, "locked once back");
});

scenario("breathe: the lengthening breath's Begin counts the growth", async (tab) => {
  await enterAs(tab, "grow@example.com");
  await open(tab);
  await opens(tab);
  await tab.page.check('input[name="choice"][value="lengthening/gentle"]');
  assert.equal(await tab.text("#breathe-begin"), "Begin · 27 s");
  await tab.page.fill("#breathe-rounds", "6");
  await tab.page.locator("#breathe-rounds").dispatchEvent("change");
  assert.equal(await tab.text("#breathe-begin"), "Begin · 57 s"); // rounds 4 to 6 stay at 6
});

scenario("breathe: a locked box leads to creating an account, and back to that box", async (tab) => {
  await open(tab);
  const href = await tab.run(() => document.querySelector('[data-practice="box"] a.breathe-unlock').getAttribute("href"));
  assert.match(href, /sign-in\/\?return=%2F.*breathe%2F%23box#create$/);
  assert.deepEqual(tab.asked(GOOGLE), [], "a visitor never signed in asks nothing of Google");
});

scenario("breathe: Breath of Fire says who it is not for, and Begin waits for the tick, every time", async (tab) => {
  await enterAs(tab, "fire@example.com");
  await open(tab);
  await opens(tab);
  assert.equal(await tab.visible("#breathe-confirm-box"), false, "not shown for the other practices");
  await tab.page.check('input[name="choice"][value="breath-of-fire/gentle"]');
  assert.ok(await tab.visible("#breathe-confirm-box"));
  assert.match(await tab.text("#breathe-confirm-line"), /^Not if you have epilepsy/);
  assert.equal(await tab.text("#breathe-confirm-text"), "None of these apply to me");
  assert.ok(await tab.run(() => document.getElementById("breathe-begin").disabled), "Begin waits");
  await tab.page.check("#breathe-confirm");
  assert.ok(!await tab.run(() => document.getElementById("breathe-begin").disabled));
  await tab.click("#breathe-begin");
  await shows(tab, "Out", 15);
  await later(tab, 1);
  await tab.click("#breathe-surface");
  await tab.click("#breathe-stop");
  assert.ok(!await tab.run(() => document.getElementById("breathe-confirm").checked), "asked again next time");
  assert.ok(await tab.run(() => document.getElementById("breathe-begin").disabled));
  await tab.page.check('input[name="choice"][value="breath-of-fire/full"]');
  assert.ok(await tab.run(() => document.getElementById("breathe-begin").disabled), "also after changing the version");
  await tab.page.check('input[name="choice"][value="4-7-8/gentle"]');
  assert.equal(await tab.visible("#breathe-confirm-box"), false);
  assert.ok(!await tab.run(() => document.getElementById("breathe-begin").disabled));
  // only the version chosen is kept, as for every practice; never the tick
  const kept = await tab.run(() => Object.keys(localStorage).filter((key) => /confirm|tick|fire/i.test(key) && !key.startsWith("sattva.breathe.version.")));
  assert.deepEqual(kept, [], "the tick is never remembered");
});

const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 339.0.3.12.91";

scenario("breathe: in Instagram's browser, the locks suggest opening Breathe in the browser to sign up", async (tab) => {
  await open(tab, (agent) => {
    Object.defineProperty(navigator, "userAgent", { get: () => agent });
    window.copiedText = null;
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text) => { window.copiedText = text; } } });
  }, INSTAGRAM);
  assert.ok(await tab.visible("#breathe-in-app"));
  assert.match(await tab.text("#breathe-in-app"), /Open Breathe in your browser to sign up\./);
  assert.equal(await tab.visible('[data-practice="box"] a.breathe-unlock'), false, "no sign-up links that would fail here");
  await tab.click("#breathe-in-app .breathe-copy");
  await until(async () => /Copied\. Paste it in your browser\./.test(await tab.text("#breathe-in-app .breathe-copied")), "copied");
  assert.match(await tab.run(() => window.copiedText), /\/breathe\/$/);
});

scenario("breathe: in the phone's own browser, the locked boxes link to sign-up as usual", async (tab) => {
  await open(tab);
  assert.equal(await tab.visible("#breathe-in-app"), false);
  assert.ok(await tab.visible('[data-practice="box"] a.breathe-unlock'));
});

scenario("breathe: a picture of each members' practice, a moment into its session", async (tab) => {
  await enterAs(tab, "pictures@example.com");
  await tab.page.setViewportSize({ width: 390, height: 844 });
  await open(tab);
  await opens(tab);
  await tab.picture("breathe-start-member");
  for (const [choice, seconds] of [["box/full", 5.5], ["nadi-shodhana/full", 2.5], ["bhramari/full", 7], ["lengthening/full", 6], ["breath-of-fire/gentle", 9]]) {
    await tab.page.check(`input[name="choice"][value="${choice}"]`);
    if (choice.startsWith("breath-of-fire")) await tab.page.check("#breathe-confirm");
    await tab.click("#breathe-begin");
    await later(tab, seconds);
    await tab.page.screenshot({ path: `test-results/e2e/breathe-session-${choice.split("/")[0]}.png` });
    await tab.click("#breathe-surface");
    await tab.click("#breathe-stop");
  }
}, { limit: 120000 });

// --- Begin sits in the chosen box ---
const boxOfBegin = (tab) => tab.run(() => document.getElementById("breathe-begin").closest("[data-practice]")?.dataset.practice ?? null);

scenario("breathe: Begin and the rounds sit in the chosen box, so nobody has to scroll down to begin", async (tab) => {
  await tab.page.setViewportSize({ width: 390, height: 844 });
  await open(tab);
  assert.equal(await boxOfBegin(tab), "4-7-8");
  assert.equal(await tab.run(() => document.getElementById("breathe-rounds").closest("[data-practice]")?.dataset.practice), "4-7-8");
  const bottom = await tab.run(() => [document.getElementById("breathe-begin").getBoundingClientRect().bottom, innerHeight]);
  assert.ok(bottom[0] <= bottom[1], `Begin is on the first screen of a phone (${bottom})`);
  const radio = 'input[name="choice"][value="viloma/full"]';
  await tab.page.locator(radio).scrollIntoViewIfNeeded();
  const before = await tab.run((r) => document.querySelector(r).getBoundingClientRect().top, radio);
  await tab.page.check(radio);
  assert.equal(await boxOfBegin(tab), "viloma");
  const after = await tab.run((r) => document.querySelector(r).getBoundingClientRect().top, radio);
  assert.ok(Math.abs(after - before) < 2, `the chosen version stays where it was (${before} → ${after})`);
  await tab.click("#breathe-begin");
  await shows(tab, "Sip in", 1);
  await later(tab, 1);
  await tab.click("#breathe-surface");
  await tab.click("#breathe-stop");
  assert.equal(await boxOfBegin(tab), "viloma", "back at the start, it is still in the chosen box");
});

scenario("breathe: for a member, Begin follows the choice into the members' boxes, and Breath of Fire's tick is in its own box", async (tab) => {
  await enterAs(tab, "inbox@example.com");
  await open(tab);
  await opens(tab);
  await tab.page.check('input[name="choice"][value="box/gentle"]');
  assert.equal(await boxOfBegin(tab), "box");
  await tab.page.check('input[name="choice"][value="breath-of-fire/full"]');
  assert.equal(await boxOfBegin(tab), "breath-of-fire");
  assert.equal(await tab.run(() => document.getElementById("breathe-confirm").closest("[data-practice]")?.dataset.practice), "breath-of-fire");
});
