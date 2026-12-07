import { AlertTriangle, ArrowRight, Check, CheckCircle2, HelpCircle, ShieldCheck } from "lucide-react";
import { formatDuration, formatEtTimeOnly } from "../lib/format";
import type { DataMode, RecommendationBannerData, RouteOption } from "../types/routing";

interface RecommendationBannerProps {
  recommendation?: RecommendationBannerData | null;
  recommendedRoute?: RouteOption | null;
  activeRouteId?: string;
  onSelectRecommended?: () => void;
  mode?: DataMode;
  fetchedAtUtc?: string | null;
  loading: boolean;
}

export function RecommendationBanner({
  recommendation,
  recommendedRoute,
  activeRouteId,
  onSelectRecommended,
  mode,
  fetchedAtUtc,
  loading,
}: RecommendationBannerProps) {
  if (loading && !recommendation) {
    return <div className="dashboard-panel h-[68px] animate-pulse" />;
  }

  if (!recommendation) return null;

  const isDanger = recommendation.severity_status === "danger";
  const isUnknown = recommendation.severity_status === "unknown";
  const isOptimal = recommendation.severity_status === "optimal";

  const wrapperClasses = isDanger
    ? "border-red-200/90 border-l-red-600 bg-gradient-to-r from-red-50/90 via-red-50/40 to-white"
    : isUnknown
      ? "border-amber-200/90 border-l-amber-500 bg-gradient-to-r from-amber-50/90 via-amber-50/40 to-white"
      : "border-emerald-200/90 border-l-emerald-600 bg-gradient-to-r from-emerald-50/90 via-emerald-50/40 to-white";

  const iconBadgeClasses = isDanger
    ? "bg-red-100/90 text-red-600"
    : isUnknown
      ? "bg-amber-100/90 text-amber-700"
      : "bg-emerald-100/90 text-emerald-700";

  const statusPillClasses = isDanger
    ? "bg-red-100/80 text-red-800"
    : isUnknown
      ? "bg-amber-100/80 text-amber-900"
      : "bg-emerald-100/80 text-emerald-800";

  const statusLabel = isDanger
    ? "Hazard alert"
    : isUnknown
      ? "Incomplete coverage"
      : isOptimal
        ? "Safest & fastest"
        : "Recommended";

  const provenanceLine =
    mode === "live"
      ? `Live · OSRM + Open-Meteo${fetchedAtUtc ? ` · Fetched ${formatEtTimeOnly(fetchedAtUtc)} ET` : ""}`
      : mode === "demo"
        ? "Demo replay"
        : null;

  const isViewingRecommended = Boolean(recommendedRoute && activeRouteId === recommendedRoute.id);
  const severeMiles = recommendedRoute ? Math.round(recommendedRoute.summary.severe_miles) : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`recommendation-card flex flex-wrap items-center justify-between gap-2.5 rounded-[var(--rw-radius)] border border-l-4 px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${wrapperClasses}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconBadgeClasses}`}
          aria-hidden="true"
        >
          {isDanger ? (
            <AlertTriangle className="h-5 w-5" strokeWidth={2.1} />
          ) : isUnknown ? (
            <HelpCircle className="h-5 w-5" strokeWidth={2.1} />
          ) : isOptimal ? (
            <CheckCircle2 className="h-5 w-5" strokeWidth={2.1} />
          ) : (
            <ShieldCheck className="h-5 w-5" strokeWidth={2.1} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-0.5 flex flex-wrap items-center gap-1.5">
            {recommendation.recommended_code && (
              <span
                className="route-code"
                style={{ backgroundColor: recommendedRoute?.badge_color ?? "#1D5FD1" }}
              >
                {recommendation.recommended_code}
              </span>
            )}
            <span className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold leading-tight ${statusPillClasses}`}>
              {statusLabel}
            </span>
            {provenanceLine && mode === "live" && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                {provenanceLine}
              </span>
            )}
            {provenanceLine && mode === "demo" && (
              <span className="rounded border border-slate-200/80 bg-white/80 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600">
                {provenanceLine}
              </span>
            )}
          </div>

          <p className="text-[15px] font-bold leading-snug tracking-[-0.01em] text-slate-900">
            {recommendation.headline}
          </p>
          <p className="mt-0.5 text-xs leading-snug text-slate-600">
            {recommendation.subheadline}
          </p>
        </div>
      </div>

      {recommendedRoute && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 tabular-nums">
          <span
            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
              severeMiles === 0
                ? "border-emerald-200 bg-emerald-100/70 text-emerald-800"
                : "border-red-200 bg-red-100/80 text-red-800"
            }`}
          >
            {severeMiles} severe mi
          </span>
          <span className="rounded-md border border-slate-200/80 bg-white/85 px-2 py-0.5 text-[11px] font-medium text-slate-700">
            {formatDuration(recommendedRoute.duration_seconds)} ·{" "}
            {Math.round(recommendedRoute.distance_miles)} mi
          </span>

          {onSelectRecommended &&
            (isViewingRecommended ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                <Check className="h-3 w-3" aria-hidden="true" />
                Viewing {recommendedRoute.code}
              </span>
            ) : (
              <button
                type="button"
                onClick={onSelectRecommended}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-800 shadow-2xs transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1]"
              >
                <span>View {recommendedRoute.code}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ))}
        </div>
      )}
    </div>
  );
}
