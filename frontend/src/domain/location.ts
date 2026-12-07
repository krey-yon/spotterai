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

export function areSameLocation(a: LocationValue, b: LocationValue): boolean {
  if (
    typeof a.lat === "number" &&
    typeof a.lng === "number" &&
    typeof b.lat === "number" &&
    typeof b.lng === "number" &&
    Number.isFinite(a.lat) &&
    Number.isFinite(a.lng) &&
    Number.isFinite(b.lat) &&
    Number.isFinite(b.lng)
  ) {
    // Compare coordinates within ~0.5 miles (approx 0.007 deg)
    const dLat = a.lat - b.lat;
    const dLng = a.lng - b.lng;
    return Math.hypot(dLat, dLng) < 0.007;
  }
  const aName = a.name.trim().toLowerCase();
  const bName = b.name.trim().toLowerCase();
  return Boolean(aName && bName && aName === bName);
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function validateLiveDepartureWindow(
  isoUtc: string,
  now: Date = new Date(),
): string | null {
  const depMs = Date.parse(isoUtc);
  if (!Number.isFinite(depMs)) {
    return "Enter a valid departure date and time.";
  }
  const earliest = now.getTime() - 1 * MS_PER_DAY;
  const latest = now.getTime() + 14 * MS_PER_DAY;
  if (depMs < earliest || depMs > latest) {
    return "Live forecasts cover 1 day ago through 14 days ahead — adjust date or switch to Demo data.";
  }
  return null;
}
