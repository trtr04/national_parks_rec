"""
Load the curated trail catalog into the trails, trail_photos and trail_routes tables.

Usage, from the backend/ folder (run load_parks first):
    python -m scripts.load_trails
    python -m scripts.load_trails --processed-dir /path/to/data/processed

Reads trails.csv, trail_photos.csv and trail_routes.geojson, which the repository's
top-level scripts build. This runs on a developer's machine; production only reads the
tables after scripts.copy_to_postgres. Everything is checked before anything is written.
Re-running is safe: rows are upserted, and rows removed from the catalog are deleted.
"""

import argparse
import csv
import datetime as dt
import json
import logging
import sys
from pathlib import Path

from sqlalchemy import delete, select

from app.database.connection import SessionLocal, init_db
from app.database.models import Park, Trail, TrailPhoto, TrailRoute
from app.database.upsert import upsert_rows
from app.services.trail_recommender import DIFFICULTY_LEVELS, SCENERY_LABELS

logger = logging.getLogger("parkwise.etl.trails")
DEFAULT_DIR = Path(__file__).resolve().parents[3] / "data" / "processed"


def _text(value: str | None) -> str | None:
    return value.strip() or None if value is not None else None


def _float(value: str | None) -> float | None:
    return float(value) if _text(value) else None


def _bool(value: str | None) -> bool:
    return (value or "").strip().lower() == "true"


def _list(value: str | None) -> list[str]:
    return [item for item in (value or "").split("|") if item]


def _read_csv(path: Path) -> list[dict]:
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def trail_row(row: dict) -> dict:
    verified = _text(row["last_verified"])
    return {
        "trail_id": row["trail_id"].strip(),
        "park_code": row["park_code"].strip().lower(),
        "trail_name": row["trail_name"].strip(),
        "area": _text(row["area"]),
        "distance_miles": _float(row["distance_miles"]),
        "elevation_gain_ft": _float(row["elevation_gain_ft"]),
        "estimated_hours": _float(row["estimated_hours"]),
        "nps_duration_text": _text(row["nps_duration_text"]),
        "difficulty": _text(row["difficulty"]),
        "route_type": _text(row["route_type"]),
        "scenery_tags": _list(row["scenery_tags"]),
        "designation": _text(row["designation"]),
        "latitude": _float(row["latitude"]),
        "longitude": _float(row["longitude"]),
        "summary": _text(row["summary"]),
        "description": _text(row["description"]),
        "alert": _text(row["alert"]),
        "seasons": _list(row["seasons"]),
        "source_url": _text(row["source_url"]),
        "last_verified": dt.date.fromisoformat(verified) if verified else None,
        "geometry_verified": _bool(row["geometry_verified"]),
        "geometry_status": _text(row["geometry_status"]),
        "attribute_note": _text(row["attribute_note"]),
    }


def photo_row(row: dict) -> dict:
    return {
        "photo_id": row["photo_id"].strip(),
        "trail_id": row["trail_id"].strip(),
        "remote_url": row["remote_url"].strip(),
        "sort_order": int(row["sort_order"]),
        "is_cover": _bool(row["is_cover"]),
        "alt_text": _text(row["alt_text"]),
        "caption": _text(row["caption"]),
        "credit": _text(row["credit"]),
        "source_url": _text(row["source_url"]),
        "license_type": row["license_type"].strip(),
        "license_url": _text(row["license_url"]),
        "review_status": row["review_status"].strip(),
    }


def route_row(feature: dict) -> dict:
    props = feature["properties"]
    return {
        "trail_id": props["trail_id"],
        "geometry": feature["geometry"],
        "validation_status": props["validation_status"],
        "geometry_verified": bool(props["geometry_verified"]),
        "geometry_source": props.get("geometry_source"),
        "geometry_source_url": props.get("geometry_source_url"),
        "source_objectids": props.get("source_objectids") or [],
        "line_miles": props.get("line_miles"),
        "official_distance_miles": props.get("official_distance_miles"),
        "connected_component_count": props.get("connected_component_count"),
        "route_note": props.get("route_note"),
    }


def read_catalog(directory: Path) -> tuple[list[dict], list[dict], list[dict]]:
    trails = [trail_row(r) for r in _read_csv(directory / "trails.csv")]
    photos = [photo_row(r) for r in _read_csv(directory / "trail_photos.csv")]
    collection = json.loads((directory / "trail_routes.geojson").read_text(encoding="utf-8"))
    return trails, photos, [route_row(f) for f in collection["features"]]


def find_problems(trails: list[dict], photos: list[dict], routes: list[dict], park_codes: set[str]) -> list[str]:
    """Join and value checks. An empty list means the catalog is safe to load."""
    problems: list[str] = []
    ids = [t["trail_id"] for t in trails]
    if len(ids) != len(set(ids)):
        problems.append("trails.csv has duplicate trail_id values")
    known = set(ids)
    route_ids = {r["trail_id"] for r in routes}
    for t in trails:
        tid = t["trail_id"]
        if t["park_code"] not in park_codes:
            problems.append(f"{tid}: park '{t['park_code']}' is not in the parks table")
        if t["difficulty"] not in (*DIFFICULTY_LEVELS, None):
            problems.append(f"{tid}: unknown difficulty {t['difficulty']!r}")
        unknown = set(t["scenery_tags"]) - set(SCENERY_LABELS)
        if unknown:
            problems.append(f"{tid}: unknown scenery tags {sorted(unknown)}")
        if t["geometry_verified"] and tid not in route_ids:
            problems.append(f"{tid}: geometry_verified but no route")
    if len(route_ids) != len(routes):
        problems.append("trail_routes.geojson has duplicate trail_id values")
    for r in routes:
        if r["trail_id"] not in known:
            problems.append(f"route {r['trail_id']}: not in trails.csv")
        if r["geometry"].get("type") not in ("LineString", "MultiLineString"):
            problems.append(f"route {r['trail_id']}: unsupported geometry")
    photo_ids = [p["photo_id"] for p in photos]
    if len(photo_ids) != len(set(photo_ids)):
        problems.append("trail_photos.csv has duplicate photo_id values")
    covers: dict[str, int] = {}
    for p in photos:
        if p["trail_id"] not in known:
            problems.append(f"{p['photo_id']}: trail_id not in trails.csv")
        if p["is_cover"]:
            covers[p["trail_id"]] = covers.get(p["trail_id"], 0) + 1
            if p["review_status"] != "approved":
                problems.append(f"{p['photo_id']}: cover photo is not approved")
    problems.extend(f"{tid}: more than one cover photo" for tid, n in covers.items() if n > 1)
    return problems


def store(db, trails: list[dict], photos: list[dict], routes: list[dict]) -> None:
    """Upsert the catalog and remove rows it no longer lists for the parks it covers."""
    parks = {t["park_code"] for t in trails}
    ids = [t["trail_id"] for t in trails]
    db.execute(delete(Trail).where(Trail.park_code.in_(parks), Trail.trail_id.not_in(ids)))
    db.execute(delete(TrailPhoto).where(TrailPhoto.trail_id.in_(ids),
                                        TrailPhoto.photo_id.not_in([p["photo_id"] for p in photos])))
    db.execute(delete(TrailRoute).where(TrailRoute.trail_id.in_(ids),
                                        TrailRoute.trail_id.not_in([r["trail_id"] for r in routes])))
    upsert_rows(db, Trail, trails, ["trail_id"])
    upsert_rows(db, TrailPhoto, photos, ["photo_id"])
    upsert_rows(db, TrailRoute, routes, ["trail_id"])


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[1])
    parser.add_argument("--processed-dir", type=Path, default=DEFAULT_DIR)
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    trails, photos, routes = read_catalog(args.processed_dir)
    init_db()
    with SessionLocal() as db:
        park_codes = set(db.scalars(select(Park.park_code)))
        problems = find_problems(trails, photos, routes, park_codes)
        if problems:
            for problem in problems:
                logger.error(problem)
            return 1
        store(db, trails, photos, routes)
        db.commit()
    print(f"Loaded {len(trails)} trails, {len(photos)} photos and {len(routes)} route lines.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
