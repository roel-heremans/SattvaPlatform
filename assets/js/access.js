// Decides what a session page shows in place of the video. The database rules protect the video;
// this only finds out what they allow. Tests: npm test

/**
 * Returns { state }, where state is "signed-out", "unconfirmed", "unfinished", "not-invited",
 * "no-video", "allowed" (then with `youtubeId`) or "error" (then with `error`). Never throws.
 * `user` is the Firebase user or null; getMember(uid) and getVideo() return their data or null.
 */
export async function resolveAccess({ user, getMember, getVideo }) {
  if (!user) return { state: "signed-out" };
  if (!user.emailVerified) return { state: "unconfirmed" };
  try {
    if (!await getMember(user.uid)) return { state: "unfinished" };
    let video;
    try {
      video = await getVideo();
    } catch (error) {
      if (!isDenied(error)) throw error;
      // The rules read the sign-in token, which can be out of date: ask once more with a new one.
      await user.getIdToken(true);
      try {
        video = await getVideo();
      } catch (again) {
        if (!isDenied(again)) throw again;
        return { state: "not-invited" };
      }
    }
    return video ? { state: "allowed", youtubeId: video.youtubeId } : { state: "no-video" };
  } catch (error) {
    return { state: "error", error };
  }
}

/** True if the database rules refused something. */
export const isDenied = (error) => error.code === "permission-denied";
