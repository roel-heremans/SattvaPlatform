import assert from "node:assert/strict";
import { test } from "node:test";
import { isMember, returnChoice, unlockAddress } from "../../assets/js/breath/members.js";

const PRACTICES = [
  { id: "4-7-8", free: true }, { id: "viloma", free: true },
  { id: "box", free: false }, { id: "breath-of-fire", free: false, confirm: "None of these apply to me" },
];
const user = (emailVerified = true) => ({ uid: "u1", emailVerified });

test("a member: signed in, email confirmed, and a member record", async () => {
  assert.equal(await isMember({ user: user(), getMember: async () => ({ name: "Ann" }) }), true);
});

test("not a member: nobody signed in, unconfirmed, no record, or any error", async () => {
  assert.equal(await isMember({ user: null, getMember: async () => ({}) }), false);
  assert.equal(await isMember({ user: user(false), getMember: async () => ({}) }), false);
  assert.equal(await isMember({ user: user(), getMember: async () => null }), false);
  assert.equal(await isMember({ user: user(), getMember: async () => { throw new Error("offline"); } }), false);
});

test("coming back from sign-up: the members' practice named in the address, never Breath of Fire", () => {
  assert.equal(returnChoice("#box", PRACTICES), "box/gentle");
  for (const hash of ["#breath-of-fire", "#nope", "#4-7-8", "", "#"]) assert.equal(returnChoice(hash, PRACTICES), null, hash);
});

test("the way to sign up from a box: create an account, then back to Breathe at that box", () => {
  assert.equal(unlockAddress("/SattvaPlatform/", "box"), "/SattvaPlatform/sign-in/?return=%2FSattvaPlatform%2Fbreathe%2F%23box#create");
  assert.equal(unlockAddress("/SattvaPlatform/", ""), "/SattvaPlatform/sign-in/?return=%2FSattvaPlatform%2Fbreathe%2F#create");
});
