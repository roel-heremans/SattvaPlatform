import assert from "node:assert/strict";
import { test } from "node:test";

globalThis.document = { querySelector: () => null };
const { act } = await import("../../assets/js/ui.js");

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
