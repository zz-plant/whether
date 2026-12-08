import type { Metadata } from "next";
import { buildPageMetadata } from "../../lib/seo";
import { SearchResults } from "./searchResults";
import { isSearchEntityJob } from "./searchCommand";
import { noindexRobots } from "../../lib/seo/indexationPolicy";
import { PageShell } from "../components/pageShell";
import { Breadcrumbs } from "../components/ui/breadcrumbs";
import { loadCurrentRegime } from "../../lib/report/currentRegime";

export const runtime = "edge";

export const metadata: Metadata = buildPageMetadata({
  title: "Search Whether guidance",
  description:
    "Find the page that answers a question: the evidence, the plan, a toolkit, or the method behind the guidance.",
  path: "/search",
  imageAlt: "Whether search",
});

metadata.robots = noindexRobots;

/**
 * Results, rather than a redirect.
 *
 * Every request used to end in a 308 — to the toolkit library on an empty
 * query, and otherwise to whichever hub the top match belonged to. A reader
 * never saw what matched or whether anything had, a typo landed them somewhere
 * unexplained, and the intent behind the search left no trace. The redirect
 * target is still offered, as the first action, because going straight to the
 * hub is usually right; it is now a link the reader can decline.
 */
export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; job?: string }>;
}) {
  const { q = "", job = "" } = await searchParams;
  const query = q.trim();
  const normalizedJob = job.trim().toLowerCase();
  const activeJob = isSearchEntityJob(normalizedJob) ? normalizedJob : undefined;
  /* For the bee in the empty state, which a query typed after arrival reaches too. */
  const regime = await loadCurrentRegime("/search");

  return (
    <PageShell backdropVariant="hub">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Search" }]} />
      <article className="weather-panel space-y-6 px-5 max-sm:px-0 py-5">
        {/* The heading alone (2026-11-11): a sentence under it described what a search
            box finds, above the box and its own prompt. */}
        <h1 className="text-fluid-2xl font-semibold text-slate-100">Search</h1>

        {/* A client component, and still server-rendered: Next renders these
            into the initial HTML, so `?q=` arrives as results rather than as an
            empty box that fills in after hydration. What the browser adds is
            answering the next keystroke without a round trip. */}
        <SearchResults initialQuery={query} activeJob={activeJob} regime={regime} />
      </article>
    </PageShell>
  );
}
