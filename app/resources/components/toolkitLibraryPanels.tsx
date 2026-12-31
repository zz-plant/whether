import Link from "next/link";
import { decideHomeRecommendedToolkitSlugs, findToolkitDefinition, toolkitDefinitions } from "../../../lib/decisionDomainCatalog";

const suggestedToolkitQueries = ["rollback", "roadmap", "pmf", "pricing", "capacity"] as const;

export function buildToolkitLibraryHref(query?: string) {
  const normalizedQuery = query?.trim();
  if (!normalizedQuery) {
    return "/resources#toolkit-library";
  }

  const params = new URLSearchParams();
  params.set("toolkitQuery", normalizedQuery);
  return `/resources?${params.toString()}#toolkit-library`;
}

export function resolveToolkitLibraryState(query?: string) {
  const normalizedQuery = query?.trim().toLowerCase() ?? "";
  const routedShortlist = decideHomeRecommendedToolkitSlugs
    .map((slug) => findToolkitDefinition(slug))
    .filter((toolkit): toolkit is NonNullable<typeof toolkit> => Boolean(toolkit));
  const filteredToolkits = normalizedQuery
    ? toolkitDefinitions.filter((toolkit) =>
        `${toolkit.title} ${toolkit.whenToUse} ${toolkit.decisionThisSession}`.toLowerCase().includes(normalizedQuery),
      )
    : routedShortlist;
  const closestToolkits = normalizedQuery
    ? toolkitDefinitions
        .filter((toolkit) => toolkit.whenToUse.toLowerCase().includes(normalizedQuery.split(" ")[0] ?? ""))
        .slice(0, 3)
    : [];

  return {
    closestToolkits,
    filteredToolkits,
    normalizedQuery,
    routedShortlist,
    suggestedToolkitQueries,
  };
}

/**
 * The toolkit search's results, drawn under the worksheet list on /resources when a
 * search sends `?toolkitQuery=`. With no query it draws nothing: the list above it names
 * every worksheet, and the shortlist cards this drew by default named them again
 * (2026-11-11). The `#toolkit-library` anchor is the list's wrapper on the page.
 */
export function ToolkitLibraryPanels({
  query,
}: {
  query?: string;
}) {
  const {
    closestToolkits,
    filteredToolkits,
    normalizedQuery,
  } = resolveToolkitLibraryState(query);

  if (!normalizedQuery) return null;

  return (
    <section aria-labelledby="toolkit-results-heading" className="space-y-3">
      <div className="space-y-2">
        <h2 id="toolkit-results-heading" className="type-section">Matching worksheets</h2>
        <p className="text-sm text-slate-300">
          These match your search.{" "}
          <Link href={buildToolkitLibraryHref()} className="text-[var(--accent-action)] underline underline-offset-4">
            Clear the search
          </Link>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
        <span className="rounded-sm border border-[color:var(--border-default)] px-3 py-1 font-semibold">
          {`${filteredToolkits.length} ${filteredToolkits.length === 1 ? "result" : "results"}`}
        </span>
        {suggestedToolkitQueries.map((intent) => (
          <Link key={intent} href={buildToolkitLibraryHref(intent)} className="weather-hub-chip">
            {intent}
          </Link>
        ))}
      </div>

      {filteredToolkits.length > 0 ? (
        <div className="weather-page-grid-3">
          {filteredToolkits.map((toolkit) => (
            <Link key={toolkit.slug} href={`/toolkits/${toolkit.slug}`} className="weather-hub-link-card space-y-2 text-sm text-slate-100">
              <p className="font-semibold">{toolkit.title}</p>
              <p className="text-xs text-slate-300">{toolkit.decisionThisSession}</p>
            </Link>
          ))}
        </div>
      ) : (
        <div className="space-y-3 rounded-md border border-[color:var(--border-default)] bg-[color:var(--bg-nested-light)] px-4 py-4 text-sm text-slate-200">
          <p>We don&apos;t have a worksheet for “{normalizedQuery}”. Try a broader word, or one of the answers above.</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/resources#answers" className="weather-hub-chip">See the answers</Link>
          </div>
          {closestToolkits.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {closestToolkits.map((toolkit) => (
                <Link key={toolkit.slug} href={`/toolkits/${toolkit.slug}`} className="weather-hub-chip">
                  Try {toolkit.title}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
