"""
Rule-based trail filtering and explainable scoring within one park.

A trail is left out if its difficulty or hiking time is unknown, it is harder than the
hiker's limit, or it takes longer than the time they have. The rest are scored on
scenery, difficulty and time. These starting weights are illustrative and unvalidated.
With no scenery chosen, scenery drops out and the other weights are rescaled.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any

DIFFICULTY_LEVELS = ("Easy", "Moderate", "Hard")
SCENERY_LABELS = {
    "mountain_views": "Mountain views",
    "waterfalls": "Waterfalls",
    "lakes": "Lakes",
    "forests": "Forests",
    "wildflowers": "Wildflowers",
}
# Upper limit in hours for each time choice; None means no upper limit.
TIME_BUCKETS: dict[str, tuple[float, float | None]] = {
    "up_to_2": (0.0, 2.0),
    "2_to_4": (2.0, 4.0),
    "over_4": (4.0, None),
}
TIME_LABELS = {
    "up_to_2": "Up to 2 hours",
    "2_to_4": "2–4 hours",
    "over_4": "More than 4 hours",
}
DEFAULT_WEIGHTS = {"scenery": 0.40, "difficulty": 0.35, "time": 0.25}
DIFFICULTY_RULE = (
    "Hard: at least 8 miles or 2,000 ft of gain. Easy: at most 3 miles and under 500 ft of "
    "gain. Everything else is Moderate. This is a project rule, not an NPS rating."
)


@dataclass(frozen=True)
class TrailPreferences:
    max_difficulty: str
    time_bucket: str
    scenery: tuple[str, ...] = ()


@dataclass
class TrailMatch:
    trail_id: str
    score: float  # 0–1
    components: dict[str, float]  # 0–1
    reasons: list[str]


@dataclass
class TrailResult:
    matches: list[TrailMatch]
    excluded: dict[str, str] = field(default_factory=dict)  # trail_id -> reason
    weights: dict[str, float] = field(default_factory=dict)


def _bucket_index(hours: float) -> int:
    if hours <= 2.0:
        return 0
    return 1 if hours <= 4.0 else 2


def _format_hours(hours: float) -> str:
    return f"{hours:g} hour" + ("" if hours == 1 else "s")


def recommend_trails(
    trails: Sequence[dict[str, Any]],
    preferences: TrailPreferences,
    weights: dict[str, float] | None = None,
) -> TrailResult:
    """Filter unsuitable trails and rank the rest, best first. Unknown values never qualify."""
    weights = dict(weights or DEFAULT_WEIGHTS)
    if not preferences.scenery:
        weights.pop("scenery", None)
    total_weight = sum(weights.values())
    weights = {name: weight / total_weight for name, weight in weights.items()}

    max_level = DIFFICULTY_LEVELS.index(preferences.max_difficulty)
    wanted_bucket = list(TIME_BUCKETS).index(preferences.time_bucket)
    time_limit = TIME_BUCKETS[preferences.time_bucket][1]

    result = TrailResult(matches=[], weights={k: round(v, 4) for k, v in weights.items()})
    for trail in trails:
        trail_id = trail["trail_id"]
        difficulty = trail.get("difficulty")
        hours = trail.get("estimated_hours")
        if difficulty is None:
            result.excluded[trail_id] = "Difficulty is unknown."
            continue
        if hours is None:
            result.excluded[trail_id] = "Hiking time is unknown."
            continue
        level = DIFFICULTY_LEVELS.index(difficulty)
        if level > max_level:
            result.excluded[trail_id] = f"Rated {difficulty}, above your {preferences.max_difficulty} limit."
            continue
        if time_limit is not None and hours > time_limit:
            result.excluded[trail_id] = f"Takes about {_format_hours(hours)}, longer than your time."
            continue

        components: dict[str, float] = {}
        reasons: list[str] = []
        if preferences.scenery:
            matched = [tag for tag in preferences.scenery if tag in trail["scenery_tags"]]
            components["scenery"] = len(matched) / len(preferences.scenery)
            if matched:
                names = ", ".join(SCENERY_LABELS[tag].lower() for tag in matched)
                reasons.append(f"Has {len(matched)} of your {len(preferences.scenery)} scenery picks: {names}.")
            else:
                reasons.append("Has none of your scenery picks.")

        gap = max_level - level
        components["difficulty"] = (1.0, 0.5, 0.0)[gap]
        reasons.append(
            f"Rated {difficulty}, the level you chose." if gap == 0
            else f"Rated {difficulty}, easier than your {preferences.max_difficulty} limit."
        )

        shortfall = wanted_bucket - _bucket_index(hours)
        components["time"] = (1.0, 0.5, 0.25)[max(shortfall, 0)]
        reasons.append(
            f"About {_format_hours(hours)}, which fits your time." if shortfall <= 0
            else f"About {_format_hours(hours)}, shorter than the time you have."
        )

        score = sum(weights[name] * components[name] for name in weights)
        result.matches.append(TrailMatch(trail_id, round(score, 4), components, reasons))

    result.matches.sort(key=lambda match: (-match.score, match.trail_id))
    return result
