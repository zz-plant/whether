import type { ReactElement } from "react";
import Link from "next/link";
import { ActionLink } from "../../components/ui/actionLink";
import { Fold } from "../../components/ui/fold";
import { isDisclosureOpenInParams } from "../../components/ui/disclosureUrlState";
import { StartupRaises } from "../../components/startupRaises";
import { ReportSection } from "../../components/reportSection";
import { COMPOSITION_HISTORY_QUERY_KEY, FormulaReference } from "../../trust/formulaReference";
import { SourceBoard } from "../../trust/sourceBoard";
import { DistanceHeldChoice } from "../../trust/distanceHeldChoice";
import { RunHistorySection } from "../../trust/runHistorySection";
import { ReaderReturnsSection } from "../../trust/readerReturnsSection";
import { DECISION_CONTRACT_LABELS, PRIMARY_AUDIENCE_SUMMARY } from "../../../lib/report/wording/reportCopy";
import { buildCalibrationChoice, buildCalibrationChoiceHref, CALIBRATION_DISTANCE_PARAM } from "../../../lib/report/scores/confidenceCalibration";
import { describeBaseRateMonth } from "../../../lib/report/signals/evidenceReaderModel";
import { buildScoreCompositionHistory } from "../../../lib/report/scores/scoreCompositionHistory";
import { RATE_PARAM, parseRateParam } from "../../../lib/report/scores/fedSteps";
import { latestPublishedBrief } from "../../../lib/report/brief/publishedBriefs";
import { STARTUP_RAISES_QUESTION } from "../../../lib/report/signals/startupRaises";
import { buildCounterevidenceView } from "../../../lib/report/signals/counterevidenceSummary";
import type { SignalsPageModel, SignalsPageSearchParams } from "../evidencePageModel";

/**
 * What "Can I trust this?" held, on the page that says why the guidance reads as it does
 * (2026-12-23): how the scores are worked out, whether the data is current and what would make
 * the guidance wrong. It was a page of its own that explained the same two scores from the other
 * end, so a reader checking one number went back and forth between them.
 *
 * Every section keeps its id, and /trust redirects here with whatever section its link named. An
 * array, not a component, for the reason `signalsEvidenceSections` gives.
 */
export const guidanceCheckSections = ({
  model,
  searchParams,
}: {
  model: SignalsPageModel;
  searchParams?: SignalsPageSearchParams;
}): ReactElement[] => {
  const { checks, historicalSelection } = model;
  const scores = (
    <FormulaReference
      key="formula-reference"
      question={model.questions.scores}
      scoringBasis={model.scoringBasis}
      composition={model.composition}
      rateDial={model.rateDial ? { ...model.rateDial, initialRate: parseRateParam(searchParams?.[RATE_PARAM]) } : null}
      compositionHistory={buildScoreCompositionHistory()}
      compositionOpen={isDisclosureOpenInParams(searchParams, "composition") || typeof searchParams?.[RATE_PARAM] === "string"}
      methodOpen={isDisclosureOpenInParams(searchParams, "derivation") || isDisclosureOpenInParams(searchParams, COMPOSITION_HISTORY_QUERY_KEY)}
    />
  );
  /* A past month is the month's scores. Whether today's feeds are current says nothing about it. */
  if (historicalSelection) return [scores];

  const distance = model.trustStrip.savedCopy ? undefined : model.trustStrip.margin?.points;
  const counterevidence = buildCounterevidenceView({
    assessment: model.assessment,
    recordDate: model.treasury.record_date,
    frozenPacket: latestPublishedBrief?.counterevidence,
  });
  return [
    scores,
    /* The scores are rates and markets. This is what companies raised in them. */
    ...(model.startupRaises
      ? [
          <ReportSection key="startup-raises" id="startup-raises" title={STARTUP_RAISES_QUESTION} description={model.startupRaises.answer}>
            <StartupRaises view={model.startupRaises} showAnswer={false} />
          </ReportSection>,
        ]
      : []),
    <SourceBoard
      key="source-board"
      question={model.questions.sources}
      rows={checks.sourceBoardRows}
      treasurySourceUrl={model.treasuryProvenance.sourceUrl}
      macroSourceUrl={checks.macroSourceUrl}
    />,
    <ReportSection key="revisit-call" id="revisit-call" title="What would make this guidance wrong?">
      {checks.warnings.length === 0 ? (
        <p className="text-sm text-slate-300">No warnings right now. The pause lines still apply.</p>
      ) : (
        <ul className="space-y-4 text-sm text-slate-200" data-trust-warnings>
          {checks.warnings.map((warning) => (
            <li key={warning.id}>
              <p className="font-semibold text-slate-100">{warning.warning}</p>
              <p className="mt-1 text-slate-300">{warning.mitigationCheck}</p>
            </li>
          ))}
        </ul>
      )}
      <div id="counterevidence" className="space-y-3" data-counterevidence>
        <h3 className="text-sm font-semibold text-slate-100">Evidence against it</h3>
        {counterevidence.signals.length === 0 ? (
          <p className="text-sm text-slate-300">
            Every live input still lines up with this week&rsquo;s guidance, and no source-backed challenge overturns it.
          </p>
        ) : (
          <ul className="space-y-3 text-sm text-slate-200">
            {counterevidence.signals.map((signal) => (
              <li key={signal.id}>
                <p className="font-medium text-slate-100">{signal.claim}</p>
                <p className="mt-1 text-xs text-slate-400">
                  Source ({signal.observedAt}):{" "}
                  {signal.sourceUrl ? (
                    <a
                      href={signal.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="weather-hit weather-focus-ring break-all underline hover:text-slate-100"
                    >
                      {signal.sourceLabel}
                    </a>
                  ) : (
                    signal.sourceLabel
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-slate-400">{DECISION_CONTRACT_LABELS.watch.postureFlips}: {counterevidence.reconsiderationLine}</p>
      </div>
      <div id="confidence-limits" className="space-y-3">
        <DistanceHeldChoice
          groups={buildCalibrationChoice({ distance, requested: searchParams?.[CALIBRATION_DISTANCE_PARAM] })}
          marksFor={(group) => group.entries.map(describeBaseRateMonth)}
          hrefFor={(group) => buildCalibrationChoiceHref({ path: "/signals", params: searchParams, group })}
        />
        <p className="text-sm text-slate-300">
          <ActionLink href="/history#confidence-record" variant="inline">
            When it&rsquo;s close, do conditions change? Every month since 1990
          </ActionLink>
        </p>
      </div>
    </ReportSection>,
  ];
};

/** The page's foot: the method link, the jobs that keep the data current, and what this is not. */
export const GuidancePageFoot = ({ model, searchParams }: { model: SignalsPageModel; searchParams?: SignalsPageSearchParams }) => {
  const { runHistory, runOutcomes, readerReturns } = model.checks;
  return (
    <footer className="space-y-6" aria-labelledby="about-this-page-heading">
      <h2 id="about-this-page-heading" className="sr-only">About this page</h2>
      {/* The page's one next step (2026-12-23): it explains the guidance, and the plan acts on it. */}
      <div className="space-y-3" data-next-step>
        <p className="max-w-prose text-base text-slate-200">See what to stop, start and keep small this week.</p>
        <ActionLink href="/operate" variant="primary">Build this week&rsquo;s plan &rarr;</ActionLink>
      </div>
      <p className="text-sm text-slate-300">
        <Link href="/about#method" className="font-semibold text-sky-200 underline decoration-slate-600 underline-offset-4 hover:text-slate-100">
          How to use the pause and restart lines
        </Link>
        , with a worked example and a blank form.
      </p>
      {model.checks.showsRuns ? (
        <Fold tone="section" summary="When the data jobs last ran" open={isDisclosureOpenInParams(searchParams, "runs") || undefined} data-run-fold>
          <div className="mt-4 space-y-8">
            <RunHistorySection runHistory={runHistory} runOutcomes={runOutcomes} />
            {readerReturns ? <ReaderReturnsSection line={readerReturns.line} pathsLine={readerReturns.pathsLine} generatedAt={readerReturns.generatedAt} /> : null}
          </div>
        </Fold>
      ) : null}
      <p id="trust-snapshot" className="text-xs leading-5 text-slate-400">
        {PRIMARY_AUDIENCE_SUMMARY} Check the sources and your own numbers before you do anything you can&apos;t undo.
      </p>
    </footer>
  );
};
