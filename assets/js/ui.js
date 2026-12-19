// Small helpers shared by pages that switch between views and show messages.
import { friendlyAuthError } from "./account-logic.js";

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

/**
 * Runs `task` after a button press and shows how it went in `area`: the text the task returns,
 * or describe(error). A second press is ignored while the first is still running.
 */
export async function act(area, task, { wait = "One moment…", describe = (e) => friendlyAuthError(e.code) } = {}) {
  if (area.dataset.busy) return;
  area.dataset.busy = "yes";
  say(area, wait);
  try {
    say(area, (await task()) ?? "");
  } catch (error) {
    console.error(error);
    say(area, describe(error), true);
  } finally {
    delete area.dataset.busy;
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
