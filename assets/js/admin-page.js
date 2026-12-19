// The admin page. Hiding the tools from others is only for clarity: firestore.rules protects the
// data. Names and addresses are always put in the page as text, never as HTML.
import { connectionError, signInPath, siteRootPath } from "./account-logic.js";
import {
  addInvites, contactableEmails, inviteReport, parseInvites, parseYouTubeId, readError, resolveAdmin, saveError,
} from "./admin-logic.js";
import {
  deleteMember, isAdmin, listInvites, listMembers, listPrograms, listVideos, removeInvite, removeVideo,
  saveInvites, saveVideo, setAccess,
} from "./firebase-admin-calls.js";
import { isConfigured, onUser, signOut } from "./firebase.js";
import { act, clearMessages, copyText, onSubmit, say, setUpRetry, show } from "./ui.js";

const $ = (id) => document.getElementById(id);
const catalog = JSON.parse($("catalog").textContent);
const programs = catalog.filter((row, i) => catalog.findIndex(({ program }) => program === row.program) === i);

let turns = 0; // goes up when the account is checked again; work for an earlier turn is then void
let giveUp; // timer, running while "One moment…" is shown
let videoRows = [];
let accessRows = [];

// --- Building blocks ---

/** An element with text. The text is never read as HTML. */
function element(tag, text, className = "") {
  const made = document.createElement(tag);
  made.textContent = text;
  made.className = className;
  return made;
}

function button(text, label = text) {
  const made = element("button", text, "btn btn-secondary");
  made.type = "button";
  made.setAttribute("aria-label", label);
  return made;
}

function fromTemplate(id) {
  return $(id).content.firstElementChild.cloneNode(true);
}

/** Runs change(). If that takes away the button someone just pressed, focus goes to `heading`. */
function redraw(heading, change) {
  const focused = document.activeElement;
  change();
  if (!focused.isConnected || focused.closest("[hidden]")) heading.focus();
}

/** Asks for confirmation below `opener`, within the page. Only "yes" calls onYes(). */
function ask(opener, lines, yes, onYes) {
  const box = element("div", "", "confirm");
  box.tabIndex = -1;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", lines.join(" "));
  const yesButton = button(yes);
  const noButton = button("No, go back");
  box.append(...lines.map((line) => element("p", line)), yesButton, " ", noButton);
  const close = () => {
    opener.disabled = false;
    opener.focus(); // before the box goes, so that focus isn't lost
    box.remove();
  };
  noButton.addEventListener("click", close);
  yesButton.addEventListener("click", () => {
    close();
    onYes();
  });
  opener.disabled = true;
  opener.after(box);
  box.focus();
}

const describe = (error) => error.forAdmin ?? saveError(error);

/** Runs task() and returns its text, or nothing if someone else has signed in since `turn`. */
async function unlessChanged(task, turn = turns) {
  if (turn !== turns) return "";
  try {
    const text = await task();
    return turn === turns ? text : "";
  } catch (error) {
    if (turn !== turns) return "";
    throw error;
  }
}

/** Runs a change after a button press. If an earlier one is still running in `area`, it waits. */
function change(area, task) {
  const turn = turns;
  act(area, () => unlessChanged(task, turn), { describe, queue: true });
}

/** Runs a change when a form is sent. */
function onChange(form, task) {
  onSubmit(form, () => unlessChanged(task), { describe });
}

/** An error with its own explanation. */
function explained(text, cause) {
  return Object.assign(new Error("not done", { cause }), { forAdmin: text });
}

/** Returns a function that reads a list, shows it unless a newer reading was started, and returns it. */
function reader(list, draw) {
  let latest = 0;
  return async () => {
    const mine = ++latest;
    const turn = turns;
    const data = await list();
    if (mine === latest && turn === turns) draw(data);
    return data;
  };
}

/** Saves a change and shows the list again. Returns what to say. */
async function saveAndShow(save, done, refresh) {
  await save();
  try {
    await refresh();
  } catch (error) {
    console.error(error);
    return `${done} We couldn't show the latest list, so please reload this page.`;
  }
  return done;
}

function date(timestamp) {
  return timestamp?.toDate
    ? timestamp.toDate().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : "unknown date";
}

// --- Invites ---

function drawInvites(invites) {
  $("invite-count").textContent = invites.length;
  redraw($("invited-heading"), () => $("invite-list").replaceChildren(...invites.map(({ id: email, addedAt }) => {
    const row = document.createElement("li");
    const remove = button("Remove", `Remove ${email} from the invite list`);
    remove.addEventListener("click", () => ask(remove, [
      `Remove ${email} from the invite list?`,
      "They can then only watch programs that are open to everyone.",
    ], "Yes, remove", () => change($("invited-message"), () => saveAndShow(
      () => removeInvite(email), `${email} is no longer on the invite list.`, showInvites,
    ))));
    row.append(element("p", email, "record-name"), element("p", `Added ${date(addedAt)}`), remove);
    return row;
  })));
}
const showInvites = reader(listInvites, drawInvites);

onChange($("invite-form"), async () => {
  const turn = turns;
  const box = $("invite-emails");
  const { valid, invalid } = parseInvites(box.value);
  if (!valid.length && !invalid.length) throw explained("Please enter at least one email address.");
  box.readOnly = true; // what is left to correct replaces the text afterwards
  const result = { invalid, ...await addInvites(valid, { list: showInvites, save: saveInvites }) };
  box.readOnly = false;
  if (turn !== turns) return "";
  box.value = [...invalid, ...result.notSaved, ...result.unsure].join("\n");
  const report = inviteReport(result);
  if (result.error) throw explained(report, result.error);
  return report;
});

// --- Members ---

function drawMembers(members) {
  const time = ({ createdAt }) => createdAt?.toMillis?.() ?? 0;
  const newestFirst = [...members].sort((a, b) => time(b) - time(a));
  $("member-count").textContent = members.length;
  redraw($("members-heading"), () => $("member-list").replaceChildren(...newestFirst.map((member) => {
    const row = document.createElement("li");
    const remove = button("Delete record", `Delete the record of ${member.name}, ${member.email}`);
    remove.addEventListener("click", () => ask(remove, [
      `Delete the record of ${member.name} (${member.email})?`,
      "This removes their name, address and contact permission here. It can't be undone.",
      "Their sign-in account stays. To remove that too, open the Firebase console, go to Authentication, "
        + "then Users, and delete it there. If they are on the invite list, remove them from that list too.",
    ], "Yes, delete", () => change($("member-message"), () => saveAndShow(
      () => deleteMember(member.id), `The record of ${member.email} is deleted.`, showMembers,
    ))));
    row.append(
      element("p", member.name, "record-name"),
      element("p", member.email),
      element("p", `Joined ${date(member.createdAt)}`),
      element("p", member.contactOk === true ? "Permission to email: yes" : "Permission to email: no"),
      remove,
    );
    return row;
  })));
}
const showMembers = reader(listMembers, drawMembers);

let copying = false;
$("copy-button").addEventListener("click", async () => {
  if (copying) return;
  copying = true;
  $("copy-by-hand").hidden = true;
  $("copy-emails").value = "";
  // Started here and not inside act(), because Safari only allows it during the click itself.
  const emails = showMembers().then(contactableEmails);
  const copied = copyText(emails.then((list) => {
    if (!list.length) throw new Error("nothing to copy"); // leaves the clipboard as it is
    return list.join(", ");
  }));
  const turn = turns;
  await act($("copy-message"), async () => {
    const list = await emails;
    const done = await copied;
    if (turn !== turns) return "";
    if (!list.length) return "Nobody has given permission, so nothing was copied.";
    const count = list.length === 1 ? "1 address" : `${list.length} addresses`;
    const bcc = "Paste into the BCC field of your email, not To or CC, so that people don't see each other's address.";
    if (done) return `${count} copied. ${bcc}`;
    $("copy-emails").value = list.join(", ");
    $("copy-by-hand").hidden = false;
    $("copy-emails").focus();
    $("copy-emails").select();
    return `Your browser didn't let us copy. Please copy the ${count} from the box below yourself. ${bcc}`;
  }, { describe: (error) => (turn === turns ? `Nothing was copied. ${readError(error)}` : "") });
  copying = false;
});

// --- Videos ---

/** One session. Returns { node, update(videos) }. */
function videoRow({ program, programTitle, session, sessionTitle }) {
  const node = fromTemplate("video-template");
  const part = (selector) => node.querySelector(selector);
  const input = part("input");
  const area = part(".message");
  const remove = part("[data-remove]");
  part("[data-program]").textContent = programTitle;
  part("h3").textContent = sessionTitle;
  part("[type=submit]").setAttribute("aria-label", `Save link for ${sessionTitle}`);
  remove.setAttribute("aria-label", `Remove link of ${sessionTitle}`);

  onChange(part("form"), async () => {
    const typed = input.value;
    const youtubeId = parseYouTubeId(typed);
    if (!youtubeId) {
      throw explained("That isn't a link to a YouTube video, so nothing was changed. On YouTube, press Share, "
        + "copy the link and paste it here.");
    }
    const text = await saveAndShow(() => saveVideo(program, session, youtubeId), "The link is saved.", showVideos);
    if (input.value === typed) input.value = "";
    return text;
  });
  remove.addEventListener("click", () => ask(remove, [
    `Remove the link of ${sessionTitle}?`,
    "The session page then says that the video will be here shortly. The video stays on YouTube.",
  ], "Yes, remove", () => change(area, () => saveAndShow(
    () => removeVideo(program, session), "The link is removed.", showVideos,
  ))));

  function update(videos) {
    const video = videos.find(({ id }) => id === `${program}_${session}`);
    // Someone may have typed it in the Firebase console.
    const works = video && parseYouTubeId(String(video.youtubeId)) === video.youtubeId;
    let status = "No link saved yet.";
    if (video) status = works ? "A link is saved." : "The saved link doesn't work. Please paste it again.";
    part("[data-status]").textContent = status;
    part("[data-open]").hidden = !works;
    if (works) part("[data-open]").href = `https://www.youtube.com/watch?v=${video.youtubeId}`;
    else part("[data-open]").removeAttribute("href");
    redraw(part("h3"), () => { remove.hidden = !video; });
  }
  return { node, update };
}
const showVideos = reader(listVideos, (videos) => videoRows.forEach((row) => row.update(videos)));

// --- Access ---

/** One program. Returns { node, update(settings) }. */
function accessRow({ program, programTitle, reviewed }) {
  const node = fromTemplate("access-template");
  const part = (selector) => node.querySelector(selector);
  const toOpen = part("[data-to-open]");
  const toInvite = part("[data-to-invite]");
  part("h3").textContent = programTitle;
  toOpen.setAttribute("aria-label", `Open ${programTitle} to everyone`);
  toInvite.setAttribute("aria-label", `Go back to invite only for ${programTitle}`);
  const set = (access, done) => change(part(".message"), () => saveAndShow(
    () => setAccess(program, access), done, showAccess,
  ));

  toOpen.addEventListener("click", () => ask(toOpen, [
    `Open ${programTitle} to everyone?`,
    "Anyone who creates an account and confirms their email address can then watch it, also people you didn't invite.",
    ...(reviewed ? [] : ["This program has not been medically reviewed yet."]),
  ], "Yes, open to everyone", () => set("open", "This program is now open to everyone.")));
  toInvite.addEventListener("click", () => set("invite", "This program is now by invitation."));

  function update(settings) {
    const open = settings.some(({ id, access }) => id === program && access === "open");
    part("[data-status]").textContent = open
      ? "Open to everyone: anyone with a confirmed email address can watch."
      : "By invitation: only people on the invite list can watch.";
    redraw(part("h3"), () => {
      toOpen.hidden = open;
      toInvite.hidden = !open;
    });
  }
  return { node, update };
}
const showAccess = reader(listPrograms, (settings) => accessRows.forEach((row) => row.update(settings)));

// --- Views ---

/** Empties everything that came from the database or was typed, before someone else may see it. */
function clearTools() {
  for (const id of ["invite-list", "member-list", "video-list", "access-list"]) $(id).replaceChildren();
  for (const id of ["invite-emails", "copy-emails"]) $(id).value = "";
  $("copy-by-hand").hidden = true;
  clearMessages();
}

function drawTools([invites, members, videos, settings]) {
  videoRows = catalog.map(videoRow);
  accessRows = programs.map(accessRow);
  $("video-list").replaceChildren(...videoRows.map(({ node }) => node));
  $("access-list").replaceChildren(...accessRows.map(({ node }) => node));
  drawInvites(invites);
  drawMembers(members);
  videoRows.forEach((row) => row.update(videos));
  accessRows.forEach((row) => row.update(settings));
}

function showState(name) {
  clearTimeout(giveUp);
  if (name === "loading") giveUp = setTimeout(() => showProblem(connectionError()), 15000);
  show(name);
}

function showProblem(error) {
  turns += 1; // an older check that is still running must not replace this
  console.error(error);
  showState("problem");
  say($("problem-message"), readError(error), true); // once visible, so that it is read out
}

async function check(user) {
  const turn = ++turns;
  showState("loading");
  clearTools();
  for (const place of document.querySelectorAll("[data-user-email]")) place.textContent = user?.email ?? "";
  const { state, data, error } = await resolveAdmin({
    user, isAdmin, load: () => Promise.all([listInvites(), listMembers(), listVideos(), listPrograms()]),
  });
  if (turn !== turns) return;
  if (state === "error") return showProblem(error);
  if (state === "tools") drawTools(data);
  showState(state);
}

$("sign-in-link").href = signInPath(siteRootPath(document.body.dataset.root, location.href), location.pathname);
$("other-account-button").addEventListener("click", () => act($("other-account-message"), signOut));
setUpRetry();

if (isConfigured()) {
  showState("loading");
  onUser(check, showProblem);
} else {
  show("unavailable");
}
