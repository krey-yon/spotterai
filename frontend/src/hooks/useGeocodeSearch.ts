import { useEffect, useState } from "react";
import { searchLocations } from "../lib/api";
import type { GeocodeResult } from "../types/routing";

export function useGeocodeSearch(query: string, enabled: boolean) {
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!enabled || query.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const matches = await searchLocations(query, controller.signal);
        setResults(matches);
      } catch {
        if (!controller.signal.aborted) setResults([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled]);

  return { results, searching, clearResults: () => setResults([]) };
}
