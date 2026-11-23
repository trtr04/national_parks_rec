"""Trail lookups and recommendations, read from the database."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.models import Trail, TrailPhoto, TrailRoute
from app.services import trail_recommender as rec
from app.services.errors import NotFoundError
from app.services.park_service import get_park

SHOWABLE_LICENSES = ("public_domain", "cc_by", "permission")
MAX_PHOTOS = 3
ROUTE_NOTICE = (
    "Route lines are provisional, have not been checked against an official NPS map, and "
    "are not for navigation. Check current conditions with NPS before you go."
)


def _photos_by_trail(db: Session, trail_ids: list[str]) -> dict[str, list[dict]]:
    """Approved photos with a known license, cover first, at most MAX_PHOTOS per trail."""
    rows = db.scalars(
        select(TrailPhoto).where(
            TrailPhoto.trail_id.in_(trail_ids),
            TrailPhoto.review_status == "approved",
            TrailPhoto.license_type.in_(SHOWABLE_LICENSES),
        )
    ).all()
    grouped: dict[str, list[TrailPhoto]] = {}
    for photo in sorted(rows, key=lambda p: (not p.is_cover, p.sort_order, p.photo_id)):
        grouped.setdefault(photo.trail_id, []).append(photo)
    return {
        trail_id: [
            {"url": p.remote_url, "alt": p.alt_text, "caption": p.caption, "credit": p.credit,
             "source_url": p.source_url, "license_type": p.license_type}
            for p in photos[:MAX_PHOTOS]
        ]
        for trail_id, photos in grouped.items()
    }


def _summary(trail: Trail, photos: list[dict]) -> dict:
    return {
        "trail_id": trail.trail_id,
        "park_code": trail.park_code,
        "trail_name": trail.trail_name,
        "area": trail.area,
        "distance_miles": trail.distance_miles,
        "elevation_gain_ft": trail.elevation_gain_ft,
        "estimated_hours": trail.estimated_hours,
        "difficulty": trail.difficulty,
        "route_type": trail.route_type,
        "scenery_tags": trail.scenery_tags,
        "latitude": trail.latitude,
        "longitude": trail.longitude,
        "alert": trail.alert,
        "geometry_verified": trail.geometry_verified,
        "geometry_status": trail.geometry_status,
        "cover_photo": photos[0] if photos else None,
    }


def _route_feature(route: TrailRoute, trail: Trail) -> dict:
    return {
        "type": "Feature",
        "geometry": route.geometry,
        "properties": {
            "trail_id": route.trail_id,
            "trail_name": trail.trail_name,
            "difficulty": trail.difficulty,
            "validation_status": route.validation_status,
            "geometry_verified": route.geometry_verified,
            "geometry_source": route.geometry_source,
            "geometry_source_url": route.geometry_source_url,
            "line_miles": route.line_miles,
            "official_distance_miles": route.official_distance_miles,
            "connected_component_count": route.connected_component_count,
            "route_note": route.route_note,
        },
    }


def _park_trails(db: Session, park_code: str) -> list[Trail]:
    return list(db.scalars(select(Trail).where(Trail.park_code == park_code).order_by(Trail.trail_name)))


def options() -> dict:
    return {
        "difficulties": list(rec.DIFFICULTY_LEVELS),
        "time_buckets": [{"key": k, "label": v} for k, v in rec.TIME_LABELS.items()],
        "scenery": [{"key": k, "label": v} for k, v in rec.SCENERY_LABELS.items()],
        "weights": rec.DEFAULT_WEIGHTS,
        "difficulty_rule": rec.DIFFICULTY_RULE,
        "route_notice": ROUTE_NOTICE,
    }


def list_park_trails(db: Session, park_code: str, include_routes: bool = False) -> dict:
    park = get_park(db, park_code)
    trails = _park_trails(db, park.park_code)
    ids = [t.trail_id for t in trails]
    photos = _photos_by_trail(db, ids)
    body = {
        "park_code": park.park_code,
        "park_name": park.park_name,
        "count": len(trails),
        "trails": [_summary(t, photos.get(t.trail_id, [])) for t in trails],
        "route_notice": ROUTE_NOTICE,
    }
    if include_routes:
        by_id = {t.trail_id: t for t in trails}
        routes = db.scalars(select(TrailRoute).where(TrailRoute.trail_id.in_(ids))).all()
        body["routes"] = {
            "type": "FeatureCollection",
            "features": [_route_feature(r, by_id[r.trail_id]) for r in sorted(routes, key=lambda r: r.trail_id)],
        }
    return body


def get_trail(db: Session, trail_id: str) -> dict:
    trail = db.get(Trail, trail_id.strip().upper())
    if trail is None:
        raise NotFoundError(f"No trail with id '{trail_id}'.")
    photos = _photos_by_trail(db, [trail.trail_id]).get(trail.trail_id, [])
    route = db.get(TrailRoute, trail.trail_id)
    return {
        **_summary(trail, photos),
        "park_name": get_park(db, trail.park_code).park_name,
        "nps_duration_text": trail.nps_duration_text,
        "designation": trail.designation,
        "summary": trail.summary,
        "description": trail.description,
        "seasons": trail.seasons,
        "source_url": trail.source_url,
        "last_verified": trail.last_verified,
        "attribute_note": trail.attribute_note,
        "photos": photos,
        "route": _route_feature(route, trail) if route else None,
        "route_notice": ROUTE_NOTICE,
    }


def recommend_park_trails(
    db: Session,
    park_code: str,
    max_difficulty: str,
    time_bucket: str,
    scenery: tuple[str, ...] = (),
    limit: int = 3,
) -> dict:
    park = get_park(db, park_code)
    trails = _park_trails(db, park.park_code)
    if not trails:
        raise NotFoundError(f"No trail data for '{park.park_code}' yet.")

    by_id = {t.trail_id: t for t in trails}
    inputs = [
        {"trail_id": t.trail_id, "difficulty": t.difficulty, "estimated_hours": t.estimated_hours,
         "scenery_tags": t.scenery_tags}
        for t in trails
    ]
    result = rec.recommend_trails(inputs, rec.TrailPreferences(max_difficulty, time_bucket, scenery))
    shown = result.matches[:limit]
    photos = _photos_by_trail(db, [m.trail_id for m in shown])
    return {
        "park_code": park.park_code,
        "park_name": park.park_name,
        "weights": result.weights,
        "considered": len(trails),
        "matched": len(result.matches),
        "results": [
            {
                **_summary(by_id[m.trail_id], photos.get(m.trail_id, [])),
                "score": round(m.score * 100, 1),
                "parts": {k: round(v * 100, 1) for k, v in m.components.items()},
                "reasons": m.reasons,
            }
            for m in shown
        ],
        "excluded": {
            trail_id: {"trail_name": by_id[trail_id].trail_name, "reason": reason}
            for trail_id, reason in result.excluded.items()
        },
        "route_notice": ROUTE_NOTICE,
    }
