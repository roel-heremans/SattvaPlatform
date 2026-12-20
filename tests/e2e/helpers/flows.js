// Things that several scenarios do.
import assert from "node:assert/strict";
import { until } from "./browser.js";
import { PASSWORD, accountOf, confirmByEmail, invite, makeAccount, put } from "./emulators.js";
import { ROOT, example } from "./site-server.js";

export const FAKE_VIDEO = "FAKE_ID-123";
export const OTHER_FAKE_VIDEO = "FAKE_ID-456";

export const signInAddress = (page = "") => `sign-in/?return=${encodeURIComponent(ROOT + page)}`;
export const returnAddress = (tab) => tab.run(() => new URLSearchParams(location.search).get("return"));
export const headerLink = (tab) => tab.text("[data-account-link]");

// --- Accounts ---

/** Fills in the form for a new account, up to "Confirm your email address". */
export async function createAccount(tab, email, page) {
  await tab.go(signInAddress(page));
  await tab.heading("Sign in");
  await tab.click('a[href="#create"]');
  await tab.heading("Create your account");
  await tab.type("#create-email", email);
  await tab.type("#create-password", PASSWORD);
  await tab.click("#create-form button");
  await tab.heading("Confirm your email address");
  await tab.message("#confirm-message", /We have sent/);
}

/** Creates an account in the browser, confirms it and finishes it. Ends at `page`. */
export async function joinAs(tab, email, page = "") {
  await createAccount(tab, email, page);
  await confirmByEmail(email);
  await tab.click("#confirmed-button");
  await tab.heading("Finish your account");
  await tab.type("#finish-name", "Test");
  await tab.click("#finish-form button");
  await tab.at(page);
}

export async function fillSignIn(tab, email, password = PASSWORD) {
  await tab.heading("Sign in");
  await tab.type("#sign-in-email", email);
  await tab.type("#sign-in-password", password);
  await tab.click("#sign-in-form button");
}

/** Signs in with an account that exists. Ends at `page`. */
export async function signInAs(tab, email, page = "") {
  await tab.go(signInAddress(page));
  await fillSignIn(tab, email);
  await tab.at(page);
}

/** Makes a finished account without the browser and signs in with it. */
export async function enterAs(tab, email, page = "", options = {}) {
  await makeAccount(email, options);
  await signInAs(tab, email, page);
}

export async function signOut(tab) {
  await tab.go("account/");
  await tab.heading("Your account");
  await tab.click("#sign-out-button");
  await tab.heading("You are signed out");
}

/** Signs out in another tab of the same browser. Returns that tab. */
export async function signOutElsewhere(visitor) {
  const other = await visitor.openTab();
  await signOut(other);
  return other;
}

// --- The Google window, played by the emulator ---

/** Runs `open`, which should open the window, and signs in there as `email`. */
export async function inGoogleWindow(tab, open, email, { isNew = false } = {}) {
  const [popup] = await Promise.all([tab.page.waitForEvent("popup"), open()]);
  tab.note("the Google window is open");
  if (isNew) {
    await popup.click(".js-new-account");
    await popup.fill("#email-input", email);
    await popup.fill("#display-name-input", "Gus Example");
  }
  // The window closes itself when it is done, possibly before the click is confirmed.
  const closed = popup.waitForEvent("close");
  closed.catch(() => {});
  const button = isNew ? popup.locator("#sign-in") : popup.locator(".js-reuse-account", { hasText: email });
  await button.click().catch((error) => { if (!popup.isClosed()) throw error; });
  tab.note("signed in there");
  await closed;
  tab.note("the Google window is closed");
}

/** Creates and finishes an account with Google. Ends at `page`. */
export async function joinWithGoogle(tab, email, page = "") {
  await tab.go(signInAddress(page));
  await tab.heading("Sign in");
  await inGoogleWindow(tab, () => tab.click("#google-button"), email, { isNew: true });
  await tab.heading("Finish your account");
}

// --- Session page ---

export const saveVideo = (youtubeId = FAKE_VIDEO) => put(example.video, {
  program: { stringValue: example.program }, youtubeId: { stringValue: youtubeId },
});
export const setAccess = (access) => put(example.access, { access: { stringValue: access } });

/** An invited member who sees the play button. */
export async function watchAs(tab, email) {
  await invite(email);
  await saveVideo();
  await enterAs(tab, email, example.page);
  await tab.view("allowed");
}

export async function noPlayer(tab) {
  await until(async () => await tab.count("#player iframe") === 0, "the player is gone");
}

/** The steps and the safety text stay readable, whatever happens to the video. */
export async function textIsReadable(tab) {
  assert.ok(await tab.visible(".steps"), "steps");
  assert.ok(await tab.visible(".safety-short"), "safety text");
}

// --- Admin page ---

export async function adminAs(tab, email) {
  await enterAs(tab, email, "admin/", { admin: true });
  await tab.view("tools");
}

export const uidOf = async (email) => (await accountOf(email)).localId;
