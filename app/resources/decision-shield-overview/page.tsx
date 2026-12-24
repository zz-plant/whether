import type { Metadata } from "next";
import { buildPageMetadata } from "../../../lib/seo";
import { noindexRobots } from "../../../lib/seo/indexationPolicy";
import { ContentPageShell } from "../../components/ui/contentPageShell";
import { ActionLink } from "../../components/ui/actionLink";
import { loadPostureLine } from "../postureLine";

export const revalidate = 21600;

export const metadata: Metadata = buildPageMetadata({
  title: "Would this plan hold up?",
  description:
    "Type a plan and we'll check it against this week's rules: it fits, go ahead with limits, or hold. You'll also see the number that would change the answer.",
  path: "/resources/decision-shield-overview",
  imageAlt: "Would this plan hold up?",
});

metadata.robots = noindexRobots;

export default async function DecisionShieldOverviewPage() {
  const pagePath = "/resources/decision-shield-overview";
  /* The week the reader is in, before the explanation (docs/agents/product-stance.md, "Thin SEO page"). */
  const { reportData, postureSummary } = await loadPostureLine(pagePath);

  return (
    <ContentPageShell measure="prose">
      <section className="weather-panel space-y-4 px-6 max-sm:px-0 py-6">
        <h1 className="text-fluid-2xl font-semibold text-slate-100">Would this plan hold up?</h1>
        <p className="text-sm text-slate-200">
          Type a plan and we&apos;ll check it against this week&apos;s rules: it fits, go ahead with limits, or hold. You&apos;ll also see the number that would change the answer.
        </p>
        <div className="space-y-1 border-l-2 border-[var(--border-subtle)] pl-3">
          <p className="type-eyebrow">This week</p>
          <p className="text-sm text-slate-200">{postureSummary}</p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
            <span>Data as of {reportData.recordDateLabel}</span>
            <ActionLink href="/" variant="inline">
              Open this week&apos;s brief
            </ActionLink>
          </p>
        </div>
      </section>

      {/* "What it returns" went on 2026-11-11: its verdict, pause line and restart
          line were the intro's sentence above as three bullets, and the verdict's
          three values are the section below. */}
      <section className="weather-panel space-y-4 px-6 max-sm:px-0 py-6">
        <h2 className="text-lg font-semibold text-slate-100">The three answers</h2>
        <ul className="space-y-2 text-sm text-slate-200">
          <li className="flex gap-2">
            <span aria-hidden="true" className="text-slate-500">•</span>
            <span>
              <span className="font-semibold text-slate-100">Fits this week.</span> Nothing in
              this week&apos;s guidance rules it out. Go ahead, and stop if that area pauses.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden="true" className="text-slate-500">•</span>
            <span>
              <span className="font-semibold text-slate-100">Go ahead with limits.</span> Part of
              the plan doesn&apos;t suit this week&apos;s conditions. Make it smaller or do it in stages.
            </span>
          </li>
          <li className="flex gap-2">
            <span aria-hidden="true" className="text-slate-500">•</span>
            <span>
              <span className="font-semibold text-slate-100">Hold this week.</span> That area is
              paused, it&apos;s the wrong move for this week&apos;s conditions, or it would take too much of your cash. Wait
              for the restart line, or find a version you can undo.
            </span>
          </li>
        </ul>
      </section>

      <section className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
        <h2 className="text-lg font-semibold text-slate-100">Run it on this week&apos;s plan</h2>
        <p className="text-sm text-slate-200">
          &ldquo;Check a decision&rdquo; weighs your plan against this week&apos;s guidance, your runway and how hard it would be to undo.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <ActionLink href="/operate#ops-decision-shield" variant="primary">
            Check a decision
          </ActionLink>
        </div>
      </section>
    </ContentPageShell>
  );
}