// The "confirm your email address" view (partials/confirm_address.html.j2), shared by the sign-in
// and session pages.
import { refreshUser, sendConfirmation } from "./firebase.js";
import { act } from "./ui.js";

/**
 * Makes the buttons work. currentUser() returns the person the page is showing, next(user) is
 * called once their address is confirmed, and the link in the email leads back to `returnPath`.
 * Returns send(user, options), which sends the email; the options are those of act().
 */
export function setUpConfirmView({ currentUser, next, returnPath }) {
  const area = document.getElementById("confirm-message");

  async function sendLink(person) {
    const left = () => currentUser()?.uid !== person.uid; // changed account in the meantime
    if (left()) return;
    try {
      await sendConfirmation(person.uid, returnPath);
    } catch (error) {
      if (left()) return;
      throw error;
    }
    if (left()) return;
    return `We have sent an email to ${person.email}. It can take a few minutes. If you don't see it, look in your spam folder.`;
  }

  const send = (person, options) => act(area, () => sendLink(person), options);

  document.getElementById("resend-button").addEventListener("click", () => send(currentUser()));
  document.getElementById("confirmed-button").addEventListener("click", () => act(area, async () => {
    const refreshed = await refreshUser();
    if (!refreshed.emailVerified) {
      return "Your address isn't confirmed yet. Please open the link in our email, then press the button again.";
    }
    await next(refreshed);
  }));
  return send;
}
