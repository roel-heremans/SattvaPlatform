// Small helpers shared by pages that switch between views and show messages.
import { connectionError, friendlyAuthError } from "./account-logic.js";

const heading = document.querySelector("h1");
let giveUp; // timer, running while "One moment…" is shown
let onTooLong = () => {};

/**
 * Shows the sections whose data-view contains `name`, and hides the others. If that is "loading" and
 * nothing else is shown within 15 seconds, the function given to setUpRetry() is called.
 */
export function show(name) {
  clearTimeout(giveUp);
  if (name === "loading") giveUp = setTimeout(() => onTooLong(connectionError()), 15000);
  let title;
  const focused = document.activeElement;
  for (const section of document.querySelectorAll("[data-view]")) {
    section.hidden = !section.dataset.view.split(" ").includes(name);
    if (!section.hidden) title ??= section.dataset.heading;
  }
  if (title && heading.textContent !== title) {
    heading.textContent = title;
    document.title = document.title.replace(/^.*(?= · )/, () => title);
  }
  // The button someone just pressed may be gone: continue reading from the top of the new view.
  if (focused?.closest("[hidden]")) heading.focus();
}

/** Puts a message in a live area, as text. */
export function say(area, text, isError = false) {
  area.textContent = text;
  area.classList.toggle("is-error", isError);
}

/** Empties every message, so that the next person on this device doesn't read them. */
export function clearMessages() {
  for (const area of document.querySelectorAll(".message")) say(area, "");
}

const running = new WeakMap(); // message area -> the last task started for it

/**
 * Runs `task` after a button press and shows how it went in `area`: the text the task returns,
 * or describe(error). While an earlier task for the same area is running, a new one is ignored,
 * or with `queue` waits its turn.
 */
export async function act(area, task, {
  wait = "One moment…", describe = (e) => friendlyAuthError(e.code), queue = false,
} = {}) {
  const earlier = running.get(area);
  if (earlier && !queue) return;
  const run = async () => {
    await earlier;
    say(area, wait);
    try {
      say(area, (await task()) ?? "");
    } catch (error) {
      console.error(error);
      say(area, describe(error), true);
    }
  };
  const mine = run();
  running.set(area, mine);
  await mine;
  if (running.get(area) === mine) running.delete(area);
}

/** Reloads the page if the site answers within 15 seconds, unless stillWanted() is false by then. */
export async function reloadWhenOnline(stillWanted = () => true) {
  const limit = new AbortController(); // AbortSignal.timeout() is missing in Safari 15
  const timer = setTimeout(() => limit.abort(), 15000);
  let answer;
  try {
    answer = await fetch(location.href, { cache: "no-store", signal: limit.signal });
  } catch (error) {
    throw connectionError(error);
  } finally {
    clearTimeout(timer);
  }
  if (!answer.ok) throw connectionError();
  if (stillWanted()) location.reload();
}

/**
 * Makes "Try again" (partials/problem.html.j2) reload the page, but only once the site answers.
 * Reloading while offline would replace the page, and its safety text, with the browser's error page.
 * showProblem(error) is called when "One moment…" has been shown for too long: see show().
 */
export function setUpRetry(showProblem) {
  onTooLong = showProblem;
  const area = document.getElementById("problem-message");
  const button = document.getElementById("retry-button");
  // A late answer from Firebase may have replaced the problem meanwhile, for example with the player.
  const stillShown = () => !button.closest("[hidden]");
  button.addEventListener("click", () => act(area, () => reloadWhenOnline(stillShown)));
}

/**
 * Copies the text that the promise `ready` resolves to. Returns whether that worked; never throws.
 * Call it directly in a click handler: Safari only allows copying that starts during the click,
 * before the text is known.
 */
export async function copyText(ready) {
  try {
    const blob = ready.then((text) => new Blob([text], { type: "text/plain" }));
    blob.catch(() => {}); // the caller handles a text that can't be made
    await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
    return true;
  } catch {
    // Some browsers have no ClipboardItem, or want to have the text first.
  }
  try {
    await navigator.clipboard.writeText(await ready);
    return true;
  } catch {
    return false;
  }
}

/** Runs `task(form)` when the form is sent. The browser checks required fields first. */
export function onSubmit(form, task, options) {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    act(form.querySelector(".message"), () => task(form), options);
  });
}

/** Makes a name of only spaces count as empty, with the browser's own "fill this in" message. */
export function requireText(input, message) {
  const check = () => input.setCustomValidity(input.value.trim() ? "" : message);
  input.addEventListener("input", check);
  check();
  return check;
}
