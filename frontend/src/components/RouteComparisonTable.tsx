import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Info, Loader2 } from "lucide-react";
import { formatDuration, formatEtTimeOnly } from "../lib/format";
import type { CheckpointInterval, RouteOption } from "../types/routing";

type SortColumn = "recommended" | "severe" | "high" | "avg_risk" | "duration";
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
      if (sortCol === "severe") {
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
    if (sortCol !== col) return <ArrowUpDown className="h-3 w-3 text-slate-400" />;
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
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[15px] font-bold text-slate-900">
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
          <span className="hidden sm:inline text-xs text-slate-600">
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
            title="View 4-tier route ranking priority rules"
            onClick={() => setShowRulesTip((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
          >
            <span>Sortable routes</span>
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

      <div className={`overflow-x-auto transition-opacity ${loading && routes.length > 0 ? "opacity-65" : ""}`}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-700">
              <th className="py-2 pl-4 pr-1.5 w-7">#</th>
              <th className="py-2 px-1.5">Route</th>
              <th className="py-2 px-1.5 text-right whitespace-nowrap">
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
              <th className="py-2 px-1.5 text-right whitespace-nowrap">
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
              <th className="py-2 px-1.5 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort("avg_risk")}
                  title="Distance-weighted average risk score (0.00 = Low, 4.00 = No Travel)"
                  className={`inline-flex items-center gap-1 hover:text-slate-900 focus-visible:outline-none focus-visible:underline ${
                    sortCol === "avg_risk" ? "font-bold text-[#1D5FD1]" : ""
                  }`}
                >
                  <span>Avg risk</span>
                  <SortIcon col="avg_risk" />
                </button>
              </th>
              <th className="py-2 pl-1.5 pr-4 text-right whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => toggleSort("duration")}
                  className={`inline-flex items-center gap-1 hover:text-slate-900 focus-visible:outline-none focus-visible:underline ${
                    sortCol === "duration" ? "font-bold text-[#1D5FD1]" : ""
                  }`}
                >
                  <span>ETA (duration)</span>
                  <SortIcon col="duration" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-[13px]">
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
                  onClick={() => onSelectRoute(route.id)}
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
                      className="h-4 w-4 cursor-pointer accent-[#1D5FD1]"
                    />
                  </td>
                  <td className="py-2.5 px-1.5 align-middle">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex min-w-[30px] items-center justify-center rounded-md px-1.5 py-0.5 text-xs font-bold text-white"
                        style={{ backgroundColor: route.badge_color }}
                      >
                        {route.code}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900">
                            {route.role_title}
                          </span>
                          {selected && !route.is_recommended && (
                            <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#1D5FD1]">
                              Viewing
                            </span>
                          )}
                          {loadRuleCount > 0 && (
                            <span
                              title={`${loadRuleCount} checkpoint(s) elevated by payload wind rule`}
                              className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                            >
                              Load rule
                            </span>
                          )}
                          {route.summary.has_no_travel && (
                            <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              No Travel (rule) {Math.round(route.summary.no_travel_miles)} mi
                            </span>
                          )}
                          {route.summary.is_incomplete && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              Incomplete
                            </span>
                          )}
                        </div>
                        <p className="text-xs leading-snug text-slate-600">
                          {route.role_subtitle}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-semibold tabular-nums text-slate-900">
                    {Math.round(route.summary.severe_miles)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-semibold tabular-nums text-slate-900">
                    {Math.round(route.summary.high_miles)}
                  </td>
                  <td className="py-2.5 px-1.5 text-right font-medium tabular-nums text-slate-700">
                    {route.summary.average_risk.toFixed(2)}
                  </td>
                  <td className="py-2.5 pl-1.5 pr-4 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                    {etaLabel}{" "}
                    <span className="font-normal text-slate-600">({durLabel})</span>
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
