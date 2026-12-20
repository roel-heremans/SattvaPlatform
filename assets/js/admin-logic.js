// Admin rules that need neither a browser nor Firebase. Tests: npm test
import { isDenied } from "./access.js";
import { connectionError, friendlyAuthError, isConnectionError } from "./account-logic.js";

// --- Who may use the page ---

/**
 * Returns { state }, where state is "signed-out", "not-admin", "tools" (then with the loaded
 * `data`) or "error" (then with `error`). Never throws. isAdmin(uid) says whether the person has
 * an admin marker; load() reads the lists, which the database rules only allow admins.
 */
export async function resolveAdmin({ user, isAdmin, load }) {
  if (!user) return { state: "signed-out" };
  try {
    // No token refresh for a missing marker: the rule for it checks only the uid, which never changes.
    if (!await isAdmin(user.uid)) return { state: "not-admin" };
    try {
      return { state: "tools", data: await load() };
    } catch (error) {
      if (!isDenied(error)) throw error;
    }
    // The rules read the sign-in token, which can be out of date: ask once more with a new one.
    await user.getIdToken(true);
    return { state: "tools", data: await load() };
  } catch (error) {
    return isDenied(error) ? { state: "not-admin" } : { state: "error", error };
  }
}

// --- Saving ---

const TIME_LIMIT = 15000;

/**
 * Passes on the answer of the promise `work`. After 15 seconds without one it fails like a lost
 * connection, with `timedOut`. The work itself can't be stopped: its later answer is ignored.
 */
export function withinLimit(work, limit = TIME_LIMIT) {
  let timer;
  const tooLate = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(connectionError(), { timedOut: true })), limit);
  });
  return Promise.race([work, tooLate]).finally(() => clearTimeout(timer));
}

/**
 * Returns a function that reads a list with list() and shows it with draw(data). It returns
 * { data, shown }. `shown` is true if the page now shows this list or one that was asked for
 * later, and false if wanted() had become false by then.
 */
export function createReader(list, draw) {
  let asked = 0;
  let drawn = 0;
  return async (wanted = () => true) => {
    const mine = ++asked;
    const data = await list();
    if (!wanted()) return { data, shown: false };
    if (mine > drawn) {
      drawn = mine;
      draw(data);
    }
    return { data, shown: true };
  };
}

/**
 * Saves a change and shows the result: save(), then refresh(wanted), a function made by
 * createReader(). Returns `done`, or fails with what went wrong. If it isn't
 * certain what is saved or the list can't be read, unknown() is called, so that the page doesn't
 * keep showing an old status. All of it together stays within the time limit.
 */
export async function saveAndShow({ save, refresh, unknown, done }, limit = TIME_LIMIT) {
  let saved = false;
  let failure = null;
  let over = false;
  const work = async () => {
    try {
      await save();
      saved = true;
    } catch (error) {
      failure = error;
      if (isDenied(error)) return;
    }
    if (over) return;
    const { shown } = await refresh(() => !over); // after a lost answer, the list tells what was saved
    if (!shown) throw new Error("the list was read but not shown");
  };
  try {
    await withinLimit(work(), limit);
  } catch (error) {
    over = true;
    unknown();
    if (!saved) throw failure ?? error;
    console.error(error);
    return `${done} We couldn't show the latest list, so please reload this page.`;
  }
  if (!failure) return done;
  if (isDenied(failure)) throw failure;
  throw Object.assign(new Error("no answer to a change", { cause: failure }), {
    forAdmin: "Something went wrong while saving. This page shows what is saved now. "
      + "Please check it, and try again if your change isn't there.",
  });
}

// --- Invites ---

// The same pattern as in firestore.rules: one address it refuses would block its whole batch.
const EMAIL = /^[a-z0-9.!#$%&'*+=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const LONGEST_EMAIL = 254;
const BATCH = 100;

/** Splits on commas, semicolons, spaces and new lines. Invalid entries stay as they were typed. */
export function parseInvites(text) {
  const valid = new Set();
  const invalid = new Set();
  for (const entry of text.split(/[\s,;]+/).filter(Boolean)) {
    const email = entry.toLowerCase();
    if (EMAIL.test(email) && email.length <= LONGEST_EMAIL) valid.add(email);
    else invalid.add(entry);
  }
  return { valid: [...valid], invalid: [...invalid] };
}

/**
 * Adds the addresses that aren't on the list yet. list() returns the invites as [{ id }], and
 * save(emails) saves a batch completely or not at all. Never throws: returns the addresses as
 * { added, already, notSaved, unsure }, and `error` if some are in the last two. `listOld` is true
 * if the list may have changed since it was last shown.
 */
export async function addInvites(emails, { list, save }) {
  const listed = async () => new Set((await list()).map(({ id }) => id));
  const result = { added: [], already: [], notSaved: [], unsure: [], error: null, listOld: false };
  let before;
  try {
    before = await listed();
  } catch (error) {
    return { ...result, notSaved: emails, error };
  }
  result.already = emails.filter((email) => before.has(email));
  const waiting = emails.filter((email) => !before.has(email));
  while (waiting.length && !result.error) {
    const batch = waiting.splice(0, BATCH);
    try {
      await save(batch);
      result.added.push(...batch);
    } catch (error) {
      result.error = error;
      result[isDenied(error) ? "notSaved" : "unsure"].push(...batch);
    }
  }
  result.notSaved.push(...waiting);
  const changed = result.added.length > 0 || result.unsure.length > 0;
  // A batch that timed out may still arrive, so the list can't tell yet.
  if (result.error?.timedOut) return { ...result, listOld: changed };
  try {
    const after = await listed(); // also shows the new list
    if (result.unsure.length) { // the answer got lost, but the list tells
      result.added.push(...result.unsure.filter((email) => after.has(email)));
      result.notSaved.unshift(...result.unsure.filter((email) => !after.has(email)));
      result.unsure = [];
      if (!result.notSaved.length) result.error = null;
    }
  } catch (error) {
    console.error(error); // what was saved is still known from the answers
    result.listOld = changed;
  }
  return result;
}

/** What to tell the admin after addInvites(); `invalid` comes from parseInvites(). */
export function inviteReport({ added, already, notSaved, unsure, invalid, error, listOld }) {
  const parts = [`${added.length || "No"} ${added.length === 1 ? "address" : "addresses"} added.`];
  const name = (label, emails) => { if (emails.length) parts.push(`${label}: ${emails.join(", ")}.`); };
  name("Already invited", already);
  name("Not a valid email address", invalid);
  name("Not saved", notSaved);
  name("We couldn't confirm whether these were saved", unsure);
  if (invalid.length) parts.push("What isn't valid is still in the box, so that you can correct it.");
  if (unsure.length) parts.push("To find out, reload this page, or add them again: that does no harm.");
  if (notSaved.length || unsure.length) parts.push("What we couldn't save or confirm is still in the box, so that you can add it again.");
  if (listOld && !unsure.length) parts.push("We couldn't show the latest list, so please reload this page.");
  if (error) parts.push(readError(error));
  return parts.join(" ");
}

// --- Members ---

/**
 * Addresses of members who gave permission to be emailed, each once. If an old record for the same
 * address was left behind, a "no" in either of them counts.
 */
export function contactableEmails(members) {
  const allows = (member) => member.contactOk === true;
  const key = (member) => member.email.toLowerCase();
  const refused = new Set(members.filter((member) => !allows(member) && member.email).map(key));
  const emails = new Map(members.filter(allows).map((member) => [key(member), member.email]));
  return [...emails].filter(([address]) => !refused.has(address)).map(([, email]) => email);
}

// --- Videos ---

const YOUTUBE_HOSTS = /^((www|m|music)\.)?youtube\.com$|^(www\.)?youtube-nocookie\.com$/;

/** The 11-character ID from a YouTube link or a bare ID, or null if it is anything else. */
export function parseYouTubeId(input) {
  const text = input.trim();
  const checked = (id) => (/^[A-Za-z0-9_-]{11}$/.test(id ?? "") ? id : null);
  if (checked(text)) return text;
  let url;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!["https:", "http:"].includes(url.protocol)) return null;
  const [first, second] = url.pathname.split("/").filter(Boolean);
  if (/^(www\.)?youtu\.be$/.test(url.hostname)) return checked(first);
  if (!YOUTUBE_HOSTS.test(url.hostname)) return null;
  if (first === "watch") return checked(url.searchParams.get("v"));
  // "embed/videoseries" is a playlist, although it has 11 characters.
  return ["embed", "shorts", "live"].includes(first) && second !== "videoseries" ? checked(second) : null;
}

// --- Messages ---

const AS_ADMIN = "Please reload this page and check that you are signed in with your administrator account.";

/** Why something couldn't be read. */
export function readError(error) {
  if (isConnectionError(error)) return friendlyAuthError(error.code);
  return isDenied(error) ? `The database refused this. ${AS_ADMIN}`
    : "Something went wrong. Please reload this page and try again.";
}

/** Why a change failed. If no answer came back, it may have been saved all the same. */
export function saveError(error) {
  if (isDenied(error)) return `Nothing was changed. ${readError(error)}`;
  const problem = isConnectionError(error) ? "We can't connect right now" : "Something went wrong";
  return `${problem}, so we couldn't confirm that your change was saved. `
    + "Please check your internet connection, then reload this page to see.";
}
