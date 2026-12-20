// The admin page when answers get lost, saves hang, or someone else signs in meanwhile.
import assert from "node:assert/strict";
import { until, wait } from "./helpers/browser.js";
import { invite, makeAccount, read } from "./helpers/emulators.js";
import { FAKE_VIDEO, OTHER_FAKE_VIDEO, adminAs, saveVideo, signInAs, signOutElsewhere } from "./helpers/flows.js";
import { scenario } from "./helpers/scenario.js";
import { example } from "./helpers/site-server.js";

const SAVES = /documents:commit/;
const LISTS = /documents:runQuery/;
const GIVES_UP = 20000; // the page itself gives up after 15 seconds
const VIDEO = "#video-list .admin-item:first-child";
const ACCESS = "#access-list .admin-item:first-child";
const UNKNOWN = /We don't know whether/;

const status = (row) => `${row} [data-status]`;
const message = (row) => `${row} .message`;
const savedAccess = async () => (await read(example.access))?.access.stringValue;

async function addInvites(tab, text) {
  await tab.type("#invite-emails", text);
  await tab.click("#invite-form [type=submit]");
}

async function open(tab, row = ACCESS) {
  await tab.press("Open to everyone", row);
  await tab.press("Yes, open to everyone", row);
}

async function saveLink(tab, link, row = VIDEO) {
  await tab.type(`${row} input`, link);
  await tab.press("Save link", row);
}

/** The row says that its state is unknown, and only offers to reload. */
async function isLocked(tab, row) {
  await tab.message(status(row), UNKNOWN);
  const buttons = await tab.page.locator(`${row} button`).filter({ visible: true }).allInnerTexts();
  assert.deepEqual(buttons, ["Reload this page"]);
}

async function reload(tab, row) {
  await tab.run(() => { window.old = true; });
  await tab.press("Reload this page", row);
  await until(() => tab.run(() => !window.old), "the page is loaded again");
  await tab.view("tools");
}

scenario("admin: a lost answer: the page shows what is saved, or that it is unknown", async (tab) => {
  await invite("keep@example.com");
  await adminAs(tab, "boss@example.com");
  tab.loseAnswers(SAVES);
  await addInvites(tab, "lost@example.com");
  await tab.message("#invite-form .message", /^1 address added\.$/); // the list tells
  assert.ok(await read("invites/lost@example.com"));
  await open(tab);
  await tab.message(message(ACCESS), /shows what is saved now/);
  await tab.message(status(ACCESS), /^Open to everyone/);
  assert.equal(await savedAccess(), "open");

  tab.repair();
  tab.block(SAVES);
  await addInvites(tab, "off@example.com keep@example.com");
  assert.match(await tab.message("#invite-form .message", /Not saved/),
    /^No addresses added\. Already invited: keep@example\.com\. Not saved: off@example\.com\..*can't connect/);
  assert.equal(await tab.value("#invite-emails"), "off@example.com");
  await saveLink(tab, FAKE_VIDEO);
  await tab.message(message(VIDEO), /shows what is saved now/);
  await tab.message(status(VIDEO), /No link saved yet/);
  assert.equal(await tab.value(`${VIDEO} input`), FAKE_VIDEO);

  tab.repair();
  await tab.press("Go back to invite only", ACCESS);
  await tab.message(message(ACCESS), /now by invitation/);
  tab.loseAnswers(/documents:/);
  await open(tab);
  await tab.message(message(ACCESS), /couldn't confirm.*reload/);
  assert.equal(await savedAccess(), "open");
  await isLocked(tab, ACCESS);
  tab.repair();
  await reload(tab, ACCESS);
  await tab.message(status(ACCESS), /^Open to everyone/);
});

scenario("admin: saves and a copy that hang give up after 15 seconds; late answers change nothing", async (tab) => {
  await adminAs(tab, "boss@example.com");
  const everything = () => tab.run(() => [...document.querySelectorAll("[data-view=tools] .message, [data-status], #invite-count, #member-count, #invite-list, #member-list")]
    .map((part) => part.innerText).join("|"));
  const held = tab.hold(SAVES);
  const started = Date.now();
  await open(tab);
  await addInvites(tab, "late@example.com");
  await saveLink(tab, FAKE_VIDEO);
  await until(() => held.count >= 3, "three held saves");
  await tab.message(message(ACCESS), /couldn't confirm.*reload/, GIVES_UP);
  await tab.message("#invite-form .message", /couldn't confirm whether these were saved: late@example\.com.*reload/, GIVES_UP);
  await tab.message(message(VIDEO), /couldn't confirm.*reload/, GIVES_UP);
  const took = Date.now() - started;
  assert.ok(took > 14000 && took < 20000, `gave up after ${took} ms`);
  assert.equal(await tab.text("#invite-count"), "?");
  assert.equal(await tab.run(() => document.getElementById("invite-emails").readOnly), false);
  await isLocked(tab, ACCESS);
  await isLocked(tab, VIDEO);

  const before = await everything();
  await held.letGo();
  await until(async () => await savedAccess() && await read(example.video) && await read("invites/late@example.com"), "the late saves arrive");
  await wait(500);
  assert.equal(await everything(), before);
  await tab.click("#invite-form [type=submit]");
  await tab.message("#invite-form .message", /Already invited: late@example\.com/);
  await isLocked(tab, ACCESS);

  const lists = tab.hold(LISTS);
  await tab.click("#copy-button");
  await tab.message("#copy-message", /^Nothing was copied.*can't connect/, GIVES_UP);
  const copyGaveUp = await everything();
  await lists.letGo();
  await wait(500);
  assert.equal(await everything(), copyGaveUp);
}, { limit: 90000 });

scenario("admin: a late \"open\" can't undo a later choice: the row is locked until a reload", async (tab, visitor) => {
  const second = "#access-list .admin-item:last-child";
  const otherVideo = "#video-list .admin-item:last-child";
  // A second program, put in the page's data before its script runs.
  await visitor.context.addInitScript(() => document.addEventListener("readystatechange", () => {
    const catalog = document.getElementById("catalog");
    if (document.readyState !== "interactive" || !catalog) return;
    const all = JSON.parse(catalog.textContent);
    all.push({ ...all[0], program: "second", programTitle: "Second program", session: "one", sessionTitle: "One" });
    catalog.textContent = JSON.stringify(all);
  }));
  await adminAs(tab, "boss@example.com");
  const held = tab.hold(SAVES);
  await open(tab);
  await open(tab); // waits for the first one
  await saveLink(tab, FAKE_VIDEO);
  await until(() => held.count >= 2, "the held saves");
  await tab.message(status(ACCESS), UNKNOWN, GIVES_UP);
  await tab.message(status(VIDEO), UNKNOWN, GIVES_UP);
  await isLocked(tab, ACCESS);
  await isLocked(tab, VIDEO);
  await tab.message(message(ACCESS), /reload/);
  assert.equal(held.count, 2, "the second open was sent");

  held.stop(); // the first saves still hang, other ones work
  await open(tab, second);
  await tab.message(message(second), /now open/);
  assert.equal((await read("programs/second")).access.stringValue, "open");
  await saveLink(tab, OTHER_FAKE_VIDEO, otherVideo);
  await tab.message(message(otherVideo), /saved/);
  await isLocked(tab, ACCESS); // also after the lists were read again
  await isLocked(tab, VIDEO);

  await held.letGo();
  await until(async () => await savedAccess() && await read(example.video), "the late saves arrive");
  await isLocked(tab, ACCESS);
  await reload(tab, ACCESS);
  await tab.message(status(ACCESS), /^Open to everyone/);
  await tab.message(status(VIDEO), /A link is saved/);
  await tab.press("Go back to invite only", ACCESS);
  await tab.message(message(ACCESS), /now by invitation/);
  assert.equal(await savedAccess(), "invite");
}, { limit: 90000 });

scenario("admin: someone else signs in while saves hang: their rows are locked too, without the old messages", async (tab, visitor) => {
  await makeAccount("second@example.com", { admin: true });
  await adminAs(tab, "first@example.com");
  const held = tab.hold(SAVES);
  await open(tab);
  await saveLink(tab, FAKE_VIDEO);
  await until(() => held.count >= 2, "the held saves");
  const other = await signOutElsewhere(visitor);
  await tab.view("signed-out");
  await signInAs(other, "second@example.com", "admin/");
  await tab.view("tools");
  assert.equal(await tab.text("[data-view=tools] [data-user-email]"), "second@example.com");
  await tab.message(status(ACCESS), /^By invitation/);

  await tab.message(status(ACCESS), UNKNOWN, GIVES_UP);
  await tab.message(status(VIDEO), UNKNOWN, GIVES_UP);
  await isLocked(tab, ACCESS);
  await isLocked(tab, VIDEO);
  for (const row of [ACCESS, VIDEO]) assert.equal(await tab.text(message(row)), "");

  await held.letGo();
  await until(async () => await savedAccess() && await read(example.video), "the late saves arrive");
  await reload(tab, ACCESS);
  await tab.message(status(ACCESS), /^Open to everyone/);
}, { limit: 90000 });

scenario("admin: saves that hang while nobody is signed in lock the rows of who comes next", async (tab, visitor) => {
  await adminAs(tab, "first@example.com");
  const held = tab.hold(SAVES);
  await open(tab);
  await until(() => held.count, "the held save");
  const other = await signOutElsewhere(visitor);
  await tab.view("signed-out");
  await wait(16000); // the page gives up on the save
  await signInAs(other, "first@example.com", "admin/");
  await tab.view("tools");
  await isLocked(tab, ACCESS);
  await held.fail();
}, { limit: 90000 });

scenario("admin: a locked row moves focus to its heading, and its reload needs a connection", async (tab) => {
  await adminAs(tab, "boss@example.com");
  tab.block(/documents:/);
  await open(tab);
  await isLocked(tab, ACCESS);
  assert.equal(await tab.focused(), "H3");
  await tab.run(() => { window.same = true; });
  await tab.goOffline(true);
  await tab.press("Reload this page", ACCESS);
  await tab.message(message(ACCESS), /can't connect/);
  assert.ok(await tab.run(() => window.same));
  await isLocked(tab, ACCESS);
  await tab.goOffline(false);
  tab.repair();
  await reload(tab, ACCESS);
  await tab.message(status(ACCESS), /^By invitation/);
});

scenario("admin: invites are saved but the list can't be read again", async (tab) => {
  await adminAs(tab, "boss@example.com");
  let saves = 0;
  await tab.page.route(/documents:/, (route) => {
    if (SAVES.test(route.request().url())) saves += 1;
    return saves && LISTS.test(route.request().url()) ? route.abort("connectionrefused") : route.fallback();
  });
  await addInvites(tab, "unread@example.com");
  await tab.message("#invite-form .message", /^1 address added\. We couldn't show the latest list, so please reload this page\.$/);
  assert.equal(await tab.text("#invite-count"), "?");
  assert.ok(await read("invites/unread@example.com"));
});

scenario("admin: lost or hanging lists end in Try again; signing out elsewhere empties the tools", async (tab, visitor) => {
  await saveVideo();
  await invite("secret@example.com");
  await adminAs(tab, "boss@example.com");
  const rows = "#member-list li, #invite-list li, .admin-item";
  tab.block(LISTS);
  await tab.go("admin/");
  await tab.view("problem");
  await tab.message("#problem-message", /can't connect/);
  assert.equal(await tab.count(rows), 0);
  tab.repair();
  await tab.click("#retry-button");
  await tab.view("tools");

  const held = tab.hold(LISTS);
  await tab.go("admin/");
  await tab.view("problem", GIVES_UP);
  await held.letGo();
  await wait(500);
  await tab.view("problem");
  await tab.click("#retry-button");
  await tab.view("tools");

  await tab.type("#invite-emails", "draft@example.com");
  await signOutElsewhere(visitor);
  await tab.view("signed-out");
  assert.equal(await tab.value("#invite-emails"), "");
  assert.equal(await tab.count(rows), 0);
  assert.ok(!(await tab.html()).includes("secret@example.com"));
}, { limit: 90000 });
