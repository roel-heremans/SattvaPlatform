// Buying a course, without the page, Firebase or PayPal. Tests: npm test
import { isDenied } from "./access.js";
import { connectionError } from "./account-logic.js";

/**
 * Returns { state }: "signed-out", "unconfirmed", "unfinished", "bought", "buy", "soon" (it can't be bought here
 * yet) or "error" (then with `error`). Never throws. getMember(uid) returns their record or null.
 */
export async function resolvePurchase({ user, getMember, hasCourse, canPay }) {
  if (!user) return { state: canPay ? "signed-out" : "soon" };
  if (!user.emailVerified) return { state: "unconfirmed" };
  try {
    if (!await getMember(user.uid)) return { state: "unfinished" };
    let bought;
    try {
      bought = await hasCourse(user.email);
    } catch (error) {
      if (!isDenied(error)) throw error;
      // The rules read the sign-in token, which can be out of date: ask once more with a new one.
      await user.getIdToken(true);
      bought = await hasCourse(user.email);
    }
    if (bought) return { state: "bought" };
    return { state: canPay ? "buy" : "soon" };
  } catch (error) {
    return { state: "error", error };
  }
}

const TIME_LIMIT = 30000; // PayPal can take a while

/**
 * Asks the payment service. Returns its answer, or fails with `reason`: the service's own name for the problem,
 * or none if we can't tell what happened.
 */
export async function askService(address, token, body, { fetch = globalThis.fetch, limit = TIME_LIMIT } = {}) {
  const stop = new AbortController(); // AbortSignal.timeout() is missing in Safari 15
  const timer = setTimeout(() => stop.abort(), limit);
  try {
    const answer = await fetch(address, {
      method: "POST", signal: stop.signal, body: JSON.stringify(body),
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    });
    const data = await answer.json();
    if (answer.ok) return data;
    throw Object.assign(new Error(`payment service: ${data.error}`), { reason: data.error });
  } catch (error) {
    if (error.reason) throw error;
    throw connectionError(error);
  } finally {
    clearTimeout(timer);
  }
}

const NOT_PAID = {
  "declined": "PayPal couldn't use this way of paying, so nothing was paid. Please try again, or choose another one.",
  "not-paid": "This payment wasn't completed. You can try again.",
  "unknown-order": "PayPal doesn't know this payment, so nothing was paid. You can try again.",
};

/** Whether we know that this order won't lead to a course, so that the person can safely start again. */
export const isOver = (error) => Object.keys(NOT_PAID).includes(error.reason);

/** What to tell the person. */
export function buyError(error) {
  return NOT_PAID[error.reason] ?? {
    "sign-in-again": "Please sign out, sign in again and then try once more. Nothing was paid.",
    "unconfirmed": "Please confirm your email address first. Nothing was paid.",
    "unusual-address": "We can't sell to this email address automatically. Please write to us. Nothing was paid.",
  }[error.reason] ?? "We can't connect to the payment service right now. Nothing was paid. Please try again in a moment.";
}

export const CANCELLED = "You left PayPal without paying. You can try again whenever you like.";
export const CONSENT = "Please tick the box first, so that we can open the course for you right after payment.";

/** Address of PayPal's code for its buttons. */
export function paypalAddress(clientId) {
  return `https://www.paypal.com/sdk/js?${new URLSearchParams({
    "client-id": clientId, currency: "EUR", intent: "capture", components: "buttons", locale: "en_US",
  })}`;
}

/**
 * Remembers an order that someone approved until we know how it ended, so that a lost connection or a closed page
 * can't leave them without their course. Per person, because a device can be shared. Storage can be switched off.
 */
export function orderMemory(storage, program, uid) {
  const key = `order ${program} ${uid}`;
  const quietly = (work) => { try { return work(); } catch { return null; } };
  return {
    get: () => quietly(() => storage().getItem(key)),
    keep: (orderId) => quietly(() => storage().setItem(key, orderId)),
    forget: () => quietly(() => storage().removeItem(key)),
  };
}
