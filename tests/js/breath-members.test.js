import assert from "node:assert/strict";
import { test } from "node:test";
import { inAppBrowser, isMember, returnChoice, unlockAddress } from "../../assets/js/breath/members.js";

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

const UA = {
  instagram: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 339.0.3.12.91 (iPhone14,5; iOS 17_5; en_US)",
  facebook: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.40.97;FBBV/123]",
  facebookAndroid: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/470.0.0.40.97;]",
  safari: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  chrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36",
  firefox: "Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0",
};

test("Instagram's and Facebook's own browsers are recognised; the phone's browsers are not", () => {
  for (const name of ["instagram", "facebook", "facebookAndroid"]) assert.equal(inAppBrowser(UA[name]), true, name);
  for (const name of ["safari", "chrome", "firefox"]) assert.equal(inAppBrowser(UA[name]), false, name);
  assert.equal(inAppBrowser(undefined), false);
});
