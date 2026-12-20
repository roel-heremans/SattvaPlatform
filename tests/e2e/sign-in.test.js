import assert from "node:assert/strict";
import { until } from "./helpers/browser.js";
import { PASSWORD, confirmByEmail, continueAddress, emailsTo, makeAccount, memberOf } from "./helpers/emulators.js";
import {
  createAccount, enterAs, fillSignIn, headerLink, joinAs, signInAddress, signOut, signOutElsewhere,
} from "./helpers/flows.js";
import { scenario } from "./helpers/scenario.js";
import { ROOT, example, site } from "./helpers/site-server.js";

const ticked = (tab, box) => tab.run((id) => document.querySelector(id).checked, box);

scenario("create an account, confirm it, finish it and come back to the page", async (tab) => {
  const email = "ann@example.com";
  const page = `${example.page}?x=1&y=2#main`;
  await createAccount(tab, email, page);
  assert.equal(await memberOf(email), undefined, "nothing is stored before the address is confirmed");

  await tab.click("#confirmed-button");
  await tab.message("#confirm-message", /isn't confirmed yet/);
  await tab.click("#resend-button");
  await tab.message("#confirm-message", /We have sent/);
  const emails = await emailsTo(email, "VERIFY_EMAIL");
  assert.equal(emails.length, 2);
  const back = continueAddress(emails[1]);
  assert.equal(back.origin + back.pathname, `${site.base}sign-in/`);
  assert.equal(back.searchParams.get("return"), ROOT + page);

  await confirmByEmail(email);
  await tab.click("#confirmed-button");
  await tab.heading("Finish your account");
  assert.equal(await ticked(tab, "#finish-permission"), false, "permission is never ticked beforehand");
  await tab.type("#finish-name", "   ");
  await tab.click("#finish-form button");
  assert.equal(await tab.run(() => document.getElementById("finish-form").checkValidity()), false);
  await tab.type("#finish-name", " <b>Ann</b> ");
  await tab.click("#finish-form button");
  await tab.at(page);
  assert.equal(await headerLink(tab), "Account");
  const member = await memberOf(email);
  assert.equal(member.name.stringValue, "<b>Ann</b>");
  assert.equal(member.contactOk.booleanValue, false);
});

scenario("change the name and the contact permission on the account page", async (tab) => {
  const email = "ann@example.com";
  await joinAs(tab, email);
  const first = await memberOf(email);
  await tab.go("account/");
  await tab.heading("Your account");
  await tab.type("#account-name", "Anna");
  await tab.click("#details-form button");
  await tab.message("#details-form .message", /saved/);
  const renamed = await memberOf(email);
  assert.equal(renamed.name.stringValue, "Anna");
  assert.deepEqual(renamed.contactOkAt, first.contactOkAt, "the date belongs to the permission only");

  for (const wanted of [true, false]) {
    await tab.click("#account-permission");
    await tab.click("#details-form button");
    await until(async () => (await memberOf(email)).contactOk.booleanValue === wanted, `permission ${wanted}`);
    await tab.message("#details-form .message", /saved/);
  }
  const last = await memberOf(email);
  assert.notDeepEqual(last.contactOkAt, first.contactOkAt);
  assert.deepEqual(last.createdAt, first.createdAt);
});

scenario("sign out; wrong details say the same for everyone; sign in comes back", async (tab) => {
  const email = "ann@example.com";
  await enterAs(tab, email);
  await tab.go(signInAddress().replace(/return=.*/, `return=${encodeURIComponent("//evil.example")}`));
  await tab.at(""); // never to another site
  await signOut(tab);
  assert.equal(await headerLink(tab), "Sign in");

  await tab.go("account/");
  const answers = [];
  for (const address of [email, "nobody@example.com"]) {
    await fillSignIn(tab, address, "wrongwrong");
    answers.push(await tab.message("#sign-in-form .message", /match/));
  }
  assert.equal(answers[0], answers[1]);
  await fillSignIn(tab, email);
  await tab.at("account/");
  await tab.heading("Your account");
});

scenario("the link in the email, opened in the same browser: the old sign-in token is renewed", async (tab) => {
  const email = "bea@example.com";
  await createAccount(tab, email, example.page);
  await tab.page.goto((await emailsTo(email, "VERIFY_EMAIL"))[0].oobLink);
  await tab.go(signInAddress(example.page));
  await tab.heading("Finish your account");
  await tab.type("#finish-name", "Bea");
  await tab.click("#finish-permission");
  await tab.click("#finish-form button");
  await tab.at(example.page);
  assert.equal((await memberOf(email)).contactOk.booleanValue, true);
});

scenario("an address that has an account; a new password says the same for everyone", async (tab) => {
  const email = "bea@example.com";
  await makeAccount(email);
  await tab.go("sign-in/#create");
  await tab.heading("Create your account");
  await tab.type("#create-email", email);
  await tab.type("#create-password", PASSWORD);
  await tab.click("#create-form button");
  await tab.message("#create-form .message", /already/);

  await tab.go(`${signInAddress(example.page)}#reset`);
  await tab.heading("Choose a new password");
  const answers = [];
  for (const address of [email, "nobody@example.com"]) {
    await tab.type("#reset-email", address);
    await tab.click("#reset-form button");
    answers.push((await tab.message("#reset-form .message", new RegExp(`for ${address}, we have sent`))).replace(address, ""));
  }
  assert.equal(answers[0], answers[1]);
  const [message] = await emailsTo(email, "PASSWORD_RESET");
  assert.equal(continueAddress(message).searchParams.get("return"), ROOT + example.page);
});

scenario("another account in another tab: no old message, no email to the wrong account", async (tab, visitor) => {
  await createAccount(tab, "max@example.com");
  await makeAccount("noa@example.com", { confirmed: false });
  const other = await signOutElsewhere(visitor);
  await tab.heading("Create your account");
  await tab.click('a[href="#sign-in"]');
  await fillSignIn(tab, "noa@example.com");
  await tab.heading("Confirm your email address");
  assert.equal(await tab.text("#confirm-message"), "");
  const answer = await other.run((root) => import(`${root}assets/js/firebase.js`)
    .then((firebase) => firebase.sendConfirmation("someone-else", root)).then(() => "sent", (error) => error.code), ROOT);
  assert.equal(answer, "auth/no-current-user");
  assert.equal((await emailsTo("noa@example.com", "VERIFY_EMAIL")).length, 0);
});

scenario("finishing: the last contact choice wins when the first answer got lost", async (tab) => {
  const email = "ida@example.com";
  await createAccount(tab, email);
  await confirmByEmail(email);
  await tab.click("#confirmed-button");
  await tab.heading("Finish your account");
  await tab.type("#finish-name", "Ida");
  await tab.click("#finish-permission");
  tab.loseAnswers(/documents:commit/);
  await tab.click("#finish-form button");
  await tab.message("#finish-form .message", /can't connect/);
  assert.equal((await memberOf(email)).contactOk.booleanValue, true);

  await tab.click("#finish-permission");
  tab.block(/documents:commit/);
  await tab.click("#finish-form button");
  await tab.message("#finish-form .message", /can't connect/);
  assert.ok(await tab.visible("#finish-form"));
  tab.repair();
  await tab.click("#finish-form button");
  await tab.at("");
  assert.equal((await memberOf(email)).contactOk.booleanValue, false);
});

scenario("the confirmation email can't be sent: says so, and sending again works", async (tab) => {
  await tab.go("sign-in/#create");
  await tab.heading("Create your account");
  tab.block(/accounts:sendOobCode/);
  await tab.type("#create-email", "dee@example.com");
  await tab.type("#create-password", PASSWORD);
  await tab.click("#create-form button");
  await tab.heading("Confirm your email address");
  await tab.message("#confirm-message", /can't connect/);
  tab.repair();
  await tab.click("#resend-button");
  await tab.message("#confirm-message", /We have sent/);
});

scenario("Firebase's code can't load: a plain message, and Try again works", async (tab) => {
  tab.block(/gstatic\.com/);
  await tab.go("sign-in/");
  await tab.message("#problem-message", /can't connect/);
  tab.repair();
  await tab.click("#retry-button");
  await tab.waitFor("#sign-in-form");
});
