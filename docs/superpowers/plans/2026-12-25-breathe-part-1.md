# Breathe, part 1: the free tool Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A page `breathe/` on the Sattva Platform where anyone, without an account, does 4-7-8 or Viloma
(7 Candle Breath) with a ball travelling along a shape and a handpan-like melody that follows the breath.

**Architecture:** The practices (words and counts) live in `src/breathe.py`, are checked by the build and
written into the page as JSON. Small pure ES modules turn a practice into a timeline, a melody and a ball
position; a thin page controller ties them to a canvas, Web Audio and the buttons. The audio clock is the one
clock for picture and sound, so they never drift apart.

**Tech Stack:** Python 3 + Jinja2 build (existing), plain ES modules (no bundler, as now), Canvas 2D,
Web Audio API, `node --test`, pytest, the existing Playwright browser tests.

**Spec:** `docs/superpowers/specs/2026-12-25-breathing-tool-design.md`

**Not in this part** (later plans, same spec): the practices behind a free sign-up (Nadi Shodhana, Box,
Breath of Fire / Kapalabhati, Bhramari, lengthening breath), the projection mode, Roel's recorded notes, the
Madeira footage backgrounds, the reel recording, German and Dutch.

## Global Constraints

- Nothing before the first breath: no account, no install, no cookie banner, no intro screen. One tap ("Begin")
  starts picture and sound; browsers only allow sound after a tap.
- During a session: one word and one number, no buttons in view (tap anywhere pauses; the controls show while
  paused).
- The gentle version is where everyone starts, on the first visit too; the full version is one tap away, below
  the "not if you…" line; the choice is remembered on the device.
- All words in `src/breathe.py` (English now; German and Dutch are added later without changing the pages).
- Counts are drafts until Nina approves them: `"reviewed": False` shows the platform's draft notice, as programs do.
- The repo is public: nothing secret. No trackers, no third-party scripts or fonts, no new external hosts.
- Accessibility as on the rest of the site: the layout tests (text size, 48px buttons, large-text mode); the
  phase word is announced for screen readers once per phase; with "reduce motion" the ball jumps between the
  phase corners instead of gliding.
- Must run where the site already runs, including the old-Safari mode of the browser tests (`OLD=1`): no
  functions newer than Safari 15.
- Address: `https://roel-heremans.github.io/SattvaPlatform/breathe/`; short address
  `https://sattva-reset.com/breathe` (SattvaReset repo, Task 7). The install file has the fixed `"id"`
  `"/SattvaPlatform/breathe/"`.

## Review Focus

1. **The phone sleeps or the tab is hidden mid-session** → the session pauses by itself (no burst of notes on
   return); it goes on only after a tap. Test in Task 6.
2. **Pause, then go on** → the ball, the number and the music go on from exactly where they were; no notes that
   were due during the pause are played. Tests in Tasks 2 and 4.
3. **Sound can't start** (no Web Audio, or the browser refuses) → the picture, word and number still work, in
   silence. Tests in Tasks 4 and 6.
4. **A long session** → after 10 minutes the phase is still exactly right (time comes from one clock, never
   from adding up frames). Test in Task 2.
5. **No storage** (private browsing, storage blocked) → gentle version, safety line shown, no error. Test in
   Task 6.

---

### Task 1: The practices as content, checked by the build

**Files:**
- Create: `src/breathe.py`
- Modify: `src/content.py` (import and add `"breathe": BREATHE`; add the page
  `{"id": "breathe", "slug": "breathe", "template": "breathe.html.j2", "title": "Breathe"}` to `"pages"`; add
  `{"label": "Breathe", "page": "breathe"}` to `"footer_links"` before `sattva-reset.com`)
- Modify: `src/build.py` (add `check_breathe(breathe: dict) -> None`, call it from `validate()`)
- Create: `src/templates/breathe.html.j2` (only the skeleton and the JSON here; Task 6 fills it)
- Test: `tests/test_breathe.py`

**Interfaces:**
- Produces: in the built page `breathe/index.html`, `<script type="application/json" id="breathe-data">` with
  `{"practices": [...], "text": {...}}` exactly as in `BREATHE` (Jinja `|tojson`).
- A practice: `{"id", "name", "subtitle", "free": bool, "shape": "triangle"|"stair", "safety_line",
  "versions": {"gentle": Version, "full": Version}}`.
- A Version: `{"label", "rounds": int, "phases": [Phase, ...]}`.
- A Phase: `{"kind": "in"|"hold-in"|"out"|"hold-out", "seconds": number > 0, "word", "steps": int (optional,
  only on "in" of a stair: number of sips)}`.

- [ ] **Step 1: Write the failing tests** in `tests/test_breathe.py`:

```python
from build import ContentError, check_breathe, build
from content import CONTENT
import copy, json, re, pytest

def practice(id): return next(p for p in CONTENT["breathe"]["practices"] if p["id"] == id)

def test_the_two_free_practices_have_the_drafted_counts():
    f = practice("4-7-8")["versions"]
    assert [(p["kind"], p["seconds"]) for p in f["full"]["phases"]] == [("in", 4), ("hold-in", 7), ("out", 8)]
    assert [(p["kind"], p["seconds"]) for p in f["gentle"]["phases"]] == [("in", 4), ("hold-in", 2), ("out", 6)]
    v = practice("viloma")["versions"]
    assert [(p["kind"], p["seconds"], p.get("steps")) for p in v["full"]["phases"]] == [("in", 7, 7), ("hold-in", 3, None), ("out", 8, None)]
    assert [(p["kind"], p["seconds"], p.get("steps")) for p in v["gentle"]["phases"]] == [("in", 7, 7), ("out", 8, None)]
    assert all(p["free"] for p in CONTENT["breathe"]["practices"])
    assert CONTENT["breathe"]["reviewed"] is False

@pytest.mark.parametrize("bad", [
    lambda b: b["practices"][0]["versions"].pop("gentle"),
    lambda b: b["practices"][0]["versions"]["full"]["phases"][0].update(seconds=0),
    lambda b: b["practices"][0]["versions"]["full"]["phases"][0].update(kind="breathe"),
    lambda b: b["practices"][0].update(shape="circle"),
    lambda b: b["practices"][0].update(safety_line=""),
    lambda b: b["practices"].append(copy.deepcopy(b["practices"][0])),     # duplicate id
    lambda b: b["practices"][1]["versions"]["full"]["phases"][1].update(steps=3),  # steps only on "in"
])
def test_the_build_refuses_a_broken_practice(bad):
    breathe = copy.deepcopy(CONTENT["breathe"]); bad(breathe)
    with pytest.raises(ContentError):
        check_breathe(breathe)

def test_the_page_carries_the_practices_as_data(built):
    html = (built / "breathe" / "index.html").read_text()
    data = json.loads(re.search(r'<script type="application/json" id="breathe-data">(.*?)</script>', html, re.S).group(1))
    assert data["practices"] == CONTENT["breathe"]["practices"]
```

- [ ] **Step 2: Run them to see them fail**

Run: `python3 -m pytest -q tests/test_breathe.py`
Expected: FAIL (ImportError: cannot import name 'check_breathe').

- [ ] **Step 3: Write `src/breathe.py`** with `BREATHE = {"reviewed": False, "text": {...}, "practices": [...]}`.
  Practices exactly as in the test (4-7-8: shape `"triangle"`, rounds 4 in both versions; Viloma: shape
  `"stair"`, name "7 Candle Breath", subtitle "Viloma · seven small breaths in, one long breath out", rounds 5).
  Phase words: "Breathe in", "Hold", "Breathe out", "Sip in" (stair "in"). Safety lines, as drafts for Nina:
  4-7-8 and Viloma: "Not with epilepsy, pregnancy, high blood pressure or heart problems: keep to the gentle
  version, and stop if you feel dizzy." `"text"` holds every other word of the page: title "Breathe",
  lead "Breathe along with the light and the sound of the handpan.", `begin` "Begin", `gentle` "Gentle",
  `full` "Full", `safety_note` "Sit down. Stop if you feel dizzy. Never in water or while driving.",
  `paused` "Paused", `go_on` "Go on", `stop` "Stop", `again` "Breathe again", `sound_on` "Sound on",
  `sound_off` "Sound off", `done` "Well done.", `round` "Round {} of {}", the two invitations
  ("Practise with Nina at home" → page `blissbody`; "Breathe with us on Madeira" → `https://sattva-reset.com`),
  `unlock` "More practices are coming. Make a free account to be the first to try them." → page `sign-in`,
  `draft_notice` as the programs have it.
- [ ] **Step 4: Implement `check_breathe(breathe: dict) -> None`** in `src/build.py`: raises `ContentError` for
  each case in the test (missing version, `seconds` not > 0, unknown `kind`, unknown `shape`, empty
  `safety_line`, duplicate `id`, `steps` on a phase other than `"in"` or on a non-stair practice) and for a link
  in `"text"` whose `page` isn't a page id (reuse `_check_links`). Call it from `validate()`.
- [ ] **Step 5: Add the page** to `content.py` and the template skeleton: extends `base.html.j2`, a
  `<section class="breathe">` with `<h1>`, and
  `<script type="application/json" id="breathe-data">{{ content.breathe | tojson }}</script>`.
- [ ] **Step 6: Run all Python tests**

Run: `python3 -m pytest -q`
Expected: all pass (fix tests that list every page or every footer link, the way the Blissbody work did).

- [ ] **Step 7: Commit** — `git commit -m "Breathe: the free practices as content, checked by the build"`

---

### Task 2: The timeline and the clock

**Files:**
- Create: `assets/js/breath/timeline.js`
- Test: `tests/js/breath-timeline.test.js`

**Interfaces:**
- Consumes: a Version from Task 1.
- Produces:
  - `buildTimeline(version) -> { segments: Segment[], total: number }`, Segment =
    `{ round: 1.., phase: index, kind, word, start, end, steps? }` (seconds from the start, rounds one after the
    other).
  - `stateAt(timeline, t) -> { done: bool, round, rounds, phase, kind, word, progress: 0..1,
    count: whole seconds left in the phase (ceil, ≥ 1 while running), step: 0-based sip index or null }`.
    `t` past the end gives `done: true`.
  - `createClock(now: () => number) -> { start(), pause(), resume(), elapsed() -> number, running: bool }`.
    `elapsed()` never counts paused time; `now` is in seconds.

- [ ] **Step 1: Write the failing tests:**
  - 4-7-8 full: `total === 4 * 19`; `stateAt(tl, 0)` is `{kind: "in", count: 4, progress: 0, round: 1}`;
    `stateAt(tl, 4.5)` is `{kind: "hold-in", count: 7}`; `stateAt(tl, 19)` is round 2, `"in"`;
    `stateAt(tl, 76).done === true`.
  - Viloma full "in" (7 s, 7 steps): `stateAt(tl, 0.2).step === 0`, `stateAt(tl, 6.9).step === 6`; on other
    phases `step === null`.
  - Long session: a version of 3 phases × 1000 rounds; `stateAt(tl, 600)` equals the state computed from
    `600 % roundLength` in round `floor(600 / roundLength) + 1` (no drift).
  - Clock: with a fake `now` (a variable the test moves): start at 10, move to 13, pause, move to 50, resume,
    move to 52 → `elapsed() === 5`; `pause()` twice and `resume()` while running change nothing.
- [ ] **Step 2: Run** `node --test tests/js/breath-timeline.test.js` — Expected: FAIL (cannot find module).
- [ ] **Step 3: Implement the three functions** in `assets/js/breath/timeline.js` (pure, no DOM).
- [ ] **Step 4: Run** `npm test` — Expected: all pass.
- [ ] **Step 5: Commit** — `git commit -m "Breathe: timeline and clock"`

---

### Task 3: The melody from the D Kurd 13

**Files:**
- Create: `assets/js/breath/melody.js`
- Test: `tests/js/breath-melody.test.js`

**Interfaces:**
- Consumes: Segment from Task 2.
- Produces:
  - `SCALE`: the handpan's notes and frequencies (A4 = 440 Hz, equal temperament): `F3 G3 D3 A3 Bb3 C4 D4 E4 F4
    G4 A4 C5 D5` (D3 is the ding; F3, G3 and D5 the bottom notes).
  - `notesFor(segment, practiceShape, random = Math.random) -> Note[]`, Note = `{ at: seconds from the
    segment's start, note: name, velocity: 0..1 }`.

- [ ] **Step 1: Write the failing tests** (pass a seeded `random` so results are fixed):
  - `"in"` on a triangle plays exactly `D3 A3 D4 F4 A4`, rising, spread over the phase: first `at` < 0.1,
    last `at` ≤ seconds − 0.5.
  - `"out"` plays `G4 F4 E4 D4 A3 D3`, falling, and the last note sounds before the phase ends.
  - `"hold-in"` and `"hold-out"` play nothing.
  - Stair `"in"` with 7 steps plays `D4 E4 F4 G4 A4 C5 D5`, one note at the start of each sip
    (`at` = k × seconds / 7, ± the variation below); stair `"out"` plays `C5 A4 G4 F4 E4 D4 D3`.
  - Variation: each `at` within ±0.06 s of its even spacing and each velocity within 0.55–0.8; never before 0.
  - Every note name is in `SCALE`.
- [ ] **Step 2: Run** `node --test tests/js/breath-melody.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** `SCALE` and `notesFor` (pure).
- [ ] **Step 4: Run** `npm test` — Expected: all pass.
- [ ] **Step 5: Commit** — `git commit -m "Breathe: a melody per phase on the D Kurd 13"`

---

### Task 4: The handpan voice and the note scheduler

**Files:**
- Create: `assets/js/breath/handpan.js`
- Test: `tests/js/breath-handpan.test.js`

**Interfaces:**
- Consumes: `SCALE`, `notesFor` (Task 3); `buildTimeline`, Segment (Task 2).
- Produces:
  - `createVoice(audioContext) -> { play(note, when, velocity) }`: a handpan-like tone made in the page.
    Later, Roel's recordings replace it behind the same `play` (a sample per note name).
  - `createScheduler({ audioContext, voice, timeline, shape, startAt }) -> { tick(elapsed), skipTo(elapsed) }`:
    `tick` plays every note whose time falls in `[elapsed, elapsed + 0.3)` and hasn't been played yet, at
    `startAt + note time` on the audio clock; `skipTo` marks everything before `elapsed` as played without
    playing it (used after a pause).
  - `startAudio() -> AudioContext | null`: creates and resumes the context inside the tap; `null` when Web Audio
    is missing or refuses (never throws).

- [ ] **Step 1: Write the failing tests** with a fake audio context (records `start(when)` calls, `currentTime`
  set by the test) and a fake voice recording `play` calls:
  - Two `tick(0)` calls play the notes of the first 0.3 s once, not twice.
  - `tick` moving from 0 to 20 in steps of 0.1 plays every note of the first 20 s of a 4-7-8 timeline exactly
    once, at `startAt + time`.
  - After `skipTo(30)`, `tick(30)` plays no note with time < 30 (Review Focus 2).
  - `startAudio()` returns `null` when `globalThis.AudioContext` and `webkitAudioContext` are missing, and when
    the constructor throws (Review Focus 3).
  - `createVoice(fake).play("D3", 1, 0.7)` starts its sources at `when` 1 and stops them by `when + 7`.
- [ ] **Step 2: Run** `node --test tests/js/breath-handpan.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement.** The voice: three sine partials at f, 2f and 3f (gains 1, 0.35, 0.12), attack 8 ms,
  exponential decay to near silence over 5–6 s, through one gain at `velocity × 0.25`. Use
  `window.AudioContext || window.webkitAudioContext` (old Safari).
- [ ] **Step 4: Run** `npm test` — Expected: all pass.
- [ ] **Step 5: Commit** — `git commit -m "Breathe: handpan voice and note scheduler"`

---

### Task 5: The shapes and the ball

**Files:**
- Create: `assets/js/breath/shapes.js`
- Test: `tests/js/breath-shapes.test.js`

**Interfaces:**
- Consumes: the state from `stateAt` (Task 2).
- Produces:
  - `layout(shape, width, height) -> { points: [{x, y}], ... }`: triangle with its point down (inhale up the left
    side, hold along the top from left to right, exhale down the right side, as in Roel's 4-7-8 screenshots);
    stair of 7 steps rising left to right with a candle on each step, then a slope down on the right (7 Candle
    Breath). Fits inside the box with a margin of 8% of the shorter side; works in portrait and landscape.
  - `ballAt(shape, layout, state, { reduceMotion }) -> { x, y }`: the ball's place for that state; with
    `reduceMotion` the ball stays at the start of the current phase (or step).
  - `litCandles(state) -> 0..7`: how many candles burn (rising with the sips, all 7 in the hold, going out one by
    one on the out-breath).
  - `draw(ctx2d, { width, height, shape, state, reduceMotion })`: draws the night background (a dark gradient
    with a few fixed stars), the shape as a soft line, the travelled part in Sattva gold (`#D9A84E`), the
    glowing ball, and the candles. Draws nothing that holds words; the word and number are HTML (Task 6).
- [ ] **Step 1: Write the failing tests** (pure geometry, no canvas):
  - Triangle: at `"in"` progress 0 the ball is at the bottom point; progress 1 at the top-left; `"hold-in"`
    progress 0.5 halfway along the top; `"out"` progress 1 back at the bottom.
  - Stair: during sip `k` the ball is on step `k`; at the end of `"out"` it's at the bottom right.
  - `reduceMotion`: within a phase the ball doesn't move as progress changes.
  - `litCandles`: 3 during sip index 2; 7 during `"hold-in"`; 0 at the end of `"out"`.
  - `layout` keeps every point inside the box for 390×700 (phone) and 1920×1080 (projector).
- [ ] **Step 2: Run** `node --test tests/js/breath-shapes.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** `layout`, `ballAt`, `litCandles` (pure) and `draw` (canvas, not unit-tested;
  Task 6 looks at it in the browser).
- [ ] **Step 4: Run** `npm test` — Expected: all pass.
- [ ] **Step 5: Commit** — `git commit -m "Breathe: triangle and 7-candle stair"`

---

### Task 6: The page

**Files:**
- Modify: `src/templates/breathe.html.j2`, `src/templates/base.html.j2` (an empty `{% block head %}` in
  `<head>` for the install file link and theme colour)
- Create: `assets/js/breathe-page.js`, `assets/breathe.webmanifest`, `assets/images/breathe-192.png`,
  `assets/images/breathe-512.png` (made from the existing favicon on a dark background)
- Modify: `assets/css/styles.css` (a `.page-breathe` section)
- Modify: `src/content.py` (`privacy`: one point that this page keeps two settings on the device — the chosen
  version per practice, and that the safety line was seen — and nothing else, never sent anywhere)
- Test: `tests/test_breathe.py` (more), `tests/test_pages.py` (privacy phrase), `tests/e2e/breathe.test.js`,
  `tests/e2e/layout.test.js` (add `breathe/`)

**Interfaces:**
- Consumes: everything above. Storage keys: `sattva.breathe.version.<practice id>` (`"gentle"`|`"full"`),
  `sattva.breathe.safety-seen` (`"1"`). Every storage call wrapped so a blocked storage counts as empty.

**What the page does:**
- Start screen: the title, the lead, a choice of the two practices (two big tiles with name and subtitle),
  under the chosen one Gentle | Full (gentle chosen unless the device remembers "full"), the practice's
  `safety_line` right under Full, the general `safety_note` until it's been seen once, and **Begin**. The
  draft notice while `reviewed` is False. Works without JavaScript as a page that says what Breathe is (as
  other pages say JavaScript is needed).
- Begin: `startAudio()` inside the tap, the clock starts, the canvas fills the screen (fixed, full viewport,
  `devicePixelRatio`-sharp, redrawn on resize and rotation), the word and the count are HTML over the canvas;
  the word is announced in an `aria-live="polite"` area once per phase, and the round ("Round 2 of 4") on each
  new round. A tap or Space pauses: controls appear (Go on, Stop, Sound on/off). Hidden tab
  (`visibilitychange`) pauses too.
- Time: `elapsed` comes from the audio clock when there is one (`audioContext.currentTime`), otherwise from
  `performance.now() / 1000`; one `requestAnimationFrame` loop draws and calls `scheduler.tick`.
- End: a last still frame, `done`, then the two invitations and `unlock`, and Breathe again.

- [ ] **Step 1: Write the failing Python tests:** the page links the install file
  (`<link rel="manifest" href="../assets/breathe.webmanifest">`) and the script; the install file parses as JSON
  with `"id": "/SattvaPlatform/breathe/"`, `"start_url": "../breathe/"` (relative to the install file),
  `"display": "standalone"` and both icons; the footer of every page links Breathe; the
  privacy page mentions "on your device" for Breathe; the page loads nothing from outside the site.
- [ ] **Step 2: Write the failing browser scenarios** in `tests/e2e/breathe.test.js` (use Playwright's clock,
  `page.clock.install()` and `fastForward`, through a small new `Tab` helper if `Tab` has none):
  - "breathe: a first visit breathes at once, gently": go to `breathe/`, no sign-in asked, Gentle is chosen,
    press Begin, "Breathe in" and "4" show; fast-forward 4 s → "Hold" and "2"; nothing is sent to Google
    (as `public-pages.test.js` checks).
  - "breathe: full is remembered": choose Full, reload, Full is still chosen; the safety note is gone the
    second time.
  - "breathe: a hidden tab pauses, and going on plays no missed notes" (Review Focus 1): start, hide the page
    (`document.dispatchEvent` after setting `visibilityState` through the page's own test path, or Playwright's
    page visibility), fast-forward 30 s, "Paused" shows; Go on → the count continues from where it was.
  - "breathe: without sound it still guides" (Review Focus 3): remove `AudioContext` with an init script,
    Begin → words and counts change as above, no error on the page.
  - "breathe: blocked storage" (Review Focus 5): an init script makes `localStorage` throw; the page works,
    Gentle chosen.
  - "breathe: the end leads on": fast-forward past the end of 4-7-8 gentle (4 rounds × 12 s), "Well done."
    and the Blissbody and Madeira links show.
- [ ] **Step 3: Add `breathe/`** to "layout: the pages for everyone" in `tests/e2e/layout.test.js`, and one
  `checkLayout` while paused (controls in view).
- [ ] **Step 4: Run them to see them fail** — `python3 -m pytest -q tests/test_breathe.py` and
  `E2E_ONLY='breathe|layout' npm run test:e2e`. Expected: FAIL.
- [ ] **Step 5: Implement** the template, `breathe-page.js`, the CSS, the install file and icons, the privacy
  point.
- [ ] **Step 6: Run everything** — `python3 -m pytest -q`, `npm test`, `npm run test:e2e`, and once
  `OLD=1 E2E_ONLY='breathe' npm run test:e2e`. Expected: all pass. Look at the pictures in
  `test-results/e2e/` and at the page on a phone-sized window: the triangle and the stair look calm and clear.
- [ ] **Step 7: Commit** — `git commit -m "Breathe: the page, free and without an account"`

---

### Task 7: Live, and the short address

**Files:**
- Modify (repo `~/Documents/PersonalRepos/SattvaReset`): `original/.htaccess` — next to the Blissbody line:
  `RedirectMatch 302 "^/(?i)breathe/?$" "https://roel-heremans.github.io/SattvaPlatform/breathe/"`

- [ ] **Step 1:** Ask Roel before merging `breathe` into `main` (that deploys the live site) and before
  uploading to sattva-reset.com (that changes the live site).
- [ ] **Step 2:** After his yes: merge to `main`, push, wait for the GitHub deploy, check
  `curl -s https://roel-heremans.github.io/SattvaPlatform/breathe/ | grep -c breathe-data` → `1`.
- [ ] **Step 3:** In SattvaReset: build, upload `.htaccess` the way it was done for `/BlissBody`, check
  `curl -s -o /dev/null -w "%{http_code} %{redirect_url}" https://www.sattva-reset.com/breathe` →
  `302 https://roel-heremans.github.io/SattvaPlatform/breathe/`; commit there.
- [ ] **Step 4:** Give Roel the list of drafted counts, rounds and safety lines from `src/breathe.py` to send to
  Nina; when she approves, set `"reviewed": True` (the draft notice goes).
