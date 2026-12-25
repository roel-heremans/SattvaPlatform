# Breathing tool ("Breathe") — design

Date: 25 December 2026. Status: answers from Roel included; for Roel's approval.

## Intent: what it is and why

A guided pranayama tool on the Sattva Platform. A shape is drawn on the screen (a triangle, a stair, a wave,
two paths), and a glowing ball travels along it at the pace of the breath, with one big word ("Inhale",
"Hold", "Exhale") and one number. Roel's handpan marks each change of the breath. The idea comes from breathing
reels that are popular on Instagram now (Roel's screenshots of 25 Dec 2026: 4-7-8 triangle, "sip sip sip
release", lengthening wave, 528 Hz heart breathing, tree that blooms, 7 chakra hold, 7 Candle Breath).

It has three jobs, all of them Roel's and Nina's:

1. **A tool at the Sattva Reset retreats.** Nina or Roel leads a pranayama session by projecting the phone's
   screen in the room. Roel plays the handpan live along with it, or the app plays his recorded handpan.
2. **A magnet.** People find it through Instagram (reels, the link in Nina's bio), try it at once and like it.
3. **A path.** From the tool to a free account on the Sattva Platform, then to Blissbody, the retreats and the
   videos that will be added to the platform.

## Goals

- Someone who taps a link on Instagram is breathing within a second or two: no install, no account.
- It is lovely to look at and to hear, and it looks like Madeira and Sattva, not like any other breathing app.
- It works projected in a room for a group, led from the phone, without menus showing on the wall.
- A free account is worth having: signing up unlocks more practices and the group mode.
- Every session leads naturally, never pushily, to the platform: Blissbody, the retreats, more to come.
- Safe: the people who should not hold their breath or breathe fast are told so, and get a gentle version.

## Non-goals (for now)

- No App Store or Google Play app. It can come later from the same work.
- No breathing with the screen locked or in the background, no phone reminders.
- No payments in the tool itself. Paid things stay where they are (Blissbody).
- No tracking of people's breathing data, no health claims ("cures anxiety" and the like).
- German and Dutch are not in the first version (see Constraints).

## Anti-goals: what would make it a failure even if it works

- A wall before the first breath (an account, a cookie banner, a download, a long intro).
- Busy screens: more than one word and one number, buttons in view during a session, ads.
- Looking like a copy of the reels it was inspired by. The shapes are common ideas; the look, footage and
  sound are Sattva's own.
- Unsafe guidance: long holds or fast breathing offered with no warning, or to people with epilepsy.

## Constraints

- **Part of the Sattva Platform** (repo `SattvaPlatform`): the same static build (Python/Jinja2 →
  `output/`), the same hosting (GitHub Pages from `main`), the same Firebase sign-in and `members` records,
  the same look and fonts. A page such as `…/SattvaPlatform/breathe/`, with a short address
  `sattva-reset.com/breathe` (the same `.htaccess` redirect as `/BlissBody`).
- **Installable to the home screen** of a phone, where it opens full screen like an app.
- **The repo is public**: nothing secret in it. The locked practices are locked in the page only (see
  "Free and signed up"); that is fine, as nothing in them is valuable to steal.
- **Languages**: English first. German, then Dutch later. All words go in one place (as `src/content.py`
  does now), so a translation is added without changing the pages.
- **Privacy** as on the rest of the platform: no trackers, no third-party fonts or scripts beyond what the
  platform already allows, the privacy page covers anything new.
- **Accessibility** as on the rest of the platform (its layout tests: text size, 48px buttons, large-text
  mode). The word and number of each phase are also announced for screen readers, at a calm pace, and there is
  a version without motion for people who turn motion off on their device.
- **Sound in browsers** starts only after a tap; the first tap ("Begin") starts it.

## Approaches considered

- **A. A new part of the Sattva Platform (chosen by Roel).** Reuses accounts, hosting, look and tests; the step
  from breathing to Blissbody and the retreats is one tap. Trade-off: limited sound with the screen locked on
  iPhones, which a guided session with the screen on does not need.
- B. A separate web app (e.g. breathe.sattva-reset.com). Its own name and freedom, but a second site to build
  and maintain, and the path to the platform becomes a jump to another site, where people drop off.
- C. A native App Store / Google Play app. Best sound in the background and reminders, but fees and reviews,
  other programming, and an install between Instagram and the first breath, which works against the magnet.

## Decided with Roel

### The practices and their pictures

Each practice has its own shape. The ball moves along it at the speed of the breath; one word and one number
sit below or in the middle.

| Practice | Shape | Movement |
|---|---|---|
| 4-7-8 | triangle | ball along inhale (4), hold (7), exhale (8) sides |
| Box breathing | square | four equal sides |
| Viloma (interrupted breath) | stair with 7 candles | each small sip in climbs a step and lights a candle, then one long breath out down a slope while they dim ("7 Candle Breath"); also the reverse: one long breath in, a stair down on the way out |
| Nadi Shodhana (alternate nostril) | two paths, left and right | up one side, across, down the other; a clear "left" / "right" says which nostril |
| Breath of Fire / Kapalabhati | a pulsing circle | short beats on the out-breath, the count of the round, then a calm rest |
| Bhramari (humming bee) | rings spreading out | the long hum on the out-breath sends out waves |
| Lengthening breath | a wave | each breath a little longer ("level 3 of 6") |

Each practice has a number of rounds and, where it fits, a gentle and a full version. A session ends quietly
(a last long out-breath, a still moment) and then shows the way onward (see "The path").

### Free and signed up (option B)

- **Free, without an account:** 4-7-8 and Viloma (7 Candle Breath).
- **After a free sign-up** on the Sattva Platform: Nadi Shodhana, Box, Breath of Fire / Kapalabhati, Bhramari,
  the lengthening breath, the projection mode, and Roel's full handpan tracks.
- A signed-up person is someone with a finished account (`members/{uid}` exists and the email is confirmed),
  as the platform defines it now. No new kind of account.

### At the retreats: projection mode

- Landscape, large shapes and letters that can be read from the back of a room, nothing else on the screen.
- The phone's own screen is mirrored to the projector or TV (AirPlay, Chromecast or a cable), as Roel and Nina
  do now; no second device and no link between devices. So whatever the phone shows, the room sees.
- Led from the phone without visible controls (builder's call, within that): e.g. tap to pause or go on, swipe
  for the next practice, a long press for the sound settings, which show briefly and fade.
- Sound: handpan cues on or off, the handpan bed on or off, or silence when Roel plays live.

### Sound: Roel's handpan

- **Cues**: single handpan notes mark the start of each phase, e.g. a low note for the in-breath, a higher one
  for the out-breath, a soft ring for the hold. With eyes closed, people still know where they are.
- **Bed**: quiet background music under the session. It is not played in time with the breath: the page's
  own clock drives the picture and the cues, and the bed loops on its own. So one recording fits every
  practice and every version.
- **Before Roel records**: the tool already has music and cues. Soft tones made in the page for the cues, and a
  calm background bed that Sattva may use freely (made in the page, or a recording with a licence that allows it;
  never music that can bring copyright claims, as happened on YouTube). Roel's recordings replace them later
  without other changes.
- Roel records both: a set of single notes for the cues and one or more bed tracks.

### The look: Madeira

- Backgrounds from Roel's and Nina's own Insta360 footage on the Toshiba drive (`Private/Inta360/`): coast,
  forest, sea, drone shots, slowed down and dimmed so the shape and ball stay clear. A drawn night sky or a soft
  colour where there is no footage, and for the version without motion.
- The platform's fonts and colours; the glowing ball and line in Sattva's warm gold.

### The path onward

- After a session: a calm screen with one invitation, e.g. "Breathe with us on Madeira" (retreats) or "Practise
  with Nina at home" (Blissbody), and, for someone without an account, "Unlock all practices, free".
- In the tool itself: no pop-ups during a session, nothing before the first breath.

### Reels

- The breathing picture can record itself as a vertical video (1080×1920): the shape, the ball, the footage,
  the handpan. A new reel for Instagram is then a few taps, not a video edit. For Roel and Nina, not for
  visitors.

### Safety

- A short note before the first session, as in the reels: sit down, stop if you feel dizzy, never in water or
  while driving.
- For practices with breath holds or fast breathing (4-7-8, Box, Viloma holds, Breath of Fire / Kapalabhati):
  a "not if you…" line (epilepsy, pregnancy, high blood pressure, heart problems; as Nina words it) and a gentle
  version without the hold or with slower breathing.
- **The gentle version is where everyone starts**, on the first visit too: someone from Instagram breathes
  within a second, without risk. The full version is one tap away, below the "not if you…" line. The choice is
  remembered on the device.
- **Counts, rounds, gentle versions and speeds**: the builder drafts standard values for each practice; Nina
  approves them, together with the words, before the tool is announced (as with Blissbody).

## Calls made in writing this (Roel to check)

- The handpan bed is background music, not played in time with the breath (Roel's answer allows both; this one
  needs one recording for all practices).
- The tool stays on the current address (roel-heremans.github.io/SattvaPlatform/breathe/), with
  sattva-reset.com/breathe forwarding to it, as /BlissBody does. If the platform moves to an address of its own
  later, people who added the tool to their home screen before that keep the old one: a known, accepted cost.
  The tool's install file gets a fixed identity so a move stays possible.
- The forward from sattva-reset.com/breathe is set up in the SattvaReset repo (as /BlissBody was).

## Left to the builder

- How the shapes and the ball are drawn and timed (canvas, SVG, …), as long as the timing does not drift over
  a long session and it runs smoothly on a normal phone.
- How the sound is played and kept in time with the picture.
- How a practice is described in the code, so that a new one is mostly data (shape, phases, durations,
  rounds), not new code.
- How the footage is cut, compressed and served, keeping the page fast on a phone.
- How the reel recording works (in the browser, or on Roel's computer with the same picture).
- The tests, in the platform's way (Python build tests, JS unit tests, browser tests including the layout
  tests).
- The order of work. A sensible first slice: one practice (4-7-8), plain tones, a drawn background, no
  account; then the rest.
