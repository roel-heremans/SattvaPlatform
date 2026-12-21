// The admin page. Hiding the tools from others is only for clarity: firestore.rules protects the
// data. Names and addresses are always put in the page as text, never as HTML.
import { isDenied } from "./access.js";
import { signInPath, siteRootPath } from "./account-logic.js";
import {
  addInvites, contactableEmails, createReader, inviteReport, parseInvites, parseYouTubeId, readError, resolveAdmin,
  saveAndShow, saveError, withinLimit,
} from "./admin-logic.js";
import {
  deleteMember, giveCourse, isAdmin, listBuyers, listInvites, listMembers, listPrograms, listVideos, removeBuyer,
  removeInvite, removeVideo,
  saveInvites, saveVideo, setAccess,
} from "./firebase-admin-calls.js";
import { isConfigured, onUser, signOut } from "./firebase.js";
import { sayProblem, setUpProblemView } from "./problem-view.js";
import { act, clearMessages, copyText, onSubmit, reloadWhenOnline, say, show } from "./ui.js";

const $ = (id) => document.getElementById(id);
const catalog = JSON.parse($("catalog").textContent);
const allPrograms = catalog.filter((row, i) => catalog.findIndex(({ program }) => program === row.program) === i);
const programs = allPrograms.filter(({ paid }) => !paid); // only their buyers can watch the others
const courses = allPrograms.filter(({ paid }) => paid);

let turns = 0; // goes up when the account is checked again; work for an earlier turn is then void
let toolsShown = false; // whether an admin sees the lists
let videoRows = [];
let accessRows = [];
const uncertain = new Set(); // rows whose saved state isn't known; only a reload clears it
const saving = new Map(); // key of a row -> the turn in which the save that is now under way was started
let settled = 0; // how many of those saves have ended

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

/** createReader() for this page: shows nothing if someone else signed in while it was reading. */
function reader(list, draw) {
  const read = createReader(list, draw);
  return (wanted = () => true) => {
    const turn = turns;
    return read(() => turn === turns && wanted());
  };
}

/** Runs one of those functions within the time limit. A list that comes later isn't shown. */
async function inTime(readAndShow) {
  let over = false;
  try {
    return await withinLimit(readAndShow(() => !over));
  } catch (error) {
    over = true;
    throw error;
  }
}

/** For a count that may be wrong now, unless someone else has signed in meanwhile. */
function unknownCount(id) {
  const turn = turns;
  return () => { if (turn === turns) $(id).textContent = "?"; };
}

/**
 * For a video or access row whose last change may or may not be saved. Also after someone else signed
 * in: the change can still arrive, so the row that is shown for it now gets locked too.
 */
function unknownRow(key) {
  uncertain.add(key);
  for (const row of [...videoRows, ...accessRows]) if (row.key === key) row.showUnknown();
}

/**
 * saveAndShow() for a video or access row. If someone else signs in before the save ends, their row
 * has no controls until then (see update()): the save could still arrive after theirs and undo it.
 * A save that was made or refused while nobody saw the lists doesn't lock the row: whoever signs in
 * next gets lists that are read after it (see load()). Without an answer we can't know, so then it does.
 */
function storeRow(key, { save, ...rest }) {
  const turn = turns;
  saving.set(key, turn);
  let readLater = false;
  return saveAndShow({
    ...rest,
    save: async () => {
      try {
        await save();
        readLater = !toolsShown;
      } catch (error) {
        readLater = !toolsShown && isDenied(error);
        // After a refusal saveAndShow() doesn't read the list, but the next person's row needs it.
        throw turn === turns ? error : new Error("an earlier change was not saved", { cause: error });
      } finally {
        saving.delete(key);
        settled += 1;
      }
    },
    unknown: () => { if (!readLater) unknownRow(key); },
  });
}

/** Whether a save that someone started before the present turn is still under way. */
const isWaiting = (key) => saving.has(key) && saving.get(key) !== turns;
const WAITING = "An earlier change is still being saved. One moment…";

/**
 * The change of an uncertain row can't be stopped any more: it could still arrive and undo a newer
 * one. So the row has no controls until a reload.
 */
function lock(node, status) {
  if (node.querySelector("[data-reload]")) return;
  node.querySelector("[data-status]").textContent = `${status} Please reload this page.`;
  redraw(node.querySelector("h3"), () => {
    node.querySelector(".confirm")?.remove();
    for (const control of node.querySelectorAll("button")) control.hidden = control.disabled = true;
    for (const input of node.querySelectorAll("input")) input.readOnly = true;
  });
  const reload = button("Reload this page");
  reload.setAttribute("data-reload", "");
  reload.addEventListener("click", () => act(node.querySelector(".message"), () => reloadWhenOnline(), { describe: readError }));
  node.querySelector("[data-status]").closest("p").after(reload);
}

/** For a change that was still waiting when its row got locked. */
function refuseIfLocked(key) {
  if (uncertain.has(key)) throw explained("This last change was not sent. Please reload this page first.");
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
      "They can then only watch programs that are open to everyone, and courses they have bought.",
    ], "Yes, remove", () => change($("invited-message"), () => saveAndShow({
      save: () => removeInvite(email), done: `${email} is no longer on the invite list.`,
      refresh: showInvites, unknown: unknownCount("invite-count"),
    }))));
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
  const result = {
    invalid,
    ...await addInvites(valid, {
      list: async () => (await inTime(showInvites)).data, save: (emails) => withinLimit(saveInvites(emails)),
    }),
  };
  box.readOnly = false;
  if (turn !== turns) return "";
  if (result.listOld) unknownCount("invite-count")();
  box.value = [...invalid, ...result.notSaved, ...result.unsure].join("\n");
  const report = inviteReport(result);
  if (result.error || (invalid.length && !result.added.length)) throw explained(report, result.error);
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
    ], "Yes, delete", () => change($("member-message"), () => saveAndShow({
      save: () => deleteMember(member.id), done: `The record of ${member.email} is deleted.`,
      refresh: showMembers, unknown: unknownCount("member-count"),
    }))));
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
  const emails = inTime(showMembers).then(({ data }) => contactableEmails(data));
  const copied = withinLimit(copyText(emails.then((list) => {
    if (!list.length) throw new Error("nothing to copy"); // leaves the clipboard as it is
    return list.join(", ");
  }))).catch(() => false); // the browser didn't answer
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
    return `We couldn't confirm that your browser copied them. Please copy the ${count} from the box below yourself. ${bcc}`;
  }, { describe: (error) => (turn === turns ? `Nothing was copied. ${readError(error)}` : "") });
  copying = false;
});

// --- Buyers of a course. Without a course the page doesn't have this part. ---

function drawBuyers(buyers) {
  if (!courses.length) return;
  const time = ({ addedAt }) => addedAt?.toMillis?.() ?? 0;
  const newestFirst = [...buyers].sort((a, b) => time(b) - time(a));
  $("buyer-count").textContent = buyers.length;
  redraw($("buyers-list-heading"), () => $("buyer-list").replaceChildren(...newestFirst.map((buyer) => {
    const title = courses.find(({ program }) => program === buyer.program)?.programTitle ?? buyer.program;
    const row = document.createElement("li");
    const remove = button("Remove access", `Remove the access of ${buyer.email} to ${title}`);
    remove.addEventListener("click", () => ask(remove, [
      `Remove the access of ${buyer.email} to ${title}?`,
      "They can't watch it any more. This doesn't give any money back: do that in PayPal.",
    ], "Yes, remove", () => change($("buyer-message"), () => saveAndShow({
      save: () => removeBuyer(buyer.id), done: `${buyer.email} no longer has access.`,
      refresh: showBuyers, unknown: unknownCount("buyer-count"),
    }))));
    row.append(
      element("p", buyer.email, "record-name"),
      element("p", title),
      element("p", buyer.source === "paypal"
        ? `Paid with PayPal on ${date(buyer.addedAt)}, order ${buyer.orderId}`
        : `Given by hand on ${date(buyer.addedAt)}`),
      remove,
    );
    return row;
  })));
}
const readBuyers = () => (courses.length ? listBuyers() : []); // the database may not know them yet
const showBuyers = reader(readBuyers, drawBuyers);

if (courses.length) {
  onChange($("buyer-form"), async () => {
    const { valid: [email, second], invalid } = parseInvites($("buyer-email").value);
    if (!email || second || invalid.length) throw explained("Please enter one valid email address.");
    const program = $("buyer-program").value;
    const { data } = await inTime(showBuyers);
    // Also keeps the PayPal order of someone who paid.
    if (data.some(({ id }) => id === `${program}_${email}`)) return `${email} already has access.`;
    const text = await saveAndShow({
      save: () => giveCourse(program, email), done: `${email} now has access.`,
      refresh: showBuyers, unknown: unknownCount("buyer-count"),
    });
    $("buyer-email").value = "";
    return text;
  });
}

// --- Videos ---

/** One session. Returns { key, node, update(videos), showUnknown() }. */
function videoRow({ program, programTitle, session, sessionTitle }) {
  const node = fromTemplate("video-template");
  const key = `video ${program}_${session}`;
  const part = (selector) => node.querySelector(selector);
  const input = part("input");
  const area = part(".message");
  const remove = part("[data-remove]");
  const store = (save, done) => storeRow(key, { save, done, refresh: showVideos });
  part("[data-program]").textContent = programTitle;
  part("h3").textContent = sessionTitle;
  part("[type=submit]").setAttribute("aria-label", `Save link for ${sessionTitle}`);
  remove.setAttribute("aria-label", `Remove link of ${sessionTitle}`);

  onChange(part("form"), async () => {
    refuseIfLocked(key);
    const typed = input.value;
    const youtubeId = parseYouTubeId(typed);
    if (!youtubeId) {
      throw explained("That isn't a link to a YouTube video, so nothing was changed. On YouTube, press Share, "
        + "copy the link and paste it here.");
    }
    const text = await store(() => saveVideo(program, session, youtubeId), "The link is saved.");
    if (input.value === typed) input.value = "";
    return text;
  });
  remove.addEventListener("click", () => ask(remove, [
    `Remove the link of ${sessionTitle}?`,
    "The session page then says that the video will be here shortly. The video stays on YouTube.",
  ], "Yes, remove", () => change(area, () => {
    refuseIfLocked(key);
    return store(() => removeVideo(program, session), "The link is removed.");
  })));

  function showUnknown() {
    part("form").hidden = false;
    lock(node, "We don't know whether a link is saved.");
    part("[data-open]").hidden = true;
    part("[data-open]").removeAttribute("href");
  }

  function update(videos) {
    if (uncertain.has(key)) return showUnknown();
    const waiting = isWaiting(key);
    part("form").hidden = waiting;
    const video = !waiting && videos.find(({ id }) => id === `${program}_${session}`);
    // Someone may have typed it in the Firebase console.
    const works = video && parseYouTubeId(String(video.youtubeId)) === video.youtubeId;
    let status = "No link saved yet.";
    if (waiting) status = WAITING;
    else if (video) status = works ? "A link is saved." : "The saved link doesn't work. Please paste it again.";
    part("[data-status]").textContent = status;
    part("[data-open]").hidden = !works;
    if (works) part("[data-open]").href = `https://www.youtube.com/watch?v=${video.youtubeId}`;
    else part("[data-open]").removeAttribute("href");
    redraw(part("h3"), () => { remove.hidden = !video; });
  }
  return { key, node, update, showUnknown };
}
const showVideos = reader(listVideos, (videos) => videoRows.forEach((row) => row.update(videos)));

// --- Access ---

/** One program. Returns { key, node, update(settings), showUnknown() }. */
function accessRow({ program, programTitle, reviewed }) {
  const node = fromTemplate("access-template");
  const key = `access ${program}`;
  const part = (selector) => node.querySelector(selector);
  const toOpen = part("[data-to-open]");
  const toInvite = part("[data-to-invite]");
  part("h3").textContent = programTitle;
  toOpen.setAttribute("aria-label", `Open ${programTitle} to everyone`);
  toInvite.setAttribute("aria-label", `Go back to invite only for ${programTitle}`);
  const set = (access, done) => change(part(".message"), () => {
    refuseIfLocked(key);
    return storeRow(key, { save: () => setAccess(program, access), done, refresh: showAccess });
  });

  toOpen.addEventListener("click", () => ask(toOpen, [
    `Open ${programTitle} to everyone?`,
    "Anyone who creates an account and confirms their email address can then watch it, also people you didn't invite.",
    ...(reviewed ? [] : ["This program has not been medically reviewed yet."]),
  ], "Yes, open to everyone", () => set("open", "This program is now open to everyone.")));
  toInvite.addEventListener("click", () => set("invite", "This program is now by invitation."));

  function showUnknown() {
    lock(node, "We don't know whether this program is open or by invitation.");
  }

  function update(settings) {
    if (uncertain.has(key)) return showUnknown();
    const waiting = isWaiting(key);
    const open = settings.some(({ id, access }) => id === program && access === "open");
    let status = "By invitation: only people on the invite list can watch.";
    if (waiting) status = WAITING;
    else if (open) status = "Open to everyone: anyone with a confirmed email address can watch.";
    part("[data-status]").textContent = status;
    redraw(part("h3"), () => {
      toOpen.hidden = waiting || open;
      toInvite.hidden = waiting || !open;
    });
  }
  return { key, node, update, showUnknown };
}
const showAccess = reader(listPrograms, (settings) => accessRows.forEach((row) => row.update(settings)));

// --- Views ---

/** Empties everything that came from the database or was typed, before someone else may see it. */
function clearTools() {
  for (const id of ["invite-list", "member-list", "buyer-list", "video-list", "access-list"]) $(id)?.replaceChildren();
  for (const id of ["invite-count", "member-count", "buyer-count"]) if ($(id)) $(id).textContent = "";
  for (const id of ["invite-emails", "copy-emails", "buyer-email"]) if ($(id)) $(id).value = "";
  $("copy-by-hand").hidden = true;
  clearMessages();
}

function drawTools([invites, members, videos, settings, buyers]) {
  videoRows = catalog.map(videoRow);
  accessRows = programs.map(accessRow);
  $("video-list").replaceChildren(...videoRows.map(({ node }) => node));
  $("access-list").replaceChildren(...accessRows.map(({ node }) => node));
  drawInvites(invites);
  drawMembers(members);
  drawBuyers(buyers);
  videoRows.forEach((row) => row.update(videos));
  accessRows.forEach((row) => row.update(settings));
}

function showState(name) {
  toolsShown = name === "tools";
  show(name);
}

function showProblem(error) {
  turns += 1; // an older check that is still running must not replace this
  console.error(error);
  showState("problem");
  clearTools();
  sayProblem(readError(error));
}

/** Reads the lists, and again if the save of a row ended meanwhile: they could still be without it. */
async function load() {
  const before = settled;
  const lists = await Promise.all([listInvites(), listMembers(), listVideos(), listPrograms(), readBuyers()]);
  return before === settled ? lists : load();
}

async function check(user) {
  const turn = ++turns;
  showState("loading");
  clearTools();
  for (const place of document.querySelectorAll("[data-user-email]")) place.textContent = user?.email ?? "";
  const { state, data, error } = await resolveAdmin({ user, isAdmin, load });
  if (turn !== turns) return;
  if (state === "error") return showProblem(error);
  if (state === "tools") drawTools(data);
  showState(state);
}

$("sign-in-link").href = signInPath(siteRootPath(document.body.dataset.root, location.href), location.pathname);
$("other-account-button").addEventListener("click", () => act($("other-account-message"), signOut));
setUpProblemView(showProblem);

if (isConfigured()) {
  showState("loading");
  onUser(check, showProblem);
} else {
  show("unavailable");
}
