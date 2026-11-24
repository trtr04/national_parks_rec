"""Trail recommender, catalog loading and API."""

import datetime as dt

import pytest

from app.database.connection import SessionLocal
from app.database.models import Trail, TrailPhoto, TrailRoute
from app.services.trail_recommender import TrailPreferences, recommend_trails
from scripts.load_trails import find_problems, read_catalog, store, DEFAULT_DIR


def item(trail_id, difficulty, hours, tags=()):
    return {"trail_id": trail_id, "difficulty": difficulty, "estimated_hours": hours, "scenery_tags": list(tags)}


TRAILS = [
    item("EASY_SHORT", "Easy", 1.0, ["forests"]),
    item("MOD_LAKE", "Moderate", 2.0, ["lakes", "mountain_views"]),
    item("MOD_LONG", "Moderate", 3.5, ["waterfalls"]),
    item("HARD_LONG", "Hard", 6.0, ["mountain_views"]),
]


def trail_row(trail_id, name, difficulty, hours, tags):
    return dict(trail_id=trail_id, park_code="tstp", trail_name=name, difficulty=difficulty,
                estimated_hours=hours, distance_miles=2.0, elevation_gain_ft=300.0, scenery_tags=tags,
                seasons=["Summer"], source_url="https://www.nps.gov/x", last_verified=dt.date(2026, 11, 13),
                geometry_verified=False, geometry_status="provisional_name_match")


def photo(photo_id, order, cover=False, status="approved", license_type="public_domain"):
    return TrailPhoto(photo_id=photo_id, trail_id="TSTP_LAKE", remote_url=f"https://example.org/{photo_id}.jpg",
                      sort_order=order, is_cover=cover, credit="NPS Photo", license_type=license_type,
                      review_status=status)


@pytest.fixture(scope="module", autouse=True)
def trail_data():
    with SessionLocal() as db:
        db.add(Trail(**trail_row("TSTP_LAKE", "Lake Walk", "Easy", 1.0, ["lakes"])))
        db.add(Trail(**trail_row("TSTP_RIDGE", "Ridge Climb", "Hard", 6.0, ["mountain_views"])))
        db.flush()
        db.add_all([photo(f"P{i}", i) for i in range(1, 5)])
        db.add_all([photo("COVER", 9, cover=True), photo("CANDIDATE", 0, status="candidate"),
                    photo("UNKNOWN", 0, license_type="unknown")])
        db.add(TrailRoute(trail_id="TSTP_LAKE", validation_status="provisional_name_match", geometry_verified=False,
                          geometry={"type": "MultiLineString", "coordinates": [[[-119.0, 37.0], [-119.01, 37.01]]]},
                          source_objectids=[1], line_miles=1.0, official_distance_miles=2.0,
                          connected_component_count=1))
        db.commit()
    yield
    with SessionLocal() as db:
        db.query(Trail).delete()
        db.commit()


# ---------- recommender ----------

def test_harder_and_longer_trails_are_excluded():
    result = recommend_trails(TRAILS, TrailPreferences("Moderate", "up_to_2"))
    assert [m.trail_id for m in result.matches] == ["MOD_LAKE", "EASY_SHORT"]
    assert {"HARD_LONG", "MOD_LONG"} <= set(result.excluded)


def test_missing_values_never_qualify():
    result = recommend_trails([item("NO_HOURS", "Easy", None), item("NO_LEVEL", None, 1.0)],
                              TrailPreferences("Hard", "over_4"))
    assert result.matches == [] and set(result.excluded) == {"NO_HOURS", "NO_LEVEL"}


def test_scenery_changes_ranking_and_weights_rescale():
    lakes = recommend_trails(TRAILS, TrailPreferences("Hard", "over_4", ("lakes",)))
    falls = recommend_trails(TRAILS, TrailPreferences("Hard", "over_4", ("waterfalls",)))
    assert lakes.matches[0].trail_id != falls.matches[0].trail_id
    no_scenery = recommend_trails(TRAILS, TrailPreferences("Hard", "over_4"))
    assert "scenery" not in no_scenery.weights
    assert abs(sum(no_scenery.weights.values()) - 1) < 1e-3


# ---------- catalog ----------

def test_real_catalog_is_valid():
    trails, photos, routes = read_catalog(DEFAULT_DIR)
    assert len(trails) >= 10 and len(routes) == len(trails)
    assert find_problems(trails, photos, routes, {"mora"}) == []
    assert all(t["park_code"] == "mora" for t in trails)
    assert all(r["geometry_verified"] is False for r in routes)


def test_problems_are_reported():
    trail = {"trail_id": "A", "park_code": "nope", "difficulty": "Brutal", "scenery_tags": ["moon"],
             "geometry_verified": True}
    problems = " ".join(find_problems([trail], [], [], {"mora"}))
    assert "not in the parks table" in problems and "unknown difficulty" in problems
    assert "unknown scenery" in problems and "no route" in problems


def test_reload_removes_trails_dropped_from_the_catalog():
    base = dict(trail_row("TSTP_TEMP", "Temporary", "Easy", 1.0, []))
    with SessionLocal() as db:
        store(db, [base], [], [])
        db.flush()
        assert db.get(Trail, "TSTP_TEMP") is not None
        assert db.get(Trail, "TSTP_LAKE") is None  # same park, not in this catalog
        db.rollback()
    with SessionLocal() as db:
        assert db.get(Trail, "TSTP_TEMP") is None and db.get(Trail, "TSTP_LAKE") is not None


# ---------- API ----------

def test_list_park_trails(client):
    body = client.get("/api/parks/TSTP/trails").json()
    assert body["count"] == 2 and "routes" not in body
    assert [t["trail_name"] for t in body["trails"]] == ["Lake Walk", "Ridge Climb"]
    assert body["trails"][0]["cover_photo"]["url"].endswith("COVER.jpg")
    with_routes = client.get("/api/parks/tstp/trails", params={"include_routes": True}).json()
    assert with_routes["routes"]["type"] == "FeatureCollection"
    assert [f["properties"]["trail_id"] for f in with_routes["routes"]["features"]] == ["TSTP_LAKE"]


def test_trail_detail_shows_only_allowed_photos_and_provisional_route(client):
    body = client.get("/api/trails/tstp_lake").json()
    urls = [p["url"] for p in body["photos"]]
    assert len(urls) == 3 and urls[0].endswith("COVER.jpg")
    assert not any("CANDIDATE" in u or "UNKNOWN" in u for u in urls)
    assert body["route"]["properties"]["geometry_verified"] is False
    assert "not for navigation" in body["route_notice"]
    assert client.get("/api/trails/TSTP_RIDGE").json()["route"] is None


def test_recommend_endpoint(client):
    response = client.post("/api/trails/recommend", json={
        "park_code": "tstp", "max_difficulty": "Moderate", "time_bucket": "up_to_2",
        "scenery": ["lakes", "lakes"],
    })
    assert response.status_code == 200, response.text
    body = response.json()
    assert [r["trail_id"] for r in body["results"]] == ["TSTP_LAKE"]
    assert 0 <= body["results"][0]["score"] <= 100 and body["results"][0]["reasons"]
    assert body["results"][0]["parts"]["scenery"] == 100
    assert body["excluded"]["TSTP_RIDGE"]["trail_name"] == "Ridge Climb"


def test_options_is_not_treated_as_a_trail_id(client):
    body = client.get("/api/trails/options").json()
    assert "Easy" in body["difficulties"]


@pytest.mark.parametrize("method,url,payload,status", [
    ("get", "/api/trails/NOPE_TRAIL", None, 404),
    ("get", "/api/parks/zzzz/trails", None, 404),
    ("post", "/api/trails/recommend", {"park_code": "tstv", "max_difficulty": "Easy", "time_bucket": "up_to_2"}, 404),
    ("post", "/api/trails/recommend", {"park_code": "tstp", "max_difficulty": "Brutal", "time_bucket": "up_to_2"}, 422),
    ("post", "/api/trails/recommend", {"park_code": "tstp", "max_difficulty": "Easy", "time_bucket": "soon"}, 422),
    ("post", "/api/trails/recommend", {"park_code": "tstp", "max_difficulty": "Easy", "time_bucket": "up_to_2",
                                       "scenery": ["moon"]}, 422),
])
def test_bad_requests(client, method, url, payload, status):
    response = client.request(method.upper(), url, json=payload)
    assert response.status_code == status, response.text
    assert response.json()["error"]["message"]
