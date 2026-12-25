import { buildTrustStripProps } from "../lib/report/signals/evidenceReaderModel";
import { describeGuidanceChange } from "../lib/report/changes/decisionMovement";
import { formatNearestChange } from "../lib/report/wording/reportFormatting";
import { buildPublishedBriefPath, describeCitableBriefBasis, selectCitablePermalinkBrief } from "../lib/report/brief/publishedBriefs";
import type { buildHomeAreas } from "./homePageAreas";
import type { HomeReading } from "./homePageReading";

/**
 * How far the reading can be trusted: its sources and margin, the published brief it can be
 * cited by, and whether the week is quiet enough to fold what explains it.
 */
export function buildHomeTrust(reading: HomeReading, { lineStateBand }: Pick<ReturnType<typeof buildHomeAreas>, "lineStateBand">) {
  const {
    homepage, reportData, isDegraded, savedCopy, historicalSelection, regime, confidenceLabel,
    comparisonUnavailable, decisionMovement,
  } = reading;

  const trustStripProps = buildTrustStripProps({
    recordDateLabel: homepage.reportShell.recordDateLabel,
    isFallback: homepage.reportShell.showOfflineBadge,
    isHistorical: Boolean(historicalSelection),
    degradedSourceCount: homepage.reportShell.degradedSourceRows?.length ?? 0,
    confidenceLabel: confidenceLabel ?? "HIGH",
    assessment: reportData.assessment,
    scoringBasis: reportData.scoringBasis,
    /* The one place the page says why its conditions differ from the published
       week's, when the record basis is why. A replay is not this week. */
    basisNote: historicalSelection
      ? null
      : describeCitableBriefBasis({
          currentRecordDate: reportData.treasury.record_date,
          live: reportData.assessment,
          thresholds: reportData.assessment.thresholds,
        }),
  });

  const nearestMargin = trustStripProps.margin ?? null;
  /* The running head's tension, in the margin's own number: "2 pts from Freezing". */
  const nearestChange = historicalSelection ? null : formatNearestChange(nearestMargin, regime);

  /*
   * This view changes every week under one URL, so it cannot be cited or indexed as
   * a dated article. Point at the frozen copy of the week instead.
   *
   * Gated on how far the archive has fallen behind. When the freeze job stops
   * running this module keeps rendering the last week it managed to write, which
   * stamps an old date onto the one screen whose entire claim is that it is
   * current — the module then argues against the page it sits on. Rendering
   * nothing is the safer failure.
   */
  /* This week's published brief, where it reads different conditions from the
     card (2026-10-14). The note sat in the trust strip's small print, so a
     reader who opened /history saw the same week under another answer and no
     reason on the card. It now heads the card's caveats with a link to what
     was published, and the strip stops repeating it. */
  const citableBrief = historicalSelection ? undefined : selectCitablePermalinkBrief(reportData.treasury.record_date);
  const basisNote = trustStripProps.basis.note ?? null;
  const publishedNotice = citableBrief && basisNote
    ? {
        text: basisNote,
        href: buildPublishedBriefPath(citableBrief.slug),
      }
    : undefined;

  /* A quiet week (2026-11-03): no area moved and the conditions held since the
     earlier reading, and nothing is close to changing. The card and the areas are
     the whole answer, so the sections that explain them fold (`QuietWeekFold`). Live,
     compared, current readings only: a saved copy or a week with no comparison has
     not shown that nothing moved. */
  const guidanceChange = describeGuidanceChange({
    movement: decisionMovement,
    regimeChanged: homepage.weeklyDecisionCardModel.decision.reportDynamics.regimeChanged,
  });
  const quietWeek =
    !historicalSelection
    && !savedCopy
    && !isDegraded
    && !comparisonUnavailable
    && guidanceChange === "held"
    && !trustStripProps.couldChangeNextWeek
    && confidenceLabel !== "LOW"
    && lineStateBand?.state !== "near";

  return { trustStripProps, nearestChange, citableBrief, publishedNotice, quietWeek };
}
