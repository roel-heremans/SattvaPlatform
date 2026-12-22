"""The paid course "Blissbody". It is listed under "upcoming" in content.py, so it isn't on the published site
yet: see "Sell a course" in the README. The price is in payments/prices.json, for the page and the payment."""

ADS = ("YouTube may show an ad before or during the video. We can't check ads for flashing images. "
       "Look away or stop if that could affect you.")

from blissbody_sheets import SHEETS
from blissbody_steps import STEPS

START, RADIANCE, CALM, GRACE, EXTRAS = (
    "Start here", "Module 1: Radiance", "Module 2: Calm", "Module 3: Grace", "Extras")


def practice(slug, group, title, minutes, about=()):
    # The steps are drafts from Nina's subtitles until she has checked them (see "reviewed").
    return {"slug": slug, "group": group, "title": title, "minutes": minutes, "about": list(about),
            "steps": list(STEPS[slug])}


BLISSBODY = {
    "slug": "blissbody",
    "title": "Blissbody: Radiance, Calm & Grace",
    "eyebrow": "Kundalini yoga for women, with Nina",
    "intro": "Three modules of Kundalini yoga to follow at home, in your own time. Each one brings a kriya, "
             "which is a set series of exercises, together with a meditation and a mantra.",
    "language_note": "Nina teaches in German. The videos have English subtitles.",
    "includes": [
        "17 videos, more than 4 hours in total",
        "Three modules, each with an introduction, a kriya and a meditation",
        "Warm-ups of 7 and 34 minutes, and four extra practices",
        "Pay once and keep your access, with no subscription",
    ],
    "price": "blissbody",  # its entry in payments/prices.json
    "video_shape": "wide",
    # The look of Nina's own course page: her colours and font, a picture for every video and her artwork for
    # the modules. The pictures are in assets/images/blissbody/, named after the session slugs.
    "look": "blissbody",
    "sheets": SHEETS,  # Nina's mantra and oil sheets, each on a page of its own
    "banners": {RADIANCE: "banner-radiance.jpg", CALM: "banner-calm.jpg", GRACE: "banner-grace.jpg"},
    "nav": [  # its own menu, so that its pages don't send people to the epilepsy program
        {"label": "Course", "page": "blissbody"},
        {"label": "Mantras", "page": "blissbody/mantras"},
        {"label": "Oils", "page": "blissbody/oils"},
        {"label": "Safety", "page": "blissbody/safety"},
        {"label": "Privacy", "page": "privacy"},
    ],
    "reviewed": False,  # True once Nina has checked the texts, the subtitles and the safety page
    "draft_notice": "Draft. Nina is still checking this course. Please don't practise from this page yet.",
    "safety": {
        "intro": "Please read this before your first practice, also if you have done yoga for years.",
        "points": [
            "Talk to your doctor first if you are pregnant or have recently given birth, or if you have high blood "
            "pressure, a heart condition, breathing problems, a recent operation or any other health concern.",
            "Leave out the fast breathing (Breath of Fire) and the strong belly exercises, such as Sat Kriya, "
            "while you are pregnant.",
            "Warm up first, and practise on an empty stomach.",
            "The essential oils are strong. Dilute them, keep them away from your eyes and from children, and "
            "ask your doctor first if you are pregnant or breastfeeding, or before you take any by mouth.",
            "Go at your own pace. Rest, shorten an exercise or leave it out whenever you like.",
            "Stop if you feel dizzy, faint, short of breath or unwell, or if something hurts. Breathe normally and "
            "rest. In an emergency call 112 in the EU, or your local emergency number.",
            ADS,
            "This is general guidance, not medical advice, and may not suit everyone.",
        ],
        "short": [
            "Talk to your doctor first if you are pregnant or have a health concern.",
            "Stop if you feel dizzy, faint, short of breath or unwell, or if something hurts.",
            ADS,
        ],
    },
    "sessions": [
        practice("bandhas", START, "Bandhas: the body locks", 5),
        practice("breath-of-fire", START, "Breath of Fire", 2),
        practice("warm-up-short", START, "Short warm-up", 7),
        practice("warm-up-long", START, "Long warm-up", 34),
        practice("radiance-intro", RADIANCE, "Welcome to Radiance", 2),
        practice("radiance-kriya", RADIANCE, "Kriya: The Glorious Seven", 33),
        practice("radiance-meditation", RADIANCE, "Meditation: your radiance as a woman", 15),
        practice("calm-intro", CALM, "Welcome to Calm", 2),
        practice("calm-kriya", CALM, "Kriya for a calm and open heart", 38),
        practice("calm-meditation", CALM, "Meditation: Sa Ta Na Ma", 15, [
            "The mantra: Sa is infinity, Ta is life, Na is death and change, and Ma is rebirth."]),
        practice("grace-intro", GRACE, "Welcome to Grace", 1),
        practice("grace-kriya", GRACE, "Kriya for letting go of stress", 49),
        practice("grace-meditation", GRACE, "Arc line meditation", 19),
        practice("trinity-breath", EXTRAS, "Trinity Breath", 4),
        practice("aura-strengthener", EXTRAS, "Aura Strengthener, with Breath of Fire", 4),
        practice("sat-kriya", EXTRAS, "Sat Kriya", 5),
        practice("subagh-kriya", EXTRAS, "Subagh Kriya: five exercises of 3 minutes", 26),
    ],
}

# Texts for buying, on the page of every paid program. Messages that depend on what happens are in
# assets/js/buy-logic.js.
BUY_TEXT = {
    "heading": "Get the course",
    "needs_js": "Buying needs JavaScript. Please switch it on in your browser and reload this page.",
    "loading": "One moment…",
    "unavailable": "Buying is not available yet. Please come back later, or write to us:",
    "once": "{}, paid once",
    "includes_heading": "What you get",
    "sign_in_text": "First create your login, or sign in. That is how your course stays yours.",
    "sign_in_button": "Sign in to buy",
    "finish_text": "Your account isn't finished yet.",
    "finish_button": "Finish your account",
    "confirm_text": "Please confirm your email address first. Your course will belong to this address:",
    "confirm_button": "Confirm my address",
    "soon": "You can't buy this course here yet. For questions, write to us:",
    "seller": "You buy from Nina Reiss, Caminho de Jangao 154, 9360-523 Ponta do Sol, Madeira, Portugal.",
    "account_text": "The course will belong to this address:",
    "consent": "Please open the course for me right after payment. I understand that I then lose my right to "
               "withdraw from the purchase within 14 days.",
    "pay_button": "Pay {} with PayPal",
    "pay_note": "Pressing this button loads PayPal. We never see your card or bank details.",
    "transfer": "Would you rather pay by bank transfer? Write to us:",
    "checking": "We are checking your payment. This can take half a minute. Please keep this page open…",
    "unsure_text": "We couldn't finish checking your payment. Please don't pay again.",
    "unsure_button": "Check my payment",
    "unsure_help": "If this keeps happening, write to us and we will sort it out:",
    "pending": "PayPal is still processing your payment. This can take a few days. Please don't pay again. "
               "Come back later and check again, or write to us:",
    "bought_text": "This course is yours. Enjoy it!",
    "start_button": "Start the course",
    "not_bought": "This video is part of a course that you can buy once and keep.",
    "not_bought_button": "See the course",
    "not_bought_help": "Did you already buy it? Then sign in with the address you used, or write to us:",
    "sign_in_to_watch": "This video is for people who have the course.",
}

# Added to the privacy page while a paid program is on the site.
PRIVACY = {
    "heading": "Buying a course", "paragraphs": [
        "When you buy a course, we store your email address, which course you bought, the date and the number of "
        "the PayPal order. That is how we know that the course is yours (Art. 6(1)(b) GDPR). If we give you access "
        "ourselves, we store the same without an order number.",
        "PayPal handles the payment, under its own privacy policy. PayPal's code is loaded only after you press the "
        "button to pay. We never see your card or bank details, but PayPal does tell the seller, Nina Reiss, "
        "your name, your address details and what you paid.",
        "A small service at Cloudflare checks with PayPal that you have paid. It receives your sign-in details and "
        "your IP address for that, and stores nothing itself. Cloudflare may process data outside the EU.",
        "If you delete your account, the note of your purchase stays, so that you can come back to your course. "
        "Write to us if you want it removed. We keep what the tax rules ask us to keep.",
    ],
}
