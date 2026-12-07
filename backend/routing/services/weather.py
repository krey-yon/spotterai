from __future__ import annotations

import hashlib
import logging
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from django.conf import settings
from django.core.cache import cache

from routing.domain.risk import RiskLevel, evaluate_checkpoint_risk
from routing.domain.validators import validate_finite_float

logger = logging.getLogger(__name__)

COMPASS_DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
MAX_MATCH_GAP_SECONDS = 5400  # 90 minutes beyond forecast horizon -> Unknown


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

        w_val = validate_finite_float(winds[i] if i < len(winds) else None, min_val=0.0)
        r_val = validate_finite_float(rains[i] if i < len(rains) else None, min_val=0.0)
        s_val = validate_finite_float(snows[i] if i < len(snows) else None, min_val=0.0)
        wd = validate_finite_float(wind_dirs[i] if i < len(wind_dirs) else None)
        temp = validate_finite_float(temps[i] if i < len(temps) else None)

        if w_val is None or r_val is None or s_val is None:
            normalized_hours.append(
                {
                    "time_utc": dt,
                    "missing": True,
                    "wind_mph": None,
                    "wind_dir": "—",
                    "rain_in_hr": None,
                    "snow_in_hr": None,
                    "temp_f": round(temp, 1) if temp is not None else None,
                }
            )
            continue

        normalized_hours.append(
            {
                "time_utc": dt,
                "missing": False,
                "wind_mph": round(_convert_wind_to_mph(w_val, wind_unit), 1),
                "wind_dir": degrees_to_compass(wd),
                "rain_in_hr": round(_convert_precip_to_inches(r_val, rain_unit), 2),
                "snow_in_hr": round(_convert_precip_to_inches(s_val, snow_unit), 2),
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

    # Deduplicate rounded coordinates to cut Open-Meteo payload size across routes
    unique_points: list[list[float]] = []
    coord_to_uidx: dict[tuple[float, float], int] = {}
    point_mapping: list[int] = []

    for pt in points:
        key = (round(float(pt[0]), 3), round(float(pt[1]), 3))
        uidx = coord_to_uidx.get(key)
        if uidx is None:
            uidx = len(unique_points)
            coord_to_uidx[key] = uidx
            unique_points.append([key[0], key[1]])
        point_mapping.append(uidx)

    coord_key = "|".join(f"{pt[0]:.3f},{pt[1]:.3f}" for pt in unique_points)
    date_bucket = departure_utc.astimezone(UTC).strftime("%Y-%m-%dT%H")
    cache_key = "wx:" + hashlib.sha256(f"{date_bucket}:{coord_key}".encode()).hexdigest()[:24]
    cached = cache.get(cache_key)
    if cached is not None and len(cached) == len(unique_points):
        return [cached[idx] for idx in point_mapping]

    unique_series: list[dict[str, Any]] = []
    start_date = departure_utc.astimezone(UTC).date()
    end_date = (departure_utc.astimezone(UTC) + timedelta(hours=horizon_hours)).date()

    try:
        with httpx.Client(timeout=18.0) as client:
            for start_idx in range(0, len(unique_points), 80):
                chunk = unique_points[start_idx : start_idx + 80]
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
                    unique_series.append(_normalize_open_meteo_entry(entry))
    except httpx.TimeoutException as exc:
        logger.warning("Weather provider timed out: %s", type(exc).__name__)
        raise WeatherError(
            "Weather forecast service timed out. Retry shortly or switch to Demo data."
        ) from exc
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        logger.warning("Weather provider returned HTTP %s", code)
        if code == 400:
            raise WeatherError(
                "Weather forecast data is unavailable for the selected departure window. Choose a closer date or switch to Demo data."
            ) from exc
        raise WeatherError(
            f"Weather forecast service is temporarily unavailable (HTTP {code})."
        ) from exc
    except httpx.HTTPError as exc:
        logger.warning("Weather provider request failed: %s", type(exc).__name__)
        raise WeatherError(
            "Weather forecast service could not be reached. Retry or switch to Demo data."
        ) from exc

    if len(unique_series) != len(unique_points):
        raise WeatherError("Unexpected Open-Meteo coordinate count mismatch.")

    cache.set(cache_key, unique_series, timeout=600)
    return [unique_series[idx] for idx in point_mapping]


def match_weather_at_eta(series: dict[str, Any], eta_utc: datetime) -> dict[str, Any]:
    hours = series.get("hours") or []
    if not hours:
        return {
            "missing": True,
            "wind_mph": None,
            "wind_dir": "—",
            "rain_in_hr": None,
            "snow_in_hr": None,
            "temp_f": None,
        }
    target_ts = eta_utc.astimezone(UTC).timestamp()
    best = min(hours, key=lambda h: abs(h["time_utc"].timestamp() - target_ts))
    gap = abs(best["time_utc"].timestamp() - target_ts)
    if gap > MAX_MATCH_GAP_SECONDS or best.get("missing"):
        return {
            "missing": True,
            "wind_mph": None,
            "wind_dir": "—",
            "rain_in_hr": None,
            "snow_in_hr": None,
            "temp_f": None,
        }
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
        frame_points: list[list[float | int | None]] = []
        for pt, series in zip(corridor_points, weather_series, strict=True):
            wx = match_weather_at_eta(series, frame_dt)
            if wx.get("missing"):
                frame_points.append([round(pt[0], 4), round(pt[1], 4), 0.0, -1, 0.0, 0.0, 0.0])
                continue
            risk = evaluate_checkpoint_risk(
                wx["wind_mph"],
                wx["rain_in_hr"],
                wx["snow_in_hr"],
                load_weight_lbs,
            )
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
