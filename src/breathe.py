"""Breathe: a guided pranayama tool. Its words and its counts live here; the page gets them as data.

Design: docs/superpowers/specs/2026-12-25-breathing-tool-design.md

A practice has a shape ("triangle" or "stair") and two versions. Everyone starts with the gentle one; the full
one is a tap away. (The practices' safety lines are not shown above Begin: Roel, 26 Dec 2026.) A version has a number of rounds and its phases:
  {"kind": "in" | "hold-in" | "out" | "hold-out", "seconds": number, "word": what the screen says}
and on a stair, the "in" phase has "steps": the number of small sips.

Each practice keeps its own approval: "reviewed": True once Roel or Nina approved its counts, rounds and
safety lines. Set it back to False while changing them: its box then shows the draft line until they are
approved again. A version may have its own "safety_line", which then counts instead of the practice's.
"""

SAFETY_HOLDS = ("Not with epilepsy, pregnancy, high blood pressure or heart problems: keep to the gentle "
                "version, and stop if you feel dizzy.")

SAFETY_DIZZY = "Stop if you feel dizzy."
SAFETY_FIRE = ("Not if you have epilepsy, are pregnant, or have high blood pressure or heart problems: not even "
               "the gentle version. Not on a full stomach. Stop if you feel dizzy.")


def _nadi(hold):
    """Nadi Shodhana's round: in one side, out the other, then back; with a hold at the top in the full version."""
    held = [{"kind": "hold-in", "seconds": 4, "word": "Hold"}] if hold else []
    return [
        {"kind": "in", "seconds": 4, "word": "In left", "side": "left"}, *held,
        {"kind": "out", "seconds": 6, "word": "Out right", "side": "right"},
        {"kind": "in", "seconds": 4, "word": "In right", "side": "right"}, *held,
        {"kind": "out", "seconds": 6, "word": "Out left", "side": "left"},
    ]


def _box(hold):
    return [
        {"kind": "in", "seconds": 4, "word": "Breathe in"},
        {"kind": "hold-in", "seconds": hold, "word": "Hold"},
        {"kind": "out", "seconds": 4, "word": "Breathe out"},
        {"kind": "hold-out", "seconds": hold, "word": "Hold", "quiet": True},  # silence in the second hold
    ]


def _fire(pumps):
    return [
        {"kind": "pump", "seconds": 30, "steps": pumps, "word": "Out"},  # the number counts the pumps left
        {"kind": "in", "seconds": 4, "word": "Breathe in"},
        {"kind": "out", "seconds": 6, "word": "Breathe out"},
    ]


# The five practices for members (free with an account). Drafted on 25 December 2026 from the members' design
# (docs/superpowers/specs/2026-12-25-breathe-members-design.md): Roel or Nina approve them ("reviewed": True).
MEMBERS_PRACTICES = [
    {
        "id": "box", "name": "Box breathing", "free": False, "reviewed": False, "shape": "square",
        "title": "Box breathing – breathe in, hold, out, hold: four equal sides",
        "safety_line": SAFETY_HOLDS,
        "versions": {
            "gentle": {"label": "In 4 · Hold 2 · Out 4 · Hold 2", "rounds": 6, "max_rounds": 12, "phases": _box(2)},
            "full": {"label": "In 4 · Hold 4 · Out 4 · Hold 4", "rounds": 6, "max_rounds": 12, "phases": _box(4)},
        },
    },
    {
        "id": "nadi-shodhana", "name": "Nadi Shodhana", "free": False, "reviewed": False, "shape": "sides",
        "title": "Nadi Shodhana – alternate nostril breathing: in one side, out the other",
        "safety_line": SAFETY_HOLDS,
        "versions": {
            "gentle": {"label": "Per side: In 4 · Out 6", "rounds": 5, "max_rounds": 10, "safety_line": SAFETY_DIZZY,
                       "phases": _nadi(hold=False)},
            "full": {"label": "Per side: In 4 · Hold 4 · Out 6", "rounds": 5, "max_rounds": 10, "phases": _nadi(hold=True)},
        },
    },
    {
        "id": "bhramari", "name": "Bhramari", "free": False, "reviewed": False, "shape": "wave",
        "title": "Bhramari – humming bee breath: a long, humming breath out",
        "safety_line": SAFETY_DIZZY,
        "versions": {
            "gentle": {"label": "In 4 · Hum 6", "rounds": 7, "max_rounds": 12, "phases": [
                {"kind": "in", "seconds": 4, "word": "Breathe in"},
                {"kind": "out", "seconds": 6, "word": "Hum", "sound": "hum"},
            ]},
            "full": {"label": "In 4 · Hum 10", "rounds": 7, "max_rounds": 12, "phases": [
                {"kind": "in", "seconds": 4, "word": "Breathe in"},
                {"kind": "out", "seconds": 10, "word": "Hum", "sound": "hum"},
            ]},
        },
    },
    {
        "id": "lengthening", "name": "Lengthening breath", "free": False, "reviewed": False, "shape": "wave",
        "title": "Lengthening breath – each breath out a little longer than the last",
        "safety_line": SAFETY_DIZZY,
        "versions": {
            # the out-breath is one second longer each round, up to its most; more rounds stay at the most
            "gentle": {"label": "In 4 · Out 4 to 6", "rounds": 3, "max_rounds": 6, "phases": [
                {"kind": "in", "seconds": 4, "word": "Breathe in"},
                {"kind": "out", "seconds": 4, "word": "Breathe out", "grow": {"by": 1, "most": 6}},
            ]},
            "full": {"label": "In 4 · Out 4 to 8", "rounds": 5, "max_rounds": 8, "phases": [
                {"kind": "in", "seconds": 4, "word": "Breathe in"},
                {"kind": "out", "seconds": 4, "word": "Breathe out", "grow": {"by": 1, "most": 8}},
            ]},
        },
    },
    {
        # Never first, never chosen by default or on the way back from sign-up; Begin waits for the tick.
        "id": "breath-of-fire", "name": "Breath of Fire", "free": False, "reviewed": False, "shape": "beats",
        "title": "Breath of Fire – Kapalabhati: short, strong breaths out through the nose",
        "safety_line": SAFETY_FIRE,
        "confirm": "None of these apply to me",
        "versions": {
            "gentle": {"label": "15 slow pumps · In 4 · Out 6", "rounds": 3, "max_rounds": 3, "phases": _fire(15)},
            "full": {"label": "30 pumps · In 4 · Out 6", "rounds": 3, "max_rounds": 3, "phases": _fire(30)},
        },
    },
]

BREATHE = {
    "draft_notice": "Draft: Nina is still checking this practice.",
    "text": {
        "title": "Breathe",
        "lead": "Breathe along with the light and the sound of the handpan.",
        "choose": "Choose a practice",
        "members_heading": "More practices, free with an account",
        "members_heading_open": "More practices",
        "locked": "Free with an account",
        # In Instagram's or Facebook's own browser, signing up is better done in the phone's own browser.
        "in_app": "Open Breathe in your browser to sign up.",
        "copy_address": "Copy the address",
        "copied": "Copied. Paste it in your browser.",
        "copy_by_hand": "Copy the address from the field and paste it in your browser.",
        "address_label": "The address of Breathe",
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
        "unlock": "Five more practices are free with an account.",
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
        *MEMBERS_PRACTICES,
    ],
}
