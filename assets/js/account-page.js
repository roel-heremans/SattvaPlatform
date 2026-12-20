import {
  deleteAccount, deletionEndedMessage, deletionMessage, deletionProgress, friendlyAuthError,
  memberUpdate, saysAccountGone, signInPath, siteRootPath,
} from "./account-logic.js";
import {
  deletionService, getMember, isConfigured, onUser, saveMember, serverTime, signedInUser, signOut,
  usesPassword,
} from "./firebase.js";
import { isAdmin } from "./firebase-admin-calls.js";
import { sayProblem, setUpProblemView } from "./problem-view.js";
import { act, clearMessages, onSubmit, requireText, say, show } from "./ui.js";

const $ = (id) => document.getElementById(id);
const signInUrl = signInPath(siteRootPath(document.body.dataset.root, location.href), location.pathname);
const form = $("details-form");
const checkName = requireText($("account-name"), "Please enter your name.");

let user = null;
let hasMember = false;
let progress = null; // how far earlier attempts to delete this account got
let turns = 0;
let leaving = false; // signing out or deleting here, so stay on this page to say how it went

function showAccount() {
  if (location.hash === "#delete") show("delete");
  else show(hasMember ? "details" : "unfinished");
}

function fill({ name, contactOk }) {
  $("account-name").value = name;
  form.contactOk.checked = form.contactOk.defaultChecked = contactOk;
  checkName();
}

async function next(current) {
  const turn = ++turns;
  $("admin-link").hidden = true;
  if (leaving) return;
  if (!current) {
    if (["deleteMember", "deleteUser"].includes(progress)) return showEnded();
    return location.replace(signInUrl);
  }
  if (user && current.uid !== user.uid) clearMessages();
  user = current;
  for (const place of document.querySelectorAll("[data-user-email]")) place.textContent = user.email;
  const password = usesPassword(user);
  $("delete-with-password").hidden = !password;
  $("delete-password").disabled = !password;
  $("delete-with-google").hidden = password;
  try {
    const member = await getMember(user.uid);
    if (turn !== turns) return;
    hasMember = member !== null;
    progress = member ? null : "noRecord";
    if (member) fill(member);
    showAccount();
    isAdmin(user.uid).then((yes) => { if (turn === turns) $("admin-link").hidden = !yes; }).catch(console.error);
  } catch (error) {
    if (turn === turns) showProblem(error);
  }
}

/** Deletion stopped and nobody is signed in any more, so trying again here can't work. */
function showEnded(accountGone = false) {
  user = null;
  $("ended-message").textContent = deletionEndedMessage(progress, accountGone);
  // One main button. After deleting the sign-in account, not "Sign in": Google would create it again.
  $("ended-home").hidden = progress !== "deleteUser";
  $("ended-sign-in").hidden = progress === "deleteUser";
  show("ended");
}

function showProblem(error) {
  turns += 1; // an older check that is still running must not replace this
  console.error(error);
  show("problem");
  sayProblem(friendlyAuthError(error.code));
}

onSubmit(form, async () => {
  const { uid, email } = user; // another tab may change account while this is being saved
  const name = $("account-name").value;
  const box = form.contactOk;
  const { checked } = box;
  const touched = checked !== box.defaultChecked;
  const before = await getMember(uid);
  if (user?.uid !== uid) return;
  if (!before) {
    hasMember = false;
    return showAccount();
  }
  // If the box wasn't touched here, keep what is stored: it may have been changed elsewhere.
  const contactOk = touched ? checked : before.contactOk;
  const changes = memberUpdate(before, { name, contactOk, now: await serverTime() });
  await saveMember(uid, { ...changes, email });
  if (user?.uid !== uid) return;
  progress = null;
  fill({ ...before, ...changes });
  return "Your changes are saved.";
});

async function leave() {
  leaving = true;
  try {
    await signOut();
  } catch (error) {
    leaving = false;
    throw error;
  }
  show("signed-out");
}
$("sign-out-button").addEventListener("click", () => act($("sign-out-message"), leave));

onSubmit($("delete-form"), async (deleteForm) => {
  const { uid } = user;
  const earlier = progress;
  const password = $("delete-password").value;
  $("delete-password").value = "";
  if (!usesPassword(user)) {
    say(deleteForm.querySelector(".message"),
      "A Google window opens. Sign in there to continue. If you don't see it, look behind this window.");
  }
  leaving = true;
  $("keep-link").hidden = true; // too late to change your mind while this runs
  try {
    await deleteAccount(deletionService(uid, password));
  } catch (error) {
    progress = deletionProgress(earlier, error.step);
    if (progress === "deleteUser") hasMember = false;
    // The sign-in account may be gone although the answer got lost.
    const { user: current, gone } = await signedInUser({ check: progress === "deleteUser" });
    leaving = false;
    if (!current) return showEnded(gone || saysAccountGone(error.code));
    if (current.uid !== uid) return location.reload();
    // Someone may have pressed Back meanwhile. Stay here to show the message, with working links.
    if (location.hash !== "#delete") history.replaceState(null, "", "#delete");
    throw Object.assign(error, { earlier });
  } finally {
    $("keep-link").hidden = false;
  }
  show("deleted");
}, { describe: (error) => deletionMessage(error, error.earlier) });

setUpProblemView(showProblem, leave);
addEventListener("hashchange", () => { if (user && !leaving) showAccount(); });

$("finish-link").href = $("ended-sign-in").href = signInUrl;
if (isConfigured()) {
  show("loading");
  onUser(next, showProblem);
} else {
  show("unavailable");
}
