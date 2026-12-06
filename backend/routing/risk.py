from __future__ import annotations

from dataclasses import dataclass
from enum import IntEnum
from typing import Any


class RiskLevel(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4

    @property
    def slug(self) -> str:
        return {
            RiskLevel.LOW: "low",
            RiskLevel.MODERATE: "moderate",
            RiskLevel.HIGH: "high",
            RiskLevel.SEVERE: "severe",
            RiskLevel.NO_TRAVEL: "no_travel",
        }[self]

    @property
    def label(self) -> str:
        return {
            RiskLevel.LOW: "Low",
            RiskLevel.MODERATE: "Moderate",
            RiskLevel.HIGH: "High",
            RiskLevel.SEVERE: "Severe",
            RiskLevel.NO_TRAVEL: "No Travel",
        }[self]

    @property
    def color(self) -> str:
        return {
            RiskLevel.LOW: "#7DD3FC",
            RiskLevel.MODERATE: "#3B6EF6",
            RiskLevel.HIGH: "#9333EA",
            RiskLevel.SEVERE: "#C93B3B",
            RiskLevel.NO_TRAVEL: "#475569",
        }[self]


@dataclass(frozen=True)
class CheckpointRiskEvaluation:
    level: RiskLevel
    wind_level: RiskLevel
    rain_level: RiskLevel
    snow_level: RiskLevel
    load_level: RiskLevel
    load_override_applied: bool
    reasons: list[str]

    def to_dict(self) -> dict[str, Any]:
        return {
            "risk_level": self.level.slug,
            "risk_label": self.level.label,
            "risk_score": int(self.level),
            "risk_color": self.level.color,
            "load_override_applied": self.load_override_applied,
            "reasons": self.reasons,
        }


def classify_wind(wind_mph: float) -> RiskLevel:
    w = max(0.0, float(wind_mph))
    if w >= 55.0:
        return RiskLevel.NO_TRAVEL
    if w >= 45.0:
        return RiskLevel.SEVERE
    if w >= 35.0:
        return RiskLevel.HIGH
    if w >= 25.0:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def classify_rain(rain_in_hr: float) -> RiskLevel:
    r = max(0.0, float(rain_in_hr))
    if r > 1.00:
        return RiskLevel.NO_TRAVEL
    if r >= 0.50:
        return RiskLevel.SEVERE
    if r >= 0.25:
        return RiskLevel.HIGH
    if r >= 0.10:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def classify_snow(snow_in_hr: float) -> RiskLevel:
    s = max(0.0, float(snow_in_hr))
    if s > 3.0:
        return RiskLevel.NO_TRAVEL
    if s >= 2.0:
        return RiskLevel.SEVERE
    if s >= 1.0:
        return RiskLevel.HIGH
    if s >= 0.5:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def classify_load_override(wind_mph: float, load_weight_lbs: float) -> tuple[RiskLevel, str | None]:
    w = max(0.0, float(wind_mph))
    weight = max(0.0, float(load_weight_lbs))
    if w >= 55.0:
        return RiskLevel.NO_TRAVEL, "Wind >= 55 mph -> No Travel for any load"
    if 45.0 <= w < 55.0 and weight > 30000.0:
        return (
            RiskLevel.NO_TRAVEL,
            f"Wind {w:.0f} mph + load {weight:,.0f} lb (> 30,000 lb) -> No Travel",
        )
    if 35.0 <= w < 45.0 and weight > 40000.0:
        return (
            RiskLevel.SEVERE,
            f"Wind {w:.0f} mph + load {weight:,.0f} lb (> 40,000 lb) -> Severe",
        )
    return RiskLevel.LOW, None


def evaluate_checkpoint_risk(
    wind_mph: float,
    rain_in_hr: float,
    snow_in_hr: float,
    load_weight_lbs: float,
) -> CheckpointRiskEvaluation:
    wind_lvl = classify_wind(wind_mph)
    rain_lvl = classify_rain(rain_in_hr)
    snow_lvl = classify_snow(snow_in_hr)
    load_lvl, load_reason = classify_load_override(wind_mph, load_weight_lbs)

    base_max = max(wind_lvl, rain_lvl, snow_lvl)
    overall = max(base_max, load_lvl)
    load_override_applied = load_lvl > base_max or (
        load_reason is not None and load_lvl == overall and wind_lvl < load_lvl
    )

    reasons: list[str] = []
    if wind_lvl > RiskLevel.LOW:
        reasons.append(f"Wind {wind_mph:.0f} mph ({wind_lvl.label})")
    if rain_lvl > RiskLevel.LOW:
        reasons.append(f"Rain {rain_in_hr:.2f} in/hr ({rain_lvl.label})")
    if snow_lvl > RiskLevel.LOW:
        reasons.append(f"Snow {snow_in_hr:.1f} in/hr ({snow_lvl.label})")
    if load_reason is not None and load_lvl > wind_lvl:
        reasons.append(load_reason)
    if not reasons:
        reasons.append("Conditions within normal limits")

    return CheckpointRiskEvaluation(
        level=overall,
        wind_level=wind_lvl,
        rain_level=rain_lvl,
        snow_level=snow_lvl,
        load_level=load_lvl,
        load_override_applied=load_override_applied,
        reasons=reasons,
    )


def compute_voronoi_spans(distances: list[float], total_distance_miles: float) -> list[float]:
    if not distances:
        return []
    n = len(distances)
    if n == 1:
        return [max(0.0, float(total_distance_miles))]

    ordered = [max(0.0, float(d)) for d in distances]
    total = max(float(total_distance_miles), ordered[-1])
    spans: list[float] = []
    for i in range(n):
        if i == 0:
            left = 0.0
            right = (ordered[0] + ordered[1]) / 2.0
        elif i == n - 1:
            left = (ordered[n - 2] + ordered[n - 1]) / 2.0
            right = total
        else:
            left = (ordered[i - 1] + ordered[i]) / 2.0
            right = (ordered[i] + ordered[i + 1]) / 2.0
        spans.append(max(0.0, right - left))
    return spans


def summarize_route_risk(
    checkpoints: list[dict[str, Any]],
    total_distance_miles: float,
    duration_seconds: float,
) -> dict[str, Any]:
    distances = [float(cp["distance_miles"]) for cp in checkpoints]
    spans = compute_voronoi_spans(distances, total_distance_miles)

    bucket_miles = {level: 0.0 for level in RiskLevel}
    weighted_sum = 0.0
    total_span = sum(spans)
    max_score = 0

    for cp, span in zip(checkpoints, spans, strict=True):
        score = int(cp["risk_score"])
        level = RiskLevel(score)
        bucket_miles[level] += span
        weighted_sum += score * span
        if score > max_score:
            max_score = score

    avg_risk = (weighted_sum / total_span) if total_span > 0 else 0.0
    no_travel_miles = round(bucket_miles[RiskLevel.NO_TRAVEL], 1)
    severe_miles = round(bucket_miles[RiskLevel.SEVERE], 1)
    high_miles = round(bucket_miles[RiskLevel.HIGH], 1)
    moderate_miles = round(bucket_miles[RiskLevel.MODERATE], 1)
    low_miles = round(bucket_miles[RiskLevel.LOW], 1)

    return {
        "no_travel_miles": no_travel_miles,
        "severe_miles": severe_miles,
        "high_miles": high_miles,
        "moderate_miles": moderate_miles,
        "low_miles": low_miles,
        "average_risk": round(avg_risk, 3),
        "max_risk_score": max_score,
        "max_risk_level": RiskLevel(max_score).slug,
        "has_no_travel": bucket_miles[RiskLevel.NO_TRAVEL] > 0.0,
        "duration_seconds": round(float(duration_seconds)),
    }


def _format_duration_compact(seconds: float) -> str:
    total_minutes = max(1, round(seconds / 60))
    hours = total_minutes // 60
    minutes = total_minutes % 60
    if hours == 0:
        return f"{minutes}m"
    return f"{hours}h {minutes:02d}m"


def rank_routes(routes: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    if not routes:
        return [], {
            "recommended_code": None,
            "severity_status": "unknown",
            "headline": "No routes available",
            "subheadline": "Adjust origin or destination and calculate again.",
        }

    def sort_key(r: dict[str, Any]) -> tuple[float, float, float, float, float]:
        s = r["summary"]
        return (
            round(float(s["no_travel_miles"]), 2),
            round(float(s["severe_miles"]), 2),
            round(float(s["high_miles"]), 2),
            round(float(s["average_risk"]), 4),
            round(float(s["duration_seconds"]), 1),
        )

    ranked = sorted(routes, key=sort_key)
    fastest = min(ranked, key=lambda r: float(r["summary"]["duration_seconds"]))
    fastest_id = fastest["id"]

    for idx, route in enumerate(ranked):
        code = f"R{idx + 1}"
        route["code"] = code
        route["is_recommended"] = idx == 0
        route["is_fastest"] = route["id"] == fastest_id
        if idx == 0:
            route["role_title"] = "Recommended"
            route["role_subtitle"] = "Best safety tradeoff"
            route["badge_color"] = "#1D5FD1"
        elif route["id"] == fastest_id:
            route["role_title"] = "Fastest"
            route["role_subtitle"] = "Shortest time, higher risk"
            route["badge_color"] = "#7C3AED"
        else:
            route["role_title"] = "Alternate"
            route["role_subtitle"] = (
                "Lower weather, longer drive" if idx == 1 else "Alternate corridor"
            )
            route["badge_color"] = "#16A34A" if idx == 1 else "#7C3AED"

    rec = ranked[0]
    rec_summary = rec["summary"]
    fast_summary = fastest["summary"]

    rec_dur_str = _format_duration_compact(rec_summary["duration_seconds"])
    fast_dur_str = _format_duration_compact(fast_summary["duration_seconds"])
    delta_min = max(0, round((rec_summary["duration_seconds"] - fast_summary["duration_seconds"]) / 60))

    if rec_summary["has_no_travel"]:
        severity_status = "danger"
        headline = f"No-travel hazard on all corridors ({rec_summary['no_travel_miles']:.0f} mi impassable on {rec['code']})"
        subheadline = (
            f"{rec['code']} minimizes closure exposure vs. alternatives "
            f"({rec_summary['severe_miles']:.0f} severe mi, {rec_summary['high_miles']:.0f} high mi). Delay departure or lighten load."
        )
    elif rec["id"] == fastest_id:
        severity_status = "optimal"
        headline = f"Fastest route is also safest ({rec_dur_str})"
        subheadline = (
            f"{rec['code']} has {rec_summary['severe_miles']:.0f} severe mi and "
            f"{rec_summary['high_miles']:.0f} high mi across {rec['distance_miles']:.0f} total miles."
        )
    else:
        severity_status = "recommended"
        avoided_no_travel = max(
            0.0, fast_summary["no_travel_miles"] - rec_summary["no_travel_miles"]
        )
        avoided_severe = max(0.0, fast_summary["severe_miles"] - rec_summary["severe_miles"])
        avoided_high = max(0.0, fast_summary["high_miles"] - rec_summary["high_miles"])

        if avoided_no_travel > 0:
            avoid_phrase = f"avoids {avoided_no_travel:.0f} no-travel miles"
        elif avoided_severe > 0:
            avoid_phrase = f"avoids {avoided_severe:.0f} severe miles"
        elif avoided_high > 0:
            avoid_phrase = f"avoids {avoided_high:.0f} high-risk miles"
        else:
            avoid_phrase = "lowers overall corridor weather risk"

        headline = f"{delta_min} min longer · {avoid_phrase}"
        subheadline = (
            f"Recommended route vs. fastest ({rec_dur_str} vs. {fast_dur_str}), "
            f"with {rec_summary['severe_miles']:.0f} severe miles."
        )

    recommendation = {
        "recommended_code": rec["code"],
        "fastest_code": fastest["code"],
        "severity_status": severity_status,
        "headline": headline,
        "subheadline": subheadline,
        "delta_minutes": delta_min,
    }
    return ranked, recommendation
