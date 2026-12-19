// Small helpers shared by pages that switch between views and show messages.
import { connectionError, friendlyAuthError } from "./account-logic.js";

const heading = document.querySelector("h1");

/** Shows the sections whose data-view contains `name`, and hides the others. */
export function show(name) {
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

async function reloadWhenOnline() {
  let answer;
  try {
    answer = await fetch(location.href, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(15000) });
  } catch (error) {
    throw connectionError(error);
  }
  if (!answer.ok) throw connectionError();
  location.reload();
}

/**
 * Makes "Try again" (partials/problem.html.j2) reload the page, but only once the site answers.
 * Reloading while offline would replace the page, and its safety text, with the browser's error page.
 */
export function setUpRetry() {
  const area = document.getElementById("problem-message");
  document.getElementById("retry-button").addEventListener("click", () => act(area, reloadWhenOnline));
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
