/**
 * Per-isolate observation of the homepage report-data cache.
 *
 * `/api/health` can already say whether the report data is fresh, but not whether the last
 * homepage read came from the cache, fell back to the saved snapshot, or failed inside the
 * cache wrapper. This keeps the last observation only: it is diagnostic state, not a metric
 * store, and it never throws into the request path.
 */
type HomePageCacheStrategy = "use-cache" | "test-cache";
type HomePageCacheOutcome = "live" | "fallback" | "error";

type HomePageCacheObservation = {
  strategy: HomePageCacheStrategy;
  outcome: HomePageCacheOutcome;
  at: string;
  cacheKey: string;
};

let lastObservation: HomePageCacheObservation | null = null;

export const recordHomePageCacheObservation = (
  observation: Omit<HomePageCacheObservation, "at"> & { at?: string },
): void => {
  lastObservation = {
    ...observation,
    at: observation.at ?? new Date().toISOString(),
  };
};

export const readHomePageCacheObservation = (): HomePageCacheObservation | null => lastObservation;

/** Test hook: clears the isolate's last observation. */
export const resetHomePageCacheObservationForTests = (): void => {
  lastObservation = null;
};
