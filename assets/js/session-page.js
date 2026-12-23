import { resolveAccess } from "./access.js";
import { friendlyAuthError, signInPath, siteRootPath } from "./account-logic.js";
import { setUpConfirmView } from "./confirm-view.js";
import { getMember, getVideo, isConfigured, onUser, signOut } from "./firebase.js";
import { createPlayer, embedUrl, startingAt } from "./player.js";
import { sayProblem, setUpProblemView } from "./problem-view.js";
import { act, clearMessages, say, show } from "./ui.js";

const $ = (id) => document.getElementById(id);
const { program, session } = $("video").dataset;
const isPaid = "paid" in $("video").dataset;
const here = location.pathname + location.search;

let user = null;
let playerUrl = null; // kept here only: it goes into the page when play is pressed
let turns = 0;

/** Shows one state. Any player goes away, also one that is playing. */
function showState(name) {
  playerUrl = null;
  show(name); // before removing the player, so that keyboard focus isn't lost with it
  $("player").replaceChildren();
}

function showProblem(error) {
  turns += 1; // an older check that is still running must not replace this
  console.error(error);
  showState("problem");
  sayProblem(friendlyAuthError(error.code));
}

/**
 * Finds out what this person may see, shows it and returns its name. A newer check makes an older one
 * that is still running void.
 */
async function check(current) {
  const turn = ++turns;
  if (current?.uid !== user?.uid) clearMessages();
  user = current;
  for (const place of document.querySelectorAll("[data-user-email]")) place.textContent = user?.email ?? "";
  showState("loading");
  const { state: found, youtubeId, error } = await resolveAccess({
    user, getMember, getVideo: () => getVideo(program, session),
  });
  if (turn !== turns) return null;
  const state = isPaid && found === "not-invited" ? "not-bought" : found;
  if (state === "error") {
    showProblem(error);
    return "problem";
  }
  try {
    const url = state === "allowed" ? embedUrl(youtubeId) : null;
    showState(state);
    playerUrl = url;
    return state;
  } catch (problem) {
    showProblem(problem);
    return "problem";
  }
}

$("check-again-button").addEventListener("click", async () => {
  say($("check-again-message"), "");
  if (await check(user) !== "not-invited") return;
  say($("check-again-message"), "We checked again. This address hasn't been invited yet.");
  $("check-again-button").focus(); // it was gone for a moment
});

/** Puts the player in the page, playing from a number of seconds. */
function play(seconds = 0) {
  const frame = createPlayer(startingAt(playerUrl, seconds), $("player").dataset.title);
  $("player").replaceChildren(frame);
  $("player").hidden = false;
  frame.focus(); // before the button goes, so that focus moves straight to the player
  show("player");
}

$("play-button").addEventListener("click", () => {
  if (playerUrl) play();
});

// The times in the steps: play the video from there. Someone who can't watch is taken to the video,
// where the page says why (sign in, buy).
for (const button of document.querySelectorAll("button.seek")) {
  button.addEventListener("click", () => {
    if (playerUrl) play(Number(button.dataset.seek));
    $("video").scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

$("sign-in-link").href = $("finish-link").href = signInPath(siteRootPath(document.body.dataset.root, location.href), here);
setUpProblemView(showProblem);
$("other-account-button").addEventListener("click", () => act($("other-account-message"), signOut));
setUpConfirmView({ currentUser: () => user, next: check, returnPath: here });

if (isConfigured()) {
  showState("loading");
  onUser(check, showProblem);
} else {
  show("unavailable");
}
