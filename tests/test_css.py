import re
from pathlib import Path

CSS = (Path(__file__).resolve().parent.parent / "assets/css/styles.css").read_text()


def rule_body(selector):
    m = re.search(r"(?:^|[}/])\s*" + re.escape(selector) + r"\s*\{([^}]*)\}", CSS)
    assert m, f"no rule for {selector}"
    return m.group(1)


def px(body, prop):
    m = re.search(prop + r"\s*:\s*(\d+(?:\.\d+)?)px", body)
    assert m, f"{prop} in px not found"
    return float(m.group(1))


def token(name):
    m = re.search(r"--" + name + r"\s*:\s*(#[0-9A-Fa-f]{6})", CSS)
    assert m, f"token --{name} missing"
    return m.group(1)


def luminance(hex_colour):
    channels = [int(hex_colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def contrast(a, b):
    hi, lo = sorted((luminance(a), luminance(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def test_body_text_is_at_least_18px():
    assert px(rule_body("body"), "font-size") >= 18


def test_buttons_are_at_least_48px_high():
    assert px(rule_body(".btn"), "min-height") >= 48


def test_keyboard_focus_is_visible():
    assert ":focus-visible" in CSS
    assert "outline: none" not in CSS and "outline:none" not in CSS


def test_no_animation():
    assert "@keyframes" not in CSS
    assert "animation" not in CSS
    assert "scroll-behavior: smooth" not in CSS


def test_small_text_colours_have_contrast_4_5_to_1():
    white, off_white = token("white"), token("off-white")
    for name in ("text", "muted", "forest", "error"):
        for background in (white, off_white):
            ratio = contrast(token(name), background)
            assert ratio >= 4.5, f"--{name} on {background}: {ratio:.2f}"


def test_gold_is_not_a_small_text_colour():
    # Gold is below 4.5:1 on white; it may only appear on borders and backgrounds.
    assert contrast(token("gold"), token("white")) < 4.5
    assert not re.search(r"(?<![-\w])color\s*:\s*var\(--gold\)", CSS)


def test_older_browsers_get_a_fallback():
    # Safari 15.0 to 15.3 knows neither :focus-visible nor overflow-wrap: anywhere.
    assert "outline: 3px solid" in rule_body(":focus")
    assert "outline: 0" in rule_body(":focus:not(:focus-visible)")
    wrap = rule_body("[data-user-email], .message")
    assert wrap.index("overflow-wrap: break-word") < wrap.index("overflow-wrap: anywhere")


def test_the_player_is_upright_and_fits_on_the_screen():
    """The videos are filmed upright: 9 wide, 16 high."""
    assert "aspect-ratio: 9 / 16" in rule_body("#player iframe")
    assert "max-width: calc(85vh * 9 / 16)" in rule_body("#player")


def test_the_player_shows_focus_and_keeps_its_shape_in_older_browsers():
    assert "outline: 3px solid" in rule_body("#player:focus-within")
    fallback = re.search(r"@supports not \(aspect-ratio: 9 / 16\) \{(.*?)\n\}", CSS, re.S)
    assert fallback and "padding-top: 177.78%" in fallback[1] and "position: absolute" in fallback[1]
