import { friendlyAuthError, memberToSave, safeReturnPath, siteRootPath } from "./account-logic.js";
import {
  createAccount, getMember, isConfigured, onUser, refreshUser, resetPassword, saveMember,
  sendConfirmation, serverTime, signInWithEmail, signInWithGoogle, signOut,
} from "./firebase.js";
import { act, clearMessages, onSubmit, requireText, say, show } from "./ui.js";

const $ = (id) => document.getElementById(id);
const root = siteRootPath(document.body.dataset.root, location.href);
const returnPath = safeReturnPath(new URLSearchParams(location.search).get("return"), root, location.origin);

let user = null;
let turns = 0;

const leave = () => location.replace(returnPath);

// The views for signed-out people are ordinary links (#create, #reset), so the Back button works.
function showStart() {
  const asked = location.hash.slice(1);
  show(["create", "reset"].includes(asked) ? asked : "sign-in");
}

function showProblem(error) {
  console.error(error);
  say($("problem-message"), friendlyAuthError(error.code), true);
  show("problem");
}

/** Goes to the one thing this person still has to do, or back to the page they came from. */
async function next(current) {
  const turn = ++turns;
  if (current?.uid !== user?.uid) { // never keep someone else's answers or messages
    $("finish-form").reset();
    clearMessages();
  }
  user = current;
  if (!user) return showStart();
  for (const place of document.querySelectorAll("[data-user-email]")) place.textContent = user.email;
  if (!user.emailVerified) return show("confirm");
  show("loading");
  try {
    const member = await getMember(user.uid);
    if (turn !== turns) return;
    if (member) return leave();
    if (!$("finish-name").value) $("finish-name").value = (user.displayName ?? "").slice(0, 100);
    checkName();
    show("finish");
  } catch (error) {
    if (turn === turns) showProblem(error);
  }
}

async function sendLink(person) {
  const left = () => user?.uid !== person.uid; // changed account in the meantime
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

const checkName = requireText($("finish-name"), "Please enter your name.");

onSubmit($("sign-in-form"), async (form) => {
  await signInWithEmail(form.email.value.trim(), form.password.value);
  form.reset();
});

onSubmit($("create-form"), async (form) => {
  user = await createAccount(form.email.value.trim(), form.password.value);
  form.reset();
  const person = user;
  // Queued: a message for another account may still be on its way out, and this one must not be lost.
  act($("confirm-message"), () => sendLink(person), { queue: true });
});

onSubmit($("reset-form"), async (form) => {
  const email = form.email.value.trim();
  await resetPassword(email, returnPath);
  return `If there is an account for ${email}, we have sent an email with a link to choose a new password. If you don't see it, look in your spam folder.`;
});

// Not through act(): when the Google window got lost, pressing again has to open a new one.
let googleTries = 0;
$("google-button").addEventListener("click", async () => {
  const area = $("google-message");
  const attempt = ++googleTries;
  say(area, "A Google window opens. Sign in there to continue. If you don't see it, press the button again.");
  try {
    await signInWithGoogle();
    say(area, "");
  } catch (error) {
    if (attempt !== googleTries) return;
    console.error(error);
    say(area, friendlyAuthError(error.code), true);
  }
});

$("confirmed-button").addEventListener("click", () => act($("confirm-message"), async () => {
  const refreshed = await refreshUser();
  if (!refreshed.emailVerified) {
    return "Your address isn't confirmed yet. Please open the link in our email, then press the button again.";
  }
  await next(refreshed);
}));

$("resend-button").addEventListener("click", () => {
  const person = user;
  act($("confirm-message"), () => sendLink(person));
});

onSubmit($("finish-form"), async (form) => {
  const { uid, email } = user;
  const answers = { name: form.elements.name.value, email, contactOk: form.contactOk.checked };
  const existing = await getMember(uid);
  await saveMember(uid, memberToSave(existing, { ...answers, now: await serverTime() }));
  leave();
});

$("other-account-button").addEventListener("click", () => act($("other-account-message"), async () => {
  history.replaceState(null, "", location.pathname + location.search); // drop #create
  await signOut();
}));

$("retry-button").addEventListener("click", () => location.reload());
addEventListener("hashchange", () => { if (!user) showStart(); });

if (isConfigured()) onUser(next, showProblem);
else show("unavailable");
