import assert from "node:assert/strict";
import { test } from "node:test";
import { askService, buyError, isOver, orderMemory, paypalAddress, resolvePurchase } from "../../assets/js/buy-logic.js";

const failure = (code) => Object.assign(new Error("no"), { code });
const person = { uid: "u1", email: "ann@example.com", emailVerified: true };

/** `course` is a list of answers; errors in it are thrown. */
async function resolve({ user = person, member = {}, course = [false], canPay = true } = {}) {
  let tokens = 0;
  const answer = (value) => { if (value instanceof Error) throw value; return value; };
  const result = await resolvePurchase({
    user: user && { ...user, getIdToken: async () => { tokens += 1; } }, canPay,
    getMember: async () => answer(member), hasCourse: async () => answer(course.shift()),
  });
  return { ...result, tokens };
}

test("each step on the way to buying", async () => {
  assert.equal((await resolve({ user: null })).state, "signed-out");
  assert.equal((await resolve({ user: { ...person, emailVerified: false } })).state, "unconfirmed");
  assert.equal((await resolve({ member: null })).state, "unfinished");
  assert.equal((await resolve()).state, "buy");
  assert.equal((await resolve({ course: [true] })).state, "bought");
});

test("without a payment service nobody can buy, but a buyer still has the course", async () => {
  assert.equal((await resolve({ canPay: false })).state, "soon");
  assert.equal((await resolve({ user: null, canPay: false })).state, "soon");
  assert.equal((await resolve({ course: [true], canPay: false })).state, "bought");
});

test("an old token is renewed once; any other failure is an error, never 'buy'", async () => {
  const denied = failure("permission-denied");
  assert.deepEqual(await resolve({ course: [denied, true] }), { state: "bought", tokens: 1 });
  for (const given of [{ course: [denied, denied] }, { course: [failure("x")] }, { member: failure("x") }]) {
    assert.equal((await resolve(given)).state, "error");
  }
});

test("the service gets the token and the question, and its answer comes back", async () => {
  const asked = [];
  const fetch = async (address, options) => {
    asked.push(address, options.method, options.headers.authorization, options.body);
    return new Response('{"orderId":"A1"}');
  };
  assert.deepEqual(await askService("https://pay/order", "TOKEN", { program: "p" }, { fetch }), { orderId: "A1" });
  assert.deepEqual(asked, ["https://pay/order", "POST", "Bearer TOKEN", '{"program":"p"}']);
});

test("a refusal has the service's reason; anything unclear has none", async () => {
  const ask = (fetch, limit) => askService("https://pay/capture", "T", {}, { fetch, limit });
  await assert.rejects(ask(async () => new Response('{"error":"declined"}', { status: 402 })), { reason: "declined" });
  const never = (_, { signal }) => new Promise((_resolve, reject) => { signal.addEventListener("abort", () => reject(new Error("aborted"))); });
  for (const [fetch, limit] of [[async () => { throw new TypeError("offline"); }], [async () => new Response("<html>", { status: 500 })], [never, 20]]) {
    await assert.rejects(ask(fetch, limit), (error) => error.reason === undefined && error.code === "auth/network-request-failed");
  }
});

test("only what surely wasn't paid counts as over", () => {
  for (const reason of ["declined", "not-paid", "unknown-order"]) assert.ok(isOver({ reason }), reason);
  for (const reason of ["try-again", "sign-in-again", "someone-elses-order", "wrong-price", undefined]) assert.ok(!isOver({ reason }), reason);
  assert.match(buyError({ reason: "declined" }), /nothing was paid/i);
  assert.match(buyError(new Error("x")), /can't connect/);
});

test("an order is remembered per person, and blocked storage does no harm", () => {
  const kept = new Map();
  const storage = () => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) });
  const mine = orderMemory(storage, "p", "u1");
  mine.keep("A1");
  assert.equal(mine.get(), "A1");
  assert.equal(orderMemory(storage, "p", "u2").get(), null);
  mine.forget();
  assert.equal(mine.get(), null);
  const blocked = orderMemory(() => { throw new Error("SecurityError"); }, "p", "u1");
  blocked.keep("A1");
  assert.equal(blocked.get(), null);
});

test("PayPal's code is asked for euros and the client ID", () => {
  const url = new URL(paypalAddress("a&b"));
  assert.equal(url.origin + url.pathname, "https://www.paypal.com/sdk/js");
  assert.equal(url.searchParams.get("client-id"), "a&b");
  assert.equal(url.searchParams.get("currency"), "EUR");
});
