// What a session page shows in place of the video, and the player.
import assert from "node:assert/strict";
import { until } from "./helpers/browser.js";
import { confirmByEmail, continueAddress, emailsTo, invite, makeAccount } from "./helpers/emulators.js";
import {
  FAKE_VIDEO, createAccount, enterAs, fillSignIn, headerLink, noPlayer, returnAddress, saveVideo,
  setAccess, signInAddress, signInAs, signOut, signOutElsewhere, textIsReadable, watchAs,
} from "./helpers/flows.js";
import { scenario } from "./helpers/scenario.js";
import { ROOT, example } from "./helpers/site-server.js";

scenario("video: from signed out to allowed, one step at a time", async (tab) => {
  const email = "vic@example.com";
  await tab.go(example.page);
  await tab.view("signed-out");
  await textIsReadable(tab);
  await tab.click("#sign-in-link");
  await tab.heading("Sign in");
  assert.equal(await returnAddress(tab), ROOT + example.page);

  await createAccount(tab, email, example.page);
  await tab.go(example.page);
  await tab.view("unconfirmed");
  assert.equal(await tab.text("[data-view=unconfirmed] [data-user-email]"), email);
  assert.deepEqual(tab.asked(/:8080/), [], "no database request before the address is confirmed");
  await textIsReadable(tab);
  await tab.click("#confirmed-button");
  await tab.message("#confirm-message", /isn't confirmed yet/);
  await tab.click("#resend-button");
  await tab.message("#confirm-message", /We have sent/);
  const message = (await emailsTo(email, "VERIFY_EMAIL")).at(-1);
  assert.equal(continueAddress(message).searchParams.get("return"), ROOT + example.page);

  await confirmByEmail(email);
  await tab.click("#confirmed-button");
  await tab.view("unfinished");
  assert.equal(await tab.focused(), "H1", "the button is gone, so reading goes on from the top");
  await tab.click("#finish-link");
  await tab.heading("Finish your account");
  await tab.type("#finish-name", "Vic");
  await tab.click("#finish-form button");
  await tab.at(example.page);

  await tab.view("not-invited");
  assert.match(await tab.text("#video"), /by invitation/);
  await textIsReadable(tab);
  await tab.click("#check-again-button");
  await tab.message("#check-again-message", /hasn't been invited yet/);
  await tab.view("not-invited");
  assert.equal(await tab.focused(), "check-again-button");
  await invite(email);
  await tab.click("#check-again-button");
  await tab.view("no-video");
  assert.equal(await tab.focused(), "H1");
  await textIsReadable(tab);
  await saveVideo();
  await tab.go(example.page);
  await tab.view("allowed");
  await textIsReadable(tab);
});

scenario("video: nothing from YouTube before play; play by keyboard; signing out elsewhere removes it", async (tab, visitor) => {
  await watchAs(tab, "vic@example.com");
  assert.ok(!(await tab.html()).includes(FAKE_VIDEO), "the ID is in the page before play");
  assert.equal(await tab.count("iframe[src*=youtube]"), 0);
  assert.deepEqual(tab.asked(/youtube|ytimg/), []);

  for (let i = 0; i < 40 && await tab.focused() !== "play-button"; i += 1) await tab.key("Tab");
  await tab.key("Enter");
  await tab.view("player");
  const title = await tab.text("h1");
  const player = await tab.run(() => {
    const frame = document.querySelector("#player iframe");
    const box = document.getElementById("video").getBoundingClientRect();
    const { top, bottom } = frame.getBoundingClientRect();
    return {
      src: frame.src, title: frame.title, fullScreen: frame.allowFullscreen, referrer: frame.getAttribute("referrerpolicy"),
      focused: document.activeElement === frame, frames: document.querySelectorAll("iframe[src*=youtube]").length,
      fills: Math.abs(top - box.top) < 3 && Math.abs(bottom - box.bottom) < 3,
      outline: getComputedStyle(document.getElementById("player")).outlineStyle,
    };
  });
  assert.deepEqual(player, {
    src: `https://www.youtube-nocookie.com/embed/${FAKE_VIDEO}?rel=0&autoplay=1`, title: `Video: ${title}`,
    fullScreen: true, referrer: "strict-origin-when-cross-origin", focused: true, frames: 1, fills: true, outline: "solid",
  });
  await textIsReadable(tab);

  await signOutElsewhere(visitor);
  await tab.view("signed-out");
  await noPlayer(tab);
  assert.equal(await tab.focused(), "H1");
  assert.ok(!(await tab.html()).includes(FAKE_VIDEO));
});

scenario("video: the player keeps its shape in a browser without aspect-ratio", async (tab) => {
  // Chrome has aspect-ratio, so this puts the rules of the fallback in force and takes it away.
  await watchAs(tab, "vic@example.com");
  await tab.run(() => {
    const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
    const fallback = rules.find((rule) => rule.conditionText?.startsWith("not (aspect-ratio"));
    const style = document.createElement("style");
    style.textContent = `${[...fallback.cssRules].map((rule) => rule.cssText).join("\n")}
      #video, #player iframe { aspect-ratio: auto !important; }`;
    document.head.append(style);
  });
  await tab.click("#play-button");
  await tab.view("player");
  for (const width of [390, 1280]) {
    await tab.page.setViewportSize({ width, height: 800 });
    const { width: w, height: h } = await tab.page.locator("#player iframe").boundingBox();
    assert.ok(Math.abs(w / h - 9 / 16) < 0.02, `${w} by ${h}`);
  }
});

scenario("video: another account in another tab removes the player; Back doesn't bring it back", async (tab, visitor) => {
  await makeAccount("una@example.com");
  await watchAs(tab, "wim@example.com");
  await tab.click("#play-button");
  await tab.view("player");
  const other = await signOutElsewhere(visitor);
  await tab.view("signed-out");
  await signInAs(other, "una@example.com", example.page);
  await tab.view("not-invited");
  await noPlayer(tab);
  assert.equal(await tab.text("[data-view=not-invited] [data-user-email]"), "una@example.com");

  await signOut(other);
  await signInAs(other, "wim@example.com", example.page);
  await other.view("allowed");
  await other.click("#play-button");
  await other.view("player");
  await signOut(other);
  await other.run(() => history.back());
  await other.at(example.page);
  await other.view("signed-out");
  await noPlayer(other);
});

scenario("video: an old token is renewed once and not called uninvited", async (tab) => {
  await watchAs(tab, "xia@example.com");
  const renewals = () => tab.asked(/securetoken/).length;
  const before = renewals();
  let refused = 0;
  // Only the request for the video, not the one for the member record.
  await tab.page.route(/:8080/, (route) => {
    if (refused || !route.request().postData()?.includes("/videos/")) return route.fallback();
    refused += 1;
    return route.fulfill({
      status: 403, contentType: "application/json", headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify([{ error: { code: 403, message: "denied", status: "PERMISSION_DENIED" } }]),
    });
  });
  await tab.go(example.page);
  await tab.view("allowed");
  assert.equal(refused, 1);
  assert.equal(renewals(), before + 1);
});

scenario("video: an open program needs no invite; a broken saved ID is a problem, not a player", async (tab, visitor) => {
  await saveVideo();
  await enterAs(tab, "xia@example.com", example.page);
  await tab.view("not-invited");
  await setAccess("open");
  await tab.go(example.page);
  await tab.view("allowed");
  await saveVideo("BROKEN-FAKE-ID");
  await tab.go(example.page);
  await tab.view("problem");
  assert.ok(!visitor.failures.some((line) => line.includes("BROKEN")), "the ID is logged");
  assert.ok(!(await tab.html()).includes("BROKEN"));
});

scenario("video: the wrong address can be changed", async (tab) => {
  await createAccount(tab, "tpyo@example.com", example.page);
  await tab.go(example.page);
  await tab.view("unconfirmed");
  await tab.click("#other-account-button");
  await tab.view("signed-out");
  assert.equal(await headerLink(tab), "Sign in");
  assert.equal(await tab.text("#other-account-message"), "");
  await makeAccount("typo@example.com");
  await tab.go(signInAddress(example.page));
  await fillSignIn(tab, "typo@example.com");
  await tab.view("not-invited");
  await tab.click("#other-account-button");
  await tab.view("signed-out");
});

scenario("video: without JavaScript the steps stay and the page says why there is no video", async (tab, visitor) => {
  const devtools = await visitor.context.newCDPSession(tab.page);
  await devtools.send("Emulation.setScriptExecutionDisabled", { value: true });
  await tab.go(example.page);
  const text = await until(() => tab.text("main"), "the page");
  assert.match(text, /The video needs JavaScript/);
  assert.doesNotMatch(text, /One moment/);
  await textIsReadable(tab);
});
