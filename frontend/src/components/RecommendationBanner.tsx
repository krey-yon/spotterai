import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import type { RecommendationBannerData } from "../types/routing";

interface RecommendationBannerProps {
  recommendation?: RecommendationBannerData | null;
  loading: boolean;
}

export function RecommendationBanner({
  recommendation,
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

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-xs ${wrapperClasses}`}
    >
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
        <p className="mt-0.5 text-[12.5px] leading-snug text-slate-600">
          {recommendation.subheadline}
        </p>
      </div>
    </div>
  );
}
