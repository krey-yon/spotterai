import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Info, Loader2, Truck } from "lucide-react";
import { formatDuration, formatEtTimeOnly } from "../lib/format";
import type { CheckpointInterval, RouteOption } from "../types/routing";

type SortColumn = "recommended" | "distance" | "severe" | "high" | "avg_risk" | "duration";
type SortDirection = "asc" | "desc";

interface RouteComparisonTableProps {
  routes: RouteOption[];
  selectedRouteId: string;
  originName: string;
  destinationName: string;
  intervalMiles?: CheckpointInterval;
  routesRequested?: number;
  routesReturned?: number;
  isStale?: boolean;
  loading: boolean;
  onSelectRoute: (routeId: string) => void;
}

export function RouteComparisonTable({
  routes,
  selectedRouteId,
  originName,
  destinationName,
  intervalMiles = 25,
  routesRequested,
  routesReturned,
  isStale = false,
  loading,
  onSelectRoute,
}: RouteComparisonTableProps) {
  const [sortCol, setSortCol] = useState<SortColumn>("recommended");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [showRulesTip, setShowRulesTip] = useState(false);

  const toggleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
  };

  const sortedRoutes = useMemo(() => {
    const copy = [...routes];
    if (sortCol === "recommended") {
      return sortDir === "asc" ? copy : copy.reverse();
    }
    copy.sort((a, b) => {
      let diff = 0;
      if (sortCol === "distance") {
        diff = a.distance_miles - b.distance_miles;
      } else if (sortCol === "severe") {
        diff = a.summary.severe_miles - b.summary.severe_miles;
      } else if (sortCol === "high") {
        diff = a.summary.high_miles - b.summary.high_miles;
      } else if (sortCol === "avg_risk") {
        diff = a.summary.average_risk - b.summary.average_risk;
      } else if (sortCol === "duration") {
        diff = a.summary.duration_seconds - b.summary.duration_seconds;
      }
      return sortDir === "asc" ? diff : -diff;
    });
    return copy;
  }, [routes, sortCol, sortDir]);

  const SortIcon = ({ col }: { col: SortColumn }) => {
    if (sortCol !== col) return null;
    return sortDir === "asc" ? (
      <ArrowUp className="h-3 w-3 text-[#1D5FD1]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#1D5FD1]" />
    );
  };

  if (loading && routes.length === 0) {
    return (
      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
        <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
        <div className="h-14 animate-pulse rounded bg-slate-100" />
        <div className="h-14 animate-pulse rounded bg-slate-100" />
        <div className="h-14 animate-pulse rounded bg-slate-100" />
      </div>
    );
  }

  return (
    <section
      aria-label="Route comparison"
      className="dashboard-panel comparison-panel"
    >
      <div className="comparison-header relative flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-slate-200 px-3 py-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[14px] font-bold text-slate-900">
            {routes.length} routes{" "}
            <span className="font-normal text-slate-600">
              ({originName} → {destinationName})
            </span>
          </h2>
          {routesRequested &&
            routesReturned !== undefined &&
            routesReturned < routesRequested && (
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                Provider returned {routesReturned} of {routesRequested} requested
              </span>
            )}
        </div>

        <div className="relative flex items-center gap-2">
          <span className="comparison-estimate hidden sm:inline text-xs text-slate-600">
            Est. from {intervalMiles}-mi samples
          </span>
          {sortCol !== "recommended" && (
            <button
              type="button"
              onClick={() => {
                setSortCol("recommended");
                setSortDir("asc");
              }}
              className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-[#1D5FD1] hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            aria-label="Route ranking and sort options"
            aria-expanded={showRulesTip}
            title="Route ranking and sort options"
            onClick={() => setShowRulesTip((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {showRulesTip && (
            <div className="absolute right-0 top-full z-20 mt-1 w-64 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 shadow-lg">
              <p className="font-semibold text-slate-900">Recommendation Priority</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>Fewest No-Travel &amp; Severe miles</li>
                <li>Fewest High-risk miles</li>
                <li>Lowest average corridor risk (0–4)</li>
                <li>Shortest travel time</li>
              </ol>
              <button
                type="button"
                onClick={() => {
                  toggleSort("avg_risk");
                  setShowRulesTip(false);
                }}
                className="mt-2 inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 font-semibold hover:bg-slate-50"
              >
                Avg risk
                <SortIcon col="avg_risk" />
              </button>
            </div>
          )}
        </div>
      </div>

      {isStale && !loading && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs font-semibold text-amber-900"
        >
          <span>Outdated — inputs changed. Click Calculate Routes to update.</span>
        </div>
      )}

      {loading && routes.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 border-b border-blue-100 bg-blue-50/80 px-4 py-1.5 text-xs font-medium text-[#1D5FD1]"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Refreshing routes &amp; forecasts...</span>
        </div>
      )}

      <div role="region" aria-label="Route metrics" tabIndex={0} className={`overflow-x-auto transition-opacity ${loading && routes.length > 0 ? "opacity-65" : ""}`}>
        <table className="dashboard-table comparison-table">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-700">
              <th scope="col" className="py-2 pl-4 pr-1.5 w-7">#</th>
              <th scope="col" className="py-2 px-1.5">Route</th>
              <th scope="col" className="text-right">
                <button type="button" onClick={() => toggleSort("distance")} className="table-sort">
                  Distance <SortIcon col="distance" />
                </button>
              </th>
              <th scope="col" className="py-2 px-1.5 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort("severe")}
                  className={`inline-flex items-center gap-1 hover:text-slate-900 focus-visible:outline-none focus-visible:underline ${
                    sortCol === "severe" ? "font-bold text-[#1D5FD1]" : ""
                  }`}
                >
                  <span>Severe mi</span>
                  <SortIcon col="severe" />
                </button>
              </th>
              <th scope="col" className="py-2 px-1.5 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort("high")}
                  className={`inline-flex items-center gap-1 hover:text-slate-900 focus-visible:outline-none focus-visible:underline ${
                    sortCol === "high" ? "font-bold text-[#1D5FD1]" : ""
                  }`}
                >
                  <span>High mi</span>
                  <SortIcon col="high" />
                </button>
              </th>
              <th scope="col" className="py-2 pl-1.5 pr-4 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort("duration")}
                  aria-label="ETA (duration)"
                  className={`inline-flex items-center gap-1 hover:text-slate-900 focus-visible:outline-none focus-visible:underline ${
                    sortCol === "duration" ? "font-bold text-[#1D5FD1]" : ""
                  }`}
                >
                  <span>ETA<span className="comparison-duration-heading"> (duration)</span></span>
                  <SortIcon col="duration" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!routes.length && (
              <tr><td colSpan={6} className="text-slate-600">Enter a corridor and calculate routes to compare forecasts.</td></tr>
            )}
            {sortedRoutes.map((route) => {
              const selected = route.id === selectedRouteId;
              const lastCp = route.checkpoints[route.checkpoints.length - 1];
              const etaLabel = lastCp ? `${formatEtTimeOnly(lastCp.eta_utc)} ET` : "—";
              const durLabel = formatDuration(route.duration_seconds);
              const loadRuleCount =
                route.summary.load_override_count ??
                route.checkpoints.filter((c) => c.load_override_applied).length;

              return (
                <tr
                  key={route.id}
                  title={`Average risk: ${route.summary.average_risk.toFixed(2)} out of 4`}
                  onClick={(event) => {
                    if (!(event.target instanceof HTMLInputElement)) onSelectRoute(route.id);
                  }}
                  style={selected ? { backgroundColor: `color-mix(in srgb, ${route.badge_color} 8%, white)` } : undefined}
                  className={`cursor-pointer transition-colors ${
                    selected
                      ? "bg-[#EFF6FF] hover:bg-[#DBEAFE]/70"
                      : "bg-white hover:bg-slate-50"
                  }`}
                >
                  <td className="py-2.5 pl-4 pr-1.5 align-middle">
                    <input
                      type="radio"
                      name="selected-route"
                      aria-label={`Select ${route.code} ${route.role_title}`}
                      checked={selected}
                      onChange={() => onSelectRoute(route.id)}
                      className="comparison-radio cursor-pointer align-middle"
                      style={{ accentColor: route.badge_color }}
                    />
                  </td>
                  <td className="py-2.5 px-1.5 align-middle">
                    <div className="comparison-route flex items-center gap-2">
                      <span
                        className="route-code"
                        style={{ backgroundColor: route.badge_color }}
                      >
                        {route.code}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900" title={route.role_subtitle}>
                            {route.role_title}
                          </span>
                          {loadRuleCount > 0 && (
                            <span
                              title={`${loadRuleCount} checkpoint(s) elevated by payload wind rule`}
                              className="inline-flex items-center rounded bg-amber-50 p-0.5 text-amber-800"
                            >
                              <Truck size={12} aria-hidden="true" />
                              <span className="sr-only">Load rule</span>
                            </span>
                          )}
                          {route.summary.has_no_travel && (
                            <span className="comparison-route-detail rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              No Travel (rule) {Math.round(route.summary.no_travel_miles)} mi
                            </span>
                          )}
                          {route.summary.is_incomplete && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              Incomplete
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="text-right tabular-nums whitespace-nowrap">
                    {Math.round(route.distance_miles)} mi
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-semibold tabular-nums text-slate-900">
                    {Math.round(route.summary.severe_miles)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-semibold tabular-nums text-slate-900">
                    {Math.round(route.summary.high_miles)}
                  </td>
                  <td className="py-2.5 pl-1.5 pr-4 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                    {etaLabel}{" "}
                    <span className="comparison-duration font-normal text-slate-600">({durLabel})</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
