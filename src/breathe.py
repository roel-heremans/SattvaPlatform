"""Breathe: a guided pranayama tool. Its words and its counts live here; the page gets them as data.

Design: docs/superpowers/specs/2026-12-25-breathing-tool-design.md

A practice has a shape ("triangle" or "stair") and two versions. Everyone starts with the gentle one; the full
one is a tap away, below the practice's safety line. A version has a number of rounds and its phases:
  {"kind": "in" | "hold-in" | "out" | "hold-out", "seconds": number, "word": what the screen says}
and on a stair, the "in" phase has "steps": the number of small sips.

The counts, rounds and safety lines are approved ("reviewed": True). Set "reviewed" back to False while
changing them: the page then shows the draft notice until they are approved again.
"""

SAFETY_HOLDS = ("Not with epilepsy, pregnancy, high blood pressure or heart problems: keep to the gentle "
                "version, and stop if you feel dizzy.")

BREATHE = {
    "reviewed": True,  # Roel approved the counts, rounds and safety lines on 25 December 2026
    "draft_notice": "Draft. Nina is still checking these practices.",
    "text": {
        "title": "Breathe",
        "lead": "Breathe along with the light and the sound of the handpan.",
        "choose": "Choose a practice",
        "version_label": "Version",
        "gentle": "Gentle",
        "full": "Full",
        "safety_note": "Sit down. Stop if you feel dizzy. Never in water or while driving.",
        "begin": "Begin",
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
        # Beside the triangle's sides, after the seconds: "4 In", "7 Hold", "8 Out".
        "side_labels": {"in": "In", "hold-in": "Hold", "out": "Out"},
        "needs_js": "Breathe needs JavaScript. Please switch it on in your browser and reload this page.",
    },
    "practices": [
        {
            "id": "4-7-8",
            "name": "4-7-8 Breathing",
            "subtitle": "Breathe in, hold, then a long, slow breath out",  # the counts are in the version line
            "free": True,
            "shape": "triangle",
            "safety_line": SAFETY_HOLDS,
            "versions": {
                "gentle": {"label": "In 4 · hold 2 · out 6", "rounds": 4, "phases": [
                    {"kind": "in", "seconds": 4, "word": "Breathe in"},
                    {"kind": "hold-in", "seconds": 2, "word": "Hold"},
                    {"kind": "out", "seconds": 6, "word": "Breathe out"},
                ]},
                "full": {"label": "In 4 · hold 7 · out 8", "rounds": 4, "phases": [
                    {"kind": "in", "seconds": 4, "word": "Breathe in"},
                    {"kind": "hold-in", "seconds": 7, "word": "Hold"},
                    {"kind": "out", "seconds": 8, "word": "Breathe out"},
                ]},
            },
        },
        {
            "id": "viloma",
            "name": "7 Candle Breath",
            "subtitle": "Viloma · seven small breaths in, one long breath out",
            "free": True,
            "shape": "stair",
            "safety_line": SAFETY_HOLDS,
            "versions": {
                "gentle": {"label": "7 sips in · out 8", "rounds": 5, "phases": [
                    {"kind": "in", "seconds": 7, "steps": 7, "word": "Sip in"},
                    {"kind": "out", "seconds": 8, "word": "Breathe out"},
                ]},
                "full": {"label": "7 sips in · hold 3 · out 8", "rounds": 5, "phases": [
                    {"kind": "in", "seconds": 7, "steps": 7, "word": "Sip in"},
                    {"kind": "hold-in", "seconds": 3, "word": "Hold"},
                    {"kind": "out", "seconds": 8, "word": "Breathe out"},
                ]},
            },
        },
    ],
}
