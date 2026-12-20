// Google sign-in, with the emulator's window in place of Google's own.
import assert from "node:assert/strict";
import { accountOf, memberOf } from "./helpers/emulators.js";
import { headerLink, inGoogleWindow, joinWithGoogle } from "./helpers/flows.js";
import { scenario } from "./helpers/scenario.js";
import { example } from "./helpers/site-server.js";

const toDelete = async (tab) => {
  await tab.go("account/");
  await tab.heading("Your account");
  await tab.click('a[href="#delete"]');
  await tab.heading("Delete your account");
};

scenario("Google: finish once, come back, then delete with a failure and a second try", async (tab) => {
  const email = "gus@example.com";
  await joinWithGoogle(tab, email, example.page);
  assert.equal(await tab.value("#finish-name"), "Gus Example");
  assert.equal(await tab.run(() => document.getElementById("finish-permission").checked), false);
  await tab.click("#finish-form button");
  await tab.at(example.page);

  await toDelete(tab);
  await tab.click('a[href="#account"]');
  await tab.heading("Your account");
  await tab.click('a[href="#delete"]');
  await tab.heading("Delete your account");
  tab.block(/accounts:delete/);
  await inGoogleWindow(tab, () => tab.click("#delete-form button"), email);
  await tab.message("#delete-form .message", /details have been deleted.*try again/i);
  assert.equal(await memberOf(email), undefined);
  assert.ok(await accountOf(email));

  await tab.go("account/");
  await tab.heading("Your account");
  await tab.waitFor("#finish-link");
  tab.repair();
  await toDelete(tab);
  await inGoogleWindow(tab, () => tab.click("#delete-form button"), email);
  await tab.heading("Your account is deleted");
  assert.equal(await accountOf(email), undefined);
  assert.equal(await headerLink(tab), "Sign in");
}, { needsGoogle: true });

scenario("delete with Google: the answer gets lost, and nothing invites to create the account again", async (tab) => {
  const email = "kim@example.com";
  await joinWithGoogle(tab, email);
  await tab.click("#finish-form button");
  await tab.at("");
  await toDelete(tab);
  tab.loseAnswers(/accounts:delete/);
  await inGoogleWindow(tab, () => tab.click("#delete-form button"), email);
  await tab.heading("You are signed out");
  await tab.message("#ended-message", /most likely.*write to us/);
  assert.equal(await tab.visible("#ended-sign-in"), false);
  assert.ok(await tab.visible("#ended-home"));
  assert.equal(await accountOf(email), undefined);
}, { needsGoogle: true });

scenario("the code for Google's window can't load: says so", async (tab) => {
  tab.block(/apis\.google\.com/);
  await tab.go("sign-in/");
  await tab.heading("Sign in");
  await tab.click("#google-button");
  await tab.message("#google-message", /can't connect/);
});
