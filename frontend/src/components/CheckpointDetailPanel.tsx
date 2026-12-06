import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Flag,
  HelpCircle,
  MapPin,
  OctagonAlert,
  Snowflake,
} from "lucide-react";
import {
  formatDuration,
  formatEtCheckpointTime,
  formatEtTimeOnly,
  formatRainOrDash,
  formatSnowOrDash,
} from "../lib/format";
import { isElevatedRisk } from "../lib/risk";
import type { Checkpoint, CheckpointInterval, RouteOption } from "../types/routing";

interface CheckpointDetailPanelProps {
  route: RouteOption | null;
  originName: string;
  destinationName: string;
  departureUtc?: string;
  intervalMiles: CheckpointInterval;
  selectedCheckpointIndex: number | null;
  onSelectCheckpoint: (checkpoint: Checkpoint) => void;
}

export function CheckpointDetailPanel({
  route,
  originName,
  destinationName,
  departureUtc,
  intervalMiles,
  selectedCheckpointIndex,
  onSelectCheckpoint,
}: CheckpointDetailPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedAll, setExpandedAll] = useState(false);
  const [hazardsOnly, setHazardsOnly] = useState(false);
  const rowRefs = useRef<Record<number, HTMLTableRowElement | null>>({});

  const hazardCheckpoints = useMemo(
    () =>
      route
        ? route.checkpoints.filter(
            (cp) => isElevatedRisk(cp.risk_level) || cp.risk_level === "unknown",
          )
        : [],
    [route],
  );

  if (!route) return null;

  const lastIdx = route.checkpoints.length - 1;
  const worstStretch = route.summary.worst_stretch ?? null;
  const visibleCheckpoints =
    hazardsOnly && hazardCheckpoints.length > 0
      ? hazardCheckpoints
      : route.checkpoints;

  const handleJumpToWorstStretch = () => {
    if (!worstStretch) return;
    const targetCp = route.checkpoints.find(
      (c) => c.index === worstStretch.checkpoint_index,
    );
    if (!targetCp) return;
    if (collapsed) setCollapsed(false);
    onSelectCheckpoint(targetCp);
    window.setTimeout(() => {
      const row = rowRefs.current[targetCp.index];
      if (row && typeof row.scrollIntoView === "function") {
        row.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }, 30);
  };

  return (
    <section
      aria-label="Route checkpoints"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      <div className="space-y-2 border-b border-slate-200 px-4 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md text-left hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex min-w-[32px] items-center justify-center rounded-md px-1.5 py-0.5 text-xs font-bold text-white"
                  style={{ backgroundColor: route.badge_color }}
                >
                  {route.code}
                </span>
                <h2 className="truncate text-[14.5px] font-bold text-slate-900">
                  {route.role_title} — Route Checkpoints
                </h2>
              </div>
              <p className="mt-1 truncate text-xs text-slate-600 tabular-nums">
                {originName} → {destinationName} &nbsp;·&nbsp;{" "}
                {route.checkpoints.length} checkpoints &nbsp;·&nbsp;{" "}
                {Math.round(route.summary.severe_miles)} severe mi &nbsp;·&nbsp;{" "}
                {Math.round(route.summary.high_miles)} high mi &nbsp;·&nbsp;{" "}
                {formatDuration(route.duration_seconds)}
              </p>
            </div>
            {collapsed ? (
              <ChevronDown className="h-4.5 w-4.5 shrink-0 text-slate-500" />
            ) : (
              <ChevronUp className="h-4.5 w-4.5 shrink-0 text-slate-500" />
            )}
          </button>
        </div>

        {!collapsed && (hazardCheckpoints.length > 0 || visibleCheckpoints.length > 8 || worstStretch) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {hazardCheckpoints.length > 0 && (
                <div
                  role="group"
                  aria-label="Filter checkpoints"
                  className="inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white"
                >
                  <button
                    type="button"
                    aria-pressed={!hazardsOnly}
                    onClick={() => setHazardsOnly(false)}
                    className={`px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D5FD1] ${
                      !hazardsOnly
                        ? "bg-slate-800 text-white"
                        : "bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    All ({route.checkpoints.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={hazardsOnly}
                    onClick={() => setHazardsOnly(true)}
                    className={`border-l border-slate-200 px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D5FD1] ${
                      hazardsOnly
                        ? "bg-slate-800 text-white"
                        : "bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    Hazards ({hazardCheckpoints.length})
                  </button>
                </div>
              )}
              {visibleCheckpoints.length > 8 && (
                <button
                  type="button"
                  onClick={() => setExpandedAll((prev) => !prev)}
                  className="inline-flex shrink-0 items-center rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
                >
                  {expandedAll ? "Compact" : "Expand all"}
                </button>
              )}
            </div>
            {worstStretch && (
              <button
                type="button"
                onClick={handleJumpToWorstStretch}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Jump to worst stretch</span>
              </button>
            )}
          </div>
        )}
      </div>

      {!collapsed && worstStretch && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-2 text-xs">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="rounded-full px-2 py-0.5 text-[10.5px] font-bold text-white"
                style={{ backgroundColor: worstStretch.risk_color }}
              >
                {worstStretch.risk_label} stretch
              </span>
              <span className="font-semibold text-slate-900">
                {worstStretch.start_label === worstStretch.end_label
                  ? worstStretch.start_label
                  : `${worstStretch.start_label} → ${worstStretch.end_label}`}
              </span>
              <span className="text-slate-600 tabular-nums">
                (MP {Math.round(worstStretch.start_mile)}–{Math.round(worstStretch.end_mile)} ·{" "}
                {formatEtTimeOnly(worstStretch.start_eta_utc)}–
                {formatEtTimeOnly(worstStretch.end_eta_utc)} ET)
              </span>
            </div>
            {worstStretch.reasons.length > 0 && (
              <p className="mt-0.5 text-xs text-slate-700">
                {worstStretch.reasons.join(" · ")}
              </p>
            )}
          </div>
        </div>
      )}

      {!collapsed && (
        <div className={expandedAll ? "overflow-x-auto" : "max-h-[340px] overflow-auto"}>
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs">
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700">
                <th className="py-2 pl-4 pr-1.5 w-8">#</th>
                <th className="py-2 px-1.5">
                  Checkpoint{" "}
                  <span className="font-normal text-slate-600">
                    (≈ every {intervalMiles} mi)
                  </span>
                </th>
                <th className="py-2 px-1.5">ETA (ET)</th>
                <th className="py-2 px-1.5 text-right">Rain (in/hr)</th>
                <th className="py-2 px-1.5 text-right">Snow (in/hr)</th>
                <th className="py-2 pl-1.5 pr-4 text-right">Wind (mph)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[13px]">
              {visibleCheckpoints.map((cp) => {
                const isFirst = cp.index === 1;
                const isLast = cp.index === route.checkpoints[lastIdx]?.index;
                const elevated = isElevatedRisk(cp.risk_level);
                const selected = selectedCheckpointIndex === cp.index;

                let rowBg = "bg-white hover:bg-slate-50";
                if (selected) {
                  rowBg = "bg-blue-50/90 hover:bg-blue-50";
                } else if (cp.risk_level === "no_travel") {
                  rowBg = "bg-slate-100/90 hover:bg-slate-200/70";
                } else if (cp.risk_level === "severe") {
                  rowBg = "bg-red-50/75 hover:bg-red-50";
                } else if (cp.risk_level === "high") {
                  rowBg = "bg-purple-50/70 hover:bg-purple-50";
                }

                return (
                  <tr
                    key={`${route.id}-cp-${cp.index}`}
                    ref={(el) => {
                      rowRefs.current[cp.index] = el;
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`Inspect checkpoint ${cp.index}: ${cp.label}`}
                    onClick={() => onSelectCheckpoint(cp)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectCheckpoint(cp);
                      }
                    }}
                    className={`cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D5FD1] ${rowBg}`}
                  >
                    <td className="py-2 pl-4 pr-1.5 align-middle">
                      <div className="flex items-center gap-1.5 tabular-nums text-slate-600">
                        <span className="inline-flex w-4 justify-center">
                          {isFirst ? (
                            <MapPin className="h-3.5 w-3.5 text-[#1D5FD1]" />
                          ) : isLast ? (
                            <Flag className="h-3.5 w-3.5 text-slate-800" />
                          ) : cp.risk_level === "unknown" ? (
                            <HelpCircle className="h-3.5 w-3.5 text-slate-400" />
                          ) : cp.risk_level === "no_travel" ? (
                            <OctagonAlert className="h-3.5 w-3.5 text-slate-700" />
                          ) : elevated ? (
                            <Snowflake
                              className="h-3.5 w-3.5"
                              style={{ color: cp.risk_color }}
                            />
                          ) : null}
                        </span>
                        <span className="font-medium text-slate-700">{cp.index}</span>
                      </div>
                    </td>
                    <td className="py-2 px-1.5 align-middle">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={
                            isFirst || isLast || elevated
                              ? "font-semibold text-slate-900"
                              : "font-medium text-slate-800"
                          }
                        >
                          {cp.label}
                        </span>
                        {elevated && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[10.5px] font-bold text-white"
                            style={{ backgroundColor: cp.risk_color }}
                          >
                            {cp.risk_label}
                          </span>
                        )}
                        {cp.risk_level === "unknown" && (
                          <span className="rounded bg-slate-200 px-1 py-0.5 text-[10.5px] font-semibold text-slate-700">
                            Unknown
                          </span>
                        )}
                        {cp.load_override_applied && (
                          <span
                            title="Elevated due to payload weight + wind load rule"
                            className="rounded bg-amber-100 px-1 py-0.5 text-[10.5px] font-semibold text-amber-900"
                          >
                            Load rule
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-1.5 align-middle tabular-nums text-slate-700 whitespace-nowrap">
                      <span className={isFirst || isLast ? "font-semibold text-slate-900" : ""}>
                        {formatEtCheckpointTime(
                          cp.eta_utc,
                          departureUtc ?? route.checkpoints[0]?.eta_utc,
                          isFirst,
                        )}
                      </span>
                    </td>
                    <td className="py-2 px-1.5 text-right align-middle tabular-nums text-slate-800">
                      {formatRainOrDash(cp.rain_in_hr, isFirst || isLast)}
                    </td>
                    <td className="py-2 px-1.5 text-right align-middle tabular-nums text-slate-800">
                      {formatSnowOrDash(cp.snow_in_hr, isFirst || isLast)}
                    </td>
                    <td className="py-2 pl-1.5 pr-4 text-right align-middle font-medium tabular-nums text-slate-800 whitespace-nowrap">
                      {cp.wind_mph !== null
                        ? `${cp.wind_dir} ${Math.round(cp.wind_mph)}`
                        : "Unknown"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
