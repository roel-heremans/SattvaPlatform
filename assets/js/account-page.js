import { deleteAccount, deletionMessage, friendlyAuthError, memberUpdate, signInPath, siteRootPath } from "./account-logic.js";
import {
  deletionService, getMember, isConfigured, onUser, saveMember, serverTime, signOut, usesPassword,
} from "./firebase.js";
import { act, onSubmit, requireText, say, show } from "./ui.js";

const $ = (id) => document.getElementById(id);
const signInUrl = signInPath(siteRootPath(document.body.dataset.root, location.href), location.pathname);
const form = $("details-form");
const checkName = requireText($("account-name"), "Please enter your name.");

let user = null;
let hasMember = false;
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
  if (leaving) return;
  if (!current) return location.replace(signInUrl);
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
    if (member) fill(member);
    showAccount();
  } catch (error) {
    if (turn === turns) showProblem(error);
  }
}

function showProblem(error) {
  console.error(error);
  say($("problem-message"), friendlyAuthError(error.code), true);
  show("problem");
}

onSubmit(form, async () => {
  const before = await getMember(user.uid);
  if (!before) {
    hasMember = false;
    return showAccount();
  }
  // If the box wasn't touched here, keep what is stored: it may have been changed elsewhere.
  const box = form.contactOk;
  const contactOk = box.checked === box.defaultChecked ? before.contactOk : box.checked;
  const changes = memberUpdate(before, { name: $("account-name").value, contactOk, now: await serverTime() });
  await saveMember(user.uid, { ...changes, email: user.email });
  fill({ ...before, ...changes });
  return "Your changes are saved.";
});

$("sign-out-button").addEventListener("click", () => act($("sign-out-message"), async () => {
  leaving = true;
  try {
    await signOut();
  } catch (error) {
    leaving = false;
    throw error;
  }
  show("signed-out");
}));

onSubmit($("delete-form"), async () => {
  leaving = true;
  try {
    await deleteAccount(deletionService($("delete-password").value));
  } catch (error) {
    leaving = false;
    if (error.step === "deleteUser") hasMember = false;
    throw error;
  } finally {
    $("delete-password").value = "";
  }
  show("deleted");
}, { describe: deletionMessage });

$("retry-button").addEventListener("click", () => location.reload());
addEventListener("hashchange", () => { if (user && !leaving) showAccount(); });

$("finish-link").href = signInUrl;
if (isConfigured()) onUser(next, showProblem);
else show("unavailable");
