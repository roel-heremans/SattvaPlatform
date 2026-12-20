// Builds the site into test-results/ and serves it under /SattvaPlatform/, as GitHub Pages does.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

export const REPO = fileURLToPath(new URL("../../../", import.meta.url));
export const RESULTS = path.join(REPO, "test-results", process.env.OLD ? "e2e-old" : "e2e");
const SITE = path.join(RESULTS, "site"); // not output/, which someone may be looking at meanwhile
export const ROOT = "/SattvaPlatform/";

const TYPES = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2",
};
const BUILD = `
import sys
sys.path.insert(0, "src")
from build import build
from content import CONTENT
build(sys.argv[1], CONTENT)
`;

/** The first session of the first program. Tests use these instead of fixed names and texts. */
export const example = {};

export async function buildSite() {
  const venv = path.join(REPO, ".venv/bin/python");
  await promisify(execFile)(existsSync(venv) ? venv : "python3", ["-c", BUILD, SITE], { cwd: REPO });
  const admin = await readFile(path.join(SITE, "admin/index.html"), "utf8");
  const [first] = JSON.parse(admin.match(/id="catalog">(.*?)<\/script>/s)[1]);
  Object.assign(example, {
    program: first.program,
    page: `${first.program}/${first.session}/`, // of the session
    video: `videos/${first.program}_${first.session}`, // its document in the database
    access: `programs/${first.program}`,
  });
}

let server;
export const site = {}; // { base, origin, unconfigured }

export async function startServer() {
  server = http.createServer(async (request, response) => {
    const { pathname } = new URL(request.url, "http://localhost");
    const file = path.join(SITE, pathname.slice(ROOT.length), pathname.endsWith("/") ? "index.html" : "");
    const body = pathname.startsWith(ROOT) && file.startsWith(SITE) && await readFile(file).catch(() => null);
    response.writeHead(body ? 200 : 404, { "content-type": TYPES[path.extname(file)] ?? "text/plain" });
    response.end(body || "not found");
  });
  await new Promise((resolve, reject) => server.on("error", reject).listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  site.origin = `http://localhost:${port}`;
  site.base = site.origin + ROOT;
  // Any host but localhost uses the real settings, which are empty until Roel fills them in.
  site.unconfigured = `http://site.example.com:${port}${ROOT}`;
}

export async function stopServer() {
  server?.closeAllConnections();
  server?.close();
}
