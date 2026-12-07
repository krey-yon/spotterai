const ET_TIMEZONE = "America/New_York";

function roundToNearestMinute(date: Date): Date {
  return new Date(Math.round(date.getTime() / 60_000) * 60_000);
}

function getEtYear(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: ET_TIMEZONE,
    year: "numeric",
  }).format(date);
}

function getEtDateTimeParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ET_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: map.hour === "24" ? 0 : Number(map.hour),
    minute: Number(map.minute),
  };
}

export function formatEtMonthDayTime(isoUtc: string, includeWeekday = false): string {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) return isoUtc;
  const date = roundToNearestMinute(parsed);
  const showYear = getEtYear(date) !== getEtYear(new Date());
  const datePart = new Intl.DateTimeFormat("en-US", {
    timeZone: ET_TIMEZONE,
    weekday: includeWeekday ? "short" : undefined,
    year: showYear ? "numeric" : undefined,
    month: "short",
    day: "numeric",
  }).format(date);
  const timePart = new Intl.DateTimeFormat("en-US", {
    timeZone: ET_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${datePart} · ${timePart}`;
}

export function formatEtTimeOnly(isoUtc: string): string {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) return isoUtc;
  const date = roundToNearestMinute(parsed);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: ET_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatEtDayKey(isoUtc: string): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ET_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatEtCheckpointTime(
  etaUtc: string,
  departureUtc?: string,
  isFirst = false,
): string {
  if (isFirst) return formatEtMonthDayTime(etaUtc);
  if (departureUtc) {
    const depDay = formatEtDayKey(departureUtc);
    const etaDay = formatEtDayKey(etaUtc);
    if (depDay && etaDay && depDay !== etaDay) {
      return formatEtMonthDayTime(etaUtc);
    }
  }
  return formatEtTimeOnly(etaUtc);
}

export function formatDuration(seconds: number): string {
  const totalMins = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours === 0) return `${mins}m`;
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
}

export function formatNumberWithCommas(val: number): string {
  return new Intl.NumberFormat("en-US").format(Math.round(val));
}

export function formatSnowOrDash(snowInHr: number | null, isEndpoint: boolean): string {
  if (snowInHr === null || snowInHr === undefined) return "?";
  if (isEndpoint && snowInHr < 0.05) return "—";
  if (snowInHr < 0.05) return "0.00";
  return snowInHr.toFixed(2);
}

export function formatRainOrDash(rainInHr: number | null, isEndpoint: boolean): string {
  if (rainInHr === null || rainInHr === undefined) return "?";
  if (isEndpoint && rainInHr < 0.01) return "—";
  if (rainInHr < 0.01) return "0.00";
  return rainInHr.toFixed(2);
}

export function toEtLocalInputValue(isoUtc: string): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return "2026-12-08T06:00";
  const parts = getEtDateTimeParts(date);
  return `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}T${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
}

export function etLocalInputToUtcIso(localStr: string): string {
  if (!localStr) return new Date().toISOString();
  const [datePart, timePart = "06:00"] = localStr.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh, mm] = timePart.split(":").map(Number);
  if (
    !Number.isFinite(y) ||
    !Number.isFinite(m) ||
    !Number.isFinite(d) ||
    !Number.isFinite(hh) ||
    !Number.isFinite(mm)
  ) {
    return new Date().toISOString();
  }
  const targetAsUtcMs = Date.UTC(y, m - 1, d, hh, mm);
  let guessMs = targetAsUtcMs;
  for (let i = 0; i < 3; i++) {
    const shown = getEtDateTimeParts(new Date(guessMs));
    const shownAsUtcMs = Date.UTC(
      shown.year,
      shown.month - 1,
      shown.day,
      shown.hour,
      shown.minute,
    );
    const diffMs = targetAsUtcMs - shownAsUtcMs;
    if (diffMs === 0) break;
    guessMs += diffMs;
  }
  return new Date(guessMs).toISOString();
}
