import assert from "node:assert/strict";
import { until } from "./helpers/browser.js";
import { headerLink } from "./helpers/flows.js";
import { scenario } from "./helpers/scenario.js";
import { ROOT, example, site } from "./helpers/site-server.js";

const GOOGLE = /google|gstatic|9099|8080/;

scenario("a public page sends nothing to Google, and its sign-in link comes back to it", async (tab) => {
  const address = `${example.program}/?x=1&y=2#main`;
  await tab.go(address);
  await tab.at(address);
  const back = () => tab.run(() => new URL(document.querySelector("[data-account-link]").href).searchParams.get("return"));
  await until(async () => await back() === ROOT + address, "the link in the header");
  assert.equal(await headerLink(tab), "Sign in");
  assert.deepEqual(tab.asked(GOOGLE), []);
});

scenario("a site that isn't set up yet says so and loads nothing from Google", async (tab) => {
  for (const page of ["sign-in/", "account/", "admin/", example.page]) {
    await tab.go(site.unconfigured + page);
    await tab.view("unavailable");
  }
  assert.match(await tab.text("#video"), /Videos are not available yet/);
  assert.ok(await tab.visible(".steps"));
  assert.deepEqual(tab.asked(GOOGLE), []);
  await tab.picture("session-unavailable");
});

scenario("OLD=1 really takes the newer functions away", async (tab) => {
  await tab.go("");
  const kinds = await tab.run(() => [AbortSignal.timeout, [].at, Object.hasOwn, globalThis.BroadcastChannel, globalThis.structuredClone].map((f) => typeof f));
  assert.deepEqual(new Set(kinds), new Set([process.env.OLD ? "undefined" : "function"]));
});
