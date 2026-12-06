import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import { formatEtTimeOnly } from "../lib/format";
import type { DataMode, RecommendationBannerData } from "../types/routing";

interface RecommendationBannerProps {
  recommendation?: RecommendationBannerData | null;
  mode?: DataMode;
  fetchedAtUtc?: string | null;
  loading: boolean;
}

export function RecommendationBanner({
  recommendation,
  mode,
  fetchedAtUtc,
  loading,
}: RecommendationBannerProps) {
  if (loading && !recommendation) {
    return (
      <div className="dashboard-panel h-[52px] animate-pulse" />
    );
  }

  if (!recommendation) return null;

  const isDanger = recommendation.severity_status === "danger";
  const isOptimal = recommendation.severity_status === "optimal";

  const wrapperClasses = isDanger
    ? "border-red-200 bg-[#FEF2F2]"
    : "border-emerald-200/90 bg-[#ECFDF5]";

  const iconClasses = isDanger ? "text-red-600" : "text-emerald-700";

  const provenanceLine =
    mode === "live"
      ? `Live · OSRM + Open-Meteo${fetchedAtUtc ? ` · Fetched ${formatEtTimeOnly(fetchedAtUtc)} ET` : ""}`
      : mode === "demo"
        ? "Demo replay · synthetic winter storm"
        : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`recommendation-card flex items-center gap-3 rounded-[var(--rw-radius)] border px-4 py-2.5 ${wrapperClasses}`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className={`mt-0.5 shrink-0 ${iconClasses}`} aria-hidden="true">
          {isDanger ? (
            <AlertTriangle className="h-6 w-6" strokeWidth={2.1} />
          ) : isOptimal ? (
            <CheckCircle2 className="h-6 w-6" strokeWidth={2.1} />
          ) : (
            <ShieldCheck className="h-6 w-6" strokeWidth={2.1} />
          )}
        </div>
        <div className="min-w-0" title={provenanceLine ?? undefined}>
          <p className="text-[16px] font-bold leading-snug text-slate-900">
            {recommendation.headline}
          </p>
          <p className="mt-0.5 text-xs leading-snug text-slate-700" title={recommendation.subheadline}>
            {recommendation.severity_status === "recommended" && recommendation.fastest_code
              ? `Compared to fastest (${recommendation.fastest_code}).`
              : recommendation.subheadline}
          </p>
          {provenanceLine && mode === "live" && (
            <p className="mt-1 text-[11.5px] font-medium text-slate-600">
              {provenanceLine}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
