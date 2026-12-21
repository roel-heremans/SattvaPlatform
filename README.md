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
| Courses for sale: text, prices, payment service | `src/blissbody.py`, `payments/prices.json`, `payments/` |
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

GitHub runs all of these on every push and pull request. It deploys only after they pass, and only from `main`. One exception: the Google sign-in scenarios run in a step of their own (`E2E_GOOGLE=only`). If that step fails, the site is still published, so that a problem at Google can't hold up an urgent change. **It is easy to miss, because the run as a whole still counts as successful.** So after each push, open the run in the Actions tab, open its "test" job and look at the step "Sign-in with Google (a failure doesn't stop the publication)". If it failed, look into it soon: people may not be able to sign in with Google. A run you start by hand (Actions tab, Run workflow) only tests: it never publishes.

## 3. Add or change a session or program

Text lives in `src/content.py`, under `"programs"`.

**New session:**

First have its practices medically reviewed. A program that is marked as reviewed shows a new session without any notice, and nothing on the site will warn you. If you want the session online before that, set the program's `reviewed` to `False` until it is done; the notice then shows on the whole program.

1. Upload the video to YouTube first (section 5). A session is listed as soon as its text is pushed, and the list has no "coming soon".
2. Add an entry to the program's `"sessions"` list. Order in the list is the order on the site. Each session has:
   - `slug`: lowercase letters, digits and hyphens only, for example `session-2`. It is part of the web address. Never use an underscore.
   - `title`, `minutes`, `needs` (a list), `steps` (a list), and `day` (for example `"Monday"`, or `None`).
3. Run `./build-output.sh` and `.venv/bin/python -m pytest -q`. Check the page in the preview.
4. Commit and push to `main`. GitHub tests, builds and publishes it. The tests take most of the time, so allow about a quarter of an hour.
5. Open `/admin/` on the live site, find the session under **Videos**, paste the YouTube link and press **Save link**. Until you do, the session page says the video will be there shortly.

**Renaming or removing a session:** remove its video link on the admin page first. Afterwards the admin page no longer shows that session, and its link stays behind in the database. Don't change the `slug` of a session or program that is online: the address people saved stops working, and the video link and the "who can watch" setting belong to the old slug. Changing a title is always fine.

**New program:** add another entry to `"programs"` with its own `slug`, `title`, `intro`, `safety` and `sessions`. Without its safety text the build stops and names what is missing. No template change is needed. Add it to `nav` and `footer_links` if you want it in the header and footer, for example `{"label": "Program", "page": "my-program"}` and `{"label": "Safety", "page": "my-program/safety"}` (the page is the program slug, or `<slug>/safety` for its safety page). Then open the admin page to set who can watch it (section 6).

**Changing text** works the same way: edit, test, push. Changing a video link needs no push, only the admin page.

### What `reviewed` and `private` do

- `reviewed` (per program, `False` by default). While it is `False`, every page of that program shows the notice "Draft, not yet medically reviewed. Please don't practise from this page yet.", and a session with a missing title, length or steps is only a warning in the build. When you set it to `True`, the notice goes and a missing detail makes the build fail. **Switch it on only after a medical review of the practices and the safety page.** The epilepsy program is already on `True`. Set it back to `False` while anything in its practices or safety texts still needs a review.
- `private` (once, for the whole site, `True` by default). While it is `True`, every page says `noindex, nofollow`, so search engines are asked to leave the site alone. The admin page always carries it. Set `private` to `False` only when you want the pages findable.

Neither setting protects the videos. The database rules do (sections 4 and 6).

## 4. Put the site online (once)

**Roel decides when and whether to do this.** It makes the code public and puts the site online. Do the five parts in this order, because each one needs the one before it. Nothing is ready for visitors until part 5 and the checklist in section 7 are done.

**Never set up billing.** Firebase's free Spark plan needs no card. If the console asks for a card or a billing account anywhere, stop and do not continue that step.

The menu names in Firebase and GitHub change now and then. Where a name below differs a little on screen, take the closest one.

**Already done** for this site: the Firebase project exists (part 1, step 1), and its settings are in `config.js` and committed (all of part 2). Skip those. Registering a second web app would only cause confusion. Check the other steps of part 1 one by one, also if some may have been done before.

### Part 1. The Firebase project

In the Firebase console, signed in with the Google account that should own the project:

1. **Create the project.** Add project, choose a name. When it asks about Google Analytics, switch it off: the site uses no analytics (check this prompt on screen).
2. **Turn on sign-in.** Security, then Authentication, then Get started. On the Sign-in method tab, turn on **Google** and **Email/Password** (only the first switch of Email/Password; leave "Email link" off). Google may ask for a support email address for the project: choose one (check this on screen).
3. **Create the database.** Databases & Storage, then Firestore, then Create database. If it asks for a database ID, keep **`(default)`**: the site can't find a database with another name. Choose a location in the EU, for example `eur3` (Europe multi-region) or a single EU region such as Frankfurt or Belgium. **The location can't be changed later.** For the starting rules choose production mode; the next step replaces them.
4. **Publish the rules.** Firestore, then Rules. Replace everything in the editor with the whole of `firestore.rules`, and press **Publish**. **Do this again every time `firestore.rules` changes**, because the console does not read the file from GitHub. Without these rules, people who sign in only see "Something went wrong".
5. **Allow the site's address.** Authentication, then Settings, then Authorized domains (check this menu on screen). Add `roel-heremans.github.io`. Without it, Google sign-in fails on the live site. The address confirmation and password reset emails can fail too: the site sends its own address as the link people return to, and Firebase's documentation says that return link must be on the list of authorized domains. `localhost` is not needed: on your own computer the site uses the emulators.

### Part 2. The settings in `config.js`

1. **Register a web app.** On the project overview press the web icon (`</>`), give it a nickname, and register it. Skip Firebase Hosting: the site is on GitHub Pages. The console shows a `firebaseConfig` block (you can find it again under Project settings, General, Your apps; check this on screen).
2. **Copy** `apiKey`, `authDomain`, `projectId` and `appId` into `assets/js/config.js`. Leave the other values out. These values are public by design: they only say which project to use. `firestore.rules` is what protects the data, not hiding them. Until all four are filled in, the live site says that signing in is not available yet.
3. **Commit the file**, on the branch `main`. It goes online with the push in part 3.

```
git switch main
git add assets/js/config.js
git commit -m "Add the Firebase web settings"
```

### Part 3. GitHub

1. Create a **public** GitHub repository named `SattvaPlatform` under the `roel-heremans` account. Leave it empty: no README, license or .gitignore. The public address then matches `base_url` in `src/content.py` (`https://roel-heremans.github.io/SattvaPlatform/`). If you pick another name or account, change and commit `base_url` first, and for another account also add its address in part 1, step 5.
2. In the new repository: Settings, then Pages, then Build and deployment, then Source: choose **GitHub Actions**. If GitHub doesn't offer this while the repository is empty, do the next step first, then this one, and then press **Re-run jobs** on the run in the Actions tab.
3. Connect your copy and push:

```
git remote add origin https://github.com/roel-heremans/SattvaPlatform.git
git push -u origin main
```

4. Open the **Actions** tab. The run tests, builds and publishes, in about a quarter of an hour. The site's address appears in its "deploy" step. Open the site and check that **Sign in** shows the sign-in form.

The repo is public, so never commit anything personal: no member or invitee addresses, no real YouTube IDs, no credentials. Video links go only through the admin page.

### Part 4. The first admin

The site can't make admins, on purpose, so you add the first one by hand.

1. On the live site, create an account with the address you want as admin (or use Google), and confirm the address. Only an account with a confirmed address can be an admin.
2. In the console: Authentication, then Users. Copy that user's **User UID**.
3. Firestore, then Data, then Start collection. Collection ID `admins`, Document ID the UID you copied. Add no fields (if the console insists on one, the rules don't read fields, so a field named `x` is fine; check this on screen). Save.
4. Open `/admin/` on the live site, or reload it. You now see the admin tools.

To add a second admin later, repeat these steps for that person. The collection then exists already, so choose Add document instead of Start collection.

### Part 5. The video links

Upload each video as section 5 describes. Then, on `/admin/`, find its session under **Videos**, paste the link and press **Save link**.

The site now works. Before you invite anyone, go through section 7.

### Email templates

Security, then Authentication, then Templates. In Firebase's current documentation:

- You can change the sender name, the "From" address (with a custom domain you must set up yourself), the reply-to address and the subject of each email.
- **The message of the address confirmation email can't be edited** with the built-in email service. The documentation says the body is editable for the password reset email only. So you can't add there what someone should do who gets this email without having created an account. The site does say "If you didn't create this account, please don't confirm it.", but only on its own confirmation page, which is seen by whoever created the account and not by the person who gets the email. That is why your invitation should say it: see section 6.
- The password reset message can be edited. Keep the `%LINK%` placeholder in it.

Suggestions, your call: set a sender name people recognise, and set the reply-to to your contact address, so that people who didn't create the account can tell you.

## 5. YouTube

- Film upright (portrait, 9:16). The player has that shape, so a widescreen video shows small with empty bands above and below.
- Upload each video as **Unlisted** (not Private: private videos can't be embedded for others).
- Allow embedding (in the video's details, under "Allow embedding").
- Check the video for flashes and rapid cuts before uploading. Slow fades and plain cuts only.
- Add captions if you can; the player offers them.
- To use it, paste the video's link (`youtu.be/...` or `youtube.com/watch?v=...`) or its 11-character ID on the admin page. Playlist links and YouTube Studio links are refused.

## 6. Invite people and open a program

Everything here is on `/admin/`, signed in as an admin.

- **Invite:** put one or several email addresses in the box under **Invites** and press **Add to the invite list**. Nothing is emailed: write to them yourself and tell them to sign in with that exact address. They must confirm their address before they can watch. Also write: "Only confirm if you created the account yourself." Someone else could create an account with their address, and Firebase's email doesn't warn them. The invite list is shared by all programs.
- **Remove an invite:** press **Remove** next to the address.
- **Open a program to everyone:** under **Who can watch**, press **Open to everyone**. Any member with a confirmed address can then watch it, invited or not. **Go back to invite only** reverses it. Also change `invitation_note` in `src/content.py` ("For now, videos are for people we have invited.") and push: it is shown on every program page, beside the sign-in button of every session and above the form for a new account. To show nothing there, make it `""`.
- **Copy the emails of people who agreed to be contacted:** under **Members**, press **Copy the addresses with permission**. Only people who ticked the contact box are included. Paste them in the **BCC** field of your email, never To or CC, so nobody sees the others' addresses. If the browser doesn't allow the copy, the page shows the list in a box to copy by hand.

**After a connection problem:** if the page says it couldn't confirm a change to the invite list, reload it before you change anything else. After removing someone, reload once more and check that they are gone.

### Removing someone completely

Three places, and the first two are on the site and the third is in the console:

1. **Members** on the admin page: press **Delete record** next to them. This removes their name, address and contact permission.
2. **Invites** on the admin page: remove their address, if it is on the list.
3. The sign-in account: Firebase console, Authentication, Users, delete the user (check this menu on screen).

People can also delete their own account on the account page. That removes their member record and sign-in account, but not their invite. Remove that yourself as in step 2.

## 7. Before you invite anyone

Tick all of these first.

- [ ] The practices and the safety page have had their medical review, in the version that is online now. Until then `reviewed` must be `False`.
- [ ] That review also covered our own sentence about YouTube ads, on the safety page and beside every video: "YouTube may show an ad before or during the video. We can't check ads for flashing images. Look away or stop if that could affect you."
- [ ] You have read the privacy page and are happy with it.
- [ ] Google sign-in works on the live site, and a real address confirmation email and a real password reset email have arrived and worked.
- [ ] A real video plays on a computer, a phone, and an older iPad or iPhone (Safari 15), with full screen and captions.
- [ ] The copy button on the admin page works on your own device.
- [ ] You have tried the site once with a screen reader.
- [ ] Session 2 is added, and its practices have been medically reviewed too.
- [ ] You have set `private` as you want it.

## 8. Sell a course

"Blissbody" is a paid course. Someone pays once with PayPal, a small service at Cloudflare (`payments/`) checks the payment with PayPal and notes the buyer in the database, and `firestore.rules` then lets that person watch. Being invited gives no access to a paid course, and a paid course can't be opened to everyone.

It is listed under `"upcoming"` in `src/content.py`, so it is **not on the published site yet**. To see it on your own computer: `UPCOMING=1 ./build-output.sh`, then preview it as in section 1. The price is in `payments/prices.json`, for the page and the payment alike.

**Before it is published**

- [ ] Nina has checked the titles, the safety page and the English subtitles.
- [ ] Every session in `src/blissbody.py` has its `steps`, and `reviewed` is `True`.
- [ ] The videos are on YouTube as unlisted, with subtitles.
- [ ] An accountant or lawyer has checked the sales tax, invoices, the cancellation text beside the pay button, the confirmation that a buyer must receive, and the seller details. The texts here are a proposal, not legal advice.

**Set it up, in this order**

1. **Rules.** Publish the new `firestore.rules` (section 4, part 1, step 4). Do this first: otherwise the admin page can't read the list of buyers.
2. **PayPal.** Signed in as Nina on developer.paypal.com, under Apps & Credentials, make an app. It has a client ID and a secret, one pair for "Sandbox" (tests) and one for "Live".
3. **Google.** In the Google Cloud console of the Firebase project, make a service account with only the role "Cloud Datastore User", and make a JSON key for it. This key can read and change the whole database: never commit it, and delete the file after step 4.
4. **Cloudflare.** Make a free account; it should not need a card, and if it asks for one, stop. Put the sandbox client ID in `payments/wrangler.toml`. Then, in `payments/`:

```
npx wrangler deploy
npx wrangler secret put PAYPAL_SECRET
npx wrangler secret put GOOGLE_SERVICE_ACCOUNT
```

   The last one wants the whole content of the JSON file.

5. **The site.** Fill in `service` (the address that `wrangler deploy` printed, without a slash at the end) and `paypalClientId` in `assets/js/config.js`. Move `BLISSBODY` from `"upcoming"` to `"programs"`, and change the links in `nav`, for example to `{"label": "Blissbody", "page": "blissbody"}`. Commit and push.
6. **The videos.** Paste their links on the admin page.
7. **Test** with a PayPal sandbox buyer: buy, watch, and see the buyer on the admin page. Then remove that buyer.
8. **Go live.** In `payments/wrangler.toml` use `https://api-m.paypal.com` and the live client ID, deploy again, and set the live `PAYPAL_SECRET`. Put the live client ID in `config.js` and push. Buy it once yourself for real, and give the money back in PayPal.

Until step 5 is done, the page of the course says that it can't be bought here yet.

**Every day**

- Someone paid by bank transfer, or bought the course on Nina's old site: **Course buyers** on the admin page, **Give access**. Write to them yourself.
- Giving money back: do it in PayPal, and then press **Remove access**. PayPal doesn't do that by itself.
- "We couldn't finish checking your payment": the person can press **Check my payment** or reload. If it stays, look in PayPal whether they paid and give access by hand.
- Changing the price: change `payments/prices.json`, run `npx wrangler deploy` in `payments/` and push, right after each other. In between, buying fails without taking money.
- If the site moves to its own address, change `ALLOWED_ORIGINS` in `payments/wrangler.toml` too.

## Known limits

- Someone who bought a course can pass on its video links, like any unlisted YouTube link.
- The titles and written steps of a paid course are readable by everyone. Only the videos are protected.

- An unlisted YouTube link can be passed on by anyone who can watch. We accept this.
- YouTube may show ads. We can't switch them off.
- The create-account form tells a visitor whether an address already has an account.
- Adding a program or session needs a push. Video links and access do not.
