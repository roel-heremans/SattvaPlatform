import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DeletionError, WORDING_VERSION, deleteAccount, deletionEndedMessage, deletionMessage,
  deletionProgress, friendlyAuthError, isConnectionError, memberRecord, memberToSave, memberUpdate, safeReturnPath, saysAccountGone,
  signInPath, siteRootPath,
} from "../../assets/js/account-logic.js";

const ROOT = "/SattvaPlatform/";
const ORIGIN = "https://site.example.com";
const back = (raw, root = ROOT) => safeReturnPath(raw, root, ORIGIN);

test("the site root is found from the page's relative root", () => {
  assert.equal(siteRootPath("../", `${ORIGIN}/SattvaPlatform/sign-in/?return=x#y`), ROOT);
  assert.equal(siteRootPath("../../", `${ORIGIN}/SattvaPlatform/a/b/`), ROOT);
  assert.equal(siteRootPath("./", `${ORIGIN}/`), "/");
});

test("a return path inside the site is kept, with its query and anchor", () => {
  for (const path of [ROOT, "/SattvaPlatform/a/session-1/", "/SattvaPlatform/a/?x=1&y=2#steps", "/SattvaPlatform/account/"]) {
    assert.equal(back(path), path);
  }
  assert.equal(back("/a/", "/"), "/a/");
});

test("anything else falls back to the site root", () => {
  for (const raw of [
    null, undefined, "", "a/", "https://evil.example/", "https://evil.example/SattvaPlatform/",
    "//evil.example", "//evil.example/SattvaPlatform/", "/\t/evil.example", "javascript:alert(1)",
    "JaVaScRiPt:alert(1)", " javascript:alert(1)", "data:text/html,x",
    "/\\evil.example", "\\\\evil.example", "/SattvaPlatform\\..\\other/", "/SattvaPlatform/\\evil.example",
    "/", "/other/", "/SattvaPlatform", "/SattvaPlatformEvil/", "/SattvaPlatform/../other/",
    "/SattvaPlatform/%2e%2e/other/", "http://[bad",
  ]) {
    assert.equal(back(raw), ROOT, JSON.stringify(raw));
  }
});

test("a path that a browser would read as another site is refused, even with the site at /", () => {
  assert.equal(back("/.//evil.example", "/"), "/");
  assert.equal(back("/x/..//evil.example", "/"), "/");
});

test("the sign-in page is never the return path, so people don't go round in circles", () => {
  for (const raw of ["sign-in/", "sign-in/?return=%2FSattvaPlatform%2Fsign-in%2F", "sign-in", "sign-in/index.html"]) {
    assert.equal(back(ROOT + raw), ROOT, raw);
  }
});

test("the sign-in address carries the return path through intact", () => {
  const target = "/SattvaPlatform/a/session-1/?x=1&y=2#steps";
  const url = new URL(signInPath(ROOT, target), ORIGIN);
  assert.equal(url.pathname, "/SattvaPlatform/sign-in/");
  assert.equal(back(url.searchParams.get("return")), target);
});

test("a new member record has exactly the stored fields and a trimmed name", () => {
  const now = { stamp: true };
  assert.deepEqual(memberRecord({ name: "  Ann Example ", email: "Ann@example.com", contactOk: false, now }), {
    name: "Ann Example", email: "Ann@example.com", contactOk: false,
    contactOkAt: now, wordingVersion: WORDING_VERSION, createdAt: now,
  });
  assert.equal(WORDING_VERSION, "2026-12");
});

const before = {
  name: "Ann", email: "ann@example.com", contactOk: true,
  contactOkAt: "old", wordingVersion: "2025-01", createdAt: "old",
};

test("changing only the name leaves the permission, its date and its wording alone", () => {
  assert.deepEqual(memberUpdate(before, { name: " Anna ", contactOk: true, now: "now" }), { name: "Anna" });
});

test("changing the permission records the date and the wording the person saw", () => {
  assert.deepEqual(memberUpdate(before, { name: "Ann", contactOk: false, now: "now" }),
    { contactOk: false, contactOkAt: "now", wordingVersion: WORDING_VERSION });
});

test("nothing changed means nothing to update", () => {
  assert.deepEqual(memberUpdate(before, { name: "Ann ", contactOk: true, now: "now" }), {});
});

test("sign-in problems are explained in plain words, never with the code", () => {
  const generic = friendlyAuthError("auth/something-new");
  const known = {
    "auth/popup-blocked": /window/i,
    "auth/popup-closed-by-user": /closed/i,
    "auth/network-request-failed": /internet/i,
    "auth/too-many-requests": /wait/i,
    "auth/email-already-in-use": /already/i,
    "auth/weak-password": /longer/i,
    "auth/invalid-email": /address/i,
    "auth/user-mismatch": /same/i,
  };
  for (const [code, words] of Object.entries(known)) {
    assert.match(friendlyAuthError(code), words, code);
    assert.notEqual(friendlyAuthError(code), generic, code);
  }
  for (const code of [...Object.keys(known), "auth/something-new", "permission-denied", "constructor", "", undefined]) {
    const text = friendlyAuthError(code);
    assert.match(text, /^[A-Z].*\.$/);
    assert.doesNotMatch(text, /auth\/|undefined|firebase|permission-denied/i);
  }
  assert.equal(friendlyAuthError("constructor"), generic);
});

test("a wrong password and an unknown address get the same answer", () => {
  const answer = friendlyAuthError("auth/wrong-password");
  assert.equal(friendlyAuthError("auth/user-not-found"), answer);
  assert.equal(friendlyAuthError("auth/invalid-credential"), answer);
  assert.notEqual(answer, friendlyAuthError("auth/something-new"));
});

const STEPS = ["reauthenticate", "deleteMember", "deleteUser"];
function service(failAt) {
  const calls = [];
  const step = (name) => async () => {
    calls.push(name);
    await null;
    calls.push(`${name} done`);
    if (name === failAt) throw Object.assign(new Error("no"), { code: "auth/network-request-failed" });
  };
  return { calls, ...Object.fromEntries(STEPS.map((name) => [name, step(name)])) };
}

test("deleting an account goes in order, one step at a time", async () => {
  const s = service();
  assert.equal(await deleteAccount(s), undefined);
  assert.deepEqual(s.calls, STEPS.flatMap((name) => [name, `${name} done`]));
});

for (const [i, failAt] of STEPS.entries()) {
  test(`when ${failAt} fails, nothing after it is called and the step is known`, async () => {
    const s = service(failAt);
    await assert.rejects(deleteAccount(s), (error) =>
      error instanceof DeletionError && error.step === failAt && error.code === "auth/network-request-failed");
    assert.deepEqual(s.calls.filter((c) => !c.endsWith("done")), STEPS.slice(0, i + 1));
  });
}

const failed = (step, code = "auth/network-request-failed") => new DeletionError(step, { code });

test("a first failed deletion says what did and didn't happen", () => {
  assert.match(deletionMessage(failed("reauthenticate")), /internet.*nothing has been deleted/i);
  assert.match(deletionMessage(failed("deleteMember")), /couldn't confirm.*sign-in account has not been deleted.*try again/i);
  assert.match(deletionMessage(failed("deleteUser")), /details have been deleted.*sign-in account.*try again/i);
});

test("progress remembers the furthest step that earlier attempts reached", () => {
  assert.equal(deletionProgress(null, "reauthenticate"), null);
  assert.equal(deletionProgress(null, "deleteMember"), "deleteMember");
  assert.equal(deletionProgress("deleteMember", "deleteUser"), "deleteUser");
  for (const step of STEPS) assert.equal(deletionProgress("deleteUser", step), "deleteUser");
  assert.equal(deletionProgress("deleteMember", "reauthenticate"), "deleteMember");
  assert.equal(deletionProgress("noRecord", "reauthenticate"), "noRecord");
  assert.equal(deletionProgress("noRecord", "deleteMember"), "deleteMember");
});

test("after deleteUser failed, a retry never says nothing was deleted", () => {
  for (const code of ["auth/wrong-password", "auth/popup-closed-by-user", undefined]) {
    const text = deletionMessage(failed("reauthenticate", code), "deleteUser");
    assert.match(text, /details have been deleted.*sign-in account may still be there/i);
    assert.doesNotMatch(text, /nothing/i);
  }
  assert.match(deletionMessage(failed("deleteMember"), "deleteUser"), /details have been deleted/i);
});

test("after deleteMember failed, a retry says the details may be gone", () => {
  const text = deletionMessage(failed("reauthenticate", "auth/wrong-password"), "deleteMember");
  assert.match(text, /details may already have been deleted.*sign-in account has not been deleted/i);
  assert.doesNotMatch(text, /nothing/i);
});

test("without a stored record, only the sign-in account is mentioned", () => {
  const text = deletionMessage(failed("reauthenticate", "auth/wrong-password"), "noRecord");
  assert.match(text, /sign-in account has not been deleted/i);
  assert.doesNotMatch(text, /nothing/i);
});

test("when nobody is signed in any more, the message fits how far it got", () => {
  assert.equal(deletionEndedMessage("deleteUser"), "You are no longer signed in. Your details have been deleted, "
    + "but we couldn't confirm that your sign-in account was. Please write to us and we will check.");
  const gone = deletionEndedMessage("deleteUser", true);
  assert.match(gone, /no longer signed in.*details have been deleted, and most likely your sign-in account too.*write to us/i);
  // With Google, signing in would create the account again.
  for (const text of [gone, deletionEndedMessage("deleteUser")]) assert.doesNotMatch(text, /sign in|try|once more/i);
  assert.match(deletionEndedMessage("deleteMember"), /no longer signed in.*details may already have been deleted.*sign in/i);
  for (const earlier of [null, "noRecord", "deleteMember", "deleteUser"]) {
    assert.match(deletionEndedMessage(earlier), /no longer signed in/i);
    assert.doesNotMatch(deletionEndedMessage(earlier), /nothing has been deleted|whether|make sure/i);
    if (earlier !== "deleteUser") assert.equal(deletionEndedMessage(earlier, true), deletionEndedMessage(earlier));
  }
});

test("only Firebase's own answer counts as the account being gone", () => {
  // A deleted account is reported as user-token-expired when it is looked up with its own token.
  for (const code of ["auth/user-token-expired", "auth/user-not-found"]) assert.equal(saysAccountGone(code), true);
  for (const code of ["auth/user-disabled", "auth/network-request-failed", "auth/no-current-user", undefined]) {
    assert.equal(saysAccountGone(code), false, code);
  }
});

test("messages fit the place where they are shown", () => {
  const google = /If you used Google before, press Continue with Google\./;
  assert.match(friendlyAuthError("auth/invalid-credential"), google);
  assert.match(friendlyAuthError("auth/email-already-in-use"), google);
  for (const code of ["auth/popup-blocked", "auth/popup-closed-by-user"]) {
    assert.match(friendlyAuthError(code), /email address and a password/);
    assert.doesNotMatch(deletionMessage(failed("reauthenticate", code)), /email address/);
  }
  const wrong = deletionMessage(failed("reauthenticate", "auth/invalid-credential"));
  assert.match(wrong, /password/);
  assert.doesNotMatch(wrong, /email|Google/);
  assert.match(friendlyAuthError("other"), /Please try again, or write to us\./);
  assert.doesNotMatch(friendlyAuthError("other"), /internet/);
});

test("finishing an account creates a record, or updates one that is already there", () => {
  const choice = { name: " Ann ", email: "ann@example.com", contactOk: false, now: "now" };
  assert.deepEqual(memberToSave(null, choice), memberRecord(choice));
  // Saved with the box ticked, the answer got lost, then unticked and saved again.
  assert.deepEqual(memberToSave(before, choice), {
    contactOk: false, contactOkAt: "now", wordingVersion: WORDING_VERSION, email: "ann@example.com",
  });
  assert.deepEqual(memberToSave(before, { ...choice, contactOk: true }), { email: "ann@example.com" });
});

test("lost connections are recognised, whichever part of Firebase reports them", () => {
  const firestore = (code, message) => Object.assign(new Error(`Request failed with error: ${message}`), { code });
  for (const error of [
    { code: "auth/network-request-failed" }, { code: "auth/timeout" },
    { code: "auth/internal-error", customData: { type: "error" } }, // Google's script didn't load
    firestore("unknown", "Failed to fetch"),
    firestore("unknown", "NetworkError when attempting to fetch resource."),
    firestore("unknown", "Load failed"),
    firestore("unavailable", "x"), firestore("deadline-exceeded", "x"),
  ]) assert.equal(isConnectionError(error), true, `${error.code} ${error.message}`);
  for (const error of [
    undefined, new TypeError("x is null"), { code: "auth/internal-error" }, { code: "auth/wrong-password" },
    firestore("permission-denied", "Missing permissions"), firestore("unknown", "Internal error"),
  ]) assert.equal(isConnectionError(error), false, String(error?.code));
});

test("a lost connection during deletion is named, at every step", () => {
  for (const step of STEPS) {
    assert.match(deletionMessage(failed(step)), /can't connect right now\. Please check your internet connection and try again\./);
    assert.doesNotMatch(deletionMessage(failed(step, "other")), /internet/);
  }
});
