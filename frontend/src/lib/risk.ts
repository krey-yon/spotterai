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
    description: "minimal winter impact",
    color: "#7DD3FC",
  },
  {
    slug: "moderate",
    label: "Moderate",
    description: "slick spots, reduced traction",
    color: "#3B6EF6",
  },
  {
    slug: "high",
    label: "High",
    description: "accumulating snow, hazardous",
    color: "#9333EA",
  },
  {
    slug: "severe",
    label: "Severe",
    description: "heavy snow / whiteout risk",
    color: "#C93B3B",
  },
  {
    slug: "no_travel",
    label: "No travel",
    description: "weather/load rule limit",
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
