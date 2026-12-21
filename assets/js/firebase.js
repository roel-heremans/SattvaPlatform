// The only file that loads the Firebase SDK. It comes from Google when a page first needs it,
// so pages without sign-in send nothing to Google. The admin page's own database calls are in
// firebase-admin-calls.js.
import { connectionError, isConnectionError, saysAccountGone, signInPath, siteRootPath } from "./account-logic.js";
import { AUTH_EMULATOR, FIRESTORE_EMULATOR, emulatorConfig, firebaseConfig, useEmulators } from "./config.js";

const SDK = "https://www.gstatic.com/firebasejs/13.5.1";

/** False until config.js is filled in. Always true on localhost, which uses the emulators. */
export function isConfigured() {
  return useEmulators || Object.values(firebaseConfig).every(Boolean);
}

// The small "lite" Firestore is enough, and its saves fail when offline instead of waiting forever.
async function load() {
  const [app, auth, store] = await Promise.all(
    ["app", "auth", "firestore-lite"].map((name) => import(`${SDK}/firebase-${name}.js`)),
  ).catch(failConnection);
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

function failConnection(cause) {
  throw connectionError(cause);
}

function nameConnectionError(error) {
  if (isConnectionError(error)) failConnection(error);
  throw error;
}

/** The SDK parts and the signed-in user. Fails unless that is `uid`: another tab may have changed it. */
async function signedInAs(uid) {
  const parts = await sdk();
  const user = parts.session.currentUser;
  if (user?.uid !== uid) {
    throw Object.assign(new Error("someone else is signed in, or nobody"), { code: "auth/no-current-user" });
  }
  return { ...parts, user };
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
  return (await auth.signInWithPopup(session, googleProvider(auth)).catch(nameConnectionError)).user;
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

/** Emails `uid`, who has to be the person signed in, a link to confirm their address. */
export async function sendConfirmation(uid, returnPath) {
  const { auth, user } = await signedInAs(uid);
  await auth.sendEmailVerification(user, backToSite(returnPath));
}

/** Fetches the account again, with a new token. Returns the user, with emailVerified up to date. */
export async function refreshUser() {
  const { session } = await sdk();
  await session.currentUser.reload();
  await session.currentUser.getIdToken(true);
  return session.currentUser;
}

/**
 * { user, gone }: the person signed in now, or null. With `check`, first asks Firebase whether the
 * account still exists. If Firebase says it doesn't, the SDK signs out and `gone` is true.
 */
export async function signedInUser({ check = false } = {}) {
  const { session } = await sdk();
  let gone = false;
  if (check) {
    try {
      await session.currentUser?.reload();
    } catch (error) {
      console.error(error); // for example offline: then we can't tell, and the person stays signed in
      gone = saysAccountGone(error.code);
    }
  }
  return { user: session.currentUser, gone };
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

// --- Database ---

/**
 * Every Firestore call goes through here: call(store, db) gets the SDK's Firestore functions and
 * the database. A lost connection then always fails with auth/network-request-failed.
 */
export async function firestore(call) {
  const { store, db } = await sdk();
  try {
    return await call(store, db);
  } catch (error) {
    return nameConnectionError(error);
  }
}

/** The data of one document, or null if there is none. */
export async function read(collection, id) {
  const found = await firestore((store, db) => store.getDoc(store.doc(db, collection, id)));
  return found.exists() ? found.data() : null;
}

/** The member record, or null if this person hasn't finished their account. */
export function getMember(uid) {
  return read("members", uid);
}

/** Saves a memberRecord() or a memberUpdate(); fields that are left out stay as they are. */
export async function saveMember(uid, record) {
  await firestore((store, db) => store.setDoc(store.doc(db, "members", uid), record, { merge: true }));
}

/** Stands for the database's own time; pass it as `now`. */
export async function serverTime() {
  return (await sdk()).store.serverTimestamp();
}

/**
 * The video of a session, or null if it has no link yet. Fails with permission-denied for people
 * who may not watch it, and for an out-of-date token.
 */
export async function getVideo(program, session) {
  const video = await read("videos", `${program}_${session}`);
  return video && { youtubeId: video.youtubeId };
}

/** Whether this person has the course. Fails with permission-denied for an out-of-date token. */
export async function hasCourse(program, email) {
  return await read("buyers", `${program}_${email.toLowerCase()}`) !== null;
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
  return {
    async reauthenticate() {
      const { auth, user } = await signedInAs(uid);
      if (usesPassword(user)) {
        await auth.reauthenticateWithCredential(user, auth.EmailAuthProvider.credential(user.email, password));
      } else {
        await auth.reauthenticateWithPopup(user, googleProvider(auth)).catch(nameConnectionError);
      }
    },
    async deleteMember() {
      await signedInAs(uid);
      await firestore((store, db) => store.deleteDoc(store.doc(db, "members", uid)));
    },
    async deleteUser() {
      const { auth, user } = await signedInAs(uid);
      await auth.deleteUser(user);
    },
  };
}
