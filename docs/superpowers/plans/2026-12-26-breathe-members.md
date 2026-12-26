# Breathe, part 2: the members' practices Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Five more practices on `breathe/` (Box, Nadi Shodhana, Bhramari, the lengthening breath, Breath of
Fire). They are shown locked with "Free with an account" and open for anyone signed in with a finished account.

**Architecture:** The practices stay data in `src/breathe.py`, checked by `check_breathe` in `src/build.py`.
Three small extensions of the data carry the new practices: an out-breath that grows each round (`grow`), a
"pump" phase made of beats (`steps`), and a phase that silences the ringing notes (`quiet`). The pure modules
(`timeline.js`, `melody.js`, `shapes.js`) learn these, and a new pure `members.js` decides who is a member.
`breathe-page.js` loads `firebase.js` only on a device that says someone is signed in, and only after the
start screen has drawn. Until then the members' boxes stay locked.

**Tech Stack:** As now: Python 3 + Jinja2 build, plain ES modules, Canvas 2D, Web Audio, `node --test`, pytest,
the Playwright browser tests with the Firebase emulators (`npm run test:e2e`, `OLD=1` for old Safari).

**Spec:** `docs/superpowers/specs/2026-12-25-breathe-members-design.md` (and, under it,
`2026-12-25-breathing-tool-design.md`).

**Already built since the spec was written** (keep working): Roel's recorded notes (`NOTE_FILES`, `loadNotes`),
the rounds field with `max_rounds` and "Begin · 2 min 15 s", the Viloma stair with its plateau, and the quiet
plateau (`voice.hush`, for now keyed on `shape === "stair"`; Task 3 moves it to the data).

## Global Constraints

- Nothing waits for sign-in before the first breath. The free practices work at once, also offline and when
  Firebase can't be reached. Never a sign-in prompt during a session; a change in who is signed in reaches the
  start screen only, never a running session.
- A device where nobody is signed in sends nothing to Google. Firebase is loaded only when
  `localStorage.signedIn === "yes"`, the flag `firebase.js` already keeps for the header.
- Member = signed in, email confirmed, and `members/{uid}` exists (`getMember`). Nothing new is stored, on the
  device or in the database. The Breath of Fire tick is never remembered.
- Locks are calm: shown once on the start screen, no pop-ups or timers. Members don't see the unlock line on the
  end screen.
- Breath of Fire is never first in the list and never chosen by default or by a return from sign-up. Begin stays
  disabled until "None of these apply to me" is ticked, each time.
- Every word is in `src/breathe.py`. The new practices start with `"reviewed": False` (their box shows the draft
  line) until Roel or Nina approves them at the merge.
- Layout rules: text at least 16px, controls at least 48px, no sideways scroll at 320px, large-text mode. Old
  Safari (`OLD=1`): nothing newer than Safari 15.
- The repo is public: no secrets, no YouTube ids, no email addresses.
- Work on branch `breathe-members` (from the newest Breathe branch). Commit and push after each task. Never
  merge into `main` without Roel's OK.

## Review Focus

1. A signed-in device whose account is unconfirmed or unfinished: the boxes stay locked and their link goes to
   sign-in, which takes the person on to confirm or finish (Task 6 test).
2. Firebase can't be reached on a signed-in device (offline, blocked): the free practices breathe as usual, the
   members' boxes stay locked, nothing on screen says "error" (Task 6 test).
3. Someone signs out in another tab while a members' practice is chosen: when this tab is seen again, the boxes
   lock and the choice moves to the first free practice. If a session is running, it goes on, and the lock
   applies when it ends (Task 6 test).
4. Rounds on a growing practice: Begin's length counts the growth, and rounds past the cap stay at the cap
   (Task 2 test, Task 5 browser test).
5. A return address naming `#breath-of-fire`, an unknown id or a free practice chooses nothing (Task 6 test).

---

### Task 1: Groundwork in the data: approval per practice, safety per version

**Files:**
- Modify: `src/breathe.py`, `src/build.py` (`check_breathe`), `src/templates/breathe.html.j2`,
  `assets/js/breathe-page.js` (`showChoice`), `assets/css/styles.css`
- Test: `tests/test_breathe.py`

**Interfaces:**
- Produces: each practice has `"reviewed": bool` (the top-level `reviewed` goes). A version may have its own
  `"safety_line"`, which wins over the practice's. `text.draft_notice` becomes
  `"Draft: Nina is still checking this practice."`.

- [ ] **Step 1: Write the failing tests** in `tests/test_breathe.py`:
  - `test_approval_is_kept_per_practice`: `"reviewed" not in CONTENT["breathe"]`; every practice has a bool
    `reviewed`; 4-7-8 and viloma are True.
  - `test_a_practice_not_reviewed_shows_the_draft_line_in_its_own_box`: in a deep copy with viloma
    `reviewed=False`, built with `build(tmp_path, {**CONTENT, "breathe": copy})`, the viloma fieldset contains
    `class="draft-notice"` and the 4-7-8 fieldset does not.
  - `test_a_version_may_have_its_own_safety_line`: `check_breathe` accepts a version `safety_line` and rejects a
    blank one (`ContentError`, match `"safety_line"`).
  - Change the existing tests that read the top-level `reviewed`.
- [ ] **Step 2: Run** `python3 -m pytest -q tests/test_breathe.py`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** Move `reviewed` into each practice. `check_breathe` requires a bool `reviewed` per
  practice and, where present, text in a version's `safety_line`. In the template, put the draft line inside the
  fieldset after the legend: `{% if not p.reviewed %}<p class="draft-notice">…`. `showChoice()` shows
  `version.safety_line ?? practice.safety_line`. Update the docstring of `src/breathe.py`.
- [ ] **Step 4: Run** `python3 -m pytest -q` and `npm test`. Expected: all pass.
- [ ] **Step 5: Run** `./build-output.sh && E2E_ONLY='breathe|layout' npm run test:e2e`. Expected: all pass.
- [ ] **Step 6: Commit** "Breathe: approval per practice; a version may have its own safety line".

### Task 2: The timeline: growing out-breaths, pumps, rounds of different lengths

**Files:**
- Modify: `assets/js/breath/timeline.js`, `src/build.py` (`check_breathe`, `BREATH_KINDS`)
- Test: `tests/js/breath-timeline.test.js`, `tests/test_breathe.py`

**Interfaces:**
- Produces:
  - Phase `"grow": {"by": n, "most": m}`: in round r its seconds are `min(seconds + by*(r-1), most)`.
  - Phase kind `"pump"` with `"steps": k` (k beats over its seconds).
  - Phase `"quiet": true` (used in Task 3) is copied to the segment.
  - `buildTimeline(version)` returns segments with their per-round `seconds`, and `quiet`. Its `roundLength` is
    dropped; `total` is the real sum.
  - `stateAt(timeline, t)` finds the segment by its start and end. On a pump, `step` is the beat (0-based) and
    `count` is the beats left (`steps - step`).
  - `sessionSeconds(version, rounds)` returns `buildTimeline({ ...version, rounds }).total`.
  - `phasesOfRound(version, round)`: that round's phases with their grown seconds (Task 4 uses it for the wave).

- [ ] **Step 1: Write the failing tests** in `breath-timeline.test.js`:

```js
const LENGTHENING = { rounds: 3, phases: [
  { kind: "in", seconds: 4, word: "in" }, { kind: "out", seconds: 4, word: "out", grow: { by: 1, most: 6 } }] };
const FIRE = { rounds: 1, phases: [
  { kind: "pump", seconds: 30, steps: 15, word: "Out" }, { kind: "in", seconds: 4, word: "in" }, { kind: "out", seconds: 6, word: "out" }] };

test("a growing out-breath: one second longer each round, up to its most", () => {
  const t = buildTimeline({ ...LENGTHENING, rounds: 5 });
  assert.deepEqual(t.segments.filter((s) => s.kind === "out").map((s) => s.seconds), [4, 5, 6, 6, 6]);
  assert.equal(t.total, 5 * 4 + 4 + 5 + 6 + 6 + 6);
});
test("rounds of different lengths: the state is found by time", () => {
  const t = buildTimeline(LENGTHENING); // rounds of 8, 9, 10 s
  assert.deepEqual([stateAt(t, 8.5).round, stateAt(t, 8.5).kind], [2, "in"]);
  assert.deepEqual([stateAt(t, 17.5).round, stateAt(t, 17.5).kind, stateAt(t, 21.5).count], [3, "in", 6]);
});
test("pumps: the number counts the beats left", () => {
  const t = buildTimeline(FIRE);
  assert.equal(stateAt(t, 0).count, 15);
  assert.equal(stateAt(t, 2.1).step, 1);
  assert.equal(stateAt(t, 29.9).count, 1);
});
test("the session's length counts the growth", () => {
  assert.equal(sessionSeconds(LENGTHENING, 3), 27);
  assert.equal(sessionSeconds(LENGTHENING, 5), 47); // rounds 4 and 5 stay at 6
});
test("phasesOfRound: that round's seconds", () => {
  assert.equal(phasesOfRound(LENGTHENING, 3)[1].seconds, 6);
});
```

  - In `test_breathe.py`, `check_breathe` must reject the following (match the messages in Step 3):
    - a pump without `steps`;
    - `steps` on a pump in a non-`beats` practice;
    - `grow` with a `most` below `seconds`;
    - `grow` with a `by` that is not a number above 0;
    - a non-bool `quiet`.
- [ ] **Step 2: Run** `node --test tests/js/breath-timeline.test.js` and the pytest file. Expected: the new
  tests fail (`phasesOfRound` not exported; pump unknown).
- [ ] **Step 3: Implement.**
  - `BREATH_KINDS` gets `"pump"`.
  - `check_breathe`:
    - `steps` is allowed on a stair's in-breath and is required on a pump;
    - a pump only appears in a practice whose shape is `"beats"`;
    - `grow` needs a number `by` above 0 and a number `most` of at least `seconds`
      (message "grow needs by > 0 and most ≥ seconds");
    - `quiet` must be a bool.
  - In `timeline.js`, keep the state's fields as they are, so `shapes.js` and the page don't change.
- [ ] **Step 4: Run** `npm test` and `python3 -m pytest -q`. Expected: all pass.
- [ ] **Step 5: Commit** "Breathe timeline: out-breaths that grow per round, pumps, rounds of different lengths".

### Task 3: The sound: hum, pumps, and quiet phases from the data

**Files:**
- Modify: `assets/js/breath/melody.js` (`notesFor`), `assets/js/breath/handpan.js` (`createScheduler`),
  `src/breathe.py` (viloma full hold: `"quiet": True`)
- Test: `tests/js/breath-melody.test.js`, `tests/js/breath-handpan.test.js`

**Interfaces:**
- Consumes: the segments of Task 2 (`kind`, `steps`, `seconds`, `quiet`).
- Produces:
  - A phase with `"sound": "hum"` plays one D3 at its start and nothing else.
  - A `pump` plays one D3 per beat, at velocity 0.3 to 0.4.
  - The scheduler hushes at the start of every segment with `quiet` (no longer keyed on the stair).

- [ ] **Step 1: Write the failing tests:**
  - `notesFor({kind:"out", seconds:6, sound:"hum"}, "wave", seeded())`: one note, D3, at about 0.
  - `notesFor({kind:"pump", seconds:30, steps:15}, "beats", seeded())`:
    - 15 notes, all D3, at `k*2` (± jitter);
    - every velocity at most 0.4.
  - In `breath-handpan.test.js`:
    - rewrite the two quiet-plateau tests to use `quiet: true` on the Viloma Full hold;
    - add one in which a square timeline whose `hold-out` is `quiet` hushes at each `hold-out` start;
    - a stair hold without `quiet` hushes nothing.
  - `test_breathe.py`: the viloma full `hold-in` has `quiet` True.
- [ ] **Step 2: Run** `npm test`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** Copy `sound` to the segment in `buildTimeline` (as `quiet` is). In `createScheduler`,
  replace `shape === "stair" && segment.kind === "hold-in"` with `segment.quiet`.
- [ ] **Step 4: Run** `npm test`, `python3 -m pytest -q`, then `./build-output.sh && E2E_ONLY='breathe' npm run
  test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit** "Breathe sound: the hum, the pumps, and quiet phases set in the data".

### Task 4: The four new pictures

**Files:**
- Modify: `assets/js/breath/shapes.js` (`layout`, `ballAt`, `draw`, outline and marks),
  `assets/js/breathe-page.js` (`previewMoment`; `fitCanvas` per round for the wave), `src/build.py`
  (`BREATH_SHAPES`), `src/breathe.py` (`text.side_labels` gets `"hold-out": "Hold"`; `text.left`
  `"Left"`, `text.right` `"Right"`)
- Test: `tests/js/breath-shapes.test.js`

**Interfaces:**
- Consumes: `phasesOfRound` (Task 2); phases may carry `side: "left" | "right"` (Nadi Shodhana).
- Produces: shapes `"square"`, `"sides"`, `"wave"`, `"beats"`. `layout(shape, w, h, { words, phases })`
  returns at least `width, height, markSize, points` and:
  - `square`: `points = [bottomLeft, topLeft, topRight, bottomRight]`.
    - in: bottomLeft→topLeft; hold-in: →topRight; out: →bottomRight; hold-out: →bottomLeft.
    - Side marks as on the triangle (`4 In`, `4 Hold`, `4 Out`, `4 Hold`).
  - `sides`: `points = [leftFoot, top, rightFoot]`.
    - An `in` goes from the foot of its `side` up to top, and an `out` goes from top down to the foot of its
      `side`. A hold stays at top.
    - With words, "Left" and "Right" sit under the feet.
  - `wave`: `points = [start, peak, end]`, drawn as two curves.
    - The peak's x splits the width in proportion to that round's in and out seconds.
    - in: start→peak; out: peak→end.
  - `beats`: `pulses` (one x per pump, on a baseline), then `peak` and `end`.
    - During a pump the ball sits on its pulse (`state.step`), and the pulse that is due is drawn larger.
    - in: last pulse→peak; out: peak→end.
  - With `reduceMotion`, the ball stays at the start of its phase or beat, as now.

- [ ] **Step 1: Write the failing tests** in `breath-shapes.test.js`, using the existing `state()`, `near()`
  helpers:
  - square: `ballAt` at progress 0 and 1 of each kind lands on the corners above, in order.
  - sides: `in` with side left starts at `leftFoot`; `out` with side right ends at `rightFoot`; `hold-in` is at
    `top`.
  - wave: with in 4 and out 8, `(peak.x - start.x) / (end.x - start.x)` is 1/3 (±1e-6); with out 4 it's 1/2.
  - beats: with 15 pumps, `pulses.length === 15`, increasing x; during a pump at `step` 4 the ball is on
    `pulses[4]`; at out 1 the ball is at `end`.
  - Every new shape, with `words: false` in a 150×200 box and in 96×128, keeps all points inside the box (as the
    existing small-picture test does for the first two).
- [ ] **Step 2: Run** `node --test tests/js/breath-shapes.test.js`. Expected: the new tests fail.
- [ ] **Step 3: Implement**, in the look of the first two: the gold line, travelled part brighter, the same ball
  and stars. `previewMoment`:
  - square: 0.6 into hold-in;
  - sides: 0.65 up the first in;
  - wave: 0.65 into the in;
  - beats: on the 5th pump.

  In the session, the wave's box is laid out again when the round changes (`phasesOfRound(version,
  state.round)`). `BREATH_SHAPES` gets the four names.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** "Breathe: the square, the two sides, the wave and the beats".

### Task 5: The five practices, shown locked

**Files:**
- Modify: `src/breathe.py`, `src/templates/breathe.html.j2`, `assets/css/styles.css`,
  `assets/js/breathe-page.js` (locked boxes are skipped by the choice)
- Test: `tests/test_breathe.py`, `tests/e2e/breathe.test.js`

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: practices `box`, `nadi-shodhana`, `bhramari`, `lengthening`, `breath-of-fire`, in that order after
  the two free ones.
  - Each has `"free": False` and `"reviewed": False`.
  - The template renders each in `<fieldset class="breathe-practice breathe-locked" data-practice=… data-members>`.
    - Its radios are `disabled`.
    - It holds the line `<a class="breathe-unlock" href="{{ url('sign-in') }}">{{ t.locked }}</a>`
      (Task 6 sets the address with the way back).
  - The members' boxes sit under `<h2 class="breathe-members-heading" data-locked="{{ t.members_heading }}"
    data-open="{{ t.members_heading_open }}">`.
  - New text: `members_heading` "More practices, free with an account", `members_heading_open` "More
    practices", `locked` "Free with an account".

The practices (titles follow Viloma's "Name – what it is" pattern; counts from the spec's table):

| id | name | title | shape | gentle (label · rounds/max) | full (label · rounds/max) | safety |
|---|---|---|---|---|---|---|
| box | Box breathing | Box breathing – breathe in, hold, out, hold: four equal sides | square | In 4 · Hold 2 · Out 4 · Hold 2 · 6/12 | In 4 · Hold 4 · Out 4 · Hold 4 · 6/12 | SAFETY_HOLDS |
| nadi-shodhana | Nadi Shodhana | Nadi Shodhana – alternate nostril breathing: in one side, out the other | sides | Per side: In 4 · Out 6 · 5/10 | Per side: In 4 · Hold 4 · Out 6 · 5/10 | Gentle "Stop if you feel dizzy."; Full SAFETY_HOLDS (per version) |
| bhramari | Bhramari | Bhramari – humming bee breath: a long, humming breath out | wave | In 4 · Hum 6 · 7/12 | In 4 · Hum 10 · 7/12 | "Stop if you feel dizzy." |
| lengthening | Lengthening breath | Lengthening breath – each breath out a little longer than the last | wave | In 4 · Out 4 to 6 · 3/6 | In 4 · Out 4 to 8 · 5/8 | "Stop if you feel dizzy." |
| breath-of-fire | Breath of Fire | Breath of Fire – Kapalabhati: short, strong breaths out through the nose | beats | 15 slow pumps · In 4 · Out 6 · 3/3 | 30 pumps · In 4 · Out 6 · 3/3 | SAFETY_FIRE (below) |

- Phases:
  - **Box:** in "Breathe in", hold-in "Hold", out "Breathe out", hold-out "Hold" with `quiet`.
  - **Nadi Shodhana**, per round:
    - in 4 "In left" (side left);
    - in Full, a hold-in 4 "Hold";
    - out 6 "Out right" (side right);
    - in 4 "In right" (right);
    - in Full, a hold-in 4 "Hold";
    - out 6 "Out left" (left).
  - **Bhramari:** in 4 "Breathe in", out 6 or 10 "Hum" with `sound: "hum"`.
  - **Lengthening:** in 4 "Breathe in", out 4 "Breathe out" with `grow {by: 1, most: 6 | 8}`.
  - **Breath of Fire:**
    - Gentle: pump 30 s, 15 steps, "Out";
    - Full: pump 30 s, 30 steps, "Out";
    - then in 4 "Breathe in" and out 6 "Breathe out".
- SAFETY_FIRE: "Not if you have epilepsy, are pregnant, or have high blood pressure or heart problems: not even
  the gentle version. Not on a full stomach. Stop if you feel dizzy." Breath of Fire also has
  `"confirm": "None of these apply to me"` (Task 7).

- [ ] **Step 1: Write the failing tests:**
  - `test_breathe.py`:
    - the seven ids in order;
    - the five have `free` False and `reviewed` False;
    - `breath-of-fire` is last and has `confirm`;
    - each version's `sessionSeconds`-equivalent stays under 6 minutes at its standard rounds (computed in
      Python from the phases with growth);
    - the built page has five `breathe-locked` fieldsets whose radios are all `disabled`, each with an
      `a.breathe-unlock`.
  - `breathe.test.js`, scenario "breathe: without an account, the five more practices are shown locked, calmly":
    - five `.breathe-locked` boxes, each with a drawn picture (its canvas has non-blank pixels, as the existing
      picture test checks);
    - `page.check` on a locked radio fails or leaves the choice at `4-7-8/gentle`;
    - `tab.asked(GOOGLE)` is `[]`.
- [ ] **Step 2: Run** the pytest file and `E2E_ONLY='five more' npm run test:e2e`. Expected: fail.
- [ ] **Step 3: Implement.** Style the locked boxes:
  - full colour picture, versions greyed (`opacity: .55`);
  - the unlock link as a 48px-high link in the forest green.
- [ ] **Step 4: Run** `python3 -m pytest -q`, `npm test`, `./build-output.sh && E2E_ONLY='breathe|layout' npm
  run test:e2e`. Expected: all pass. A layout failure on the longer screen is fixed in CSS, not by loosening
  the check.
- [ ] **Step 5: Commit** "Breathe: five more practices, shown locked with Free with an account".

### Task 6: Opening them for members

**Files:**
- Create: `assets/js/breath/members.js`
- Modify: `assets/js/breathe-page.js`, `src/breathe.py` (`unlock` text), `src/content.py` (privacy sentence),
  `src/templates/breathe.html.j2` (`data-members-only` on the end screen's unlock line)
- Test: `tests/js/breath-members.test.js` (new), `tests/test_build.py` (privacy), `tests/e2e/breathe.test.js`

**Interfaces:**
- Consumes: `onUser`, `getMember`, `refreshUser` from `assets/js/firebase.js`; `signInPath`, `siteRootPath` from
  `assets/js/account-logic.js`.
- Produces (in `members.js`, all pure):
  - `isMember({ user, getMember }) → Promise<boolean>`: false without a user, an unconfirmed email, no member
    record, or any error. Never throws.
  - `returnChoice(hash, practices) → string | null`: `"<id>/gentle"` when the hash names a members' practice
    without `confirm`, else null.
  - `unlockAddress(root, id) → string`: `signInPath(root, root + "breathe/#" + id) + "#create"`.
- Page behaviour:
  - After the first `drawPreviews()`, and only when `localStorage.signedIn === "yes"`, `import("./firebase.js")`
    and follow `onUser`; each answer runs `isMember` and then `setMembers(bool)`.
  - Check again on `visibilitychange` (visible) and on `storage`. On a `storage` event that turns the flag on,
    load Firebase at that point. With `refreshUser()` first, a confirmation made elsewhere counts.
  - `setMembers(true)` opens the boxes, sets the heading to `data-open`, hides the end screen's unlock line, and
    applies `returnChoice(location.hash)`.
  - `setMembers(false)` locks them and, if a members' practice was chosen, chooses `4-7-8` in its remembered
    version.
  - While a session runs, the change waits until `backToStart()`.
  - The end screen's link uses `unlockAddress(root, "")` (back to the top of Breathe).
- Words:
  - `text.unlock`: "Five more practices are free with an account.";
  - privacy: the sentence on pages loading Firebase adds "Breathe loads it too, but only on a device where
    someone is signed in."

- [ ] **Step 1: Write the failing tests:**
  - `breath-members.test.js`:
    - `isMember`: null user → false; `emailVerified:false` → false; `getMember` → null → false; rejects → false;
      a record → true;
    - `returnChoice`: `#box` → `"box/gentle"`; `#breath-of-fire`, `#nope`, `#4-7-8`, `""` → null;
    - `unlockAddress("/SattvaPlatform/", "box")` is
      `"/SattvaPlatform/sign-in/?return=%2FSattvaPlatform%2Fbreathe%2F%23box#create"`.
  - `test_build.py`: the privacy page contains "Breathe loads it too, but only on a device where someone is
    signed in."
  - `breathe.test.js` (with `enterAs`, `joinAs`, `makeAccount` from the helpers):
    1. "a member breathes them like the free ones":
       - `enterAs(tab, "m@example.com", "breathe/")`;
       - the five boxes lose `breathe-locked`;
       - choose `box/full`; Begin reads "Begin · 1 min 36 s";
       - the words go "Breathe in", "Hold", "Breathe out", "Hold";
       - the end screen has no unlock line.
    2. "signing up from a locked box comes back with it chosen":
       - follow the Nadi Shodhana box's link;
       - create, confirm and finish as `joinAs` does;
       - the tab ends at `breathe/#nadi-shodhana` with `nadi-shodhana/gentle` checked.
    3. "an unconfirmed or unfinished account stays locked":
       - `makeAccount(email, { confirmed: false })`, sign in, go to `breathe/`: locked;
       - same with `{ confirmed: true, finished: false }`.
    4. "when Firebase can't be reached, the free practices still breathe":
       - set the flag with `addInitScript`;
       - `page.route(GOOGLE_SDK, r => r.abort())`;
       - Begin works and the boxes stay locked;
       - no text with "error" on the start screen.
    5. "signing out in another tab locks them when this tab is seen again":
       - two tabs of one visitor;
       - choose `box/gentle`, sign out in the other tab;
       - back in the first tab, it shows locked and `4-7-8/…` is checked;
       - variant: with a session running, nothing changes until Stop.
    6. "lengthening: Begin counts the growth": as a member, `lengthening/gentle` reads "Begin · 27 s".
    7. "a visitor who was never signed in asks nothing of Google" (the existing `asked(GOOGLE)` check, now with
       the members' boxes on the page).
- [ ] **Step 2: Run** `npm test`, `python3 -m pytest -q`, `E2E_ONLY='member|locked|Firebase|growth|Google'
  npm run test:e2e`. Expected: the new tests fail.
- [ ] **Step 3: Implement** as in Interfaces. No new storage keys.
- [ ] **Step 4: Run** the full suite: `python3 -m pytest -q`, `npm test`, `./build-output.sh && npm run
  test:e2e`, `OLD=1 E2E_ONLY='breathe' npm run test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit** "Breathe: the five practices open for members; the way back from sign-up".

### Task 7: Breath of Fire asks first

**Files:**
- Modify: `src/templates/breathe.html.j2`, `assets/js/breathe-page.js`, `src/build.py` (`confirm` is text when
  present), `assets/css/styles.css`
- Test: `tests/e2e/breathe.test.js`, `tests/test_breathe.py`

**Interfaces:**
- Consumes: `practice.confirm` (Task 5).
- Produces: `<label class="breathe-confirm" id="breathe-confirm-label" hidden><input type="checkbox"
  id="breathe-confirm"> <span>…</span></label>`, placed after the safety line. Shown only when the chosen
  practice has `confirm`. Begin is `disabled` while it is shown and unticked. It is unticked on every change of
  choice and on `backToStart()`.

- [ ] **Step 1: Write the failing tests:**
  - e2e "Breath of Fire: Begin waits for the tick, every time" (as a member):
    - choose `breath-of-fire/gentle`; Begin disabled;
    - tick: enabled; Begin; Stop;
    - back on the start screen the tick is off and Begin is disabled;
    - choose 4-7-8: the tick is hidden and Begin enabled;
    - `localStorage` holds no key with "confirm" or "fire".
  - pytest: `check_breathe` rejects a blank `confirm`.
- [ ] **Step 2: Run** them. Expected: fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `python3 -m pytest -q`, `E2E_ONLY='breathe|layout|keyboard' npm run
  test:e2e`. Expected: pass.
- [ ] **Step 5: Commit** "Breathe: Breath of Fire waits for None of these apply to me".

### Task 8: Signing up from Instagram's browser

**Files:**
- Modify: `assets/js/breath/members.js` (`inAppBrowser`), `assets/js/breathe-page.js`,
  `src/templates/breathe.html.j2`, `src/breathe.py` (text), `assets/css/styles.css`
- Test: `tests/js/breath-members.test.js`, `tests/e2e/breathe.test.js`

**Interfaces:**
- Produces:
  - `inAppBrowser(userAgent) → boolean`: true for `Instagram`, `FBAN`, `FBAV`.
  - When true, the page shows one line in the members' heading area instead of the per-box links: "Open
    Breathe in your browser to sign up." with a button "Copy the address".
    - The button copies `location.origin + location.pathname`, using `navigator.clipboard.writeText` when it
      exists, or else selects a read-only field holding the address.
    - Then it says "Copied. Paste it in your browser." in an `aria-live` line.
  - The end screen's unlock link gets the same line.
  - Text keys: `in_app` "Open Breathe in your browser to sign up.", `copy_address` "Copy the address", `copied`
    "Copied. Paste it in your browser."

- [ ] **Step 1: Write the failing tests:**
  - unit: `inAppBrowser` is true for an Instagram iPhone UA and a Facebook UA (`FBAN/FBIOS`), and false for
    Safari, Chrome and Firefox UAs;
  - e2e "in Instagram's browser, the locks suggest opening Breathe in the browser":
    - `addInitScript` overrides `navigator.userAgent` with an Instagram UA and stubs `navigator.clipboard`
      to record the text;
    - the line shows; the per-box links are hidden;
    - Copy records `…/breathe/` and shows "Copied.".
- [ ] **Step 2: Run** them. Expected: fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` and `E2E_ONLY='breathe|layout' npm run test:e2e`. Expected: pass.
- [ ] **Step 5: Commit** "Breathe: from Instagram's browser, open Breathe in the browser to sign up".

### Task 9: The longer start screen everywhere, pictures, and the full run

**Files:**
- Modify: `tests/e2e/layout.test.js` (a member's start screen, a Breath of Fire session, a paused wave session),
  `tests/e2e/keyboard.test.js` (`breathe/` in the list of pages, signed out and as a member)
- Test: those files

- [ ] **Step 1: Add the checks:**
  - `checkLayout(tab, "breathe-member")` on the member's start screen;
  - `checkLayout(tab, "breathe-fire")` during a Breath of Fire pump;
  - `reachesEverything` on `breathe/` signed out and as a member.
- [ ] **Step 2: Run** `./build-output.sh && E2E_ONLY='layout|keyboard' npm run test:e2e`, and fix what fails in
  the page or CSS.
- [ ] **Step 3: Pictures for Roel:**
  - with a scratchpad Playwright script, one image of the start screen signed out and one as a member;
  - one image of each new practice a moment into its session, at 390×844.
- [ ] **Step 4: Run the full suite:** `python3 -m pytest -q`, `npm test`, `npm run test:e2e`, `OLD=1
  E2E_ONLY='breathe' npm run test:e2e`. Expected: all pass.
- [ ] **Step 5: Commit** "Breathe: layout and keyboard checks for the members' practices", push, and ask Roel to
  approve the drafted values and the merge (they set `reviewed` True per practice at that step).
