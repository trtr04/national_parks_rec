"""Trail endpoints: browse a park's hikes, open one, and get recommendations."""

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.schemas import ErrorResponse, TrailRecommendRequest
from app.services import trail_service

router = APIRouter(tags=["trails"])
NOT_FOUND = {404: {"model": ErrorResponse}}


@router.get("/trails/options", summary="Choices the trail recommender understands")
def trail_options():
    return trail_service.options()


@router.post("/trails/recommend", responses=NOT_FOUND, summary="Recommend hikes within one park")
def recommend_trails(body: TrailRecommendRequest, db: Session = Depends(get_db)):
    """Filters by difficulty and time, ranks by scenery, difficulty and time, and explains each result."""
    return trail_service.recommend_park_trails(
        db, body.park_code, body.max_difficulty, body.time_bucket,
        tuple(dict.fromkeys(body.scenery)), body.limit,
    )


@router.get("/trails/{trail_id}", responses=NOT_FOUND, summary="One trail with photos and its route line")
def get_trail(
    trail_id: str = Path(min_length=3, max_length=60, examples=["MORA_NISQUALLY_VISTA"]),
    db: Session = Depends(get_db),
):
    return trail_service.get_trail(db, trail_id)


@router.get("/parks/{park_code}/trails", responses=NOT_FOUND, summary="All curated trails in a park")
def park_trails(
    park_code: str = Path(min_length=2, max_length=10, examples=["mora"]),
    include_routes: bool = Query(False, description="Also return route lines as GeoJSON, for a map"),
    db: Session = Depends(get_db),
):
    return trail_service.list_park_trails(db, park_code, include_routes)
