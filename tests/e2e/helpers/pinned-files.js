// Files from other servers that the tests need, downloaded once into the git-ignored .tools/ and
// compared with the checksum recorded here every time. A run then doesn't depend on those servers.
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { REPO } from "./site-server.js";

const FOLDER = path.join(REPO, ".tools/e2e-files");
const SDK = "https://www.gstatic.com/firebasejs/13.5.1";
const WIDGET = "https://unpkg.com/material-components-web@10.0.0/dist/material-components-web.min";

// After changing the SDK version in assets/js/firebase.js: change it here too, look at the new
// files, and record what `sha256sum` says about them.
const FILES = [
  [`${SDK}/firebase-app.js`, "5e91c45ba27eba8764731a071d7892413bd3aede7d5ea3ad718bbb82c61b9115"],
  [`${SDK}/firebase-auth.js`, "ff4b1670d5e7b94fb34f9cb5e74268bba34cbc7c3820898ff5c50dd7afeac2a7"],
  [`${SDK}/firebase-firestore-lite.js`, "ef7cd75a1347fd49b53c2e77c6f941b2e1b5ec1a8319bf80ac979ea3202f8fb9"],
  // Used by the emulator's stand-in for the Google window.
  [`${WIDGET}.js`, "f381ebbeac4655ca51f6cbf2fdc383c3c3dc1c1eb4dd8b7ffdc60ef7aac0e175"],
  [`${WIDGET}.css`, "1039c7ae5dbcb011e8416745947574102def335a0f5fc5ef556abd0788274a69"],
];

const ready = new Map(); // address -> { body, contentType }

export async function getFiles() {
  const source = await readFile(path.join(REPO, "assets/js/firebase.js"), "utf8");
  if (!source.includes(`"${SDK}"`)) {
    throw new Error("assets/js/firebase.js uses another SDK version than tests/e2e/helpers/pinned-files.js");
  }
  await mkdir(FOLDER, { recursive: true });
  await Promise.all(FILES.map(async ([url, checksum]) => {
    const file = path.join(FOLDER, `${checksum.slice(0, 12)}-${path.basename(url)}`);
    const body = await readFile(file).catch(() => download(url, file, checksum));
    check(body, checksum, file);
    ready.set(url, { body, contentType: url.endsWith(".css") ? "text/css" : "text/javascript" });
  }));
}

async function download(url, file, checksum) {
  console.log(`  downloading ${url}`);
  const answer = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  const body = Buffer.from(await answer.arrayBuffer());
  check(body, checksum, url);
  await writeFile(`${file}.part`, body);
  await rename(`${file}.part`, file); // only complete files get the final name
  return body;
}

function check(body, checksum, from) {
  const found = createHash("sha256").update(body).digest("hex");
  if (found !== checksum) throw new Error(`${from} is not the recorded file: its SHA-256 is ${found}`);
}

/** The local copy of `url`, or undefined. */
export function pinnedFile(url) {
  // The emulator asks for "@10", which unpkg forwards to this version.
  return ready.get(url.replace("material-components-web@10/", "material-components-web@10.0.0/"));
}
