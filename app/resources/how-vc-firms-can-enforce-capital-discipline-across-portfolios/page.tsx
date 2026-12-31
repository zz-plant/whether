import type { Metadata } from "next";
import Link from "next/link";
import { buildCanonicalUrl, buildPageImageUrl, buildPageMetadata, organizationName } from "../../../lib/seo";
import { buildAuthorSchema, buildPublisherSchema } from "../../../lib/publisher";
import { graph } from "../../../lib/seo/pageStructuredData";
import { JsonLdScript } from "../../components/jsonLdScript";
import { ContentMeasurementTracker } from "../../components/contentMeasurementTracker";
import { ContentPageShell } from "../../components/ui/contentPageShell";
import { ActionLink } from "../../components/ui/actionLink";
import { loadPostureLine } from "../postureLine";

const title = "How VC firms can enforce capital discipline across portfolios";
const description =
  "Four rules for running the same capital discipline at every company a VC firm backs, with a 90-day rollout and a summary to forward to a board.";
const path = "/resources/how-vc-firms-can-enforce-capital-discipline-across-portfolios";
const imageParams = { template: "guides", title: "VC portfolio capital discipline" };

export const metadata: Metadata = buildPageMetadata({
  title,
  description,
  path,
  imageAlt: "VC portfolio capital discipline",
  imageParams,
});

/* The one guide outside the content lists, so the one with no Article node or dates. These are its
   first commit and its last copy change; `dateModified` has to move with the copy, as a guide's
   `updatedAt` does. */
const articleSchema = graph([
  {
    "@type": "Article",
    headline: title,
    description,
    author: buildAuthorSchema(),
    publisher: buildPublisherSchema(organizationName),
    url: buildCanonicalUrl(path),
    mainEntityOfPage: buildCanonicalUrl(path),
    datePublished: "2026-03-03",
    dateModified: "2026-12-23",
    image: [buildPageImageUrl(title, description, imageParams)],
  },
]);

export const revalidate = 21600;

export default async function Page() {
  const pagePath = path;
  /* The week the reader is in, from the same helper the pillars and articles
     use: an authority page arrived at from search must meet the current
     posture before the essay (docs/agents/product-stance.md, "Thin SEO page"). */
  const { reportData, postureSummary } = await loadPostureLine(pagePath);

  return (
    <ContentPageShell
      data-content-measurement-root={pagePath}
      data-page-cluster="vc"
      data-page-intent="vc-partner"
    >
      <ContentMeasurementTracker pagePath={pagePath} cluster="vc" intent="vc-partner" />
      <JsonLdScript data={articleSchema} />
      <section className="weather-panel space-y-4 px-6 max-sm:px-0 py-6">
        <h1 className="text-fluid-2xl font-semibold text-slate-100">
          How VC firms can enforce capital discipline across portfolios
        </h1>
        <p className="text-sm text-slate-200">
          If every company has its own thresholds, its own board packet and its own deadlines for escalating, you can&apos;t compare them.
          Get them all using the same words, thresholds and formats.
        </p>
        <div className="space-y-1 border-l-2 border-[var(--border-subtle)] pl-3">
          <p className="type-eyebrow">This week</p>
          <p className="text-sm text-slate-200">{postureSummary}</p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
            <span>Data as of <time dateTime={reportData.treasury.record_date}>{reportData.recordDateLabel}</time></span>
            <ActionLink href="/" variant="inline">Open this week&apos;s brief</ActionLink>
          </p>
        </div>
      </section>

      <section className="weather-panel space-y-4 px-6 max-sm:px-0 py-6">
        <h2 className="text-lg font-semibold text-slate-100">Four rules for every portfolio company</h2>
        <ol className="space-y-2 text-sm text-slate-200">
          <li>1. Use the same Safe / Risky / Dangerous commitment classes at every company.</li>
          <li>2. Require one monthly memo format: the current guidance, which thresholds they&apos;ve crossed, what they did about it, and what they can still undo.</li>
          <li>3. Use one escalation rule. If a threshold is still breached at the second monthly check-in, the company adds a written addendum to the board pack, with an owner, an action and a rollback date.</li>
          <li>4. Talk about reversibility in the same words everywhere. For every rollback, write down how long it has, who owns it and who hears first.</li>
        </ol>
      </section>

      <section className="weather-panel space-y-4 px-6 max-sm:px-0 py-6">
        <h2 className="text-lg font-semibold text-slate-100">The first 90 days</h2>
        <div className="space-y-3 text-sm text-slate-200">
          <p><span className="font-semibold text-slate-100">Days 1–30:</span> score every company against one rubric and find where they use different words for the same commitment class.</p>
          <p><span className="font-semibold text-slate-100">Days 31–60:</span> get every company using the same words in its board packet, and ask for exception logs with expiry dates.</p>
          <p><span className="font-semibold text-slate-100">Days 61–90:</span> compare thresholds across the portfolio, run reversal drills, then settle on one set of threshold definitions and don&apos;t change it for a quarter.</p>
        </div>
      </section>

      <section className="weather-panel space-y-4 px-6 max-sm:px-0 py-6">
        <h2 className="text-lg font-semibold text-slate-100">Summary to forward</h2>
        <div className="rounded-lg border border-[color:var(--border-default)] bg-[color:var(--bg-nested-light)] p-4 text-sm text-slate-100">
          <p>We recommend that every company uses the same governance terms for two quarters before we change any threshold.</p>
          <p className="mt-2">If a breach lasts two checkpoints, the company sends its board an addendum with an owner, an action and a rollback timeline.</p>
          <p className="mt-2">We release a tranche once we can compare the evidence packets across all portfolio companies.</p>
          <p className="mt-2">Every irreversible commitment needs a contingency plan and a named person to escalate to.</p>
        </div>
      </section>

      <section className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
        <h2 className="text-lg font-semibold text-slate-100">Related pages</h2>
        <ul className="space-y-2 text-sm text-slate-200">
          <li><Link href="/resources/capital-discipline-venture-backed-companies" className="text-sky-200 underline underline-offset-4">Capital discipline for venture-backed companies</Link></li>
          <li><Link href="/resources/board-level-capital-posture-framework" className="text-sky-200 underline underline-offset-4">Board-level capital discipline framework</Link></li>
        </ul>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/resources/capital-posture-template" className="weather-button inline-flex items-center justify-center" data-conversion-event="download">Download the capital planning template</Link>
        </div>
      </section>
    </ContentPageShell>
  );
}
