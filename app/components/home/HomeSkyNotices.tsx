import Link from "next/link";
import { formatDateUTC } from "../../../lib/formatters";
import { getRegimePublicLabel } from "../../../lib/regimePresentation";
import { SHARE_REFERRAL_PARAM, SHARE_REFERRAL_VALUE } from "../../../lib/report/brief/briefArtifact";
import { buildPublishedBriefPath, getPublishedBriefs, publishedBriefWeekLabel } from "../../../lib/report/brief/publishedBriefs";
import { describeSavedCopyBanner, resolveDataStatusGuidance } from "../../../lib/report/data/trustStatus";
import type { HomeWeek } from "../../homePageModel";
import { HistoricalBanner } from "../historicalBanner";
import { OfflineNotice } from "../offlineNotice";
import { PublishedCallWatcher } from "../publishedCallWatcher";
import { ConditionsLegend } from "./ConditionsLegend";

/**
 * What a reader has to know before the call: late data, no network, a call that has moved
 * since the page loaded, a teammate's link, an archived month. They sit on the sky, under
 * the week they are about and over the call they qualify (2026-12-22); above the sky they
 * would push it out from under the header. Most visits render none of them.
 */
export function HomeSkyNotices({ week }: { week: HomeWeek }) {
  const { homepage, reportData, searchParams, isDegraded, savedCopy, historicalSelection, regime } = week;
  /* Set by the Slack and agenda copy formats on the link they print
     (`resolveSharedBriefUrl`), so a reader who followed a teammate's paste is
     greeted as one. Any other value of `ref` is somebody else's tag. */
  const arrivedFromShare = searchParams?.[SHARE_REFERRAL_PARAM] === SHARE_REFERRAL_VALUE;
  /* An archived month whose published weeks read other conditions: the archive
     is the month-end re-scored on today's formula, the briefs are what went out. */
  const monthPrefix = historicalSelection
    ? `${historicalSelection.year}-${String(historicalSelection.month).padStart(2, "0")}-`
    : null;
  const differingBrief = monthPrefix
    ? getPublishedBriefs().find((brief) => brief.recordDate.startsWith(monthPrefix) && brief.regime !== reportData.assessment.regime)
    : undefined;
  const archivedPublishedNotice = differingBrief
    ? {
        text: `We called the week of ${publishedBriefWeekLabel(differingBrief)} ${getRegimePublicLabel(differingBrief.regime)}. This page is the end of the month, scored with today's formula.`,
        href: buildPublishedBriefPath(differingBrief.slug),
      }
    : undefined;

  return (
    <>
      {isDegraded ? (
        <p className="weather-caveat-band weather-caveat-mark px-4 py-2.5 text-fluid-nano">
          {savedCopy
            ? describeSavedCopyBanner({
                recordDate: reportData.treasury.record_date,
                now: new Date(),
                guidanceHeld: homepage.weeklyCall.policyOverrideActive,
              })
            : resolveDataStatusGuidance({
                degradedSourceCount: homepage.reportShell.degradedSourceRows?.length ?? 1,
              })}{" "}
          <Link href="/signals#source-board" className="weather-hit font-semibold underline decoration-slate-600 underline-offset-4">
            Check sources
          </Link>
        </p>
      ) : null}
      {/* Pairs with the service worker: it serves the last copy this browser saw, and this
          names the reading that copy contains. */}
      <OfflineNotice recordDateLabel={reportData.recordDateLabel} />
      {/* Renders nothing until a poll finds the published call has moved. */}
      <PublishedCallWatcher
        rendered={{ week: reportData.treasury.record_date, regime: reportData.assessment.regime }}
      />
      {arrivedFromShare ? (
        <ConditionsLegend
          compact
          arrival="share"
          currentRegime={historicalSelection ? undefined : regime}
          thresholds={reportData.assessment.thresholds}
        />
      ) : null}
      {historicalSelection ? (
        <HistoricalBanner
          year={historicalSelection.year}
          month={historicalSelection.month}
          asOfLabel={formatDateUTC(historicalSelection.asOf)}
          liveHref="/"
          published={archivedPublishedNotice}
        />
      ) : null}
    </>
  );
}
