// A browser test with a time limit, and a report of what happened when it fails.
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { Visitor } from "./browser.js";
import { emptyEmulators } from "./emulators.js";
import { RESULTS } from "./site-server.js";

const ONLY = process.env.E2E_ONLY && new RegExp(process.env.E2E_ONLY);
const TRIES = 3; // only for a change of this computer's network, see below

/**
 * Runs `run(tab, visitor)` with empty emulators and a new visitor. Errors in the page always fail it.
 * A scenario is repeated only if Chrome logged net::ERR_NETWORK_CHANGED during it, which means that
 * this computer's own network changed. Every repeat is printed.
 */
export function scenario(name, run, { limit = 60000 } = {}) {
  test(name, { skip: ONLY && !ONLY.test(name) }, async () => {
    for (let attempt = 1; ; attempt += 1) {
      const visitor = await withinLimit(prepare(), 15000, "preparing");
      try {
        await withinLimit(run(await visitor.openTab(), visitor), limit, "the scenario");
        assert.deepEqual(visitor.errors, []);
        return;
      } catch (error) {
        console.log(await withinLimit(report(name, visitor, error), 15000, "the report").catch(String));
        if (!visitor.networkChanged || attempt === TRIES) throw error;
        console.log(`RETRY ${attempt} of "${name}", because Chrome logged net::ERR_NETWORK_CHANGED.`);
      } finally {
        await withinLimit(visitor.leave(), 10000, "closing the tabs").catch((error) => console.log(String(error)));
      }
    }
  });
}

async function prepare() {
  await emptyEmulators();
  return Visitor.arrive();
}

async function withinLimit(work, limit, what) {
  let timer;
  const tooLate = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} took longer than ${limit / 1000} seconds`)), limit);
  });
  return Promise.race([work, tooLate]).finally(() => clearTimeout(timer));
}

async function report(name, visitor, error) {
  const lines = [`\nFAILED ${name}`, `  ${error.stack}`, "  Last steps:", ...visitor.steps.slice(-12).map((step) => `    ${step}`)];
  for (const [i, page] of visitor.context.pages().entries()) {
    // An answer may never come, for example from a page that hangs.
    const text = await withinLimit(page.evaluate(() => document.body.innerText.slice(0, 900)), 3000, "reading the page").catch(String);
    lines.push(`  Page ${i + 1}: ${page.url()}`, `    ${text.replace(/\s*\n\s*/g, " | ")}`);
    const file = path.join(RESULTS, `failed-${name.replace(/\W+/g, "-").slice(0, 60)}-${i + 1}.png`);
    await page.screenshot({ path: file, timeout: 3000 }).then(() => lines.push(`    ${file}`), () => {});
  }
  lines.push("  Errors:", ...visitor.errors.map((line) => `    ${line}`));
  lines.push("  Failed requests and console errors:", ...visitor.failures.map((line) => `    ${line}`));
  return lines.join("\n");
}
