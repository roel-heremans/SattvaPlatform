import { resolveAccess } from "./access.js";
import { connectionError, friendlyAuthError, signInPath, siteRootPath } from "./account-logic.js";
import { setUpConfirmView } from "./confirm-view.js";
import { getMember, getVideo, isConfigured, onUser, signOut } from "./firebase.js";
import { createPlayer, embedUrl } from "./player.js";
import { act, clearMessages, say, setUpRetry, show } from "./ui.js";

const $ = (id) => document.getElementById(id);
const { program, session } = $("video").dataset;
const here = location.pathname + location.search;

let user = null;
let playerUrl = null; // kept here only: it goes into the page when play is pressed
let turns = 0;
let giveUp; // timer, running while "One moment…" is shown

/** Shows one state. Any player goes away, also one that is playing. */
function showState(name) {
  clearTimeout(giveUp);
  if (name === "loading") giveUp = setTimeout(() => showProblem(connectionError()), 15000);
  playerUrl = null;
  show(name); // before removing the player, so that keyboard focus isn't lost with it
  $("player").replaceChildren();
}

function showProblem(error) {
  turns += 1; // an older check that is still running must not replace this
  console.error(error);
  showState("problem");
  say($("problem-message"), friendlyAuthError(error.code), true); // once visible, so that it is read out
}

/** Finds out what this person may see. A newer check makes an older one that is still running void. */
async function check(current) {
  const turn = ++turns;
  if (current?.uid !== user?.uid) clearMessages();
  user = current;
  for (const place of document.querySelectorAll("[data-user-email]")) place.textContent = user?.email ?? "";
  showState("loading");
  const { state, youtubeId, error } = await resolveAccess({
    user, getMember, getVideo: () => getVideo(program, session),
  });
  if (turn !== turns) return;
  if (state === "error") return showProblem(error);
  try {
    const url = state === "allowed" ? embedUrl(youtubeId) : null;
    showState(state);
    playerUrl = url;
  } catch (problem) {
    showProblem(problem);
  }
}

$("play-button").addEventListener("click", () => {
  if (!playerUrl) return;
  const frame = createPlayer(playerUrl, $("player").dataset.title);
  $("player").replaceChildren(frame);
  $("player").hidden = false;
  frame.focus(); // before the button goes, so that focus moves straight to the player
  show("player");
});

$("sign-in-link").href = $("finish-link").href = signInPath(siteRootPath(document.body.dataset.root, location.href), here);
setUpRetry();
$("other-account-button").addEventListener("click", () => act($("other-account-message"), signOut));
setUpConfirmView({ currentUser: () => user, next: check, returnPath: here });

if (isConfigured()) {
  showState("loading");
  onUser(check, showProblem);
} else {
  show("unavailable");
}
