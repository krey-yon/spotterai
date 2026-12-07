import { useEffect, useState } from "react";
import { AlertCircle, ExternalLink, RefreshCw } from "lucide-react";
import { CheckpointDetailPanel } from "./components/CheckpointDetailPanel";
import { ControlBar } from "./components/ControlBar";
import { isVerifiedLocation } from "./components/LocationCombobox";
import { MapErrorBoundary } from "./components/MapErrorBoundary";
import { RecommendationBanner } from "./components/RecommendationBanner";
import { RouteComparisonTable } from "./components/RouteComparisonTable";
import { RouteMap } from "./components/RouteMap";
import { TopBar, type PresetLane } from "./components/TopBar";
import { useForecastPlayer } from "./hooks/useForecastPlayer";
import { useRouteAnalysis } from "./hooks/useRouteAnalysis";
import type {
  AnalyzeRoutesPayload,
  Checkpoint,
  CheckpointInterval,
  DataMode,
  LocationValue,
} from "./types/routing";

const INITIAL_ORIGIN: LocationValue = {
  name: "Trenton, NJ",
  lng: -74.7429,
  lat: 40.2171,
};

const INITIAL_DESTINATION: LocationValue = {
  name: "Buffalo, NY",
  lng: -78.8784,
  lat: 42.8864,
};

// Dec 8, 06:00 ET (EST = UTC-5) -> 11:00Z
const INITIAL_DEPARTURE_UTC = "2026-12-08T11:00:00.000Z";

export function App() {
  const [mode, setMode] = useState<DataMode>("demo");
  const [origin, setOrigin] = useState<LocationValue>(INITIAL_ORIGIN);
  const [destination, setDestination] = useState<LocationValue>(INITIAL_DESTINATION);
  const [departureUtc, setDepartureUtc] = useState<string>(INITIAL_DEPARTURE_UTC);
  const [loadWeightLbs, setLoadWeightLbs] = useState<number>(42000);
  const [intervalMiles, setIntervalMiles] = useState<CheckpointInterval>(25);

  const [selectedRouteId, setSelectedRouteId] = useState<string>("");
  const [selectedCheckpoint, setSelectedCheckpoint] = useState<Checkpoint | null>(
    null,
  );

  const initialPayload: AnalyzeRoutesPayload = {
    origin: INITIAL_ORIGIN,
    destination: INITIAL_DESTINATION,
    departure_time: INITIAL_DEPARTURE_UTC,
    load_weight_lbs: 42000,
    interval_miles: 25,
    mode: "demo",
  };

  const { data, loading, error, fetchedAtUtc, runAnalysis } =
    useRouteAnalysis(initialPayload);
  const { hourOffset, isPlaying, togglePlay, selectHour } = useForecastPlayer(6, 48);

  useEffect(() => {
    if (!data?.routes.length) return;
    setSelectedRouteId((prev) => {
      if (prev && data.routes.some((r) => r.id === prev)) return prev;
      return (data.mode === "demo" ? data.routes.find((route) => route.is_fastest) : null)?.id ?? data.routes[0].id;
    });
    setSelectedCheckpoint(null);
  }, [data]);

  const buildPayload = (overrides?: Partial<AnalyzeRoutesPayload>): AnalyzeRoutesPayload => ({
    origin,
    destination,
    departure_time: departureUtc,
    load_weight_lbs: loadWeightLbs,
    interval_miles: intervalMiles,
    mode,
    ...overrides,
  });

  const isDefaultDemoCorridor = (orig: LocationValue, dest: LocationValue) => {
    const o = orig.name.trim().toLowerCase();
    const d = dest.name.trim().toLowerCase();
    return (
      (o === "trenton, nj" && d === "buffalo, ny") ||
      (o === "buffalo, ny" && d === "trenton, nj")
    );
  };

  const handleCalculate = (overrides?: Partial<AnalyzeRoutesPayload>) => {
    const nextOrigin = (overrides?.origin as LocationValue | undefined) ?? origin;
    const nextDest = (overrides?.destination as LocationValue | undefined) ?? destination;
    let nextMode = overrides?.mode ?? mode;

    // Auto-switch to free Live API when custom cities are entered from Demo mode
    if (
      overrides?.mode === undefined &&
      nextMode === "demo" &&
      !isDefaultDemoCorridor(nextOrigin, nextDest)
    ) {
      nextMode = "live";
      setMode("live");
    }

    void runAnalysis(buildPayload({ ...overrides, mode: nextMode }));
  };

  const handleSwap = () => {
    const nextOrig = destination;
    const nextDest = origin;
    setOrigin(nextOrig);
    setDestination(nextDest);
    if (isVerifiedLocation(nextOrig) && isVerifiedLocation(nextDest)) {
      handleCalculate({ origin: nextOrig, destination: nextDest });
    }
  };

  const handleIntervalChange = (nextInterval: CheckpointInterval) => {
    setIntervalMiles(nextInterval);
    handleCalculate({ interval_miles: nextInterval });
  };

  const handleToggleMode = (nextMode: DataMode) => {
    setMode(nextMode);
    handleCalculate({ mode: nextMode });
  };

  const handleSelectLane = (lane: PresetLane) => {
    setMode(lane.mode);
    setOrigin(lane.origin);
    setDestination(lane.destination);
    handleCalculate({
      mode: lane.mode,
      origin: lane.origin,
      destination: lane.destination,
    });
  };

  const activeRoute =
    data?.routes.find((r) => r.id === selectedRouteId) ?? data?.routes[0] ?? null;

  const recommendedRoute = data?.routes.find((route) => route.is_recommended);

  const displayOrigin = data?.origin.name ?? origin.name;
  const displayDest = data?.destination.name ?? destination.name;

  const isStale = Boolean(
    data &&
      !loading &&
      (origin.name.trim().toLowerCase() !== data.origin.name.trim().toLowerCase() ||
        destination.name.trim().toLowerCase() !== data.destination.name.trim().toLowerCase() ||
        Math.round(loadWeightLbs) !== Math.round(data.load_weight_lbs) ||
        new Date(departureUtc).getTime() !== new Date(data.departure_utc).getTime()),
  );

  const inspectTargetRoute =
    data?.routes.find(
      (r) => r.is_fastest && !r.is_recommended && r.summary.worst_stretch,
    ) ??
    data?.routes.find(
      (r) => !r.is_recommended && r.summary.worst_stretch,
    ) ??
    data?.routes.find((r) => r.summary.worst_stretch) ??
    null;

  const inspectTarget =
    inspectTargetRoute && inspectTargetRoute.summary.worst_stretch
      ? {
          routeCode: inspectTargetRoute.code,
          label: inspectTargetRoute.summary.worst_stretch.start_label,
        }
      : null;

  const handleInspectWorst = () => {
    if (!inspectTargetRoute?.summary.worst_stretch) return;
    const targetCp = inspectTargetRoute.checkpoints.find(
      (c) => c.index === inspectTargetRoute.summary.worst_stretch?.checkpoint_index,
    );
    setSelectedRouteId(inspectTargetRoute.id);
    if (targetCp) {
      setSelectedCheckpoint(targetCp);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--rw-bg)] text-slate-900">
      <TopBar
        mode={mode}
        onSelectMode={handleToggleMode}
        onSelectLane={handleSelectLane}
      />

      <ControlBar
        origin={origin}
        destination={destination}
        departureUtc={departureUtc}
        loadWeightLbs={loadWeightLbs}
        intervalMiles={intervalMiles}
        loading={loading}
        onOriginChange={setOrigin}
        onDestinationChange={setDestination}
        onSwapLocations={handleSwap}
        onDepartureChange={(iso) => {
          setDepartureUtc(iso);
        }}
        onLoadWeightChange={(lbs) => {
          setLoadWeightLbs(lbs);
        }}
        onIntervalChange={handleIntervalChange}
        onSubmit={() => handleCalculate()}
      />

      <main className="dashboard-shell py-3">
        {error && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="font-semibold">{error.message}</p>
                {error.hint && <p className="text-xs text-red-700">{error.hint}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCalculate()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
              {mode === "live" && (
                <button
                  type="button"
                  onClick={() => handleToggleMode("demo")}
                  className="rounded-lg bg-[#1D5FD1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#174EB0]"
                >
                  Use Demo Data
                </button>
              )}
            </div>
          </div>
        )}

        <div className="dashboard-grid">
          {(data?.recommendation || loading) && (
            <div className="dashboard-recommendation">
              <RecommendationBanner
                recommendation={data?.recommendation}
                recommendedRoute={recommendedRoute}
                activeRouteId={activeRoute?.id}
                onSelectRecommended={
                  recommendedRoute
                    ? () => {
                        setSelectedRouteId(recommendedRoute.id);
                        setSelectedCheckpoint(null);
                      }
                    : undefined
                }
                mode={data?.mode ?? mode}
                fetchedAtUtc={fetchedAtUtc}
                loading={loading}
              />
            </div>
          )}

          <div className="dashboard-map">
            <MapErrorBoundary>
              <RouteMap
                routes={data?.routes ?? []}
                selectedRouteId={activeRoute?.id ?? ""}
                selectedCheckpoint={selectedCheckpoint}
                originName={displayOrigin}
                destinationName={displayDest}
                heatmapFrames={data?.heatmap_frames ?? []}
                hourOffset={hourOffset}
                isPlaying={isPlaying}
                onTogglePlay={togglePlay}
                onHourChange={selectHour}
                onSelectRoute={(routeId) => {
                  setSelectedRouteId(routeId);
                  setSelectedCheckpoint(null);
                }}
                onSelectCheckpoint={(cp) => setSelectedCheckpoint(cp)}
              />
            </MapErrorBoundary>
          </div>

          <div className="dashboard-results">
            <RouteComparisonTable
              routes={data?.routes ?? []}
              selectedRouteId={activeRoute?.id ?? ""}
              originName={displayOrigin}
              destinationName={displayDest}
              intervalMiles={data?.interval_miles ?? intervalMiles}
              routesRequested={data?.routes_requested}
              routesReturned={data?.routes_returned}
              isStale={isStale}
              loading={loading}
              onSelectRoute={(routeId) => {
                setSelectedRouteId(routeId);
                setSelectedCheckpoint(null);
              }}
            />

            {activeRoute && (
              <div className="dashboard-panel route-status">
                {recommendedRoute && (
                  <button
                    type="button"
                    className="route-status-chip"
                    onClick={() => {
                      setSelectedRouteId(recommendedRoute.id);
                      setSelectedCheckpoint(null);
                    }}
                  >
                    <span className="route-code" style={{ backgroundColor: recommendedRoute.badge_color }}>
                      {recommendedRoute.code}
                    </span>
                    Recommended
                  </button>
                )}
                <span className="route-status-chip">
                  <span className="route-code" style={{ backgroundColor: activeRoute.badge_color }}>
                    {activeRoute.code}
                  </span>
                  Viewing
                </span>
                {inspectTarget && (
                  <button
                    type="button"
                    onClick={handleInspectWorst}
                    title={`Jump to ${inspectTarget.routeCode}'s worst stretch (${inspectTarget.label})`}
                    className="route-inspect"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    Inspect worst stretch
                  </button>
                )}
              </div>
            )}

            <CheckpointDetailPanel
              route={activeRoute}
              originName={displayOrigin}
              destinationName={displayDest}
              departureUtc={data?.departure_utc ?? departureUtc}
              intervalMiles={data?.interval_miles ?? intervalMiles}
              mode={data?.mode ?? mode}
              selectedCheckpointIndex={selectedCheckpoint?.index ?? null}
              onSelectCheckpoint={(cp) => setSelectedCheckpoint(cp)}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
