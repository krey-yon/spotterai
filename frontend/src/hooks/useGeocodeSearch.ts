import { useCallback, useEffect, useState } from "react";
import { searchLocations } from "../lib/api";
import type { GeocodeResult } from "../types/routing";

export function useGeocodeSearch(query: string, enabled: boolean) {
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!enabled || trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      setHasSearched(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    setError(null);

    const timer = window.setTimeout(async () => {
      try {
        const matches = await searchLocations(trimmed, controller.signal);
        if (!controller.signal.aborted) {
          setResults(matches);
          setHasSearched(true);
          setError(null);
          setSearching(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
          setHasSearched(true);
          setError("Location search unavailable");
          setSearching(false);
        }
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled]);

  const clearResults = useCallback(() => {
    setResults([]);
    setHasSearched(false);
    setError(null);
    setSearching(false);
  }, []);

  return { results, searching, hasSearched, error, clearResults };
}
