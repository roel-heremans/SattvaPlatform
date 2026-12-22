"""Nina's mantra and oil sheets for Blissbody, translated from her German PDFs on ninasuza.com.

Each module has a mantra and an oil, as on her own course page. The mantra booklet adds the two mantras that
are not tied to one module. "group" is the module the sheet belongs to, as in blissbody.py.

The oil texts and the doTERRA kits keep Nina's health promises: she asked for them in her review (decisions 10
and 12). The rest of the course makes none (decision 1, see the tests).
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
    "fold": "What it does and how to use it",
    # One booklet with the three oils: the German is Nina's own, the English is made from hers by
    # ~/Videos/Blissbody/tools/sheets-en/make_oil_sheets.py, with these texts.
    "downloads": {"en": "oils-en.pdf", "de": "oils.pdf"},
    "download_label": "All the oils",
    "intro": "Each module has an essential oil that Nina chose for it. Print this page if you like to have it "
             "on paper.",
    "note": "Essential oils are strong. Dilute them before they touch your skin, try a little on your arm first, "
            "and keep them away from your eyes and from children. If you are pregnant or breastfeeding, have a "
            "health condition or take medicine, ask your doctor before you use them, and before you take any by "
            "mouth.",
    "link": {"label": "How to order the oils", "page": "blissbody/order-oils"},
    "items": [
        {"id": "balance", "name": "Balance", "tagline": "Grounding", "group": RADIANCE, "sections": [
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
        {"id": "clary-sage", "name": "Clary Sage", "tagline": "Clarity and vision", "group": CALM, "sections": [
            ("What it does", [
                "This delicate oil supports a woman's intuition. It helps her trust what she perceives, and gives "
                "her the courage to see the truth. It is an excellent oil for the brow chakra, and encourages you "
                "to stay open to new ideas and new points of view. In times of confusion, inner darkness and "
                "hopelessness, it gives us women back our spiritual clarity, insight and imagination. It also "
                "helps to loosen creative blocks, so that we can use our creative powers.",
            ]),
            ("How to use it", [
                "Put 1 to 2 drops on your forehead or behind your ears.",
                "During your period, rub 1 to 3 drops on your lower belly, to help ease tension and cramps.",
                "In the evening, put 1 to 2 drops under your tongue, in a vegetable capsule or in your water, for "
                "a restful sleep.",
            ]),
        ]},
        {"id": "geranium", "name": "Geranium", "tagline": "Love and trust", "group": GRACE, "sections": [
            ("What it does", [
                "Geranium encourages emotional honesty, love and forgiveness. It leads you back to trust, "
                "especially when hard times in your life have taken it away. Geranium helps to heal a broken "
                "heart, and to work through pain, grief and anger that were held back. It is an emotional healer: "
                "it helps to open the feminine heart again, so that love can flow without conditions. A woman "
                "whose heart is open and creative radiates grace and beauty.",
            ]),
            ("How to use it", [
                "Put 1 to 2 drops, diluted, over your heart chakra.",
                "Add 1 drop to your face care. It helps against blemishes and evens out your skin.",
                "It is a wonderful, caring oil for a breast massage.",
                "During your period, rub 1 to 3 drops on your lower belly. It balances the hormones and releases "
                "tension.",
                "Diffuse a few drops in the room. It calms the nerves and relieves stress.",
                "Add 1 to 2 drops to your shampoo, for full and shiny hair.",
            ]),
        ]},
    ],
}

# From Nina's doTERRA page (ninasuza.com/doterra-de/, in German): why doTERRA, her three kits and her ordering
# steps. The prices are those on her page.
SHOP = "https://www.mydoterra.com/ninareiss/#/"
ON_GUARD = ("The protective blend. It can support the immune system very well, by fighting bacteria, viruses and "
            "fungi effectively. It strengthens your own defences and helps us set healthy boundaries. A blend of "
            "clove, eucalyptus, orange, cinnamon and rosemary.")
LAVENDER = ("A wonderfully calming oil. It encourages clear communication and calm, gives us inner peace and helps "
            "us let go of all tension, stress and fears. Especially lovely to prepare for a restful night's sleep. "
            "A valuable part of natural skin care for irritated skin, and a very suitable oil for children too.")
ORDER_OILS = {
    "slug": "order-oils",
    "title": "How to order the oils",
    "label": "Order",
    "intro": "Nina orders her oils from doTERRA, and you can order them through her. The oils are a gift to the "
             "course, not a part of it: you can follow every video without them.",
    "note": "Nina is a doTERRA Wellness Advocate. When you order with her ID, she earns a commission from "
            "doTERRA. Your order is between you and doTERRA: Sattva Platform has no part in it. What the oils do is "
            "Nina's own experience, not medical advice.",
    "items": [
        {"id": "why", "name": "Why doTERRA", "paragraphs": [
            "Nina and her family love doTERRA's oils. She finds them especially pure and of high quality, and uses "
            "them every day at home.",
            "The company's ethical vision and mission inspired her to become a doTERRA Wellness Advocate, and to "
            "start her own team of people who bring essential oils into the homes and lives of many families.",
        ]},
        {"id": "aromatouch-kit", "name": "AromaTouch Diffused Kit",
         "tagline": "8 oils of 5 ml, a diffuser, a carrier oil and a booklet",
         "paragraphs": ["Wholesale price: €155."], "sections": [
            ("AromaTouch", ["A clean, fresh and lightly minty scent that encourages relaxation. Lovely for a "
                            "soothing massage of the neck, shoulders and hands."]),
            ("Wild Orange", ["This mood maker brings optimism. Delicious in water, or to flavour sauces and dips. "
                             "It strengthens the immune system and puts a spring in your day."]),
            ("Peppermint", ["Brings freshness, wakes you up, clears the mind, and cools wonderfully in summer."]),
            ("Balance", ["Stand firmly rooted, like a tree! Great for grounding yourself and feeling centred. It is "
                         "slightly bluish: put it on the soles of your feet first thing in the morning, for a "
                         "harmonious start to the day."]),
            ("Lavender", [LAVENDER]),
            ("Tea Tree", ["An all-rounder. Especially effective for setting healthy boundaries and letting go of "
                          "old, unwanted habits."]),
            ("On Guard", ["A blend that strengthens the immune system, and belongs in every home medicine "
                          "cabinet. " + ON_GUARD]),
            ("Deep Blue", ["A pain-relieving blend for joints and muscles."]),
        ]},
        {"id": "home-essentials-kit", "name": "Home Essentials Kit",
         "tagline": "The top 10 essential oils: 10 oils of 15 ml, a diffuser and a booklet",
         "paragraphs": ["Wholesale price: €290."], "sections": [
            ("Lemon", ["Brings focus and mental clarity. Wonderfully refreshing with 1 to 2 drops in water in the "
                       "morning, which can support your metabolism and immune system. Its fresh citrus scent lifts "
                       "the mood and is known as an effective mood booster. It is also especially good as a "
                       "natural, low-tox household cleaner."]),
            ("Frankincense", ["The king of oils, a very precious and spiritual oil. Excellent for yoga and "
                              "meditation, because it calms the nervous system and activates the higher glands. It "
                              "opens us to the light and the truth of the soul. It can regenerate cells, so it is "
                              "also very good for anti-ageing skin care."]),
            ("On Guard", [ON_GUARD]),
            ("Lavender", [LAVENDER]),
            ("Deep Blue", ["The pain-relieving blend. The perfect oil for a massage after yoga, a workout or simply "
                           "a long day. It relaxes sore muscles and joints, and is very soothing and "
                           "pain-relieving."]),
            ("Tea Tree", ["Tea tree oil is an all-rounder! It cleanses, so it is mainly used for skin care, to "
                          "disinfect and to clean. Energetically, it helps to set healthy boundaries and to let go "
                          "of old, unwanted habits."]),
            ("ZenGest", ["A soothing blend that helps digestion. It strengthens the stomach and gut, and helps with "
                         "digestive complaints, feeling unwell, nausea, and a loss of appetite for food or for "
                         "life. With anise, ginger, fennel, tarragon, peppermint and coriander."]),
            ("Peppermint", ["Nina's personal favourite! Its high menthol content wakes you up, clears the mind and "
                            "is very refreshing. When your mind is tired, rub 1 to 2 drops between your palms and "
                            "breathe them in. It cools wonderfully in summer."]),
            ("Oregano", ["A so-called “hot” essential oil: very powerful, and good for many things, from massage "
                         "to seasoning food. Always dilute it with a carrier oil on your skin, or it can irritate "
                         "the skin."]),
            ("Air", ["The blend for clear, open breathing. It frees the airways wonderfully when you have a cold. "
                     "A unique blend of cardamom, tea tree, lemon, laurel leaf, ravintsara, eucalyptus and "
                     "peppermint. Put it on your chest, your back and the soles of your feet, to calm the airways. "
                     "Also ideal before your yoga practice, or right before pranayama, to open the lungs."]),
        ]},
        {"id": "intro-kit", "name": "Intro Kit", "tagline": "Lavender, Peppermint and Lemon: 3 oils of 5 ml",
         "paragraphs": [
             "The small Intro Kit comes in an elegant box, with 5 ml of each oil to get to know them. It is ideal "
             "if you are new to essential oils, or as a gift.",
             "Using essential oils is simple, but at first the choice of oils and how to use them can be a little "
             "confusing. To start your journey of discovery, this small starter set is simply beautiful. It is also "
             "very popular with people who have allergies, and in the hay fever season.",
             "To get doTERRA's products at the wholesale price from the start, Nina recommends paying the yearly fee "
             "of €23 plus VAT, and then putting this set in your cart.",
             "Wholesale price: €30.",
         ]},
        {"id": "more", "name": "All the kits", "links": [
            {"label": "All of doTERRA's enrollment kits (PDF, in German)",
             "href": "https://media.doterra.com/de/de/flyers/enrolment-kits.pdf"},
            {"label": "doTERRA's catalogue (PDF, in German)",
             "href": "https://media.doterra.com/eu/de/brochures/product-guide.pdf"},
        ]},
        {"id": "steps", "name": "Step by step", "link": {"label": "Open Nina's doTERRA shop", "href": SHOP},
         "paragraphs": [
             "Register as a wholesale customer. For a year, you then get 25% off every doTERRA product, with no "
             "obligation and no minimum order.",
         ],
         "steps": [
             "Open Nina's doTERRA shop, with the button above.",
             {"text": "In Nina's shop, click “Einschreibung” (enrol), at the right of the menu.",
              "image": "doterra-enrol.jpg",
              "alt": "Nina's doTERRA shop: the menu with Shop, Registrieren & Sparen, Ätherische Öle für "
                     "Anfänger and Einschreibung, with Einschreibung circled, and Nina's photo below it."},
             {"text": "Choose your region, the country the oils go to, and your language (“Was ist Ihre "
                      "bevorzugte Sprache?”), then click Weiter (next).",
              "image": "doterra-country.png",
              "alt": "doTERRA's screen with three menus: Region (Europe), Choose Country and Eine Sprache wählen, "
                     "and the Weiter button below."},
             {"text": "Choose Kit: click Select next to a kit, or click Select Products to choose single oils. "
                      "The oils of this course are Balance, Clary Sage and Geranium. With single products, the "
                      "membership fee is waived when your order reaches 150 PV. The shop shows the current prices "
                      "for your country, which can differ from the prices above. Then click Next.",
              "image": "doterra-kit.jpg",
              "alt": "doTERRA's Choose Kit screen: Free membership with a Select Products button, then three kits "
                     "with their wholesale prices and Select buttons, and the Order Summary with a Next button."},
             {"text": "Account Setup: fill in your name, your mobile number, your email address and a password "
                      "(8 to 15 characters, with a capital letter, a small letter and a number). Check that it says "
                      "you are signing up as a Wholesale Customer. Tick that you are over 18 and that you agree to "
                      "the terms, then click Next.",
              "image": "doterra-account.png",
              "alt": "doTERRA's Account Setup screen: fields for first name, last name, mobile, email address and "
                     "password, the line You are signing up as a Wholesale Customer, two tick boxes and a Next "
                     "button."},
             {"text": "Referral: under “Find your Wellness Advocate”, enter Nina's ID, 7112080. Nina Suza Reiss "
                      "appears: click Select, then Next Step.",
              "image": "doterra-referral.png",
              "alt": "doTERRA's Referral screen: 7112080 in the search field, one result, Nina Suza Reiss, with "
                     "a Select button, and the Next Step button below."},
             "Shipping: enter where the oils should go.",
             "Final Check, then Payment. With a credit card the oils reach you fastest.",
             "doTERRA sends you an email to confirm your order. You now have your own doTERRA account, and can "
             "order with it from then on.",
         ]},
    ],
}

SHEETS = [MANTRAS, OILS, ORDER_OILS]
