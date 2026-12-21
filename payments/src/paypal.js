// The three calls to PayPal's Orders API (v2).
import { Refusal } from "./refusal.js";

export function createPayPal({ env, fetch }) {
  let access = null; // { token, until }

  async function token() {
    if (access && access.until > Date.now()) return access.token;
    const answer = await fetch(`${env.PAYPAL_API}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        authorization: `Basic ${btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_SECRET}`)}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    if (!answer.ok) throw new Error(`PayPal sign-in: ${answer.status}`);
    const { access_token: value, expires_in: seconds } = await answer.json();
    access = { token: value, until: Date.now() + (seconds - 60) * 1000 };
    return value;
  }

  async function call(path, { method = "GET", body, requestId } = {}) {
    const headers = { authorization: `Bearer ${await token()}`, "content-type": "application/json", prefer: "return=representation" };
    if (requestId) headers["paypal-request-id"] = requestId;
    const answer = await fetch(`${env.PAYPAL_API}/v2/checkout/orders${path}`, { method, headers, body: body && JSON.stringify(body) });
    const data = await answer.json().catch(() => ({}));
    return { ok: answer.ok, status: answer.status, data, issue: data.details?.[0]?.issue ?? data.name };
  }

  const failed = (what, { status, issue }) => new Error(`PayPal ${what}: ${status} ${issue ?? ""}`);
  const unitOf = (order) => order.purchase_units?.[0] ?? {};
  const matches = (amount, price) => amount?.value === price.amount && amount?.currency_code === price.currency;

  async function getOrder(orderId) {
    const answer = await call(`/${orderId}`);
    if (answer.status === 404) throw new Refusal(404, "unknown-order");
    if (!answer.ok) throw failed("order", answer);
    return answer.data;
  }

  return {
    getOrder,
    customId: (order) => unitOf(order).custom_id ?? "",

    /** Returns the number of the new order. */
    async createOrder({ title, amount, currency, customId }) {
      const answer = await call("", {
        method: "POST",
        body: {
          intent: "CAPTURE",
          purchase_units: [{ description: title, custom_id: customId, amount: { currency_code: currency, value: amount } }],
          payment_source: { paypal: { experience_context: { shipping_preference: "NO_SHIPPING", user_action: "PAY_NOW" } } },
        },
      });
      if (!answer.ok) throw failed("new order", answer);
      return answer.data.id;
    },

    /**
     * Takes the money of an approved order and returns { status } of the payment. Safe to repeat: of an order
     * that was already paid it only returns the status. The price is always compared, also then: anyone can
     * make and pay an order for one cent in our name, because PayPal's client ID is public.
     */
    async capture(orderId, price) {
      let order = await getOrder(orderId);
      if (!matches(unitOf(order).amount, price)) throw new Refusal(409, "wrong-price");
      if (order.status !== "COMPLETED") {
        const answer = await call(`/${orderId}/capture`, { method: "POST", body: {}, requestId: orderId });
        if (answer.ok) order = answer.data;
        else if (answer.issue === "INSTRUMENT_DECLINED") throw new Refusal(402, "declined");
        else if (["ORDER_NOT_APPROVED", "PAYER_ACTION_REQUIRED"].includes(answer.issue)) throw new Refusal(402, "not-paid");
        else if (answer.issue === "ORDER_ALREADY_CAPTURED") order = await getOrder(orderId);
        else throw failed("payment", answer);
      }
      const payment = unitOf(order).payments?.captures?.[0];
      if (!payment) throw new Error("PayPal payment: no capture in the answer");
      if (!matches(payment.amount, price)) throw new Refusal(409, "wrong-price");
      return { status: payment.status };
    },
  };
}
