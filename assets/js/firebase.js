// The only file that uses the Firebase SDK. It is loaded from Google when a page first needs it,
// so pages without sign-in send nothing to Google.
import { signInPath, siteRootPath } from "./account-logic.js";
import { AUTH_EMULATOR, FIRESTORE_EMULATOR, emulatorConfig, firebaseConfig, useEmulators } from "./config.js";

const SDK = "https://www.gstatic.com/firebasejs/13.5.1";

/** False until config.js is filled in. Always true on localhost, which uses the emulators. */
export function isConfigured() {
  return useEmulators || Object.values(firebaseConfig).every(Boolean);
}

// The small "lite" Firestore is enough, and its saves fail when offline instead of waiting forever.
async function load() {
  const [app, auth, store] = await Promise.all(
    ["app", "auth", "firestore-lite"].map((name) => import(`${SDK}/firebase-${name}.js`)));
  const firebase = app.initializeApp(useEmulators ? emulatorConfig : firebaseConfig);
  const session = auth.getAuth(firebase);
  session.languageCode = "en";
  const db = store.getFirestore(firebase);
  if (useEmulators) {
    auth.connectAuthEmulator(session, AUTH_EMULATOR, { disableWarnings: true });
    store.connectFirestoreEmulator(db, FIRESTORE_EMULATOR.host, FIRESTORE_EMULATOR.port);
  }
  auth.onAuthStateChanged(session, rememberForHeader);
  return { auth, store, session, db };
}

let loading;
function sdk() {
  loading ??= load();
  return loading;
}

// header.js reads this, so that it can say "Account" without loading Firebase on every page.
function rememberForHeader(user) {
  try {
    if (user) localStorage.setItem("signedIn", "yes");
    else localStorage.removeItem("signedIn");
  } catch {
    // Storage can be switched off; the header then keeps saying "Sign in".
  }
  dispatchEvent(new Event("signedinchange"));
}

// --- Signing in ---

/**
 * Calls callback(user or null) now and whenever someone signs in or out.
 * Confirming an address does not trigger it: call refreshUser() for that.
 * A user with emailVerified true also has a token that says so, which the database rules need.
 * onError(error) is called if Firebase can't be reached. Returns a function that stops listening.
 */
export function onUser(callback, onError = console.error) {
  let stop = () => {};
  let stopped = false;
  let latest = 0;
  const changed = async (user) => {
    const turn = ++latest;
    const current = () => !stopped && turn === latest;
    try {
      if (user?.emailVerified) {
        const { claims } = await user.getIdTokenResult();
        if (!claims.email_verified) await user.getIdToken(true);
      }
    } catch (error) {
      if (current()) onError(error);
      return;
    }
    if (current()) callback(user);
  };
  sdk().then(({ auth, session }) => {
    if (!stopped) stop = auth.onAuthStateChanged(session, changed);
  }).catch(onError);
  return () => {
    stopped = true;
    stop();
  };
}

export async function signInWithGoogle() {
  const { auth, session } = await sdk();
  return (await auth.signInWithPopup(session, googleProvider(auth))).user;
}

export async function signInWithEmail(email, password) {
  const { auth, session } = await sdk();
  return (await auth.signInWithEmailAndPassword(session, email, password)).user;
}

/**
 * Creates the sign-in account only. Call sendConfirmation() next. Fails with
 * auth/email-already-in-use for a known address, so this does reveal that it has an account.
 */
export async function createAccount(email, password) {
  const { auth, session } = await sdk();
  return (await auth.createUserWithEmailAndPassword(session, email, password)).user;
}

/** Succeeds for unknown addresses too, so this form does not reveal who has an account. */
export async function resetPassword(email, returnPath) {
  const { auth, session } = await sdk();
  try {
    await auth.sendPasswordResetEmail(session, email, backToSite(returnPath));
  } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
  }
}

/** Emails the signed-in person a link to confirm their address. */
export async function sendConfirmation(returnPath) {
  const { auth, session } = await sdk();
  await auth.sendEmailVerification(session.currentUser, backToSite(returnPath));
}

/** Fetches the account again, with a new token. Returns the user, with emailVerified up to date. */
export async function refreshUser() {
  const { session } = await sdk();
  await session.currentUser.reload();
  await session.currentUser.getIdToken(true);
  return session.currentUser;
}

/**
 * The person signed in now, or null. With `check`, first asks Firebase whether the account still
 * exists; if it doesn't, the SDK signs out and this returns null.
 */
export async function signedInUser({ check = false } = {}) {
  const { session } = await sdk();
  if (check) {
    try {
      await session.currentUser?.reload();
    } catch (error) {
      console.error(error); // for example offline: then we can't tell, and the person stays signed in
    }
  }
  return session.currentUser;
}

export async function signOut() {
  const { session } = await sdk();
  await session.signOut();
}

function googleProvider(auth) {
  const provider = new auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

// Where the "Continue" button goes after someone uses a link from an email.
function backToSite(returnPath) {
  const root = siteRootPath(document.body.dataset.root, location.href);
  return { url: location.origin + signInPath(root, returnPath ?? root) };
}

// --- Member record ---

async function memberRef(uid) {
  const { store, db } = await sdk();
  return store.doc(db, "members", uid);
}

/** The member record, or null if this person hasn't finished their account. */
export async function getMember(uid) {
  const { store } = await sdk();
  const found = await store.getDoc(await memberRef(uid));
  return found.exists() ? found.data() : null;
}

/** Saves a memberRecord() or a memberUpdate(); fields that are left out stay as they are. */
export async function saveMember(uid, record) {
  const { store } = await sdk();
  await store.setDoc(await memberRef(uid), record, { merge: true });
}

/** Stands for the database's own time; pass it as `now`. */
export async function serverTime() {
  return (await sdk()).store.serverTimestamp();
}

// --- Deleting an account ---

/** True if this person signs in again with a password, false if with Google. */
export function usesPassword(user) {
  return !user.providerData.some((provider) => provider.providerId === "google.com");
}

/**
 * The three steps for deleteAccount() in account-logic.js. Each one fails unless `uid` is still
 * the person signed in, because another tab may have signed out or changed account.
 */
export function deletionService(uid, password) {
  const signedIn = async () => {
    const { auth, store, session } = await sdk();
    if (session.currentUser?.uid !== uid) {
      throw Object.assign(new Error("someone else is signed in, or nobody"), { code: "auth/no-current-user" });
    }
    return { auth, store, user: session.currentUser };
  };
  return {
    async reauthenticate() {
      const { auth, user } = await signedIn();
      if (usesPassword(user)) {
        await auth.reauthenticateWithCredential(user, auth.EmailAuthProvider.credential(user.email, password));
      } else {
        await auth.reauthenticateWithPopup(user, googleProvider(auth));
      }
    },
    async deleteMember() {
      const { store } = await signedIn();
      await store.deleteDoc(await memberRef(uid));
    },
    async deleteUser() {
      const { auth, user } = await signedIn();
      await auth.deleteUser(user);
    },
  };
}
