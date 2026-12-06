import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, analyzeRoutes } from "../lib/api";
import type { AnalyzeRoutesPayload, AnalyzeRoutesResponse } from "../types/routing";

export function useRouteAnalysis(initialPayload: AnalyzeRoutesPayload) {
  const [data, setData] = useState<AnalyzeRoutesResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [fetchedAtUtc, setFetchedAtUtc] = useState<string | null>(null);
  const [error, setError] = useState<{
    message: string;
    code?: string;
    hint?: string;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const runAnalysis = useCallback(async (payload: AnalyzeRoutesPayload) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const result = await analyzeRoutes(payload, controller.signal);
      setData(result);
      setFetchedAtUtc(new Date().toISOString());
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      if (err instanceof ApiError) {
        setError({ message: err.message, code: err.code, hint: err.hint });
      } else {
        setError({
          message: "Failed to reach the routing service. Check your connection or switch to Demo data.",
        });
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void runAnalysis(initialPayload);
    return () => abortRef.current?.abort();
    // Run once on mount for the initial Trenton -> Buffalo showcase state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { data, loading, error, fetchedAtUtc, runAnalysis };
}
