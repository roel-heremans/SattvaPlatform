// Reads and writes "buyers" in Firestore, with a Google service account and so past firestore.rules.
import { RSA, decode, encode } from "./encoding.js";

const SCOPE = "https://www.googleapis.com/auth/datastore";
const TOKEN = "https://oauth2.googleapis.com/token";

export function createDatabase({ env, fetch, now }) {
  const root = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT}/databases/(default)/documents`;
  const address = (program, email) => `${root}/buyers/${encodeURIComponent(`${program}_${email}`)}`;
  let access = null; // { token, until }

  async function token() {
    if (access && access.until > now()) return access.token;
    const account = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT);
    const seconds = Math.floor(now() / 1000);
    const claims = { iss: account.client_email, scope: SCOPE, aud: TOKEN, iat: seconds, exp: seconds + 3600 };
    const signed = `${encode(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${encode(JSON.stringify(claims))}`;
    const pem = account.private_key.replace(/-----[^-]+-----|\s/g, "");
    const key = await crypto.subtle.importKey("pkcs8", decode(pem), RSA, false, ["sign"]);
    const signature = encode(await crypto.subtle.sign(RSA, key, new TextEncoder().encode(signed)));
    const answer = await fetch(TOKEN, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${signed}.${signature}` }).toString(),
    });
    if (!answer.ok) throw new Error(`Google sign-in: ${answer.status}`);
    const { access_token: value, expires_in: life } = await answer.json();
    access = { token: value, until: now() + (life - 60) * 1000 };
    return value;
  }

  async function call(url, options = {}) {
    return fetch(url, { ...options, headers: { authorization: `Bearer ${await token()}`, "content-type": "application/json" } });
  }

  return {
    async hasBought(program, email) {
      const answer = await call(address(program, email));
      if (!answer.ok && answer.status !== 404) throw new Error(`database read: ${answer.status}`);
      return answer.ok;
    },

    /** Repeating it only writes the same again, with a later date. */
    async addBuyer({ program, email, orderId }) {
      const answer = await call(address(program, email), {
        method: "PATCH",
        body: JSON.stringify({ fields: {
          program: { stringValue: program }, email: { stringValue: email }, source: { stringValue: "paypal" },
          orderId: { stringValue: orderId }, addedAt: { timestampValue: new Date(now()).toISOString() },
        } }),
      });
      if (!answer.ok) throw new Error(`database write: ${answer.status}`);
    },
  };
}
