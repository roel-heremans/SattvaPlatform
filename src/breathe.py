"""Breathe: a guided pranayama tool. Its words and its counts live here; the page gets them as data.

Design: docs/superpowers/specs/2026-12-25-breathing-tool-design.md

A practice has a shape ("triangle" or "stair") and two versions. Everyone starts with the gentle one; the full
one is a tap away, below the practice's safety line. A version has a number of rounds and its phases:
  {"kind": "in" | "hold-in" | "out" | "hold-out", "seconds": number, "word": what the screen says}
and on a stair, the "in" phase has "steps": the number of small sips.

Each practice keeps its own approval: "reviewed": True once Roel or Nina approved its counts, rounds and
safety lines. Set it back to False while changing them: its box then shows the draft line until they are
approved again. A version may have its own "safety_line", which then counts instead of the practice's.
"""

SAFETY_HOLDS = ("Not with epilepsy, pregnancy, high blood pressure or heart problems: keep to the gentle "
                "version, and stop if you feel dizzy.")

BREATHE = {
    "draft_notice": "Draft: Nina is still checking this practice.",
    "text": {
        "title": "Breathe",
        "lead": "Breathe along with the light and the sound of the handpan.",
        "choose": "Choose a practice",
        "version_label": "Version",
        "gentle": "Gentle",
        "full": "Full",
        "safety_note": "Sit down. Stop if you feel dizzy. Never in water or while driving.",
        "begin": "Begin",
        "begin_for": "Begin · {}",  # {} is how long the session takes, e.g. "2 min 15 s"
        "minutes": "min",
        "seconds": "s",
        "rounds_label": "Rounds",
        "fewer_rounds": "One round fewer",
        "more_rounds": "One round more",
        "tap_to_pause": "Tap to pause",
        "paused": "Paused",
        "go_on": "Go on",
        "stop": "Stop",
        "sound_on": "Sound on",
        "sound_off": "Sound off",
        "round": "Round {} of {}",
        "done": "Well done.",
        "done_text": "Sit for a moment and notice how you feel.",
        "again": "Breathe again",
        "invitations": [
            {"label": "Practise with Nina at home", "page": "blissbody"},
            {"label": "Breathe with us on Madeira", "href": "https://sattva-reset.com"},
        ],
        "unlock": "More practices are coming. Make a free account to be the first to try them.",
        "unlock_link": {"label": "Make a free account", "page": "sign-in"},
        # Beside the triangle's and the square's sides, after the seconds: "4 In", "7 Hold", "8 Out"; and under
        # the two feet of Nadi Shodhana's picture, "Left" and "Right".
        "side_labels": {"in": "In", "hold-in": "Hold", "out": "Out", "hold-out": "Hold", "left": "Left", "right": "Right"},
        "needs_js": "Breathe needs JavaScript. Please switch it on in your browser and reload this page.",
    },
    "practices": [
        {
            "id": "4-7-8",
            "name": "4-7-8 Breathing",
            "title": "Breathe in, hold, slow breath out",  # the box's title; the counts are in its two versions
            "free": True,
            "reviewed": True,  # Roel approved the counts, rounds and safety line on 25 December 2026
            "shape": "triangle",
            "safety_line": SAFETY_HOLDS,
            "versions": {
                "gentle": {"label": "In 4 · Hold 2 · Out 6", "rounds": 4, "max_rounds": 12, "phases": [
                    {"kind": "in", "seconds": 4, "word": "Breathe in"},
                    {"kind": "hold-in", "seconds": 2, "word": "Hold"},
                    {"kind": "out", "seconds": 6, "word": "Breathe out"},
                ]},
                # Full 4-7-8: Andrew Weil, who made it known, advises at most 8 rounds
                "full": {"label": "In 4 · Hold 7 · Out 8", "rounds": 4, "max_rounds": 8, "phases": [
                    {"kind": "in", "seconds": 4, "word": "Breathe in"},
                    {"kind": "hold-in", "seconds": 7, "word": "Hold"},
                    {"kind": "out", "seconds": 8, "word": "Breathe out"},
                ]},
            },
        },
        {
            "id": "viloma",
            "name": "7 Candle Breath",
            "title": "Viloma – multiple breaths in, followed by one long out breath",
            "free": True,
            "reviewed": True,  # Roel approved the counts, rounds and safety line on 25 December 2026
            "shape": "stair",
            "safety_line": SAFETY_HOLDS,
            "versions": {
                "gentle": {"label": "In 7 sips · Out 8", "rounds": 5, "max_rounds": 10, "phases": [
                    {"kind": "in", "seconds": 7, "steps": 7, "word": "Sip in"},
                    {"kind": "out", "seconds": 8, "word": "Breathe out"},
                ]},
                "full": {"label": "In 7 sips · Hold 3 · Out 8", "rounds": 5, "max_rounds": 10, "phases": [
                    {"kind": "in", "seconds": 7, "steps": 7, "word": "Sip in"},
                    {"kind": "hold-in", "seconds": 3, "word": "Hold", "quiet": True},  # silent on the plateau
                    {"kind": "out", "seconds": 8, "word": "Breathe out"},
                ]},
            },
        },
    ],
}
