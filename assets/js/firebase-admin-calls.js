// Database calls of the admin page. firestore.rules allows them to admins only.
import { firestore, read } from "./firebase.js";

/** Whether this person, who has to be the one signed in, has an admin marker. */
export async function isAdmin(uid) {
  return await read("admins", uid) !== null;
}

/** Every document of a collection, as its fields plus `id`. */
async function list(collection) {
  const found = await firestore((store, db) => store.getDocs(store.collection(db, collection)));
  return found.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
}

const save = (collection, id, data) => firestore((store, db) => store.setDoc(store.doc(db, collection, id), data));
const remove = (collection, id) => firestore((store, db) => store.deleteDoc(store.doc(db, collection, id)));
const videoId = (program, session) => `${program}_${session}`;

/** [{ id: the address, addedAt }], in alphabetical order. */
export const listInvites = () => list("invites");
export const removeInvite = (email) => remove("invites", email);

/** Saves all of them or none. */
export function saveInvites(emails) {
  return firestore((store, db) => {
    const batch = store.writeBatch(db);
    for (const email of emails) batch.set(store.doc(db, "invites", email), { addedAt: store.serverTimestamp() });
    return batch.commit();
  });
}

export const listMembers = () => list("members");
/** Deletes the member record only. The sign-in account can only be removed in the Firebase console. */
export const deleteMember = (uid) => remove("members", uid);

/** [{ id: "program_session", program, youtubeId }] */
export const listVideos = () => list("videos");
export const saveVideo = (program, session, youtubeId) => save("videos", videoId(program, session), { program, youtubeId });
export const removeVideo = (program, session) => remove("videos", videoId(program, session));

/** [{ id: program, access }]. A program that isn't in it is by invitation. */
export const listPrograms = () => list("programs");
/** `access` is "invite" or "open". */
export const setAccess = (program, access) => save("programs", program, { access });

/** [{ id, program, email, source: "paypal" or "admin", orderId, addedAt }] of the courses for sale. */
export const listBuyers = () => list("buyers");
export const removeBuyer = (id) => remove("buyers", id);
export function giveCourse(program, email) {
  return firestore((store, db) => store.setDoc(store.doc(db, "buyers", `${program}_${email}`), {
    program, email, source: "admin", addedAt: store.serverTimestamp(),
  }));
}
