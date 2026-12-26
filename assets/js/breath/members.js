// Breathe: who may breathe the members' practices, and the way to them from sign-up. Pure. Tests: npm test
//
// A member is signed in, has confirmed their email and has a member record (members/{uid}), as on the rest of
// the platform. The lock is in the page only: nothing in the practices is valuable to steal.
import { signInPath } from "../account-logic.js";

/** True for a member. `getMember(uid)` gives the member record or null. Never throws: any doubt is false. */
export async function isMember({ user, getMember }) {
  if (!user || !user.emailVerified) return false;
  try {
    return Boolean(await getMember(user.uid));
  } catch {
    return false;
  }
}

/**
 * The choice to open with when someone comes back from sign-up to "breathe/#<id>": that members' practice in
 * its gentle version. Never a practice that asks first (Breath of Fire), a free one or an unknown one.
 */
export function returnChoice(hash, practices) {
  const id = decodeURIComponent(String(hash || "").replace(/^#/, ""));
  const practice = id && practices.find((p) => p.id === id);
  return practice && !practice.free && !practice.confirm ? `${practice.id}/gentle` : null;
}

/** The sign-up address of a locked box: create an account, then back to Breathe at that box ("" for the top). */
export function unlockAddress(root, id) {
  return `${signInPath(root, `${root}breathe/${id ? `#${id}` : ""}`)}#create`;
}

/**
 * True in Instagram's or Facebook's own browser. Google sign-in often fails there, and a sign-up finished in
 * the phone's own browser (where the confirmation email opens) doesn't reach it: better to open Breathe there.
 */
export function inAppBrowser(userAgent) {
  return /\bInstagram\b|\bFBAN\/|\bFBAV\/|\bFB_IAB\//.test(String(userAgent || ""));
}
