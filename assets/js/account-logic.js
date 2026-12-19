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

/**
 * What to save when someone finishes their account. If an earlier save did arrive but its answer
 * got lost, `existing` is that record, and the latest choice still has to be stored.
 */
export function memberToSave(existing, { name, email, contactOk, now }) {
  return existing
    ? { ...memberUpdate(existing, { name, contactOk, now }), email }
    : memberRecord({ name, email, contactOk, now });
}

// --- Messages ---

const CANT_CONNECT = "We can't connect right now. Please check your internet connection and try again.";
const TRY_AGAIN = "Please try again, or write to us.";
const USED_GOOGLE = "If you used Google before, press Continue with Google.";
const USE_EMAIL = "You can also use an email address and a password.";
const WRONG_DETAILS = `That email address and password don't match. Please check both and try again. ${USED_GOOGLE}`;
const WRONG_PASSWORD = "That password isn't right. Please check it and try again.";
const POPUP_BLOCKED = "Your browser blocked the Google window. Please allow pop-up windows for this site, then try again.";
const POPUP_CLOSED = "The Google window was closed before you finished. Please try again.";

const MESSAGES = new Map(Object.entries({
  "auth/wrong-password": WRONG_DETAILS,
  "auth/user-not-found": WRONG_DETAILS,
  "auth/invalid-credential": WRONG_DETAILS,
  "auth/popup-blocked": `${POPUP_BLOCKED} ${USE_EMAIL}`,
  "auth/popup-closed-by-user": `${POPUP_CLOSED} ${USE_EMAIL}`,
  "auth/network-request-failed": CANT_CONNECT,
  "auth/too-many-requests": "There have been too many tries in a short time. Please wait a few minutes, then try again.",
  "auth/email-already-in-use": `There is already an account with this email address. Please sign in instead. ${USED_GOOGLE}`,
  "auth/weak-password": "Please choose a longer password, with at least 8 characters.",
  "auth/invalid-email": "That email address doesn't look right. Please check it and try again.",
  "auth/user-mismatch": "That is a different account. Please use the same account you are signed in with here.",
  "auth/no-current-user": "You are no longer signed in with this account. Please reload this page.",
  "auth/user-disabled": "This account has been switched off. Please write to us if you think that is a mistake.",
}));

// When signing in again to delete an account, the address is known and there is no other way in.
const REAUTHENTICATION_MESSAGES = new Map(Object.entries({
  "auth/wrong-password": WRONG_PASSWORD,
  "auth/user-not-found": WRONG_PASSWORD,
  "auth/invalid-credential": WRONG_PASSWORD,
  "auth/popup-blocked": POPUP_BLOCKED,
  "auth/popup-closed-by-user": POPUP_CLOSED,
}));

/** A sentence for the person. The code itself is never shown. */
export function friendlyAuthError(code) {
  return MESSAGES.get(code) ?? `Something went wrong. ${TRY_AGAIN}`;
}

/** The error for every lost connection, whichever part noticed it. friendlyAuthError() explains it. */
export function connectionError(cause) {
  return Object.assign(new Error("can't connect", { cause }), { code: "auth/network-request-failed" });
}

/** True if Firebase couldn't be reached. Firestore reports that as "unknown", with the browser's words. */
export function isConnectionError(error) {
  switch (error?.code) {
    case "auth/network-request-failed":
    case "auth/timeout":
    case "unavailable":
    case "deadline-exceeded":
      return true;
    case "auth/internal-error": // the script for the Google window didn't load
      return error.customData?.type === "error";
    case "unknown":
      return /failed to fetch|load failed|network|offline/i.test(error.message);
    default:
      return false;
  }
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

/**
 * How far deletion has got over all attempts: the furthest step that was started, or null.
 * "noRecord" means that there was no member record to begin with.
 */
export function deletionProgress(earlier, step) {
  const order = [null, "noRecord", "deleteMember", "deleteUser"];
  return order[Math.max(order.indexOf(earlier), order.indexOf(step))];
}

/** What to tell the person when deleteAccount fails. `earlier` is the progress before this attempt. */
export function deletionMessage({ step, code }, earlier = null) {
  if (step === "reauthenticate") {
    const problem = REAUTHENTICATION_MESSAGES.get(code) ?? friendlyAuthError(code);
    const soFar = {
      noRecord: "Your sign-in account has not been deleted.",
      deleteMember: "Your details may already have been deleted. Your sign-in account has not been deleted.",
      deleteUser: "Your details have been deleted, but your sign-in account may still be there.",
    }[earlier] ?? "Nothing has been deleted.";
    return `${problem} ${soFar}`;
  }
  const what = code === "auth/network-request-failed" ? CANT_CONNECT : TRY_AGAIN;
  if (step === "deleteMember" && earlier !== "deleteUser") {
    return "We couldn't confirm that your details were deleted, and your sign-in account has not been "
      + `deleted. ${what}`;
  }
  return "Your details have been deleted, but we couldn't confirm that your sign-in account was. "
    + what;
}

/**
 * True if Firebase itself answered that the account is gone. It reports a deleted account as an
 * expired token, as it does after a password change, so this is likely rather than certain.
 */
export function saysAccountGone(code) {
  return code === "auth/user-token-expired" || code === "auth/user-not-found";
}

/**
 * What to tell the person when deletion stopped and nobody is signed in any more. `accountGone`:
 * Firebase said so (see saysAccountGone), rather than that the person signed out elsewhere.
 */
export function deletionEndedMessage(progress, accountGone = false) {
  // Never suggest signing in as a test: with Google that creates the account again.
  if (progress === "deleteUser") {
    return accountGone
      ? "You are no longer signed in. Your details have been deleted, and most likely your sign-in "
        + "account too. If you want to be sure, please write to us."
      : "You are no longer signed in. Your details have been deleted, but we couldn't confirm that your "
        + "sign-in account was. Please write to us and we will check.";
  }
  if (progress === "deleteMember") {
    return "You are no longer signed in. Your details may already have been deleted, but your sign-in "
      + "account may still be there. To finish, sign in and delete your account once more.";
  }
  return "You are no longer signed in, so we couldn't delete your account. "
    + "To delete it, please sign in again.";
}
