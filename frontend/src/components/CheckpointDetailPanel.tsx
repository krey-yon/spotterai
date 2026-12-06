import { useState } from "react";
import {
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
  formatEtMonthDayTime,
  formatEtTimeOnly,
  formatSnowOrDash,
} from "../lib/format";
import { isElevatedRisk } from "../lib/risk";
import type { Checkpoint, CheckpointInterval, RouteOption } from "../types/routing";

interface CheckpointDetailPanelProps {
  route: RouteOption | null;
  originName: string;
  destinationName: string;
  intervalMiles: CheckpointInterval;
  selectedCheckpointIndex: number | null;
  onSelectCheckpoint: (checkpoint: Checkpoint) => void;
}

export function CheckpointDetailPanel({
  route,
  originName,
  destinationName,
  intervalMiles,
  selectedCheckpointIndex,
  onSelectCheckpoint,
}: CheckpointDetailPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  if (!route) return null;

  const lastIdx = route.checkpoints.length - 1;

  return (
    <section
      aria-label="Route checkpoints"
      className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      <button
        type="button"
        onClick={() => setCollapsed((prev) => !prev)}
        aria-expanded={!collapsed}
        className="flex w-full items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 text-left hover:bg-slate-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D5FD1]"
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

      {!collapsed && (
        <div className="max-h-[340px] overflow-auto">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs">
              <tr className="border-b border-slate-200 text-[11.5px] font-semibold text-slate-600">
                <th className="py-2 pl-4 pr-1.5 w-8">#</th>
                <th className="py-2 px-1.5">
                  Checkpoint{" "}
                  <span className="font-normal text-slate-500">
                    (≈ every {intervalMiles} mi)
                  </span>
                </th>
                <th className="py-2 px-2">ETA (ET)</th>
                <th className="py-2 px-2 text-right">Snow (in/hr)</th>
                <th className="py-2 pl-2 pr-4 text-right">Wind (mph)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[12.5px]">
              {route.checkpoints.map((cp, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === lastIdx;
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
                      <div className="flex items-center gap-1.5 tabular-nums text-slate-500">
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
                        <span className="font-medium text-slate-600">{cp.index}</span>
                      </div>
                    </td>
                    <td className="py-2 px-1.5 align-middle">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={
                            isFirst || isLast || elevated
                              ? "font-semibold text-slate-900"
                              : "font-medium text-slate-800"
                          }
                        >
                          {cp.label}
                        </span>
                        {cp.risk_level === "unknown" && (
                          <span className="rounded bg-slate-200 px-1 py-0.5 text-[10px] font-semibold text-slate-700">
                            Unknown
                          </span>
                        )}
                        {cp.load_override_applied && (
                          <span
                            title="Elevated due to payload weight + wind load rule"
                            className="rounded bg-amber-100 px-1 py-0.5 text-[10px] font-semibold text-amber-800"
                          >
                            Load rule
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2 align-middle tabular-nums text-slate-700 whitespace-nowrap">
                      {isFirst ? (
                        <span className="font-medium text-slate-900">
                          {formatEtMonthDayTime(cp.eta_utc)}
                        </span>
                      ) : isLast ? (
                        <span className="font-bold text-slate-900">
                          {formatEtTimeOnly(cp.eta_utc)}
                        </span>
                      ) : (
                        formatEtTimeOnly(cp.eta_utc)
                      )}
                    </td>
                    <td className="py-2 px-2 text-right align-middle tabular-nums text-slate-800">
                      <span>{formatSnowOrDash(cp.snow_in_hr, isFirst || isLast)}</span>
                      {cp.rain_in_hr !== null && cp.rain_in_hr >= 0.1 && (
                        <span className="ml-1 text-[10.5px] text-blue-600">
                          ({cp.rain_in_hr.toFixed(2)}r)
                        </span>
                      )}
                    </td>
                    <td className="py-2 pl-2 pr-4 text-right align-middle font-medium tabular-nums text-slate-800 whitespace-nowrap">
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
