import assert from "node:assert/strict";
import { test } from "node:test";
import { createPlayer, embedUrl } from "../../assets/js/player.js";

const ID = "FAKE_ID-123";

test("the player comes from YouTube's privacy-enhanced address, with related videos limited", () => {
  const url = new URL(embedUrl(ID));
  assert.equal(url.origin + url.pathname, `https://www.youtube-nocookie.com/embed/${ID}`);
  assert.equal(url.searchParams.get("rel"), "0");
  assert.equal(url.searchParams.get("autoplay"), "1"); // only loaded after someone pressed play
});

test("anything that isn't a YouTube ID is refused, without repeating it", () => {
  for (const bad of [
    undefined, null, "", 12345678901, ["FAKE_ID-123"], "short", `${ID}4`, `${ID}\n`, ` ${ID}`,
    "FAKE_ID/123", "FAKE?ID=123", "../../evil1", `https://youtu.be/${ID}`,
  ]) {
    assert.throws(() => embedUrl(bad), (error) => !bad || !error.message.includes(String(bad)), String(bad));
  }
});

test("the player has a title, allows full screen and lets YouTube see which site it is on", (t) => {
  globalThis.document = { createElement: (tag) => ({ tag, setAttribute(name, value) { this[name] = value; } }) };
  t.after(() => { delete globalThis.document; });
  const frame = createPlayer("https://example.com/embed", "Video: One");
  assert.equal(frame.tag, "iframe");
  assert.equal(frame.src, "https://example.com/embed");
  assert.equal(frame.title, "Video: One");
  assert.equal(frame.allow, "autoplay; encrypted-media; picture-in-picture"); // full screen: next line
  assert.equal(frame.allowfullscreen, "");
  assert.equal(frame.referrerpolicy, "strict-origin-when-cross-origin");
});

test("a step's time starts the player there; no time or a bad one starts at the beginning", async () => {
  const { startingAt } = await import("../../assets/js/player.js");
  const url = embedUrl(ID);
  assert.equal(new URL(startingAt(url, 132)).searchParams.get("start"), "132");
  assert.equal(new URL(startingAt(url, 132)).searchParams.get("autoplay"), "1");
  for (const none of [0, -5, 1.5, NaN, undefined]) {
    assert.equal(new URL(startingAt(url, none)).searchParams.get("start"), null, String(none));
  }
  assert.equal(new URL(startingAt(startingAt(url, 60), 0)).searchParams.get("start"), null);
});
