// The "problem" view (partials/problem.html.j2), shared by every page that signs people in.
import { signOut, signedInUser } from "./firebase.js";
import { act, say, setUpRetry } from "./ui.js";

const area = document.getElementById("problem-message");
const account = document.getElementById("problem-account");

/** Makes the buttons work. showProblem(error) is called when "One moment…" has been shown for too long. */
export function setUpProblemView(showProblem, leave = signOut) {
  setUpRetry(showProblem);
  document.getElementById("problem-sign-out").addEventListener("click", () => act(area, leave));
}

/** Says what is wrong. Call it once the view is visible, so that it is read out. */
export async function sayProblem(text) {
  say(area, text, true);
  account.hidden = true;
  // Also when the page itself couldn't find out who is signed in. Without Firebase's code nobody can sign out.
  const { user } = await signedInUser().catch(() => ({ user: null }));
  account.querySelector("[data-user-email]").textContent = user?.email ?? "";
  account.hidden = !user;
}
