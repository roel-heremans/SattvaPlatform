import assert from "node:assert/strict";
import { until } from "./helpers/browser.js";
import { PASSWORD, accountOf, makeAccount, memberOf } from "./helpers/emulators.js";
import { enterAs, fillSignIn, headerLink, signOutElsewhere } from "./helpers/flows.js";
import { scenario } from "./helpers/scenario.js";

const MESSAGE = "#delete-form .message";

/** Signs in with a new account and opens the delete view. */
async function readyToDelete(tab, email, options) {
  await enterAs(tab, email, "account/", options);
  await tab.heading("Your account");
  await tab.click('a[href="#delete"]');
  await tab.heading("Delete your account");
}

async function tryToDelete(tab, password = PASSWORD) {
  await tab.type("#delete-password", password);
  await tab.click("#delete-form button");
}

/** The last view may link only to the home page and the contact address. */
async function onlyWaysOut(tab) {
  const links = await tab.page.locator("[data-view=ended] a").filter({ visible: true }).evaluateAll((all) => all.map((link) => link.getAttribute("href")));
  assert.equal(links.length, 2);
  assert.match(links[0], /^mailto:/);
  assert.equal(links[1], "../");
}

scenario("delete: a wrong password or a lost database deletes nothing, then both records go", async (tab) => {
  const email = "bea@example.com";
  await readyToDelete(tab, email);
  await tryToDelete(tab, "wrongwrong");
  await tab.message(MESSAGE, /Nothing has been deleted/);
  assert.ok(await memberOf(email));
  tab.block(/127\.0\.0\.1:8080/);
  await tryToDelete(tab);
  await tab.message(MESSAGE, /couldn't confirm that your details/);
  assert.ok(await memberOf(email));
  assert.ok(await accountOf(email));
  tab.repair();
  await tryToDelete(tab);
  await tab.heading("Your account is deleted");
  assert.equal(await memberOf(email), undefined);
  assert.equal(await accountOf(email), undefined);
});

scenario("delete again after the sign-in account stayed: a wrong password doesn't claim that nothing was deleted", async (tab) => {
  const email = "eve@example.com";
  await readyToDelete(tab, email);
  tab.block(/accounts:delete/);
  await tryToDelete(tab);
  await tab.message(MESSAGE, /^Your details have been deleted/);
  tab.repair();
  await tryToDelete(tab, "wrongwrong");
  const says = await tab.message(MESSAGE, /password isn't right/);
  assert.match(says, /details have been deleted, but your sign-in account may still/);
  assert.doesNotMatch(says, /Nothing|email|Google/);
  await tryToDelete(tab);
  await tab.heading("Your account is deleted");
  assert.equal(await accountOf(email), undefined);
});

scenario("delete again after the answer about the details got lost", async (tab) => {
  const email = "fay@example.com";
  await readyToDelete(tab, email);
  tab.loseAnswers(/documents:commit/);
  await tryToDelete(tab);
  await tab.message(MESSAGE, /couldn't confirm that your details.*can't connect/);
  assert.equal(await memberOf(email), undefined);
  tab.repair();
  await tryToDelete(tab, "wrongwrong");
  await tab.message(MESSAGE, /isn't right.*may already have been deleted/);
  await tryToDelete(tab);
  await tab.heading("Your account is deleted");
});

scenario("delete: Keep my account is hidden while it runs and works afterwards, also after Back", async (tab) => {
  const email = "lea@example.com";
  await readyToDelete(tab, email);
  assert.ok(await tab.visible("#keep-link a"));
  const held = tab.hold(/documents:commit/);
  await tryToDelete(tab);
  await until(() => held.count, "the held request");
  assert.equal(await tab.visible("#keep-link a"), false);
  await tab.run(() => history.back());
  await until(() => tab.run(() => location.hash !== "#delete"), "back");
  await held.fail();
  await tab.message(MESSAGE, /couldn't confirm.*can't connect/);
  await tab.click("#keep-link a");
  await tab.heading("Your account");
  assert.ok(await tab.visible("#details-form"));
  assert.ok(await memberOf(email));
});

scenario("delete: the account is gone but the answer got lost", async (tab) => {
  const email = "gil@example.com";
  await readyToDelete(tab, email);
  tab.loseAnswers(/accounts:delete/);
  await tryToDelete(tab);
  await tab.heading("You are signed out");
  await tab.message("#ended-message", /details have been deleted, and most likely.*write to us/);
  await onlyWaysOut(tab);
  assert.equal(await accountOf(email), undefined);
  assert.equal(await headerLink(tab), "Sign in");
});

scenario("delete: signed out in another tab after a failure halfway", async (tab, visitor) => {
  await readyToDelete(tab, "hal@example.com");
  tab.block(/accounts:delete/);
  await tryToDelete(tab);
  await tab.message(MESSAGE, /^Your details have been deleted/);
  await signOutElsewhere(visitor);
  await tab.heading("You are signed out");
  await tab.message("#ended-message", /details have been deleted, but we couldn't confirm that your sign-in account was\. Please write to us and we will check\./);
  await onlyWaysOut(tab);
});

scenario("someone who hasn't confirmed their address can change account and delete", async (tab) => {
  const email = "cas@example.com";
  await makeAccount(email, { confirmed: false });
  await tab.go("sign-in/");
  await fillSignIn(tab, email);
  await tab.heading("Confirm your email address");
  await tab.click("#other-account-button");
  await fillSignIn(tab, email);
  await tab.heading("Confirm your email address");
  assert.equal(await tab.text("#confirm-message"), "");
  await tab.go("account/");
  await tab.heading("Your account");
  await tab.click('a[href="#delete"]');
  await tab.heading("Delete your account");
  await tryToDelete(tab);
  await tab.heading("Your account is deleted");
  assert.equal(await accountOf(email), undefined);
});
