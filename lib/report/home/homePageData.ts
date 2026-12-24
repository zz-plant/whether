import { cacheLife, cacheTag } from "next/cache";
import { ENGINE_VERSION } from "../../regimeEngineCore";
import { getBuildCommit, getDeployedVersion } from "../../runtime/versionMetadata";
import { REPORT_DATA_CACHE_TAG } from "../data/cacheTags";
import { loadReportDataSafe } from "../data/reportData";
import type { HomePageSearchParams } from "./homeMetadata";
import { recordHomePageCacheObservation } from "./homePageCacheDiagnostics";
import { DeadlineExceededError } from "../../withDeadline";

type HomePageReportResult = Awaited<ReturnType<typeof loadReportDataSafe>>;
type CachedHomePageReportResult = Extract<HomePageReportResult, { ok: true }>;

type HomePageCacheLoader = (
  loader: (cacheKey: string, deployVersion: string) => Promise<CachedHomePageReportResult>,
  keyParts: string[],
  options: { revalidate: number; tags: string[] },
) => (cacheKey: string, deployVersion: string) => Promise<CachedHomePageReportResult>;

type HomePageDataDependencies = {
  loadReportDataSafe: typeof loadReportDataSafe;
  /**
   * Test seam only: production uses the module-level `"use cache"` loader below. Tests inject
   * a cache to observe retries, stale revalidation, and deploy-version keys without a cache
   * runtime. Keeping it named for what it is stops a second production cache path growing here.
   */
  testCache?: HomePageCacheLoader;
  resolveDeployVersion: () => string;
};

type HomePageFallbackState = Extract<HomePageReportResult, { ok: false }>;

const HOMEPAGE_REPORT_REVALIDATE_SECONDS = 300;
// Only historical selection changes the canonical report inputs. Every other
// key (stage and runway in homePageAssembler, cadence on the page) applies after
// the read; including one here fragments the shared five-minute data cache
// without changing the value it stores.
const HOMEPAGE_DATA_PARAM_KEYS = new Set(["month", "year"]);

/**
 * Names the code that wrote a cache entry. The data cache is KV-backed in production, so its
 * entries outlive the deploy that wrote them; keying on the Worker version means a deploy that
 * changes `ReportData`'s shape never reads an entry the old code saved (PR #1563 added a required
 * field and a pre-merge entry crashed the trust strip). Off Cloudflare the binding is absent, so
 * the engine calibration plus the commit the bundle was built from stand in.
 */
const resolveDeployVersion = () =>
  getDeployedVersion()?.id ?? `${ENGINE_VERSION}:${getBuildCommit() ?? "unbuilt"}`;

const defaultDependencies: HomePageDataDependencies = {
  loadReportDataSafe,
  resolveDeployVersion,
};

/**
 * Applies Next.js `"use cache"` lifetime and tag directives when running inside
 * the vinext/Next cache runtime; outside a request/cache context (unit tests)
 * those helpers throw and are safely skipped.
 */
const applyHomeReportCacheDirectives = () => {
  try {
    cacheLife({ revalidate: HOMEPAGE_REPORT_REVALIDATE_SECONDS });
    cacheTag(REPORT_DATA_CACHE_TAG);
  } catch {
    // Outside Next.js/vinext cache runtime (e.g. bun:test).
  }
};

class HomePageFallbackResultError extends Error {
  fallback: Extract<HomePageReportResult, { ok: false }>['fallback'];
  originalError: Error;

  constructor(fallback: Extract<HomePageReportResult, { ok: false }>['fallback'], originalError: Error) {
    super("Home page report data fell back to snapshot data.", { cause: originalError });
    this.name = "HomePageFallbackResultError";
    this.fallback = fallback;
    this.originalError = originalError;
  }
}

const normalizeHomePageSearchParams = (searchParams?: HomePageSearchParams) => {
  if (!searchParams) {
    return undefined;
  }

  const normalizedEntries = Object.entries(searchParams)
    .filter((entry): entry is [string, string] => HOMEPAGE_DATA_PARAM_KEYS.has(entry[0]) && typeof entry[1] === "string" && entry[1].trim().length > 0)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => [key, value.trim()] as const);

  if (normalizedEntries.length === 0) {
    return undefined;
  }

  return Object.fromEntries(normalizedEntries) as HomePageSearchParams;
};

export const buildHomePageCacheKey = (searchParams?: HomePageSearchParams) =>
  JSON.stringify(normalizeHomePageSearchParams(searchParams) ?? null);

const parseHomePageCacheKey = (cacheKey: string): HomePageSearchParams | undefined => {
  const parsed = JSON.parse(cacheKey) as unknown;

  if (!parsed || typeof parsed !== "object") {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(parsed as Record<string, unknown>).filter(([, value]) => typeof value === "string"),
  ) as HomePageSearchParams;
};

/**
 * The production cache entry when `unstable_cache` is not supplied. Defined at module scope so
 * vinext's inline "use cache" transform captures no functions or mutable state.
 */
async function loadHomePageReportDataUseCache(
  cacheKey: string,
  _deployVersion: string,
): Promise<CachedHomePageReportResult> {
  "use cache";
  applyHomeReportCacheDirectives();
  const reportResult = await loadReportDataSafe(
    parseHomePageCacheKey(cacheKey),
    { route: "/" },
    { includeHistoricalLiveComparison: false },
  );
  if (!reportResult.ok) {
    throw new HomePageFallbackResultError(reportResult.fallback, reportResult.error);
  }
  return reportResult;
}

export const createHomePageReportDataLoader = (
  dependencies: Partial<HomePageDataDependencies> = {},
) => {
  const resolvedDependencies = {
    ...defaultDependencies,
    ...dependencies,
  } satisfies HomePageDataDependencies;

  // Lives for the lifetime of the isolate and is keyed by search params, so it is bounded
  // explicitly: an unbounded Map here is a slow memory leak driven by arbitrary query strings.
  const FALLBACK_STATE_MAX_ENTRIES = 64;
  const fallbackStateByCacheKey = new Map<string, { state: HomePageFallbackState; timestamp: number }>();
  /* A read that hit the 10s deadline leaves its work running, so retrying it on the very
   * next request multiplies a slow dependency into a stampede. Hold that deadline
   * fallback briefly; fast upstream failures still retry on the next request. */
  const DEADLINE_FALLBACK_COOLDOWN_MS = 30_000;
  const deadlineFallbackByCacheKey = new Map<string, { state: HomePageFallbackState; timestamp: number }>();

  const rememberFallbackState = (cacheKey: string, state: HomePageFallbackState) => {
    fallbackStateByCacheKey.set(cacheKey, { state, timestamp: Date.now() });
    while (fallbackStateByCacheKey.size > FALLBACK_STATE_MAX_ENTRIES) {
      const oldestKey = fallbackStateByCacheKey.keys().next().value;
      if (oldestKey === undefined) break;
      fallbackStateByCacheKey.delete(oldestKey);
    }
  };

  const rememberDeadlineFallback = (cacheKey: string, state: HomePageFallbackState) => {
    deadlineFallbackByCacheKey.set(cacheKey, { state, timestamp: Date.now() });
    while (deadlineFallbackByCacheKey.size > FALLBACK_STATE_MAX_ENTRIES) {
      const oldestKey = deadlineFallbackByCacheKey.keys().next().value;
      if (oldestKey === undefined) break;
      deadlineFallbackByCacheKey.delete(oldestKey);
    }
  };

  const loadCanonicalReport = async (
    cacheKey: string,
    _deployVersion: string,
  ): Promise<CachedHomePageReportResult> => {
    const reportResult = await resolvedDependencies.loadReportDataSafe(
      parseHomePageCacheKey(cacheKey),
      { route: "/" },
      { includeHistoricalLiveComparison: false },
    );

    if (!reportResult.ok) {
      rememberFallbackState(cacheKey, reportResult);
      throw new HomePageFallbackResultError(reportResult.fallback, reportResult.error);
    }

    fallbackStateByCacheKey.delete(cacheKey);
    return reportResult;
  };

  const loadCachedHomePageReportResult = resolvedDependencies.testCache
    ? resolvedDependencies.testCache(
        // `_deployVersion` is unused by the loader: it is an argument only so it lands in the key,
        // since keyParts are fixed when this function is created.
        loadCanonicalReport,
        ["home-page-report-data"],
        { revalidate: HOMEPAGE_REPORT_REVALIDATE_SECONDS, tags: [REPORT_DATA_CACHE_TAG] },
      )
    : loadHomePageReportDataUseCache;
  const cacheStrategy = resolvedDependencies.testCache ? "test-cache" : "use-cache";

  return async (
    searchParams?: HomePageSearchParams,
    options?: { observe?: boolean },
  ): Promise<HomePageReportResult> => {
    const cacheKey = buildHomePageCacheKey(searchParams);
    const observe = (outcome: "live" | "fallback" | "error") => {
      if (options?.observe === false) return;
      recordHomePageCacheObservation({ strategy: cacheStrategy, outcome, cacheKey });
    };

    const deadlineEntry = deadlineFallbackByCacheKey.get(cacheKey);
    if (deadlineEntry) {
      if (Date.now() - deadlineEntry.timestamp > DEADLINE_FALLBACK_COOLDOWN_MS) {
        deadlineFallbackByCacheKey.delete(cacheKey);
      } else {
        observe("fallback");
        return deadlineEntry.state;
      }
    }

    try {
      const cachedResult = await loadCachedHomePageReportResult(
        cacheKey,
        resolvedDependencies.resolveDeployVersion(),
      );
      deadlineFallbackByCacheKey.delete(cacheKey);
      const fallbackEntry = fallbackStateByCacheKey.get(cacheKey);

      if (fallbackEntry) {
        if (Date.now() - fallbackEntry.timestamp > 30000) {
          fallbackStateByCacheKey.delete(cacheKey);
        } else {
          observe("fallback");
          return fallbackEntry.state;
        }
      }

      observe("live");
      return cachedResult;
    } catch (error) {
      if (error instanceof HomePageFallbackResultError) {
        const state: HomePageFallbackState = {
          ok: false,
          fallback: error.fallback,
          error: error.originalError,
        };
        if (error.originalError instanceof DeadlineExceededError) {
          rememberDeadlineFallback(cacheKey, state);
        }
        observe("fallback");
        return state;
      }

      observe("error");
      throw error;
    }
  };
};

export const loadHomePageReportData = createHomePageReportDataLoader();
