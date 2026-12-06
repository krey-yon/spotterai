from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.request import Request
from rest_framework.response import Response

from .geometry import build_corridor_grid, build_route_segments, sample_route_checkpoints
from .risk import (
    evaluate_checkpoint_risk,
    rank_routes,
    summarize_route_risk,
    unknown_checkpoint_risk,
)
from .serializers import AnalyzeRoutesRequestSerializer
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


@api_view(["GET"])
def health_view(_request: Request) -> Response:
    return Response(
        {
            "status": "ok",
            "service": "route-weather-api",
            "timestamp_utc": datetime.now(UTC).isoformat(),
        }
    )


@api_view(["GET"])
def geocode_view(request: Request) -> Response:
    q = str(request.query_params.get("q", "")).strip()
    if len(q) < 2:
        return Response({"results": []})
    try:
        limit = min(8, max(1, int(request.query_params.get("limit", 5))))
    except ValueError:
        limit = 5
    results = geocode_query(q, limit=limit)
    return Response({"results": results})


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


@api_view(["POST"])
def analyze_routes_view(request: Request) -> Response:
    serializer = AnalyzeRoutesRequestSerializer(data=request.data)
    if not serializer.is_valid():
        return Response(
            {"error": "Invalid request parameters.", "details": serializer.errors},
            status=status.HTTP_400_BAD_REQUEST,
        )

    data = serializer.validated_data
    try:
        origin = resolve_location(data["origin"])
        destination = resolve_location(data["destination"])
    except GeocodingError as exc:
        return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

    departure_utc: datetime = data["departure_time"]
    load_weight_lbs: float = float(data["load_weight_lbs"])
    interval_miles: int = int(data["interval_miles"])
    mode: str = data["mode"]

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
        return Response(payload, status=status.HTTP_200_OK)

    try:
        payload = _analyze_live_routes(
            origin=origin,
            destination=destination,
            departure_utc=departure_utc,
            load_weight_lbs=load_weight_lbs,
            interval_miles=interval_miles,
        )
        return Response(payload, status=status.HTTP_200_OK)
    except (DirectionsError, WeatherError, ValueError) as exc:
        return Response(
            {
                "error": str(exc),
                "code": "UPSTREAM_UNAVAILABLE",
                "hint": "Switch to Demo data mode or retry once external routing/weather APIs respond.",
            },
            status=status.HTTP_502_BAD_GATEWAY,
        )
