import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DeletionError, WORDING_VERSION, deleteAccount, deletionMessage, friendlyAuthError,
  memberRecord, memberUpdate, safeReturnPath, signInPath, siteRootPath,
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

test("a failed deletion says what did and didn't happen", () => {
  const message = (step) => deletionMessage(new DeletionError(step, { code: "auth/network-request-failed" }));
  assert.match(message("reauthenticate"), /internet.*nothing has been deleted/i);
  assert.match(message("deleteMember"), /couldn't confirm.*sign-in account has not been deleted.*try again/i);
  assert.match(message("deleteUser"), /details have been deleted.*sign-in account.*try again/i);
});
