import httpx
import pytest
import respx
from django.core.cache import cache
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def clear_cache() -> None:
    cache.clear()


@pytest.fixture
def client() -> APIClient:
    return APIClient()


def test_health_endpoint(client: APIClient) -> None:
    resp = client.get("/api/health/")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_geocode_fallback_returns_subtitle_and_place_type(client: APIClient) -> None:
    with respx.mock:
        respx.get("https://photon.komoot.io/api/").mock(side_effect=httpx.ConnectError("offline"))
        respx.get("https://nominatim.openstreetmap.org/search").mock(
            side_effect=httpx.ConnectError("offline")
        )
        resp = client.get("/api/geocode/?q=Buffalo")
        assert resp.status_code == 200
        results = resp.json()["results"]
        assert len(results) >= 1
        assert "Buffalo" in results[0]["label"]
        assert results[0]["subtitle"] == "Erie County, New York, US"
        assert results[0]["place_type"] == "City"


@respx.mock
def test_geocode_photon_returns_rich_subtitle_and_deduplicates(client: APIClient) -> None:
    photon_payload = {
        "features": [
            {
                "geometry": {"coordinates": [-104.991, 39.740]},
                "properties": {
                    "name": "Denver St",
                    "type": "street",
                    "state": "Colorado",
                    "countrycode": "US",
                },
            },
            {
                "geometry": {"coordinates": [-104.9903, 39.7392]},
                "properties": {
                    "name": "Denver",
                    "type": "city",
                    "county": "Denver County",
                    "state": "Colorado",
                    "countrycode": "US",
                },
            },
            {
                "geometry": {"coordinates": [-104.9903, 39.7392]},
                "properties": {
                    "name": "Denver",
                    "type": "city",
                    "county": "Denver County",
                    "state": "Colorado",
                    "countrycode": "US",
                },
            },
        ]
    }
    route = respx.get("https://photon.komoot.io/api/").mock(
        return_value=httpx.Response(200, json=photon_payload)
    )
    resp = client.get("/api/geocode/?q=Denver&limit=5")
    assert resp.status_code == 200
    assert route.called
    assert "bbox" in route.calls.last.request.url.params

    results = resp.json()["results"]
    labels = [item["label"] for item in results]
    # Settlement ("City") is prioritized above "street" and duplicates are collapsed
    assert labels[0] == "Denver, CO"
    assert results[0]["subtitle"] == "Denver County, Colorado, US"
    assert results[0]["place_type"] == "City"
    assert labels.count("Denver, CO") == 1
    assert any(item["label"] == "Denver St, CO" and item["place_type"] == "Address" for item in results)


def test_demo_analyze_returns_3_routes_and_49_frames(client: APIClient) -> None:
    payload = {
        "origin": {"name": "Trenton, NJ", "lng": -74.7429, "lat": 40.2171},
        "destination": {"name": "Buffalo, NY", "lng": -78.8784, "lat": 42.8864},
        "departure_time": "2026-12-08T11:00:00Z",
        "load_weight_lbs": 42000,
        "interval_miles": 25,
        "mode": "demo",
    }
    resp = client.post("/api/routes/analyze/", payload, format="json")
    assert resp.status_code == 200
    body = resp.json()
    assert body["mode"] == "demo"
    assert len(body["routes"]) == 3
    assert body["routes"][0]["code"] == "R1"
    assert body["routes"][0]["is_recommended"] is True
    assert len(body["heatmap_frames"]) == 49
    assert body["recommendation"]["severity_status"] in {"recommended", "optimal", "danger"}


def test_interval_changes_checkpoint_count_in_demo(client: APIClient) -> None:
    base = {
        "origin": "Trenton, NJ",
        "destination": "Buffalo, NY",
        "departure_time": "2026-12-08T11:00:00Z",
        "load_weight_lbs": 42000,
        "mode": "demo",
    }
    r10 = client.post("/api/routes/analyze/", {**base, "interval_miles": 10}, format="json").json()
    r25 = client.post("/api/routes/analyze/", {**base, "interval_miles": 25}, format="json").json()
    r50 = client.post("/api/routes/analyze/", {**base, "interval_miles": 50}, format="json").json()

    c10 = len(r10["routes"][0]["checkpoints"])
    c25 = len(r25["routes"][0]["checkpoints"])
    c50 = len(r50["routes"][0]["checkpoints"])
    assert c10 > c25 > c50


def test_load_weight_changes_risk_in_demo(client: APIClient) -> None:
    base = {
        "origin": "Trenton, NJ",
        "destination": "Buffalo, NY",
        "departure_time": "2026-12-08T11:00:00Z",
        "interval_miles": 25,
        "mode": "demo",
    }
    light = client.post("/api/routes/analyze/", {**base, "load_weight_lbs": 15000}, format="json").json()
    heavy = client.post("/api/routes/analyze/", {**base, "load_weight_lbs": 45000}, format="json").json()

    light_severe = sum(r["summary"]["severe_miles"] for r in light["routes"])
    heavy_severe = sum(r["summary"]["severe_miles"] for r in heavy["routes"])
    assert heavy_severe > light_severe


def test_invalid_payload_returns_400(client: APIClient) -> None:
    resp = client.post(
        "/api/routes/analyze/",
        {
            "origin": "",
            "destination": "Buffalo, NY",
            "departure_time": "not-a-date",
            "load_weight_lbs": -100,
            "interval_miles": 15,
        },
        format="json",
    )
    assert resp.status_code == 400


@respx.mock
def test_live_mode_end_to_end_mocked(client: APIClient) -> None:
    osrm_resp = {
        "code": "Ok",
        "routes": [
            {
                "distance": 160934.0,
                "duration": 7200.0,
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[-74.7429, 40.2171], [-75.5, 41.2], [-76.5, 42.0]],
                },
                "legs": [{"steps": [{"distance": 80000.0, "ref": "I-80", "name": "Interstate 80"}]}],
            },
            {
                "distance": 170000.0,
                "duration": 7800.0,
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[-74.7429, 40.2171], [-75.2, 41.4], [-76.5, 42.0]],
                },
                "legs": [{"steps": []}],
            },
            {
                "distance": 180000.0,
                "duration": 8400.0,
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[-74.7429, 40.2171], [-75.9, 41.0], [-76.5, 42.0]],
                },
                "legs": [{"steps": []}],
            },
        ],
    }

    respx.get(url__startswith="https://router.project-osrm.org/route/v1/driving/").mock(
        return_value=httpx.Response(200, json=osrm_resp)
    )

    def weather_side_effect(request: httpx.Request) -> httpx.Response:
        lats = request.url.params["latitude"].split(",")
        lngs = request.url.params["longitude"].split(",")
        entries = []
        for lat, lng in zip(lats, lngs, strict=True):
            entries.append(
                {
                    "latitude": float(lat),
                    "longitude": float(lng),
                    "hourly_units": {"wind_speed_10m": "mp/h", "rain": "inch", "snowfall": "inch"},
                    "hourly": {
                        "time": ["2026-12-08T11:00", "2026-12-08T12:00", "2026-12-08T13:00"],
                        "wind_speed_10m": [18.0, 22.0, 20.0],
                        "wind_direction_10m": [270, 275, 280],
                        "rain": [0.0, 0.0, 0.0],
                        "snowfall": [0.1, 0.3, 0.2],
                        "temperature_2m": [30.0, 29.0, 28.0],
                    },
                }
            )
        return httpx.Response(200, json=entries)

    respx.get("https://api.open-meteo.com/v1/forecast").mock(side_effect=weather_side_effect)

    resp = client.post(
        "/api/routes/analyze/",
        {
            "origin": {"name": "Trenton, NJ", "lng": -74.7429, "lat": 40.2171},
            "destination": {"name": "Binghamton, NY", "lng": -76.5, "lat": 42.0},
            "departure_time": "2026-12-08T11:00:00Z",
            "load_weight_lbs": 42000,
            "interval_miles": 25,
            "mode": "live",
        },
        format="json",
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["mode"] == "live"
    assert len(data["routes"]) == 3
    assert data["routes_requested"] == 3
    assert data["routes_returned"] == 3
    assert len(data["heatmap_frames"]) == 49


@respx.mock
def test_honest_route_count_when_provider_returns_only_one_corridor(client: APIClient) -> None:
    single_osrm = {
        "code": "Ok",
        "routes": [
            {
                "distance": 80467.0,
                "duration": 3600.0,
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[-74.7429, 40.2171], [-75.0, 40.5], [-75.3, 40.8]],
                },
                "legs": [{"steps": [{"distance": 80467.0, "duration": 3600.0, "ref": "I-78", "name": "I-78"}]}],
            }
        ],
    }
    respx.get(url__startswith="https://router.project-osrm.org/route/v1/driving/").mock(
        return_value=httpx.Response(200, json=single_osrm)
    )

    def weather_side_effect(request: httpx.Request) -> httpx.Response:
        lats = request.url.params["latitude"].split(",")
        lngs = request.url.params["longitude"].split(",")
        return httpx.Response(
            200,
            json=[
                {
                    "latitude": float(lat),
                    "longitude": float(lng),
                    "hourly_units": {"wind_speed_10m": "mp/h", "rain": "inch", "snowfall": "inch"},
                    "hourly": {
                        "time": ["2026-12-08T11:00", "2026-12-08T12:00"],
                        "wind_speed_10m": [12.0, 14.0],
                        "wind_direction_10m": [270, 270],
                        "rain": [0.0, 0.0],
                        "snowfall": [0.0, 0.0],
                        "temperature_2m": [34.0, 34.0],
                    },
                }
                for lat, lng in zip(lats, lngs, strict=True)
            ],
        )

    respx.get("https://api.open-meteo.com/v1/forecast").mock(side_effect=weather_side_effect)

    resp = client.post(
        "/api/routes/analyze/",
        {
            "origin": {"name": "Trenton, NJ", "lng": -74.7429, "lat": 40.2171},
            "destination": {"name": "Allentown, PA", "lng": -75.3, "lat": 40.8},
            "departure_time": "2026-12-08T11:00:00Z",
            "load_weight_lbs": 42000,
            "interval_miles": 25,
            "mode": "live",
        },
        format="json",
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["routes_requested"] == 3
    assert body["routes_returned"] == 1
    assert len(body["routes"]) == 1
