import type {
  AnalyzeRoutesPayload,
  AnalyzeRoutesResponse,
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

  constructor(message: string, status: number, code?: string, hint?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.hint = hint;
  }
}

export async function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const resp = await fetch(
    apiUrl(`/api/geocode/?q=${encodeURIComponent(trimmed)}&limit=6`),
    { signal },
  );
  if (!resp.ok) {
    throw new ApiError("Location search unavailable.", resp.status);
  }
  const data = (await resp.json()) as { results?: GeocodeResult[] };
  return data.results ?? [];
}

export async function analyzeRoutes(
  payload: AnalyzeRoutesPayload,
  signal?: AbortSignal,
): Promise<AnalyzeRoutesResponse> {
  const resp = await fetch(apiUrl("/api/routes/analyze/"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const body = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new ApiError(
      body.error || "Unable to calculate routes.",
      resp.status,
      body.code,
      body.hint,
    );
  }
  return body as AnalyzeRoutesResponse;
}
