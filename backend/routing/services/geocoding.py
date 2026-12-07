from __future__ import annotations

import hashlib
import re
import unicodedata
from typing import Any

import httpx
from django.conf import settings
from django.core.cache import cache

from routing.domain.validators import sanitize_text, validate_lng_lat

US_CITY_FALLBACKS: list[dict[str, Any]] = [
    {"name": "Trenton, NJ", "label": "Trenton, NJ", "subtitle": "Mercer County, New Jersey, US", "place_type": "City", "lng": -74.7429, "lat": 40.2171},
    {"name": "Buffalo, NY", "label": "Buffalo, NY", "subtitle": "Erie County, New York, US", "place_type": "City", "lng": -78.8784, "lat": 42.8864},
    {"name": "Newark, NJ", "label": "Newark, NJ", "subtitle": "Essex County, New Jersey, US", "place_type": "City", "lng": -74.1724, "lat": 40.7357},
    {"name": "Philadelphia, PA", "label": "Philadelphia, PA", "subtitle": "Philadelphia County, Pennsylvania, US", "place_type": "City", "lng": -75.1652, "lat": 39.9526},
    {"name": "Scranton, PA", "label": "Scranton, PA", "subtitle": "Lackawanna County, Pennsylvania, US", "place_type": "City", "lng": -75.6624, "lat": 41.4090},
    {"name": "Binghamton, NY", "label": "Binghamton, NY", "subtitle": "Broome County, New York, US", "place_type": "City", "lng": -75.9180, "lat": 42.0987},
    {"name": "Syracuse, NY", "label": "Syracuse, NY", "subtitle": "Onondaga County, New York, US", "place_type": "City", "lng": -76.1474, "lat": 43.0481},
    {"name": "Rochester, NY", "label": "Rochester, NY", "subtitle": "Monroe County, New York, US", "place_type": "City", "lng": -77.6109, "lat": 43.1566},
    {"name": "Pittsburgh, PA", "label": "Pittsburgh, PA", "subtitle": "Allegheny County, Pennsylvania, US", "place_type": "City", "lng": -79.9959, "lat": 40.4406},
    {"name": "Cleveland, OH", "label": "Cleveland, OH", "subtitle": "Cuyahoga County, Ohio, US", "place_type": "City", "lng": -81.6944, "lat": 41.4993},
    {"name": "Chicago, IL", "label": "Chicago, IL", "subtitle": "Cook County, Illinois, US", "place_type": "City", "lng": -87.6298, "lat": 41.8781},
    {"name": "Detroit, MI", "label": "Detroit, MI", "subtitle": "Wayne County, Michigan, US", "place_type": "City", "lng": -83.0458, "lat": 42.3314},
    {"name": "Minneapolis, MN", "label": "Minneapolis, MN", "subtitle": "Hennepin County, Minnesota, US", "place_type": "City", "lng": -93.2650, "lat": 44.9778},
    {"name": "Denver, CO", "label": "Denver, CO", "subtitle": "Denver County, Colorado, US", "place_type": "City", "lng": -104.9903, "lat": 39.7392},
    {"name": "Salt Lake City, UT", "label": "Salt Lake City, UT", "subtitle": "Salt Lake County, Utah, US", "place_type": "City", "lng": -111.8910, "lat": 40.7608},
    {"name": "Seattle, WA", "label": "Seattle, WA", "subtitle": "King County, Washington, US", "place_type": "City", "lng": -122.3321, "lat": 47.6062},
    {"name": "Dallas, TX", "label": "Dallas, TX", "subtitle": "Dallas County, Texas, US", "place_type": "City", "lng": -96.7970, "lat": 32.7767},
    {"name": "Atlanta, GA", "label": "Atlanta, GA", "subtitle": "Fulton County, Georgia, US", "place_type": "City", "lng": -84.3880, "lat": 33.7490},
    {"name": "Boston, MA", "label": "Boston, MA", "subtitle": "Suffolk County, Massachusetts, US", "place_type": "City", "lng": -71.0589, "lat": 42.3601},
    {"name": "Albany, NY", "label": "Albany, NY", "subtitle": "Albany County, New York, US", "place_type": "City", "lng": -73.7562, "lat": 42.6526},
    {"name": "New York, NY", "label": "New York, NY", "subtitle": "New York County, New York, US", "place_type": "City", "lng": -74.0060, "lat": 40.7128},
    {"name": "Joliet, IL", "label": "Joliet, IL", "subtitle": "Will County, Illinois, US", "place_type": "City", "lng": -88.0817, "lat": 41.5250},
    {"name": "Champaign, IL", "label": "Champaign, IL", "subtitle": "Champaign County, Illinois, US", "place_type": "City", "lng": -88.2434, "lat": 40.1164},
    {"name": "Woodruff, SC", "label": "Woodruff, SC", "subtitle": "Spartanburg County, South Carolina, US", "place_type": "City", "lng": -82.0373, "lat": 34.7393},
    {"name": "Athens, TN", "label": "Athens, TN", "subtitle": "McMinn County, Tennessee, US", "place_type": "City", "lng": -84.5930, "lat": 35.4429},
    {"name": "Aberdeen, WA", "label": "Aberdeen, WA", "subtitle": "Grays Harbor County, Washington, US", "place_type": "City", "lng": -123.8157, "lat": 46.9754},
    {"name": "Athol, ID", "label": "Athol, ID", "subtitle": "Kootenai County, Idaho, US", "place_type": "City", "lng": -116.7074, "lat": 47.9463},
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


NORTH_AMERICA_BBOX = "-168.0,18.0,-52.0,72.0"

_SETTLEMENT_PLACE_TYPES = {
    "city",
    "town",
    "village",
    "hamlet",
    "locality",
    "district",
    "borough",
    "suburb",
    "county",
    "state",
    "administrative",
}


_SUSPICIOUS_QUERY_RE = re.compile(r"[<>;{}=`\x00]|--|/\*|\*/|%00")


def _is_suspicious_or_non_place_query(query: str) -> bool:
    if not query or not any(ch.isalpha() for ch in query):
        return True
    return bool(_SUSPICIOUS_QUERY_RE.search(query))


def _fold_accents(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


def _prefer_global_geocode(query: str) -> bool:
    lowered = query.lower()
    if any(ord(ch) > 127 for ch in query):
        return True
    intl_suffixes = (", uk", "united kingdom", ", gb", ", de", "germany", ", fr", "france")
    return any(token in lowered for token in intl_suffixes)


class GeocodingError(Exception):
    pass


def _normalize_place_type(raw: str | None) -> str:
    val = (raw or "").strip().lower()
    mapping = {
        "city": "City",
        "town": "Town",
        "village": "Town",
        "hamlet": "Town",
        "county": "County",
        "state": "State",
        "region": "State",
        "district": "Area",
        "locality": "Area",
        "borough": "Area",
        "suburb": "Area",
        "neighbourhood": "Area",
        "neighborhood": "Area",
        "aerodrome": "Airport",
        "airport": "Airport",
        "postcode": "Postal",
        "street": "Address",
        "house": "Address",
        "address": "Address",
    }
    return mapping.get(val, "Place")


def _build_subtitle(name: str, parts: list[str | None]) -> str:
    name_cmp = name.strip().lower()
    seen: set[str] = {name_cmp}
    cleaned_parts: list[str] = []
    for raw in parts:
        part = (raw or "").strip()
        if not part:
            continue
        key = part.lower()
        if key in seen:
            continue
        seen.add(key)
        cleaned_parts.append(part)
    return ", ".join(cleaned_parts)


def _format_photon_feature(feature: dict[str, Any]) -> tuple[int, dict[str, Any]] | None:
    props = feature.get("properties") or {}
    coords = (feature.get("geometry") or {}).get("coordinates") or []
    if len(coords) < 2:
        return None
    pair = validate_lng_lat(coords[0], coords[1])
    if pair is None:
        return None
    raw_name = props.get("name") or props.get("city") or props.get("county")
    name = sanitize_text(raw_name, 120) if raw_name else ""
    state = sanitize_text(props.get("state"), 80) if props.get("state") else None
    county = sanitize_text(props.get("county"), 80) if props.get("county") else None
    country_code = sanitize_text(props.get("countrycode"), 16) if props.get("countrycode") else None
    country = country_code or (sanitize_text(props.get("country"), 80) if props.get("country") else None)
    if not name:
        return None

    state_short = US_STATE_ABBR.get(state, state) if state else None
    if state_short and name.lower() != state_short.lower() and name.lower() != str(state).lower():
        label = sanitize_text(f"{name}, {state_short}", 160)
    elif country and name.lower() != str(country).lower():
        label = sanitize_text(f"{name}, {country}", 160)
    else:
        label = name

    subtitle = sanitize_text(
        _build_subtitle(name, [county, state, country_code.upper() if country_code else props.get("country")]),
        160,
    )
    raw_type = props.get("type") or props.get("osm_value")
    place_type = _normalize_place_type(raw_type)
    tier = 0 if str(raw_type or "").strip().lower() in _SETTLEMENT_PLACE_TYPES else 1

    return tier, {
        "name": label,
        "label": label,
        "subtitle": subtitle,
        "place_type": place_type,
        "lng": round(pair[0], 5),
        "lat": round(pair[1], 5),
    }


def _format_nominatim_item(item: dict[str, Any]) -> dict[str, Any] | None:
    pair = validate_lng_lat(item.get("lon"), item.get("lat"))
    if pair is None:
        return None
    lng = round(pair[0], 5)
    lat = round(pair[1], 5)

    addr = item.get("address") or {}
    display = sanitize_text(item.get("display_name") or "", 200)
    raw_primary = (
        addr.get("city")
        or addr.get("town")
        or addr.get("village")
        or addr.get("hamlet")
        or item.get("name")
        or (display.split(",")[0].strip() if display else "")
    )
    primary = sanitize_text(raw_primary, 120) if raw_primary else ""
    if not primary:
        return None

    state = sanitize_text(addr.get("state"), 80) if addr.get("state") else None
    county = sanitize_text(addr.get("county"), 80) if addr.get("county") else None
    country_code = addr.get("country_code")
    country_upper = (
        sanitize_text(str(country_code).upper(), 16)
        if country_code
        else (sanitize_text(addr.get("country"), 80) if addr.get("country") else None)
    )
    state_short = US_STATE_ABBR.get(state, state) if state else None

    if state_short and primary.lower() != state_short.lower():
        label = sanitize_text(f"{primary}, {state_short}", 160)
    elif country_upper and primary.lower() != str(country_upper).lower():
        label = sanitize_text(f"{primary}, {country_upper}", 160)
    else:
        parts = [p.strip() for p in display.split(",") if p.strip()]
        label = sanitize_text(", ".join(parts[:2]) if len(parts) >= 2 else primary, 160)

    subtitle = sanitize_text(_build_subtitle(primary, [county, state, country_upper]), 160)
    place_type = _normalize_place_type(item.get("addresstype") or item.get("type"))
    return {
        "name": label,
        "label": label,
        "subtitle": subtitle,
        "place_type": place_type,
        "lng": lng,
        "lat": lat,
    }


def _match_fallback_cities(query: str, limit: int) -> list[dict[str, Any]]:
    q = query.strip().lower()
    if not q:
        return []
    prefix_matches = [c for c in US_CITY_FALLBACKS if c["label"].lower().startswith(q)]
    substring_matches = [
        c
        for c in US_CITY_FALLBACKS
        if not c["label"].lower().startswith(q)
        and (q in c["label"].lower() or q in str(c.get("subtitle", "")).lower())
    ]
    return (prefix_matches + substring_matches)[:limit]


def _append_unique(
    results: list[dict[str, Any]],
    seen: set[str],
    item: dict[str, Any],
) -> None:
    key = item["label"].strip().lower()
    if key and key not in seen:
        seen.add(key)
        results.append(item)


def _fetch_photon_features(
    client: httpx.Client,
    cleaned: str,
    limit: int,
    headers: dict[str, str],
    bbox: str | None,
) -> list[dict[str, Any]]:
    params: dict[str, Any] = {"q": cleaned, "limit": max(limit * 2, 10), "lang": "en"}
    if bbox:
        params["bbox"] = bbox
    resp = client.get(f"{settings.PHOTON_BASE_URL}/api/", params=params, headers=headers)
    resp.raise_for_status()
    parsed: list[tuple[int, int, dict[str, Any]]] = []
    for idx, feat in enumerate(resp.json().get("features", [])):
        res = _format_photon_feature(feat)
        if res:
            tier, item = res
            parsed.append((tier, idx, item))
    parsed.sort(key=lambda entry: (entry[0], entry[1]))
    deduped: list[dict[str, Any]] = []
    seen: set[str] = set()
    for _, _, item in parsed:
        _append_unique(deduped, seen, item)
    return deduped


def _fetch_nominatim_items(
    client: httpx.Client,
    cleaned: str,
    limit: int,
    headers: dict[str, str],
    countrycodes: str | None,
) -> list[dict[str, Any]]:
    params: dict[str, Any] = {
        "q": cleaned,
        "format": "jsonv2",
        "addressdetails": 1,
        "limit": max(limit * 2, 8),
    }
    if countrycodes:
        params["countrycodes"] = countrycodes
    resp = client.get(f"{settings.NOMINATIM_BASE_URL}/search", params=params, headers=headers)
    resp.raise_for_status()
    deduped: list[dict[str, Any]] = []
    seen: set[str] = set()
    for raw in resp.json():
        formatted = _format_nominatim_item(raw)
        if formatted:
            _append_unique(deduped, seen, formatted)
    return deduped


def geocode_query(query: str, limit: int = 5) -> list[dict[str, Any]]:
    cleaned = query.strip()
    if len(cleaned) < 2 or _is_suspicious_or_non_place_query(cleaned):
        return []

    cache_key = "geocode:v2:" + hashlib.sha256(f"{cleaned.lower()}:{limit}".encode()).hexdigest()[:24]
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    results: list[dict[str, Any]] = []
    seen: set[str] = set()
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
                    label = sanitize_text(props.get("label") or props.get("name"), 160)
                    pair = validate_lng_lat(coords[0], coords[1]) if len(coords) >= 2 else None
                    if label and pair is not None:
                        name = sanitize_text(props.get("name") or label, 120)
                        subtitle = sanitize_text(
                            _build_subtitle(
                                name,
                                [props.get("county"), props.get("region"), props.get("country_a")],
                            ),
                            160,
                        )
                        _append_unique(
                            results,
                            seen,
                            {
                                "name": label,
                                "label": label,
                                "subtitle": subtitle,
                                "place_type": _normalize_place_type(props.get("layer")),
                                "lng": round(pair[0], 5),
                                "lat": round(pair[1], 5),
                            },
                        )
        except Exception:
            results = []
            seen = set()

    # 2. Photon (Komoot OpenStreetMap) primary zero-key geocoder
    prefer_global = _prefer_global_geocode(cleaned)
    folded = _fold_accents(cleaned)
    if not results:
        try:
            with httpx.Client(timeout=8.0) as client:
                primary_bbox = None if prefer_global else NORTH_AMERICA_BBOX
                photon_items = _fetch_photon_features(
                    client, cleaned, limit, headers, primary_bbox
                )
                if not photon_items and folded != cleaned:
                    photon_items = _fetch_photon_features(
                        client, folded, limit, headers, primary_bbox
                    )
                if not photon_items and primary_bbox is not None:
                    photon_items = _fetch_photon_features(client, cleaned, limit, headers, None)
                for item in photon_items:
                    _append_unique(results, seen, item)
        except Exception:
            results = []
            seen = set()

    # 3. Nominatim fallback
    if not results:
        try:
            with httpx.Client(timeout=8.0) as client:
                primary_cc = None if prefer_global else "us,ca"
                nom_items = _fetch_nominatim_items(client, cleaned, limit, headers, primary_cc)
                if not nom_items and primary_cc is not None:
                    nom_items = _fetch_nominatim_items(client, cleaned, limit, headers, None)
                for item in nom_items:
                    _append_unique(results, seen, item)
        except Exception:
            results = []
            seen = set()

    # 4. Merge built-in freight city matches if upstream failed or returned fewer than limit
    if len(results) < limit:
        for fallback_item in _match_fallback_cities(cleaned, limit):
            _append_unique(results, seen, fallback_item)
            if len(results) >= limit:
                break

    final_results = results[:limit]
    if final_results:
        cache.set(cache_key, final_results, timeout=3600)
    return final_results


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
    if _is_suspicious_or_non_place_query(value.strip()):
        raise GeocodingError(f"Could not geocode invalid location query: {value[:80]}")

    fallback = _match_fallback_cities(value, 1)
    if fallback and fallback[0]["label"].lower() == value.strip().lower():
        return fallback[0]

    matches = geocode_query(value, limit=1)
    if not matches:
        raise GeocodingError(f"Could not geocode location: {value}")
    return matches[0]
