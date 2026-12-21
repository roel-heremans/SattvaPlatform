// One Chrome for all scenarios, and what the tests can do in a tab of it.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { pinnedFile } from "./pinned-files.js";
import { RESULTS, site } from "./site-server.js";

const PATIENCE = 15000;

// What Safari 15.0 doesn't have. Only for the site's own pages, not for the Google window.
const AS_IN_2021 = `if (location.pathname.startsWith("/SattvaPlatform/")) {
  delete AbortSignal.timeout; delete AbortSignal.any; delete AbortSignal.prototype.throwIfAborted;
  delete Object.hasOwn; delete Object.groupBy; delete Promise.withResolvers; delete Array.fromAsync;
  delete Response.json; delete URL.canParse;
  for (const name of ["BroadcastChannel", "structuredClone", "requestIdleCallback", "CompressionStream"]) delete globalThis[name];
  if (globalThis.Crypto) delete Crypto.prototype.randomUUID;
  if (globalThis.Navigator) delete Navigator.prototype.locks;
  for (const kind of [Array, String, Object.getPrototypeOf(Int8Array)]) {
    for (const name of ["at", "findLast", "findLastIndex", "toSorted", "toReversed", "toSpliced", "with", "isWellFormed", "toWellFormed"]) {
      delete kind.prototype[name];
    }
  }
}`;

let browser;

export async function startBrowser() {
  await mkdir(RESULTS, { recursive: true });
  browser = await chromium.launch({
    channel: process.env.E2E_CHROME ? undefined : "chrome", // the installed one; nothing is downloaded
    executablePath: process.env.E2E_CHROME,
    // run.js handles these: otherwise the tests would go on after being stopped.
    handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
    // Even a request that the rules below would miss can't reach YouTube or any other server.
    args: ["--host-resolver-rules=MAP site.example.com 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE localhost, "
      + "EXCLUDE 127.0.0.1, EXCLUDE apis.google.com"],
  });
}

export async function stopBrowser() {
  await browser?.close();
}

export const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Calls attempt() until it returns something true, and returns that. */
export async function until(attempt, what, limit = PATIENCE) {
  const end = Date.now() + limit;
  let last;
  while (Date.now() < end) {
    try {
      last = await attempt();
      if (last) return last;
    } catch (error) {
      last = error.message;
    }
    await wait(40);
  }
  throw new Error(`waited ${limit / 1000} seconds for: ${what}. Last answer: ${last}`);
}

/** A person with a browser of their own: cookies, storage and network are not shared. */
export class Visitor {
  steps = []; // what the scenario did, for when it fails
  tabs = [];
  failures = []; // requests that failed, console errors
  errors = []; // always fail the scenario: errors in the page, dialogs, requests to unknown servers
  networkChanged = false;
  offline = false;

  static async arrive() {
    const visitor = new Visitor();
    visitor.context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    visitor.context.setDefaultTimeout(PATIENCE);
    if (process.env.OLD) await visitor.context.addInitScript(AS_IN_2021);
    await visitor.context.route("**/*", (route) => visitor.#answer(route));
    visitor.context.on("requestfailed", (request) => {
      const reason = request.failure()?.errorText;
      visitor.failures.push(`${reason} ${request.method()} ${request.url()}`);
      // The tests themselves never cause this one: the network of this computer changed.
      if (reason === "net::ERR_NETWORK_CHANGED") visitor.networkChanged = true;
    });
    visitor.context.on("response", (answer) => {
      if (answer.status() >= 400) visitor.failures.push(`${answer.status()} ${answer.request().method()} ${answer.url()}`);
    });
    visitor.context.on("page", (page) => visitor.#watch(page));
    return visitor;
  }

  async openTab() {
    const tab = new Tab(this, await this.context.newPage(), `tab ${this.tabs.length + 1}`);
    await tab.setUp();
    this.tabs.push(tab);
    return tab;
  }

  leave() {
    return this.context.close();
  }

  note(step) {
    this.steps.push(`${new Date().toISOString().slice(14, 23)} ${step}`);
  }

  #watch(page) {
    page.on("pageerror", (error) => this.errors.push(`error in ${page.url()}: ${error.stack ?? error}`));
    page.on("dialog", (dialog) => {
      this.errors.push(`dialog in ${page.url()}: ${dialog.message()}`);
      dialog.dismiss().catch(() => {});
    });
    page.on("console", (message) => {
      if (message.type() === "error") this.failures.push(`console: ${message.text().slice(0, 400)}`);
    });
  }

  /** The network as the tests want it, for every tab and the Google window. */
  async #answer(route) {
    const url = route.request().url();
    const { protocol, hostname } = new URL(url);
    if (!protocol.startsWith("http")) return route.continue();
    if (this.offline) return route.abort("internetdisconnected");
    const file = pinnedFile(url);
    if (file) {
      return route.fulfill({ ...file, headers: { "access-control-allow-origin": "*" } });
    }
    // Google's own sign-in helper changes without notice, so it can't be pinned.
    if (["localhost", "127.0.0.1", "site.example.com", "apis.google.com"].includes(hostname)) return route.continue();
    if (hostname === "fonts.googleapis.com") return route.fulfill({ contentType: "text/css", body: "" }); // emulator window
    if (!/(^|\.)(youtube|youtube-nocookie|ytimg)\.com$/.test(hostname)) this.errors.push(`request to ${url}`);
    return route.abort("blockedbyclient");
  }
}

/** A tab with the site. Its network problems don't affect the visitor's other tabs. */
export class Tab {
  requests = []; // { method, url }
  #rules = []; // { matches(url), act(route) }
  #held = null; // { matches, routes } while requests are held back

  constructor(visitor, page, name) {
    Object.assign(this, { visitor, page, name });
  }

  async setUp() {
    this.page.on("request", (request) => this.requests.push({ method: request.method(), url: request.url() }));
    await this.page.route("**/*", async (route) => {
      const url = route.request().url();
      if (this.#held?.matches(url)) {
        this.#held.routes.push(route);
        return;
      }
      const rule = this.#rules.find(({ matches }) => matches(url));
      // A page that closes or moves on takes its requests with it.
      await (rule ? rule.act(route) : route.fallback()).catch((error) => this.note(`request ended early: ${error.message.split("\n")[0]}`));
    });
  }

  note(step) {
    this.visitor.note(`${this.name}: ${step}`);
  }

  asked(pattern, method) {
    return this.requests.filter((request) => pattern.test(request.url) && (!method || request.method === method));
  }

  // --- Network problems. Patterns are regular expressions for the address. ---

  #rule(note, pattern, act) {
    this.note(note);
    this.#rules.unshift({ matches: (url) => pattern.test(url), act });
  }

  /** These requests fail before they reach the server. */
  block(pattern) {
    this.#rule(`block ${pattern}`, pattern, (route) => route.abort("connectionrefused"));
  }

  /** These requests get an answer from the test: respond(request) returns what route.fulfill() takes. */
  answer(pattern, respond) {
    this.#rule(`answer ${pattern}`, pattern, async (route) => route.fulfill(await respond(route.request())));
  }

  /** The server does the work, but its answer never arrives. */
  loseAnswers(pattern) {
    this.#rule(`lose answers of ${pattern}`, pattern, async (route) => {
      if (route.request().method() === "POST") await route.fetch();
      await route.abort("connectionreset");
    });
  }

  /** The database refuses the next `times` requests, as it would for an old token. */
  refuse(pattern, times) {
    const rule = { left: times };
    this.#rule(`refuse ${times} of ${pattern}`, pattern, (route) => {
      if (rule.left === 0 || route.request().method() !== "POST") return route.fallback();
      rule.left -= 1;
      return route.fulfill({
        status: 403, contentType: "application/json", headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify([{ error: { code: 403, message: "denied", status: "PERMISSION_DENIED" } }]),
      });
    });
    return rule;
  }

  /** Back to normal, except for requests that are held back. */
  repair() {
    this.note("connection repaired");
    this.#rules = [];
  }

  goOffline(offline) {
    this.note(offline ? "offline" : "online");
    this.visitor.offline = offline;
    return this.visitor.context.setOffline(offline);
  }

  /** These requests wait. Returns { count, release(pattern), fail(), stop(), letGo() }. */
  hold(pattern) {
    this.note(`hold ${pattern}`);
    const held = { matches: (url) => pattern.test(url), routes: [] };
    this.#held = held;
    const send = (route) => route.fallback().catch(() => {});
    return {
      get count() { return held.routes.length; },
      has: (part) => held.routes.some((route) => part.test(route.request().url())),
      /** Lets those that match go on; new ones still wait. */
      release: async (part) => {
        const go = held.routes.filter((route) => part.test(route.request().url()));
        held.routes = held.routes.filter((route) => !go.includes(route));
        await Promise.all(go.map(send));
      },
      /** New requests go through; those that wait keep waiting. */
      stop: () => {
        this.note("new requests go through");
        this.#held = null;
      },
      letGo: async () => {
        this.note("held requests go on");
        this.#held = null;
        await Promise.all(held.routes.splice(0).map(send));
      },
      fail: async () => {
        this.note("held requests fail");
        this.#held = null;
        await Promise.all(held.routes.splice(0).map((route) => route.abort("connectionreset").catch(() => {})));
      },
    };
  }

  // --- What a person does ---

  /** Opens an address, relative to the site. */
  async go(address) {
    this.note(`go to ${address || "the home page"}`);
    await this.page.goto(new URL(address, site.base).href);
  }

  async click(selector) {
    this.note(`click ${selector}`);
    await this.page.click(selector);
  }

  /** Presses the visible button with exactly this text. */
  async press(label, within = "main") {
    this.note(`press "${label}" in ${within}`);
    await this.page.locator(within).locator("button", { hasText: new RegExp(`^\\s*${label}\\s*$`) })
      .filter({ visible: true }).click();
  }

  async type(selector, text) {
    this.note(`type in ${selector}`);
    await this.page.fill(selector, text);
  }

  async key(key) {
    await this.page.keyboard.press(key);
  }

  // --- What the tests see ---

  run(code, argument) {
    return this.page.evaluate(code, argument);
  }

  text(selector) {
    return this.page.locator(selector).first().innerText();
  }

  visible(selector) {
    return this.page.locator(selector).first().isVisible();
  }

  count(selector) {
    return this.page.locator(selector).count();
  }

  value(selector) {
    return this.page.inputValue(selector);
  }

  html() {
    return this.page.content();
  }

  /** The id of the focused element, or its tag. */
  focused() {
    return this.run(() => document.activeElement.id || document.activeElement.tagName);
  }

  async waitFor(selector, limit) {
    this.note(`wait for ${selector}`);
    await this.page.locator(selector).first().waitFor({ state: "visible", timeout: limit });
  }

  /** Waits until this is the page's heading, and nothing is loading. */
  async heading(text) {
    this.note(`wait for heading "${text}"`);
    await until(() => this.run((wanted) => document.querySelector("h1")?.textContent === wanted
      && !document.querySelector("[data-view=loading]:not([hidden])"), text), `heading "${text}"`);
  }

  /** Waits until the page shows this one view (a name used in data-view). */
  async view(name, limit) {
    this.note(`wait for view "${name}"`);
    await until(async () => await this.currentView() === name, `view "${name}"`, limit);
  }

  currentView() {
    return this.run(() => [...new Set([...document.querySelectorAll("[data-view]:not([hidden])")]
      .map((part) => part.dataset.view).filter((view) => !view.includes(" ")))].join());
  }

  /** Waits until the tab is at this address of the site. */
  async at(address) {
    this.note(`wait for address ${address || "of the home page"}`);
    await until(() => this.run((wanted) => location.href === wanted && document.readyState === "complete", site.base + address),
      `address ${address}`);
  }

  /** Waits until the text of `selector` matches, and returns it. */
  async message(selector, pattern, limit) {
    this.note(`wait for ${pattern} in ${selector}`);
    let text;
    await until(async () => {
      text = await this.run((where) => document.querySelector(where)?.textContent, selector);
      return pattern.test(text);
    }, `${pattern} in ${selector}`, limit).catch((error) => { throw new Error(`${error.message}. It says: ${text}`); });
    return text;
  }

  /** Saves a picture of the whole page, and fails if it scrolls sideways. */
  async picture(name, width = 390) {
    const before = this.page.viewportSize();
    await this.page.setViewportSize({ width, height: width < 700 ? 844 : 900 });
    await this.page.evaluate(() => document.fonts.ready);
    const wide = await this.run(() => document.documentElement.scrollWidth - innerWidth);
    await this.page.screenshot({ path: path.join(RESULTS, `${name}-${width}.png`), fullPage: true });
    await this.page.setViewportSize(before);
    assert.ok(wide <= 0, `${name} is ${wide}px too wide at ${width}px`);
  }
}
