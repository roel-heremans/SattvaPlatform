// The YouTube player. Tests: npm test

/**
 * Address of YouTube's privacy-enhanced player. It starts at once, so only load it after someone
 * pressed play. Throws if this isn't a YouTube ID; the error doesn't repeat it, as errors are logged.
 */
export function embedUrl(youtubeId) {
  if (typeof youtubeId !== "string" || !/^[A-Za-z0-9_-]{11}$/.test(youtubeId)) {
    throw new Error("the stored video ID is not a YouTube ID");
  }
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&autoplay=1`;
}

export function createPlayer(url, title) {
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.setAttribute("allow", "autoplay; encrypted-media; fullscreen; picture-in-picture");
  frame.setAttribute("allowfullscreen", "");
  // YouTube refuses to play if it can't see which site the player is on.
  frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  frame.src = url;
  return frame;
}
