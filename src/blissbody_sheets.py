"""Nina's mantra and oil sheets for Blissbody, translated from her German PDFs on ninasuza.com.

Each module has a mantra and an oil, as on her own course page. The mantra booklet adds the two mantras that
are not tied to one module. "group" is the module the sheet belongs to, as in blissbody.py.

Left out or changed from Nina's German, until she agrees (the course makes no health claims, see the tests):
taking Clary Sage under the tongue or in water for sleep, and the promises about cramps, hormones, skin, nerves
and stress, and a "broken heart" that Geranium heals.
"""
RADIANCE, CALM, GRACE = "Module 1: Radiance", "Module 2: Calm", "Module 3: Grace"

MANTRAS = {
    "slug": "mantras",
    "title": "Mantras",
    "label": "Mantra",  # before the mantra's name, in the links on the course page
    "fold": "The words and what they mean",  # each mantra's words are folded away under this, until opened
    # Nina's own sheets in assets/downloads/blissbody/: her whole booklet, and one per mantra. The German ones
    # are hers; the English ones are made from them by ~/Videos/Blissbody/tools/sheets-en/make_sheets.py.
    "downloads": {"en": "mantras-en.pdf", "de": "mantras.pdf"},
    "download_label": "All the mantras",
    "item_download_label": "The {} sheet",
    "intro": "The mantras of the course, with what their words mean. Open a mantra to read its words, or "
             "download Nina's sheets to have them on paper while you practise.",
    "items": [
        {"id": "ajai-alai", "downloads": {"en": "ajai-alai-en.pdf", "de": "ajai-alai.pdf"}, "name": "Ajai Alai", "group": RADIANCE, "pairs": [
            ("Ajai Alai", "invincible, indestructible"),
            ("Abhai Abai", "fearless, constant"),
            ("Abhoo Ajoo", "formless, unborn"),
            ("Anaas Akaas", "imperishable"),
            ("Aganj Abhanj", "unbroken, impenetrable"),
            ("Alakh Abhakh", "unseen, unaffected"),
            ("Akaal Dy-aal", "deathless, grateful"),
            ("Alaykh Abhaykh", "indescribable, authentic"),
            ("Anaam Akaam", "nameless, desireless"),
            ("Agaah Ataah", "unfathomable, incorruptible"),
            ("Anaathae Pramaathae", "unruled, destroyer"),
            ("Ajonee Amonee", "beyond birth, beyond silence"),
            ("Na Raagay Na Rangay", "beyond love, beyond colour"),
            ("Na Roopay Na Raykhay", "beyond form"),
            ("Akarmang Abharmang", "beyond karma, beyond doubt"),
            ("Aganjae Alaykhae", "unconquerable, indescribable"),
        ]},
        {"id": "sa-ta-na-ma", "downloads": {"en": "sa-ta-na-ma-en.pdf", "de": "sa-ta-na-ma.pdf"}, "name": "Sa Ta Na Ma", "group": CALM, "pairs": [
            ("Sa", "infinity, the cosmos"),
            ("Ta", "life, existence"),
            ("Na", "death, change, transformation"),
            ("Ma", "rebirth"),
        ]},
        {"id": "har", "downloads": {"en": "har-en.pdf", "de": "har.pdf"}, "name": "Har", "group": GRACE, "paragraphs": [
            "Har stands for the creative, divine side of life.",
            "Chanting Har stirs the fire energy at your navel. It cleanses and clears, and it makes the life "
            "energy that you need for change. Enthusiasm and the drive to act come with it.",
        ]},
        {"id": "ra-ma-da-sa", "downloads": {"en": "ra-ma-da-sa-en.pdf", "de": "ra-ma-da-sa.pdf"}, "name": "Ra Ma Da Sa", "pairs": [
            ("Ra", "the sun, shining brightly"),
            ("Ma", "the moon, receptive and nourishing"),
            ("Da", "the earth, safe and stable"),
            ("Sa", "infinity, the cosmos"),
            ("Sa Se So Hung", "I am the total manifestation of “I am You”"),
        ]},
        {"id": "ong-namo", "downloads": {"en": "ong-namo-en.pdf", "de": "ong-namo.pdf"}, "name": "Ong Namo Guru Dev Namo", "pairs": [
            ("Ong Namo", "I call on my higher consciousness."),
            ("Guru Dev Namo", "I bow to my inner teacher, who leads me from darkness into light."),
        ], "paragraphs": [
            "This is the Adi Mantra. It is chanted at the start of a Kundalini yoga class, to make a space full of "
            "light and to connect with the Golden Chain of Kundalini yoga teachers.",
        ]},
    ],
}

OILS = {
    "slug": "oils",
    "title": "Essential oils",
    "label": "Oil",
    # The German ones are Nina's own, with the health promises that the English texts leave out (see above). The
    # English ones are made from hers by ~/Videos/Blissbody/tools/sheets-en/make_oil_sheets.py, with these texts.
    "downloads": {"en": "oils-en.pdf", "de": "oils.pdf"},
    "download_label": "All the oils",
    "item_download_label": "The {} sheet",
    "intro": "Each module has an essential oil that Nina chose for it. Print this page if you like to have it "
             "on paper.",
    "note": "Essential oils are strong. Dilute them before they touch your skin, try a little on your arm first, "
            "and keep them away from your eyes and from children. If you are pregnant or breastfeeding, have a "
            "health condition or take medicine, ask your doctor before you use them. Don't swallow them.",
    "link": {"label": "How to order the oils", "page": "blissbody/order-oils"},
    "items": [
        {"id": "balance", "downloads": {"en": "balance-en.pdf", "de": "balance.pdf"}, "name": "Balance", "tagline": "Grounding", "group": RADIANCE, "sections": [
            ("What it does", [
                "This grounding blend is mostly made from trees and roots. It gives you connection and inner "
                "stability. When you feel scattered, unsteady or cut off from your power as a woman, it can help "
                "you live consciously in the here and now. Grounded, steady and focused, you turn your visions "
                "and plans into reality. Your radiance and your success as a woman grow when you meet the "
                "challenges of life with inner strength and dignity.",
            ]),
            ("How to use it", [
                "Put 1 to 3 drops on the base of your spine or on the soles of your feet, first thing in the "
                "morning. It is also lovely on your heart chakra.",
                "Diffuse it in the room while you meditate or do yoga.",
                "Add a few drops with Epsom salt to a relaxing bath in the evening.",
            ]),
            ("What is in it", [
                "Pine, ho wood, frankincense, blue tansy, blue chamomile and osmanthus.",
            ]),
        ]},
        {"id": "clary-sage", "downloads": {"en": "clary-sage-en.pdf", "de": "clary-sage.pdf"}, "name": "Clary Sage", "tagline": "Clarity and vision", "group": CALM, "sections": [
            ("What it does", [
                "This delicate oil supports a woman's intuition. It helps her trust what she perceives, and gives "
                "her the courage to see the truth. It is an excellent oil for the brow chakra, and encourages you "
                "to stay open to new ideas and new points of view. In times of confusion, inner darkness and "
                "hopelessness, it gives us women back our spiritual clarity, insight and imagination. It also "
                "helps to loosen creative blocks, so that we can use our creative powers.",
            ]),
            ("How to use it", [
                "Put 1 to 2 drops on your forehead or behind your ears.",
                "During your period, rub 1 to 3 drops, diluted, on your lower belly.",
            ]),
        ]},
        {"id": "geranium", "downloads": {"en": "geranium-en.pdf", "de": "geranium.pdf"}, "name": "Geranium", "tagline": "Love and trust", "group": GRACE, "sections": [
            ("What it does", [
                "Geranium encourages emotional honesty, love and forgiveness. It leads you back to trust, "
                "especially when hard times in your life have taken it away. It supports you while you work "
                "through pain, grief and anger that were held back, and helps to open the feminine heart again, "
                "so that love can flow without conditions. A woman whose heart is open and creative radiates "
                "grace and beauty.",
            ]),
            ("How to use it", [
                "Put 1 to 2 drops, diluted, over your heart chakra.",
                "Add 1 drop to your face care.",
                "It is a wonderful, caring oil for a breast massage.",
                "During your period, rub 1 to 3 drops, diluted, on your lower belly.",
                "Diffuse a few drops in the room, for a calm atmosphere.",
                "Add 1 to 2 drops to your shampoo, for full and shiny hair.",
            ]),
        ]},
    ],
}

# From the ordering steps on Nina's doTERRA page (ninasuza.com/doterra-de/, in German). Her page also describes
# doTERRA's kits, with health promises; those are left out here, as on the rest of the course.
SHOP = "https://www.mydoterra.com/ninareiss/#/"
ORDER_OILS = {
    "slug": "order-oils",
    "title": "How to order the oils",
    "label": "Order",
    "intro": "Nina orders her oils from doTERRA, and you can order them through her. The oils are a gift to the "
             "course, not a part of it: you can follow every video without them.",
    "note": "Nina is a doTERRA Wellness Advocate. When you order with her ID, she earns a commission from "
            "doTERRA. Your order is between you and doTERRA: Sattva Platform has no part in it.",
    "items": [
        {"id": "why", "name": "Why doTERRA", "paragraphs": [
            "Nina and her family love doTERRA's oils. She finds them especially pure and of high quality, and uses "
            "them every day at home.",
            "The company's ethical vision and mission inspired her to become a doTERRA Wellness Advocate, and to "
            "start her own team of people who bring essential oils into the homes and lives of many families.",
        ]},
        {"id": "steps", "name": "Step by step", "link": {"label": "Open Nina's doTERRA shop", "href": SHOP},
         "paragraphs": [
             "Register as a wholesale customer. For a year, you then get 25% off every doTERRA product, with no "
             "obligation and no minimum order.",
         ],
         "steps": [
             "Open Nina's doTERRA shop, with the button above.",
             "Choose to register and save (on the German site the button says “Registrieren & Sparen”).",
             "Choose your language and the country the oils go to.",
             "Choose wholesale customer (“Vorteilskunde” in German), for 25% off every product.",
             "Fill in your details. If the fields Enroller ID and Sponsor ID aren't filled in already, enter "
             "Nina's ID: 7112080.",
             "Choose a kit, or the oils you would like. The oils of this course are Balance, Clary Sage and "
             "Geranium. On your first order you can choose a starter set (an enrollment kit) or single products. "
             "With an enrollment kit there is no enrollment fee. For single products, first put the welcome pack "
             "(the doTERRA Essentials booklet with the enrollment fee) in your cart, then search for the products "
             "by name.",
             "Choose how you want to pay. With a credit card the oils reach you fastest. First click to send your "
             "order, then fill in your card details.",
             "When your order is done, doTERRA sends you an email to confirm it. You now have your own doTERRA "
             "account, and can order with it from then on.",
         ]},
    ],
}

SHEETS = [MANTRAS, OILS, ORDER_OILS]
