"""Courses for sale, and programs that aren't published yet."""
import copy
import html as htmllib
import re
from pathlib import Path

import pytest

from build import PRICES, ContentError, build, check_programs, price_label, with_upcoming
from conftest import EPILEPSY, NO_PROGRAM_LINKS
from blissbody import BLISSBODY
from content import CONTENT

ROOT = Path(__file__).resolve().parent.parent
COURSE = next(p for p in [*CONTENT["programs"], *CONTENT["upcoming"]] if p.get("price"))
SLUG = COURSE["slug"]
FIRST = f"{SLUG}/{COURSE['sessions'][0]['slug']}"


@pytest.fixture(scope="module")
def shop(tmp_path_factory):
    out = tmp_path_factory.mktemp("shop") / "out"
    content = {**CONTENT, "programs": [EPILEPSY], "upcoming": [COURSE]}
    build(out, with_upcoming(content))
    return out


def text(out, path=""):
    return htmllib.unescape((out / path / "index.html").read_text(encoding="utf-8"))


def test_an_upcoming_program_is_nowhere_on_the_published_site(tmp_path):
    build(tmp_path / "out", {**CONTENT, "programs": [EPILEPSY], "upcoming": [COURSE], **NO_PROGRAM_LINKS})
    assert not (tmp_path / "out" / SLUG).exists()
    for f in (tmp_path / "out").rglob("index.html"):
        html = f.read_text(encoding="utf-8")
        assert COURSE["title"].split(":")[0] not in html and "buyer-form" not in html and "PayPal" not in html, f


def test_the_rules_and_the_service_sell_the_same_programs():
    rules = (ROOT / "firestore.rules").read_text()
    listed = re.search(r"return program in \[(.*?)\];", rules)[1]
    assert set(re.findall(r"'([^']+)'", listed)) == set(PRICES)
    assert {p["slug"] for p in [*CONTENT["programs"], *CONTENT["upcoming"]] if p.get("price")} <= set(PRICES)


def test_prices_are_written_as_paypal_wants_them():
    for price in PRICES.values():
        assert re.fullmatch(r"[1-9]\d*\.\d\d", price["amount"]) and price["currency"] == "EUR"
        assert len(price["title"]) <= 127  # PayPal's limit for a description


@pytest.mark.parametrize("amount,label", [("65.00", "€65"), ("65.50", "€65.50"), ("100.00", "€100")])
def test_price_label(amount, label):
    assert price_label({"amount": amount, "currency": "EUR"}) == label


def test_price_and_language_are_said_on_the_card_and_beside_the_button(shop):
    price = price_label(PRICES[SLUG])
    card = next(c for c in re.findall(r'<article class="card">.*?</article>', text(shop), re.S) if COURSE["title"] in c)
    page = text(shop, SLUG)
    for part in (card, page):
        assert price in part and COURSE["language_note"] in part
    assert page.index(COURSE["language_note"]) < page.index('id="pay-button"')
    assert re.search(rf'id="pay-button">Pay {price} with PayPal<', page)


def test_the_box_is_not_ticked_and_paypal_is_not_loaded(shop):
    page = text(shop, SLUG)
    assert re.search(r'<input type="checkbox" id="buy-consent">', page)
    assert "paypal.com" not in page


def test_sessions_are_listed_in_their_groups_and_in_order(shop):
    page = text(shop, SLUG)
    groups = list(dict.fromkeys(s["group"] for s in COURSE["sessions"]))
    assert re.findall(r'<h3 class="session-group">(.*?)</h3>', page) == groups
    links = [page.index(f'<span class="tile-title">{s["title"]}</span>') for s in COURSE["sessions"]]
    assert links == sorted(links)
    assert "1 minutes" not in page


def test_the_course_page_shows_a_picture_for_every_video_and_a_banner_for_every_module(shop):
    page = text(shop, SLUG)
    assert 'class="page-program look-blissbody"' in page
    for s in COURSE["sessions"]:
        assert re.search(rf'<a class="tile" href="{s["slug"]}/">\s*<img src="[./]*assets/images/{SLUG}/{s["slug"]}.jpg" alt=""', page)
    for group, banner in COURSE["banners"].items():
        assert re.search(rf'<img class="banner" src="[./]*assets/images/{SLUG}/{banner}" alt="">\s*<h3 class="session-group">{group}</h3>', page)
    assert 'class="look-' not in text(shop, EPILEPSY["slug"]) and "tile" not in text(shop, EPILEPSY["slug"])


def test_the_session_pages_of_the_course_have_its_look(shop):
    assert 'class="page-session look-blissbody"' in text(shop, FIRST)
    assert 'class="page-safety look-blissbody"' in text(shop, f"{SLUG}/safety")


@pytest.mark.parametrize("change", ["no picture", "no banner"])
def test_a_missing_picture_stops_the_build(change):
    course = copy.deepcopy(BLISSBODY)
    if change == "no picture":
        course["sessions"][0]["slug"] = "no-such-video"
    else:
        course["banners"] = {**course["banners"], "Extras": "no-such-banner.jpg"}
    with pytest.raises(ContentError, match="no-such"):
        check_programs([course])


def test_the_video_page_sends_people_to_the_course_and_not_to_an_invitation(shop):
    page = text(shop, FIRST)
    assert "data-paid" in page and 'data-view="not-bought"' in page
    assert 'class="wide"' in page
    free = text(shop, f"{EPILEPSY['slug']}/{EPILEPSY['sessions'][0]['slug']}")
    assert "data-paid" not in free and "not-bought" not in free and 'class="wide"' not in free


def test_the_course_is_for_its_own_group_and_does_not_talk_about_epilepsy(shop):
    for path in (f"{SLUG}/safety", FIRST):
        assert "epilep" not in text(shop, path).lower()
    assert "When to call emergency services" not in text(shop, f"{SLUG}/safety")


def test_admin_can_choose_the_course_and_the_warning_about_invites_is_not_for_it(shop):
    admin = text(shop, "admin")
    assert f'<option value="{SLUG}">' in admin
    assert ("medically reviewed" in re.search(r'id="invites-heading".*?<form', admin, re.S)[0]) is (not EPILEPSY["reviewed"])


def test_privacy_covers_buying_only_while_something_is_for_sale(shop, tmp_path):
    for word in ("PayPal", "Cloudflare"):
        assert word in text(shop, "privacy")
    headings = re.findall(r"<h2>(\d+)\. ", text(shop, "privacy"))
    assert headings == [str(i + 1) for i in range(len(headings))]


@pytest.mark.parametrize("changes,message", [
    ({"price": "nothing"}, "no price"),
    ({"slug": "other"}, "same name as its slug"),
    ({"video_shape": "round"}, "video_shape"),
])
def test_mistakes_are_named(changes, message):
    with pytest.raises(ContentError, match=message):
        check_programs([{**copy.deepcopy(COURSE), **changes}])


def test_a_free_program_cannot_do_without_first_aid():
    course = copy.deepcopy(COURSE)
    del course["price"]
    with pytest.raises(ContentError, match="missing emergency_heading"):
        check_programs([course])


def test_a_free_program_cannot_do_without_the_safety_points_beside_the_video():
    course = {**copy.deepcopy(CONTENT["programs"][0])}
    del course["safety"]["short"]
    with pytest.raises(ContentError, match="missing short"):
        check_programs([course])


def test_the_course_shows_its_steps_where_a_free_program_shows_safety(built):
    page = (built / SLUG / COURSE["sessions"][0]["slug"] / "index.html").read_text()
    assert "safety-short" not in page and 'class="session-steps"' in page
    assert 'href="safety/"' in (built / SLUG / "index.html").read_text()


def test_no_health_claims():
    # Nina's oil texts and doTERRA's kits keep her health promises: she asked for them (review, decisions 10, 12).
    blob = repr({**COURSE, "sheets": [s for s in COURSE["sheets"] if s["slug"] not in ("oils", "order-oils")]}).lower()
    for claim in ("cures?", "heal(s|ed|ing)?", "treat(s|ed|ment)?", "detox", "therap\\w*"):
        assert not re.search(rf"\b{claim}\b", blob), claim


def test_every_course_video_has_written_steps_and_no_steps_are_left_over():
    from blissbody_steps import STEPS
    slugs = [s["slug"] for s in BLISSBODY["sessions"]]
    assert sorted(STEPS) == sorted(slugs)
    for slug in slugs:
        steps = next(s for s in BLISSBODY["sessions"] if s["slug"] == slug)["steps"]
        assert steps and all(isinstance(x, str) and x.strip() for x in steps), slug
        assert not any("check" in x.lower() for x in steps), slug  # the review notes stay out of the page


def test_the_course_steps_promise_no_healing():
    from blissbody_steps import STEPS
    words = re.compile(r"\b(heal\w*|cure\w*|cleans\w*|detox\w*|hormon\w*|gland\w*|organs?)\b", re.I)
    assert not [x for steps in STEPS.values() for x in steps if words.search(x)]


def test_the_course_pages_have_their_own_menu_and_the_other_pages_keep_the_site_menu(shop):
    for path in (SLUG, f"{SLUG}/safety", FIRST):
        page = text(shop, path)
        header, footer = page.split("</header>")[0], page.split('class="site-footer"')[1]
        for part in (header, footer):
            assert ">Course</a>" in part and ">Safety</a>" in part and ">Privacy</a>" in part
            assert EPILEPSY["slug"] not in part
    free = text(shop, f"{EPILEPSY['slug']}/{EPILEPSY['sessions'][0]['slug']}")
    assert ">Course</a>" not in free and ">Program</a>" in free.split("</header>")[0]


def test_the_mantras_and_the_oils_have_their_own_pages(shop):
    for sheet in COURSE["sheets"]:
        page = text(shop, f"{SLUG}/{sheet['slug']}")
        assert f"<h1>{sheet['title']}</h1>" in page and 'class="page-sheet look-blissbody"' in page
        for item in sheet["items"]:
            assert re.search(rf'<h2 id="{item["id"]}"[^>]*>{item["name"]}', page)
        if sheet.get("note"):
            assert sheet["note"] in page
        if sheet.get("link"):
            assert f'>{sheet["link"]["label"]}</a>' in page
    assert "Dilute them" in text(shop, f"{SLUG}/oils")


def test_each_module_links_to_its_mantra_and_its_oil(shop):
    page = text(shop, SLUG)
    for name in ("Module 1: Radiance", "Module 2: Calm", "Module 3: Grace"):
        group = re.search(rf'<h3 class="session-group">{name}</h3>.*?</div>', page, re.S)[0]
        links = re.findall(r'<a href="(mantras|oils)/#([a-z-]+)">(Mantra|Oil): ', group)
        assert [link[0] for link in links] == ["mantras", "oils"], name
    assert '<a href="mantras/#ajai-alai">Mantra: Ajai Alai</a>' in page
    assert '<a href="oils/#balance">Oil: Balance</a>' in page


def test_the_menu_of_the_course_has_the_mantras_and_the_oils(shop):
    header = re.search(r"<header.*?</header>", text(shop, SLUG), re.S)[0]
    assert ">Mantras</a>" in header and ">Oils</a>" in header


@pytest.mark.parametrize("change", ["unknown group", "taken slug"])
def test_a_wrong_sheet_stops_the_build(change):
    course = copy.deepcopy(BLISSBODY)
    if change == "unknown group":
        course["sheets"][0]["items"][0]["group"] = "Module 9"
        message = "Module 9"
    else:
        course["sheets"][0]["slug"] = course["sessions"][0]["slug"]
        message = "taken"
    with pytest.raises(ContentError, match=message):
        check_programs([course])


def test_the_mantra_sheets_can_be_downloaded_in_english_and_german_all_together_and_one_by_one(shop):
    mantras = next(s for s in COURSE["sheets"] if s["slug"] == "mantras")
    page = text(shop, f"{SLUG}/mantras")
    sets = [mantras["downloads"]] + [item["downloads"] for item in mantras["items"]]
    assert len(sets) == len(mantras["items"]) + 1
    for files in sets:
        assert sorted(files) == ["de", "en"]
        for language, name in files.items():
            assert (ROOT / "assets" / "downloads" / SLUG / name).is_file()
            assert re.search(rf'<a href="[./]*assets/downloads/{SLUG}/{name}" download type="application/pdf" '
                             rf'hreflang="{language}" aria-label="[^"]+ in (English|German) \(PDF\)">', page)
    assert 'aria-label="The Ajai Alai sheet in English (PDF)">English</a>' in page


def test_a_missing_download_stops_the_build():
    course = copy.deepcopy(BLISSBODY)
    course["sheets"][0]["items"][0]["downloads"] = {"en": "no-such-sheet.pdf"}
    with pytest.raises(ContentError, match="no-such-sheet"):
        check_programs([course])


def test_the_oil_booklet_can_be_downloaded_in_english_and_german_and_the_oils_have_no_single_sheets(shop):
    oils = next(s for s in COURSE["sheets"] if s["slug"] == "oils")
    page = text(shop, f"{SLUG}/oils")
    assert sorted(oils["downloads"]) == ["de", "en"]
    for language, name in oils["downloads"].items():
        assert (ROOT / "assets" / "downloads" / SLUG / name).is_file()
        assert f'assets/downloads/{SLUG}/{name}" download type="application/pdf" hreflang="{language}"' in page
    assert not any(item.get("downloads") for item in oils["items"])
    assert page.count('class="sheet-download"') == 1


def test_the_oils_page_links_to_our_own_english_order_page(shop):
    oils = text(shop, f"{SLUG}/oils")
    assert '<a href="../order-oils/">How to order the oils</a>' in oils
    assert "ninasuza.com/doterra" not in oils
    order = text(shop, f"{SLUG}/order-oils")
    assert "<h1>How to order the oils</h1>" in order and 'lang="en"' in order
    assert '<a class="btn" href="https://www.mydoterra.com/ninareiss/#/" rel="noopener">' in order
    assert "7112080" in order and "earns a commission" in order  # people should know that Nina earns from it
    assert len(re.findall(r"<li>", re.search(r'<ol class="sheet-steps">.*?</ol>', order, re.S)[0])) == 9


def test_a_sheet_link_to_a_page_that_does_not_exist_stops_the_build(tmp_path):
    course = copy.deepcopy(BLISSBODY)
    course["sheets"][1]["link"] = {"label": "Order", "page": "blissbody/no-such-page"}
    with pytest.raises(ContentError, match="no-such-page"):
        build(tmp_path / "out", with_upcoming({**CONTENT, "programs": [EPILEPSY], "upcoming": [course]}))


def test_each_mantra_shows_its_name_and_folds_away_its_words(shop):
    mantras = next(s for s in COURSE["sheets"] if s["slug"] == "mantras")
    page = text(shop, f"{SLUG}/mantras")
    for item in mantras["items"]:
        article = re.search(rf'<h2 id="{item["id"]}".*?</article>', page, re.S)[0]
        folded = re.search(r'<details class="sheet-fold">\s*<summary>(.*?)</summary>(.*?)</details>', article, re.S)
        assert folded and folded[1] == mantras["fold"], item["id"]
        assert "<details " not in article.split("<details")[0]  # the name and module stay visible above it
        for words, meaning in item.get("pairs", ()):
            assert f"<dt>{words}</dt>" in folded[2]
        assert "sheet-download" not in folded[2]  # the downloads stay visible


def test_the_order_page_has_ninas_three_kits_with_her_prices(shop):
    order = text(shop, f"{SLUG}/order-oils")
    for kit, price in (("AromaTouch Diffused Kit", "€155"), ("Home Essentials Kit", "€290"), ("Intro Kit", "€30")):
        assert kit in order and f"Wholesale price: {price}." in order
    assert "not medical advice" in order
    assert order.index("Intro Kit") < order.index('<ol class="sheet-steps">')


def test_a_kit_link_that_is_not_https_stops_the_build():
    sheets = copy.deepcopy(COURSE["sheets"])
    order = next(s for s in sheets if s["slug"] == "order-oils")
    next(i for i in order["items"] if i.get("links"))["links"][0]["href"] = "http://example.com/kits.pdf"
    with pytest.raises(ContentError, match="https"):
        check_programs([{**COURSE, "sheets": sheets}])


def test_each_oil_folds_its_text_under_its_module(shop):
    oils = text(shop, f"{SLUG}/oils")
    for name, module in (("Balance", "Module 1: Radiance"), ("Clary Sage", "Module 2: Calm"), ("Geranium", "Module 3: Grace")):
        article = oils[oils.index(f">{name} <"):]
        article = article[:article.index("</article>")]
        assert article.index(f'class="sheet-group">{module}<') < article.index('<details class="sheet-fold">')
        assert "<summary>What it does and how to use it</summary>" in article
        assert article.rstrip().endswith("</details>")


def test_the_referral_step_shows_doterras_screen(shop):
    order = text(shop, f"{SLUG}/order-oils")
    step = re.search(r"<li>Referral:.*?</li>", order, re.S)[0]
    assert "7112080" in step and 'src="../../assets/images/blissbody/doterra-referral.png"' in step
    assert 'alt="doTERRA' in step


def test_a_step_picture_that_is_missing_stops_the_build():
    course = copy.deepcopy(COURSE)
    order = next(s for s in course["sheets"] if s["slug"] == "order-oils")
    steps = next(i for i in order["items"] if i.get("steps"))["steps"]
    next(s for s in steps if isinstance(s, dict))["image"] = "no-such.png"
    with pytest.raises(ContentError, match="no-such.png"):
        check_programs([course])


def test_the_enrol_step_shows_ninas_shop_menu(shop):
    order = text(shop, f"{SLUG}/order-oils")
    step = re.search(r"<li>In Nina&#39;s shop, click .*?</li>|<li>In Nina's shop, click .*?</li>", order, re.S)[0]
    assert "Einschreibung" in step and 'assets/images/blissbody/doterra-enrol.jpg"' in step


def test_the_country_step_shows_doterras_screen(shop):
    order = text(shop, f"{SLUG}/order-oils")
    step = re.search(r"<li>Choose your region.*?</li>", order, re.S)[0]
    assert "Weiter" in step and 'assets/images/blissbody/doterra-country.png"' in step


def test_the_kit_step_shows_doterras_screen(shop):
    order = text(shop, f"{SLUG}/order-oils")
    step = re.search(r"<li>Choose Kit:.*?</li>", order, re.S)[0]
    assert "150 PV" in step and 'assets/images/blissbody/doterra-kit.jpg"' in step


def test_the_account_step_shows_doterras_screen(shop):
    order = text(shop, f"{SLUG}/order-oils")
    step = re.search(r"<li>Account Setup:.*?</li>", order, re.S)[0]
    assert "Wholesale Customer" in step and 'assets/images/blissbody/doterra-account.png"' in step


def test_a_step_with_a_time_starts_the_video_there():
    from build import timed_step
    part = timed_step("Posture (2:12–2:25): interlace your fingers.")
    assert part == {"label": "Posture (2:12–2:25)", "start": 132, "rest": "interlace your fingers."}
    assert timed_step("Arriving (0:00): sit down.")["start"] == 0
    assert timed_step("Warm-up (33:05–34:00): rest.")["start"] == 33 * 60 + 5
    for plain in ("Breathe in (slowly): then out.", "Sit down.", "Rest (1:75): no."):
        assert timed_step(plain) is None, plain


def test_the_times_in_the_steps_are_buttons(built):
    page = (built / SLUG / "radiance-meditation" / "index.html").read_text()
    assert ('<button type="button" class="seek" data-seek="132" aria-label="Play the video from Posture (2:12–2:25)">'
            'Posture (2:12–2:25)</button>: interlace') in page
