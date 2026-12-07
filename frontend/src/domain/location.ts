import type { DataMode, LocationSelection, LocationValue } from "./types";

export const INITIAL_ORIGIN: LocationValue = {
  name: "Trenton, NJ",
  lng: -74.7429,
  lat: 40.2171,
};

export const INITIAL_DESTINATION: LocationValue = {
  name: "Buffalo, NY",
  lng: -78.8784,
  lat: 42.8864,
};

// Dec 8, 06:00 ET (EST = UTC-5) -> 11:00Z
export const INITIAL_DEPARTURE_UTC = "2026-12-08T11:00:00.000Z";

export function isVerifiedLocation(loc: LocationValue): boolean {
  return Boolean(
    loc.name.trim() &&
      typeof loc.lat === "number" &&
      typeof loc.lng === "number" &&
      Number.isFinite(loc.lat) &&
      Number.isFinite(loc.lng),
  );
}

export function classifyLocation(loc: LocationValue): LocationSelection {
  if (
    loc.name.trim() &&
    typeof loc.lat === "number" &&
    typeof loc.lng === "number" &&
    Number.isFinite(loc.lat) &&
    Number.isFinite(loc.lng)
  ) {
    return {
      status: "verified",
      location: {
        name: loc.name,
        label: loc.label,
        lng: loc.lng,
        lat: loc.lat,
      },
    };
  }
  return { status: "unverified", name: loc.name.trim() };
}

export function isDefaultDemoCorridor(orig: LocationValue, dest: LocationValue): boolean {
  const o = orig.name.trim().toLowerCase();
  const d = dest.name.trim().toLowerCase();
  return (
    (o === "trenton, nj" && d === "buffalo, ny") ||
    (o === "buffalo, ny" && d === "trenton, nj")
  );
}

export function resolveModeForLocations(
  orig: LocationValue,
  dest: LocationValue,
  currentMode: DataMode,
  requestedMode?: DataMode,
): DataMode {
  const baseMode = requestedMode ?? currentMode;
  if (requestedMode === undefined && baseMode === "demo" && !isDefaultDemoCorridor(orig, dest)) {
    return "live";
  }
  return baseMode;
}
