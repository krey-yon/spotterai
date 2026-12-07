import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CheckpointDetailPanel } from "../CheckpointDetailPanel";
import { ControlBar } from "../ControlBar";
import { MapErrorBoundary } from "../MapErrorBoundary";
import { RecommendationBanner } from "../RecommendationBanner";
import { RouteComparisonTable } from "../RouteComparisonTable";
import { RouteMap } from "../RouteMap";
import { TopBar } from "../TopBar";
import type { RouteOption } from "../../types/routing";

const MOCK_ROUTES: RouteOption[] = [
  {
    id: "r1",
    code: "R1",
    is_recommended: true,
    is_fastest: false,
    role_title: "Recommended",
    role_subtitle: "Best safety tradeoff",
    badge_color: "#1D5FD1",
    distance_miles: 374,
    duration_seconds: 6 * 3600 + 52 * 60,
    geometry: {
      type: "LineString",
      coordinates: [
        [-74.74, 40.21],
        [-78.87, 42.88],
      ],
    },
    segments_geojson: { type: "FeatureCollection", features: [] },
    summary: {
      no_travel_miles: 0,
      severe_miles: 0,
      high_miles: 12,
      moderate_miles: 100,
      low_miles: 262,
      average_risk: 0.4,
      max_risk_score: 2,
      max_risk_level: "high",
      has_no_travel: false,
      duration_seconds: 6 * 3600 + 52 * 60,
      worst_stretch: {
        checkpoint_index: 2,
        risk_level: "high",
        risk_label: "High",
        risk_color: "#9333EA",
        start_label: "I-81 / MP 194",
        end_label: "I-81 / MP 194",
        start_mile: 116,
        end_mile: 116,
        start_eta_utc: "2026-12-08T14:52:00Z",
        end_eta_utc: "2026-12-08T14:52:00Z",
        reasons: ["Snow 1.2 in/hr (High)"],
      },
    },
    checkpoints: [
      {
        index: 1,
        label: "Trenton, NJ (Start)",
        lng: -74.74,
        lat: 40.21,
        distance_miles: 0,
        eta_utc: "2026-12-08T11:00:00Z",
        elapsed_seconds: 0,
        wind_mph: 12,
        wind_dir: "NW",
        rain_in_hr: 0,
        snow_in_hr: 0,
        temp_f: 33,
        risk_level: "low",
        risk_label: "Low",
        risk_score: 0,
        risk_color: "#7DD3FC",
        load_override_applied: false,
        reasons: ["Conditions within normal limits"],
      },
      {
        index: 2,
        label: "I-81 / MP 194",
        lng: -75.78,
        lat: 41.72,
        distance_miles: 116,
        eta_utc: "2026-12-08T14:52:00Z",
        elapsed_seconds: 13920,
        wind_mph: 20,
        wind_dir: "W",
        rain_in_hr: 0,
        snow_in_hr: 1.2,
        temp_f: 26,
        risk_level: "high",
        risk_label: "High",
        risk_score: 2,
        risk_color: "#9333EA",
        load_override_applied: false,
        reasons: ["Snow 1.2 in/hr (High)"],
      },
    ],
  },
  {
    id: "r3",
    code: "R3",
    is_recommended: false,
    is_fastest: true,
    role_title: "Fastest",
    role_subtitle: "Shortest time, higher risk",
    badge_color: "#7C3AED",
    distance_miles: 412,
    duration_seconds: 6 * 3600 + 32 * 60,
    geometry: {
      type: "LineString",
      coordinates: [
        [-74.74, 40.21],
        [-78.87, 42.88],
      ],
    },
    segments_geojson: { type: "FeatureCollection", features: [] },
    summary: {
      no_travel_miles: 0,
      severe_miles: 38,
      high_miles: 64,
      moderate_miles: 120,
      low_miles: 190,
      average_risk: 1.2,
      max_risk_score: 3,
      max_risk_level: "severe",
      has_no_travel: false,
      duration_seconds: 6 * 3600 + 32 * 60,
    },
    checkpoints: [
      {
        index: 1,
        label: "Trenton, NJ (Start)",
        lng: -74.74,
        lat: 40.21,
        distance_miles: 0,
        eta_utc: "2026-12-08T11:00:00Z",
        elapsed_seconds: 0,
        wind_mph: 14,
        wind_dir: "NW",
        rain_in_hr: 0,
        snow_in_hr: 0,
        temp_f: 33,
        risk_level: "low",
        risk_label: "Low",
        risk_score: 0,
        risk_color: "#7DD3FC",
        load_override_applied: false,
        reasons: ["Conditions within normal limits"],
      },
    ],
  },
];

describe("Route Weather UI components", () => {
  it("renders the recommendation headline and live data provenance", () => {
    render(
      <RecommendationBanner
        loading={false}
        mode="live"
        fetchedAtUtc="2026-12-08T11:05:00Z"
        recommendation={{
          recommended_code: "R1",
          severity_status: "recommended",
          headline: "20 min longer · avoids 38 severe miles",
          subheadline: "Recommended route vs. fastest (6h 52m vs. 6h 32m).",
        }}
      />,
    );
    expect(screen.getByText(/20 min longer/i)).toBeInTheDocument();
    expect(screen.getByText(/6h 52m vs\. 6h 32m/i)).toBeInTheDocument();
    expect(screen.getByText(/Live · OSRM \+ Open-Meteo · Fetched/i)).toBeInTheDocument();
  });

  it("allows selecting and sorting routes in RouteComparisonTable", () => {
    const onSelectRoute = vi.fn();
    render(
      <RouteComparisonTable
        routes={MOCK_ROUTES}
        selectedRouteId="r1"
        originName="Trenton, NJ"
        destinationName="Buffalo, NY"
        intervalMiles={25}
        routesRequested={3}
        routesReturned={2}
        loading={true}
        onSelectRoute={onSelectRoute}
      />,
    );

    expect(screen.getByText("R1")).toBeInTheDocument();
    expect(screen.getByText("R3")).toBeInTheDocument();
    expect(screen.getByText(/Provider returned 2 of 3 requested/i)).toBeInTheDocument();
    expect(screen.getByText(/Est\. from 25-mi samples/i)).toBeInTheDocument();
    expect(screen.getByText(/Refreshing routes & forecasts/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Distance" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Route ranking and sort options/i }));
    expect(screen.getByRole("button", { name: /Avg risk/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Route ranking and sort options/i }));

    fireEvent.click(screen.getByText("Fastest"));
    expect(onSelectRoute).toHaveBeenCalledWith("r3");

    // Sort by ETA (duration) ascending -> R3 (6h 32m) moves before R1 (6h 52m) and Reset button appears
    fireEvent.click(screen.getByRole("button", { name: /ETA \(duration\)/i }));
    const rows = screen.getAllByRole("row");
    expect(rows[1]).toHaveTextContent("R3");
    expect(screen.getByRole("button", { name: /^Reset$/i })).toBeInTheDocument();
  });

  it("fires checkpoint interval switch in ControlBar", () => {
    const onIntervalChange = vi.fn();
    render(
      <ControlBar
        origin={{ name: "Trenton, NJ" }}
        destination={{ name: "Buffalo, NY" }}
        departureUtc="2026-12-08T11:00:00Z"
        loadWeightLbs={42000}
        intervalMiles={25}
        loading={false}
        onOriginChange={vi.fn()}
        onDestinationChange={vi.fn()}
        onSwapLocations={vi.fn()}
        onDepartureChange={vi.fn()}
        onLoadWeightChange={vi.fn()}
        onIntervalChange={onIntervalChange}
        onSubmit={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "10 mi" }));
    expect(onIntervalChange).toHaveBeenCalledWith(10);
  });

  it("renders checkpoint details and supports click, keyboard, and Jump to worst stretch", () => {
    const onSelectCheckpoint = vi.fn();
    render(
      <CheckpointDetailPanel
        route={MOCK_ROUTES[0]}
        originName="Trenton, NJ"
        destinationName="Buffalo, NY"
        intervalMiles={25}
        selectedCheckpointIndex={null}
        onSelectCheckpoint={onSelectCheckpoint}
      />,
    );

    expect(screen.getByText(/2 checkpoints/i)).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Weather at truck ETA" })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Checkpoint options"));
    const rowText = screen.getAllByText(/I-81 \/ MP 194/i).find((text) => text.closest("tr"))!;
    fireEvent.click(rowText);
    expect(onSelectCheckpoint).toHaveBeenCalledWith(MOCK_ROUTES[0].checkpoints[1]);

    const rowEl = rowText.closest("tr");
    expect(rowEl).not.toBeNull();
    fireEvent.keyDown(rowEl!, { key: "Enter" });
    expect(onSelectCheckpoint).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole("button", { name: /Jump to worst stretch/i }));
    expect(onSelectCheckpoint).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByLabelText("Checkpoint options"));

    // Filter to Hazards only -> Trenton (Start) is hidden while I-81 / MP 194 remains
    fireEvent.click(screen.getByRole("button", { name: /Hazards \(1\)/i }));
    expect(screen.queryByText(/Trenton, NJ \(Start\)/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/I-81 \/ MP 194/i).length).toBeGreaterThanOrEqual(1);
  });

  it("renders 2D corridor fallback cleanly when WebGL is unavailable", () => {
    const onSelectRoute = vi.fn();
    const { container } = render(
      <RouteMap
        routes={MOCK_ROUTES}
        selectedRouteId="r1"
        selectedCheckpoint={MOCK_ROUTES[0].checkpoints[1]}
        originName="Trenton, NJ"
        destinationName="Buffalo, NY"
        heatmapFrames={[
          {
            hour_offset: 6,
            timestamp_utc: "2026-12-08T17:00:00Z",
            points: [[-75.78, 41.72, 0.62, 2, 20, 1.2, 0]],
          },
        ]}
        hourOffset={0}
        isPlaying={false}
        onTogglePlay={vi.fn()}
        onHourChange={vi.fn()}
        onSelectRoute={onSelectRoute}
        onSelectCheckpoint={vi.fn()}
      />,
    );

    expect(screen.getByText(/2D corridor view/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Route Weather \(Next 48h\)/i })).toBeInTheDocument();
    expect(screen.getByText(/Scores @ truck ETA/i)).toBeInTheDocument();
    expect(container.querySelector('[data-marker="origin-dot"]')).toBeInTheDocument();
    expect(container.querySelector('[data-marker="destination-pin"]')).toBeInTheDocument();
    expect(container.querySelector(".rw-svg-origin-pulse")).toBeInTheDocument();
    expect(container.querySelector(".rw-svg-route-flow")).toBeInTheDocument();
    // Clicking R3 route pill inside SVG selects R3
    fireEvent.click(screen.getByText("R3"));
    expect(onSelectRoute).toHaveBeenCalledWith("r3");
  });

  it("isolates unexpected map errors in MapErrorBoundary without crashing siblings", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    function BrokenMap(): never {
      throw new Error("Simulated MapLibre crash");
    }

    render(
      <div>
        <MapErrorBoundary>
          <BrokenMap />
        </MapErrorBoundary>
        <div>Route comparison still visible</div>
      </div>,
    );

    expect(screen.getByText(/Map renderer unavailable/i)).toBeInTheDocument();
    expect(screen.getByText(/Route comparison still visible/i)).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it("validates empty origin and oversized payload instead of silently disabling or clamping", () => {
    const onSubmit = vi.fn();
    render(
      <ControlBar
        origin={{ name: "" }}
        destination={{ name: "Buffalo, NY", lng: -78.8784, lat: 42.8864 }}
        departureUtc="2026-12-08T11:00:00Z"
        loadWeightLbs={42000}
        intervalMiles={25}
        loading={false}
        onOriginChange={vi.fn()}
        onDestinationChange={vi.fn()}
        onSwapLocations={vi.fn()}
        onDepartureChange={vi.fn()}
        onLoadWeightChange={vi.fn()}
        onIntervalChange={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    const calcBtn = screen.getByRole("button", { name: /Calculate Routes/i });
    expect(calcBtn).not.toBeDisabled();
    fireEvent.click(calcBtn);
    expect(screen.getByText(/Enter an origin/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    const payloadInput = screen.getByLabelText(/Payload/i) as HTMLInputElement;
    fireEvent.focus(payloadInput);
    fireEvent.change(payloadInput, { target: { value: "abc" } });
    expect(payloadInput.value).toBe("");
    fireEvent.change(payloadInput, { target: { value: "999999" } });
    expect(screen.getByText(/Max 200,000 lb/i)).toBeInTheDocument();
  });

  it("shows Outdated banner and dual-clock legend without removed forecast step buttons or parentheses", () => {
    const { container } = render(
      <div>
        <RouteComparisonTable
          routes={MOCK_ROUTES}
          selectedRouteId="r3"
          originName="Trenton, NJ"
          destinationName="Buffalo, NY"
          intervalMiles={25}
          isStale={true}
          loading={false}
          onSelectRoute={vi.fn()}
        />
        <RouteMap
          routes={MOCK_ROUTES}
          selectedRouteId="r1"
          selectedCheckpoint={null}
          originName="Trenton, NJ"
          destinationName="Buffalo, NY"
          heatmapFrames={[]}
          hourOffset={6}
          isPlaying={false}
          onTogglePlay={vi.fn()}
          onHourChange={vi.fn()}
          onSelectRoute={vi.fn()}
          onSelectCheckpoint={vi.fn()}
        />
      </div>,
    );

    expect(screen.getByText(/Outdated — inputs changed/i)).toBeInTheDocument();
    expect(screen.getByText(/Route lines · risk at truck ETA/i)).toBeInTheDocument();
    expect(screen.getByText(/Map overlay · forecast/i)).toBeInTheDocument();
    expect(screen.getByText("Forecast map")).toBeInTheDocument();

    const legendGrid = container.querySelector(".map-legend-grid");
    expect(legendGrid).not.toBeNull();
    expect(legendGrid?.textContent).not.toMatch(/[()]/);

    expect(screen.queryByRole("button", { name: /Step forecast forward 1 hour/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Step forecast backward 1 hour/i })).not.toBeInTheDocument();

    const legendBtn = screen.getByRole("button", { name: /Route Weather \(Next 48h\)/i });
    expect(screen.getByText(/· minimal weather impact/i)).toBeInTheDocument();
    fireEvent.click(legendBtn);
    expect(screen.queryByText(/· minimal weather impact/i)).not.toBeInTheDocument();
  });

  describe("LocationCombobox strict verified selection", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("rejects unverified free-text location on submit", () => {
      const onSubmit = vi.fn();
      render(
        <ControlBar
          origin={{ name: "xyznotaplace" }}
          destination={{ name: "Buffalo, NY", lng: -78.8784, lat: 42.8864 }}
          departureUtc="2026-12-08T11:00:00Z"
          loadWeightLbs={42000}
          intervalMiles={25}
          loading={false}
          onOriginChange={vi.fn()}
          onDestinationChange={vi.fn()}
          onSwapLocations={vi.fn()}
          onDepartureChange={vi.fn()}
          onLoadWeightChange={vi.fn()}
          onIntervalChange={vi.fn()}
          onSubmit={onSubmit}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: /Calculate Routes/i }));
      expect(
        screen.getByText(/Select an origin from the dropdown suggestions/i),
      ).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("does not show Popular Freight Hubs on empty focus and opens dynamic suggestions when typing", () => {
      const onOriginChange = vi.fn();
      render(
        <ControlBar
          origin={{ name: "" }}
          destination={{ name: "Buffalo, NY", lng: -78.8784, lat: 42.8864 }}
          departureUtc="2026-12-08T11:00:00Z"
          loadWeightLbs={42000}
          intervalMiles={25}
          loading={false}
          onOriginChange={onOriginChange}
          onDestinationChange={vi.fn()}
          onSwapLocations={vi.fn()}
          onDepartureChange={vi.fn()}
          onLoadWeightChange={vi.fn()}
          onIntervalChange={vi.fn()}
          onSubmit={vi.fn()}
        />,
      );

      const originInput = screen.getByRole("combobox", { name: /Origin/i });
      fireEvent.focus(originInput);

      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
      expect(screen.queryByText(/Popular freight hubs/i)).not.toBeInTheDocument();

      fireEvent.change(originInput, { target: { value: "C" } });

      expect(screen.getByRole("listbox", { name: /Origin suggestions/i })).toBeInTheDocument();
      expect(screen.queryByText(/Popular freight hubs/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/navigate · Enter select/i)).not.toBeInTheDocument();

      const chicagoOption = screen.getByRole("option", { name: /Chicago, IL/i });
      fireEvent.click(chicagoOption);

      expect(onOriginChange).toHaveBeenCalledWith({
        name: "Chicago, IL",
        label: "Chicago, IL",
        lng: -87.6298,
        lat: 41.8781,
      });
    });

    it("fetches suggestions and supports keyboard ArrowDown + Enter selection", async () => {
      const onOriginChange = vi.fn();
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({
          results: [
            {
              name: "Denver, CO",
              label: "Denver, CO",
              subtitle: "Denver County, Colorado, US",
              place_type: "City",
              lng: -104.9903,
              lat: 39.7392,
            },
          ],
        }),
      } as Response);

      render(
        <ControlBar
          origin={{ name: "" }}
          destination={{ name: "Buffalo, NY", lng: -78.8784, lat: 42.8864 }}
          departureUtc="2026-12-08T11:00:00Z"
          loadWeightLbs={42000}
          intervalMiles={25}
          loading={false}
          onOriginChange={onOriginChange}
          onDestinationChange={vi.fn()}
          onSwapLocations={vi.fn()}
          onDepartureChange={vi.fn()}
          onLoadWeightChange={vi.fn()}
          onIntervalChange={vi.fn()}
          onSubmit={vi.fn()}
        />,
      );

      const originInput = screen.getByRole("combobox", { name: /Origin/i });
      fireEvent.focus(originInput);
      fireEvent.change(originInput, { target: { value: "Denver" } });

      await waitFor(() => {
        expect(screen.getByText(/Denver County, Colorado, US/i)).toBeInTheDocument();
      });

      fireEvent.keyDown(originInput, { key: "ArrowDown" });
      fireEvent.keyDown(originInput, { key: "Enter" });

      expect(onOriginChange).toHaveBeenLastCalledWith({
        name: "Denver, CO",
        label: "Denver, CO",
        lng: -104.9903,
        lat: 39.7392,
      });
    });
  });

  describe("Agentation UI refinements", () => {
    it("caps CheckpointDetailPanel to 10 rows by default, toggles full list, and auto-expands on deep selection", () => {
      const fifteenCheckpoints = Array.from({ length: 15 }, (_, idx) => ({
        index: idx + 1,
        label: `MP ${(idx + 1) * 25}`,
        lng: -75 - idx * 0.1,
        lat: 40.5 + idx * 0.1,
        distance_miles: idx * 25,
        eta_utc: "2026-12-08T12:00:00Z",
        elapsed_seconds: idx * 1800,
        wind_mph: 15,
        wind_dir: "NW",
        rain_in_hr: 0,
        snow_in_hr: 0,
        temp_f: 32,
        risk_level: "low" as const,
        risk_label: "Low",
        risk_score: 0,
        risk_color: "#7DD3FC",
        load_override_applied: false,
        reasons: ["Conditions within normal limits"],
      }));

      const routeWith15: RouteOption = {
        ...MOCK_ROUTES[0],
        checkpoints: fifteenCheckpoints,
      };

      const { rerender } = render(
        <CheckpointDetailPanel
          route={routeWith15}
          originName="Trenton, NJ"
          destinationName="Buffalo, NY"
          intervalMiles={25}
          selectedCheckpointIndex={null}
          onSelectCheckpoint={vi.fn()}
        />,
      );

      expect(screen.queryByText(/Showing 10 of 15 checkpoints/i)).not.toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: /Inspect checkpoint/i })).toHaveLength(10);

      fireEvent.click(screen.getByRole("button", { name: /View all/i }));
      expect(screen.getAllByRole("button", { name: /Inspect checkpoint/i })).toHaveLength(15);
      expect(screen.getByRole("button", { name: /Show 10/i })).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Show 10/i }));
      expect(screen.getAllByRole("button", { name: /Inspect checkpoint/i })).toHaveLength(10);

      rerender(
        <CheckpointDetailPanel
          route={routeWith15}
          originName="Trenton, NJ"
          destinationName="Buffalo, NY"
          intervalMiles={25}
          selectedCheckpointIndex={14}
          onSelectCheckpoint={vi.fn()}
        />,
      );

      expect(screen.getAllByRole("button", { name: /Inspect checkpoint/i })).toHaveLength(15);
      expect(screen.getByRole("button", { name: /Inspect checkpoint 14/i })).toBeInTheDocument();
    });

    it("renders route metrics and View quick-switch action in RecommendationBanner", () => {
      const onSelectRecommended = vi.fn();
      render(
        <RecommendationBanner
          loading={false}
          mode="demo"
          recommendedRoute={MOCK_ROUTES[0]}
          activeRouteId="r3"
          onSelectRecommended={onSelectRecommended}
          recommendation={{
            recommended_code: "R1",
            fastest_code: "R3",
            severity_status: "recommended",
            headline: "20 min longer · avoids 38 severe miles",
            subheadline: "Recommended route vs. fastest (6h 52m vs. 6h 32m), with 0 severe miles.",
          }}
        />,
      );

      expect(screen.getByText("R1")).toBeInTheDocument();
      expect(screen.getByText("Recommended")).toBeInTheDocument();
      expect(screen.getByText("0 severe mi")).toBeInTheDocument();
      expect(screen.getByText(/6h 52m · 374 mi/i)).toBeInTheDocument();

      const viewBtn = screen.getByRole("button", { name: /View R1/i });
      fireEvent.click(viewBtn);
      expect(onSelectRecommended).toHaveBeenCalledTimes(1);
    });

    it("renders TopBar as a draggable corner Floating Action Button without header logo/title", () => {
      const onSelectMode = vi.fn();
      const onSelectLane = vi.fn();
      const { container } = render(
        <TopBar mode="demo" onSelectMode={onSelectMode} onSelectLane={onSelectLane} />,
      );

      expect(screen.queryByRole("heading", { name: /Route Weather/i })).not.toBeInTheDocument();

      const fabContainer = container.firstElementChild as HTMLElement;
      expect(fabContainer.className).toContain("bottom-4");
      expect(fabContainer.className).toContain("right-4");

      const fabTrigger = screen.getByRole("button", { name: /Demo replay/i });
      fireEvent.click(fabTrigger);

      const menu = screen.getByRole("menu");
      expect(menu).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Live API/i }));
      expect(onSelectMode).toHaveBeenCalledWith("live");

      fireEvent.click(fabTrigger);
      fireEvent.click(screen.getByRole("menuitem", { name: /Champaign, IL → Chicago, IL/i }));
      expect(onSelectLane).toHaveBeenCalledTimes(1);

      // Simulate pointer drag > 5px: repositions FAB and swallows post-drag click
      fireEvent.pointerDown(fabTrigger, { clientX: 100, clientY: 100, button: 0 });
      fireEvent.pointerMove(window, { clientX: 220, clientY: 240 });
      fireEvent.pointerUp(window);
      fireEvent.click(fabTrigger);

      expect(fabContainer.style.left).toBe("120px");
      expect(fabContainer.style.top).toBe("140px");
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();

      // Clicking after drag opens menu normally
      fireEvent.click(fabTrigger);
      expect(screen.getByRole("menu")).toBeInTheDocument();
    });
  });
});
