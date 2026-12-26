# Breathe: the members' practices — design

Date: 25 December 2026. Status: approved by Roel on 25 December 2026. It builds on
`2026-12-25-breathing-tool-design.md` (the Breathe design), whose goals, anti-goals, constraints and safety
rules all still hold.

## Intent

A free account on the Sattva Platform should be worth having. Breathe's first part gives everyone two
practices without an account. This part adds five more that anyone can unlock by making a free account, so
that someone who likes Breathe has a reason to sign up, and from there finds Blissbody, the retreats and the
videos still to come. The five come from the Breathe design: Box breathing, Nadi Shodhana, Bhramari, the
lengthening breath, and Breath of Fire / Kapalabhati.

## Goals

- Someone without an account sees the five practices, with their picture, and that they are free with an
  account. One tap leads to sign-up and, once the account is finished, straight back to Breathe with the
  practice open to them.
- A signed-up person breathes them exactly like the first two: the box with its picture, Gentle and Full with
  their counts, the same session, sound, pause and end screen.
- The free practices stay as quick as now: nothing waits for sign-in before the first breath.
- Each practice is safe in the way the Breathe design asks: holds and fast breathing are warned about and
  have a gentle version; Breath of Fire is not for people with epilepsy at all.

## Non-goals (this part)

- The projection mode, Roel's recorded handpan notes, the Madeira footage, reel recording, German and Dutch.
  They stay planned in the Breathe design.
- No new kind of account and no new data about people: no record of who breathed what, how often or when.

## Anti-goals

- A wall before the first breath for the free practices, or a sign-in prompt during a session.
- Pushy locks: pop-ups, timers, nagging. The locked practices are shown calmly, once, on the start screen.
- Fast breathing offered to someone with epilepsy without a clear "not for you" first.

## Approaches

- **A. Locked practices shown on the start screen (chosen by Roel).** They sit below the free two, each with
  its picture and "Free with an account". It shows what an account brings, which is the point.
- B. Hidden until signed in, with one line "More practices with a free account". Calmer, but nobody sees what
  they would get.
- C. A separate members' page. A second place to keep in step, and people would have to find it.

## What is decided

### Who counts as signed up

As on the rest of the platform: a signed-in person with a confirmed email and a member record
(`members/{uid}`). Anyone can become one now; no invitation. The lock is in the page only (the Breathe design
accepts this: nothing in the practices is valuable to steal, and the repo is public).

### The start screen

- First the two free practices, as now. Below them, under a short heading, the five members' practices, each
  in the same kind of box with its picture on the left.
- For someone not signed up: each locked box shows its title, its picture and "Free with an account", and
  links to sign-up with a way back to Breathe. Its Gentle and Full can't be chosen. Begin stays with the free
  practices.
- For someone signed up: the five boxes are like the free ones, with Gentle and Full to choose.
- Sign-in is checked in the background after the page has drawn. Until the answer comes, the members' boxes
  show as locked, and become open when it does: no blank wait, no flash of something that then disappears.
- The end screen's "Make a free account" link also brings people back to Breathe.

### The five practices (drafted values; Roel or Nina approve before announcing)

As with the first two, every practice has a Gentle and a Full version, Gentle is where a first visit starts,
and the counts are shown in the box ("In 4 · Hold 4 · Out 4 · Hold 4").

| Practice (box title) | Picture | Gentle | Full | Rounds |
|---|---|---|---|---|
| **Box breathing**: "Breathe in, hold, out, hold — four equal sides" | a square, the ball going round it | In 4 · Hold 2 · Out 4 · Hold 2 | In 4 · Hold 4 · Out 4 · Hold 4 | 6 |
| **Nadi Shodhana**: "Alternate nostril breathing — in one side, out the other" | two paths, left and right, meeting at the top | per side: In 4 · Out 6 | per side: In 4 · Hold 4 · Out 6 | 5 (a round = both sides) |
| **Bhramari**: "Humming bee breath — a long, humming breath out" | a wave the ball rides, humming on the way down | In 4 · Hum 6 | In 4 · Hum 10 | 7 |
| **Lengthening breath**: "Each breath out a little longer than the last" | a wave whose out-breath grows each round | In 4 · Out 4, growing by 1 to 6 | In 4 · Out 4, growing by 1 to 8 | 3 (Gentle), 5 (Full) |
| **Breath of Fire**: "Kapalabhati — short, strong breaths out through the nose" | a line of beats, one pulse per breath out | 15 slow pumps (one every 2 s), then In 4 · Out 6 to rest | 30 pumps (one a second), then In 4 · Out 6 to rest | 3 |

- The words on screen: Box "Breathe in / Hold / Breathe out / Hold"; Nadi Shodhana "In left / Hold / Out right /
  In right / Hold / Out left"; Bhramari "Breathe in / Hum"; lengthening "Breathe in / Breathe out"; Breath of
  Fire "Out" with the pumps left as the number, then "Breathe in / Breathe out".
- **Safety lines** (Nina may reword):
  - Box, Nadi Shodhana (Full): the same line as 4-7-8 (holds).
  - Bhramari and the lengthening breath: "Stop if you feel dizzy."
  - Breath of Fire: "Not if you have epilepsy, are pregnant, or have high blood pressure or heart problems —
    not even the gentle version. Not on a full stomach. Stop if you feel dizzy." It is never the first
    practice in the list, and never chosen by default.
  - **Breath of Fire needs a tick (Roel, 25 Dec 2026):** with Breath of Fire chosen, Begin stays disabled until
    the person ticks "None of these apply to me" under its safety line. The tick is not remembered: it is asked
    every time. Coming back from sign-up never pre-selects Breath of Fire.

### Signing up from Instagram's own browser (Roel, 25 Dec 2026: in scope)

Most people arrive from Instagram, whose own browser often can't do Google sign-in, and whose tab doesn't see a
sign-in finished in the phone's normal browser (where the confirmation email opens).
- In Instagram's browser (and Facebook's), the locked boxes and the end screen's sign-up link suggest, calmly,
  "Open Breathe in your browser to sign up", with a way to copy the address.
- Breathe checks again who is signed in whenever its tab comes back into view, so a finished sign-up opens the
  practices without a reload.

### Sound

As in the Breathe design: Box rises, rings and falls with silence in the second hold; Nadi Shodhana as 4-7-8 on
each side; Bhramari a low D ringing under the hum; the lengthening breath falls over the longer out-breath;
Breath of Fire only a soft low D per pump, or nothing. The handpan-like tone made in the page, as now.

### Privacy

Nothing new is kept. The privacy page's Breathe paragraph stays true; if the builder keeps anything more on the
device, the paragraph is updated with it.

### Approval and going live

- The work is built on its own branch and pushed there; nothing is public until Roel approves merging it into
  `main`. Roel (or Nina) approves the drafted values in that same step, as with the first two practices.
- Approval is kept per practice (not one flag for all of Breathe), so a practice added later can be marked
  draft without putting a draft notice on the approved ones. (Builder's call.)

### Smaller points settled by the builder

- Safety lines are set per version where they differ (e.g. Nadi Shodhana Gentle has no hold: "Stop if you feel
  dizzy."; Full has the holds line).
- Where the Breathe design and this one describe a picture differently, this one counts.
- Members don't see the unlock line on the end screen.
- Firebase is loaded on the Breathe page only after it has drawn, and only to find out who is signed in. The
  privacy page's sentence about which pages load Firebase is updated to include Breathe.

## Calls made in writing this (Roel to check)

- The drafted counts, rounds, words, titles and safety lines above.
- Breath of Fire's Gentle version is slow (one pump every 2 seconds), and its line excludes epilepsy outright.
- The locked boxes link to sign-up; they can't be breathed "to try".

## Left to the builder

- How phases that change per round (the lengthening breath) and pumps (Breath of Fire) are described in the
  data, keeping a practice mostly data.
- How the new pictures are drawn, within the look of the first two.
- How the page asks who is signed in without slowing the free practices.
- The tests, in the platform's way, including the layout tests for the longer start screen.
- The order of work.
