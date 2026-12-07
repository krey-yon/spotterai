from __future__ import annotations

import hashlib
import json
import math
from datetime import UTC, datetime
from typing import Any

from django.core.cache import cache
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.request import Request
from rest_framework.response import Response

from .errors import api_error_response, attach_contract_headers
from .geometry import build_corridor_grid, build_route_segments, sample_route_checkpoints
from .risk import (
    evaluate_checkpoint_risk,
    rank_routes,
    summarize_route_risk,
    unknown_checkpoint_risk,
)
from .schema import build_openapi_schema
from .serializers import AnalyzeRoutesRequestSerializer, GeocodeQuerySerializer
from .services import (
    DirectionsError,
    GeocodingError,
    WeatherError,
    analyze_demo_routes,
    build_heatmap_frames,
    fetch_batched_weather,
    fetch_three_routes,
    geocode_query,
    match_weather_at_eta,
    resolve_location,
)

IDEMPOTENCY_IN_PROGRESS_TTL = 600
IDEMPOTENCY_RESULT_TTL = 3600


@api_view(["GET"])
def health_view(_request: Request) -> Response:
    resp = Response(
        {
            "status": "ok",
            "service": "route-weather-api",
            "timestamp_utc": datetime.now(UTC).isoformat(),
        }
    )
    return attach_contract_headers(resp)


@api_view(["GET"])
def schema_view(_request: Request) -> Response:
    resp = Response(build_openapi_schema(), status=status.HTTP_200_OK)
    resp["Cache-Control"] = "public, max-age=3600"
    return attach_contract_headers(resp)


@api_view(["GET"])
def geocode_view(request: Request) -> Response:
    serializer = GeocodeQuerySerializer(data=request.query_params)
    if not serializer.is_valid():
        return api_error_response(
            "VALIDATION_ERROR",
            "Invalid location search parameters.",
            status.HTTP_400_BAD_REQUEST,
            details=serializer.errors,
        )

    params = serializer.validated_data
    q: str = params["q"]
    page: int = params["page"]
    page_size: int = params["effective_page_size"]

    if len(q) < 2:
        resp = Response(
            {
                "results": [],
                "pagination": {
                    "page": page,
                    "page_size": page_size,
                    "total_items": 0,
                    "total_pages": 0,
                    "has_more": False,
                },
            }
        )
        resp["Cache-Control"] = "public, max-age=300"
        return attach_contract_headers(resp)

    fetch_limit = min(24, page * page_size + 1)
    all_results = geocode_query(q, limit=fetch_limit)
    total_items = len(all_results)
    start = (page - 1) * page_size
    sliced = all_results[start : start + page_size]
    total_pages = math.ceil(total_items / page_size) if total_items > 0 else 0

    resp = Response(
        {
            "results": sliced,
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total_items": total_items,
                "total_pages": total_pages,
                "has_more": page < total_pages,
            },
        }
    )
    resp["Cache-Control"] = "public, max-age=900"
    return attach_contract_headers(resp)


def _analyze_live_routes(
    origin: dict[str, Any],
    destination: dict[str, Any],
    departure_utc: datetime,
    load_weight_lbs: float,
    interval_miles: int,
) -> dict[str, Any]:
    raw_routes = fetch_three_routes(origin, destination)

    all_geoms = [r["coords"] for r in raw_routes]
    corridor_points = build_corridor_grid(all_geoms, max_points=60)

    route_checkpoints: list[list[dict[str, Any]]] = []
    checkpoint_coords: list[list[float]] = []

    for r in raw_routes:
        cps = sample_route_checkpoints(
            coords=r["coords"],
            total_duration_seconds=r["duration_seconds"],
            interval_miles=interval_miles,
            departure_dt=departure_utc,
            origin_name=origin["name"],
            dest_name=destination["name"],
            step_markers=r.get("step_markers"),
            reported_distance_miles=r["distance_miles"],
            step_timings=r.get("step_timings"),
        )
        route_checkpoints.append(cps)
        for cp in cps:
            checkpoint_coords.append([cp["lng"], cp["lat"]])

    combined_points = checkpoint_coords + corridor_points
    weather_series = fetch_batched_weather(combined_points, departure_utc)

    cp_offset = 0
    analyzed_routes: list[dict[str, Any]] = []
    for r, cps in zip(raw_routes, route_checkpoints, strict=True):
        for cp in cps:
            series = weather_series[cp_offset]
            cp_offset += 1
            eta_dt = datetime.fromisoformat(cp["eta_utc"])
            wx = match_weather_at_eta(series, eta_dt)
            if wx.get("missing"):
                cp.update(
                    {
                        "wind_mph": None,
                        "wind_dir": "—",
                        "rain_in_hr": None,
                        "snow_in_hr": None,
                        "temp_f": wx.get("temp_f"),
                    }
                )
                cp.update(unknown_checkpoint_risk())
            else:
                risk = evaluate_checkpoint_risk(
                    wx["wind_mph"],
                    wx["rain_in_hr"],
                    wx["snow_in_hr"],
                    load_weight_lbs,
                )
                cp.update(
                    {
                        "wind_mph": wx["wind_mph"],
                        "wind_dir": wx["wind_dir"],
                        "rain_in_hr": wx["rain_in_hr"],
                        "snow_in_hr": wx["snow_in_hr"],
                        "temp_f": wx["temp_f"],
                    }
                )
                cp.update(risk.to_dict())

        summary = summarize_route_risk(cps, r["distance_miles"], r["duration_seconds"])
        segments_geojson = build_route_segments(r["coords"], cps)
        analyzed_routes.append(
            {
                "id": r["id"],
                "distance_miles": r["distance_miles"],
                "duration_seconds": r["duration_seconds"],
                "geometry": {"type": "LineString", "coordinates": r["coords"]},
                "segments_geojson": segments_geojson,
                "checkpoints": cps,
                "summary": summary,
            }
        )

    corridor_series = weather_series[len(checkpoint_coords) :]
    heatmap_frames = build_heatmap_frames(
        corridor_points, corridor_series, departure_utc, load_weight_lbs
    )
    ranked_routes, recommendation = rank_routes(analyzed_routes)

    return {
        "mode": "live",
        "rules_version": "spotter-v1",
        "routes_requested": 3,
        "routes_returned": len(ranked_routes),
        "origin": origin,
        "destination": destination,
        "departure_utc": departure_utc.isoformat(),
        "load_weight_lbs": load_weight_lbs,
        "interval_miles": interval_miles,
        "recommendation": recommendation,
        "routes": ranked_routes,
        "heatmap_frames": heatmap_frames,
    }


def _canonical_request_hash(data: dict[str, Any]) -> str:
    canonical = {
        "origin": data["origin"],
        "destination": data["destination"],
        "departure_time": data["departure_time"].astimezone(UTC).isoformat(),
        "load_weight_lbs": float(data["load_weight_lbs"]),
        "interval_miles": int(data["interval_miles"]),
        "mode": data["mode"],
    }
    encoded = json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(encoded).hexdigest()


@api_view(["POST"])
def analyze_routes_view(request: Request) -> Response:
    raw_idem_key = request.headers.get("Idempotency-Key")
    idem_key: str | None = None
    if raw_idem_key is not None:
        cleaned_key = raw_idem_key.strip()
        if not cleaned_key or len(cleaned_key) > 128:
            return api_error_response(
                "VALIDATION_ERROR",
                "Idempotency-Key header must be a non-empty string up to 128 characters.",
                status.HTTP_400_BAD_REQUEST,
            )
        idem_key = cleaned_key

    serializer = AnalyzeRoutesRequestSerializer(data=request.data)
    if not serializer.is_valid():
        return api_error_response(
            "VALIDATION_ERROR",
            "Invalid request parameters.",
            status.HTTP_400_BAD_REQUEST,
            details=serializer.errors,
        )

    data = serializer.validated_data
    mode: str = data["mode"]
    idem_cache_key: str | None = None
    req_hash: str | None = None

    if idem_key is not None:
        req_hash = _canonical_request_hash(data)
        key_digest = hashlib.sha256(idem_key.encode()).hexdigest()[:32]
        idem_cache_key = f"idem:route-analysis:{key_digest}"
        claimed = cache.add(
            idem_cache_key,
            {"state": "in_progress", "request_hash": req_hash},
            timeout=IDEMPOTENCY_IN_PROGRESS_TTL,
        )
        if not claimed:
            existing = cache.get(idem_cache_key)
            if existing is not None:
                if existing.get("request_hash") != req_hash:
                    return api_error_response(
                        "IDEMPOTENCY_KEY_REUSED",
                        "Idempotency-Key reused with a different request payload.",
                        status.HTTP_422_UNPROCESSABLE_ENTITY,
                    )
                if existing.get("state") == "in_progress":
                    return api_error_response(
                        "IDEMPOTENCY_IN_PROGRESS",
                        "A request with this Idempotency-Key is already in progress.",
                        status.HTTP_409_CONFLICT,
                    )
                if existing.get("state") == "succeeded" and isinstance(existing.get("body"), dict):
                    replay_resp = Response(existing["body"], status=status.HTTP_200_OK)
                    replay_resp["X-Idempotent-Replayed"] = "true"
                    replay_resp["Cache-Control"] = (
                        "public, max-age=3600" if mode == "demo" else "private, max-age=300"
                    )
                    return attach_contract_headers(replay_resp)

    try:
        origin = resolve_location(data["origin"])
        destination = resolve_location(data["destination"])
    except GeocodingError as exc:
        if idem_cache_key:
            cache.delete(idem_cache_key)
        return api_error_response(
            "GEOCODING_FAILED",
            str(exc),
            status.HTTP_400_BAD_REQUEST,
        )

    departure_utc: datetime = data["departure_time"]
    load_weight_lbs: float = float(data["load_weight_lbs"])
    interval_miles: int = int(data["interval_miles"])

    if mode == "demo":
        payload = analyze_demo_routes(
            origin=origin,
            destination=destination,
            departure_utc=departure_utc,
            load_weight_lbs=load_weight_lbs,
            interval_miles=interval_miles,
        )
        payload["rules_version"] = "spotter-v1"
        payload["routes_requested"] = 3
        payload["routes_returned"] = len(payload["routes"])
    else:
        try:
            payload = _analyze_live_routes(
                origin=origin,
                destination=destination,
                departure_utc=departure_utc,
                load_weight_lbs=load_weight_lbs,
                interval_miles=interval_miles,
            )
        except (DirectionsError, WeatherError, ValueError) as exc:
            if idem_cache_key:
                cache.delete(idem_cache_key)
            return api_error_response(
                "UPSTREAM_UNAVAILABLE",
                str(exc),
                status.HTTP_502_BAD_GATEWAY,
                hint="Switch to Demo data mode or retry once external routing/weather APIs respond.",
            )

    if idem_cache_key and req_hash:
        cache.set(
            idem_cache_key,
            {"state": "succeeded", "request_hash": req_hash, "body": payload},
            timeout=IDEMPOTENCY_RESULT_TTL,
        )

    resp = Response(payload, status=status.HTTP_200_OK)
    resp["Cache-Control"] = (
        "public, max-age=3600" if mode == "demo" else "private, max-age=300"
    )
    return attach_contract_headers(resp)
