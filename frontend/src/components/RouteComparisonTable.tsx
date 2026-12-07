import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  HelpCircle,
  Loader2,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { formatDuration, formatEtTimeOnly } from "../lib/format";
import type { RecommendationBannerData, RouteOption } from "../types/routing";

type SortColumn = "recommended" | "distance" | "severe" | "high" | "duration";
type SortDirection = "asc" | "desc";

interface RouteComparisonTableProps {
  routes: RouteOption[];
  selectedRouteId: string;
  originName: string;
  destinationName: string;
  recommendation?: RecommendationBannerData | null;
  routesRequested?: number;
  routesReturned?: number;
  isStale?: boolean;
  loading: boolean;
  inspectLabel?: string | null;
  onInspectWorst?: () => void;
  onSelectRoute: (routeId: string) => void;
}

export function RouteComparisonTable({
  routes,
  selectedRouteId,
  originName,
  destinationName,
  recommendation,
  routesRequested,
  routesReturned,
  isStale = false,
  loading,
  inspectLabel,
  onInspectWorst,
  onSelectRoute,
}: RouteComparisonTableProps) {
  const [sortCol, setSortCol] = useState<SortColumn>("recommended");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");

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
        <div className="h-10 animate-pulse rounded bg-emerald-50/70" />
        <div className="h-12 animate-pulse rounded bg-slate-100" />
        <div className="h-12 animate-pulse rounded bg-slate-100" />
        <div className="h-12 animate-pulse rounded bg-slate-100" />
      </div>
    );
  }

  const recommendedRoute = routes.find((r) => r.is_recommended) ?? null;
  const fastestRoute = routes.find((r) => r.is_fastest) ?? null;

  const isDanger = recommendation?.severity_status === "danger";
  const isUnknown = recommendation?.severity_status === "unknown";
  const isOptimal = recommendation?.severity_status === "optimal";

  const statusHeaderClasses = isDanger
    ? "border-b border-red-200/80 bg-red-50/75"
    : isUnknown
      ? "border-b border-amber-200/80 bg-amber-50/75"
      : "border-b border-emerald-200/70 bg-emerald-50/65";

  const iconBadgeClasses = isDanger
    ? "bg-red-100/90 text-red-600"
    : isUnknown
      ? "bg-amber-100/90 text-amber-700"
      : "bg-emerald-100/90 text-emerald-700";

  let plainContext = `${originName} → ${destinationName}`;
  if (recommendation?.severity_status === "recommended" && recommendedRoute && fastestRoute) {
    plainContext = `${formatDuration(recommendedRoute.duration_seconds)} vs. ${formatDuration(fastestRoute.duration_seconds)} fastest · ${originName} → ${destinationName}`;
  } else if (isOptimal && recommendedRoute) {
    plainContext = `${Math.round(recommendedRoute.distance_miles)} mi · ${Math.round(recommendedRoute.summary.severe_miles)} severe mi · ${originName} → ${destinationName}`;
  } else if (recommendation?.subheadline) {
    plainContext = recommendation.subheadline;
  }

  return (
    <section
      aria-label="Route comparison"
      className="dashboard-panel comparison-panel overflow-hidden"
    >
      <div
        role="status"
        aria-live="polite"
        className={`flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 ${statusHeaderClasses}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconBadgeClasses}`}
            aria-hidden="true"
          >
            {isDanger ? (
              <AlertTriangle className="h-4.5 w-4.5" strokeWidth={2.1} />
            ) : isUnknown ? (
              <HelpCircle className="h-4.5 w-4.5" strokeWidth={2.1} />
            ) : isOptimal ? (
              <CheckCircle2 className="h-4.5 w-4.5" strokeWidth={2.1} />
            ) : (
              <ShieldCheck className="h-4.5 w-4.5" strokeWidth={2.1} />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {recommendation?.recommended_code && (
                <span
                  className="route-code"
                  style={{ backgroundColor: recommendedRoute?.badge_color ?? "#1D5FD1" }}
                >
                  {recommendation.recommended_code}
                </span>
              )}
              <p className="text-[14.5px] font-bold leading-snug tracking-[-0.01em] text-slate-900">
                {recommendation?.headline ?? `${routes.length} routes`}
              </p>
            </div>
            <p className="mt-0.5 truncate text-xs leading-snug text-slate-600 tabular-nums">
              {plainContext}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {routesRequested &&
            routesReturned !== undefined &&
            routesReturned < routesRequested && (
              <span className="rounded-md bg-white/85 px-2 py-0.5 text-[11px] font-medium text-slate-700 ring-1 ring-slate-200/80">
                Only {routesReturned} routes found
              </span>
            )}

          {sortCol !== "recommended" && (
            <button
              type="button"
              onClick={() => {
                setSortCol("recommended");
                setSortDir("asc");
              }}
              className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#1D5FD1] transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
            >
              Reset
            </button>
          )}

          {onInspectWorst && (
            <button
              type="button"
              onClick={onInspectWorst}
              title={inspectLabel ?? undefined}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/90 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
            >
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span>Inspect worst stretch</span>
            </button>
          )}
        </div>
      </div>

      {isStale && !loading && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-900"
        >
          <span>Inputs changed — click Calculate Routes to update.</span>
        </div>
      )}

      {loading && routes.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 border-b border-blue-100 bg-blue-50/80 px-3.5 py-1.5 text-xs font-medium text-[#1D5FD1]"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          <span>Updating routes...</span>
        </div>
      )}

      <div
        role="region"
        aria-label="Route metrics"
        tabIndex={0}
        className={`overflow-x-auto transition-opacity ${loading && routes.length > 0 ? "opacity-65" : ""}`}
      >
        <table className="dashboard-table comparison-table">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-700">
              <th scope="col" className="w-7 py-2 pl-4 pr-1.5">#</th>
              <th scope="col" className="px-1.5 py-2">Route</th>
              <th scope="col" className="text-right">
                <button type="button" onClick={() => toggleSort("distance")} className="table-sort">
                  Distance <SortIcon col="distance" />
                </button>
              </th>
              <th scope="col" className="whitespace-nowrap px-1.5 py-2 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("severe")}
                  className={`inline-flex items-center gap-1 hover:text-slate-900 focus-visible:outline-none focus-visible:underline ${
                    sortCol === "severe" ? "font-bold text-[#1D5FD1]" : ""
                  }`}
                >
                  <span>Severe</span>
                  <SortIcon col="severe" />
                </button>
              </th>
              <th scope="col" className="whitespace-nowrap px-1.5 py-2 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("high")}
                  className={`inline-flex items-center gap-1 hover:text-slate-900 focus-visible:outline-none focus-visible:underline ${
                    sortCol === "high" ? "font-bold text-[#1D5FD1]" : ""
                  }`}
                >
                  <span>High</span>
                  <SortIcon col="high" />
                </button>
              </th>
              <th scope="col" className="whitespace-nowrap py-2 pl-1.5 pr-4 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("duration")}
                  aria-label="Arrival"
                  className={`inline-flex items-center gap-1 hover:text-slate-900 focus-visible:outline-none focus-visible:underline ${
                    sortCol === "duration" ? "font-bold text-[#1D5FD1]" : ""
                  }`}
                >
                  <span>Arrival</span>
                  <SortIcon col="duration" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {!routes.length && (
              <tr>
                <td colSpan={6} className="text-slate-600">
                  Enter an origin and destination to compare routes.
                </td>
              </tr>
            )}
            {sortedRoutes.map((route) => {
              const selected = route.id === selectedRouteId;
              const lastCp = route.checkpoints[route.checkpoints.length - 1];
              const etaLabel = lastCp ? `${formatEtTimeOnly(lastCp.eta_utc)} ET` : "—";
              const durLabel = formatDuration(route.duration_seconds);
              const loadRuleCount =
                route.summary.load_override_count ??
                route.checkpoints.filter((c) => c.load_override_applied).length;
              const severeMi = Math.round(route.summary.severe_miles);
              const highMi = Math.round(route.summary.high_miles);

              return (
                <tr
                  key={route.id}
                  onClick={(event) => {
                    if (!(event.target instanceof HTMLInputElement)) onSelectRoute(route.id);
                  }}
                  style={
                    selected
                      ? { backgroundColor: `color-mix(in srgb, ${route.badge_color} 8%, white)` }
                      : undefined
                  }
                  className={`cursor-pointer transition-colors ${
                    selected ? "bg-[#EFF6FF] hover:bg-[#DBEAFE]/70" : "bg-white hover:bg-slate-50"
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
                  <td className="px-1.5 py-2.5 align-middle">
                    <div className="comparison-route flex items-center gap-2">
                      <span
                        className="route-code"
                        style={{ backgroundColor: route.badge_color }}
                      >
                        {route.code}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900">
                            {route.role_title}
                          </span>
                          {loadRuleCount > 0 && (
                            <span
                              title="Heavy load wind alert"
                              className="inline-flex items-center rounded bg-amber-50 p-0.5 text-amber-800"
                            >
                              <Truck size={12} aria-hidden="true" />
                              <span className="sr-only">Heavy load alert</span>
                            </span>
                          )}
                          {route.summary.has_no_travel && (
                            <span className="comparison-route-detail rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              Unsafe
                            </span>
                          )}
                          {route.summary.is_incomplete && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                              Partial forecast
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap text-right tabular-nums text-slate-700">
                    {Math.round(route.distance_miles)} mi
                  </td>
                  <td
                    className={`whitespace-nowrap px-1.5 py-2.5 text-right tabular-nums ${
                      severeMi > 0 ? "font-bold text-red-700" : "font-medium text-slate-500"
                    }`}
                  >
                    {severeMi} mi
                  </td>
                  <td
                    className={`whitespace-nowrap px-1.5 py-2.5 text-right tabular-nums ${
                      highMi > 0 ? "font-bold text-purple-700" : "font-medium text-slate-500"
                    }`}
                  >
                    {highMi} mi
                  </td>
                  <td className="whitespace-nowrap py-2.5 pl-1.5 pr-4 text-right tabular-nums text-slate-900">
                    <span className="font-semibold">{etaLabel}</span>{" "}
                    <span className="comparison-duration font-normal text-slate-500">{durLabel}</span>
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
