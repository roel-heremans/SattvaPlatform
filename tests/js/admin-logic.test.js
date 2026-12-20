import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addInvites, contactableEmails, createReader, inviteReport, parseInvites, parseYouTubeId, readError, resolveAdmin,
  saveAndShow, saveError, withinLimit,
} from "../../assets/js/admin-logic.js";

const ID = "FAKE_ID-123";
const failure = (code) => Object.assign(new Error("no"), { code });
const OFFLINE = "auth/network-request-failed";

// --- Who may use the page ---

/** Runs resolveAdmin with fakes. `lists` is a series of answers; errors in it are thrown. */
async function resolve({ user = {}, admin = true, lists = ["data"], refresh } = {}) {
  const calls = [];
  const answer = (value) => {
    if (value instanceof Error) throw value;
    return value;
  };
  const result = await resolveAdmin({
    user: user && { uid: "u1", ...user, getIdToken: async (force) => { calls.push(`token ${force}`); answer(refresh); } },
    isAdmin: async (uid) => { calls.push(`admin ${uid}`); return answer(admin); },
    load: async () => { calls.push("load"); return answer(lists.shift()); },
  });
  return { result, calls };
}

test("signed out: nothing is fetched", async () => {
  assert.deepEqual(await resolve({ user: null }), { result: { state: "signed-out" }, calls: [] });
});

test("someone without the admin marker gets no lists", async () => {
  assert.deepEqual(await resolve({ admin: false }), { result: { state: "not-admin" }, calls: ["admin u1"] });
});

test("an admin gets the lists", async () => {
  assert.deepEqual(await resolve(), { result: { state: "tools", data: "data" }, calls: ["admin u1", "load"] });
});

test("a refused read is tried once more with a new token", async () => {
  const denied = failure("permission-denied");
  const renewed = await resolve({ lists: [denied, "data"] });
  assert.deepEqual(renewed.result, { state: "tools", data: "data" });
  assert.deepEqual(renewed.calls, ["admin u1", "load", "token true", "load"]);
  const refused = await resolve({ lists: [denied, denied] });
  assert.deepEqual(refused.result, { state: "not-admin" });
  assert.equal(refused.calls.filter((call) => call === "load").length, 2);
});

test("other failures are problems, not a refusal", async () => {
  const offline = failure(OFFLINE);
  const denied = failure("permission-denied");
  for (const setup of [{ admin: offline }, { lists: [offline] }, { lists: [denied, offline] },
    { lists: [denied], refresh: offline }]) {
    assert.deepEqual((await resolve(setup)).result, { state: "error", error: offline });
  }
});

// --- Invites ---

test("parseInvites splits, trims, lowercases and removes duplicates", () => {
  assert.deepEqual(
    parseInvites("  Ann@Example.com, bea@example.com;cis@example.com\r\ndan+yoga@mail.example.com ann@example.com\n"),
    { valid: ["ann@example.com", "bea@example.com", "cis@example.com", "dan+yoga@mail.example.com"], invalid: [] },
  );
  assert.deepEqual(parseInvites(" ,;\n "), { valid: [], invalid: [] });
});

test("parseInvites reports what the database would refuse, as it was typed", () => {
  const wrong = ["Ann", "a@b", "@example.com", "a@@example.com", "a/b@example.com", "jörg@example.com",
    "a@example..com", `${"a".repeat(250)}@example.com`];
  assert.deepEqual(parseInvites(`ok@example.com ${wrong.join(" ")} Ann`), { valid: ["ok@example.com"], invalid: wrong });
});

/** A pretend invite list. `fail(batch number)` may return an error; `lost` ones are saved all the same. */
function database(stored, { fail = () => null, lost = false, unreadable = () => false } = {}) {
  const ids = new Set(stored);
  let saves = 0;
  let reads = 0;
  return {
    ids,
    batches: [],
    async list() {
      if (unreadable(++reads)) throw failure(OFFLINE);
      return [...ids].map((id) => ({ id }));
    },
    async save(emails) {
      this.batches.push(emails.length);
      const error = fail(++saves);
      if (!error || lost) emails.forEach((email) => ids.add(email));
      if (error) throw error;
    },
  };
}
const add = (emails, db) => addInvites(emails, { list: () => db.list(), save: (batch) => db.save(batch) });
const people = (n) => Array.from({ length: n }, (_, i) => `p${i}@example.com`);

test("addInvites saves only new addresses, so that older dates stay", async () => {
  const db = database(["ann@example.com"]);
  assert.deepEqual(await add(["ann@example.com", "bea@example.com"], db),
    { added: ["bea@example.com"], already: ["ann@example.com"], notSaved: [], unsure: [], error: null, listOld: false });
  assert.deepEqual(db.batches, [1]);
  const same = database(["ann@example.com"]);
  await add(["ann@example.com"], same);
  assert.deepEqual(same.batches, []);
});

test("addInvites: a refused batch stops there and says what was saved", async () => {
  const all = people(250);
  const denied = failure("permission-denied");
  const db = database([], { fail: (n) => (n === 2 ? denied : null) });
  const result = await add(all, db);
  assert.deepEqual(db.batches, [100, 100]);
  assert.deepEqual(result, { added: all.slice(0, 100), already: [], notSaved: all.slice(100), unsure: [], error: denied, listOld: false });
});

test("addInvites: if the answer got lost, the list tells what was saved", async () => {
  const result = await add(people(2), database([], { fail: () => failure(OFFLINE), lost: true }));
  assert.deepEqual([result.added, result.notSaved, result.unsure, result.error], [people(2), [], [], null]);
});

test("addInvites: without an answer or a list, it doesn't guess", async () => {
  const all = people(250);
  const result = await add(all, database([], { fail: (n) => (n === 2 ? failure(OFFLINE) : null), unreadable: (n) => n > 1 }));
  assert.deepEqual([result.added, result.unsure, result.notSaved], [all.slice(0, 100), all.slice(100, 200), all.slice(200)]);
  assert.equal(result.error.code, OFFLINE);
});

test("addInvites: nothing is saved if the list can't be read first; saved is saved if it can't be read after", async () => {
  const before = database([], { unreadable: () => true });
  assert.deepEqual((await add(people(1), before)).notSaved, people(1));
  assert.deepEqual(before.batches, []);
  const after = await add(people(1), database([], { unreadable: (n) => n > 1 }));
  assert.deepEqual([after.added, after.error, after.listOld], [people(1), null, true]);
});

test("addInvites: a save that never answered in time may still arrive, so the list isn't asked", async () => {
  const late = Object.assign(failure(OFFLINE), { timedOut: true });
  let reads = 0;
  const result = await addInvites(people(150), {
    list: async () => { reads += 1; return []; },
    save: async () => { throw late; },
  });
  assert.equal(reads, 1);
  assert.deepEqual([result.added, result.unsure, result.notSaved, result.error, result.listOld],
    [[], people(150).slice(0, 100), people(150).slice(100), late, true]);
});

test("inviteReport names every group and only those", () => {
  const none = { added: [], already: [], notSaved: [], unsure: [], invalid: [], error: null };
  assert.equal(inviteReport({ ...none, added: ["a@example.com"] }), "1 address added.");
  assert.match(inviteReport({ ...none, added: ["a@example.com"], listOld: true }),
    /^1 address added\. We couldn't show the latest list, so please reload this page\.$/);
  const mixed = inviteReport({ ...none, added: ["a@example.com", "b@example.com"], already: ["c@example.com"], invalid: ["dan"] });
  assert.match(mixed, /^2 addresses added\. Already invited: c@example\.com\. Not a valid email address: dan\. .*box/);
  const failed = inviteReport({ ...none, added: ["a@example.com"], notSaved: ["b@example.com"], error: failure("permission-denied") });
  assert.match(failed, /^1 address added\. Not saved: b@example\.com\. .*box.*administrator/);
  assert.match(inviteReport({ ...none, unsure: ["b@example.com"], error: failure(OFFLINE) }),
    /^No addresses added\. We couldn't confirm whether these were saved: b@example\.com\..*reload this page.*can't connect/);
});

// --- Saving ---

const never = () => new Promise(() => {});

test("withinLimit passes an answer on, and otherwise fails as a lost connection", async () => {
  assert.equal(await withinLimit(Promise.resolve(1), 20), 1);
  await assert.rejects(withinLimit(Promise.reject(failure("internal")), 20), { code: "internal" });
  await assert.rejects(withinLimit(never(), 20), { code: OFFLINE, timedOut: true });
});

/** Runs saveAndShow with fakes; `log` is what happened to the page. */
async function saving({ save = async () => {}, refresh = async () => {}, shown = true }) {
  const log = [];
  const result = await saveAndShow({
    save,
    refresh: async (wanted) => { await refresh(); if (wanted() && shown) log.push("shown"); return { shown }; },
    unknown: () => log.push("unknown"),
    done: "Done.",
  }, 30).catch((error) => error);
  return { log, result };
}
const fail = (code) => async () => { throw failure(code); };

test("saveAndShow: saved and shown", async () => {
  assert.deepEqual(await saving({}), { log: ["shown"], result: "Done." });
});

test("saveAndShow: a refusal is passed on and leaves the page as it is", async () => {
  const { log, result } = await saving({ save: fail("permission-denied") });
  assert.deepEqual([log, result.code], [[], "permission-denied"]);
});

test("saveAndShow: after a lost answer the page shows what is saved", async () => {
  const { log, result } = await saving({ save: fail(OFFLINE) });
  assert.deepEqual(log, ["shown"]);
  assert.match(result.forAdmin, /shows what is saved now/);
});

test("saveAndShow: without an answer or a list, the status is unknown", async () => {
  for (const code of [OFFLINE, "permission-denied"]) {
    const { log, result } = await saving({ save: fail(OFFLINE), refresh: fail(code) });
    assert.deepEqual([log, result.code], [["unknown"], OFFLINE]);
  }
});

test("saveAndShow: saved, but the list can't be read", async () => {
  for (const refresh of [fail(OFFLINE), never]) {
    const { log, result } = await saving({ refresh });
    assert.deepEqual(log, ["unknown"]);
    assert.match(result, /^Done\. .*reload/);
  }
});

test("saveAndShow: a list that was read but not shown doesn't count", async () => {
  const lost = await saving({ save: fail(OFFLINE), shown: false });
  assert.deepEqual([lost.log, lost.result.code], [["unknown"], OFFLINE]);
  const saved = await saving({ shown: false });
  assert.deepEqual(saved.log, ["unknown"]);
  assert.match(saved.result, /^Done\. .*reload/);
});

test("saveAndShow: gives up on a save that hangs, and its late answer changes nothing", async () => {
  let arrive;
  const { log, result } = await saving({ save: () => new Promise((resolve) => { arrive = resolve; }) });
  assert.deepEqual([log, result.code], [["unknown"], OFFLINE]);
  arrive();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(log, ["unknown"]);
});

test("saveAndShow: a list that arrives too late isn't shown", async () => {
  let arrive;
  const { log } = await saving({ refresh: () => new Promise((resolve) => { arrive = resolve; }) });
  arrive();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(log, ["unknown"]);
});

/** A reader whose answers come when the test says so. */
function reading() {
  const answers = [];
  const drawn = [];
  const read = createReader(() => new Promise((resolve, reject) => answers.push({ resolve, reject })), (data) => drawn.push(data));
  return { answers, drawn, read };
}

test("a reader shows what it read, and says so", async () => {
  const { answers, drawn, read } = reading();
  const first = read();
  answers[0].resolve("a");
  assert.deepEqual([await first, drawn], [{ data: "a", shown: true }, ["a"]]);
  const unwanted = read(() => false);
  answers[1].resolve("b");
  assert.deepEqual([await unwanted, drawn], [{ data: "b", shown: false }, ["a"]]);
});

test("a reader never replaces a newer list by an older one", async () => {
  const { answers, drawn, read } = reading();
  const older = read();
  const newer = read();
  answers[1].resolve("new");
  await newer;
  answers[0].resolve("old");
  assert.equal((await older).shown, true, "the page shows something newer");
  assert.deepEqual(drawn, ["new"]);
});

test("a reader still shows an older list if the newer reading failed", async () => {
  const { answers, drawn, read } = reading();
  const older = read();
  const newer = read();
  answers[1].reject(failure(OFFLINE));
  await assert.rejects(newer);
  answers[0].resolve("old");
  assert.deepEqual([(await older).shown, drawn], [true, ["old"]]);
});

// --- Members ---

test("contactableEmails needs permission that is exactly true", () => {
  const members = [true, false, "true", 1, null, undefined].map((contactOk, i) => ({ email: `m${i}@example.com`, contactOk }));
  assert.deepEqual(contactableEmails([...members, { email: "none@example.com" }]), ["m0@example.com"]);
  assert.deepEqual(contactableEmails([]), []);
});

test("contactableEmails: one address once, and a no in any record for it counts", () => {
  const yes = { email: "Ann@example.com", contactOk: true };
  assert.deepEqual(contactableEmails([yes, { ...yes }]), ["Ann@example.com"]);
  assert.deepEqual(contactableEmails([yes, { email: "ann@example.com", contactOk: false }]), []);
});

// --- Videos ---

test("parseYouTubeId accepts an ID and every usual kind of link", () => {
  for (const input of [
    ID, `  ${ID}\n`, `https://www.youtube.com/watch?v=${ID}`, `http://youtube.com/watch?app=desktop&v=${ID}&t=10s#x`,
    `https://m.youtube.com/watch?v=${ID}&list=PL123`, `https://youtu.be/${ID}?si=abc&t=3`, `youtu.be/${ID}`,
    `www.youtube.com/watch?v=${ID}`, `https://www.youtube.com/embed/${ID}?rel=0`, `https://www.youtube-nocookie.com/embed/${ID}`,
    `https://youtube.com/shorts/${ID}?feature=share`, `https://www.youtube.com/live/${ID}/?x=1`, `HTTPS://YouTu.be/${ID}`,
  ]) assert.equal(parseYouTubeId(input), ID, input);
});

test("parseYouTubeId rejects everything else", () => {
  for (const input of [
    "", "hello", `${ID}4`, ID.slice(1), `https://vimeo.com/${ID}`, `https://example.com/watch?v=${ID}`,
    `https://youtube.com.example.com/watch?v=${ID}`, `https://youtube.com@example.com/watch?v=${ID}`,
    `https://notyoutube.com/watch?v=${ID}`, `https://example.com/?u=https://youtu.be/${ID}`, `javascript:${ID}`,
    `ftp://youtu.be/${ID}`, "https://www.youtube.com/", "https://www.youtube.com/watch?v=short", `https://www.youtube.com/@${ID}`,
    `https://youtu.be/${ID}4`, "https://www.youtube.com/embed/videoseries?list=PL123", `<iframe src="https://youtu.be/${ID}">`,
  ]) assert.equal(parseYouTubeId(input), null, input);
});

// --- Messages ---

test("a lost connection never claims that a change was or wasn't saved; a refusal says nothing changed", () => {
  assert.match(saveError(failure(OFFLINE)), /can't connect.*couldn't confirm/);
  assert.match(saveError(failure("permission-denied")), /^Nothing was changed\..*administrator/);
  assert.match(saveError(failure("internal")), /couldn't confirm/);
  assert.match(readError(failure(OFFLINE)), /can't connect/);
  for (const say of [saveError, readError]) assert.doesNotMatch(say(failure("internal")), /write to us|internal/);
});
