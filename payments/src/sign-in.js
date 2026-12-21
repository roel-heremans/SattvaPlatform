// Checks a Firebase ID token, as described in "Verify ID tokens using a third-party JWT library".
import { RSA, decode } from "./encoding.js";
import { Refusal } from "./refusal.js";

const KEYS = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const KEEP_KEYS = 60 * 60 * 1000;

/** Returns whoIs(authorization header) -> { uid, email }, with the address confirmed and in lowercase. */
export function createTokenCheck({ project, fetch, now }) {
  let keys = null;
  let fetchedAt = 0;

  async function keyNamed(kid) {
    const age = now() - fetchedAt;
    // An unknown key can be a new one, but asking again for every made-up name would help an attacker.
    if (!keys || age > KEEP_KEYS || (!keys.some((key) => key.kid === kid) && age > 60000)) {
      const answer = await fetch(KEYS);
      if (!answer.ok) throw new Error(`Google's keys: ${answer.status}`);
      ({ keys } = await answer.json());
      fetchedAt = now();
    }
    const key = keys.find((one) => one.kid === kid);
    if (!key) throw new Refusal(401, "sign-in-again");
    return crypto.subtle.importKey("jwk", key, RSA, false, ["verify"]);
  }

  function read(token) {
    try {
      const [head, claims, signature, more] = token.split(".");
      if (more !== undefined) throw new Error("too many parts");
      const json = (part) => JSON.parse(new TextDecoder().decode(decode(part)));
      return { header: json(head), claims: json(claims), signature: decode(signature), signed: `${head}.${claims}` };
    } catch {
      throw new Refusal(401, "sign-in-again");
    }
  }

  return async function whoIs(authorization) {
    const { header, claims, signature, signed } = read((authorization ?? "").replace(/^Bearer /, ""));
    const seconds = now() / 1000;
    const good = header.alg === "RS256"
      && claims.aud === project
      && claims.iss === `https://securetoken.google.com/${project}`
      && claims.exp > seconds
      && claims.iat <= seconds + 60 // clocks differ a little
      && typeof claims.sub === "string" && claims.sub !== "";
    if (!good) throw new Refusal(401, "sign-in-again");
    const key = await keyNamed(header.kid);
    if (!await crypto.subtle.verify(RSA, key, signature, new TextEncoder().encode(signed))) {
      throw new Refusal(401, "sign-in-again");
    }
    if (claims.email_verified !== true || typeof claims.email !== "string") throw new Refusal(403, "unconfirmed");
    return { uid: claims.sub, email: claims.email.toLowerCase() };
  };
}
