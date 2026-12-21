// The payment service, a Cloudflare Worker. It makes a PayPal order at our own price, checks that it was paid,
// and then notes in the database that the course belongs to this person. Tests: npm test
//   POST /order   { program }  -> { orderId }
//   POST /capture { orderId }  -> { status: "bought" | "pending", program }
// Both need "Authorization: Bearer <Firebase ID token>". Errors are { error: <name> }.
import prices from "../prices.json" with { type: "json" };
import { createDatabase } from "./database.js";
import { createPayPal } from "./paypal.js";
import { createTokenCheck } from "./sign-in.js";
import { Refusal } from "./refusal.js";

// The same pattern as in firestore.rules. Another address could pay but would never get access.
const EMAIL = /^[a-z0-9.!#$%&'*+=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function createService({ env, fetch, now = Date.now }) {
  const whoIs = createTokenCheck({ project: env.FIREBASE_PROJECT, fetch, now });
  const paypal = createPayPal({ env, fetch });
  const database = createDatabase({ env, fetch, now });
  const allowed = env.ALLOWED_ORIGINS.split(",").map((origin) => origin.trim());

  const priceOf = (program) => {
    if (typeof program !== "string" || !Object.hasOwn(prices, program)) throw new Refusal(400, "unknown-program");
    return prices[program];
  };

  async function order(person, { program }) {
    const price = priceOf(program);
    if (!EMAIL.test(person.email)) throw new Refusal(400, "unusual-address");
    if (await database.hasBought(program, person.email)) throw new Refusal(409, "already-bought");
    return { orderId: await paypal.createOrder({ ...price, customId: `${program}|${person.uid}` }) };
  }

  async function capture(person, { orderId }) {
    if (typeof orderId !== "string" || !/^[A-Z0-9]{5,36}$/.test(orderId)) throw new Refusal(400, "unknown-order");
    // Everything is checked before any money is taken, and again on what was taken.
    const [program, uid] = paypal.customId(await paypal.getOrder(orderId)).split("|");
    if (uid !== person.uid) throw new Refusal(403, "someone-elses-order");
    const price = priceOf(program);
    if (!EMAIL.test(person.email)) throw new Refusal(400, "unusual-address");
    const payment = await paypal.capture(orderId, price);
    if (payment.status === "PENDING") return { status: "pending", program };
    if (payment.status !== "COMPLETED") throw new Refusal(402, "not-paid");
    await database.addBuyer({ program, email: person.email, orderId });
    return { status: "bought", program };
  }

  const actions = { "/order": order, "/capture": capture };

  return async function handle(request) {
    const origin = request.headers.get("origin");
    const headers = { "content-type": "application/json", "cache-control": "no-store", vary: "origin" };
    const answer = (status, body) => new Response(body && JSON.stringify(body), { status, headers });
    if (!allowed.includes(origin)) return answer(403, { error: "unknown-site" });
    headers["access-control-allow-origin"] = origin;
    if (request.method === "OPTIONS") {
      headers["access-control-allow-headers"] = "authorization, content-type";
      headers["access-control-allow-methods"] = "POST";
      headers["access-control-max-age"] = "86400";
      return answer(204);
    }
    const { pathname } = new URL(request.url);
    if (!Object.hasOwn(actions, pathname)) return answer(404, { error: "unknown-address" });
    if (request.method !== "POST") return answer(405, { error: "only-post" });
    try {
      const person = await whoIs(request.headers.get("authorization"));
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") throw new Refusal(400, "bad-request");
      return answer(200, await actions[pathname](person, body));
    } catch (error) {
      if (error instanceof Refusal) return answer(error.status, { error: error.name });
      // Without details about people: this ends up in Cloudflare's log.
      console.error(`${pathname}: ${error.message}`);
      return answer(502, { error: "try-again" });
    }
  };
}

let service; // kept between requests, so that keys and access tokens are fetched only now and then
export default {
  fetch(request, env) {
    service ??= createService({ env, fetch: (...args) => fetch(...args) });
    return service(request);
  },
};
