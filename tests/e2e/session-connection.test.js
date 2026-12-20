// The session page (and Try again on the other pages) with a bad connection.
import assert from "node:assert/strict";
import { until, wait } from "./helpers/browser.js";
import { noPlayer, signOut, signOutElsewhere, textIsReadable, watchAs } from "./helpers/flows.js";
import { scenario } from "./helpers/scenario.js";
import { example } from "./helpers/site-server.js";

const DATABASE = /127\.0\.0\.1:8080/;
const SDK = /gstatic\.com/;
const GIVES_UP = 20000; // the page itself gives up after 15 seconds

const problem = async (tab) => {
  await tab.view("problem", GIVES_UP);
  await tab.message("#problem-message", /can't connect/);
};
/** To see later whether the page was loaded again. */
const mark = (tab) => tab.run(() => { window.same = true; });
const isSame = (tab) => tab.run(() => window.same === true);

scenario("video: a lost connection says so and Try again works", async (tab) => {
  await watchAs(tab, "yan@example.com");
  for (const lost of [DATABASE, SDK]) {
    tab.block(lost);
    await tab.go(example.page);
    await problem(tab);
    await textIsReadable(tab);
    tab.repair();
    await tab.click("#retry-button");
    await tab.view("allowed");
  }
});

scenario("video: a slow older check doesn't replace a newer one", async (tab, visitor) => {
  await watchAs(tab, "yan@example.com");
  const held = tab.hold(DATABASE);
  await tab.go(example.page);
  await until(() => held.count, "the held check");
  await tab.view("loading");
  await signOutElsewhere(visitor);
  await tab.view("signed-out");
  await held.letGo(); // now the answer for the older check comes: this person may watch
  await wait(1000);
  await tab.view("signed-out");
  await noPlayer(tab);
});

scenario("Try again while offline keeps the page; back online it works", async (tab) => {
  await watchAs(tab, "zed@example.com");
  tab.block(DATABASE);
  await tab.go(example.page);
  await problem(tab);
  await tab.goOffline(true);
  await mark(tab);
  for (let i = 0; i < 2; i += 1) {
    await tab.click("#retry-button");
    await problem(tab);
  }
  assert.ok(await isSame(tab));
  await textIsReadable(tab);
  await tab.goOffline(false);
  tab.repair();
  await tab.click("#retry-button");
  await tab.view("allowed");

  for (const [page, form] of [["account/", "#details-form"], ["sign-in/", "#sign-in-form"]]) {
    if (page === "sign-in/") await signOut(tab);
    tab.block(SDK);
    await tab.go(page);
    await problem(tab);
    await tab.goOffline(true);
    await mark(tab);
    await tab.click("#retry-button");
    await wait(300);
    await problem(tab);
    assert.ok(await isSame(tab));
    await tab.goOffline(false);
    tab.repair();
    await tab.click("#retry-button");
    await tab.waitFor(form);
  }
});

scenario("video: a check that hangs ends in Try again, and its late answer changes nothing", async (tab) => {
  await watchAs(tab, "hug@example.com");
  const held = tab.hold(DATABASE);
  const started = Date.now();
  await tab.go(example.page);
  await until(() => held.count, "the held check");
  await tab.view("loading");
  await problem(tab);
  assert.ok(Date.now() - started > 14000, "gave up too early");
  await held.letGo();
  await wait(1000);
  await tab.view("problem");
  await tab.click("#retry-button");
  await tab.view("allowed");
}, { limit: 90000 });

scenario("video: Firebase's code hangs; a late Try again doesn't reload a page that recovered by itself", async (tab) => {
  await watchAs(tab, "pip@example.com");
  const page = new RegExp(`${example.page}$`);
  const held = tab.hold(new RegExp(`${SDK.source}|${page.source}`));
  const going = tab.go(example.page);
  await until(() => held.count, "the page itself");
  await held.release(page);
  await going;
  await problem(tab);

  await mark(tab);
  await tab.click("#retry-button");
  await until(() => held.has(page), "the request of Try again");
  await until(async () => {
    await held.release(SDK);
    return await tab.currentView() === "allowed";
  }, "the page recovers");
  await tab.click("#play-button");
  await tab.view("player");
  await held.letGo();
  await tab.message("#problem-message", /^$/); // Try again has finished
  assert.ok(await isSame(tab));
  await tab.view("player");
}, { limit: 90000 });
