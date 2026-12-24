import Link from "next/link";
import type { ReactNode } from "react";
import { Fragment, createElement as h } from "react";
import { DECISION_CONTRACT_LABELS } from "../../lib/report/wording/reportCopy";
import { buildOperateStructuredData } from "../../lib/seo/reportPageStructuredData";
import { answeredPlanQuestions, buildPlanQuestions, operatePageDescription, operatePageName } from "./planQuestions";
import { operationsSectionLinks, parsePlanLinesWatch } from "../../lib/navigation/planningNavigation";
import { formatDateUTC } from "../../lib/formatters";
import { loadWeeklyBriefSnapshot } from "../../lib/report/brief/weeklyBriefSnapshot";
import { HistoricalBanner } from "../components/historicalBanner";
import { LiveDataFallbackAlert } from "../components/liveDataFallbackAlert";
import { OperatorWorkflowRouteTracker } from "../components/operatorWorkflowRouteTracker";
import { FinanceStrategyPanel, financeStrategyFor } from "../components/appendix/financeStrategyPanel";
import { RulesBeforeCommit } from "./components/rulesBeforeCommit";
import type { ReportShellModel } from "../components/reportShell";
import { AreaTable } from "../components/ui/areaTable";
import { buildTrustStripProps } from "../../lib/report/signals/evidenceReaderModel";
import { buildDegradedSourceRows } from "../../lib/report/data/sourceHealth";
import { buildAreaRows } from "./areaRows";
import { AskDecision } from "../components/home/AskDecision";
import { findLeadAnswerForArea, matchDecisionPage } from "../answers/decisionPages";
import { buildAreaStrip, buildHomeAreaRows } from "../../lib/report/home/homeSectionModel";
import { answerAskedDecision } from "../../lib/report/home/askDecision";
import { EMPTY_OPERATOR_PROFILE } from "../../lib/operatorProfile";
import { PlanLinesForm } from "./components/planLinesForm";
import { buildCanonicalBoundedDecisionRules, decisionAreaLabel } from "../../lib/report/decisions/boundedDecisionRules";
import { planLinesFromRules } from "../../lib/alert/planLines";
import { BriefArtifactScript } from "../components/briefArtifactScript";
import { buildBriefArtifactFromSnapshot } from "../../lib/report/homeBrief/briefArtifactBuilder";
import { OperationsExecutionStepper } from "./components/planningExecutionStepper";
import { AreaStateHistory } from "./components/areaStateHistory";
import { RuleRegionMap } from "../components/ui/ruleRegionMap";
import { buildAreaStateHistory, buildRuleRegions, describeRegionsAt, ruleFromStripItem } from "../../lib/report/decisions/ruleRegions";
import { getMonthlyRegimeHistory, primeMonthlyRegimeHistoryForRead } from "../../lib/summary/monthlyRegimeHistory";
import { ReportSection } from "../components/reportSection";
import { UrlDetails } from "../components/ui/urlDetails";
import { isDisclosureOpenInParams } from "../components/ui/disclosureUrlState";
import { isSavedCopy } from "../../lib/report/data/provenanceStatus";

export type PlanningSearchParams = {
  month?: string;
  year?: string;
  [key: string]: string | undefined;
};


type PlanningPageModel = {
  reportShellModel: ReportShellModel;
  children: ReactNode;
};

export function buildActionsExpansionHref(
  searchParams: Record<string, string | undefined> | undefined,
  showAll: boolean,
) {
  const params = new URLSearchParams();
  if (searchParams) {
    Object.entries(searchParams).forEach(([key, value]) => {
      if (value && key !== "actions") {
        params.set(key, value);
      }
    });
  }
  if (showAll) {
    params.set("actions", "all");
  }
  const query = params.toString();
  return query ? `/operate?${query}#ops-playbook` : "/operate#ops-playbook";
}

export async function buildPlanningPageModel(
  searchParams?: Promise<PlanningSearchParams>,
): Promise<PlanningPageModel> {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const weeklySnapshotResult = await loadWeeklyBriefSnapshot(resolvedSearchParams, { route: "/operate" });
  const reportResult = weeklySnapshotResult.reportResult;
  const reportData = weeklySnapshotResult.reportData;
  const { snapshot } = weeklySnapshotResult;
  const {
    assessment,
    fenceItems,
    fetchedAtLabel,
    historicalSelection,
    playbook,
    recordDateLabel,
    startItems,
    statusLabel,
    stopItems,
    treasury,
  } = reportData;
  const isFallback = isSavedCopy(treasury);
  const degradedSourceRows = buildDegradedSourceRows(reportData.sourceHealth);
  const { trustStatusTone } = snapshot.trustStatus;

  const showAllActionLanes = resolvedSearchParams?.actions === "all";
  const actionStripItems = snapshot.homeBriefModel.actionStripItems;
  /* Each row's rule as a small conditions chart: the rule the row prints, from the same
     strip item, and the reading its distances were measured from. */
  const weekScores = { tightness: assessment.scores.tightness, riskAppetite: assessment.scores.riskAppetite };
  const changeLines = { tightness: assessment.thresholds.tightnessRegime, riskAppetite: assessment.thresholds.riskAppetiteRegime };
  const stripRules = actionStripItems.map(ruleFromStripItem);
  const areaRows = buildAreaRows(actionStripItems, weekScores, { fromNow: true }).map((row) => {
    const rule = stripRules.find((candidate) => candidate.area === row.area);
    return rule
      ? {
          ...row,
          map: h(RuleRegionMap, {
            area: row.area,
            regions: buildRuleRegions(rule),
            scores: weekScores,
            changeLines,
            label: describeRegionsAt(rule, weekScores, "This week's reading"),
          }),
        }
      : row;
  });
  /* The brief's decision box, with the same areas under it. A plan in the address (`?plan=`,
     what a copied link carries) is answered here, so it opens answered, with or without script;
     the box grades it again on the reader's own figures. `?planB=` is an old link's second plan,
     from when the page compared two. */
  const askedAreas = buildAreaStrip(buildHomeAreaRows({ actionStripItems, decisionRules: [], movement: null, scores: weekScores }))?.cells ?? [];
  const linkedPlan = resolvedSearchParams?.plan?.trim().slice(0, 400);
  const linkedOther = resolvedSearchParams?.planB?.trim().slice(0, 400);
  const linked = linkedPlan
    ? {
        text: linkedPlan,
        answer: answerAskedDecision({ text: linkedPlan, assessment, profile: EMPTY_OPERATOR_PROFILE, stage: null, findAnswer: matchDecisionPage }),
        ...(linkedOther ? { other: linkedOther } : {}),
      }
    : undefined;
  /* The same rules against the last twelve month-ends. Live only: an archived month's
     record would have to end at that month, and its lines are that month's. */
  if (!historicalSelection) await primeMonthlyRegimeHistoryForRead();
  const areaStateMonths = historicalSelection ? [] : buildAreaStateHistory(stripRules, getMonthlyRegimeHistory());
  const weeklyCall = snapshot.weeklyCall;
  const failureModes = snapshot.homeBriefModel.failureModes ?? [];
  /* What each closed step holds, said on the closed step (§XII: "a summary that
     shows the current values"). Until 2026-10-07 the three read "Move the
     published pause and restart lines…", "Budget direction and cash timing for
     the quarter." and "Copy or download the brief in the format you need." —
     a title and a sentence about the gesture, which read as empty boxes. */
  const planLineDefaults = planLinesFromRules(buildCanonicalBoundedDecisionRules({
    regime: assessment.regime,
    thresholds: assessment.thresholds,
    scores: assessment.scores,
  }));
  const listOf = (items: readonly string[], type: "conjunction" | "disjunction") =>
    new Intl.ListFormat("en-GB", { style: "long", type }).format(items);
  /* Each step's heading is the question it answers, and the line under it the answer
     (`buildPlanQuestions`); the FAQ markup reads the same object. */
  const planQuestions = buildPlanQuestions({
    stopItems,
    startItems,
    areaNames: listOf(planLineDefaults.map((line) => decisionAreaLabel(line.area)), "conjunction"),
    runwayAnswer: financeStrategyFor(assessment.regime)?.runwayPosture ?? null,
  });
  const structuredData = buildOperateStructuredData({
    name: operatePageName,
    description: operatePageDescription,
    questions: answeredPlanQuestions(planQuestions),
    dateModifiedIso: treasury.record_date,
  });
  const formatPlanCondition = (condition: { metric: "tightness" | "riskAppetite"; operator: ">" | "<"; value: number }) =>
    `${condition.metric === "tightness" ? "funding pressure" : "risk appetite"} ${condition.operator} ${condition.value}`;
  const planLinesPreview = planLineDefaults.length > 0
    ? h(
        "ul",
        {
          className: "flex flex-wrap gap-2 text-xs tabular-nums",
          "data-plan-lines-preview": "",
          "aria-label": "Default alert lines",
        },
        planLineDefaults.map((line) => {
          /* Every line, joined as the rule joins it (2026-12-22): a pause on any, a restart
             on all. The chip printed the first of each, so Hiring read as waiting on
             funding pressure alone under a table that said both scores. */
          const parts = [
            line.pause.length ? `pause ${line.pause.map(formatPlanCondition).join(" or ")}` : null,
            line.resume.length ? `restart ${line.resume.map(formatPlanCondition).join(" and ")}` : null,
          ].filter(Boolean);
          return h(
            "li",
            {
              key: line.area,
              className: "rounded-md border border-[color:var(--border-subtle)] bg-[color:var(--bg-nested)] px-2.5 py-1 text-slate-300",
            },
            h("span", { className: "font-semibold text-slate-100" }, `${decisionAreaLabel(line.area)}: `),
            parts.join(" · "),
          );
        }),
      )
    : undefined;

  /* Freshness and confidence, once, under the h1 before anything asks the
     reader to act. The shell draws it in the intro (DD-040). */
  const trustStrip = {
    ...buildTrustStripProps({
      recordDateLabel,
      isFallback,
      isHistorical: Boolean(historicalSelection),
      degradedSourceCount: degradedSourceRows.length,
      confidenceLabel: snapshot.homeBriefModel.confidenceLabel,
      assessment,
      scoringBasis: reportData.scoringBasis,
    }),
    href: "/signals#source-board" as const,
  };

  return {
    reportShellModel: {
      status: {
        statusLabel,
        regime: assessment.regime,
        recordDateLabel,
        fetchedAtLabel,
      },
      page: {
        /* "Operating rules and decision tools" until 2026-12-02: two category nouns under a
           header tab named Plan, over a <title> that opens "This week's plan". */
        pageTitle: "This week's plan",
        /* The page is the product's authority claim made operable: the reader
           sets the lines ahead of time, so changing course later is a line being
           crossed rather than a meeting. It read as a settings page — a list of
           tools — while the stance it enacts (`docs/agents/product-stance.md`, "A policy agreed in
           advance") was stated nowhere on it. */
        pageSummary:
          "Agree on the pause and restart lines now, and changing course later won't take a meeting.",
        /* The warnings section exists only in a week that has warnings, so its link does too. */
        sectionLinks: failureModes.length > 0
          ? operationsSectionLinks.plan
          : operationsSectionLinks.plan.filter((link) => link.href !== "#ops-failure-patterns"),
        currentPath: "/operate",
        tabsQuery: new URLSearchParams(
          Object.entries(resolvedSearchParams ?? {}).flatMap(([key, value]) => (value ? [[key, value]] : [])),
        ).toString() || undefined,
      },
      trust: {
        trustStatusTone,
        degradedSourceRows,
        showOfflineBadge: isFallback && !historicalSelection,
        strip: trustStrip,
      },
      // No hero Share, no Share step and no closing "Share or embed this"
      // card: every format, the embed, the citation and the API live on
      // /share, which the header's "Use it elsewhere" and the footer reach
      // from every page (the card went on 2026-10-09).
      payloads: {
        structuredData,
        historicalBanner: historicalSelection
          ? h(HistoricalBanner, {
            year: historicalSelection.year,
            month: historicalSelection.month,
            asOfLabel: formatDateUTC(historicalSelection.asOf),
            liveHref: "/operate",
          })
          : null,
      },
    },
    children: h(Fragment, null,
      h(OperatorWorkflowRouteTracker),
      // At the page root, not inside the Share step: that step is collapsed on
      // arrival, and the island has to exist before the nav block's Share
      // button or the picker can read it.
      h(BriefArtifactScript, { artifact: buildBriefArtifactFromSnapshot({ reportData, weeklyCall, title: "Whether Weekly Brief" }) }),
      !historicalSelection && isFallback
        ? h(LiveDataFallbackAlert, {
          lastCachedTimestamp: reportResult.ok ? treasury.fetched_at : reportResult.fallback.lastCachedTimestamp,
          effectiveRecordDate: treasury.record_date,
        })
        : null,
      h(OperationsExecutionStepper, {
        steps: [
          {
            id: "ops-monthly-action-summary",
            /* First and open (2026-10-07): the page's job is this week's rules, and
               the pause and restart lines are what a reader acts on (§XII never
               collapses them). From 2026-10-06 the page opened on an empty
               decision form instead, with this table closed three steps down —
               on a phone the form was all a reader saw after the intro. This is
               the AreaTable the brief prints, read from the same rows, not a
               second build of it. */
            defaultOpen: true,
            label: "Areas",
            title: planQuestions.areas.question,
            description: planQuestions.areas.answer,
            hashAliases: ["ops-monthly-action-summary-panel"],
            // The step header directly above already states this label, title, and description.
            children: h(ReportSection, {
              variant: "split",
              hideHeader: true,
              id: "ops-monthly-action-summary-panel",
              title: planQuestions.areas.question,
              children: h(Fragment, null,
              /* The table only. This step drew the score rails and an Action now /
                 Pause if / Conditions change if list above it, both already on the
                 brief one click away; the table is what the rules and tests on this
                 page refer to, so it is what the page keeps. */
              h("section", { className: "space-y-4" },
                /* One row per area, in the order every surface uses, with the one line that can
                   change it, beside today's score. It drew both sides until 2026-12-22, for the
                   reader who sets rules of their own; "Want your own numbers?" below lists
                   every pause and restart line beside the form that changes them, so the page
                   printed all ten twice and a held area still said what would pause it. */
                h(AreaTable, { rows: areaRows, caption: "This week's rule for each decision area" }),
                /* The small charts' domain, once for the five (§XV). */
                h("p", { className: "text-xs leading-5 text-slate-400", "data-rule-map-key": "" },
                  "On each chart, risk appetite runs 0–100 across and funding pressure 0–100 down. Up and right is easier. Hatched red means pause, grey means restart, and the dot is this week.",
                ),
                h("p", { className: "text-xs leading-5 text-slate-400" },
                  snapshot.homeBriefModel.revisitDecisions
                    ? "Before adding fixed costs or growing scope, look again at what you approved last week."
                    : `Nothing to revisit. Keep your current plan unless funding pressure crosses ${assessment.thresholds.tightnessRegime}.`,
                ),
                /* Under the table: how these lines would have held each area, month by month.
                   Folded on arrival so the page opens on the rules, not a twelve-month
                   matrix; `?area-history=1` opens it from a shared link. */
                areaStateMonths.length > 0
                  ? h(UrlDetails, {
                      queryKey: "area-history",
                      initialOpen: isDisclosureOpenInParams(resolvedSearchParams, "area-history"),
                      className: "weather-auto-chevron group",
                      summaryClassName: "flex min-h-11 cursor-pointer list-none items-center gap-2 text-fluid-sm font-semibold text-sky-200 hover:text-slate-100",
                      summary: "What these rules would have paused, month by month",
                      children: h(AreaStateHistory, { months: areaStateMonths }),
                    })
                  : null,
              ),
              // The monthly call has one owner: the Monthly tab on the brief. A
              // second copy here, with its provenance and raw text, was method
              // exposition on the page that is supposed to turn the call into a plan.
              h("p", { className: "text-xs leading-5 text-slate-400" },
                "Planning by the month? ",
                h("a", { href: "/?cadence=monthly", className: "font-medium text-sky-300 underline decoration-slate-600 underline-offset-4 hover:text-sky-200" }, "Open the monthly guidance"),
                ".",
              ),
              ),
            }),
          },
          {
            id: "ops-playbook",
            // Open on arrival: these are the per-area guardrails a reader has to
            // read before committing, and this page owns them. Behind a click
            // they were effectively unreachable, which is why the weekly brief
            // still carries its own copy.
            defaultOpen: true,
            label: "Rules",
            title: planQuestions.playbook.question,
            description: planQuestions.playbook.answer,
            hashAliases: ["ops-playbook-panel"],
            // The step header above states this, and PlaybookPanel carries its own header below.
            children: h(ReportSection, { variant: "split",
              hideHeader: true,
              id: "ops-playbook-panel",
              title: planQuestions.playbook.question,
              children: h(Fragment, null,
              /* The per-area rows are the weekly plan step's AreaTable now — the
                 consequence tier, in the one order every surface uses. What is
                 left here is what to read before committing. */
              h(RulesBeforeCommit, {
                playbook,
                stopItems,
                startItems,
                fenceItems,
                showAll: showAllActionLanes,
              }),
              ),
            }),
          },
          {
            id: "ops-decision-shield",
            // Open, after the rules it checks against, as one field.
            defaultOpen: true,
            label: "Check",
            title: planQuestions.test.question,
            description: planQuestions.test.answer,
            hashAliases: ["ops-decision-shield-panel"],
            children: h(ReportSection, { variant: "split",
              hideHeader: true,
              id: "ops-decision-shield-panel",
              title: planQuestions.test.question,
              children: h(AskDecision, {
                place: "plan",
                assessment,
                areas: askedAreas,
                decisions: askedAreas.map(({ area }) => {
                  const page = findLeadAnswerForArea(area);
                  return { area, answer: page ? { href: `/answers/${page.slug}`, title: page.title } : null };
                }),
                recordDate: historicalSelection ? undefined : treasury.record_date,
                linked,
              }),
            }),
          },
          /* The use the record fits: lines agreed once, and an email the day one is
             crossed. Live weeks only — lines started from a past month's rules
             would watch a reading nobody is planning against. */
          ...(historicalSelection || planLineDefaults.length === 0
            ? []
            : [{
              id: "ops-plan-lines",
              label: "Your rules",
              title: planQuestions.ownRules.question,
              description: planQuestions.ownRules.answer,
              preview: planLinesPreview,
              children: h(PlanLinesForm, {
                defaults: planLineDefaults,
                watch: parsePlanLinesWatch(resolvedSearchParams),
                /* Each area's numbers beside the rules table's chart of them, against this week's reading. */
                reading: { scores: weekScores, changeLines },
              }),
            }]),
          {
            id: "ops-finance-strategy",
            label: "Finance",
            title: planQuestions.finance.question,
            // The runway target, the stance's headline; the panel draws the rest.
            description: planQuestions.finance.answer,
            hashAliases: ["ops-finance-strategy-panel"],
            // The step header above states this; FinanceStrategyPanel has no header of its own.
            children: h(ReportSection, { variant: "split",
              hideHeader: true,
              id: "ops-finance-strategy-panel",
              title: planQuestions.finance.question,
              children: h(Fragment, null,
              h(FinanceStrategyPanel, { regime: assessment.regime }),
              // The planner has one owner, /operate/financial. The same 520-line
              // panel was mounted here as well, so two routes carried one form
              // and the URL a reader shared depended on which they had open.
              h("p", { className: "text-xs leading-5 text-slate-400" },
                "Enter your runway, burn and revenue in ",
                h("a", { href: "/operate/financial", className: "font-medium text-sky-300 underline decoration-slate-600 underline-offset-4 hover:text-sky-200" }, "the runway planner"),
                " to see this week's plan with your own figures.",
              ),
              ),
            }),
          },
        ],
      }),
      /* Unboxed, like the steps above it, and set apart by the same rule
         (2026-10-09). It was a bordered card with a "Risk checks" label over a
         heading that says what the section holds, and each warning was a box of
         its own with an amber edge inside it: the heading already says they are
         warnings. Only in a week that has one (2026-10-27): a quiet week drew a
         heading, "No warning this week" and a button, a section announcing that
         it had nothing in it. */
      failureModes.length > 0
        ? h("section", { id: "ops-failure-patterns", className: "space-y-3 border-t border-[color:var(--border-default)] pt-8", "aria-labelledby": "ops-failure-patterns-title" },
          h("div", { className: "space-y-1" },
            h("h2", { id: "ops-failure-patterns-title", className: "text-[1.375rem] leading-tight font-semibold tracking-[-0.02em] text-slate-100 sm:text-2xl" }, "Warnings before you approve"),
            h("p", { className: "text-sm text-slate-300" }, "Things the plan assumes, and how to check each one."),
          ),
          h("ul", { className: failureModes.length > 1 ? "weather-grid gap-x-8 gap-y-4 [--col-min:20rem] [--grid-max:2]" : "max-w-[60ch] space-y-4" },
            failureModes.map((warning) => h("li", { key: warning.id },
              h("p", { className: "text-sm font-semibold text-slate-100" }, warning.warning),
              h("p", { className: "mt-1 text-sm text-slate-300" }, warning.mitigationCheck),
            )),
          ),
          h("div", { className: "flex flex-wrap gap-2" },
            h(Link, { href: "#ops-playbook", className: "weather-button inline-flex min-h-[44px] items-center justify-center px-4 py-2 text-xs font-semibold" }, "Recheck what to stop and start"),
            h(Link, { href: "/signals#revisit-call", className: "weather-pill inline-flex min-h-[44px] items-center px-3 py-2 text-xs font-semibold text-slate-100" }, DECISION_CONTRACT_LABELS.watch.flipWatch),
          ),
        )
        : null,
    ),
  };
}
