from __future__ import annotations

import hashlib
from typing import Any

import httpx
from django.conf import settings
from django.core.cache import cache

US_CITY_FALLBACKS: list[dict[str, Any]] = [
    {"name": "Trenton, NJ", "label": "Trenton, NJ", "lng": -74.7429, "lat": 40.2171},
    {"name": "Buffalo, NY", "label": "Buffalo, NY", "lng": -78.8784, "lat": 42.8864},
    {"name": "Newark, NJ", "label": "Newark, NJ", "lng": -74.1724, "lat": 40.7357},
    {"name": "Philadelphia, PA", "label": "Philadelphia, PA", "lng": -75.1652, "lat": 39.9526},
    {"name": "Scranton, PA", "label": "Scranton, PA", "lng": -75.6624, "lat": 41.4090},
    {"name": "Binghamton, NY", "label": "Binghamton, NY", "lng": -75.9180, "lat": 42.0987},
    {"name": "Syracuse, NY", "label": "Syracuse, NY", "lng": -76.1474, "lat": 43.0481},
    {"name": "Rochester, NY", "label": "Rochester, NY", "lng": -77.6109, "lat": 43.1566},
    {"name": "Pittsburgh, PA", "label": "Pittsburgh, PA", "lng": -79.9959, "lat": 40.4406},
    {"name": "Cleveland, OH", "label": "Cleveland, OH", "lng": -81.6944, "lat": 41.4993},
    {"name": "Chicago, IL", "label": "Chicago, IL", "lng": -87.6298, "lat": 41.8781},
    {"name": "Detroit, MI", "label": "Detroit, MI", "lng": -83.0458, "lat": 42.3314},
    {"name": "Minneapolis, MN", "label": "Minneapolis, MN", "lng": -93.2650, "lat": 44.9778},
    {"name": "Denver, CO", "label": "Denver, CO", "lng": -104.9903, "lat": 39.7392},
    {"name": "Salt Lake City, UT", "label": "Salt Lake City, UT", "lng": -111.8910, "lat": 40.7608},
    {"name": "Seattle, WA", "label": "Seattle, WA", "lng": -122.3321, "lat": 47.6062},
    {"name": "Dallas, TX", "label": "Dallas, TX", "lng": -96.7970, "lat": 32.7767},
    {"name": "Atlanta, GA", "label": "Atlanta, GA", "lng": -84.3880, "lat": 33.7490},
    {"name": "Boston, MA", "label": "Boston, MA", "lng": -71.0589, "lat": 42.3601},
    {"name": "Albany, NY", "label": "Albany, NY", "lng": -73.7562, "lat": 42.6526},
    {"name": "New York, NY", "label": "New York, NY", "lng": -74.0060, "lat": 40.7128},
    {"name": "Joliet, IL", "label": "Joliet, IL", "lng": -88.0817, "lat": 41.5250},
    {"name": "Champaign, IL", "label": "Champaign, IL", "lng": -88.2434, "lat": 40.1164},
    {"name": "Woodruff, SC", "label": "Woodruff, SC", "lng": -82.0373, "lat": 34.7393},
    {"name": "Athens, TN", "label": "Athens, TN", "lng": -84.5930, "lat": 35.4429},
    {"name": "Aberdeen, WA", "label": "Aberdeen, WA", "lng": -123.8157, "lat": 46.9754},
    {"name": "Athol, ID", "label": "Athol, ID", "lng": -116.7074, "lat": 47.9463},
]

US_STATE_ABBR = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR",
    "California": "CA", "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE",
    "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID",
    "Illinois": "IL", "Indiana": "IN", "Iowa": "IA", "Kansas": "KS",
    "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD",
    "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS",
    "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV",
    "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY",
    "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK",
    "Oregon": "OR", "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC",
    "South Dakota": "SD", "Tennessee": "TN", "Texas": "TX", "Utah": "UT",
    "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV",
    "Wisconsin": "WI", "Wyoming": "WY",
}


class GeocodingError(Exception):
    pass


def _format_photon_feature(feature: dict[str, Any]) -> dict[str, Any] | None:
    props = feature.get("properties") or {}
    coords = (feature.get("geometry") or {}).get("coordinates") or []
    if len(coords) < 2:
        return None
    name = props.get("name") or props.get("city") or props.get("county")
    state = props.get("state")
    country = props.get("countrycode") or props.get("country")
    if not name:
        return None
    state_short = US_STATE_ABBR.get(state, state) if state else None
    if state_short:
        label = f"{name}, {state_short}"
    elif country:
        label = f"{name}, {country}"
    else:
        label = name
    return {
        "name": label,
        "label": label,
        "lng": round(float(coords[0]), 5),
        "lat": round(float(coords[1]), 5),
    }


def _match_fallback_cities(query: str, limit: int) -> list[dict[str, Any]]:
    q = query.strip().lower()
    if not q:
        return []
    matches = [c for c in US_CITY_FALLBACKS if q in c["label"].lower()]
    return matches[:limit]


def geocode_query(query: str, limit: int = 5) -> list[dict[str, Any]]:
    cleaned = query.strip()
    if len(cleaned) < 2:
        return []

    cache_key = "geocode:" + hashlib.sha256(f"{cleaned.lower()}:{limit}".encode()).hexdigest()[:24]
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    results: list[dict[str, Any]] = []
    headers = {"User-Agent": "RouteWeatherTruckApp/1.0"}

    # 1. OpenRouteService Geocode if configured
    if settings.ORS_API_KEY:
        try:
            with httpx.Client(timeout=8.0) as client:
                resp = client.get(
                    "https://api.openrouteservice.org/geocode/search",
                    params={
                        "api_key": settings.ORS_API_KEY,
                        "text": cleaned,
                        "size": limit,
                        "boundary.country": "US,CA",
                    },
                    headers=headers,
                )
                resp.raise_for_status()
                for feat in resp.json().get("features", []):
                    coords = (feat.get("geometry") or {}).get("coordinates") or []
                    props = feat.get("properties") or {}
                    label = props.get("label") or props.get("name")
                    if label and len(coords) >= 2:
                        results.append(
                            {
                                "name": label,
                                "label": label,
                                "lng": round(float(coords[0]), 5),
                                "lat": round(float(coords[1]), 5),
                            }
                        )
        except Exception:
            results = []

    # 2. Photon (Komoot OpenStreetMap) primary zero-key geocoder
    if not results:
        try:
            with httpx.Client(timeout=8.0) as client:
                resp = client.get(
                    f"{settings.PHOTON_BASE_URL}/api/",
                    params={"q": cleaned, "limit": limit, "lang": "en"},
                    headers=headers,
                )
                resp.raise_for_status()
                seen: set[str] = set()
                for feat in resp.json().get("features", []):
                    formatted = _format_photon_feature(feat)
                    if formatted and formatted["label"] not in seen:
                        seen.add(formatted["label"])
                        results.append(formatted)
        except Exception:
            results = []

    # 3. Nominatim fallback
    if not results:
        try:
            with httpx.Client(timeout=8.0) as client:
                resp = client.get(
                    f"{settings.NOMINATIM_BASE_URL}/search",
                    params={"q": cleaned, "format": "jsonv2", "limit": limit},
                    headers=headers,
                )
                resp.raise_for_status()
                for item in resp.json():
                    display = item.get("display_name", "")
                    parts = [p.strip() for p in display.split(",")]
                    short_label = ", ".join(parts[:2]) if len(parts) >= 2 else display
                    results.append(
                        {
                            "name": short_label,
                            "label": short_label,
                            "lng": round(float(item["lon"]), 5),
                            "lat": round(float(item["lat"]), 5),
                        }
                    )
        except Exception:
            results = []

    # 4. Built-in freight city fallback if upstream geocoders unreachable
    if not results:
        results = _match_fallback_cities(cleaned, limit)

    if results:
        cache.set(cache_key, results, timeout=3600)
    return results[:limit]


def resolve_location(value: str | dict[str, Any]) -> dict[str, Any]:
    if isinstance(value, dict):
        lng = value.get("lng")
        lat = value.get("lat")
        name = str(value.get("name") or value.get("label") or "").strip()
        if lng is not None and lat is not None:
            return {
                "name": name or f"{float(lat):.3f}, {float(lng):.3f}",
                "lng": float(lng),
                "lat": float(lat),
            }
        if name:
            value = name

    if not isinstance(value, str) or not value.strip():
        raise GeocodingError("Location name or coordinates are required.")

    fallback = _match_fallback_cities(value, 1)
    if fallback and fallback[0]["label"].lower() == value.strip().lower():
        return fallback[0]

    matches = geocode_query(value, limit=1)
    if not matches:
        raise GeocodingError(f"Could not geocode location: {value}")
    return matches[0]
