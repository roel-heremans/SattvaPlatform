// Every page and state at phone and computer width, also with text twice as large. Look at the
// pictures in test-results/e2e/look-*.png too: not everything that looks wrong can be measured.
import assert from "node:assert/strict";
import { invite, makeAccount, putMember } from "./helpers/emulators.js";
import { adminAs, createAccount, enterAs, fillSignIn, saveVideo, signInAddress, signOut } from "./helpers/flows.js";
import { checkLayout } from "./helpers/layout.js";
import { scenario } from "./helpers/scenario.js";
import { example, site } from "./helpers/site-server.js";

const LONG_EMAIL = "a-very-long-first-name.and-a-long-family-name@subdomain.example.com";
const limit = 120000;

scenario("layout: the pages for everyone", async (tab) => {
  for (const [name, page] of [["home", ""], ["program", `${example.program}/`], ["safety", `${example.program}/safety/`], ["privacy", "privacy/"], ["breathe", "breathe/"]]) {
    await tab.go(page);
    await checkLayout(tab, name);
  }
}, { limit });

scenario("layout: Breathe while paused", async (tab) => {
  await tab.page.clock.install();
  await tab.go("breathe/");
  await tab.click("#breathe-begin");
  await tab.page.clock.runFor(1000); // a tap right after Begin is taken as part of it
  await tab.click("#breathe-surface");
  await tab.waitFor("#breathe-controls");
  await checkLayout(tab, "breathe-paused");
}, { limit });

scenario("layout: Breathe for a member: the seven practices, Breath of Fire's tick, its pumps, a paused wave", async (tab) => {
  await enterAs(tab, "breathes@example.com");
  await tab.page.clock.install();
  await tab.go("breathe/");
  await tab.waitFor('[data-practice="box"]:not(.breathe-locked)');
  await tab.page.check('input[name="choice"][value="breath-of-fire/gentle"]');
  await checkLayout(tab, "breathe-member");
  await tab.page.check("#breathe-confirm");
  await tab.click("#breathe-begin");
  await tab.page.clock.runFor(3000);
  await checkLayout(tab, "breathe-fire");
  await tab.click("#breathe-surface");
  await tab.click("#breathe-stop");
  await tab.page.check('input[name="choice"][value="bhramari/full"]');
  await tab.click("#breathe-begin");
  await tab.page.clock.runFor(5000);
  await tab.click("#breathe-surface");
  await tab.waitFor("#breathe-controls");
  await checkLayout(tab, "breathe-wave-paused");
}, { limit });

scenario("layout: sign-in page", async (tab) => {
  await tab.go("sign-in/");
  await tab.heading("Sign in");
  await checkLayout(tab, "sign-in");
  await fillSignIn(tab, "nobody@example.com", "wrongwrong");
  await tab.message("#sign-in-form .message", /match/);
  await checkLayout(tab, "sign-in-wrong");
  await tab.go("sign-in/#create");
  await tab.heading("Create your account");
  await checkLayout(tab, "sign-in-create");
  await tab.go("sign-in/#reset");
  await tab.heading("Choose a new password");
  await checkLayout(tab, "sign-in-reset");
  await createAccount(tab, LONG_EMAIL);
  await checkLayout(tab, "sign-in-confirm");
  tab.block(/gstatic\.com/);
  await tab.go("sign-in/");
  await tab.view("problem");
  await checkLayout(tab, "sign-in-problem");
  await tab.go(`${site.unconfigured}sign-in/`);
  await tab.view("unavailable");
  await checkLayout(tab, "sign-in-unavailable");
}, { limit });

scenario("layout: the menu stays on one row on a phone, also when signed in", async (tab) => {
  const rows = async () => {
    await tab.page.setViewportSize({ width: 390, height: 844 });
    await tab.run(() => document.fonts.ready.then(() => true));
    return tab.run(() => new Set([...document.querySelectorAll(".site-header nav a")].map((link) => link.offsetTop)).size);
  };
  await tab.go("");
  assert.equal(await rows(), 1);
  await enterAs(tab, "ann@example.com");
  assert.equal(await rows(), 1);
});

scenario("layout: finishing, and the account page", async (tab) => {
  await makeAccount(LONG_EMAIL, { finished: false });
  await tab.go(signInAddress("account/"));
  await fillSignIn(tab, LONG_EMAIL);
  await tab.heading("Finish your account");
  await checkLayout(tab, "sign-in-finish");
  await tab.go("account/");
  await tab.heading("Your account");
  await checkLayout(tab, "account-unfinished");
  await tab.click("#finish-link");
  await tab.heading("Finish your account");
  await tab.type("#finish-name", "Test");
  await tab.click("#finish-form button");
  await tab.at("account/");
  await tab.heading("Your account");
  await checkLayout(tab, "account");
  await tab.click('a[href="#delete"]');
  await tab.heading("Delete your account");
  await checkLayout(tab, "account-delete");
  await signOut(tab);
  await checkLayout(tab, "account-signed-out");
}, { limit });

scenario("layout: the session page in every state", async (tab) => {
  const look = async (view) => {
    await tab.go(example.page);
    await tab.view(view);
    await checkLayout(tab, `session-${view}`);
  };
  await look("signed-out");
  await createAccount(tab, LONG_EMAIL);
  await look("unconfirmed");
  await signOut(tab);
  await makeAccount("unfinished@example.com", { finished: false });
  await tab.go(signInAddress());
  await fillSignIn(tab, "unfinished@example.com");
  await tab.heading("Finish your account");
  await look("unfinished");
  await signOut(tab);
  await enterAs(tab, `member-${LONG_EMAIL}`);
  await look("not-invited");
  await invite(`member-${LONG_EMAIL}`);
  await look("no-video");
  await saveVideo();
  await look("allowed");
  await tab.click("#play-button");
  await tab.view("player");
  await checkLayout(tab, "session-player");
  tab.block(/:8080/);
  await look("problem");
}, { limit });

scenario("layout: the admin page", async (tab) => {
  await tab.go("admin/");
  await tab.view("signed-out");
  await checkLayout(tab, "admin-signed-out");
  await enterAs(tab, LONG_EMAIL, "admin/");
  await tab.view("not-admin");
  await checkLayout(tab, "admin-not-admin");
  await signOut(tab);
  await invite(LONG_EMAIL);
  await invite("ann@example.com");
  await putMember("ann", { name: "Ann", email: "ann@example.com", contactOk: true });
  await putMember("long", { name: "Anna-Wilhelmina van den Heuvel-Oudenaarden", email: `x${LONG_EMAIL}` });
  await saveVideo();
  await adminAs(tab, "boss@example.com");
  await checkLayout(tab, "admin-tools");

  await tab.press("Remove", `#invite-list li:has-text("ann@example.com")`);
  await checkLayout(tab, "admin-question");
  await tab.press("No, go back", "#invite-list");
  tab.block(/documents:/);
  await tab.press("Open to everyone", "#access-list .admin-item:first-child");
  await tab.press("Yes, open to everyone", "#access-list .admin-item:first-child");
  await tab.message("#access-list .admin-item:first-child [data-status]", /We don't know/);
  await checkLayout(tab, "admin-unknown");
}, { limit });
