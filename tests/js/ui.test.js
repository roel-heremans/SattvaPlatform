import assert from "node:assert/strict";
import { test } from "node:test";

globalThis.document = { querySelector: () => null };
const { act, copyText, setUpRetry, show } = await import("../../assets/js/ui.js");

const area = () => ({ textContent: "", dataset: {}, classList: { toggle() {} } });
const later = () => {
  let finish;
  const promise = new Promise((resolve) => { finish = resolve; });
  return { promise, finish };
};

test("a second press is ignored while the first is still running", async () => {
  const place = area();
  const first = later();
  let second = 0;
  const running = act(place, () => first.promise);
  await act(place, async () => { second += 1; });
  first.finish("Done.");
  await running;
  assert.equal(second, 0);
  assert.equal(place.textContent, "Done.");
});

test("queued tasks all run, one after the other, also after a failure", async (t) => {
  t.mock.method(console, "error", () => {});
  const place = area();
  const first = later();
  const ran = [];
  const all = [
    act(place, async () => { await first.promise; ran.push(1); throw new Error("no"); }),
    act(place, async () => { ran.push(2); }, { queue: true }),
    act(place, async () => { ran.push(3); return "Sent."; }, { queue: true }),
  ];
  first.finish();
  await Promise.all(all);
  assert.deepEqual(ran, [1, 2, 3]);
  assert.equal(place.textContent, "Sent.");
});

/** Presses "Try again" on a page where the site answers with `answer`; errors are thrown. */
async function retry(t, answer) {
  t.mock.method(console, "error", () => {});
  const page = { asked: [], reloads: 0, message: area() };
  const button = {
    addEventListener: (_, press) => { page.press = press; },
    closest: () => (page.left ? {} : null), // the hidden view around it, if there is one
  };
  globalThis.document.getElementById = (id) => ({ "retry-button": button, "problem-message": page.message })[id];
  globalThis.location = { href: "https://site.example.com/a/", reload() { page.reloads += 1; } };
  t.mock.method(globalThis, "fetch", async (url, { method = "GET", cache, signal }) => {
    page.asked.push([url, method, cache]);
    page.signal = signal;
    await page.wait;
    if (answer instanceof Error) throw answer;
    return answer;
  });
  t.after(() => { delete globalThis.location; });
  setUpRetry();
  return page;
}

test("Try again reloads the page once the site answers", async (t) => {
  const page = await retry(t, { ok: true });
  await page.press();
  assert.deepEqual(page.asked, [["https://site.example.com/a/", "GET", "no-store"]]);
  assert.equal(page.reloads, 1);
});

test("Try again keeps the page, with its safety text, while the site can't be reached", async (t) => {
  for (const answer of [new TypeError("Failed to fetch"), { ok: false }]) {
    const page = await retry(t, answer);
    await page.press();
    assert.equal(page.reloads, 0);
    assert.match(page.message.textContent, /can't connect right now/);
    t.mock.restoreAll();
  }
});

test("pressing Try again repeatedly asks only once", async (t) => {
  const page = await retry(t, { ok: true });
  const first = later();
  page.wait = first.promise;
  const running = page.press();
  await page.press();
  first.finish();
  await running;
  assert.equal(page.asked.length, 1);
});

test("Try again works in browsers without AbortSignal.timeout, such as Safari 15", async (t) => {
  const { timeout } = AbortSignal;
  t.after(() => { AbortSignal.timeout = timeout; });
  AbortSignal.timeout = undefined;
  const page = await retry(t, { ok: true });
  await page.press();
  assert.equal(page.reloads, 1);
});

test("Try again gives up after 15 seconds without an answer", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const page = await retry(t, { ok: true });
  page.wait = new Promise((_, fail) => { page.fail = fail; });
  const running = page.press();
  await new Promise((done) => { setImmediate(done); });
  page.signal.addEventListener("abort", () => page.fail(new Error("aborted")));
  t.mock.timers.tick(14999);
  assert.equal(page.signal.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(page.signal.aborted, true);
  await running;
  assert.equal(page.reloads, 0);
  assert.match(page.message.textContent, /can't connect right now/);
});

test("Try again doesn't reload once the page has moved on by itself", async (t) => {
  const page = await retry(t, { ok: true });
  const first = later();
  page.wait = first.promise;
  const running = page.press();
  page.left = true;
  first.finish();
  await running;
  assert.equal(page.reloads, 0);
});

test("\"One moment…\" gives way to a problem after 15 seconds, unless something else is shown by then", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  Object.assign(globalThis.document, { querySelectorAll: () => [], activeElement: null });
  const problems = [];
  await retry(t, { ok: true });
  setUpRetry((error) => problems.push(error.code));
  show("loading");
  t.mock.timers.tick(14000);
  show("loading"); // a newer check has its own 15 seconds
  t.mock.timers.tick(14999);
  assert.deepEqual(problems, []);
  t.mock.timers.tick(1);
  assert.deepEqual(problems, ["auth/network-request-failed"]);
  show("loading");
  show("details");
  t.mock.timers.tick(60000);
  assert.equal(problems.length, 1);
});

/** Runs copyText(ready) in a pretend browser. */
async function copy(t, ready, clipboard, item = class { constructor(data) { this.data = data; } }) {
  const before = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { value: { clipboard }, configurable: true });
  globalThis.ClipboardItem = item;
  t.after(() => {
    delete globalThis.ClipboardItem;
    if (before) Object.defineProperty(globalThis, "navigator", before);
    else delete globalThis.navigator;
  });
  return copyText(ready);
}

test("copying starts before the text is known, as Safari needs, and copies it", async (t) => {
  const text = later();
  let written;
  const clipboard = { write: async ([item]) => { written = item.data["text/plain"]; await written; } };
  const copying = copy(t, text.promise.then(() => "a@example.com"), clipboard);
  assert.ok(written, "write() has to be called at once");
  text.finish();
  assert.equal(await copying, true);
  assert.equal(await (await written).text(), "a@example.com");
});

test("copying falls back to writeText, and says so if nothing works", async (t) => {
  let written;
  const refuse = async () => { throw new Error("no"); };
  assert.equal(await copy(t, Promise.resolve("x"), { writeText: async (text) => { written = text; } }, undefined), true);
  assert.equal(written, "x");
  assert.equal(await copy(t, Promise.resolve("x"), { write: refuse, writeText: refuse }), false);
  assert.equal(await copy(t, Promise.resolve("x"), undefined), false);
  assert.equal(await copy(t, Promise.reject(new Error("no text")), { write: async ([item]) => item.data["text/plain"], writeText: async () => {} }), false);
});
