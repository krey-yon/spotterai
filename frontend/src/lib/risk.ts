import type { RiskSlug } from "../types/routing";

export const RISK_LEGEND_ITEMS: Array<{
  slug: RiskSlug;
  label: string;
  description: string;
  color: string;
}> = [
  {
    slug: "low",
    label: "Low",
    description: "minimal weather impact",
    color: "#7DD3FC",
  },
  {
    slug: "moderate",
    label: "Moderate",
    description: "light rain/snow or 25–34 mph wind",
    color: "#3B6EF6",
  },
  {
    slug: "high",
    label: "High",
    description: "heavy rain/snow or 35–44 mph wind",
    color: "#9333EA",
  },
  {
    slug: "severe",
    label: "Severe",
    description: "storm hazard or >40k lb wind rule",
    color: "#C93B3B",
  },
  {
    slug: "no_travel",
    label: "No travel",
    description: "extreme weather or load rule limit",
    color: "#475569",
  },
];

export function getRiskColor(slug: RiskSlug): string {
  switch (slug) {
    case "low":
      return "#7DD3FC";
    case "moderate":
      return "#3B6EF6";
    case "high":
      return "#9333EA";
    case "severe":
      return "#C93B3B";
    case "no_travel":
      return "#475569";
    case "unknown":
      return "#94A3B8";
  }
}

export function isElevatedRisk(slug: RiskSlug): boolean {
  return slug === "high" || slug === "severe" || slug === "no_travel";
}
