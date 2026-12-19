import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveAccess } from "../../assets/js/access.js";

const VIDEO = { youtubeId: "FAKE_ID-123" };
const failure = (code) => Object.assign(new Error("no"), { code });

/** Runs resolveAccess with fakes. `video` is a list of answers; errors in it are thrown. */
async function check({ user = {}, member = { name: "Ann" }, video = [VIDEO], refresh } = {}) {
  const calls = [];
  const answer = (value) => {
    if (value instanceof Error) throw value;
    return value;
  };
  const person = user && {
    uid: "u1", emailVerified: true, ...user,
    getIdToken: async (force) => { calls.push(`token ${force}`); return answer(refresh); },
  };
  const result = await resolveAccess({
    user: person,
    getMember: async (uid) => { calls.push(`member ${uid}`); return answer(member); },
    getVideo: async () => { calls.push("video"); return answer(video.shift()); },
  });
  return { result, calls };
}

test("signed out: nothing is fetched", async () => {
  assert.deepEqual(await check({ user: null }), { result: { state: "signed-out" }, calls: [] });
});

test("unconfirmed address: nothing is fetched", async () => {
  assert.deepEqual(await check({ user: { emailVerified: false } }), { result: { state: "unconfirmed" }, calls: [] });
});

test("no member record: the account is unfinished, and the video isn't asked for", async () => {
  assert.deepEqual(await check({ member: null }), { result: { state: "unfinished" }, calls: ["member u1"] });
});

test("allowed, with the video", async () => {
  assert.deepEqual(await check(), {
    result: { state: "allowed", youtubeId: VIDEO.youtubeId }, calls: ["member u1", "video"],
  });
});

test("allowed, but there is no video yet", async () => {
  assert.deepEqual((await check({ video: [null] })).result, { state: "no-video" });
});

test("denied again with a new token: not invited", async () => {
  const { result, calls } = await check({ video: [failure("permission-denied"), failure("permission-denied")] });
  assert.deepEqual(result, { state: "not-invited" });
  assert.deepEqual(calls, ["member u1", "video", "token true", "video"]);
});

test("denied because the token was out of date: a new one is fetched once and the video is there", async () => {
  const { result } = await check({ video: [failure("permission-denied"), VIDEO] });
  assert.deepEqual(result, { state: "allowed", youtubeId: VIDEO.youtubeId });
  const empty = await check({ video: [failure("permission-denied"), null] });
  assert.deepEqual(empty.result, { state: "no-video" });
});

test("any other failure is an error, never 'not invited'", async () => {
  const lost = failure("auth/network-request-failed");
  const denied = failure("permission-denied");
  for (const [given, error] of [
    [{ video: [lost] }, lost],
    [{ video: [denied, lost] }, lost],
    [{ video: [denied], refresh: lost }, lost],
    [{ member: lost }, lost],
    [{ member: denied }, denied], // your own record is always readable, so this says nothing about invites
  ]) {
    assert.deepEqual((await check(given)).result, { state: "error", error });
  }
});
