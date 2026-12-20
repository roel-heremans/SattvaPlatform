// Talks to the Firebase emulators directly, with the rights of an owner.
import assert from "node:assert/strict";

const AUTH = "http://127.0.0.1:9099";
const STORE = "http://127.0.0.1:8080";
const PROJECT = "projects/demo-sattva";
const DOCS = `${STORE}/v1/${PROJECT}/databases/(default)/documents`;
export const PASSWORD = "longenough1";

async function call(url, { method = "GET", body, allow = [] } = {}) {
  const answer = await fetch(url, {
    method,
    headers: { authorization: "Bearer owner", "content-type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!answer.ok && !allow.includes(answer.status)) {
    throw new Error(`${method} ${url} answered ${answer.status}: ${await answer.text()}`);
  }
  return { ok: answer.ok, data: await answer.json().catch(() => ({})) };
}

export async function requireEmulators() {
  // `firebase emulators:exec` sets these. Without it, emptying "the" database could hit something else.
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error("Start these tests with: npm run test:e2e");
  }
  await call(`${AUTH}/`);
  await emptyEmulators();
}

const allCodes = async () => (await call(`${AUTH}/emulator/v1/${PROJECT}/oobCodes`)).data.oobCodes ?? [];
let oldCodes = 0; // the emulator keeps the emails of earlier scenarios

export async function emptyEmulators() {
  await Promise.all([
    call(`${AUTH}/emulator/v1/${PROJECT}/accounts`, { method: "DELETE" }),
    call(`${STORE}/emulator/v1/${PROJECT}/databases/(default)/documents`, { method: "DELETE" }),
  ]);
  oldCodes = (await allCodes()).length;
}

// --- Accounts ---

/** Emails sent in this scenario: "VERIFY_EMAIL" or "PASSWORD_RESET". Each has an `oobLink`. */
export async function emailsTo(email, type) {
  return (await allCodes()).slice(oldCodes).filter((code) => code.email === email && code.requestType === type);
}

/** Where the button at the end of an email's link leads. */
export const continueAddress = (message) => new URL(new URL(message.oobLink).searchParams.get("continueUrl"));

/** Opens the newest confirmation link, as if on another device. */
export async function confirmByEmail(email) {
  const message = (await emailsTo(email, "VERIFY_EMAIL")).at(-1);
  assert.ok(message, `no confirmation email for ${email}`);
  await call(message.oobLink);
}

export async function accountOf(email) {
  const { data } = await call(`${AUTH}/identitytoolkit.googleapis.com/v1/${PROJECT}/accounts:query`, { method: "POST", body: {} });
  return (data.userInfo ?? []).find((account) => account.email === email);
}

/** Makes an account without the browser. Returns its uid. */
export async function makeAccount(email, { confirmed = true, finished = confirmed, admin = false, contactOk = false } = {}) {
  const { data } = await call(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, { method: "POST", body: { email, password: PASSWORD } });
  const uid = data.localId;
  if (confirmed) {
    await call(`${AUTH}/identitytoolkit.googleapis.com/v1/${PROJECT}/accounts:update`, { method: "POST", body: { localId: uid, emailVerified: true } });
  }
  if (finished) await putMember(uid, { name: "Test", email, contactOk });
  if (admin) await put(`admins/${uid}`, {});
  return uid;
}

// --- Database ---

/** The fields of a document, or null. */
export async function read(name) {
  const { ok, data } = await call(`${DOCS}/${name}`, { allow: [404] });
  return ok ? data.fields ?? {} : null;
}

export const put = (name, fields) => call(`${DOCS}/${name}`, { method: "PATCH", body: { fields } });
export const drop = (name) => call(`${DOCS}/${name}`, { method: "DELETE" });

export const invite = (email) => put(`invites/${email}`, { addedAt: { timestampValue: "2026-12-01T00:00:00Z" } });

export function putMember(uid, { name, email, contactOk = false, joined = "2026-12-01" }) {
  return put(`members/${uid}`, {
    name: { stringValue: name }, email: { stringValue: email }, contactOk: { booleanValue: contactOk },
    contactOkAt: { timestampValue: "2026-12-01T00:00:00Z" }, wordingVersion: { stringValue: "x" },
    createdAt: { timestampValue: `${joined}T12:00:00Z` },
  });
}

export async function memberOf(email) {
  const { data } = await call(`${DOCS}/members`);
  return data.documents?.map((document) => document.fields).find((fields) => fields.email.stringValue === email);
}
