// Buying a course. PayPal and the payment service are played by the test; the accounts and the database are real
// emulators, so whether someone may watch is decided by firestore.rules.
import assert from "node:assert/strict";
import { invite, makeAccount, put, read } from "./helpers/emulators.js";
import { FAKE_VIDEO, adminAs, enterAs, signInAddress, signInAs, signOut } from "./helpers/flows.js";
import { checkLayout } from "./helpers/layout.js";
import { scenario } from "./helpers/scenario.js";
import { ROOT, course } from "./helpers/site-server.js";

const PAYPAL = /www\.paypal\.com/;
const SERVICE = /127\.0\.0\.1:8787/;
const buyer = (email) => `buyers/${course.program}_${email}`;
const giveCourse = (email, source = "paypal") => put(buyer(email), {
  program: { stringValue: course.program }, email: { stringValue: email }, source: { stringValue: source },
  orderId: { stringValue: "ORDER1" }, addedAt: { timestampValue: "2026-12-01T00:00:00Z" },
});
const saveVideo = () => put(course.video, { program: { stringValue: course.program }, youtubeId: { stringValue: FAKE_VIDEO } });

// One button that behaves like PayPal's: it makes the order, and then the person approves or leaves.
const BUTTONS = `globalThis.paypal = { Buttons: (o) => ({ render: async (where) => {
  const button = Object.assign(document.createElement("button"), { type: "button", id: "fake-paypal", textContent: "PayPal" });
  button.onclick = async () => {
    const go = await o.onClick({}, { resolve: () => true, reject: () => false });
    if (!go) return;
    try {
      const orderID = await o.createOrder();
      if (globalThis.leavePayPal) o.onCancel({ orderID }); else await o.onApprove({ orderID });
    } catch (error) { o.onError(error); }
  };
  document.querySelector(where).append(button);
} }) };`;

/** Plays PayPal and the service. `answers` maps "/order" and "/capture" to functions that return [status, body]. */
function playPayPal(tab, answers) {
  tab.answer(PAYPAL, () => ({ contentType: "text/javascript", body: BUTTONS }));
  tab.answer(SERVICE, async (request) => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type" };
    if (request.method() === "OPTIONS") return { status: 204, headers };
    assert.match(request.headers().authorization, /^Bearer .+\..+\./);
    const [status, body] = await answers[new URL(request.url()).pathname](request.postDataJSON());
    return { status, headers, contentType: "application/json", body: JSON.stringify(body) };
  });
}
const newOrder = () => [200, { orderId: "ORDER1" }];

async function toPayPal(tab) {
  await tab.view("buy");
  await tab.click("#buy-consent");
  await tab.click("#pay-button");
  await tab.waitFor("#fake-paypal");
}

scenario("buy: from a visitor to a buyer who watches", async (tab) => {
  const email = "Bea@example.com".toLowerCase();
  await saveVideo();
  await tab.go(course.page);
  await tab.view("signed-out");
  assert.deepEqual(tab.asked(PAYPAL), []);
  assert.equal(await tab.run(() => new URL(document.querySelector("#buy [data-sign-in]").href).searchParams.get("return")), ROOT + course.page);
  await checkLayout(tab, "course-signed-out");

  await enterAs(tab, email, course.session);
  await tab.view("not-bought");
  await tab.waitFor(".session-steps");
  await checkLayout(tab, "course-not-bought");
  await tab.click('[data-view="not-bought"] a.btn');
  await tab.view("buy");
  await checkLayout(tab, "course-buy");

  playPayPal(tab, {
    "/order": (body) => { assert.deepEqual(body, { program: course.program }); return newOrder(); },
    "/capture": async (body) => {
      assert.deepEqual(body, { orderId: "ORDER1" });
      await giveCourse(email);
      return [200, { status: "bought", program: course.program }];
    },
  });
  await tab.click("#pay-button");
  await tab.message("#buy-message", /tick the box/);
  assert.equal(await tab.focused(), "buy-consent");
  assert.deepEqual(tab.asked(PAYPAL), [], "PayPal was loaded without consent");
  await toPayPal(tab);
  await tab.click("#fake-paypal");
  await tab.view("bought");
  await checkLayout(tab, "course-bought");

  await tab.go(course.page);
  await tab.view("bought");
  await tab.click('[data-view="bought"] a.btn');
  await tab.at(course.session);
  await tab.view("allowed");
  await tab.click("#play-button");
  await tab.view("player");
  const shape = await tab.run(() => { const { width, height } = document.querySelector("#player iframe").getBoundingClientRect(); return width / height; });
  assert.ok(Math.abs(shape - 16 / 9) < 0.02, `shape ${shape}`);
  // A time in the steps plays the video from there, also while it is already playing.
  const seek = await tab.run(() => document.querySelectorAll("button.seek")[1].dataset.seek);
  await tab.click("button.seek >> nth=1");
  await tab.waitFor(`#player iframe[src*="start=${seek}"]`);
}, { limit: 120000 });

scenario("buy: leaving PayPal, a refused card and a service that is away cost nothing", async (tab) => {
  let order = newOrder;
  await enterAs(tab, "bea@example.com", course.page);
  playPayPal(tab, { "/order": () => order(), "/capture": () => [402, { error: "declined" }] });
  await toPayPal(tab);
  await tab.run(() => { globalThis.leavePayPal = true; });
  await tab.click("#fake-paypal");
  await tab.message("#buy-message", /without paying/);
  order = () => [502, { error: "try-again" }];
  await tab.click("#fake-paypal");
  await tab.message("#buy-message", /Nothing was paid/);
  order = newOrder;
  await tab.click("#buy-consent");
  await tab.click("#fake-paypal");
  await tab.message("#buy-message", /tick the box/);
  await tab.click("#buy-consent");
  await tab.run(() => { globalThis.leavePayPal = false; });
  await tab.click("#fake-paypal");
  await tab.message("#buy-message", /nothing was paid/);
  await tab.view("buy");
  assert.equal(await tab.visible("#pay-button"), true, "can start again");
  assert.equal(await read(buyer("bea@example.com")), null);
});

scenario("buy: a payment whose answer got lost is found again, also after closing the page", async (tab) => {
  let answer = () => [502, { error: "try-again" }];
  await enterAs(tab, "bea@example.com", course.page);
  playPayPal(tab, { "/order": newOrder, "/capture": () => answer() });
  await toPayPal(tab);
  await tab.click("#fake-paypal");
  await tab.view("unsure");
  assert.match(await tab.text("#buy"), /Please don't pay again/);
  assert.equal(await tab.visible("#pay-button"), false);
  await checkLayout(tab, "course-unsure");
  answer = () => [200, { status: "pending", program: course.program }];
  await tab.click("#unsure-button");
  await tab.view("pending");
  answer = async () => { await giveCourse("bea@example.com"); return [200, { status: "bought" }]; };
  await tab.go(course.page);
  await tab.view("bought");
});

scenario("buy: an order isn't used for the next person on the same device", async (tab) => {
  await enterAs(tab, "bea@example.com", course.page);
  playPayPal(tab, { "/order": newOrder, "/capture": () => [502, { error: "try-again" }] });
  await toPayPal(tab);
  await tab.click("#fake-paypal");
  await tab.view("unsure");
  await signOut(tab);
  const before = tab.asked(SERVICE).length;
  await enterAs(tab, "carl@example.com", course.page);
  await tab.view("buy");
  assert.equal(tab.asked(SERVICE).length, before);
});

scenario("buy: an invitation, or opening it in the console, doesn't give a paid course", async (tab) => {
  await saveVideo();
  await invite("ines@example.com");
  await put(`programs/${course.program}`, { access: { stringValue: "open" } });
  await enterAs(tab, "ines@example.com", course.session);
  await tab.view("not-bought");
  assert.ok(!(await tab.html()).includes(FAKE_VIDEO));
});

scenario("buy: unfinished and unconfirmed accounts are sent to finish first", async (tab) => {
  await makeAccount("new@example.com", { finished: false });
  await tab.go(signInAddress(course.page));
  await tab.type("#sign-in-email", "new@example.com");
  await tab.type("#sign-in-password", "longenough1");
  await tab.click("#sign-in-form button");
  await tab.heading("Finish your account");
  await tab.go(course.page);
  await tab.view("unfinished");
});

scenario("admin: gives a course to someone and takes it away", async (tab) => {
  await saveVideo();
  await makeAccount("old@example.com");
  await giveCourse("payer@example.com");
  await adminAs(tab, "boss@example.com");
  assert.equal(await tab.count("#buyer-list li"), 1);
  assert.match(await tab.text("#buyer-list"), /payer@example\.com[\s\S]*Paid with PayPal on 1 December 2026, order ORDER1/);
  assert.equal(await tab.count(`#access-list :text("${course.program}")`), 0, "a course can't be opened to everyone");
  await tab.type("#buyer-email", "Old@Example.com");
  await tab.click("#buyer-form [type=submit]");
  await tab.message("#buyer-form .message", /old@example\.com now has access/);
  assert.equal((await read(buyer("old@example.com"))).source.stringValue, "admin");
  await checkLayout(tab, "admin-buyers");
  await tab.type("#buyer-email", "payer@example.com");
  await tab.click("#buyer-form [type=submit]");
  await tab.message("#buyer-form .message", /already has access/);
  assert.equal((await read(buyer("payer@example.com"))).source.stringValue, "paypal", "the order is kept");

  await signOut(tab);
  await signInAs(tab, "old@example.com", course.session);
  await tab.view("allowed");
  await signOut(tab);
  await signInAs(tab, "boss@example.com", "admin/");
  await tab.view("tools");
  await tab.press("Remove access", '#buyer-list li:has-text("old@example.com")');
  await tab.press("Yes, remove", '#buyer-list li:has-text("old@example.com")');
  await tab.message("#buyer-message", /no longer has access/);
  assert.equal(await read(buyer("old@example.com")), null);
}, { limit: 90000 });
