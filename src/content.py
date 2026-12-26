"""All site text and settings. A program and its sessions are listed in "programs"; the program,
safety and session pages are generated from it, so a new program needs no template change."""
from blissbody import BLISSBODY, BUY_TEXT, PRIVACY
from breathe import BREATHE

DRAFT_NOTICE = "Draft, not yet medically reviewed. Please don't practise from this page yet."

# Where the emergency guidance below comes from.
EMERGENCY_SOURCE = {
    "label": "Epilepsy Action: tonic-clonic seizures and first aid",
    "href": "https://www.epilepsy.org.uk/info/seizures/tonic-clonic",
}

# Our own sentence, for both lists of our own points below. Never put it with the emergency guidance,
# which comes from Epilepsy Action.
ADS_NOTE = ("YouTube may show an ad before or during the video. We can't check ads for flashing images. "
            "Look away or stop if that could affect you.")

SAFETY = {
    "intro": "This page is for anyone who wants to practise with us. Please read it before your first session.",
    "points": [
        "Talk to your doctor before you start. Keep taking your medication as prescribed.",
        "Don't practise alone. Have someone nearby who knows what to do during a seizure.",
        "Clear the space around you. Use a chair if getting to the floor is difficult.",
        "No fast or forceful breathing and no long holds. Shorten the counts or skip the hold whenever you like.",
        "Stop if you feel dizzy, short of breath, or notice any of your usual warning signs.",
        ADS_NOTE,
        "This is general guidance, not medical advice, and may not suit everyone.",
    ],
    # Shown beside every video, with a link to the full page.
    "short": [
        "Talk to your doctor first, and keep taking your medication as prescribed.",
        "Don't practise alone. Have someone nearby who knows what to do during a seizure.",
        "Stop if you feel dizzy, short of breath, or notice any of your usual warning signs.",
        ADS_NOTE,
        "This is general guidance, not medical advice, and may not suit everyone.",
    ],
    "emergency_heading": "When to call emergency services",
    "emergency_intro": "This guidance is for tonic-clonic (convulsive) seizures. It comes from the "
                       "epilepsy organisation named below. Call 112 in the EU, or your local emergency "
                       "number, if any of these is true:",
    "emergency_calls": [
        "It is their first seizure.",
        "The seizure lasts for more than five minutes.",
        "They have one seizure after another without regaining consciousness in between.",
        "They are seriously injured during the seizure.",
        "They have trouble breathing after the seizure has stopped.",
        "They have had three or more seizures in the past 24 hours.",
    ],
    "firstaid_heading": "While a convulsive seizure is happening",
    "firstaid": [
        "Stay calm. Note when the seizure starts, and time how long it lasts. This matters for the five-minute rule above.",
        "Protect them from injury by moving harmful objects away, and cushion their head.",
        "Look for an epilepsy identity card or identity jewellery.",
        "Don't hold them down, don't put anything in their mouth, and don't try to bring them round. Don't move them unless they are in danger.",
        "Once the jerking has stopped, gently place them in the recovery position. This helps their breathing.",
        "Don't give them anything to eat or drink until they are fully recovered.",
        "Stay with them, and be calm and reassuring, until they have fully recovered.",
    ],
    "emergency_source_note": "The full steps, including how to place someone in the recovery position, are on this page:",
    "our_note": "Our own note, not from that page: if someone has an emergency plan from their doctor, "
                "follow that plan. Other kinds of seizure need different first aid.",
}

CONTENT = {
    "site_name": "Sattva Platform",
    "base_url": "https://roel-heremans.github.io/SattvaPlatform/",
    # While true, every page carries "noindex, nofollow".
    "private": True,
    # Shown on program pages, beside the sign-in button of a session and above the form for a new account.
    # Change it when you open a program to everyone; "" shows nothing.
    "invitation_note": "",
    "contact_email": "info@sattva-reset.com",
    "meta_description": "Yoga videos to follow at home, by Roel and Nina of Sattva Reset.",
    # Pages: id, slug ("" is the home page; otherwise lowercase letters, digits, hyphens),
    # template and title. A page is linkable from nav and footer_links by its id.
    # "noindex": True keeps a page out of search engines even when "private" is false.
    "pages": [
        {"id": "home", "slug": "", "template": "home.html.j2", "title": "Yoga at home"},
        {"id": "privacy", "slug": "privacy", "template": "privacy.html.j2", "title": "Privacy"},
        {"id": "sign-in", "slug": "sign-in", "template": "sign-in.html.j2", "title": "Sign in"},
        {"id": "account", "slug": "account", "template": "account.html.j2", "title": "Your account"},
        {"id": "admin", "slug": "admin", "template": "admin.html.j2", "title": "Admin", "noindex": True},
        {"id": "breathe", "slug": "breathe", "template": "breathe.html.j2", "title": "Breathe", "css": "breathe",
         "description": "Guided breathing with the handpan: 4-7-8 and the 7 Candle Breath. Free, no account needed."},
    ],
    # The Breathe page: its practices and words (src/breathe.py).
    "breathe": BREATHE,
    # Header and footer links: {"label": ..., "page": <page id>} or {"label": ..., "href": <url>}.
    # The site's menu, on the home page and the shared pages: one link per program. A program's own pages
    # use its "nav".
    "nav": [
        {"label": "Epilepsy", "page": "yoga-pranayama-epilepsy"},
        {"label": "Blissbody", "page": "blissbody"},
        {"label": "Privacy", "page": "privacy"},
    ],
    "footer_links": [
        {"label": "Epilepsy", "page": "yoga-pranayama-epilepsy"},
        {"label": "Blissbody", "page": "blissbody"},
        {"label": "Breathe", "page": "breathe"},
        {"label": "Privacy", "page": "privacy"},
        {"label": "sattva-reset.com", "href": "https://sattva-reset.com"},
    ],
    # Sign-in and account pages. Messages that depend on what happens are in assets/js/.
    "account_text": {
        "sign_in_link": "Sign in",
        "account_link": "Account",
        "needs_js": "Signing in needs JavaScript. Please switch it on in your browser and reload this page.",
        "loading": "One moment…",
        "unavailable": "Signing in is not available yet. Please come back later, or write to us:",
        "retry": "Try again",
        "email": "Email address",
        "password": "Password",
        "name": "Your name",
        "sign_in_heading": "Sign in",
        "sign_in_button": "Sign in",
        "forgot": "I forgot my password",
        "or": "Or use your Google account, without a separate password:",
        "google_button": "Continue with Google",
        "new_here": "New here?",
        "create_link": "Create an account",
        "create_heading": "Create your account",
        "new_password": "Choose a password",
        "password_hint": "At least 8 characters.",
        "create_button": "Create account",
        "back_to_sign_in": "Back to sign in",
        "reset_heading": "Choose a new password",
        "reset_text": "Enter your email address and we will send you a link to choose a new password.",
        "reset_button": "Send me the link",
        "confirm_heading": "Confirm your email address",
        "confirm_text": "One more step. We need to know that this address is yours:",
        "confirm_next": "Open the email from us, press the link in it, then come back here and press the button below.",
        "confirm_warning": "If you didn't create this account, please don't confirm it.",
        "confirmed_button": "I've confirmed",
        "resend_button": "Send the email again",
        "signed_in_as": "You are signed in as",
        "finish_heading": "Finish your account",
        "finish_button": "Save and continue",
        # If you change this sentence, also change WORDING_VERSION in assets/js/account-logic.js.
        "permission": "You may email me about new sessions and programs.",
        "permission_note": "This is up to you. You can change it at any time on your account page.",
        "privacy_link": "How we use your details",
        "other_account_text": "Not the right address?",
        "other_account_button": "Use another account",
        "save_button": "Save changes",
        "unfinished_text": "Your account isn't finished yet.",
        "sign_out_button": "Sign out",
        "admin_link": "Admin page",
        "delete_link": "Delete my account",
        "delete_heading": "Delete your account",
        "delete_text": "This removes your name, your email address, your contact permission and your "
                       "sign-in account. It can't be undone.",
        "delete_invite_text": "If you are on our invite list, your address stays there until we remove it. "
                              "To have it removed, write to us:",
        "delete_password": "Enter your password to confirm",
        "delete_google": "We will ask you to sign in with Google once more.",
        "delete_button": "Delete my account now",
        "write_to_us": "Our email address:",
        "keep_link": "Keep my account",
        "signed_out_heading": "You are signed out",
        "signed_out_text": "See you next time.",
        "deleted_heading": "Your account is deleted",
        "deleted_text": "Your details and your sign-in account have been removed.",
        "home_button": "Go to the home page",
    },
    # Admin page, which also uses some of "account_text". Messages that depend on what happens are in
    # assets/js/.
    "admin_text": {
        "sign_in_text": "Please sign in with your administrator account.",
        "not_admin": "This page is for administrators.",
        "not_admin_hint": "If you are one, use the account that was set up for this, and make sure that "
                          "its email address is confirmed.",
        "invites_heading": "Invites",
        "invites_text": "People on this list can watch every program, except courses that are for sale. Adding someone doesn't send them an email, "
                        "so please write to them yourself. They need to sign in with the address you add here.",
        "invites_unreviewed": "Until every program is medically reviewed, please invite only testers and reviewers.",
        "invites_label": "Email addresses to invite",
        "invites_hint": "One or several, with commas, spaces or new lines between them.",
        "invites_button": "Add to the invite list",
        "invited_heading": "On the invite list",
        "members_heading": "Members",
        "members_text": "People who finished their account. Only write to those who gave permission.",
        "copy_button": "Copy the addresses with permission",
        "copy_label": "Addresses with permission",
        "buyers_heading": "Course buyers",
        "buyers_text": "People who pay with PayPal appear here by themselves. Give access yourself to someone who "
                       "paid in another way, or who bought the course before. No email is sent, so please write to "
                       "them. They need to sign in with the address you enter here.",
        "buyers_email": "Email address",
        "buyers_program": "Course",
        "buyers_button": "Give access",
        "buyers_list_heading": "Has access",
        "videos_heading": "Videos",
        "videos_text": "Upload each video to YouTube as unlisted, then paste its link here.",
        "video_label": "YouTube link",
        "video_button": "Save link",
        "video_open": "Open it on YouTube",
        "video_remove": "Remove link",
        "access_heading": "Who can watch",
        "open_button": "Open to everyone",
        "invite_button": "Go back to invite only",
    },
    "draft_notice": DRAFT_NOTICE,
    "emergency_source": EMERGENCY_SOURCE,
    "safety_labels": {
        "reminder": "Practising safely",
        "full_page": "Read the full safety page",
    },
    "buy_text": BUY_TEXT,
    "privacy_buying": PRIVACY,
    # Programs that aren't on the published site yet. `UPCOMING=1 ./build-output.sh` shows them on your own
    # computer. To publish one, move it to "programs".
    "upcoming": [],
    # Programs: slug, title, intro, reviewed (Roel switches it on after the medical review),
    # safety, sessions. Each session: slug, title, minutes, day, needs, steps.
    # What else a program and a session may have is in PROGRAM_EXTRAS and SESSION_EXTRAS in build.py.
    "programs": [
        {
            "slug": "yoga-pranayama-epilepsy",
            "title": "Yoga and pranayama for people with epilepsy",
            "nav": [
                {"label": "Program", "page": "yoga-pranayama-epilepsy"},
                {"label": "Safety", "page": "yoga-pranayama-epilepsy/safety"},
                {"label": "Privacy", "page": "privacy"},
            ],
            "intro": "A short series of gentle yoga and breathing practices to follow at home, "
                     "at your own pace, made with people with epilepsy in mind. Each session has "
                     "clear steps and plenty of time.",
            "reviewed": True,
            "safety": SAFETY,
            "sessions": [
                {
                    "slug": "session-1",
                    "title": "Warming the spine and calm breathing",
                    "minutes": 15,
                    "day": None,
                    "needs": [
                        "A quiet space with room around you",
                        "A chair, if the floor is hard to get to",
                        "A cushion or folded blanket",
                        "Someone nearby who knows what to do during a seizure",
                    ],
                    "steps": [
                        "Sufi circles: sit comfortably and make slow circles with your upper body to warm "
                        "the spine. Make the circles smaller, or sit on a chair, if that feels better.",
                        "Head turns: slowly turn your head to the left, back to the centre, then to the right, "
                        "to soften the neck. Go only as far as is comfortable.",
                        "Cat-cow: on hands and knees, or seated on a chair with your hands on your knees, "
                        "gently round and then arch your back with your breath. Move slowly.",
                        "Child's pose: rest forward over your knees, with a cushion under you if you like. "
                        "Skip it, or stay seated, if it is uncomfortable.",
                        "Nostril breathing, first round, about 1½ minutes: breathe in through the left nostril "
                        "for 4 seconds, hold for 2 seconds, and breathe out through the right nostril for "
                        "8 seconds. Keep the breath soft. Shorten the counts, or skip the hold, whenever you like.",
                        "Rest for a moment and breathe normally.",
                        "Nostril breathing, second round, about 2 minutes: the other way round. Breathe in through "
                        "the right nostril for 4 seconds, hold for 2 seconds, and breathe out through the left "
                        "nostril for 8 seconds. Again, shorten the counts, or skip the hold, whenever you like.",
                        "Finish by sitting quietly and breathing normally for a moment.",
                    ],
                },
                {
                    "slug": "session-2",
                    "title": "Sun salutations and breathing into stillness",
                    "minutes": 10,
                    "day": None,
                    "needs": [
                        "A quiet space with room around you",
                        "A yoga mat, or another surface that doesn't slip",
                        "A cushion or a chair for the breathing exercise",
                        "Someone nearby who knows what to do during a seizure",
                    ],
                    "steps": [
                        "Stand tall, with your feet on the mat. Watch the first sun salutation if it is new to you, "
                        "and join in from the second.",
                        "Breathe in and lift both arms high. Breathe out and bow forward. Breathe in and come "
                        "halfway up, with a long spine.",
                        "Breathe out and step one foot back, then the other, into downward dog: hands and feet on "
                        "the floor, hips high.",
                        "Breathe in and come forward into plank, with your shoulders over your hands. Breathe out "
                        "and lower yourself towards the floor (chaturanga).",
                        "Breathe in, flatten your feet and lift your chest (upward dog). Breathe out and go back "
                        "to downward dog.",
                        "Step one foot forward between your hands, then the other, and bow forward. Breathe in and "
                        "come up with both arms high. Bring your palms together in front of your chest.",
                        "Repeat with the video, changing the foot that steps first. Go at your own pace, and rest "
                        "or leave out a round whenever you like.",
                        "Sit down comfortably. Take one deep breath in, and breathe out fully.",
                        "Calm breathing, about 2 minutes: breathe in for 4 counts and out for 7 counts, without a "
                        "hold. Keep the breath soft, and shorten the counts whenever you like.",
                        "Finish by sitting quietly and breathing normally for a moment.",
                    ],
                },
            ],
        },
        BLISSBODY,  # a paid course; test payments until PayPal is switched to live
    ],
    "home": {
        "eyebrow": "Sattva Reset",
        "headline": "Yoga to follow at home",
        "lead": "Short videos to practise at your own pace, with clear steps and plenty of time.",
        # A short notice below the teachers. Leave it out to show none.
        "announcement": {
            "eyebrow": "New · free",
            "heading": "Breathe with us",
            "text": "Two breathing practices to follow on your phone, with handpan sound: "
                    "4-\u20607-\u20608 Breathing and the 7 Candle Breath. Free, and no account needed.",  # \u2060 keeps 4-7-8 on one line
            "link": {"label": "Try Breathe", "page": "breathe"},
        },
        "programs_heading": "Programs",
        "no_programs": "Our first program is being prepared. It will be by invitation to begin with.",
        "program_link": "See the program",
        "teachers_heading": "Who teaches",
        "teacher_more": "Read more about {}",  # opens the teacher's longer text
        # The texts come from sattva-reset.com, one entry per paragraph. Left out here: Roel's dynamic
        # style and inversions, and phrases in Nina's that could sound like a treatment here.
        "teachers": [
            {
                "name": "Roel",
                "style": "Hatha Yoga",
                "credential": "10 years Hatha",
                "image": "roel.jpg",
                "alt": "Roel, Hatha Yoga teacher",
                "text": [
                    "Roel is a 500-hour RYT Hatha Yoga teacher who began his teaching journey in 2014. "
                    "Originally trained in Hong Kong and later completing his 500-hour Hatha Yoga teacher "
                    "training in Tibet. His path into yoga grew from a background in data science and "
                    "academia into a lifelong dedication to intelligent movement and conscious practice.",
                    "His teaching style is progressive and precise. With a strong focus on alignment "
                    "and intelligent sequencing, Roel guides students to deepen their asana practice "
                    "safely and sustainably.",
                    "Breathwork and yogic philosophy are woven seamlessly into his structured and "
                    "thoughtfully designed classes. For Roel, every asana has a purpose. Every breath "
                    "counts.",
                    "Holding a PhD in High Energy Particle Physics, he remains deeply curious about the "
                    "intersection of yoga, science, and metaphysics — exploring how ancient wisdom and "
                    "modern understanding inform and enrich one another.",
                ],
            },
            {
                "name": "Nina",
                "style": "Kundalini Yoga",
                "credential": "25 years Kundalini",
                "image": "nina.jpg",
                "alt": "Nina, Kundalini Yoga teacher",
                "text": [
                    "Nina was born into a family of yoga teachers and was introduced to the path of yoga "
                    "early through her mother’s guidance. At 16, she discovered Kundalini Yoga, beginning "
                    "a lifelong spiritual journey.",
                    "At 21, she completed intensive teacher training in London and later deepened her "
                    "studies in India within the teachings of Yogi Bhajan. With more than 25 years of "
                    "teaching experience and continuous learning from master teachers of various yogic "
                    "traditions, Nina has become a respected expert in Kundalini Yoga, Sound Healing, and "
                    "Crystal Healing.",
                    "Certified in Kundalini Yoga (since 2001), Hatha Yoga, Prenatal Yoga, and Pranic "
                    "Healing, she offers a holistic and embodied approach. Today, she leads advanced "
                    "300+ hour Kundalini Yoga teacher trainings. Now living on the island of Madeira, "
                    "Nina shares her passion for yoga, sound healing and spirituality.",
                ],
            },
        ],
    },
    "program_text": {
        "safety_link": "Practising safely",
        "safety_lead": "Please read this before your first session.",
        "sessions_heading": "Sessions",
        "start": "Start with session 1",
        "minutes": "{} minutes",
        "one_minute": "1 minute",
        "length_unknown": "Length to be confirmed",
        "needs_heading": "What you need",
        "steps_heading": "Steps",
        "play_from": "Play the video from {}",  # a step's label with its times, e.g. "Posture (2:12–2:25)"
        "next": "Next session",
        "back": "Back to the program",
    },
    # What a session page shows in place of the video. It also uses some of "account_text".
    "video_text": {
        "needs_js": "The video needs JavaScript. The steps below work without it.",
        "loading": "One moment…",
        "unavailable": "Videos are not available yet. Please come back later, or write to us:",
        "sign_in_text": "The video is for members. The steps below are for everyone to read.",
        "sign_in_button": "Sign in to watch",
        "not_invited": "This program is by invitation for now.",
        "not_invited_contact": "Please sign in with the address we invited, or write to us:",
        "check_again": "Check again",
        "no_video": "This video will be here shortly.",
        "play_button": "Play the video",
        "player_title": "Video: {}",
    },
    "privacy": {
        "updated": "December 2026",
        "controller": "Nina Reiss and Roel Heremans · Sattva-Reset · Caminho de Jangao 154, "
                      "9360-523 Ponta do Sol · Madeira, Portugal",
        "sections": [
            {"heading": "Who is responsible", "paragraphs": [
                "The controller responsible for data processing on this website is:",
            ], "controller": True},
            {"heading": "What we store, and why", "paragraphs": [
                "You can read the program pages without an account. To watch a video you create an account "
                "or sign in with Google. When you do, we store:",
            ], "items": [
                "your name and email address, so we know who is signing in and can check whether you are on the invite list;",
                "the date you created your account, and when you last signed in;",
                "your contact permission, the date you chose it and the version of the wording you saw (see below).",
            ], "after": [
                "If you sign in with Google, your sign-in account also holds the name and the link to your "
                "profile picture that Google passes on. We don't use the picture.",
                "An email-and-password account must confirm its address before it can watch. Your password is "
                "handled by Google Firebase Authentication, and we never see it.",
                "We keep a separate invite list of email addresses, with the date each was added. It is how we "
                "decide who may watch while the program is by invitation.",
                "We use this only to run the site and, if you allow it, to write to you. There is no analytics, "
                "no advertising and no tracking on this site.",
            ]},
            {"heading": "Your health", "paragraphs": [
                "Being a member of a program may in itself say something about a person's health. "
                "For that reason we ask for nothing more. We never ask for, or store, any health information. "
                "Please don't send it to us.",
            ]},
            {"heading": "Contact permission", "paragraphs": [
                "When you join there is one separate box, not ticked: \"You may email me about new sessions "
                "and programs.\" Joining does not depend on it. If you tick it, we may email you about new "
                "sessions and programs. You can change your choice at any time on your account page. "
                "The legal basis is your consent (Art. 6(1)(a) GDPR), and you may withdraw it whenever you like.",
                "Running your account is based on your request to join (Art. 6(1)(b) GDPR).",
            ]},
            {"heading": "Services involved", "items": [
                "Google Firebase (sign-in and a database in the EU) keeps your account and member record. "
                "Google may process some data, such as sign-in information, outside the EU.",
                "YouTube holds the videos. A video is loaded from YouTube's privacy-enhanced player only "
                "after you press play. Before that, nothing is requested from YouTube. Once you press play, "
                "YouTube receives your IP address and may store or read information on your device, under "
                "its own privacy policy. YouTube may also show ads.",
                "GitHub Pages hosts this website. GitHub, which is based in the USA, may log visitors' IP "
                "addresses to deliver the pages.",
                "Pages that need to know who you are, such as the sign-in, account and session pages, load "
                "Firebase's code from Google's servers, so Google receives your IP address. Breathe loads it too, "
                "but only on a device where someone is signed in. The other pages don't.",
                "Fonts and images are served from this site. No other third-party services are loaded.",
            ]},
            {"heading": "Your device", "paragraphs": [
                "Your sign-in is remembered on your device so you do not have to sign in every time. "
                "Signing out removes it.",
                "Breathe remembers two things on your device: which version of each practice you chose, and "
                "that you have read its safety note. They are never sent anywhere, and nothing about your "
                "breathing is kept.",
            ]},
            {"heading": "How long we keep it", "paragraphs": [
                "We keep your member record and your sign-in account until you delete your account. "
                "We can also remove them. These are two separate steps: if we remove only your member record, your "
                "sign-in account, with your email address, stays until we remove that too. "
                "You can delete your account yourself on your "
                "account page: you sign in once more, and then your member record and your sign-in account are removed. "
                "Your entry on the invite list stays until we remove it. To have it removed, write to us at "
                "the address below.",
            ]},
            {"heading": "Your rights", "paragraphs": [
                "Under the GDPR you have the right to access, rectification, erasure, restriction of processing, "
                "data portability, and to object. To use these rights, write to us. "
                "You also have the right to complain to a supervisory authority. In Portugal this is the CNPD "
                "(Comissão Nacional de Proteção de Dados), ",
            ], "cnpd": True},
            {"heading": "Contact", "paragraphs": [
                "For any question about your personal data, write to us at the address below.",
            ], "contact": True},
        ],
    },
}
