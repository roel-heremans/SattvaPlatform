// Shows "Account" instead of "Sign in" to people who are signed in on this device.
// Only a convenience: it doesn't load Firebase and protects nothing.
import { signInPath, siteRootPath } from "./account-logic.js";

const link = document.querySelector("[data-account-link]");
const signInLabel = link.textContent;
const root = siteRootPath(document.body.dataset.root, location.href);

function signedIn() {
  try {
    return localStorage.getItem("signedIn") === "yes";
  } catch {
    return false;
  }
}

function update() {
  if (signedIn()) {
    link.textContent = link.dataset.accountLabel;
    link.href = link.dataset.accountHref;
    return;
  }
  link.textContent = signInLabel;
  // Come back to this page afterwards. On the sign-in page, keep the page people came from.
  const onSignInPage = location.pathname.startsWith(`${root}sign-in/`);
  link.href = onSignInPage
    ? location.pathname + location.search
    : signInPath(root, location.pathname + location.search + location.hash);
}

for (const event of ["signedinchange", "storage", "pageshow", "hashchange"]) addEventListener(event, update);
update();
