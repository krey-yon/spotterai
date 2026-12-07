import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../lib/api";
import { routeAnalysisQueryKey, routeAnalysisQueryOptions } from "../lib/queryClient";
import type { AnalyzeRoutesPayload } from "../types/routing";

export function useRouteAnalysis(initialPayload: AnalyzeRoutesPayload) {
  const queryClient = useQueryClient();
  const [activePayload, setActivePayload] = useState<AnalyzeRoutesPayload>(initialPayload);

  const query = useQuery(routeAnalysisQueryOptions(activePayload));

  const error = useMemo(() => {
    if (!query.error) return null;
    if (query.error instanceof ApiError) {
      return {
        message: query.error.message,
        code: query.error.code,
        hint: query.error.hint,
      };
    }
    return {
      message:
        "Failed to reach the routing service. Check your connection or switch to Demo data.",
    };
  }, [query.error]);

  const runAnalysis = useCallback(
    async (payload: AnalyzeRoutesPayload) => {
      const nextKey = routeAnalysisQueryKey(payload);
      const currentKey = routeAnalysisQueryKey(activePayload);
      if (JSON.stringify(nextKey) === JSON.stringify(currentKey)) {
        await queryClient.invalidateQueries({ queryKey: nextKey });
      } else {
        setActivePayload(payload);
      }
    },
    [activePayload, queryClient],
  );

  const prefetchAnalysis = useCallback(
    (payload: AnalyzeRoutesPayload) => {
      void queryClient.prefetchQuery(routeAnalysisQueryOptions(payload));
    },
    [queryClient],
  );

  return {
    data: query.data ?? null,
    loading: query.isPending || query.isFetching,
    isInitialLoading: query.isPending,
    isRefreshing: query.isFetching && !query.isPending,
    error,
    fetchedAtUtc: query.dataUpdatedAt ? new Date(query.dataUpdatedAt).toISOString() : null,
    runAnalysis,
    prefetchAnalysis,
  };
}
