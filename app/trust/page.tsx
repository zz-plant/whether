import type { Metadata } from "next";
import { ActionLink } from "../components/ui/actionLink";
import Link from "next/link";
import { buildPageMetadata } from "../../lib/seo";
import { UrlDetails } from "../components/ui/urlDetails";
import { isDisclosureOpenInParams } from "../components/ui/disclosureUrlState";
import { latestPublishedBrief } from "../../lib/report/publishedBriefs";
import { buildCounterevidenceView } from "../../lib/report/counterevidenceSummary";
import { ReportShell } from "../components/reportShell";
import { PRIMARY_AUDIENCE_SUMMARY } from "../../lib/report/reportCopy";
import { ReportSection } from "../components/reportSection";
import { COMPOSITION_HISTORY_QUERY_KEY, FormulaReference } from "./formulaReference";
import { buildScoreCompositionHistory } from "../../lib/report/scoreCompositionHistory";
import { RunHistorySection } from "./runHistorySection";
import { SourceBoard } from "./sourceBoard";
import { ReaderReturnsSection } from "./readerReturnsSection";
import { buildTrustPageModel } from "./trustPageModel";
import { RATE_PARAM, parseRateParam } from "../../lib/report/fedSteps";
import {
  CALIBRATION_DISTANCE_PARAM,
  buildCalibrationChoice,
  buildCalibrationChoiceHref,
  type CalibrationChoiceGroup,
} from "../../lib/report/confidenceCalibration";
import { describeBaseRateMonth } from "../../lib/report/evidenceReaderModel";
import { DistanceHeldChoice } from "./distanceHeldChoice";
import { InstrumentQuestion } from "../signals/components/instrumentQuestion";
import { TRUST_PAGE_QUESTION, trustPageDescription } from "./trustQuestions";

export const revalidate = 900;

export const metadata: Metadata = buildPageMetadata({
  title: TRUST_PAGE_QUESTION,
  description: trustPageDescription,
  path: "/trust",
  imageAlt: "Whether trust hub",
  imageParams: { template: "method", eyebrow: "Trust" },
});

export default async function MethodPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | undefined>>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const {
    reportData,
    scoreComposition,
    rateDial,
    isFallback,
    sourceBoardRows,
    warnings,
    revisitBullets,
    runHistory,
    runOutcomes,
    readerReturns,
    reportShellModel,
    trustStrip,
    questions,
    limitsFolded,
  } = await buildTrustPageModel();

  /* The limits fold on a healthy week (below), under the `sources` key: `limitsFolded`, from
     the model, which marks up the fold's question only when the page prints it. */
  /* How often conditions held at each distance: this week's group, the one the strip
     quotes, unless the URL picks another. Each option is a link to its URL, keeping the
     rest of the query; the default group's link drops the key, and on a folded week every
     link keeps the fold open, so a shared link shows what the sender saw. A saved copy is
     not this week's reading, so it marks no group as this week's, as the strip drops its
     count then. The canonical URL is `/trust` whatever the query (`buildPageMetadata`). */
  const distance = trustStrip.savedCopy ? undefined : trustStrip.margin?.points;
  const requestedDistance = resolvedSearchParams?.[CALIBRATION_DISTANCE_PARAM];
  const distanceGroups = buildCalibrationChoice({ distance, requested: requestedDistance });
  const distanceHref = (group: CalibrationChoiceGroup) =>
    buildCalibrationChoiceHref({
      path: "/trust",
      params: resolvedSearchParams,
      group,
      extra: limitsFolded ? { sources: "1" } : {},
    });

  /* What is folded on a healthy week: the limits, the confidence record and the
     warnings. The source board used to lead this group; it is open under the
     derivation now (`SourceBoard`), because it is the evidence the strip's
     "Sources" verdict was judged from. The citation and the meeting snippet
     that bracketed it moved to /share on 2026-10-08, which the header and the footer
     link (the page's own "Share or embed this →" line went on 2026-11-11); the snippet
     was folded into the agenda there on 2026-11-03. */
  const secondaryContent = (
    <>
      <ReportSection
        id="confidence-limits"
        title="How close conditions are to changing"
      >
        {/* One place for the change lines (2026-11-25). A "What to watch" column here
            restated three of them — where conditions change, the lead area's pause line
            and its restart line — beside the brief's "What would change our mind?",
            which carries all five areas' lines and what a rate cut would do to them. This
            section keeps what only it holds: how often a reading this close has held. */}
        <div className="space-y-3 text-sm text-slate-200">
          <p>
            Each area&rsquo;s pause and restart lines, and how far a rate cut would move them, are on the brief:{" "}
            <ActionLink href="/#what-would-change" variant="inline">
              What would change our mind?
            </ActionLink>
          </p>
          <p>If a warning below is active, check the source dates before going ahead.</p>
        </div>
        <div className="mt-6">
          <DistanceHeldChoice
            groups={distanceGroups}
            marksFor={(group) => group.entries.map(describeBaseRateMonth)}
            hrefFor={distanceHref}
          />
        </div>
        {/* The study moved to /calibration — it is original research and deserved
            an address, and two indexable URLs carrying it would compete. One line
            here, under the room it grades (2026-11-11): it was a section of its own,
            a heading and a sentence over one link. */}
        <p className="mt-6 text-sm text-slate-300">
          How often conditions held at each room before a change, across the whole archive:{" "}
          <ActionLink href="/history#confidence-record" variant="inline">
            read the calibration study
          </ActionLink>
          .
        </p>
      </ReportSection>

      <ReportSection id="revisit-call" title="What would make this guidance wrong?">
        <div className="weather-switch gap-x-8 gap-y-6 [--col-min:18rem]">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-100">Active warnings</h3>
            {warnings.length === 0 ? (
              <p className="text-sm text-slate-300">No warning is active. Act on the guidance; the pause line still applies.</p>
            ) : (
              <ul className="space-y-4 text-sm text-slate-200">
                {warnings.map((warning) => (
                  <li key={warning.id}>
                    <p className="font-semibold text-slate-100">{warning.warning}</p>
                    <p className="mt-1 text-slate-300">{warning.mitigationCheck}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-100">Revisit checklist</h3>
            <ul className="space-y-4 text-sm text-slate-200">
              {revisitBullets.map((item) => (
                <li key={item.label}>
                  <p className="font-semibold text-slate-100">{item.label}</p>
                  {item.detail ? <p className="mt-1">{item.detail}</p> : null}
                  <Link href={item.href} className="inline-flex min-h-[44px] items-center text-sm font-medium text-sky-300 underline decoration-slate-600 underline-offset-4 hover:text-slate-100">{item.linkLabel} →</Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </ReportSection>

    </>
  );

  return (
    <ReportShell model={reportShellModel}>
      {/* System status: the trust strip, which the shell draws in the intro
          directly above this section (record date, sources, confidence, could
          the call change), and the caveat that goes with it. This was a
          five-cell "System status" card — data, freshness, sources,
          confidence, warnings — and before that five stacked cards; the facts
          beyond the strip are below: the warnings under "What would make this
          recommendation wrong?", the flip condition under "Confidence and
          reliability limits". The id stays: the rail, the search command and
          three in-page links point at #trust-snapshot as "System status". */}


      <SourceBoard
        question={questions.sources}
        rows={sourceBoardRows}
        treasurySourceUrl={reportData.treasuryProvenance.sourceUrl}
        macroSourceUrl={reportData.macroProvenance.sourceUrl}
      />

      {(() => {
        const counterevidence = buildCounterevidenceView({
          assessment: reportData.assessment,
          recordDate: reportData.treasury.record_date,
          frozenPacket: latestPublishedBrief?.counterevidence,
        });
        return (
          <section
            id="counterevidence"
            data-page-section="trust-counterevidence"
            aria-labelledby="trust-counterevidence-heading"
            className="border-t border-[var(--border-subtle)] py-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="trust-counterevidence-heading" className="text-base font-semibold text-slate-100">
                What could weaken this call
              </h2>
              <span className="text-xs font-mono text-slate-400">
                {counterevidence.signals.length} live counter-signal{counterevidence.signals.length === 1 ? "" : "s"}
                {counterevidence.hasClefReview ? " · Clef reviewed" : " · Engine structural check"}
              </span>
            </div>
            {counterevidence.signals.length === 0 ? (
              <p className="mt-2 text-sm text-slate-300">
                Every live input currently aligns with the {counterevidence.conditionsLabel} reading ({counterevidence.recordDate}); no active counter-signals contradict the standing call.
              </p>
            ) : (
              <ul className="mt-3 space-y-3 text-sm text-slate-200">
                {counterevidence.signals.map((signal) => (
                  <li key={signal.id} className="rounded-md border border-[var(--border-subtle)] p-3">
                    <p className="font-medium text-slate-100">{signal.claim}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Source ({signal.observedAt}):{" "}
                      {signal.sourceUrl ? (
                        <a
                          href={signal.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:text-slate-100"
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
            <p className="mt-3 text-xs text-slate-400">
              Reconsideration line: {counterevidence.reconsiderationLine}
            </p>
          </section>
        );
      })()}

      <FormulaReference
        question={questions.scores}
        scoringBasis={reportData.scoringBasis}
        composition={scoreComposition}
        rateDial={rateDial ? { ...rateDial, initialRate: parseRateParam(resolvedSearchParams?.[RATE_PARAM]) } : null}
        compositionFolded={!isFallback && warnings.length === 0}
        compositionOpen={isDisclosureOpenInParams(resolvedSearchParams, "composition")}
        plainLanguageFolded={!isFallback && warnings.length === 0}
        plainLanguageOpen={isDisclosureOpenInParams(resolvedSearchParams, "derivation")}
        compositionHistory={buildScoreCompositionHistory()}
        compositionHistoryOpen={isDisclosureOpenInParams(resolvedSearchParams, COMPOSITION_HISTORY_QUERY_KEY)}
      />

      {/* The query key stays "sources": a link someone already shared with
          `?sources=1` still opens this panel, though the board itself is
          above it now. The summary names what is behind it (§XII). */}
      {limitsFolded ? (
        <UrlDetails
          queryKey="sources"
          /* A picked distance is inside the fold, so a link that names one opens it. */
          initialOpen={
            isDisclosureOpenInParams(resolvedSearchParams, "sources") || typeof requestedDistance === "string"
          }
          /* A row with the site's own chevron between the page's section rules, like the two
             disclosures above it (2026-11-10). It was the page's one filled, bordered box on
             the card radius with a framed chevron key, which read as a control panel. */
          className="weather-auto-chevron group py-2"
          summaryClassName="flex min-h-11 cursor-pointer list-none items-center gap-2 text-base font-semibold text-slate-100 select-none"
          /* The question the fold answers and this week's answer, as the closed instruments on
             /signals carry theirs (2026-11-25): it read "Limits and the lines that change the
             guidance", a list of what was inside. */
          summary={<InstrumentQuestion question={questions.limits.question} answer={questions.limits.answer} />}
        >
          <div className="mt-6 space-y-8">
            {secondaryContent}
          </div>
        </UrlDetails>
      ) : (
        /* The same spacing as inside the fold: three sections in one row had
           none between them, which the cards around their contents used to
           hide (2026-10-09). */
        <div className="space-y-10">{secondaryContent}</div>
      )}

      {/* The page's foot as one sheet (2026-12-02): the method link, the two
          telemetry panels and the owner's system-status note each took a
          separate elevated row, so the last screen was three thin cards holding
          one line apiece. They are one closing section now; the anchors the rail
          and the search use are unchanged inside it. */}
      <footer className="space-y-8" aria-labelledby="trust-footer-heading">
        <h2 id="trust-footer-heading" className="sr-only">About this page</h2>
        {/* The method moved to /about (2026-10-09): it is the product's thesis, and as
            the last section of the page a reader opens to check this week's reading
            it read as an appendix. One line points to it. */}
        <p className="text-sm text-slate-300">
          {/* The link is what it opens, not "About explains how…", a sentence about another page. */}
          <Link href="/about#method" className="font-semibold text-sky-200 underline decoration-slate-600 underline-offset-4 hover:text-slate-100">
            How to use the pause and restart lines
          </Link>
          , with a worked example and a blank form.
        </p>
        <RunHistorySection runHistory={runHistory} runOutcomes={runOutcomes} />

        {readerReturns ? (
          <ReaderReturnsSection
            line={readerReturns.line}
            pathsLine={readerReturns.pathsLine}
            generatedAt={readerReturns.generatedAt}
          />
        ) : null}

        {/* Last, not first: this is the owner's cron-health panel, and it led a
            page a reader opens to check this week's reading. The anchor and the
            sr-only heading stay, so the rail and the search still land here. */}
        <section
          id="trust-snapshot"
          data-page-section="trust-snapshot"
          tabIndex={-1}
          aria-labelledby="section-trust-snapshot-heading"
          className="space-y-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
        >
          <h2 id="section-trust-snapshot-heading" className="sr-only">System status</h2>
          <p className="text-xs leading-5 text-slate-400">
            {/* PRIMARY_AUDIENCE_SUMMARY already opens with the "not an authority" sentence — don't restate it here. */}
            {PRIMARY_AUDIENCE_SUMMARY} Check the sources and add your own numbers before acting on anything you can't undo.
          </p>
        </section>
      </footer>

    </ReportShell>
  );
}
