from __future__ import annotations

import hashlib
from typing import Any

import httpx
from django.conf import settings
from django.core.cache import cache

from routing.domain.geometry import (
    compute_via_waypoints,
    cumulative_distances_miles,
    haversine_miles,
)
from routing.domain.validators import validate_finite_float, validate_route_coordinates

METERS_TO_MILES = 0.000621371192


class DirectionsError(Exception):
    pass


def _extract_osrm_steps(route: dict[str, Any]) -> tuple[list[tuple[float, str]], list[tuple[float, float]]]:
    markers: list[tuple[float, str]] = []
    timings: list[tuple[float, float]] = [(0.0, 0.0)]
    cum_miles = 0.0
    cum_sec = 0.0
    for leg in route.get("legs", []):
        for step in leg.get("steps", []):
            dist_mi = float(step.get("distance", 0.0)) * METERS_TO_MILES
            dur_s = float(step.get("duration", 0.0))
            ref = str(step.get("ref") or "").strip()
            name = str(step.get("name") or "").strip()
            label = ""
            if ref and name:
                label = f"{ref} / {name}"
            elif ref:
                label = ref
            elif name:
                label = name
            if label and dist_mi >= 0.5:
                markers.append((round(cum_miles + dist_mi / 2.0, 1), label[:48]))
            cum_miles += dist_mi
            cum_sec += dur_s
            if dist_mi > 0 or dur_s > 0:
                timings.append((cum_miles, cum_sec))
    return markers, timings


def _is_distinct_route(candidate: dict[str, Any], existing: list[dict[str, Any]]) -> bool:
    cand_coords = candidate["coords"]
    if not cand_coords:
        return False
    cand_mid = cand_coords[len(cand_coords) // 2]
    for route in existing:
        other_coords = route["coords"]
        if not other_coords:
            continue
        other_mid = other_coords[len(other_coords) // 2]
        sep = haversine_miles(cand_mid[1], cand_mid[0], other_mid[1], other_mid[0])
        if sep < 4.5 and abs(candidate["distance_miles"] - route["distance_miles"]) < 5.0:
            return False
    return True


def _fetch_osrm_single(
    client: httpx.Client,
    waypoints: list[list[float]],
    alternatives: bool = True,
) -> list[dict[str, Any]]:
    coord_str = ";".join(f"{pt[0]:.5f},{pt[1]:.5f}" for pt in waypoints)
    url = f"{settings.OSRM_BASE_URL}/route/v1/driving/{coord_str}"
    params = {
        "alternatives": "3" if alternatives else "false",
        "overview": "full",
        "geometries": "geojson",
        "steps": "true",
    }
    resp = client.get(url, params=params)
    resp.raise_for_status()
    payload = resp.json()
    if payload.get("code") != "Ok":
        return []

    parsed: list[dict[str, Any]] = []
    for raw in payload.get("routes", []):
        coords = validate_route_coordinates((raw.get("geometry") or {}).get("coordinates"))
        if len(coords) < 2:
            continue
        raw_dist = validate_finite_float(raw.get("distance"), min_val=0.0)
        dist_miles = raw_dist * METERS_TO_MILES if raw_dist is not None else 0.0
        if dist_miles <= 0:
            dist_miles = cumulative_distances_miles(coords)[-1]
        if dist_miles <= 0.05:
            continue
        duration_sec = validate_finite_float(raw.get("duration"), min_val=0.0) or 0.0
        markers, timings = _extract_osrm_steps(raw)
        parsed.append(
            {
                "coords": coords,
                "distance_miles": round(dist_miles, 1),
                "duration_seconds": round(duration_sec),
                "step_markers": markers,
                "step_timings": timings,
            }
        )
    return parsed


def _fetch_ors_routes(client: httpx.Client, origin: list[float], dest: list[float]) -> list[dict[str, Any]]:
    url = "https://api.openrouteservice.org/v2/directions/driving-hgv/geojson"
    headers = {"Authorization": settings.ORS_API_KEY, "Content-Type": "application/json"}
    body: dict[str, Any] = {
        "coordinates": [origin, dest],
        "alternative_routes": {"target_count": 3, "share_factor": 0.6, "weight_factor": 1.6},
        "instructions": True,
    }
    resp = client.post(url, json=body, headers=headers)
    resp.raise_for_status()
    payload = resp.json()
    parsed: list[dict[str, Any]] = []
    for feat in payload.get("features", []):
        coords = validate_route_coordinates((feat.get("geometry") or {}).get("coordinates"))
        summary = (feat.get("properties") or {}).get("summary") or {}
        if len(coords) < 2:
            continue
        raw_dist = validate_finite_float(summary.get("distance"), min_val=0.0)
        dist_miles = raw_dist * METERS_TO_MILES if raw_dist is not None else 0.0
        if dist_miles <= 0.05:
            continue
        duration_sec = validate_finite_float(summary.get("duration"), min_val=0.0) or 0.0
        parsed.append(
            {
                "coords": coords,
                "distance_miles": round(dist_miles, 1),
                "duration_seconds": round(duration_sec),
                "step_markers": [],
                "step_timings": [],
            }
        )
    return parsed


def _fetch_mapbox_routes(client: httpx.Client, origin: list[float], dest: list[float]) -> list[dict[str, Any]]:
    coord_str = f"{origin[0]:.5f},{origin[1]:.5f};{dest[0]:.5f},{dest[1]:.5f}"
    url = f"https://api.mapbox.com/directions/v5/mapbox/driving/{coord_str}"
    resp = client.get(
        url,
        params={
            "alternatives": "true",
            "geometries": "geojson",
            "overview": "full",
            "steps": "true",
            "access_token": settings.MAPBOX_ACCESS_TOKEN,
        },
    )
    resp.raise_for_status()
    payload = resp.json()
    parsed: list[dict[str, Any]] = []
    for raw in payload.get("routes", []):
        coords = validate_route_coordinates((raw.get("geometry") or {}).get("coordinates"))
        if len(coords) < 2:
            continue
        raw_dist = validate_finite_float(raw.get("distance"), min_val=0.0)
        dist_miles = raw_dist * METERS_TO_MILES if raw_dist is not None else 0.0
        if dist_miles <= 0.05:
            continue
        duration_sec = validate_finite_float(raw.get("duration"), min_val=0.0) or 0.0
        markers, timings = _extract_osrm_steps(raw)
        parsed.append(
            {
                "coords": coords,
                "distance_miles": round(dist_miles, 1),
                "duration_seconds": round(duration_sec),
                "step_markers": markers,
                "step_timings": timings,
            }
        )
    return parsed


def fetch_three_routes(origin: dict[str, Any], dest: dict[str, Any]) -> list[dict[str, Any]]:
    o_pt = [float(origin["lng"]), float(origin["lat"])]
    d_pt = [float(dest["lng"]), float(dest["lat"])]
    cache_key = "dirs:" + hashlib.sha256(
        f"{o_pt[0]:.4f},{o_pt[1]:.4f}->{d_pt[0]:.4f},{d_pt[1]:.4f}".encode()
    ).hexdigest()[:24]

    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    routes: list[dict[str, Any]] = []
    try:
        with httpx.Client(timeout=15.0) as client:
            if settings.ORS_API_KEY:
                try:
                    routes = _fetch_ors_routes(client, o_pt, d_pt)
                except Exception:
                    routes = []

            if not routes and settings.MAPBOX_ACCESS_TOKEN:
                try:
                    routes = _fetch_mapbox_routes(client, o_pt, d_pt)
                except Exception:
                    routes = []

            if not routes:
                routes = _fetch_osrm_single(client, [o_pt, d_pt], alternatives=True)

            # Probe perpendicular via-waypoints if provider returned fewer than 3 distinct roads
            if routes and len(routes) < 3:
                for via in compute_via_waypoints(o_pt, d_pt):
                    if len(routes) >= 3:
                        break
                    try:
                        alt_candidates = _fetch_osrm_single(
                            client, [o_pt, via, d_pt], alternatives=False
                        )
                        for cand in alt_candidates:
                            if _is_distinct_route(cand, routes):
                                routes.append(cand)
                                break
                    except Exception:
                        continue
    except httpx.HTTPError as exc:
        raise DirectionsError(f"Routing service request failed: {exc}") from exc

    if not routes:
        raise DirectionsError("No drivable routes returned by routing provider.")

    # Return honest distinct route count (up to 3) — never invent duplicate clones
    deduped: list[dict[str, Any]] = []
    for candidate in routes:
        if len(deduped) == 0 or _is_distinct_route(candidate, deduped):
            deduped.append(candidate)
        if len(deduped) >= 3:
            break

    for idx, route in enumerate(deduped):
        route["id"] = f"route-{idx + 1}"

    cache.set(cache_key, deduped, timeout=1800)
    return deduped
