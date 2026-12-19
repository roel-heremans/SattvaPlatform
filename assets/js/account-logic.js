// Account rules that need neither a browser nor Firebase. Tests: npm test

// Version of the sentence next to the contact permission box ("permission" in src/content.py).
// Change this whenever that sentence changes.
export const WORDING_VERSION = "2026-12";

// --- Addresses within the site ---

/** Path of the site root, from the page's data-root (a relative URL such as "../"). */
export function siteRootPath(dataRoot, pageUrl) {
  return new URL(dataRoot, pageUrl).pathname;
}

/** The path to go back to after signing in; the site root unless `raw` is a page of this site. */
export function safeReturnPath(raw, siteRoot, origin) {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.includes("\\")) return siteRoot;
  let url;
  try {
    url = new URL(raw, origin);
  } catch {
    return siteRoot;
  }
  const inside = url.origin === origin && url.pathname.startsWith(siteRoot)
    && !url.pathname.startsWith("//"); // a browser reads "//name" as another site
  const signInPage = /^sign-in(\/|$)/.test(url.pathname.slice(siteRoot.length));
  return inside && !signInPage ? url.pathname + url.search + url.hash : siteRoot;
}

/** Address of the sign-in page that brings people back to `returnPath`. */
export function signInPath(siteRoot, returnPath) {
  return `${siteRoot}sign-in/?return=${encodeURIComponent(returnPath)}`;
}

// --- Member records (shape checked by firestore.rules) ---

/** A new member record. `now` is the database's own time marker. */
export function memberRecord({ name, email, contactOk, now }) {
  return {
    name: name.trim(), email, contactOk,
    contactOkAt: now, wordingVersion: WORDING_VERSION, createdAt: now,
  };
}

/** Only the fields that change. The date and wording move with the permission, and only then. */
export function memberUpdate(before, { name, contactOk, now }) {
  const changes = {};
  if (name.trim() !== before.name) changes.name = name.trim();
  if (contactOk !== before.contactOk) {
    Object.assign(changes, { contactOk, contactOkAt: now, wordingVersion: WORDING_VERSION });
  }
  return changes;
}

// --- Messages ---

const WRONG_DETAILS = "That email address and password don't match. Please check both and try again.";
const MESSAGES = new Map(Object.entries({
  "auth/wrong-password": WRONG_DETAILS,
  "auth/user-not-found": WRONG_DETAILS,
  "auth/invalid-credential": WRONG_DETAILS,
  "auth/popup-blocked": "Your browser blocked the Google window. Please allow pop-up windows for this site, then try again.",
  "auth/popup-closed-by-user": "The Google window was closed before you finished. Please try again.",
  "auth/network-request-failed": "We can't connect right now. Please check your internet connection and try again.",
  "auth/too-many-requests": "There have been too many tries in a short time. Please wait a few minutes, then try again.",
  "auth/email-already-in-use": "There is already an account with this email address. Please sign in instead.",
  "auth/weak-password": "Please choose a longer password, with at least 8 characters.",
  "auth/invalid-email": "That email address doesn't look right. Please check it and try again.",
  "auth/user-mismatch": "That is a different account. Please use the same account you are signed in with here.",
  "auth/user-disabled": "This account has been switched off. Please write to us if you think that is a mistake.",
}));

/** A sentence for the person. The code itself is never shown. */
export function friendlyAuthError(code) {
  return MESSAGES.get(code)
    ?? "Something went wrong. Please check your internet connection and try again.";
}

// --- Deleting an account ---

export class DeletionError extends Error {
  constructor(step, cause) {
    super(`account deletion stopped at ${step}`, { cause });
    this.step = step;
    this.code = cause?.code;
  }
}

/**
 * The member record goes first, because afterwards the person is no longer signed in to delete it.
 * Stops at the first failure with a DeletionError. Safe to run again.
 */
export async function deleteAccount(service) {
  for (const step of ["reauthenticate", "deleteMember", "deleteUser"]) {
    try {
      await service[step]();
    } catch (error) {
      throw new DeletionError(step, error);
    }
  }
}

/** What to tell the person when deleteAccount fails. */
export function deletionMessage({ step, code }) {
  if (step === "reauthenticate") return `${friendlyAuthError(code)} Nothing has been deleted.`;
  if (step === "deleteMember") {
    return "We couldn't confirm that your details were deleted, and your sign-in account has not been "
      + "deleted. Please check your internet connection and try again.";
  }
  return "Your details have been deleted, but we couldn't confirm that your sign-in account was. "
    + "Please try again to finish.";
}
