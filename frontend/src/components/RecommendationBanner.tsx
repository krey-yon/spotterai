import { AlertTriangle, ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { formatEtTimeOnly } from "../lib/format";
import type { DataMode, RecommendationBannerData } from "../types/routing";

interface RecommendationBannerProps {
  recommendation?: RecommendationBannerData | null;
  mode?: DataMode;
  fetchedAtUtc?: string | null;
  inspectTarget?: { routeCode: string; label: string } | null;
  onInspectWorst?: () => void;
  loading: boolean;
}

export function RecommendationBanner({
  recommendation,
  mode,
  fetchedAtUtc,
  inspectTarget,
  onInspectWorst,
  loading,
}: RecommendationBannerProps) {
  if (loading && !recommendation) {
    return (
      <div className="h-[68px] animate-pulse rounded-xl border border-slate-200 bg-white p-4" />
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
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 shadow-xs ${wrapperClasses}`}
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
        <div className="min-w-0">
          <p className="text-[15px] font-bold leading-snug text-slate-900">
            {recommendation.headline}
          </p>
          <p className="mt-0.5 text-xs leading-snug text-slate-700">
            {recommendation.subheadline}
          </p>
          {provenanceLine && (
            <p className="mt-1 text-[11.5px] font-medium text-slate-600">
              {provenanceLine}
            </p>
          )}
        </div>
      </div>

      {inspectTarget && onInspectWorst && (
        <button
          type="button"
          onClick={onInspectWorst}
          title={`Jump to ${inspectTarget.routeCode}'s worst stretch (${inspectTarget.label})`}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5FD1] ${
            isDanger
              ? "border-red-300 bg-white text-red-800 hover:bg-red-50"
              : "border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100/70"
          }`}
        >
          <span>Inspect {inspectTarget.routeCode} worst stretch</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
