import type {
  AnalyzeRoutesPayload,
  AnalyzeRoutesResponse,
  ApiErrorEnvelope,
  GeocodeResult,
} from "../types/routing";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  hint?: string;
  details?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    hint?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.hint = hint;
    this.details = details;
  }
}

export interface RouteWeatherAPI {
  searchLocations(query: string, signal?: AbortSignal): Promise<GeocodeResult[]>;
  analyzeRoutes(
    payload: AnalyzeRoutesPayload,
    signal?: AbortSignal,
  ): Promise<AnalyzeRoutesResponse>;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGeocodeResult(item: unknown): item is GeocodeResult {
  if (!isObjectRecord(item)) return false;
  return (
    typeof item.label === "string" &&
    typeof item.name === "string" &&
    typeof item.lng === "number" &&
    Number.isFinite(item.lng) &&
    item.lng >= -180 &&
    item.lng <= 180 &&
    typeof item.lat === "number" &&
    Number.isFinite(item.lat) &&
    item.lat >= -90 &&
    item.lat <= 90
  );
}

function assertAnalyzeRoutesResponse(
  body: unknown,
  status: number,
): AnalyzeRoutesResponse {
  if (
    !isObjectRecord(body) ||
    !Array.isArray(body.routes) ||
    !Array.isArray(body.heatmap_frames) ||
    !isObjectRecord(body.recommendation) ||
    !isObjectRecord(body.origin) ||
    !isObjectRecord(body.destination)
  ) {
    throw new ApiError(
      "Received malformed route analysis response from server.",
      status,
      "INVALID_RESPONSE",
    );
  }
  return body as unknown as AnalyzeRoutesResponse;
}

function parseApiError(
  body: unknown,
  status: number,
  fallbackMessage: string,
): ApiError {
  if (isObjectRecord(body)) {
    const nested = body.error;
    if (isObjectRecord(nested) && typeof nested.message === "string") {
      const env = body as unknown as ApiErrorEnvelope;
      return new ApiError(
        env.error.message,
        status,
        typeof env.error.code === "string" ? env.error.code : undefined,
        typeof env.error.hint === "string" ? env.error.hint : undefined,
        env.error.details,
      );
    }
    if (typeof body.error === "string") {
      return new ApiError(
        body.error,
        status,
        typeof body.code === "string" ? body.code : undefined,
        typeof body.hint === "string" ? body.hint : undefined,
        body.details,
      );
    }
  }
  return new ApiError(fallbackMessage, status);
}

export async function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const resp = await fetch(
    apiUrl(`/api/locations/?q=${encodeURIComponent(trimmed)}&page=1&page_size=6`),
    { signal },
  );
  const body = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw parseApiError(body, resp.status, "Location search unavailable.");
  }
  if (!isObjectRecord(body) || !Array.isArray(body.results)) {
    throw new ApiError(
      "Malformed location search response.",
      resp.status,
      "INVALID_RESPONSE",
    );
  }
  return body.results.filter(isGeocodeResult);
}

export async function analyzeRoutes(
  payload: AnalyzeRoutesPayload,
  signal?: AbortSignal,
): Promise<AnalyzeRoutesResponse> {
  const resp = await fetch(apiUrl("/api/route-analyses/"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const body = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw parseApiError(body, resp.status, "Unable to calculate routes.");
  }
  return assertAnalyzeRoutesResponse(body, resp.status);
}

export const routeWeatherApi: RouteWeatherAPI = {
  searchLocations,
  analyzeRoutes,
};
