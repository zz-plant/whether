import type { ReactNode } from "react";
import Link from "next/link";
import { HomeSection } from "./HomeSection";
import { getRegimePublicLabel } from "../../../lib/regimePresentation";
import { NOT_COUNTED_REASON } from "../../../lib/report/scoringBasis";
import { regimeAtCoordinates } from "../../../lib/regimePhaseSpace";
import { DEFAULT_THRESHOLDS } from "../../../lib/regimeEngineCore";
import { HOME_SECTIONS, describeWhyConditions, diagnosisHeading, type HomeQuestion } from "../../../lib/report/home/homeSectionModel";
import { PlainActionLink } from "../ui/actionLink";

type NotCountedReading = {
  metric: "tightness" | "riskAppetite";
  label: string;
  /** The score with the inputs outside the record counted. */
  score: number;
  published: number;
  /** The line those inputs would cross, when they would cross one. */
  line: string | null;
};

/**
 * What the week's conditions are made of, and what the reading leaves out.
 *
 * It answers "how reliable is this?" where the reader asks it — after the
 * decisions, not inside a methodology page. The two scores print against their lines,
 * and `REGIME_WEATHER_LINES` says what they add up to, so a reader does not have to
 * learn the 0–100 scale to know what 90 and 55 say.
 *
 * Two qualifications live here because they change the classification rather
 * than decorate it:
 *   - inputs outside the record are not counted. Counted, they would move a
 *     score across its change line and the conditions would not be what the
 *     headline says. The qualification is stated where the conditions are
 *     explained, not buried on /trust (2026-10-22).
 */
export function WhyConditionsSection({
  regime,
  tightness,
  riskAppetite,
  tightnessSaturated,
  tightnessPressure,
  changeLines,
  pendingConditions,
  notCounted,
  warning,
  chartHref,
  question,
  figures,
}: {
  /** Each score on its ladder with the sum that makes it (`ScoreFigures`), as the first evidence. */
  figures?: ReactNode;
  /** The heading and its answer, as the page marks them up (`buildHomeQuestions`). */
  question?: Pick<HomeQuestion, "question" | "answer"> | null;
  regime: string;
  tightness: number;
  riskAppetite: number;
  /** True when funding pressure is pinned at the 4.0% base-rate ceiling. */
  tightnessSaturated?: boolean;
  /** Uncapped funding pressure behind a saturated score, when available. */
  tightnessPressure?: number;
  /** The two change lines the conditions are cut at. */
  changeLines: { tightness: number; riskAppetite: number };
  pendingConditions?: string;
  /** The unclipped pressure behind a score pinned at the top of its scale. */
  notCounted: readonly NotCountedReading[];
  /** What the uncounted inputs would do to a line, in one sentence; null when they would cross none. */
  warning: string | null;
  /** The conditions chart with the left-out inputs counted (`buildCountedChartHref`), where it can plot them. */
  chartHref?: string;
}) {
  const regimeLabel = getRegimePublicLabel(regime);
  const readingLabel = pendingConditions ? getRegimePublicLabel(pendingConditions) : regimeLabel;
  /* Where the reading would land with the excluded inputs counted, in the
     weather vocabulary — the same quadrant function the map uses, so the
     sentence cannot disagree with the picture. */
  const tightnessCounted = notCounted.find((candidate) => candidate.metric === "tightness")?.score ?? tightness;
  const riskAppetiteCounted = notCounted.find((candidate) => candidate.metric === "riskAppetite")?.score ?? riskAppetite;
  const countedRegime = regimeAtCoordinates(tightnessCounted, riskAppetiteCounted, {
    ...DEFAULT_THRESHOLDS,
    tightnessRegime: changeLines.tightness,
    riskAppetiteRegime: changeLines.riskAppetite,
  });
  const countedRegimeLabel = getRegimePublicLabel(countedRegime);

  /* The heading is the reader's question, "Why Freezing?", and the lead answers it, meaning
     first and then the two numbers against their lines (2026-11-18). The page passes the
     strings it also marks up (`buildHomeQuestions`); without them, the same builders. */
  const shown = question ?? {
    question: diagnosisHeading({ regimeLabel, pending: Boolean(pendingConditions) }),
    answer: describeWhyConditions({
      regime,
      regimeLabel,
      pendingLabel: pendingConditions ? readingLabel : undefined,
      tightness,
      riskAppetite,
      changeLines,
    }),
  };

  const showSaturationNote =
    Boolean(tightnessSaturated) &&
    typeof tightnessPressure === "number" &&
    Number.isFinite(tightnessPressure) &&
    Math.round(tightnessPressure) > Math.round(tightness);

  return (
    /* The rule that turns two numbers into a weather word leads (2026-10-27): it is
       the answer to the heading, and it sat under the table that is its evidence. No
       table under it: it printed the two scores a third time on the brief. */
    <HomeSection id={HOME_SECTIONS.diagnosis.id} heading={shown.question} lead={shown.answer}>
      <div className="min-w-0 space-y-3">
        {figures ? <div className="pb-5">{figures}</div> : null}
        {notCounted.length > 0 ? (
          /* The band hugs its paragraph (2026-11-17): prose stops at 60ch, and a band
             held to `max-w-3xl` ran 300px past it, a box half empty in a laptop frame. */
          <div className="weather-caveat-band w-fit max-w-3xl px-4 py-3" data-excluded-inputs>
            <p className="weather-caveat-mark text-fluid-sm font-semibold">
              {countedRegimeLabel !== readingLabel ? `Why it feels like ${countedRegimeLabel}` : "What the headline reading leaves out"}
            </p>
            <p className="mt-1 text-fluid-sm leading-relaxed text-slate-200">
              {warning
                ? warning
                : `Counting ${[...new Set(notCounted.map((entry) => entry.label))].join(" and ")} would put ${notCounted
                    .map((entry) => `${entry.metric === "tightness" ? "funding pressure" : "risk appetite"} at ${entry.score}`)
                    .join(" and ")}.`}{" "}
              {NOT_COUNTED_REASON}
            </p>
            {/* The same reading, plotted: the conditions chart two sections down, with the
                left-out inputs counted and the areas that would then move named under it. */}
            {chartHref ? (
              <p className="mt-1 text-fluid-sm">
                <PlainActionLink href={chartHref} variant="inline" data-counted-chart-link="">
                  See it charted
                </PlainActionLink>
              </p>
            ) : null}
          </div>
        ) : null}

        {showSaturationNote ? (
          <p className="max-w-3xl text-fluid-sm leading-relaxed text-slate-300" data-saturation-note="">
            Funding pressure is pinned at its 4.0% rate ceiling (uncapped pressure{" "}
            <span className="font-semibold tabular-nums text-slate-100">{Math.round(tightnessPressure!)}</span> vs. published{" "}
            <span className="font-semibold tabular-nums text-slate-100">{Math.round(tightness)}</span>): rate moves above 4.0% do not change the headline number.
          </p>
        ) : null}

        <p className="max-w-3xl text-fluid-sm leading-relaxed text-slate-400" data-coincident-note="">
          These scores read current funding conditions, not a forecast.
        </p>
      </div>

      <p className="mt-4 text-fluid-sm text-slate-400">
        <Link href="/signals#formula-reference" className="weather-hit underline decoration-slate-600 underline-offset-4 hover:text-slate-200">
          How scores are set
        </Link>
        {" · "}
        <Link href="/history" className="weather-hit underline decoration-slate-600 underline-offset-4 hover:text-slate-200">
          Compare with past months
        </Link>
      </p>
    </HomeSection>
  );
}
