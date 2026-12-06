from datetime import UTC, datetime

from routing.geometry import (
    build_corridor_grid,
    build_route_segments,
    cumulative_distances_miles,
    haversine_miles,
    sample_route_checkpoints,
)


def test_haversine_trenton_to_buffalo_reasonable() -> None:
    dist = haversine_miles(40.2171, -74.7429, 42.8864, -78.8784)
    assert 260.0 < dist < 310.0


def test_sample_route_checkpoints_intervals() -> None:
    coords = [
        [-74.7429, 40.2171],
        [-76.0, 41.2],
        [-77.5, 42.1],
        [-78.8784, 42.8864],
    ]
    dep = datetime(2026, 12, 8, 11, 0, tzinfo=UTC)
    cps_50 = sample_route_checkpoints(coords, 21600, 50, dep, "Trenton, NJ", "Buffalo, NY", reported_distance_miles=300.0)
    cps_25 = sample_route_checkpoints(coords, 21600, 25, dep, "Trenton, NJ", "Buffalo, NY", reported_distance_miles=300.0)
    cps_10 = sample_route_checkpoints(coords, 21600, 10, dep, "Trenton, NJ", "Buffalo, NY", reported_distance_miles=300.0)

    assert len(cps_10) > len(cps_25) > len(cps_50)
    assert cps_25[0]["distance_miles"] == 0.0
    assert cps_25[-1]["distance_miles"] == 300.0
    assert cps_25[0]["label"] == "Trenton, NJ (Start)"
    assert cps_25[-1]["label"] == "Buffalo, NY (Destination)"
    # ETAs strictly increase
    elapsed = [cp["elapsed_seconds"] for cp in cps_25]
    assert elapsed == sorted(elapsed)
    assert elapsed[0] == 0
    assert elapsed[-1] == 21600


def test_build_route_segments_matches_checkpoints() -> None:
    coords = [[-74.74, 40.21], [-76.0, 41.2], [-78.87, 42.88]]
    cum = cumulative_distances_miles(coords)
    total = round(cum[-1], 1)
    cps = [
        {"index": 1, "distance_miles": 0.0, "risk_level": "low", "risk_score": 0, "risk_color": "#7DD3FC"},
        {"index": 2, "distance_miles": total, "risk_level": "severe", "risk_score": 3, "risk_color": "#C93B3B"},
    ]
    fc = build_route_segments(coords, cps)
    assert fc["type"] == "FeatureCollection"
    assert len(fc["features"]) == 2
    assert fc["features"][0]["properties"]["risk_level"] == "low"
    assert fc["features"][1]["properties"]["risk_level"] == "severe"


def test_build_corridor_grid_capped() -> None:
    geoms = [
        [[-74.74, 40.21], [-76.0, 41.2], [-78.87, 42.88]],
        [[-74.74, 40.21], [-75.5, 42.0], [-78.87, 42.88]],
    ]
    grid = build_corridor_grid(geoms, max_points=40)
    assert 12 <= len(grid) <= 40
