# Sattva Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Sattva-style site where invited people sign in and follow yoga video programs, starting with epilepsy.

**Architecture:** Python and Jinja2 generate static pages for GitHub Pages. Plain browser ES modules (no bundler) add accounts and video access through Firebase Auth and Firestore. Logic lives in modules that take their Firebase functions as arguments, so Node can test them; Firestore rules are the real protection.

**Tech Stack:** Python 3.10+, Jinja2, pytest; browser ES modules, Firebase JS SDK from gstatic (one pinned version); Node 20 `node --test`; Firebase emulators.

**Spec:** `docs/superpowers/specs/2026-12-19-sattva-platform-design.md`

## Global Constraints

- The repo is public: no personal details about members or invitees, no admin or invitee emails, no YouTube IDs of real videos, no credentials. Tests use `example.com` addresses and obviously fake IDs.
- Firebase free plan only: no Cloud Functions, no extensions, no email-link sign-in.
- Body text at least 18px, buttons at least 48px high; gold `#C9AA49` never for small text on white; visible keyboard focus; no autoplay, parallax, scroll or looping animation.
- One main button per page. English only. Plain, warm wording.
- Never suggest yoga treats epilepsy, replaces medication or suits everyone with epilepsy. Never ask for or store health information.
- Every page has `noindex, nofollow` while `CONTENT["private"]` is true (the default).
- Reuse the look of `../SattvaReset` (colour tokens, self-hosted Cormorant Garamond and Inter, logo, header, footer, buttons, spacing) by copying what is needed. Never read `../SattvaReset/passwd/`. Never modify anything outside this repo.
- All internal links are relative, so the site works under `/SattvaPlatform/`.
- Program and session slugs match `^[a-z0-9-]+$` (no underscore; `_` separates them in video document IDs).
- Nothing is pushed, published or created on GitHub or Firebase during these tasks.

## Review Focus

1. Invited address typed with capitals or surrounding spaces: still matches the person (Tasks 3 and 6).
2. Email confirmed in another tab or device: "I've confirmed" refreshes the token and opens the video (Task 5).
3. Google popup blocked or closed: plain message, and email sign-in stays usable (Task 4).
4. Account created but the member record failed to save: the next visit asks to finish it (Tasks 4 and 5).
5. Deleting an account after a long session: asks to sign in again first, and a failure never reports success (Task 4).

---

### Task 1: Foundation and look

**Files:**
- Create: `requirements.txt`, `build-output.sh`, `src/paths.py`, `src/build.py`, `src/content.py`, `src/templates/base.html.j2`, `src/templates/partials/header.html.j2`, `src/templates/partials/footer.html.j2`, `src/templates/home.html.j2`, `assets/css/styles.css`, `assets/fonts/*`, `assets/images/*`, favicons
- Test: `tests/conftest.py`, `tests/test_build.py`, `tests/test_css.py`

**Interfaces:**
- Consumes: patterns from `../SattvaTeamReset/src/build.py`, `src/paths.py`, `tests/conftest.py` (same author, follow them); look from `../SattvaReset/src/templates/` and `../SattvaReset/original/`
- Produces:
  - `paths.page_path(page: dict) -> str`, `paths.rel(from_path: str, to_path: str) -> str`
  - `build.build(out_dir: Path, content: dict) -> list[str]` returns warnings; raises `build.ContentError` on invalid content
  - `content.CONTENT: dict` with `site_name` "Sattva Platform", `base_url` "https://roel-heremans.github.io/SattvaPlatform/", `private` True, `contact_email` "info@sattva-reset.com", `pages`, `programs`
  - Template globals `url(page_id, anchor="")`, `root`; base blocks `title`, `content`, `scripts`
  - pytest fixture `built: Path`

- [ ] **Step 1: Write failing tests**: `test_every_page_is_noindex_when_private`; `test_no_noindex_when_private_is_false`; `test_internal_links_resolve` (every relative href/src in every page points to an existing output file, and none starts with `/`); `test_one_h1_per_page`; in `test_css.py`: `body` font-size at least 18px, `.btn` min-height at least 48px, a `:focus-visible` rule exists, no `@keyframes` or `animation`, and small-text colour tokens reach 4.5:1 on white and on the off-white background (compute the ratio).
- [ ] **Step 2: Run `.venv/bin/pytest -q`**, expect failures.
- [ ] **Step 3: Implement.** Home has: hero with the Sattva Reset background image, a short welcome, a program card area, and "who teaches" (Roel and Nina, text adapted from SattvaReset). Header: logo, Program, Safety, Sign in. Footer: contact, privacy, sattva-reset.com. Links to pages that don't exist yet are added by the task that creates them.
- [ ] **Step 4: Run `./build-output.sh` and `.venv/bin/pytest -q`**, expect all green with no warnings from pytest.
- [ ] **Step 5: Commit.**

### Task 2: Program, safety, session and privacy pages

**Files:**
- Create: `src/templates/program.html.j2`, `safety.html.j2`, `session.html.j2`, `privacy.html.j2`, `src/templates/partials/draft_notice.html.j2`, `src/templates/partials/safety_short.html.j2`
- Modify: `src/content.py`, `src/build.py`, `src/templates/home.html.j2`, header and footer partials, `assets/css/styles.css`
- Test: `tests/test_programs.py`, `tests/test_pages.py`

**Interfaces:**
- Consumes: Task 1's `build`, `CONTENT`, `ContentError`, `url`, `built`
- Produces:
  - Program dict: `slug`, `title`, `intro`, `reviewed: bool`, `safety`, `sessions: list`
  - Session dict: `slug`, `title`, `minutes: int | None`, `day: str | None`, `needs: list[str]`, `steps: list[str]`
  - `build.check_programs(programs: list[dict]) -> list[str]`
  - Paths `/<program>/`, `/<program>/safety/`, `/<program>/<session>/`, `/privacy/`
  - On session pages: `<div id="video" data-program="<slug>" data-session="<slug>"></div>`, which later tasks fill

- [ ] **Step 1: Write failing tests**: the first program's slug is `yoga-pranayama-epilepsy` and `reviewed` is False; with `reviewed` False all its pages contain exactly "Draft, not yet medically reviewed. Please don't practise from this page yet." and with True none do; a session missing title, minutes or steps gives a warning naming the session while unreviewed and raises `ContentError` once reviewed; slugs breaking the slug rule, or a duplicate or reserved slug (`safety`), raise `ContentError`; a second program in the content builds with no template change; session page has the short safety reminder with a link to the safety page, and a link to the next session except on the last; the safety page contains each point in the spec's Safety content list; no output file contains `youtube.com/watch` or `youtu.be/`.
- [ ] **Step 2: Run them**, expect failures.
- [ ] **Step 3: Implement.** Only session 1 is listed, with steps from the spec's outline, a working title, and `minutes: None`. Steps mention the gentler choices: smaller circles, a chair version, shorter counts or no hold. The emergency section is worded from, and links to, an established epilepsy organisation; fetch the page, record its URL in the report, and tell people to call 112 in the EU or their local emergency number. Privacy page: controller and address exactly as in SattvaReset's privacy text, plus every point in the spec's Privacy page section.
- [ ] **Step 4: Run the full suite**, expect green.
- [ ] **Step 5: Commit.**

### Task 3: Firestore rules

**Files:**
- Create: `firestore.rules`, `firebase.json` (Auth and Firestore emulators, project `demo-sattva`), `package.json` (scripts `test`: `node --test tests/js/`, `test:rules`: runs the rules tests inside `firebase emulators:exec --project demo-sattva`), `package-lock.json`, `tools/setup-java.sh`
- Test: `tests/rules/firestore.rules.test.js`

**Interfaces:**
- Produces: the document shapes later tasks use:
  - `members/{uid}`: exactly `name` (1 to 100 characters), `email`, `contactOk` (bool), `contactOkAt` (timestamp), `wordingVersion` (string), `createdAt` (timestamp, unchangeable)
  - `invites/{email trimmed and lowercased}`: `addedAt`
  - `programs/{program}`: `access` is `invite` or `open`
  - `videos/{program}_{session}`: `program`, `youtubeId` (11 characters of `[A-Za-z0-9_-]`)
  - `admins/{uid}`

- [ ] **Step 1: Set up tools.** `tools/setup-java.sh` downloads a portable Temurin JRE 21 into git-ignored `.tools/`, verifies its published SHA-256, and changes nothing outside the repo. `firebase-tools` and `@firebase/rules-unit-testing` are dev dependencies.
- [ ] **Step 2: Write failing tests**: one per cell of the spec's Data table, allowed and denied, for: signed out, signed in unconfirmed, confirmed but uninvited, confirmed and invited, admin. Plus: an invited but unconfirmed person cannot read a video; token email `Ana@Example.com` matches invite `ana@example.com`; with access `open` an uninvited confirmed member can read; a missing program document counts as `invite`; an allowed member reading a missing video gets "not found", not "denied"; a member cannot list videos, members or invites, read another member, create a record with another email, add extra fields, or change `createdAt`; admins can list and delete members but not edit them; nobody can write `admins`; unknown collections are denied.
- [ ] **Step 3: Run `npm run test:rules`**, expect failures.
- [ ] **Step 4: Implement the rules.** Derive the program from the document ID with `videoId.split('_')[0]`, never from the stored data, so a missing document can still be judged.
- [ ] **Step 5: Run again**, expect green. **Commit.**

### Task 4: Accounts

**Files:**
- Create: `assets/js/config.js` (Firebase web config with empty placeholders, emulator settings for `localhost`), `assets/js/firebase.js` (the only file importing the SDK), `assets/js/account-logic.js`, `assets/js/sign-in-page.js`, `assets/js/account-page.js`, `assets/js/header.js`, `src/templates/sign-in.html.j2`, `src/templates/account.html.j2`
- Modify: `src/content.py`, base and header templates, CSS
- Test: `tests/js/account-logic.test.js`, `tests/test_account_pages.py`

**Interfaces:**
- Consumes: `members` shape from Task 3
- Produces in `account-logic.js` (no imports from the SDK):
  - `safeReturnPath(raw: string | null, siteRoot: string, origin: string) -> string` (falls back to `siteRoot`)
  - `memberRecord({name, email, contactOk, now}) -> object`
  - `friendlyAuthError(code: string) -> string`
  - `deleteAccount(service) -> Promise<void>`: `service.reauthenticate()`, then `service.deleteMember()`, then `service.deleteUser()`
  - `WORDING_VERSION = "2026-12"`
- Produces in `firebase.js`: `onUser(callback)`, `signInWithGoogle()`, `signInWithEmail(email, password)`, `createAccount(email, password)`, `resetPassword(email)`, `sendConfirmation()`, `refreshUser()` (reloads and forces a new token), `signOut()`, `getMember(uid)`, `saveMember(uid, record)`, `isConfigured()`

- [ ] **Step 1: Write failing tests**: `safeReturnPath` accepts paths inside the site and rejects other origins, `//evil.example`, `javascript:`, backslash tricks and paths outside the site root; `memberRecord` trims the name and has exactly the Task 3 fields; `friendlyAuthError` gives a helpful sentence for `auth/popup-blocked`, `auth/popup-closed-by-user`, `auth/network-request-failed`, `auth/too-many-requests`, `auth/email-already-in-use`, `auth/weak-password`, the same wording for a wrong password and an unknown address, and a generic sentence otherwise, never the raw code; `deleteAccount` calls in order and rejects without later calls if one fails; page tests: the permission checkbox is unticked, not required, and labelled exactly "You may email me about new sessions and programs."; every input has a label and the right `autocomplete`; message areas use `aria-live`.
- [ ] **Step 2: Run `npm test` and pytest**, expect failures.
- [ ] **Step 3: Implement.** Google sign-in uses a popup. Sign-in persists on the device. After a first Google sign-in, or whenever the member record is missing, ask for name and permission before returning. Creating an email account sends the confirmation message. Account page: edit name and permission, sign out, delete with an in-page confirmation (no browser dialogs). With an unconfigured Firebase, pages say sign-in is not available yet instead of failing. The header shows "Sign in" or "Account".
- [ ] **Step 4: Run both suites**, expect green. **Commit.**

### Task 5: Video access and player

**Files:**
- Create: `assets/js/access.js`, `assets/js/player.js`, `assets/js/session-page.js`
- Modify: `assets/js/firebase.js` (add `getVideo(program, session) -> Promise<{youtubeId} | null>`), `src/templates/session.html.j2`, CSS
- Test: `tests/js/access.test.js`, `tests/js/player.test.js`, `tests/test_session_page.py`

**Interfaces:**
- Consumes: Task 4's `firebase.js`; Task 2's `#video` element
- Produces:
  - `resolveAccess({user, getMember, getVideo}) -> Promise<{state, youtubeId?}>`, `state` one of `signed-out`, `unconfirmed`, `unfinished`, `not-invited`, `no-video`, `allowed`, `error`
  - `embedUrl(youtubeId: string) -> string`, throws on an invalid ID

- [ ] **Step 1: Write failing tests**: each state, with `permission-denied` from `getVideo` giving `not-invited` and any other failure `error`; nothing is fetched when signed out or unconfirmed; `embedUrl` uses `https://www.youtube-nocookie.com/embed/` with `rel=0`, and rejects malformed IDs; the built page contains no iframe, and its text (steps, safety) is readable without JavaScript.
- [ ] **Step 2: Run them**, expect failures.
- [ ] **Step 3: Implement** with the spec's wording: "Sign in to watch"; "This program is by invitation for now" with the contact email; "This video will be here shortly"; a plain error with a retry button; for `unconfirmed`, buttons to resend and "I've confirmed", which calls `refreshUser()` and checks again; `unfinished` links to finishing the account and back. `allowed` shows a play button; the iframe is created only on press, with a title, `allowfullscreen` and `referrerpolicy="strict-origin-when-cross-origin"`. State changes are announced with `aria-live`, and a slow older check never overwrites a newer one.
- [ ] **Step 4: Run both suites**, expect green. **Commit.**

### Task 6: Admin page

**Files:**
- Create: `assets/js/admin-logic.js`, `assets/js/admin-page.js`, `src/templates/admin.html.j2`
- Modify: `assets/js/firebase.js` (admin reads and writes), `src/content.py`, CSS
- Test: `tests/js/admin-logic.test.js`, `tests/test_admin_page.py`

**Interfaces:**
- Consumes: Task 3 shapes, Task 4 `firebase.js`
- Produces: `parseInvites(text: string) -> {valid: string[], invalid: string[]}`; `parseYouTubeId(input: string) -> string | null`; `contactableEmails(members: object[]) -> string[]`; page data in `<script type="application/json" id="catalog">` as `[{program, programTitle, session, sessionTitle}]`

- [ ] **Step 1: Write failing tests**: `parseInvites` splits on commas, semicolons, spaces and new lines, trims, lowercases, removes duplicates and reports invalid entries; `parseYouTubeId` accepts a bare ID and `watch?v=`, `youtu.be/`, `/embed/`, `/shorts/` and `/live/` links with extra parameters, and rejects other sites; `contactableEmails` returns only members whose `contactOk` is exactly `true`; the catalog lists every session.
- [ ] **Step 2: Run them**, expect failures.
- [ ] **Step 3: Implement** the spec's Admin page section. Names and emails are inserted as text, never as HTML. Non-admins see "This page is for administrators." The page isn't in the menu. Opening a program to everyone asks for confirmation within the page. Deleting a member's record is possible, with a note that the sign-in account is removed in the Firebase console.
- [ ] **Step 4: Run both suites**, expect green. **Commit.**

### Task 7: Publishing workflow and README

**Files:**
- Create: `.github/workflows/deploy.yml`, `README.md`
- Test: `tests/test_workflow.py`

**Interfaces:**
- Consumes: all test commands; `../SattvaTeamReset/.github/workflows/deploy.yml` as the pattern (GitHub Pages part only)

- [ ] **Step 1: Write failing tests**: the deploy job needs the test job; the test job runs pytest, `npm test` and `npm run test:rules`; deployment happens only from `main`.
- [ ] **Step 2: Implement.** README, written for Roel: preview locally; adding a session or program; what `reviewed` and `private` do; Firebase setup step by step on the free plan (both sign-in methods, EU database, allowed address, web config into `config.js`, publishing the rules from the console, adding the first admin by hand); inviting people; the checklist before inviting anyone.
- [ ] **Step 3: Run all suites**, expect green. **Commit.**

### Task 8: Try everything in a browser

**Files:**
- Create: `tests/e2e/` and an `npm run test:e2e` script against the emulators
- Modify: whatever the checks show needs fixing

**Interfaces:**
- Consumes: everything above

- [ ] **Step 1: Write browser tests** served under `/SattvaPlatform/`: create an account, confirm it through the emulator, see "by invitation", get invited, press play and see the iframe's address (YouTube requests blocked); return to the session after sign-in; change the permission; delete the account and check both records are gone; admin invites, saves a link, copies emails and opens a program; a non-admin sees no admin data.
- [ ] **Step 2: Check at 390px and 1280px, at 200% text, and by keyboard only**: nothing overlaps or scrolls sideways and every control is reachable. Save screenshots to the git-ignored `test-results/`.
- [ ] **Step 3: Fix what fails**, each with a test. Run every suite, expect green. **Commit.**
