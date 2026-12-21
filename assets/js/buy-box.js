// Buying a course, on its program page. This only shows how far someone is: the payment service (payments/) sets
// the price and checks the payment, and firestore.rules protects the videos.
import { friendlyAuthError, signInPath, siteRootPath } from "./account-logic.js";
import {
  CANCELLED, CONSENT, askService, buyError, isOver, orderMemory, paypalAddress, resolvePurchase,
} from "./buy-logic.js";
import { payments } from "./config.js";
import { getMember, hasCourse, isConfigured, onUser } from "./firebase.js";
import { sayProblem, setUpProblemView } from "./problem-view.js";
import { act, clearMessages, say, show } from "./ui.js";

const $ = (id) => document.getElementById(id);
const { program } = $("buy").dataset;
const canPay = Boolean(payments.service && payments.paypalClientId);

let user = null;
let lastOrder = null; // for a browser that doesn't let us store anything
let turns = 0; // goes up when the account is checked again; work for an earlier turn is then void

const memory = (person) => orderMemory(() => localStorage, program, person.uid);

function showState(name) {
  show(name);
  $("paypal-buttons").replaceChildren();
  $("pay-button").hidden = false;
}

function showProblem(error) {
  turns += 1;
  console.error(error);
  showState("problem");
  sayProblem(friendlyAuthError(error.code));
}

async function check(current) {
  const turn = ++turns;
  if (current?.uid !== user?.uid) {
    clearMessages();
    $("buy-consent").checked = false;
    lastOrder = null;
  }
  user = current;
  for (const place of document.querySelectorAll("[data-user-email]")) place.textContent = user?.email ?? "";
  showState("loading");
  const { state, error } = await resolvePurchase({
    user, getMember, hasCourse: (email) => hasCourse(program, email), canPay,
  });
  if (turn !== turns) return;
  if (state === "error") return showProblem(error);
  if (state === "bought") memory(user).forget();
  const orderId = state === "buy" && memory(user).get();
  if (orderId) return finish(orderId); // approved earlier, but we never saw how it ended
  showState(state);
}

async function ask(person, address, body) {
  return askService(payments.service + address, await person.getIdToken(), body);
}

/** Has the service take the payment of an approved order and open the course. Safe to repeat. */
async function finish(orderId) {
  const turn = ++turns;
  const person = user;
  const mine = () => turn === turns;
  showState("checking");
  try {
    const { status } = await ask(person, "/capture", { orderId });
    if (status === "bought") memory(person).forget();
    if (mine()) showState(status);
  } catch (error) {
    console.error(error);
    if (isOver(error)) memory(person).forget();
    if (!mine()) return;
    showState(isOver(error) ? "buy" : "unsure");
    if (isOver(error)) say($("buy-message"), buyError(error), true);
  }
}

$("unsure-button").addEventListener("click", () => {
  const orderId = memory(user).get() ?? lastOrder;
  if (orderId) finish(orderId);
  else check(user);
});
let loading = null;
function loadPayPal() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = paypalAddress(payments.paypalClientId);
    script.onload = () => resolve(globalThis.paypal);
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("PayPal's code didn't load"));
    };
    document.head.append(script);
  });
  return loading;
}

$("pay-button").addEventListener("click", () => act($("buy-message"), async () => {
  const turn = turns;
  const person = user;
  if (!$("buy-consent").checked) {
    $("buy-consent").focus();
    throw Object.assign(new Error("no consent"), { say: CONSENT });
  }
  const paypal = await loadPayPal();
  if (turn !== turns) return "";
  let problem = null;
  $("pay-button").hidden = true;
  $("paypal-buttons").focus();
  await paypal.Buttons({
    // Someone may take back the tick while PayPal's buttons are there.
    onClick: (_, actions) => {
      if ($("buy-consent").checked) return actions.resolve();
      say($("buy-message"), CONSENT, true);
      return actions.reject();
    },
    createOrder: async () => {
      problem = null;
      say($("buy-message"), "");
      try {
        return (await ask(person, "/order", { program })).orderId;
      } catch (error) {
        problem = error;
        throw error;
      }
    },
    onApprove: ({ orderID }) => {
      memory(person).keep(orderID);
      if (person.uid !== user?.uid) return undefined; // continues when this person signs in again
      lastOrder = orderID;
      return finish(orderID);
    },
    onCancel: () => say($("buy-message"), CANCELLED),
    onError: (error) => {
      console.error(error);
      if (problem?.reason === "already-bought") check(user);
      else if (turn === turns) say($("buy-message"), buyError(problem ?? error), true);
    },
  }).render("#paypal-buttons");
  return "";
}, { describe: (error) => error.say ?? buyError(error) }));

$("buy-consent").addEventListener("change", () => { if ($("buy-consent").checked) say($("buy-message"), ""); });

const root = siteRootPath(document.body.dataset.root, location.href);
for (const link of document.querySelectorAll("[data-sign-in]")) link.href = signInPath(root, location.pathname);
setUpProblemView(showProblem);

if (!isConfigured()) {
  show("unavailable");
} else {
  showState("loading");
  onUser(check, showProblem);
}
