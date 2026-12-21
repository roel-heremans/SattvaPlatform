// The payment service, with PayPal, Google and the database played by this file.
import assert from "node:assert/strict";
import { before, beforeEach, test } from "node:test";
import { createService } from "../../payments/src/worker.js";
import { encode } from "../../payments/src/encoding.js";

const RSA = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
const NOW = Date.parse("2026-12-21T12:00:00Z");
const SITE = "https://site.example";
const PRICE = { currency_code: "EUR", value: "65.00" };

let google; // signs the ID tokens
let stranger;
let account; // the service account
let serviceAccount;
before(async () => {
  [google, stranger, account] = await Promise.all([1, 2, 3].map(() => crypto.subtle.generateKey(RSA, true, ["sign", "verify"])));
  const pem = Buffer.from(await crypto.subtle.exportKey("pkcs8", account.privateKey)).toString("base64").match(/.{1,64}/g).join("\n");
  serviceAccount = JSON.stringify({ client_email: "pay@x.example", private_key: `-----BEGIN PRIVATE KEY-----\n${pem}\n-----END PRIVATE KEY-----\n` });
});

const claims = (changes = {}) => ({
  aud: "proj", iss: "https://securetoken.google.com/proj", sub: "u1", email: "Ann@Example.com", email_verified: true,
  iat: NOW / 1000 - 60, exp: NOW / 1000 + 3000, ...changes,
});
async function token(changes, { key = google, header = {} } = {}) {
  const signed = `${encode(JSON.stringify({ alg: "RS256", kid: "k1", ...header }))}.${encode(JSON.stringify(claims(changes)))}`;
  return `${signed}.${encode(await crypto.subtle.sign(RSA, key.privateKey, new TextEncoder().encode(signed)))}`;
}

let world;
let handle;
beforeEach(() => {
  world = { orders: {}, buyers: {}, captured: [], created: [], captureIssue: null, captureStatus: "COMPLETED", down: null };
  handle = createService({
    now: () => NOW, fetch: play,
    env: {
      FIREBASE_PROJECT: "proj", ALLOWED_ORIGINS: SITE, PAYPAL_API: "https://paypal.example", PAYPAL_CLIENT_ID: "id",
      PAYPAL_SECRET: "secret", GOOGLE_SERVICE_ACCOUNT: serviceAccount,
    },
  });
});

const json = (data, status = 200) => new Response(JSON.stringify(data), { status });
const paid = (order, status) => {
  order.status = "COMPLETED";
  order.purchase_units[0].payments = { captures: [{ status, amount: order.purchase_units[0].amount }] };
};

/** Plays every server that the service talks to. */
async function play(address, { method = "GET", body, headers = {} } = {}) {
  if (world.down?.test(`${method} ${address}`)) return json({}, 503);
  if (address.includes("/jwk/")) return json({ keys: [{ ...await crypto.subtle.exportKey("jwk", google.publicKey), kid: "k1" }] });
  if (address === "https://oauth2.googleapis.com/token") {
    const [head, middle, signature] = new URLSearchParams(body).get("assertion").split(".");
    assert.ok(await crypto.subtle.verify(RSA, account.publicKey, Buffer.from(signature, "base64url"), new TextEncoder().encode(`${head}.${middle}`)));
    return json({ access_token: "G", expires_in: 3600 });
  }
  if (address.startsWith("https://firestore.googleapis.com/")) {
    assert.equal(headers.authorization, "Bearer G");
    const id = decodeURIComponent(address.split("/documents/buyers/")[1]);
    if (method === "PATCH") world.buyers[id] = JSON.parse(body).fields;
    return world.buyers[id] ? json({}) : json({}, 404);
  }
  if (address === "https://paypal.example/v1/oauth2/token") {
    assert.equal(headers.authorization, `Basic ${btoa("id:secret")}`);
    return json({ access_token: "P", expires_in: 3600 });
  }
  assert.equal(headers.authorization, "Bearer P");
  const [, id, action] = address.match(/^https:\/\/paypal\.example\/v2\/checkout\/orders(?:\/(\w+)(?:\/(\w+))?)?$/);
  if (!id) {
    world.created.push(JSON.parse(body));
    return json({ id: "ORDER1" }, 201);
  }
  const order = world.orders[id];
  if (!order) return json({ name: "RESOURCE_NOT_FOUND" }, 404);
  if (action === "capture") {
    if (world.captureIssue) return json({ name: "UNPROCESSABLE_ENTITY", details: [{ issue: world.captureIssue }] }, 422);
    world.captured.push(id);
    paid(order, world.captureStatus);
  }
  return json(order);
}

const approve = (changes = {}) => {
  world.orders.ORDER1 = { status: "APPROVED", purchase_units: [{ custom_id: "blissbody|u1", amount: { ...PRICE }, ...changes }] };
};

async function ask(path, body, { auth, origin = SITE, method = "POST" } = {}) {
  const headers = { authorization: `Bearer ${auth ?? await token()}`, origin };
  const answer = await handle(new Request(`https://pay.example${path}`, { method, headers, body: method === "POST" ? JSON.stringify(body) : undefined }));
  return { status: answer.status, body: await answer.json().catch(() => null), headers: answer.headers };
}
const order = (options, program = "blissbody") => ask("/order", { program }, options);
const capture = (options) => ask("/capture", { orderId: "ORDER1" }, options);
const refused = async (work, status, error) => {
  const answer = await work;
  assert.deepEqual([answer.status, answer.body], [status, { error }]);
};
const nothingHappened = () => assert.deepEqual([world.captured, world.buyers, world.created], [[], {}, []]);

test("an order is made at our own price, for this person", async () => {
  assert.deepEqual((await ask("/order", { program: "blissbody", amount: "0.01" })).body, { orderId: "ORDER1" });
  const [unit] = world.created[0].purchase_units;
  assert.deepEqual(unit.amount, PRICE);
  assert.equal(unit.custom_id, "blissbody|u1");
});

test("a paid order opens the course, for the address in lowercase", async () => {
  approve();
  assert.deepEqual((await capture()).body, { status: "bought", program: "blissbody" });
  assert.deepEqual(Object.keys(world.buyers), ["blissbody_ann@example.com"]);
  assert.deepEqual(world.buyers["blissbody_ann@example.com"], {
    program: { stringValue: "blissbody" }, email: { stringValue: "ann@example.com" }, source: { stringValue: "paypal" },
    orderId: { stringValue: "ORDER1" }, addedAt: { timestampValue: "2026-12-21T12:00:00.000Z" },
  });
});

test("if the database fails after the payment, asking again opens the course without paying twice", async () => {
  approve();
  world.down = /^PATCH/;
  await refused(capture(), 502, "try-again");
  assert.deepEqual(world.captured, ["ORDER1"]);
  world.down = null;
  assert.equal((await capture()).body.status, "bought");
  assert.deepEqual(world.captured, ["ORDER1"]);
});

test("someone who has the course can't pay again", async () => {
  world.buyers["blissbody_ann@example.com"] = {};
  await refused(order(), 409, "already-bought");
  assert.deepEqual(world.created, []);
});

test("an order for another price opens nothing, also one that was already paid", async () => {
  for (const amount of [{ ...PRICE, value: "0.01" }, { ...PRICE, currency_code: "HUF" }, undefined]) {
    approve({ amount });
    await refused(capture(), 409, "wrong-price");
    paid(world.orders.ORDER1, "COMPLETED");
    await refused(capture(), 409, "wrong-price");
  }
  nothingHappened();
});

test("a payment of less than the order opens nothing", async () => {
  approve();
  paid(world.orders.ORDER1, "COMPLETED");
  world.orders.ORDER1.purchase_units[0].payments.captures[0].amount = { ...PRICE, value: "1.00" };
  await refused(capture(), 409, "wrong-price");
  nothingHappened();
});

test("someone else's order opens nothing", async () => {
  for (const custom_id of ["blissbody|u2", "blissbody", undefined]) {
    approve({ custom_id });
    await refused(capture(), 403, "someone-elses-order");
  }
  nothingHappened();
});

test("an order for something we don't sell opens nothing", async () => {
  for (const program of ["other", "constructor", "", null, 1]) await refused(order({}, program), 400, "unknown-program");
  approve({ custom_id: "other|u1" });
  await refused(capture(), 400, "unknown-program");
  nothingHappened();
});

test("what PayPal hasn't paid out opens nothing", async () => {
  approve();
  for (const [issue, error] of [["INSTRUMENT_DECLINED", "declined"], ["ORDER_NOT_APPROVED", "not-paid"]]) {
    world.captureIssue = issue;
    await refused(capture(), 402, error);
  }
  world.captureIssue = "SOMETHING_NEW";
  await refused(capture(), 502, "try-again");
  world.captureIssue = null;
  for (const status of ["REFUNDED", "DECLINED", "PARTIALLY_REFUNDED"]) {
    paid(world.orders.ORDER1, status);
    await refused(capture(), 402, "not-paid");
  }
  paid(world.orders.ORDER1, "PENDING");
  assert.deepEqual((await capture()).body, { status: "pending", program: "blissbody" });
  assert.deepEqual(world.buyers, {});
});

test("an unknown or made-up order number", async () => {
  await refused(capture(), 404, "unknown-order");
  for (const orderId of ["../x", "", null, "a b"]) await refused(ask("/capture", { orderId }), 400, "unknown-order");
});

test("only a real, current sign-in counts", async () => {
  const bad = {
    "signed by someone else": await token({}, { key: stranger }),
    "for another project": await token({ aud: "other" }),
    "from another issuer": await token({ iss: "https://securetoken.google.com/other" }),
    "expired": await token({ exp: NOW / 1000 - 1 }),
    "from the future": await token({ iat: NOW / 1000 + 3600 }),
    "without a person": await token({ sub: "" }),
    "without a signature": `${encode('{"alg":"none"}')}.${encode(JSON.stringify(claims()))}.`,
    "with an unknown key": await token({}, { header: { kid: "k2" } }),
    "nonsense": "abc",
  };
  approve();
  for (const [what, auth] of Object.entries(bad)) {
    for (const work of [order, capture]) {
      const answer = await work({ auth });
      assert.deepEqual([answer.status, answer.body.error], [401, "sign-in-again"], what);
    }
  }
  nothingHappened();
});

test("an unconfirmed address can't buy, nor one that the database rules would never accept", async () => {
  await refused(order({ auth: await token({ email_verified: false }) }), 403, "unconfirmed");
  await refused(order({ auth: await token({ email: undefined }) }), 403, "unconfirmed");
  await refused(order({ auth: await token({ email: "x/y@example.com" }) }), 400, "unusual-address");
  nothingHappened();
});

test("only our own site is answered", async () => {
  const other = await order({ origin: "https://evil.example" });
  assert.equal(other.status, 403);
  assert.equal(other.headers.get("access-control-allow-origin"), null);
  const before = await ask("/order", null, { method: "OPTIONS" });
  assert.equal(before.status, 204);
  assert.equal(before.headers.get("access-control-allow-origin"), SITE);
  assert.match(before.headers.get("access-control-allow-headers"), /authorization/);
  await refused(ask("/other", {}), 404, "unknown-address");
  await refused(ask("/order", null, { method: "GET" }), 405, "only-post");
  nothingHappened();
});
