import Link from "next/link";
import { HomeSection } from "./HomeSection";
import { BoundedValue } from "../ui/boundedValue";
import { DECISION_CONTRACT_LABELS, BOUNDED_CALL_CONTRAST } from "../../../lib/report/wording/reportCopy";
import { HOME_SECTIONS, type HomeLadderLine, type HomeQuestion } from "../../../lib/report/home/homeSectionModel";
import { RegimeRadar, type RegimeRadarProps } from "./RegimeRadar";
import { RuleChartLines, RuleLines } from "./RuleRegionsChart";
import type { RegimeKey } from "../../../lib/types";
import type { RuleChartModel } from "../../../lib/report/decisions/ruleRegions";
import { regimeAtCoordinates } from "../../../lib/regimePhaseSpace";
import { DEFAULT_THRESHOLDS } from "../../../lib/regimeEngineCore";
import { Fold } from "../ui/fold";

type HomeScoreLadder = {
  metric: "tightness" | "riskAppetite";
  label: string;
  value: number;
  /** The earlier reading; null when there is nothing to compare against. */
  previous: number | null;
  lines: HomeLadderLine[];
};

type FlipProximityLine = {
  axis: "tightness" | "riskAppetite";
  /** The move in everyday terms first: a Fed step for the short rate (`buildFlipProximity`). */
  sentence: string;
  /** The instrument that everyday size stands for, on the line under it. */
  instrument?: string;
  /** How often the record's months moved that far (`describeMarketMoveScale`). */
  scale?: string | null;
};

/**
 * What would change this guidance, fourth on the page (2026-10-09): the pause
 * line and the restart line the guidance turns on, the line where conditions
 * themselves change, and both scores as one point among the four conditions.
 * The pause line printed here only on a read that drew no ladders, so a reader
 * met "Conditions change if" and the stage's restart line and had to find the
 * pause line in the area table; it leads now. The last time conditions changed
 * is "Has this happened before?" further down, and the email link that closed
 * this section is the alert section directly under it.
 *
 * The two score ladders are not redrawn here. "What changed" draws each score
 * on its ladder with all three lines and the earlier reading's dot, and this
 * section used to draw the same two ladders again, so a returning reader met
 * them twice in three sections (DD-039).
 *
 * The lines were still stated here three more ways: a red "0 points — the
 * hiring pause line crossed" counter beside the heading (the area table says
 * "crossed" against each rule), the market move that would cross each line in
 * Treasury-rate percentages, and a boxed "Operating boundary rules" panel with
 * the same lines in points. One sentence in points now sits beside the
 * quadrant, and the market move folds under it for the reader who wants it in
 * the market's units.
 *
 * The fold translates that sentence and nothing else (`buildFlipProximity`):
 * one market move per line it names, in its order, in percentage points. It
 * was its own answer until 2026-10-07, ordered by the size of the move and in
 * "%" ("If the 1-month Treasury bill rate rises 0.22%, conditions turn
 * Freezing."), and on a held week it offered a rate move under a sentence
 * whose condition is the scores agreeing; a held week now has no fold.
 *
 * From `md` up the quadrant is drawn in the card at the top of the page, with
 * its month-end path, so this section stops drawing it there: one picture of
 * where the reading sits per screen. Below `md` the card has no room for it and
 * it stays here.
 *
 * The homepage's map left this section on 2026-12-22 for one of its own (`WeatherMap.tsx`),
 * open on the page: it sat behind "Explore the chart", inside "Why Freezing?". The pause or
 * restart line here still follows the area chosen on it. A read with no rules to draw keeps
 * the small chart.
 */
export function WhatWouldChangeSection({
  feelsLike,
  ladders,
  flipProximity,
  reversalTrigger,
  resumeWhen,
  guardrail,
  leadResume,
  leadHeld,
  flipConditions,
  callChangeLines,
  regime,
  conditionsTrail,
  ruleChart,
  question,
}: {
  /** The heading and its answer, as the page marks them up (`buildHomeQuestions`); the answer is `reversalTrigger`. */
  question?: Pick<HomeQuestion, "question" | "answer"> | null;
  feelsLike?: { regime: RegimeKey; tightness: number; riskAppetite: number } | null;
  ladders: readonly HomeScoreLadder[];
  flipProximity: readonly FlipProximityLine[];
  reversalTrigger?: string;
  /** The selected stage's discipline for lifting its hold. Beside the call-change line, never in it. */
  resumeWhen?: string;
  /** The guidance's pause line: the lead area's, as the brief and every paste print it. */
  guardrail?: string;
  /** The lead area's restart line, where no stage set one of its own. */
  leadResume?: string;
  /**
   * Whether the lead area's pause applies this week. Only one side can change its
   * state (2026-11-03): on hold, the restart condition; otherwise the pause. Unknown
   * prints both, as before.
   */
  leadHeld?: boolean;
  flipConditions?: readonly string[];
  callChangeLines: { tightness: number; riskAppetite: number };
  regime?: string;
  /** The month-end path, its domain and its like-for-like note, for the map this section draws at every width. */
  conditionsTrail?: {
    points: ReadonlyArray<{ tightness: number; riskAppetite: number; label?: string; month?: string }>;
    caption: string | null;
    caveat: string | null;
  };
  /** Each area's own lines, which follow the area chosen on the weather map (`RuleChartProvider`). */
  ruleChart?: Pick<RuleChartModel, "areas" | "defaultArea" | "fundingPressureRates"> | null;
}) {
  const chart = ruleChart && ladders.length > 0 ? ruleChart : null;
  const tightnessLadder = ladders.find((ladder) => ladder.metric === "tightness");
  const riskAppetiteLadder = ladders.find((ladder) => ladder.metric === "riskAppetite");
  const tightnessVal = tightnessLadder?.value ?? 50;
  const riskAppetiteVal = riskAppetiteLadder?.value ?? 50;
  const activeRegime =
    regime ??
    regimeAtCoordinates(tightnessVal, riskAppetiteVal, {
      ...DEFAULT_THRESHOLDS,
      tightnessRegime: callChangeLines.tightness,
      riskAppetiteRegime: callChangeLines.riskAppetite,
    });
  const marketMoves = ladders.flatMap((ladder) =>
    flipProximity.filter((line) => line.axis === ladder.metric).map((line) => ({ ...line, label: ladder.label })),
  );
  /* The pause and restart lines answer one question; the change line answers the
     other. Both are printed under their own heading (2026-10-22). */
  const resumeLine = leadHeld === false ? undefined : resumeWhen ?? leadResume;
  const pauseLine = leadHeld === true ? undefined : guardrail;
  const radar: RegimeRadarProps = {
    tightness: tightnessVal,
    riskAppetite: riskAppetiteVal,
    previousTightness: tightnessLadder?.previous,
    previousRiskAppetite: riskAppetiteLadder?.previous,
    tightnessThreshold: callChangeLines.tightness,
    riskAppetiteThreshold: callChangeLines.riskAppetite,
    currentRegime: activeRegime,
    trail: conditionsTrail?.points,
    trailCaption: conditionsTrail?.caption,
    caveat: conditionsTrail?.caveat,
    feelsLike,
    readingsId: "conditions-chart-readings",
  };
  /* The plot caps itself at 16rem (256px, ~318 with the rate column); the figure
     spans the sheet and its key sits beside the plot from `md` up (2026-12-02). */
  const chartWidth = "w-full max-w-[340px] mx-auto md:mx-0 md:max-w-full shrink-0";

  /* The claim the section makes is only worth making beside its proof: the
     calibration line is the third block of the rules band, so the answer, the
     market's units and the record that grades them read as one row (2026-12-02). */
  const proof = (
    <p className="max-w-[52ch] text-fluid-sm text-slate-400">
      How these lines have done:{" "}
      <Link href="/history#confidence-record" className="weather-hit text-sky-300 underline decoration-sky-700 underline-offset-4 hover:text-sky-200">
        the calibration study
      </Link>{" "}
      and{" "}
      <Link href="/history" className="weather-hit text-sky-300 underline decoration-sky-700 underline-offset-4 hover:text-sky-200">
        the record
      </Link>
      .
    </p>
  );

  /* The rules in the market's own units: each line's everyday size first, the instrument
     and the record's count second. */
  const rateList = marketMoves.length > 0 ? (
    <ul className="space-y-1.5 text-slate-300">
      {/* The everyday size leads; the instrument and the record's count are the
          secondary line, for the reader who wants the market's own units. */}
      {marketMoves.map((line) => {
        /* The rate each funding-pressure line sits at is on the map, so the bill's move is not said again. */
        const instrument = chart?.fundingPressureRates && line.axis === "tightness" ? null : line.instrument;
        const detail = [instrument, line.scale].filter(Boolean).join(" ");
        return (
          <li key={line.sentence} data-flip-axis={line.axis}>
            {/* Under the answer, which names both scores in this order, a line is
                its move alone (2026-11-18). */}
            {question ? null : <><span className="text-slate-400">{line.label}:</span>{" "}</>}
            {line.sentence}
            {detail ? <span className="block text-slate-400">{detail}</span> : null}
          </li>
        );
      })}
    </ul>
  ) : null;
  const rateTerms = rateList ? (
    <Fold className="text-fluid-sm" summaryClassName="cursor-pointer select-none font-medium text-slate-300" summary="In interest-rate terms">
      {rateList}
    </Fold>
  ) : null;

  const rules = (
    <>
      {/* Two different questions, each named by its own label (2026-10-22): a change in
          conditions is not permission to resume, and the old flat list read
          as one question with three answers. The conditions question comes
          first because it is the one the weather word answers. */}
      {/* The rate translation folds into the chart's own disclosure where there is a
          chart (2026-12-08): it says the chart's lines in the market's units, and on its
          own it was a thin fold between the answer and the rules. */}
      {(reversalTrigger && !question) || (marketMoves.length > 0 && !chart) ? (
        <div className="space-y-2">
          {/* With a question over the section, the sentence is its answer, printed once as
              the lead (2026-11-18); the fold below translates it. */}
          {reversalTrigger && !question ? (
            <dl className="text-fluid-sm">
              <div className="space-y-0.5">
                <dt className="font-semibold text-slate-200">{DECISION_CONTRACT_LABELS.watch.postureFlips}</dt>
                <dd className="text-slate-300"><BoundedValue>{reversalTrigger}</BoundedValue></dd>
              </div>
            </dl>
          ) : null}
          {!chart ? rateTerms : null}
        </div>
      ) : null}

      {chart ? (
        <RuleChartLines areas={chart.areas} defaultArea={chart.defaultArea} pauseLine={pauseLine} resumeLine={resumeLine} />
      ) : (
        <RuleLines pauseLine={pauseLine} resumeLine={resumeLine} />
      )}

      {flipConditions && flipConditions.length > 0 && ladders.length === 0 ? (
        <div className="space-y-0.5 text-fluid-sm">
          <p className="font-semibold text-slate-200">{DECISION_CONTRACT_LABELS.watch.watchThisWeek}</p>
          {/* A list rather than one line joined by dots (2026-11-10): each is its own
              condition, and a run-on line read as one long one. */}
          <ul className="list-disc space-y-0.5 pl-5 text-slate-300 marker:text-slate-400">
            {flipConditions.map((condition) => (
              <li key={condition}>{condition}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );

  const body = (
      /* One column: the map with its key beside it (2026-12-02), then the rules and
         their proof as a band under it. The map was a narrow column with the rules
         beside it, and the rules' two short blocks left the rest of the sheet empty
         down the map's height. */
      <div className="space-y-6">
        {ladders.length > 0 ? (
          <RegimeRadar {...radar} captionAside className={chartWidth} />
        ) : null}
        <div className="weather-switch items-start gap-x-8 gap-y-4 [--col-min:18rem]">
          {rules}
          {proof}
        </div>
      </div>
  );

  return (
    /* "What would change this guidance?", answered with the week's "Conditions change if" sentence
       (`buildHomeQuestions`). A read that published no line keeps the label and the claim. */
    <HomeSection
      id={HOME_SECTIONS.watch.id}
      heading={question?.question ?? HOME_SECTIONS.watch.fallback}
      lead={question?.answer ?? BOUNDED_CALL_CONTRAST}
      surface="sheet"
    >
      {chart ? (
        /* The nearest trigger leads and the rules follow. The map these lines are drawn on has
           a section of its own now, open on the page (2026-12-22). */
        <div className="space-y-4">
          <div className="weather-switch items-start gap-x-8 gap-y-4 [--col-min:18rem]">
            {rules}
            {proof}
          </div>
          {rateTerms}
        </div>
      ) : (
        body
      )}
    </HomeSection>
  );
}
