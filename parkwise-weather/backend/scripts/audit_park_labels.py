"""
Audit the scenery and wildlife labels against the NPS's own web pages.

Usage, from the backend/ folder (needs park_features loaded):
    python -m scripts.audit_park_labels --pages DIR --out ../docs/audit/label_evidence.csv

DIR holds saved NPS pages named <park>__<page>.html, for example
mora__learn_nature_animals.html (from https://www.nps.gov/mora/learn/nature/animals.htm).
The park's NPS description from the database is added to the text as well.

For every sample park and every scenery or wildlife choice, the script counts how often
that feature is mentioned and saves the first mention. A label with no mention needs a
person to check it; a feature mentioned often but not labelled may be missing. Keyword
counts are evidence, not proof: "no glaciers remain" still counts as a mention.
"""

import argparse
import csv
import html
import re
import sys
from pathlib import Path

from sqlalchemy import select

from app.database.connection import SessionLocal
from app.database.models import Park, ParkFeatures
from app.services.park_recommender import SCENERY, WILDLIFE, park_labels

SAMPLE = "mora olym noca yell yose grca zion glac ever acad deva grsm dena havo arch".split()

SCENERY_WORDS = {
    "mountains": r"mountain|volcan|peak\b",
    "glaciers": r"glacier",
    "lakes_rivers": r"\blakes?\b|\brivers?\b",
    "waterfalls": r"waterfall|\bfalls\b",
    "forests": r"forest",
    "canyons": r"canyon",
    "rock_formations": r"\barch(es)?\b|hoodoo|mesa|butte|rock formation|granite|cliff",
    "dunes": r"\bdunes?\b",
    "coasts": r"\bocean|coast|\bisland|\breef|\bbeach|shoreline",
    "meadows": r"meadow|grassland|prairie|tundra",
    "geothermal": r"geyser|hot spring|fumarole|geotherm",
    "caves": r"\bcaves?\b|cavern",
    "night_sky": r"night sky|dark sky|stargaz|aurora",
    "fossils": r"fossil|dinosaur|petrified",
}
# Every wildlife choice. Bears, moose, mountain goats and bighorn sheep come only from the corrections file.
WILDLIFE_WORDS = {
    "birds": r"\bbirds?\b",
    "elk": r"\belk\b",
    "bison": r"\bbison\b",
    "wolves": r"\bwol(f|ves)\b",
    "wild_cats": r"mountain lion|cougar|bobcat|\blynx|jaguar|panther",
    "whales": r"\bwhales?\b",
    "turtles": r"turtle|tortoise",
    "alligators": r"alligator|crocodile",
    "wild_horses": r"wild horse|feral horse",
    "fish": r"\bfish\b|trout|salmon",
    "bears": r"\bbears?\b",
    "moose": r"\bmoose\b",
    "mountain_goats": r"mountain goat",
    "bighorn_sheep": r"bighorn|dall sheep",
}


def page_text(path: Path) -> str:
    raw = path.read_text(encoding="utf-8", errors="ignore")
    main = re.search(r"<main.*?</main>", raw, re.S) or re.search(r"<body.*</body>", raw, re.S)
    raw = main.group(0) if main else raw
    raw = re.sub(r"<(script|style|nav|header|footer)[^>]*>.*?</\1>", " ", raw, flags=re.S)
    text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", raw)))
    return "" if "Page Not Found" in text[:400] else text


def evidence_rows(code: str, description: str, topics: list[str], pages: Path) -> list[dict]:
    corpus = " ".join(page_text(p) for p in sorted(pages.glob(f"{code}__*.html"))) + " " + (description or "")
    lower = corpus.lower()
    rows = []
    scenery, wildlife = park_labels(code, topics)  # what the site shows, corrections included
    for kind, words, choices, labelled in (
        ("scenery", SCENERY_WORDS, SCENERY, set(scenery)),
        ("wildlife", WILDLIFE_WORDS, WILDLIFE, set(wildlife)),
    ):
        for key, pattern in words.items():
            first = re.search(pattern, lower)
            snippet = corpus[max(0, first.start() - 60): first.end() + 60].strip() if first else ""
            rows.append({
                "park_code": code,
                "kind": kind,
                "feature": key,
                "offered_as_choice": key in choices,
                "labelled": key in labelled,
                "mentions": len(re.findall(pattern, lower)),
                "first_mention": snippet,
            })
    return rows


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    parser.add_argument("--pages", type=Path, required=True, help="Folder of saved NPS pages")
    parser.add_argument("--out", type=Path, required=True, help="CSV file to write")
    parser.add_argument("--parks", default=",".join(SAMPLE))
    args = parser.parse_args(argv)

    codes = [c.strip().lower() for c in args.parks.split(",") if c.strip()]
    with SessionLocal() as db:
        rows = db.execute(
            select(Park.park_code, Park.description, ParkFeatures.topics)
            .join(ParkFeatures, ParkFeatures.park_code == Park.park_code)
            .where(Park.park_code.in_(codes))
        ).all()
    found = {code for code, _d, _t in rows}
    if found != set(codes):
        print(f"No features loaded for: {', '.join(sorted(set(codes) - found))}")
        return 1

    out = [row for code, description, topics in sorted(rows) for row in evidence_rows(code, description, topics, args.pages)]
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with args.out.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=list(out[0]))
        writer.writeheader()
        writer.writerows(out)

    labels = [r for r in out if r["labelled"]]
    print(f"{len(codes)} parks, {len(labels)} labels, {sum(r['mentions'] > 0 for r in labels)} mentioned on NPS pages.")
    print("Labelled but never mentioned (check by hand):")
    for r in labels:
        if r["mentions"] == 0:
            print(f"  {r['park_code']} {r['feature']}")
    print("Mentioned 4+ times but not labelled (possibly missing):")
    for r in out:
        if not r["labelled"] and r["mentions"] >= 4:
            print(f"  {r['park_code']} {r['kind']} {r['feature']} ({r['mentions']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
