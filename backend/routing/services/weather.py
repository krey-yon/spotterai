from __future__ import annotations

import hashlib
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from django.conf import settings
from django.core.cache import cache

from routing.risk import RiskLevel, evaluate_checkpoint_risk

COMPASS_DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]


class WeatherError(Exception):
    pass


def degrees_to_compass(deg: float | None) -> str:
    if deg is None:
        return "VAR"
    idx = round((float(deg) % 360.0) / 22.5) % 16
    return COMPASS_DIRS[idx]


def _convert_wind_to_mph(value: float, unit: str) -> float:
    u = unit.lower().strip()
    if "km" in u:
        return value * 0.621371
    if "m/s" in u or "ms" in u:
        return value * 2.23694
    if "kn" in u:
        return value * 1.15078
    return value


def _convert_precip_to_inches(value: float, unit: str) -> float:
    u = unit.lower().strip()
    if u == "cm":
        return value / 2.54
    if u == "mm":
        return value / 25.4
    return value


def _normalize_open_meteo_entry(entry: dict[str, Any]) -> dict[str, Any]:
    hourly = entry.get("hourly") or {}
    units = entry.get("hourly_units") or {}
    times = hourly.get("time") or []
    winds = hourly.get("wind_speed_10m") or []
    wind_dirs = hourly.get("wind_direction_10m") or []
    rains = hourly.get("rain") or []
    snows = hourly.get("snowfall") or []
    temps = hourly.get("temperature_2m") or []

    wind_unit = str(units.get("wind_speed_10m") or "mp/h")
    rain_unit = str(units.get("rain") or "inch")
    snow_unit = str(units.get("snowfall") or "inch")

    normalized_hours: list[dict[str, Any]] = []
    for i, t_str in enumerate(times):
        dt = datetime.fromisoformat(t_str.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=UTC)
        w_raw = float(winds[i] or 0.0) if i < len(winds) else 0.0
        r_raw = float(rains[i] or 0.0) if i < len(rains) else 0.0
        s_raw = float(snows[i] or 0.0) if i < len(snows) else 0.0
        wd = float(wind_dirs[i]) if i < len(wind_dirs) and wind_dirs[i] is not None else None
        temp = float(temps[i]) if i < len(temps) and temps[i] is not None else None

        normalized_hours.append(
            {
                "time_utc": dt,
                "wind_mph": round(_convert_wind_to_mph(w_raw, wind_unit), 1),
                "wind_dir": degrees_to_compass(wd),
                "rain_in_hr": round(_convert_precip_to_inches(r_raw, rain_unit), 2),
                "snow_in_hr": round(_convert_precip_to_inches(s_raw, snow_unit), 2),
                "temp_f": round(temp, 1) if temp is not None else None,
            }
        )

    return {
        "lat": float(entry.get("latitude", 0.0)),
        "lng": float(entry.get("longitude", 0.0)),
        "hours": normalized_hours,
    }


def fetch_batched_weather(
    points: list[list[float]],
    departure_utc: datetime,
    horizon_hours: int = 56,
) -> list[dict[str, Any]]:
    if not points:
        return []

    coord_key = "|".join(f"{pt[0]:.3f},{pt[1]:.3f}" for pt in points)
    date_bucket = departure_utc.astimezone(UTC).strftime("%Y-%m-%dT%H")
    cache_key = "wx:" + hashlib.sha256(f"{date_bucket}:{coord_key}".encode()).hexdigest()[:24]
    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    # Open-Meteo supports up to ~100 coordinates per request cleanly; chunk by 80
    all_series: list[dict[str, Any]] = []
    start_date = departure_utc.astimezone(UTC).date()
    end_date = (departure_utc.astimezone(UTC) + timedelta(hours=horizon_hours)).date()

    try:
        with httpx.Client(timeout=18.0) as client:
            for start_idx in range(0, len(points), 80):
                chunk = points[start_idx : start_idx + 80]
                lats = ",".join(f"{pt[1]:.4f}" for pt in chunk)
                lngs = ",".join(f"{pt[0]:.4f}" for pt in chunk)
                params = {
                    "latitude": lats,
                    "longitude": lngs,
                    "hourly": "wind_speed_10m,wind_direction_10m,rain,snowfall,temperature_2m",
                    "wind_speed_unit": "mph",
                    "precipitation_unit": "inch",
                    "temperature_unit": "fahrenheit",
                    "timezone": "UTC",
                    "start_date": start_date.isoformat(),
                    "end_date": end_date.isoformat(),
                }
                resp = client.get(f"{settings.OPEN_METEO_BASE_URL}/v1/forecast", params=params)
                resp.raise_for_status()
                payload = resp.json()
                entries = payload if isinstance(payload, list) else [payload]
                for entry in entries:
                    all_series.append(_normalize_open_meteo_entry(entry))
    except httpx.HTTPError as exc:
        raise WeatherError(f"Weather forecast service failed: {exc}") from exc

    if len(all_series) != len(points):
        raise WeatherError("Unexpected Open-Meteo coordinate count mismatch.")

    cache.set(cache_key, all_series, timeout=600)
    return all_series


def match_weather_at_eta(series: dict[str, Any], eta_utc: datetime) -> dict[str, Any]:
    hours = series.get("hours") or []
    if not hours:
        return {
            "wind_mph": 0.0,
            "wind_dir": "VAR",
            "rain_in_hr": 0.0,
            "snow_in_hr": 0.0,
            "temp_f": None,
        }
    target_ts = eta_utc.astimezone(UTC).timestamp()
    best = min(hours, key=lambda h: abs(h["time_utc"].timestamp() - target_ts))
    return best


def build_heatmap_frames(
    corridor_points: list[list[float]],
    weather_series: list[dict[str, Any]],
    departure_utc: datetime,
    load_weight_lbs: float,
) -> list[dict[str, Any]]:
    frames: list[dict[str, Any]] = []
    dep_utc = departure_utc.astimezone(UTC)
    for hour_offset in range(49):
        frame_dt = dep_utc + timedelta(hours=hour_offset)
        frame_points: list[list[float | int]] = []
        for pt, series in zip(corridor_points, weather_series, strict=True):
            wx = match_weather_at_eta(series, frame_dt)
            risk = evaluate_checkpoint_risk(
                wx["wind_mph"],
                wx["rain_in_hr"],
                wx["snow_in_hr"],
                load_weight_lbs,
            )
            # Normalized intensity [0.08..1.0] for smooth WebGL heatmap rendering
            precip_boost = min(0.2, wx["snow_in_hr"] * 0.06 + wx["rain_in_hr"] * 0.15)
            wind_boost = min(0.15, max(0.0, wx["wind_mph"] - 15.0) * 0.004)
            base_intensity = {
                RiskLevel.LOW: 0.14,
                RiskLevel.MODERATE: 0.36,
                RiskLevel.HIGH: 0.62,
                RiskLevel.SEVERE: 0.86,
                RiskLevel.NO_TRAVEL: 1.0,
            }[risk.level]
            intensity = round(min(1.0, base_intensity + precip_boost + wind_boost), 3)
            frame_points.append(
                [
                    round(pt[0], 4),
                    round(pt[1], 4),
                    intensity,
                    int(risk.level),
                    wx["wind_mph"],
                    wx["snow_in_hr"],
                    wx["rain_in_hr"],
                ]
            )
        frames.append(
            {
                "hour_offset": hour_offset,
                "timestamp_utc": frame_dt.isoformat(),
                "points": frame_points,
            }
        )
    return frames
