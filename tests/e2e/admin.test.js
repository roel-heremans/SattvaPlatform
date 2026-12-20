import assert from "node:assert/strict";
import { until, wait } from "./helpers/browser.js";
import { drop, invite, makeAccount, put, putMember, read } from "./helpers/emulators.js";
import {
  FAKE_VIDEO, OTHER_FAKE_VIDEO, adminAs, enterAs, fillSignIn, returnAddress, signInAddress, signOut, uidOf,
} from "./helpers/flows.js";
import { scenario } from "./helpers/scenario.js";
import { ROOT, example, site } from "./helpers/site-server.js";

const REFRESH = /securetoken.*token/;
const addresses = (text) => text.split(", ").sort();

async function addInvites(tab, text, pattern) {
  await tab.type("#invite-emails", text);
  await tab.click("#invite-form [type=submit]");
  return tab.message("#invite-form .message", pattern);
}

/** Selector for the line of one person in a list. */
const line = (list, part) => `#${list} li:has-text(${JSON.stringify(part)})`;

scenario("admin: signed out comes back here; others see no data; a new admin gets the tools", async (tab) => {
  const email = "guest@example.com";
  await invite("secret@example.com");
  await makeAccount(email);
  await tab.go("admin/");
  await tab.view("signed-out");
  await tab.click("#sign-in-link");
  await tab.heading("Sign in");
  assert.equal(await returnAddress(tab), `${ROOT}admin/`);
  await fillSignIn(tab, email);
  await tab.at("admin/");
  await tab.view("not-admin");
  assert.match(await tab.text("main"), /This page is for administrators\.[\s\S]*guest@example\.com/);
  assert.deepEqual(tab.asked(/runQuery/), [], "lists were asked for");
  assert.equal(await tab.count("#invite-list li, #member-list li, .admin-item"), 0);
  assert.ok(!(await tab.html()).includes("secret@example.com"));

  await tab.go("account/");
  await tab.heading("Your account");
  await wait(500); // the link comes a little later, if it comes
  assert.equal(await tab.visible("#admin-link"), false);
  await put(`admins/${await uidOf(email)}`, {});
  await tab.go("account/");
  await tab.click("#admin-link a");
  await tab.view("tools");
});

scenario("admin: the database refuses someone who isn't an admin, whatever the page does", async (tab) => {
  await invite("secret@example.com");
  await enterAs(tab, "guest@example.com", "admin/");
  await tab.view("not-admin");
  const answers = await tab.run(async (root) => {
    const calls = await import(`${root}assets/js/firebase-admin-calls.js`);
    const tries = [calls.listInvites(), calls.listMembers(), calls.listVideos(), calls.listPrograms(), calls.saveInvites(["guest@example.com"])];
    return Promise.all(tries.map((attempt) => attempt.then(() => "allowed", (error) => error.code)));
  }, ROOT);
  assert.deepEqual(answers, Array(5).fill("permission-denied"));
});

scenario("admin: an unconfirmed admin, and an old token: one renewal of the token", async (tab) => {
  await makeAccount("unconfirmed@example.com", { confirmed: false, admin: true });
  await tab.go(signInAddress("admin/"));
  await fillSignIn(tab, "unconfirmed@example.com");
  await tab.heading("Confirm your email address");
  await tab.go("admin/");
  await tab.view("not-admin");
  assert.equal(tab.asked(REFRESH, "POST").length, 1);
  await tab.click("#other-account-button");
  await tab.view("signed-out");

  await adminAs(tab, "boss@example.com");
  const before = tab.asked(REFRESH, "POST").length;
  const refused = tab.refuse(/documents:runQuery/, 4);
  await tab.go("admin/");
  await tab.view("tools");
  assert.equal(refused.left, 0);
  assert.equal(tab.asked(REFRESH, "POST").length, before + 1);
});

scenario("admin: invites: add, report, correct, and remove after a question", async (tab) => {
  await adminAs(tab, "boss@example.com");
  await addInvites(tab, " , ;", /at least one/);
  assert.match(await addInvites(tab, "One@Example.com; two@example.com\nnot-an-address", /added/),
    /^2 addresses added\. Not a valid email address: not-an-address\./);
  assert.equal(await tab.value("#invite-emails"), "not-an-address");
  const first = await read("invites/one@example.com");
  assert.ok(first.addedAt.timestampValue);
  assert.match(await addInvites(tab, "one@example.com three@example.com", /1 address added/),
    /^1 address added\. Already invited: one@example\.com\.$/);
  assert.deepEqual(await read("invites/one@example.com"), first);
  assert.equal(await tab.value("#invite-emails"), "");

  const row = line("invite-list", "one@example.com");
  assert.match(await tab.text(row), /Added \d+ \w+ 20\d\d/);
  await tab.press("Remove", row);
  assert.match(await tab.text(".confirm"), /Remove one@example\.com/);
  await tab.press("No, go back", row);
  assert.ok(await read("invites/one@example.com"));
  assert.equal(await tab.run(() => document.activeElement.textContent), "Remove");
  await tab.press("Remove", row);
  await tab.press("Yes, remove", row);
  await tab.message("#invited-message", /one@example\.com is no longer/);
  assert.equal(await read("invites/one@example.com"), null);
  assert.equal(await tab.focused(), "invited-heading");
  assert.equal(await tab.count(row), 0);
});

scenario("admin: copy only the addresses with permission now; nobody; without a clipboard", async (tab, visitor) => {
  await visitor.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: site.origin });
  const clipboard = () => tab.run(() => navigator.clipboard.readText());
  await adminAs(tab, "boss@example.com");
  await tab.run(() => navigator.clipboard.writeText("before"));
  await tab.click("#copy-button");
  await tab.message("#copy-message", /Nobody has given permission/);
  assert.equal(await clipboard(), "before");

  const person = (id, name, contactOk, joined) => putMember(id, { name, email: `${id}@example.com`, contactOk, joined });
  await person("yes1", "<img src=x onerror=alert(1)>", true, "2026-12-02");
  await person("yes2", "Bea", true, "2026-12-03");
  await person("no1", "Cis", false, "2026-12-04");
  await tab.go("admin/");
  await tab.view("tools");
  assert.equal(await tab.count("#member-list img"), 0, "a name is never read as HTML");
  assert.match(await tab.text(line("member-list", "<img")), /yes1@example\.com[\s\S]*Joined 2 December 2026[\s\S]*Permission to email: yes/);
  assert.match(await tab.text(line("member-list", "Cis")), /Permission to email: no/);

  await person("yes2", "Bea", false, "2026-12-03"); // both changed their minds after the list was shown
  await person("no1", "Cis", true, "2026-12-04");
  await tab.click("#copy-button");
  assert.match(await tab.message("#copy-message", /copied/), /^2 addresses copied\..*BCC/);
  assert.deepEqual(addresses(await clipboard()), ["no1@example.com", "yes1@example.com"]);

  await tab.run(() => Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }));
  await tab.click("#copy-button");
  await tab.message("#copy-message", /copy the 2 addresses from the box.*BCC/);
  assert.equal(await tab.focused(), "copy-emails");
  const selected = await tab.run(() => {
    const { value, selectionStart, selectionEnd } = document.activeElement;
    return value.slice(selectionStart, selectionEnd);
  });
  assert.deepEqual(addresses(selected), ["no1@example.com", "yes1@example.com"]);

  tab.block(/runQuery/);
  await tab.click("#copy-button");
  await tab.message("#copy-message", /^Nothing was copied.*can't connect/);
});

scenario("admin: delete a member record after a question that says what stays", async (tab) => {
  await putMember("cis", { name: "Cis", email: "cis@example.com" });
  await adminAs(tab, "boss@example.com");
  const row = line("member-list", "cis@example.com");
  await tab.press("Delete record", row);
  assert.match(await tab.text(".confirm"), /sign-in account stays[\s\S]*Firebase console/);
  await tab.press("Yes, delete", row);
  await tab.message("#member-message", /cis@example\.com is deleted/);
  assert.equal(await read("members/cis"), null);
});

scenario("admin: save, change and remove a video link", async (tab) => {
  await adminAs(tab, "boss@example.com");
  const item = "#video-list .admin-item:first-child";
  const save = async (text, pattern) => {
    await tab.type(`${item} input`, text);
    await tab.press("Save link", item);
    await tab.message(`${item} .message`, pattern);
  };
  const saved = async () => (await read(example.video))?.youtubeId.stringValue;
  assert.match(await tab.text(`${item} [data-status]`), /No link saved yet/);
  await save("https://vimeo.com/123456789", /isn't a link to a YouTube video/);
  assert.equal(await saved(), undefined);
  await save(`https://youtu.be/${FAKE_VIDEO}?si=x`, /The link is saved/);
  assert.equal(await saved(), FAKE_VIDEO);
  assert.match(await tab.text(`${item} [data-status]`), /A link is saved/);
  assert.equal(await tab.page.getAttribute(`${item} a`, "href"), `https://www.youtube.com/watch?v=${FAKE_VIDEO}`);
  await save(OTHER_FAKE_VIDEO, /saved/);
  await until(async () => await saved() === OTHER_FAKE_VIDEO, "the second link");
  await tab.press("Remove link", item);
  await tab.press("Yes, remove", item);
  await tab.message(`${item} .message`, /removed/);
  assert.equal(await saved(), undefined);
  assert.match(await tab.text(`${item} [data-status]`), /No link/);
  assert.equal(await tab.focused(), "H3");
});

scenario("admin: open a program after a question, and go back to invite only", async (tab) => {
  await adminAs(tab, "boss@example.com");
  const item = "#access-list .admin-item:first-child";
  const saved = async () => (await read(example.access))?.access.stringValue;
  assert.match(await tab.text(`${item} [data-status]`), /^By invitation/);
  await tab.press("Open to everyone", item);
  assert.match(await tab.text(".confirm"), /confirms their email address can then watch/);
  await tab.press("No, go back", item);
  assert.equal(await saved(), undefined);
  await tab.press("Open to everyone", item);
  await tab.press("Yes, open to everyone", item);
  await tab.message(`${item} .message`, /now open/);
  assert.equal(await saved(), "open");
  assert.match(await tab.text(`${item} [data-status]`), /^Open to everyone: anyone/);
  await tab.press("Go back to invite only", item);
  await tab.message(`${item} .message`, /by invitation/);
  assert.equal(await saved(), "invite");
});

scenario("admin: someone whose admin rights are taken away can't change anything", async (tab) => {
  await invite("keep@example.com");
  await adminAs(tab, "boss@example.com");
  await drop(`admins/${await uidOf("boss@example.com")}`);
  assert.match(await addInvites(tab, "no@example.com", /Not saved/), /Not saved: no@example\.com\..*administrator account/);
  assert.equal(await read("invites/no@example.com"), null);
  const row = line("invite-list", "keep@example.com");
  await tab.press("Remove", row);
  await tab.press("Yes, remove", row);
  await tab.message("#invited-message", /^Nothing was changed/);
  assert.ok(await read("invites/keep@example.com"));
  assert.equal(await tab.count(row), 1);
  const access = "#access-list .admin-item:first-child";
  await tab.press("Open to everyone", access);
  await tab.press("Yes, open to everyone", access);
  await tab.message(`${access} .message`, /^Nothing was changed/);
  assert.equal(await read(example.access), null);
  await tab.click("#copy-button");
  await tab.message("#copy-message", /^Nothing was copied/);
  await signOut(tab);
});
