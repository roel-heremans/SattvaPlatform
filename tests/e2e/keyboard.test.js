// Everything with the keyboard only. These scenarios never click or fill in: they press keys.
import assert from "node:assert/strict";
import { PASSWORD, accountOf, confirmByEmail, invite, makeAccount, read } from "./helpers/emulators.js";
import { adminAs, enterAs, saveVideo, signInAddress, watchAs } from "./helpers/flows.js";
import { scenario } from "./helpers/scenario.js";
import { example } from "./helpers/site-server.js";

const MANY = 80;

/** Presses Tab until `selector` has focus, and checks that the focus can be seen. */
async function tabTo(tab, selector, key = "Tab") {
  tab.note(`${key} to ${selector}`);
  for (let i = 0; i < MANY; i += 1) {
    if (await tab.run((where) => document.activeElement.matches(where), selector)) {
      assert.ok(await focusShows(tab), `no visible focus on ${selector}`);
      return;
    }
    await tab.key(key);
  }
  throw new Error(`can't reach ${selector} with ${key}`);
}

const focusShows = (tab) => tab.run(() => [document.activeElement, document.getElementById("player")].some((element) => {
  if (!element?.contains(document.activeElement)) return false;
  const { outlineStyle, outlineWidth } = getComputedStyle(element);
  return outlineStyle === "solid" && parseFloat(outlineWidth) >= 3;
}));

async function write(tab, selector, text) {
  await tabTo(tab, selector);
  await tab.page.keyboard.type(text);
}

async function enter(tab, selector) {
  await tabTo(tab, selector);
  await tab.key("Enter");
}

/** Every visible control gets focus, once and in reading order, and shows it. */
async function reachesEverything(tab) {
  const wanted = await tab.run(() => {
    // a group of radio buttons is one stop (its chosen one); the arrow keys move within it
    const all = [...document.querySelectorAll("a[href], button, input, textarea, select, iframe, summary")]
      .filter((control) => control.checkVisibility() && !control.disabled)
      .filter((control) => control.type !== "radio" || !control.name || control.checked
        || (!control.form?.querySelector(`input[name="${control.name}"]:checked`) && control === document.getElementsByName(control.name)[0]));
    all.forEach((control, i) => control.setAttribute("data-stop", i));
    all[0].focus(); // an address with #create starts further down, at that part of the page
    return all.length;
  });
  const reached = [0];
  for (let i = 1; i < wanted; i += 1) {
    await tab.key("Tab");
    reached.push(Number(await tab.run(() => document.activeElement.getAttribute("data-stop") ?? NaN)));
    assert.ok(await focusShows(tab), `no visible focus on ${await tab.run(() => document.activeElement.outerHTML.slice(0, 200))}`);
  }
  assert.deepEqual(reached, Array.from({ length: wanted }, (_, i) => i));
}

scenario("keyboard: every control of every page can be reached and shows focus", async (tab) => {
  for (const page of ["", `${example.program}/`, `${example.program}/safety/`, "privacy/", "breathe/"]) {
    await tab.go(page);
    await reachesEverything(tab);
  }
  for (const [page, heading] of [["sign-in/", "Sign in"], ["sign-in/#create", "Create your account"], ["sign-in/#reset", "Choose a new password"]]) {
    await tab.go("");
    await tab.go(page);
    await tab.heading(heading);
    await reachesEverything(tab);
  }
  await watchAs(tab, "ann@example.com");
  await reachesEverything(tab);
  for (const [page, heading] of [["account/", "Your account"], ["account/#delete", "Delete your account"]]) {
    await tab.go("");
    await tab.go(page);
    await tab.heading(heading);
    await reachesEverything(tab);
  }
});

scenario("keyboard: Breathe for a member: every practice and version, and Begin", async (tab) => {
  await makeAccount("keys@example.com");
  await tab.go(signInAddress("breathe/"));
  await tab.heading("Sign in");
  await write(tab, "#sign-in-email", "keys@example.com");
  await write(tab, "#sign-in-password", PASSWORD);
  await tab.key("Enter");
  await tab.heading("Breathe");
  await tab.waitFor('[data-practice="box"]:not(.breathe-locked)');
  await reachesEverything(tab);
  // the arrow keys go through every practice and version, in reading order
  await tabTo(tab, 'input[name="choice"]:checked');
  const order = await tab.run(() => [...document.querySelectorAll('input[name="choice"]')].map((input) => input.value));
  const reached = [await tab.run(() => document.activeElement.value)];
  for (let i = 1; i < order.length; i += 1) {
    await tab.key("ArrowDown");
    reached.push(await tab.run(() => document.activeElement.value));
  }
  assert.deepEqual(reached, order);
});

scenario("keyboard: every control of the admin page", async (tab) => {
  await invite("ann@example.com");
  await saveVideo();
  await adminAs(tab, "boss@example.com");
  await reachesEverything(tab);
});

scenario("keyboard: the skip link leads past the header", async (tab) => {
  await tab.go(example.page);
  await tab.view("signed-out");
  await tab.key("Tab");
  assert.ok(await tab.run(() => {
    const { top, left } = document.activeElement.getBoundingClientRect();
    return document.activeElement.matches(".skip-link") && top >= 0 && left >= 0;
  }));
  await tab.key("Enter");
  await tab.key("Tab");
  assert.ok(await tab.run(() => document.activeElement.closest("main")), "still in the header");
});

scenario("keyboard: create an account, confirm, finish and play the video", async (tab) => {
  const email = "key@example.com";
  await invite(email);
  await saveVideo();
  await tab.go(example.page);
  await tab.view("signed-out");
  await enter(tab, "#sign-in-link");
  await tab.heading("Sign in");
  await enter(tab, 'a[href="#create"]');
  await tab.heading("Create your account");
  await write(tab, "#create-email", email);
  await write(tab, "#create-password", PASSWORD);
  await tab.key("Enter"); // sends the form from the last field
  await tab.heading("Confirm your email address");
  await tab.message("#confirm-message", /We have sent/);
  await confirmByEmail(email);
  await enter(tab, "#confirmed-button");
  await tab.heading("Finish your account");
  await write(tab, "#finish-name", "Key");
  await tabTo(tab, "#finish-permission");
  await tab.key("Space");
  await enter(tab, "#finish-form button");
  await tab.at(example.page);
  await tab.view("allowed");
  await enter(tab, "#play-button");
  await tab.view("player");
  await tabTo(tab, "#player iframe");
  await tabTo(tab, ".safety-short a"); // out of the player again
});

scenario("keyboard: sign in, sign out and delete the account", async (tab) => {
  const email = "key@example.com";
  const signIn = async () => {
    await tab.go(signInAddress("account/"));
    await tab.heading("Sign in");
    await write(tab, "#sign-in-email", email);
    await write(tab, "#sign-in-password", PASSWORD);
    await enter(tab, "#sign-in-form button");
    await tab.at("account/");
    await tab.heading("Your account");
  };
  await makeAccount(email);
  await signIn();
  await enter(tab, "#sign-out-button");
  await tab.heading("You are signed out");
  await signIn();
  await enter(tab, 'a[href="#delete"]');
  await tab.heading("Delete your account");
  await write(tab, "#delete-password", PASSWORD);
  await enter(tab, "#delete-form button");
  await tab.heading("Your account is deleted");
  assert.equal(await accountOf(email), undefined);
});

scenario("keyboard: change the contact permission", async (tab) => {
  await enterAs(tab, "key@example.com", "account/");
  await tab.heading("Your account");
  await tabTo(tab, "#account-permission");
  await tab.key("Space");
  await enter(tab, "#details-form button");
  await tab.message("#details-form .message", /saved/);
});

scenario("keyboard: invite, remove an invite, save a link and open a program", async (tab) => {
  await adminAs(tab, "boss@example.com");
  await write(tab, "#invite-emails", "ann@example.com");
  await enter(tab, "#invite-form [type=submit]");
  await tab.message("#invite-form .message", /1 address added/);
  await enter(tab, "#invite-list button");
  await tab.waitFor(".confirm");
  await enter(tab, ".confirm button:first-of-type");
  await tab.message("#invited-message", /no longer/);
  assert.equal(await read("invites/ann@example.com"), null);

  await write(tab, "#video-list input", "FAKE_ID-123");
  await tab.key("Enter");
  await tab.message("#video-list .message", /saved/);
  await enter(tab, "#access-list [data-to-open]");
  await enter(tab, ".confirm button:first-of-type");
  await tab.message("#access-list .message", /now open/);
  assert.equal((await read(example.access)).access.stringValue, "open");
});
