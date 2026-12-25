// Runs the browser tests. Start them with: npm run test:e2e
//   E2E_ONLY='admin|video'   only the scenarios whose name matches
//   E2E_GOOGLE=skip|only    without, or only, the scenarios that need Google's own server
//   OLD=1                    takes away what Safari 15.0 doesn't have, before any page code runs
// Everything is in one process and one browser: the scenarios share the emulators, so they can't
// run at the same time. Screenshots go to the git-ignored test-results/.
import { after, before, test } from "node:test";
import { startBrowser, stopBrowser, wait } from "./helpers/browser.js";
import { requireEmulators } from "./helpers/emulators.js";
import { getFiles } from "./helpers/pinned-files.js";
import { chosen } from "./helpers/scenario.js";
import { buildSite, startServer, stopServer } from "./helpers/site-server.js";

const WHOLE_RUN = 13 * 60 * 1000; // below the 15 minutes in .github/workflows/deploy.yml, or this message is lost
setTimeout(() => {
  console.error(`The browser tests did not finish within ${WHOLE_RUN / 60000} minutes, so they were stopped.`);
  process.exit(1);
}, WHOLE_RUN).unref();

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.once(signal, async () => {
    console.error(`Stopped by ${signal}.`);
    await Promise.race([stopBrowser(), wait(3000)]);
    process.exit(1);
  });
}

async function step(name, work, limit) {
  const started = Date.now();
  console.log(`${name}…`);
  let timer;
  const tooLate = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${name}: no result after ${limit / 1000} seconds`)), limit);
  });
  await Promise.race([work(), tooLate]).finally(() => clearTimeout(timer));
  console.log(`${name}: done in ${Date.now() - started} ms`);
}

before(async () => {
  await step("Looking for the emulators", requireEmulators, 15000);
  await step("Getting the pinned files", getFiles, 60000);
  await step("Building the site", buildSite, 30000);
  await step("Starting the web server", startServer, 5000);
  await step("Starting Chrome", startBrowser, 30000);
});
after(async () => {
  await stopBrowser();
  await stopServer();
});

for (const name of [
  "public-pages", "sign-in", "google", "delete-account", "session-video", "session-connection", "buy",
  "admin", "admin-connection", "layout", "keyboard", "breathe",
]) {
  await import(`./${name}.test.js`);
}
if (!chosen.length) {
  test("choosing the scenarios", () => { throw new Error("No scenario matches E2E_ONLY and E2E_GOOGLE, so nothing was tested."); });
}
