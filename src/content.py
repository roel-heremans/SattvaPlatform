"""All site text and settings. Later tasks add pages, nav and footer links, and programs here."""

CONTENT = {
    "site_name": "Sattva Platform",
    "base_url": "https://roel-heremans.github.io/SattvaPlatform/",
    # While true, every page carries "noindex, nofollow".
    "private": True,
    "contact_email": "info@sattva-reset.com",
    "meta_description": "Yoga videos to follow at home, by Roel and Nina of Sattva Reset.",
    # Pages: id, slug ("" is the home page; otherwise lowercase letters, digits, hyphens),
    # template and title. A page is linkable from nav and footer_links by its id.
    "pages": [
        {"id": "home", "slug": "", "template": "home.html.j2", "title": "Yoga at home"},
    ],
    # Header and footer links: {"label": ..., "page": <page id>} or {"label": ..., "href": <url>}.
    "nav": [],
    "footer_links": [
        {"label": "sattva-reset.com", "href": "https://sattva-reset.com"},
    ],
    # Programs shown as cards on the home page (filled in by the program task).
    "programs": [],
    "home": {
        "eyebrow": "Sattva Reset",
        "headline": "Yoga to follow at home",
        "lead": "Short videos to practise at your own pace, with clear steps and plenty of time.",
        "programs_heading": "Programs",
        "no_programs": "Our first program is being prepared. It will be by invitation to begin with.",
        "teachers_heading": "Who teaches",
        "teachers": [
            {
                "name": "Roel",
                "style": "Hatha Yoga",
                "credential": "20 years Hatha · Mysore & Berlin",
                "image": "roel.jpg",
                "alt": "Roel, Hatha Yoga teacher",
                "text": "Alignment, strength and body awareness. His practice is about "
                        "intelligent movement, where every posture has a purpose and every breath counts.",
            },
            {
                "name": "Nina",
                "style": "Kundalini Yoga",
                "credential": "15 years Kundalini · Rishikesh & Amsterdam",
                "image": "nina.jpg",
                "alt": "Nina, Kundalini Yoga teacher",
                "text": "Breathwork and energy activation, taught with structure and clarity. "
                        "Rooted in technique, not trend.",
            },
        ],
    },
}
