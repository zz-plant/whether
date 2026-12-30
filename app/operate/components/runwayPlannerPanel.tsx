"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { COMPANIES } from "../../../lib/companies/companyRegistry";
import { ClipboardActionRow } from "../../components/clipboardActionRow";
import { OperatorProfileNumberField } from "../../components/operatorProfileFields";
import { getClipboardUiState, useClipboardCopy } from "../../components/useClipboardCopy";
import { useOperatorProfile } from "../../components/useOperatorProfile";
import { useOperatorStage } from "../../components/useOperatorStage";
import { locationHashSource, useBrowserSource, useHydrated } from "../../components/browserSource";
import { applyCompanyFiling, isPlannerSector, profileCashAsOf, resolveProfileRunway, setOperatorProfileField } from "../../../lib/operatorProfile";
import { useSearchParams } from "next/navigation";
import {
  buildCopiedRunwayPlanQuery,
  buildSharedRunwayPlanQuery,
  EMPTIED_PLAN_FRAGMENT,
  followOpenedPlan,
  isSamePlan,
  linkHoldsFigures,
  planFragment,
  readPlanFragment,
  readSharedRunwayPlan,
  resolveSharedRunwayProfile,
  splitPlanFromQuery,
  type OpenedPlan,
} from "./runwayPlanLink";
import { buildBudgetMemoMarkdown } from "./budgetMemo";
import {
  isOperatorStage,
  OPERATOR_STAGE_OPTIONS,
  operatorStageLabel,
  plannerStageForOperatorStage,
  type OperatorStage,
} from "../../../lib/report/company/operatorStage";
import {
  buildRunwayPlan,
  describeRunwayPlanInYourNumbers,
  formatRunwayPlanCompactBlock,
  plannerSafeBand,
  type PlannerPosture,
  type PlannerSector,
} from "../../../lib/report/company/runwayPlanner";
import {
  CASH_FLOW_POSITIVE_PLANNER_NOTE,
  describeMissingRunwayInputs,
  resolveRunwayPlannerRequest,
} from "../../../lib/report/company/runwayPlannerInputs";
import type { RegimeAssessment } from "../../../lib/regimeEngine";
import type { ReportData } from "../../../lib/report/data/reportData";
import { describeProfileFiling } from "../../../lib/report/company/companyFiling";
import { CompanyFilingLookup } from "./companyFilingLookup";
import { buildEngineeringPaybackLines, buildProjectPaybacks, resolvePaybackBar } from "../../../lib/report/company/projectPayback";
import { runwayBandForMonths } from "../../../lib/report/company/operatorRunway";
import { ProjectPaybackSection } from "./projectPaybackSection";
import { HiresAgainstRaise, RaiseLineFields } from "./raisePlan";
import { RunwayCashChart } from "./runwayCashChart";
import { isAreaHeld, RunwayAction, RunwayHeadline } from "./runwayAnswer";
import { paybackStrictness, RunwayWorking } from "./runwayWorking";
import { buildRunwayCashChart, describePastStretches, pastStretches } from "../../../lib/report/company/runwayCashChart";
import { buildCanonicalBoundedDecisionRules } from "../../../lib/report/decisions/boundedDecisionRules";
import { getRegimePublicLabel } from "../../../lib/regimePresentation";
import { formatCommitmentUsd } from "../../../lib/planCommitment";
import { describePastHolds, pastHoldMonths, resolveRaiseLine } from "../../../lib/report/company/raiseDate";
import { monthsElapsed } from "../../../lib/timeMachine/monthFormatting";
import { getTimeMachineRegimeSeries } from "../../../lib/timeMachine/timeMachineCache";
import { Fold } from "../../components/ui/fold";

const sectorOptions: Array<{ value: PlannerSector; label: string }> = [
  { value: "b2b-saas", label: "B2B SaaS" },
  { value: "consumer", label: "Consumer" },
  { value: "infrastructure", label: "Infrastructure" },
];

const STAGE_PRESETS: ReadonlyArray<{
  stage: OperatorStage;
  label: string;
  figures: string;
  cashUsd: number;
  monthlyBurnUsd: number;
  monthlyRevenueUsd: number;
}> = [
  { stage: "seed", label: "Seed", figures: "$1.2M cash, $80k spend and $15k revenue a month", cashUsd: 1_200_000, monthlyBurnUsd: 80_000, monthlyRevenueUsd: 15_000 },
  { stage: "series-a", label: "Series A", figures: "$3.5M cash, $220k spend and $60k revenue a month", cashUsd: 3_500_000, monthlyBurnUsd: 220_000, monthlyRevenueUsd: 60_000 },
  { stage: "series-b", label: "Series B+", figures: "$8.5M cash, $450k spend and $200k revenue a month", cashUsd: 8_500_000, monthlyBurnUsd: 450_000, monthlyRevenueUsd: 200_000 },
];

/** Puts a plan in the fragment without a navigation, so nothing is requested and no history entry is added. */
const showPlanInFragment = (fragment: string, search = window.location.search) => {
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${search}${fragment}`);
  locationHashSource.refresh();
};

/** The figures one press clears: the ones an example or a filing fills. */
const COMPANY_FIGURES = ["cashUsd", "runwayMonths", "monthlyBurnUsd", "monthlyRevenueUsd", "monthlyGrowthPct"] as const;

const monthAndDay = (day: Date) => day.toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** "Nov 20", with the year once it isn't this one. */
const formatShortDay = (day: Date, now: Date) =>
  day.getFullYear() === now.getFullYear() ? monthAndDay(day) : `${monthAndDay(day)}, ${day.getFullYear()}`;

const describeOldCash = (day: string, monthsLeft: number, filed: boolean) => {
  const from = `Every date here counts from ${day}, ${filed ? "the end of the period filed" : "when this cash was entered"}.`;
  const left = Math.round(monthsLeft * 10) / 10;
  return left > 0
    ? `${from} If cash has fallen as planned, ${left} ${left === 1 ? "month is" : "months are"} left. Enter today's cash to be sure.`
    : `${from} Enter today's cash.`;
};

const postureForPolicyPosture = (posture: RegimeAssessment["policyAssessment"]["posture"]): PlannerPosture => {
  if (posture === "RISK_ON") return "RISK_ON";
  if (posture === "TRANSITION") return "TRANSITION";
  return "SAFETY_MODE";
};

/** Each fold below the answer is a ruled row on the page's own paper, not a box in a box (§XIII). */
const foldClassName = "border-t border-[color:var(--border-subtle)] py-1";
const foldSummaryClassName = "text-fluid-base font-semibold text-slate-100";
const quietButtonClassName =
  "weather-hit weather-focus-ring text-fluid-sm text-[var(--accent-action)] underline underline-offset-4";

const selectClassName =
  "mt-1 min-h-[44px] w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-base text-[var(--app-text)]";

/**
 * Cash (or runway), spend, revenue, and growth come from the operator profile shared with
 * the plan stress tests, and the stage from the same cookie the brief reads.
 * Nothing is pre-filled: the planner used to open on a fictional company and
 * offer to copy its board memo, and a reader could not tell those numbers from
 * their own. Until the three required figures are entered it says what is
 * missing instead of sizing nobody's plan.
 *
 * Three figures and an answer beside them (2026-12-22). Until then a reader met a stage
 * benchmark row, a public-company ticker lookup, seven fields and an empty chart before any
 * runway, and the runway was then printed inside an input. What refines the answer (growth,
 * sector, stage), fills it (a filing, an example) or backs it (the working, past conditions,
 * the memo) is one fold away.
 */
export function RunwayPlannerPanel({
  assessment,
  sensors,
  macroSeries,
  recordDateLabel = "weekly",
}: {
  assessment: RegimeAssessment;
  sensors?: ReportData["sensors"];
  macroSeries?: ReportData["macroSeries"];
  recordDateLabel?: string;
}) {
  const { profile: storedProfile, setProfileField, setProfileFromFiling } = useOperatorProfile();
  const { stage: storedStage, setStage } = useOperatorStage();
  const searchParams = useSearchParams();
  const hash = useBrowserSource(locationHashSource);

  /*
   * Precedence stated once, in render, rather than resolved by whichever effect
   * runs last — the rule `thresholdsPanel` paid for. A link's plan stands alone,
   * so following one neither overwrites your figures nor borrows them.
   */
  const query = searchParams?.toString() ?? "";

  /* The opened link's plan is held here, not re-read from the address each render: see `followOpenedPlan`. */
  const [opened, setOpened] = useState<OpenedPlan>(() => followOpenedPlan(null, { hash: "", query }));
  if (opened.hash !== hash || opened.query !== query) setOpened(followOpenedPlan(opened, { hash, query }));
  const linkedPlan = opened.plan;
  const shared = useMemo(() => readSharedRunwayPlan(new URLSearchParams(linkedPlan)), [linkedPlan]);
  const edited = opened.edited;
  const profile = useMemo(
    () => edited?.profile ?? resolveSharedRunwayProfile(storedProfile, shared.profile),
    [edited, storedProfile, shared.profile],
  );
  const holdsFigures = linkHoldsFigures(shared.profile);
  const stage = edited ? edited.stage : holdsFigures ? shared.stage : shared.stage ?? storedStage;
  /* Your own link, opened where the same figures are saved, is your plan and not someone else's. */
  const fromLink =
    edited !== undefined
    || (holdsFigures && !isSamePlan({ profile, stage }, { profile: storedProfile, stage: storedStage }));

  /* A link from before 2026-12-22 has its plan in the query. It is moved behind the `#` once
     read, or the tabs, a refresh and the reader's next edit would each send it again. */
  useEffect(() => {
    const { plan, rest } = splitPlanFromQuery(query);
    if (plan) showPlanInFragment(planFragment(plan), rest ? `?${rest}` : "");
  }, [query]);

  /** Lets the opened plan go, which puts the reader's own figures back. */
  const closePlan = useCallback(() => {
    setOpened((previous) => ({ hash: previous.hash, query: previous.query, plan: "" }));
    if (readPlanFragment(window.location.hash)) showPlanInFragment("");
  }, []);

  /* Every edit goes through here. Your own figures are saved in this browser and go nowhere else.
     A plan from a link changes in its link alone: your saved figures, stage and runway band are
     what the rest of the site reads, and none of them is about someone else's company. */
  const keepInLink = useCallback((next: NonNullable<OpenedPlan["edited"]>) => {
    const plan = buildSharedRunwayPlanQuery(next.profile, next.stage);
    setOpened((previous) => ({ ...previous, plan, edited: next }));
    showPlanInFragment(planFragment(plan) || EMPTIED_PLAN_FRAGMENT);
  }, []);
  const openedExample = edited?.example;
  const commit = useCallback(
    (next: { profile: typeof profile; stage: typeof stage }, saveAsOwn: () => void) => {
      if (fromLink) {
        keepInLink(openedExample ? { ...next, example: true } : next);
        return;
      }
      saveAsOwn();
      // The link would still win over what was just saved, where it says something else.
      const settingChanged = next.stage !== stage || next.profile.sector !== profile.sector;
      if (linkedPlan && (holdsFigures || settingChanged)) closePlan();
    },
    [fromLink, keepInLink, openedExample, linkedPlan, holdsFigures, stage, profile.sector, closePlan],
  );

  const commitProfileField = useCallback(
    <K extends keyof typeof profile>(key: K, value: (typeof profile)[K] | undefined) => {
      // Through the profile's own setter, so cash and a typed runway replace each other in a link too.
      commit({ profile: setOperatorProfileField(profile, key, value), stage }, () => setProfileField(key, value));
    },
    [profile, setProfileField, stage, commit],
  );

  /* An example opens the way a link does (2026-12-30). Saved as the reader's own, its stage changed
     the guidance on every other page, and clearing the figures left it there. */
  const applyPreset = useCallback(
    (preset: (typeof STAGE_PRESETS)[number]) => {
      let next = setOperatorProfileField(profile, "cashUsd", preset.cashUsd);
      next = setOperatorProfileField(next, "monthlyBurnUsd", preset.monthlyBurnUsd);
      next = setOperatorProfileField(next, "monthlyRevenueUsd", preset.monthlyRevenueUsd);
      keepInLink({ profile: next, stage: preset.stage, example: true });
    },
    [profile, keepInLink],
  );

  const clearFigures = useCallback(() => {
    let next = profile;
    for (const key of COMPANY_FIGURES) next = setOperatorProfileField(next, key, undefined);
    commit({ profile: next, stage }, () => {
      for (const key of COMPANY_FIGURES) setProfileField(key, undefined);
    });
  }, [profile, setProfileField, stage, commit]);

  /* Series B+ is the nearest of the four stages to a listed company (`operatorStage.ts`). */
  const applyFiling = useCallback(
    (filing: Parameters<typeof setProfileFromFiling>[0]) => {
      commit({ profile: applyCompanyFiling(profile, filing), stage: "series-b" }, () => {
        setProfileFromFiling(filing);
        setStage("series-b");
      });
    },
    [profile, setProfileFromFiling, setStage, commit],
  );

  const resolution = useMemo(() => resolveRunwayPlannerRequest(profile, stage), [profile, stage]);
  const runway = useMemo(() => resolveProfileRunway(profile), [profile]);

  const matchedCompany = useMemo(() => {
    const filingTicker = profile.filing?.ticker.toUpperCase();
    return filingTicker ? COMPANIES.find((company) => company.ticker.toUpperCase() === filingTicker) : undefined;
  }, [profile.filing]);

  const stretches = useMemo(
    () => pastStretches(getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER), assessment.regime),
    [assessment.regime],
  );

  /* A bootstrapped company's funding is its revenue: a raise date says nothing to it. */
  const raiseLine = useMemo(
    () => (stage === "bootstrapped" ? null : resolveRaiseLine({ raiseAtRunwayMonths: profile.raiseAtRunwayMonths, raiseCloseMonths: profile.raiseCloseMonths })),
    [stage, profile.raiseAtRunwayMonths, profile.raiseCloseMonths],
  );
  const commitRaiseLine = useCallback(
    (closeMonths: number, cushionMonths: number) => {
      const atMonths = Math.round((closeMonths + cushionMonths) * 10) / 10;
      const next = setOperatorProfileField(setOperatorProfileField(profile, "raiseCloseMonths", closeMonths), "raiseAtRunwayMonths", atMonths);
      commit({ profile: next, stage }, () => {
        setProfileField("raiseCloseMonths", closeMonths);
        setProfileField("raiseAtRunwayMonths", atMonths);
      });
    },
    [profile, stage, commit, setProfileField],
  );

  /* The published lines for the two areas this page speaks to, so a raise date never stands
     alone in a week the guidance has Fundraising on hold. */
  const [raiseRule, spendRule] = useMemo(() => {
    const rules = buildCanonicalBoundedDecisionRules({
      regime: assessment.regime,
      thresholds: assessment.thresholds,
      scores: assessment.scores,
    });
    return (["capital-raising", "burn-discipline"] as const).map((area) => rules.find((rule) => rule.area === area));
  }, [assessment.regime, assessment.scores, assessment.thresholds]);
  const raiseHeld = isAreaHeld(raiseRule, assessment.scores);
  const pastHolds = useMemo(
    () => (raiseRule && raiseHeld ? describePastHolds(pastHoldMonths(getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER), raiseRule)) : null),
    [raiseRule, raiseHeld],
  );

  const output = useMemo(
    () =>
      resolution.ready
        ? buildRunwayPlan({
            ...resolution.request,
            regime: assessment.regime,
            posture: postureForPolicyPosture(assessment.policyAssessment.posture),
            tightnessScore: assessment.scores.tightness,
            riskAppetiteScore: assessment.scores.riskAppetite,
          })
        : null,
    [assessment.policyAssessment.posture, assessment.regime, assessment.scores.tightness, assessment.scores.riskAppetite, resolution],
  );

  /* Dates count from the day of the cash figure on the reader's own calendar, so they wait for
     the browser: a shared link renders this panel on the server, whose today can be another month. */
  const hydrated = useHydrated();
  const { now, cashAsOf } = useMemo(() => {
    const today = new Date();
    return { now: today, cashAsOf: profileCashAsOf(profile, today) };
  }, [profile]);
  const inYourNumbers = useMemo(
    () =>
      output && resolution.ready && hydrated
        ? describeRunwayPlanInYourNumbers(output, resolution.request, now, {
            cashAsOf,
            raiseLine,
            raiseHeld,
            hiringPauseAtRunwayMonths: profile.hiringPauseAtRunwayMonths,
          })
        : null,
    [output, resolution, hydrated, now, cashAsOf, raiseLine, raiseHeld, profile.hiringPauseAtRunwayMonths],
  );

  /* Over a month old, the figure is worth asking for again; the dates hold still either way. */
  const cashDay = hydrated && cashAsOf < now ? formatShortDay(cashAsOf, now) : null;
  const cashAgeMonths = hydrated ? monthsElapsed(cashAsOf, now) : 0;

  /* Cash falls by net burn, so typed months stand for that many months of it. Counted in total
     spend until 2026-12-22, 26 typed months were drawn running out at 34. */
  const cashChart = useMemo(() => {
    if (!resolution.ready || !output) return null;
    const { burn, revenue, runway: runwayMonths } = resolution.request;
    return buildRunwayCashChart({
      cashUsd: typeof profile.cashUsd === "number" && profile.cashUsd > 0 ? profile.cashUsd : runwayMonths * (burn - revenue),
      runwayMonths,
      raise: inYourNumbers?.raise ?? null,
      hold: output.safeRunwayBand,
      asOf: hydrated ? cashAsOf : null,
      start: cashAgeMonths >= 1 ? monthAndDay(cashAsOf) : "now",
    });
  }, [profile.cashUsd, resolution, output, inYourNumbers, hydrated, cashAsOf, cashAgeMonths]);

  /* The planner's projects against the bar the published rules set for this
     week's conditions and this runway. Net burn is spend less revenue, the
     figure the runway itself is counted in. */
  const projectPayback = useMemo(() => {
    if (!resolution.ready) return null;
    const { runway, burn, revenue } = resolution.request;
    const bar = resolvePaybackBar(assessment.regime, runwayBandForMonths(runway));
    const paybacks = buildProjectPaybacks(profile.paybackProjects ?? [], {
      regime: assessment.regime,
      runwayMonths: runway,
      netMonthlyBurnUsd: burn - revenue,
      engineerWeekCostUsd: profile.engineerWeekCostUsd,
    });
    return { bar, paybacks, lines: buildEngineeringPaybackLines(paybacks, bar, assessment.regime) };
  }, [assessment.regime, profile.engineerWeekCostUsd, profile.paybackProjects, resolution]);

  const shareBlock = useMemo(
    () => (output ? formatRunwayPlanCompactBlock(output, inYourNumbers, projectPayback?.lines) : ""),
    [output, inYourNumbers, projectPayback],
  );
  const { status, error, activeTarget, copiedTarget, copyToClipboard } = useClipboardCopy({ commitment: "copied_brief" });
  const clipboardState = getClipboardUiState("runway-plan", { status, error, activeTarget, copiedTarget });
  const linkClipboardState = getClipboardUiState("plan-link", { status, error, activeTarget, copiedTarget });
  const memoClipboardState = getClipboardUiState("budget-memo", { status, error, activeTarget, copiedTarget });
  const memoMarkdown = useMemo(() => {
    if (!output || !resolution.ready) return "";
    const { request, growthAssumedFlat } = resolution;
    return buildBudgetMemoMarkdown({
      assessment,
      sensors,
      macroSeries,
      recordDateLabel,
      output,
      request,
      growthAssumedFlat,
      paybackStrictness: paybackStrictness(output),
      stageLabel: stage ? operatorStageLabel(stage) : "Series A (default)",
      sectorLabel: sectorOptions.find((option) => option.value === request.sector)?.label ?? request.sector,
      inYourNumbers,
      engineering: projectPayback?.lines ?? null,
    });
  }, [assessment, sensors, macroSeries, recordDateLabel, output, resolution, stage, inYourNumbers, projectPayback]);

  /* The band rests on conditions, stage, sector and growth, so it stands before any cash is typed. */
  const sectorLabel = sectorOptions.find((option) => option.value === (profile.sector ?? "b2b-saas"))?.label;
  const safeBand = useMemo(
    () =>
      output?.safeRunwayBand ??
      plannerSafeBand({
        regime: assessment.regime,
        stage: plannerStageForOperatorStage(stage ?? "series-a", profile.monthlyRevenueUsd),
        sector: profile.sector ?? "b2b-saas",
        growthRate: profile.monthlyGrowthPct ?? 0,
      }),
    [assessment.regime, output, profile.monthlyGrowthPct, profile.monthlyRevenueUsd, profile.sector, stage],
  );

  /* Cash first: it is the figure a founder can read off a bank app. A runway typed in still
     works, and typing either replaces the other (`setOperatorProfileField`), so one box shows. */
  const [askFor, setAskFor] = useState<"cash" | "months" | null>(null);
  const asksMonths =
    (askFor ?? (profile.runwayMonths !== undefined && profile.cashUsd === undefined ? "months" : "cash")) === "months";
  const months = runway && runway.basis !== "cash-flow-positive" ? runway.months : undefined;
  const ownFigures = COMPANY_FIGURES.some((key) => storedProfile[key] !== undefined);
  const hasFigures = COMPANY_FIGURES.some((key) => profile[key] !== undefined);
  const example = STAGE_PRESETS.find(
    (preset) =>
      preset.cashUsd === profile.cashUsd
      && preset.monthlyBurnUsd === profile.monthlyBurnUsd
      && preset.monthlyRevenueUsd === profile.monthlyRevenueUsd,
  );
  const inExample = fromLink && (openedExample || example !== undefined);
  const growthLabel = profile.monthlyGrowthPct ? `${profile.monthlyGrowthPct}% monthly growth` : "no growth";
  return (
    <section className="space-y-6" aria-label="Runway planner">
      {/* Figures, answer, refinements: that order on a phone, so the answer follows the last box
          typed into. With room for two columns the refinements sit under the figures. */}
      <div className="@container">
        <div className="grid items-start gap-x-6 gap-y-5 @3xl:grid-cols-[19rem_minmax(0,1fr)] @3xl:grid-rows-[auto_1fr]">
          <div id="ops-runway-inputs" className="space-y-4">
            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
              <div className="col-span-2">
                {asksMonths ? (
                  <OperatorProfileNumberField
                    key="months"
                    field="runwayMonths"
                    label="Runway (months)"
                    placeholder="e.g. 14"
                    value={months}
                    onCommit={(value) => commitProfileField("runwayMonths", value)}
                    labelClassName="block text-sm font-semibold text-slate-200"
                  />
                ) : (
                  <OperatorProfileNumberField
                    key="cash"
                    field="cashUsd"
                    label="Cash in the bank ($)"
                    placeholder="e.g. $2.1M"
                    value={profile.cashUsd}
                    onCommit={(value) => commitProfileField("cashUsd", value)}
                    labelClassName="block text-sm font-semibold text-slate-200"
                  />
                )}
              </div>
              <OperatorProfileNumberField
                field="monthlyBurnUsd"
                label="Monthly spend ($)"
                hint="Everything, before revenue."
                placeholder="e.g. $180k"
                value={profile.monthlyBurnUsd}
                onCommit={(value) => commitProfileField("monthlyBurnUsd", value)}
                labelClassName="block text-sm font-semibold text-slate-200"
              />
              <OperatorProfileNumberField
                field="monthlyRevenueUsd"
                label="Monthly revenue ($)"
                hint="0 if there is none yet."
                placeholder="e.g. $40k"
                value={profile.monthlyRevenueUsd}
                onCommit={(value) => commitProfileField("monthlyRevenueUsd", value)}
                labelClassName="block text-sm font-semibold text-slate-200"
              />
            </div>

            {profile.filing ? (
              <p data-testid="company-filing-source" className="text-fluid-sm text-slate-300">
                {describeProfileFiling(profile.filing, Boolean(runway?.debtLimitsRunway))}
                {matchedCompany ? (
                  <>
                    {" "}
                    <Link
                      href={`/companies/${matchedCompany.slug}`}
                      data-company-filing-page-link
                      className="weather-hit weather-focus-ring font-semibold text-sky-300 underline decoration-slate-600 underline-offset-4 transition-colors hover:text-sky-200"
                    >
                      Open {matchedCompany.name}&apos;s role notes, 8-K history and calendar (.ics) &rarr;
                    </Link>
                  </>
                ) : null}
              </p>
            ) : null}

            {/* An example writes over the figures, so it is offered only where there are none, and
                named as one for as long as it is what the page shows. */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-6 text-fluid-sm text-slate-400" data-figure-shortcuts>
              {fromLink ? (
                <>
                  <span className="basis-full font-semibold text-slate-200" data-plan-from-link>
                    {inExample
                      ? `${example ? `Example ${example.label} figures, not yours.` : "This plan started from an example."} Clear the example to enter your own.`
                      : "This plan came from a link. Your changes stay in the link and don't touch your own figures."}
                  </span>
                  <button type="button" onClick={closePlan} className={quietButtonClassName}>
                    {inExample ? "Clear the example" : ownFigures ? "Back to your own figures" : "Close this plan"}
                  </button>
                </>
              ) : null}
              {inExample ? null : hasFigures ? (
                <>
                  {example ? <span className="font-semibold text-slate-200">Example {example.label} figures, not yours.</span> : null}
                  <button type="button" onClick={clearFigures} className={quietButtonClassName}>
                    Clear these figures
                  </button>
                </>
              ) : (
                <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-6">
                  <span>Try an example:</span>
                  {STAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.stage}
                      type="button"
                      title={preset.figures}
                      onClick={() => applyPreset(preset)}
                      className={quietButtonClassName}
                    >
                      {preset.label}
                    </button>
                  ))}
                </span>
              )}
              <button type="button" onClick={() => setAskFor(asksMonths ? "cash" : "months")} className={quietButtonClassName}>
                {asksMonths ? "Enter cash instead" : "Enter runway in months instead"}
              </button>
            </div>

          </div>

          {/* One id whether or not there is an answer yet: exactly one state is in the DOM, and the
              nav chip that points here has to land somewhere either way. */}
          <div id="ops-runway-risk" className="weather-surface p-5 @3xl:col-start-2 @3xl:row-span-2 @3xl:row-start-1">
            {resolution.ready || !resolution.cashFlowPositive ? (
              <RunwayHeadline
                band={safeBand}
                conditions={getRegimePublicLabel(assessment.regime)}
                months={months}
                atLeast={runway?.basis === "cash" && profile.monthlyRevenueUsd === undefined}
                runsOut={inYourNumbers?.runsOut}
                basis={
                  resolution.ready && runway?.basis === "cash"
                    ? `${formatCommitmentUsd(runway.cashUsd)} in the bank${cashDay ? ` on ${cashDay}` : ""}, falling ${formatCommitmentUsd(runway.netBurnUsd)} a month.`
                    : null
                }
                stale={
                  resolution.ready && cashDay && cashAgeMonths >= 1
                    ? describeOldCash(cashDay, resolution.request.runway - cashAgeMonths, Boolean(profile.filing))
                    : null
                }
                chart={cashChart ? <RunwayCashChart chart={cashChart} /> : null}
                /* One stretch of history at a time: the raise row states the holds while there is one. */
                pastStretches={cashChart && stretches && !(pastHolds && raiseLine) ? describePastStretches(stretches) : null}
                missing={resolution.ready ? null : hasFigures ? describeMissingRunwayInputs(resolution.missing) : "Enter three figures to see how long your cash lasts."}
              />
            ) : (
              <div aria-live="polite">
                <p className="text-xs font-semibold text-slate-400">Your runway</p>
                <p className="mt-2 text-fluid-lg font-semibold text-slate-100">{CASH_FLOW_POSITIVE_PLANNER_NOTE}</p>
              </div>
            )}

            {output && inYourNumbers ? (
              <>
                <dl className="mt-5" data-runway-actions>
                  {raiseLine && inYourNumbers.raise ? (
                    <RunwayAction
                      label="Raise"
                      testId="planner-raise-dates"
                      why={inYourNumbers.raise.leaves}
                      rule={raiseRule}
                      scores={assessment.scores}
                      after={
                        <>
                          {inYourNumbers.raise.hold ? (
                            <p className="mt-2 text-fluid-sm text-slate-300" data-testid="planner-raise-hold">
                              <span className="font-semibold text-slate-100">{inYourNumbers.raise.hold}</span>
                              {pastHolds ? ` ${pastHolds}` : null}
                            </p>
                          ) : null}
                          <RaiseLineFields line={raiseLine} onChange={commitRaiseLine} />
                        </>
                      }
                    >
                      {inYourNumbers.raise.headline}
                    </RunwayAction>
                  ) : null}
                  {raiseLine && inYourNumbers.raise && !inYourNumbers.raise.due && resolution.ready ? (
                    <HiresAgainstRaise
                      cashUsd={resolution.request.runway * (resolution.request.burn - resolution.request.revenue)}
                      netBurnUsd={resolution.request.burn - resolution.request.revenue}
                      line={raiseLine}
                      asOf={cashAsOf}
                      now={now}
                    />
                  ) : null}
                  {inYourNumbers.burnChange ? (
                    <RunwayAction label="Spending" testId="planner-burn-dollars" rule={spendRule} scores={assessment.scores}>
                      {inYourNumbers.burnChange}
                    </RunwayAction>
                  ) : null}
                  {inYourNumbers.floorClose ? (
                    <RunwayAction label={`Getting to ${safeBand.minMonths} months`} testId="planner-floor-gap" detail>
                      {inYourNumbers.floorClose}
                    </RunwayAction>
                  ) : null}
                  {inYourNumbers.ownLines.length > 0 ? (
                    <RunwayAction label="Your own line for hiring" testId="planner-own-lines" detail>
                      {inYourNumbers.ownLines.map((line) => (
                        <span key={line} className="block">{line}</span>
                      ))}
                    </RunwayAction>
                  ) : null}
                </dl>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[color:var(--border-subtle)] pt-4">
                  <ClipboardActionRow
                    label="Copy plan summary"
                    state={clipboardState}
                    buttonVariant="primary"
                    onClick={() => {
                      void copyToClipboard(shareBlock, "runway-plan");
                    }}
                  />
                  <ClipboardActionRow
                    label="Copy link to this plan"
                    state={linkClipboardState}
                    onClick={() => {
                      const { origin, pathname } = window.location;
                      void copyToClipboard(`${origin}${pathname}${planFragment(buildCopiedRunwayPlanQuery(profile, stage, cashAsOf))}`, "plan-link");
                    }}
                  />
                  <p className="basis-full text-fluid-sm text-slate-400">Both include these figures. Whoever you send them to will see them.</p>
                </div>
              </>
            ) : null}
          </div>

          <div className="space-y-4">
            <div className="border-b border-[color:var(--border-subtle)]">
              {/* The summary states what the answer assumes, so it is on the page before it is opened. */}
              <Fold
                className={foldClassName}
                tone="label"
                summaryClassName="text-fluid-sm text-slate-200"
                summary={
                  <span>
                    <span className="font-normal text-slate-400">Assumes </span>
                    {stage ? operatorStageLabel(stage) : "Series A"}, {sectorLabel}, {growthLabel}
                  </span>
                }
              >
                <div className="space-y-4 pb-3">
                  <label className="block text-sm text-slate-200">
                    Stage
                    <select
                      className={selectClassName}
                      style={{ colorScheme: "light dark" }}
                      value={stage ?? ""}
                      onChange={(event) => {
                        const next = isOperatorStage(event.target.value) ? event.target.value : null;
                        commit({ profile, stage: next }, () => setStage(next));
                      }}
                    >
                      <option value="">Not set · defaults to Series A</option>
                      {OPERATOR_STAGE_OPTIONS.map((option) => (
                        <option key={option.key} value={option.key}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    {fromLink ? null : <span className="mt-1 block text-fluid-nano text-slate-500">Same stage as the weekly guidance.</span>}
                  </label>
                  <label className="block text-sm text-slate-200">
                    Sector
                    <select
                      className={selectClassName}
                      style={{ colorScheme: "light dark" }}
                      value={profile.sector ?? "b2b-saas"}
                      onChange={(event) => {
                        if (isPlannerSector(event.target.value)) commitProfileField("sector", event.target.value);
                      }}
                    >
                      {sectorOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <OperatorProfileNumberField
                    field="monthlyGrowthPct"
                    label="Monthly revenue growth (%)"
                    hint="Leave it blank for no growth."
                    placeholder="e.g. 6"
                    value={profile.monthlyGrowthPct}
                    onCommit={(value) => commitProfileField("monthlyGrowthPct", value)}
                    optional
                    labelClassName="block text-sm text-slate-200"
                  />
                </div>
              </Fold>
              <Fold className={foldClassName} tone="label" summaryClassName="text-fluid-sm text-slate-200" summary="Public company? Fill from an SEC filing">
                <div className="pb-3">
                  <CompanyFilingLookup onFiling={applyFiling} />
                </div>
              </Fold>
            </div>
            {fromLink ? null : <p className="text-fluid-sm text-slate-400">Your figures stay in this browser, where the plan stress test uses them too. We see only the range your runway falls in, such as 12–24 months.</p>}
          </div>
        </div>
      </div>

      {resolution.ready && output ? (
        <div className="border-b border-[color:var(--border-subtle)]">
          {/* The company's own line for hiring, agreed before it is needed. The published lines say
              when the market changes the plan; this says when the company's cash does. The month it
              arrives prints in the answer. The line for raising is the raise date's own two boxes. */}
          <Fold
            id="ops-runway-lines"
            className={foldClassName}
            tone="label"
            summaryClassName={foldSummaryClassName}
            summary={
              <span>
                Your own line for hiring{" "}
                <span className="font-normal text-slate-400">
                  {profile.hiringPauseAtRunwayMonths === undefined ? "None set yet" : `pause at ${profile.hiringPauseAtRunwayMonths} months`}
                </span>
              </span>
            }
          >
            <div className="max-w-2xl space-y-3 pb-3">
              <p className="text-fluid-sm text-slate-300">
                Decide this now, while nothing is urgent. You&apos;ll see above which month you&apos;d hit it at today&apos;s net burn. It&apos;s in the memo and the copied link too.
              </p>
              <OperatorProfileNumberField
                field="hiringPauseAtRunwayMonths"
                label="Pause hiring at (months of runway)"
                placeholder="e.g. 9"
                value={profile.hiringPauseAtRunwayMonths}
                onCommit={(value) => commitProfileField("hiringPauseAtRunwayMonths", value)}
                optional
                className="max-w-xs"
              />
            </div>
          </Fold>

          {projectPayback ? (
            <Fold
              className={foldClassName}
              tone="label"
              summaryClassName={foldSummaryClassName}
              open={(profile.paybackProjects?.length ?? 0) > 0 || undefined}
              summary="Does a project pay back in time?"
            >
              <ProjectPaybackSection
                regime={assessment.regime}
                bar={projectPayback.bar}
                runwayMonths={resolution.request.runway}
                engineerWeekCostUsd={profile.engineerWeekCostUsd}
                entries={profile.paybackProjects ?? []}
                paybacks={projectPayback.paybacks}
                scores={{ tightness: assessment.scores.tightness, riskAppetite: assessment.scores.riskAppetite }}
                changeLines={{ tightness: assessment.thresholds.tightnessRegime, riskAppetite: assessment.thresholds.riskAppetiteRegime }}
                onEngineerWeekCostChange={(value) => commitProfileField("engineerWeekCostUsd", value)}
                onEntriesChange={(next) => commitProfileField("paybackProjects", next)}
              />
            </Fold>
          ) : null}

          <Fold
            className={foldClassName}
            tone="label"
            summaryClassName={foldSummaryClassName}
            summary={
              <span>
                How is this worked out?{" "}
                <span className="font-normal text-slate-400">
                  Runway risk {output.runwayRisk.score} of 100, {output.runwayRisk.level}
                </span>
              </span>
            }
          >
            <RunwayWorking output={output} raiseLine={raiseLine} growthAssumedFlat={resolution.growthAssumedFlat} />
          </Fold>

          <Fold id="ops-board-memo" className={foldClassName} tone="label" summaryClassName={foldSummaryClassName} summary="Budget memo">
            <div className="space-y-3 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-fluid-sm text-slate-400">Built from the figures above. Check them before you send it.</p>
                <ClipboardActionRow
                  label="Copy memo"
                  state={memoClipboardState}
                  onClick={() => {
                    void copyToClipboard(memoMarkdown, "budget-memo");
                  }}
                  compact
                />
              </div>
              <pre className="max-h-72 overflow-y-auto overscroll-contain whitespace-pre-wrap break-words rounded bg-slate-950/90 p-3 font-mono text-fluid-sm leading-relaxed text-slate-300 border border-slate-900">
                {memoMarkdown}
              </pre>
            </div>
          </Fold>
        </div>
      ) : null}
    </section>
  );
}
