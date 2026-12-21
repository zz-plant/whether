/**
 * Search that answers while you type.
 *
 * `/search` was a `<form action="/search">`: every query was a full navigation,
 * a server render and a repaint, for an index that is a static array this
 * browser already has. `searchIndex` is a pure function over
 * `decisionDomainCatalog`, so the round trip was buying nothing.
 *
 * Three things are kept rather than traded away for the interaction:
 *
 * - **The URL stays the result.** Every settled query is written back with
 *   `router.replace`, so a search is still something you can send someone, and
 *   `?q=` typed directly still server-renders. `replace` rather than `push`:
 *   a history entry per keystroke turns the back button into a rubout key.
 * - **It works with no JavaScript.** The form keeps its `action` and its
 *   submit button, and the page still renders results on the server for the
 *   first paint, so hydration continues a page rather than replacing one.
 * - **Telemetry records a search, not a keystroke.** This is the part that
 *   would have quietly broken: the stream exists to measure a zero-result
 *   *rate*, and every prefix of every word is a zero-result. Only the settled
 *   query is recorded, so "hirin" never counts as someone failing to find
 *   anything.
 */
"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  groupSearchResultsByJob,
  searchIndex,
  searchJobLabels,
  type SearchEntityJob,
} from "../../lib/search/searchIndex";
import { navigationGroups } from "../../lib/navigation/informationArchitecture";
import { BeeScene } from "../../lib/image/beeMascot";
import { isRegimeKey } from "../../lib/regimePresentation";
import type { RegimeKey } from "../../lib/regimeEngine";
import { ActionLink } from "../components/ui/actionLink";
import { buildToolkitLibraryHref } from "../resources/components/toolkitLibraryPanels";
import { SearchTelemetry } from "./searchTelemetry";
import { resolveSearchCommandHref, SEARCH_JOB_ORDER } from "./searchCommand";

/** Long enough that a typist is not measured mid-word, short enough to feel immediate. */
const SETTLE_MS = 700;

const StartFromAJob = () => (
  <section aria-labelledby="search-start-heading" className="space-y-3">
    <h2 id="search-start-heading" className="type-eyebrow">Start from what you&apos;re deciding</h2>
    <div className="flex flex-wrap gap-2">
      <ActionLink href="/signals#what-changed" variant="pill">{searchJobLabels.check}</ActionLink>
      <ActionLink href="/operate" variant="pill">{searchJobLabels.approve}</ActionLink>
      <ActionLink href={buildToolkitLibraryHref()} variant="pill">{searchJobLabels.resolve}</ActionLink>
      <ActionLink href="/trust#revisit-call" variant="pill">{searchJobLabels.risk}</ActionLink>
      <ActionLink href="/trust#trust-snapshot" variant="pill">{searchJobLabels.trust}</ActionLink>
    </div>
  </section>
);

/* The empty state is the site's last-chance handoff: a reader with a failed
   query gets the four groups, by the names the header prints. Until 2026-10-23
   it hand-listed "Evidence", "Plan", "Toolkit library" and "Trust" — the
   2026-10-08 regroup renamed the first two and folded the third, and the 404
   page had been swept for exactly this while /search escaped. Read from the IA
   array so a renamed group renames this too. */
const NothingMatched = ({ query, regime }: { query: string; regime?: RegimeKey | null }) => (
  <section aria-labelledby="search-empty-heading" className="flex items-start gap-4 max-sm:flex-col">
    {/* The bee in this week's pose (2026-12-08), beside the words rather than in
        place of them. The page passes none when the week could not be read. */}
    {regime ? <BeeScene regime={regime} size={96} motion /> : null}
    <div className="min-w-0 space-y-3">
      <h2 id="search-empty-heading" className="type-eyebrow">Nothing matched “{query}”</h2>
      <p className="text-sm text-slate-300">
        The index covers toolkits, failure modes, and the site&apos;s main pages. Try the words you&apos;d use
        out loud (hiring, runway, layoffs, raising, pricing), or start from one of these.
      </p>
      <div className="flex flex-wrap gap-2">
        {navigationGroups.map((group) => (
          <ActionLink key={group.key} href={group.href} variant="pill">
            {group.label}
          </ActionLink>
        ))}
      </div>
    </div>
  </section>
);

export const SearchResults = ({
  initialQuery,
  activeJob,
  regime: initialRegime,
}: {
  initialQuery: string;
  activeJob?: SearchEntityJob;
  /** This week's condition, for the bee in the empty state. Loaded after paint when omitted. */
  regime?: RegimeKey | null;
}) => {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [regime, setRegime] = useState<RegimeKey | null>(initialRegime ?? null);
  /* Keeps the input responsive while the list re-renders. The index is small
     enough that this rarely matters and cheap enough that it costs nothing. */
  const deferredQuery = useDeferredValue(query);
  const [settledQuery, setSettledQuery] = useState(initialQuery);

  const trimmed = deferredQuery.trim();
  const results = useMemo(() => {
    const matched = trimmed ? searchIndex(trimmed) : [];
    return activeJob ? matched.filter((entry) => entry.job === activeJob) : matched;
  }, [trimmed, activeJob]);

  const grouped = useMemo(() => groupSearchResultsByJob(results), [results]);
  const commandHref = trimmed ? resolveSearchCommandHref(trimmed, results, activeJob) : null;

  /* The bee in the empty state is decorative: load its pose after the results are
     already on screen so a slow reading never delays the search box or the matches. */
  useEffect(() => {
    if (!trimmed || results.length > 0 || regime) return;
    const controller = new AbortController();
    fetch("/api/posture/current", { headers: { accept: "application/json" }, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return null;
        const payload: unknown = await response.json();
        if (!payload || typeof payload !== "object") return null;
        const value = Reflect.get(payload, "regime");
        return typeof value === "string" && isRegimeKey(value) ? value : null;
      })
      .then((next) => {
        if (next) setRegime(next);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [trimmed, results.length, regime]);

  /* One timer, restarted on every keystroke: the URL and the telemetry both key
     off a query the reader has stopped changing. */
  useEffect(() => {
    const typed = query.trim();
    if (typed === settledQuery) return;

    const timer = window.setTimeout(() => setSettledQuery(typed), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [query, settledQuery]);

  useEffect(() => {
    if (settledQuery === initialQuery.trim()) return;

    const params = new URLSearchParams();
    if (settledQuery) params.set("q", settledQuery);
    if (activeJob) params.set("job", activeJob);
    const search = params.toString();
    router.replace(search ? `/search?${search}` : "/search", { scroll: false });
  }, [settledQuery, initialQuery, activeJob, router]);

  const settledResults = useMemo(() => {
    const matched = settledQuery ? searchIndex(settledQuery) : [];
    return activeJob ? matched.filter((entry) => entry.job === activeJob) : matched;
  }, [settledQuery, activeJob]);
  const filterHref = (job?: SearchEntityJob) => {
    const params = new URLSearchParams();
    if (trimmed) params.set("q", trimmed);
    if (job) params.set("job", job);
    const queryString = params.toString();
    return queryString ? `/search?${queryString}` : "/search";
  };

  return (
    <>
      <SearchTelemetry
        query={settledQuery}
        routedJob={activeJob ?? settledResults[0]?.job ?? null}
        resultCount={settledResults.length}
        filtered={Boolean(activeJob)}
      />

      <search>
        {/* Keeps `action` and a submit button: with no JavaScript this is still
            the GET form it always was, and the page still renders `?q=` on the
            server. */}
        <form
          action="/search"
          onSubmit={(event) => event.preventDefault()}
          className="flex flex-wrap items-center gap-2"
        >
          <label htmlFor="search-query" className="sr-only">Search Whether guidance</label>
          {activeJob ? <input type="hidden" name="job" value={activeJob} /> : null}
          <input
            id="search-query"
            name="q"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="What do you need to decide?"
            className="weather-surface min-h-[44px] min-w-0 flex-1 px-4 py-2 text-base sm:text-sm text-slate-100 placeholder:text-slate-500"
          />
          <button type="submit" className="weather-button-primary inline-flex min-h-[44px] items-center justify-center px-4 py-2 text-xs font-semibold">
            Search
          </button>
        </form>
      </search>

      {activeJob ? (
        <p className="text-fluid-sm text-slate-400">
          Filtered to “{searchJobLabels[activeJob]}”.{" "}
          <Link href={`/search?q=${encodeURIComponent(trimmed)}`} className="text-sky-200 underline decoration-sky-600">
            Show everything
          </Link>
        </p>
      ) : null}

      {!trimmed ? (
        <StartFromAJob />
      ) : results.length === 0 ? (
        <NothingMatched query={trimmed} regime={regime} />
      ) : (
        <>
          {commandHref ? (
            <section aria-labelledby="search-command-heading" className="space-y-2">
              <h2 id="search-command-heading" className="type-eyebrow">Go straight there</h2>
              <ActionLink href={commandHref} variant="primary">
                {activeJob ? searchJobLabels[activeJob] : results[0] ? searchJobLabels[results[0].job] : ""}
              </ActionLink>
            </section>
          ) : null}

          <div className="space-y-2" data-search-filters>
            <output aria-live="polite" className="block text-fluid-sm text-slate-400 tabular-nums">
              {results.length} {results.length === 1 ? "result" : "results"}
              {activeJob ? ` for ${searchJobLabels[activeJob]}` : ""}
            </output>
            <nav aria-label="Filter results by decision job" className="flex flex-wrap gap-2">
              <Link
                href={filterHref()}
                aria-current={!activeJob ? "page" : undefined}
                className={`weather-focus-ring inline-flex min-h-10 items-center rounded-lg px-3 text-fluid-sm font-semibold ${
                  !activeJob ? "bg-[var(--app-text)] text-[var(--bg-body)]" : "border border-[color:var(--border-default)] text-slate-200 hover:border-sky-400/70"
                }`}
              >
                All
              </Link>
              {SEARCH_JOB_ORDER.map((jobKey) => (
                <Link
                  key={jobKey}
                  href={filterHref(jobKey)}
                  aria-current={activeJob === jobKey ? "page" : undefined}
                  className={`weather-focus-ring inline-flex min-h-10 items-center rounded-lg px-3 text-fluid-sm font-semibold ${
                    activeJob === jobKey ? "bg-[var(--app-text)] text-[var(--bg-body)]" : "border border-[color:var(--border-default)] text-slate-200 hover:border-sky-400/70"
                  }`}
                >
                  {searchJobLabels[jobKey]}
                </Link>
              ))}
            </nav>
          </div>

          {SEARCH_JOB_ORDER.filter((jobKey) => grouped[jobKey].length > 0).map((jobKey) => (
            <section key={jobKey} aria-labelledby={`search-job-${jobKey}`} className="space-y-3">
              <h2 id={`search-job-${jobKey}`} className="type-eyebrow">{searchJobLabels[jobKey]}</h2>
              <ul className="weather-grid gap-3 [--grid-max:2]">
                {grouped[jobKey].map((entity) => (
                  <li key={entity.id}>
                    <Link
                      href={entity.href}
                      className="weather-surface block space-y-1 px-4 py-4 text-sm text-slate-100 hover:border-sky-500/50"
                    >
                      <span className="block text-fluid-nano font-medium uppercase tracking-[0.08em] text-slate-400">
                        {entity.intentLabel}
                      </span>
                      <span className="block font-semibold">{entity.title}</span>
                      <span className="block text-fluid-sm text-slate-400">{entity.summary}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
};
