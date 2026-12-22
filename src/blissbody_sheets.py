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
    # Nina's own sheets in assets/downloads/blissbody/: her whole booklet, and one per mantra. The German ones
    # are hers; the English ones are made from them by ~/Videos/Blissbody/tools/sheets-en/make_sheets.py.
    "downloads": {"en": "mantras-en.pdf", "de": "mantras.pdf"},
    "download_label": "All the mantras",
    "item_download_label": "The {} sheet",
    "intro": "The mantras of the course, with what their words mean. Print this page if you like to have them "
             "on paper while you practise.",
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
    # English only: Nina's German oil sheets promise health effects that this course leaves out (see above). The
    # English ones are made from hers by ~/Videos/Blissbody/tools/sheets-en/make_oil_sheets.py, with these texts.
    "downloads": {"en": "oils-en.pdf"},
    "download_label": "All the oils",
    "item_download_label": "The {} sheet",
    "intro": "Each module has an essential oil that Nina chose for it. Print this page if you like to have it "
             "on paper.",
    "note": "Essential oils are strong. Dilute them before they touch your skin, try a little on your arm first, "
            "and keep them away from your eyes and from children. If you are pregnant or breastfeeding, have a "
            "health condition or take medicine, ask your doctor before you use them. Don't swallow them.",
    "link": {"label": "How to order the oils, on Nina's website (in German)",
             "href": "https://ninasuza.com/doterra-de/#%C3%B6lebestellen"},
    "items": [
        {"id": "balance", "downloads": {"en": "balance-en.pdf"}, "name": "Balance", "tagline": "Grounding", "group": RADIANCE, "sections": [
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
        {"id": "clary-sage", "downloads": {"en": "clary-sage-en.pdf"}, "name": "Clary Sage", "tagline": "Clarity and vision", "group": CALM, "sections": [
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
        {"id": "geranium", "downloads": {"en": "geranium-en.pdf"}, "name": "Geranium", "tagline": "Love and trust", "group": GRACE, "sections": [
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

SHEETS = [MANTRAS, OILS]
