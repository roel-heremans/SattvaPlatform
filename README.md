# Sattva Platform

Yoga videos to follow at home, for an invited group. The site is static pages made by Python and Jinja2. Sign-in and the invite list run on Firebase (free Spark plan, no card). Videos are unlisted on YouTube. The design is in `docs/superpowers/specs/2026-12-19-sattva-platform-design.md`.

Where things are:

| What | Where |
|---|---|
| All text, programs and sessions | `src/content.py` |
| Page layouts | `src/templates/` |
| Browser code (sign-in, admin, player) | `assets/js/` |
| Firebase web settings | `assets/js/config.js` |
| Who may read and write what | `firestore.rules` |
| Tests | `tests/` (Python), `tests/js/` and `tests/rules/` (Node), `tests/e2e/` (in a browser) |
| Publishing | `.github/workflows/deploy.yml` |

## 1. Preview on your computer

Needs Python 3. Once, make the environment (`build-output.sh` uses `.venv/` when it exists):

```
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

**Without the emulators** (text, layout and links only):

```
./build-output.sh
python3 -m http.server 8000 -d output
```

Open http://localhost:8000/. On `localhost` the site always talks to the local emulators, never to your real Firebase project. With no emulators running, sign-in and videos do not work. Stop the server with Ctrl-C.

**With the emulators** (sign-in, account, admin and the player, all against throw-away local data):

1. Once: `npm ci`, then `tools/setup-java.sh`. The script puts Java 21 in `.tools/jre/` (Linux x64 only; on another system install Java 21 yourself). Nothing outside the repo changes.
2. Run:

```
./build-output.sh
tools/with-emulators.sh auth,firestore 'python3 -m http.server 8000 -d output'
```

3. Open http://localhost:8000/. The first run downloads the emulators, so it needs internet and takes a minute. Ctrl-C stops everything. The data is gone when it stops.

In the emulators no email is sent. To "open" the confirmation email, run `curl http://127.0.0.1:9099/emulator/v1/projects/demo-sattva/oobCodes`, find your address and open its `oobLink` in the browser.

To try the admin page locally, create an account and confirm it as above, then, with the emulators still running:

```
curl -s -X POST -H 'authorization: Bearer owner' -H 'content-type: application/json' -d '{}' \
  http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-sattva/accounts:query
```

Copy your `localId`, then:

```
curl -s -X PATCH -H 'authorization: Bearer owner' -H 'content-type: application/json' -d '{"fields":{}}' \
  'http://127.0.0.1:8080/v1/projects/demo-sattva/databases/(default)/documents/admins/PASTE-THE-LOCALID'
```

Reload `/admin/`.

## 2. Run the tests

```
.venv/bin/python -m pytest -q     # pages, links, text, workflow
npm test                          # browser logic
npm run test:rules                # firestore.rules, against the emulator
npm run test:e2e                  # the whole site in Chrome, against the emulators
OLD=1 npm run test:e2e            # the same, without what Safari 15 doesn't have
```

Run `npm ci` first on a fresh checkout. The last three need Java 21 or later: run `tools/setup-java.sh` once, or have it on your PATH.

The browser tests take about four minutes and use the Google Chrome that is installed. They build the site themselves and can't run while other emulators are running. Useful to know:

- `E2E_ONLY='^admin' npm run test:e2e` runs only the scenarios whose name matches. It fails if none does.
- Screenshots go to `test-results/e2e/` (`e2e-old/` with `OLD=1`). Those named `look-…` show every page at several widths and with text twice as large.
- The first run downloads the Firebase files into `.tools/` and checks them against a recorded checksum. After changing the Firebase version in `assets/js/firebase.js`, also change it in `tests/e2e/helpers/pinned-files.js`.
- The Google sign-in scenarios need internet, because Google's sign-in helper can't be pinned. A scenario is repeated, at most twice, only when Chrome reports that this computer's network changed. Each repeat is printed as `RETRY`.

GitHub runs all of these on every push and pull request. It deploys only after they pass, and only from `main`. One exception: the Google sign-in scenarios run in a step of their own (`E2E_GOOGLE=only`). If that step fails you see it in the Actions tab, but the site is still published, so that a problem at Google can't hold up an urgent change. Look at it soon: people may not be able to sign in with Google. A run you start by hand (Actions tab, Run workflow) only tests: it never publishes.

## 3. Add or change a session or program

Text lives in `src/content.py`, under `"programs"`.

**New session:**

1. Upload the video to YouTube first (section 5). A session is listed as soon as its text is pushed, and the list has no "coming soon".
2. Add an entry to the program's `"sessions"` list. Order in the list is the order on the site. Each session has:
   - `slug`: lowercase letters, digits and hyphens only, for example `session-2`. It is part of the web address. Never use an underscore.
   - `title`, `minutes`, `needs` (a list), `steps` (a list), and `day` (for example `"Monday"`, or `None`).
3. Run `./build-output.sh` and `.venv/bin/python -m pytest -q`. Check the page in the preview.
4. Commit and push to `main`. GitHub tests, builds and publishes it. The tests take most of the time, so allow about a quarter of an hour.
5. Open `/admin/` on the live site, find the session under **Videos**, paste the YouTube link and press **Save link**. Until you do, the session page says the video will be there shortly.

**New program:** add another entry to `"programs"` with its own `slug`, `title`, `intro`, `safety` and `sessions`. No template change is needed. Add it to `nav` and `footer_links` if you want it in the header and footer, for example `{"label": "Program", "page": "my-program"}` and `{"label": "Safety", "page": "my-program/safety"}` (the page is the program slug, or `<slug>/safety` for its safety page). Then open the admin page to set who can watch it (section 6).

**Changing text** works the same way: edit, test, push. Changing a video link needs no push, only the admin page.

### What `reviewed` and `private` do

- `reviewed` (per program, `False` by default). While it is `False`, every page of that program shows the notice "Draft, not yet medically reviewed. Please don't practise from this page yet.", and a session with a missing title, length or steps is only a warning in the build. When you set it to `True`, the notice goes and a missing detail makes the build fail. **Switch it on only after the neurologist has reviewed the practices and the safety page.**
- `private` (once, for the whole site, `True` by default). While it is `True`, every page says `noindex, nofollow`, so search engines are asked to leave the site alone. The admin page always carries it. Set `private` to `False` only when you want the pages findable.

Neither setting protects the videos. The database rules do (sections 4 and 6).

## 4. Set up Firebase (free Spark plan, no card)

**Never set up billing.** Spark needs no card. If the console asks for a card or a billing account anywhere, stop and do not continue that step.

Do this once, in the Firebase console, signed in with the Google account that should own the project. The menu names change now and then. Where a name below differs a little on screen, take the closest one.

1. **Create the project.** Add project, choose a name. When it asks about Google Analytics, switch it off: the site uses no analytics (check this prompt on screen).
2. **Turn on sign-in.** Security, then Authentication, then Get started. On the Sign-in method tab, turn on **Google** and **Email/Password** (only the first switch of Email/Password; leave "Email link" off). Google may ask for a support email address for the project: choose one (check this on screen).
3. **Create the database.** Databases & Storage, then Firestore, then Create database. Choose a location in the EU, for example `eur3` (Europe multi-region) or a single EU region such as Frankfurt or Belgium. **The location can't be changed later.** For the starting rules choose production mode; you paste the real rules in step 6.
4. **Allow the site's address.** Authentication, then Settings, then Authorized domains (check this menu on screen). Add `roel-heremans.github.io`. Without it, Google sign-in fails on the live site. The address confirmation and password reset emails can fail too: the site sends its own address as the link people return to, and Firebase's documentation says that return link must be on the list of authorized domains. `localhost` is not needed: on your own computer the site uses the emulators.
5. **Register a web app.** On the project overview press the web icon (`</>`), give it a nickname, and register it. Skip Firebase Hosting: the site is on GitHub Pages. The console shows a `firebaseConfig` block (you can find it again under Project settings, General, Your apps; check this on screen). Copy `apiKey`, `authDomain`, `projectId` and `appId` into `assets/js/config.js`. Leave the other values out. These values are public by design: they only say which project to use. `firestore.rules` is what protects the data, not hiding them. Until all four are filled in, the live site says that signing in is not available yet.
6. **Publish the rules.** Firestore, then Rules. Replace everything in the editor with the whole of `firestore.rules`, and press **Publish**. **Do this again every time `firestore.rules` changes**, because the console does not read the file from GitHub.
7. **Add the first admin by hand.** The site can't make admins, on purpose.
   1. Create an account on the live site with the address you want as admin (or use Google), and confirm the address.
   2. In the console: Authentication, then Users. Copy that user's **User UID**.
   3. Firestore, then Data, then Start collection. Collection ID `admins`, Document ID the UID you copied. Add no fields (if the console insists on one, the rules don't read fields, so a field named `x` is fine; check this on screen). Save.
   4. Reload `/admin/` on the live site. Only an account with a confirmed address can be an admin.

   To add a second admin later, repeat steps 2 and 3 for that person.

### Email templates

Security, then Authentication, then Templates. In Firebase's current documentation:

- You can change the sender name, the "From" address (with a custom domain you must set up yourself), the reply-to address and the subject of each email.
- **The message of the address confirmation email can't be edited** with the built-in email service. The documentation says the body is editable for the password reset email only. So the sentence "If you didn't create this account, please don't confirm it." can't be added there. The site shows it on its own confirmation page instead.
- The password reset message can be edited. Keep the `%LINK%` placeholder in it.

Suggestions, your call: set a sender name people recognise, and set the reply-to to your contact address, so that people who didn't create the account can tell you.

## 5. YouTube

- Upload each video as **Unlisted** (not Private: private videos can't be embedded for others).
- Allow embedding (in the video's details, under "Allow embedding").
- Check the video for flashes and rapid cuts before uploading. Slow fades and plain cuts only.
- Add captions if you can; the player offers them.
- To use it, paste the video's link (`youtu.be/...` or `youtube.com/watch?v=...`) or its 11-character ID on the admin page. Playlist links and YouTube Studio links are refused.

## 6. Invite people and open a program

Everything here is on `/admin/`, signed in as an admin.

- **Invite:** put one or several email addresses in the box under **Invites** and press **Add to the invite list**. Nothing is emailed: write to them yourself and tell them to sign in with that exact address. They must confirm their address before they can watch. The invite list is shared by all programs.
- **Remove an invite:** press **Remove** next to the address.
- **Open a program to everyone:** under **Who can watch**, press **Open to everyone**. Any member with a confirmed address can then watch it, invited or not. **Go back to invite only** reverses it.
- **Copy the emails of people who agreed to be contacted:** under **Members**, press **Copy the addresses with permission**. Only people who ticked the contact box are included. Paste them in the **BCC** field of your email, never To or CC, so nobody sees the others' addresses. If the browser doesn't allow the copy, the page shows the list in a box to copy by hand.

**After a connection problem:** if the page says it couldn't confirm a change to the invite list, reload it before you change anything else. After removing someone, reload once more and check that they are gone.

### Removing someone completely

Three places, and the first two are on the site and the third is in the console:

1. **Members** on the admin page: press **Delete record** next to them. This removes their name, address and contact permission.
2. **Invites** on the admin page: remove their address, if it is on the list.
3. The sign-in account: Firebase console, Authentication, Users, delete the user (check this menu on screen).

People can also delete their own account on the account page. That removes their member record and sign-in account, but not their invite. Remove that yourself as in step 2.

## 7. First publication (you decide this)

**Roel decides when and whether to do this.** It makes the code public and puts the site online.

1. Create a public GitHub repository named `SattvaPlatform` under the `roel-heremans` account. The public address then matches `base_url` in `src/content.py` (`https://roel-heremans.github.io/SattvaPlatform/`). If you pick another name or account, change `base_url`.
2. In the repo: Settings, then Pages, then Build and deployment, then Source: choose **GitHub Actions**.
3. Add the remote and push `main`. The workflow runs the tests, builds and publishes. The address appears in the run's "deploy" step.
4. Finish section 4 (config values, authorised domain, rules, first admin) before anyone tries to sign in.

The repo is public, so never commit anything personal: no member or invitee addresses, no real YouTube IDs, no credentials. Video links go only through the admin page.

## 8. Before you invite anyone

Tick all of these first.

- [ ] A neurologist has reviewed the practices and the safety page. Only then set `reviewed` to `True`.
- [ ] You have read the privacy page and are happy with it.
- [ ] Google sign-in works on the live site, and a real address confirmation email and a real password reset email have arrived and worked.
- [ ] A real video plays on a computer, a phone, and an older iPad or iPhone (Safari 15), with full screen and captions.
- [ ] The copy button on the admin page works on your own device.
- [ ] You have tried the site once with a screen reader.
- [ ] Session 2 is added.
- [ ] You have set `private` as you want it.

## Known limits

- An unlisted YouTube link can be passed on by anyone who can watch. We accept this.
- YouTube may show ads. We can't switch them off.
- The create-account form tells a visitor whether an address already has an account.
- Adding a program or session needs a push. Video links and access do not.
