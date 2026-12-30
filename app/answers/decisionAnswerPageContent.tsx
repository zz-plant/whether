import Link from "next/link";
import { notFound } from "next/navigation";
import { dateDirectionLabel, weeklyHeadline } from "../../lib/report/data/reportEvidence";
import { decisionAreaCorporateTransmission, decisionAreaLabel, describeRuleChange } from "../../lib/report/decisions/boundedDecisionRules";
import {
  answerPages,
  getDecisionPageContentMeasurement,
} from "./decisionPages";
import { findPublishedDecisionPage } from "../../lib/answers/answerContentStore";
import { buildSeoDecisionPayload } from "../../lib/report/signals/seoDecisionPayload";
import { selectRelatedAnswers } from "../../lib/seo/relatedAnswers";
import { indexableSignalsClusters, signalScenarioTitle } from "../signals/clusterRoutes";
import { buildAnswerFaqStructuredData } from "../../lib/seo/pageStructuredData";
import { buildAnswerSectionHeadings } from "../../lib/seo/answerSectionHeadings";
import { isIndexableAnswerSlug } from "../../lib/seo/indexationPolicy";
import { loadWeeklyBriefSnapshot } from "../../lib/report/brief/weeklyBriefSnapshot";
import { SecondaryPageSection } from "../components/secondaryPageShell";
import { Breadcrumbs } from "../components/ui/breadcrumbs";
import { buildGroupBreadcrumbs, toVisibleBreadcrumbs } from "../../lib/navigation/breadcrumbs";
import { ActionLink } from "../components/ui/actionLink";
import { ROLES } from "../../lib/report/company/companyRoles";
import { ScoreLadder } from "../components/ui/scoreLadder";
import { AreaTable } from "../components/ui/areaTable";
import { buildHomeAreaRows } from "../../lib/report/home/homeSectionModel";
import { resolveLineState } from "../../lib/report/decisions/operatingCalls";
import { DecisionHero } from "../components/DecisionHero";
import { buildTrustStripProps } from "../../lib/report/signals/evidenceReaderModel";
import { buildDegradedSourceRows } from "../../lib/report/data/sourceHealth";
import { formatDecisionReversal, formatDecisionThreshold, formatMarginStamp, publicDecisionLabels } from "../../lib/report/wording/reportFormatting";
import { DECISION_CONTRACT_LABELS } from "../../lib/report/wording/reportCopy";
import { buildFlipThreshold, buildWeekCallChangesIf } from "../../lib/report/data/reportEvidence";
import { describeHoldLimit } from "../../lib/report/company/raiseDate";
import { formatThresholdNumber } from "../../lib/formatters";
import { buildDecisionAnswerContextSummary } from "./decisionAnswerCopy";
import {
  DATA_CURRENCY_ACTION,
  DATA_CURRENCY_ACTION_HREF,
  buildDataCurrencyNotice,
} from "../../lib/report/signals/dataCurrencyNotice";
import { ContentMeasurementTracker } from "../components/contentMeasurementTracker";
import { PlainEnglishScoreNote, SignalScaleNote } from "../components/ui/plainLanguage";
import { signalPlainEnglish, type CompositeSignalKey } from "../../lib/report/wording/signalTranslations";
import { ReportCta } from "../components/reportCta";
import { SubscribeForm } from "../components/SubscribeForm";
import { planLinesFromRules } from "../../lib/alert/planLines";
import { JsonLdScript } from "../components/jsonLdScript";
import { ContentPageShell } from "../components/ui/contentPageShell";
import { isSavedCopy } from "../../lib/report/data/provenanceStatus";
import { buildAnswerObject } from "../../lib/answers/answerObject";
import { buildAnswerReading } from "../../lib/answers/answerReading";
import { StartupRaises } from "../components/startupRaises";
import { readStoredRaises } from "../../lib/marketData/startupRaisesStore";
import { STARTUP_RAISES_QUESTION, buildStartupRaisesView } from "../../lib/report/signals/startupRaises";
import { getTimeMachineRegimeSeries } from "../../lib/timeMachine/timeMachineCache";

/** The one answer about whether to raise at all, so the one that says what others are raising (2026-12-30). */
const RAISES_ANSWER_SLUG = "should-startups-raise-capital-now";

export async function DecisionAnswerPageContent({
  slug,
  route,
}: {
  slug: string;
  route: string;
}) {
  const page = await findPublishedDecisionPage(slug);
  if (!page) notFound();

  const [{ reportData, degraded, snapshot }, storedRaises] = await Promise.all([
    loadWeeklyBriefSnapshot(undefined, { route }),
    page.slug === RAISES_ANSWER_SLUG ? readStoredRaises() : null,
  ]);
  const startupRaises = buildStartupRaisesView(storedRaises);
  const { assessment, recordDateLabel, reportDynamics, fetchedAtLabel } = reportData;
  const { homeBriefModel, displayRegime, callCitation } = snapshot;
  const mappedRules = homeBriefModel.decisionRules.filter((rule) => page.mappedDecisionAreas.includes(rule.area));
  /* The page's own block from the week's data, where it names one (`liveSection`). */
  const reading = buildAnswerReading({
    kind: page.liveSection,
    assessment,
    recordDateLabel,
    series: page.liveSection === "conditions-run" ? getTimeMachineRegimeSeries(Number.MAX_SAFE_INTEGER) : [],
    startupVariantPolicy: homeBriefModel.startupVariantPolicy,
  });
  /* One answer object: the page renders it and `get_answer` returns it. */
  const answer = buildAnswerObject({
    page,
    recordDateLabel,
    regime: assessment.regime,
    scores: assessment.scores,
    mappedRules,
    reading,
  });
  const ruleStanding = buildHomeAreaRows({
    decisionRules: mappedRules,
    movement: null,
    scores: { tightness: assessment.scores.tightness, riskAppetite: assessment.scores.riskAppetite },
  });
  const payload = buildSeoDecisionPayload({
    assessment,
    mappedRules,
    mappedDecisionAreas: page.mappedDecisionAreas,
    fallbackCurrentCall: answer.shortAnswer,
    fallbackImmediateAction: answer.directAnswer,
    reportEvidenceItems: reportData.reportEvidenceItems,
    freshnessLabel: fetchedAtLabel,
    recordDateLabel,
    confidenceLabel: homeBriefModel.confidenceLabel,
    transitionWatch: homeBriefModel.transitionWatch,
    isFallbackSnapshot: degraded,
    provenanceStatusLabel: reportData.treasuryProvenance?.statusLabel,
    fetchedAtIso: reportData.treasury.fetched_at,
    recordDateIso: reportData.treasury.record_date,
    pageKey: `/answers/${page.slug}`,
    provenanceLinks: [reportData.treasury.source, reportData.macroSeries[0]?.sourceUrl].filter((link): link is string => Boolean(link)),
  });
  /* The question's own answer leads the card, and the week's headline action, from the source
     the homepage h1 reads, closes its lines (2026-12-22). It led the card until then, so a
     reader who asked "Should startups raise capital now?" met "Only say yes to things that
     bring in cash" in the largest type and "Not this week" six lines down. */
  const headline = weeklyHeadline(snapshot.weeklyCall);
  const { leadArea, leadAnswer } = answer;
  /* A held week, or a read that failed, has no standing to answer from: its card keeps the hold's own call.
     The reader's cash still answers when to raise (2026-12-29), so those pages lead with it every week. */
  const standingKnown = !degraded && !snapshot.weeklyCall.policyOverrideActive;
  const leadsWithAnswer = Boolean(answer.verdict) && (standingKnown || Boolean(answer.cash));
  const leadRoles = leadArea ? ROLES.filter((role) => role.areas.includes(leadArea)) : [];
  /* This week's answer first, then the page's rule for any week (2026-11-25): the card under
     the question, the copied brief and the FAQ markup all lead with it. The object builds it
     (`buildAnswerLead`), so `get_answer` opens on the same sentence. */
  const leadTransmission = leadArea ? decisionAreaCorporateTransmission[leadArea] : undefined;
  const areaDoNowLabel = leadArea
    ? `${decisionAreaLabel(leadArea)} · ${DECISION_CONTRACT_LABELS.action.doNow}`
    : DECISION_CONTRACT_LABELS.action.doNow;
  /* The one line that can change the lead area today, beside today's score (2026-12-22). The card
     printed both sides, so an area already on hold led with a pause line already crossed and
     left the reader to find which of four numbers still mattered. The rules table and the
     copied brief keep the whole rule. */
  const verdictRule = mappedRules.find((rule) => rule.area === (answer.verdictArea ?? leadArea));
  const verdictChange = leadsWithAnswer && standingKnown && verdictRule ? describeRuleChange(verdictRule, assessment.scores) : null;
  /* What the sign-up under the answer watches (2026-12-23): the area the answer is about, on its
     published lines. A held week or a failed read has no standing, so it offers Monday's email. */
  const watchLine = verdictChange && verdictRule ? planLinesFromRules([verdictRule])[0] : undefined;
  const watch = watchLine && verdictChange ? { line: watchLine, onHold: verdictChange.side === "resume" } : undefined;
  const changeLines = verdictChange
    ? [{
        label: verdictChange.side === "resume" ? DECISION_CONTRACT_LABELS.reversal.resumeWhen : DECISION_CONTRACT_LABELS.threshold.pauseIf,
        value: verdictChange.text,
      }]
    : [
        { label: DECISION_CONTRACT_LABELS.threshold.pauseIf, value: formatDecisionThreshold(payload.triggerThreshold) },
        { label: DECISION_CONTRACT_LABELS.reversal.resumeWhen, value: formatDecisionReversal(payload.reversalCondition) },
      ];
  /* When to raise: the reader's date and what the week adds to it, above the week's own lines. On any
     other page that finds fundraising on hold, the one sentence that keeps "on hold" from meaning "wait". */
  const cashLines = answer.cash
    ? [
        {
          label: answer.cash.whenLabel,
          value: <>{answer.cash.when} <ActionLink href="/operate/financial" variant="inline">Change either one in the runway planner</ActionLink></>,
        },
        ...(verdictChange ? [{ label: "If you have more", value: answer.cash.ifYouHaveMore }] : []),
      ]
    : [];
  const holdLimit = !answer.cash && verdictRule && verdictChange ? describeHoldLimit(verdictRule.area, verdictChange.side === "resume") : undefined;
  const weekLines = [
    { label: areaDoNowLabel, value: payload.immediateAction },
    ...changeLines,
    ...(holdLimit ? [{ label: "When to raise", value: holdLimit }] : []),
  ];
  const contextSummary = buildDecisionAnswerContextSummary({
    displayLabel: displayRegime.label,
    canonicalRegime: displayRegime.canonicalRegime,
    reportDynamics,
    revisitDecisions: homeBriefModel.revisitDecisions,
  });
  /*
   * Ranked by shared decision areas, and filtered to pages that are actually
   * indexable — the old rule selected for a *different* category and took the
   * first three, which made every decision page emit the identical three links
   * and could point at pages the allowlist excludes.
   */
  const relatedPages = selectRelatedAnswers(page, answerPages, { isEligible: isIndexableAnswerSlug });
  /* One notice, where a reader sees it first. There used to be two — one keyed on
     `noindex` and one on `degraded` — and between them they said "noindex" twice
     and printed the gate ids once. Whether this page is indexed is not something
     the person reading it can act on; whether the reading is current is. */
  const dataCurrency = buildDataCurrencyNotice(payload.noindexReasons, { recordDateLabel });
  const pagePath = `/answers/${page.slug}` as const;
  const reviewedAt = answer.lastReviewed;
  const measurement = getDecisionPageContentMeasurement(page);
  const copyText = [
    page.title,
    `Short answer: ${leadAnswer}`,
    `For: ${page.audience}`,
    ...(answer.reading ? [`${answer.reading.heading}: ${answer.reading.lines.join(" ")}`] : []),
    `What to check at your company: ${answer.companyInputs.join(" ")}`,
    `Decision note to fill in: ${answer.decisionNote}`,
    `Market guidance as of ${recordDateLabel}`,
    `${publicDecisionLabels.call}: ${headline.composed}`,
    `${areaDoNowLabel}: ${payload.immediateAction}`,
    `${DECISION_CONTRACT_LABELS.threshold.pauseIf}: ${formatDecisionThreshold(payload.triggerThreshold)}`,
    `${DECISION_CONTRACT_LABELS.reversal.resumeWhen}: ${formatDecisionReversal(payload.reversalCondition)}`,
    ...(leadTransmission?.ruleOfThumb ? [`Rule of thumb: ${leadTransmission.ruleOfThumb}`] : []),
    ...(leadTransmission?.startupMath ? [`Startup math: ${leadTransmission.startupMath}`] : []),
    `Citation: ${callCitation}`,
    `Freshness: ${fetchedAtLabel}`,
    ...(dataCurrency ? [`Data status: ${dataCurrency.summary}`] : []),
    `References: ${page.supportingLinks.map((link) => link.href).join(", ")}`,
  ].join("\n");

  /*
   * The FAQPage used to be a bare node: one question, no author, publisher,
   * dates, URL, or link to the site entities. It now carries all of those, and
   * a second question for the thresholds, which the page already answers.
   */
  const faqData = buildAnswerFaqStructuredData({
    slug: page.slug,
    question: page.title,
    /* A rich result is the first thing a stranger reads, and this sentence was
       "Threshold context: risk appetite 42 vs 50, tightness 79 vs 70" — two bare
       comparisons, one of them under the engine's name for a score the rest of
       the site calls funding pressure. */
    answer: `${leadAnswer} Market guidance as of ${recordDateLabel}: ${payload.currentCall} Risk appetite is ${assessment.scores.riskAppetite.toFixed(0)} of 100, and conditions change at ${formatThresholdNumber(assessment.thresholds.riskAppetiteRegime)}. Funding pressure is ${assessment.scores.tightness.toFixed(0)} of 100, and conditions change at ${formatThresholdNumber(assessment.thresholds.tightnessRegime)}.`,
    payload,
    datePublishedIso: reportData.treasury.record_date,
    dateModifiedIso: reportData.treasury.fetched_at,
    areas: page.mappedDecisionAreas,
    audience: page.audience,
    /* The rest of what this page answers, from what it already renders. Each is
       a passage an answer engine can quote and attribute; none of them were in
       the payload a machine reads. */
    additionalQuestions: [
      {
        question: "What should we check about our own company before acting?",
        answer: answer.companyInputs.join(" "),
      },
      {
        question: "What should we do about it this week?",
        answer: payload.immediateAction,
      },
      {
        question: "Who is this answer for?",
        answer: `${page.audience}. It covers ${page.mappedDecisionAreas.map(decisionAreaLabel).join(", ").toLowerCase()}.`,
      },
      {
        question: "How current is the data?",
        answer: `Data as of ${recordDateLabel}, checked ${fetchedAtLabel}. ${formatMarginStamp(homeBriefModel.confidenceLabel)}.`,
      },
      {
        question: "What is this based on?",
        answer: payload.evidence.length > 0
          ? `${payload.evidence.map((item) => item.title).join(", ")}. ${payload.citationMeta}`
          : payload.citationMeta,
      },
      ...(answer.faq ?? []),
    ],
  });

  /*
   * The first eleven pages shipped the same six section headings, so the outline a
   * reader skims said nothing about which answer they were reading. Three are
   * built from this page's heading, decision areas and threshold focus;
   * "Citation" and "Related pages" label a provenance block and the onward
   * links, which are the same thing everywhere.
   */
  const headings = buildAnswerSectionHeadings(page);

  /* The brief's own change line, for the score this page is about, in the
     direction that leaves this week's conditions. It was "Trigger tighter mode
     if risk appetite falls below 50, or funding pressure rises above 70" in
     every regime, so a Freezing week, already past both, was told to watch for
     them. */
  const focus = page.thresholdFocus === "tightness" ? "tightness" : page.thresholdFocus === "risk" ? "riskAppetite" : undefined;
  /* On a held week, the hold's own condition: a line is not what changes the guidance then. */
  const thresholdTrigger = `${DECISION_CONTRACT_LABELS.watch.postureFlips}: ${buildWeekCallChangesIf(assessment, (week) =>
    buildFlipThreshold(week, focus),
  )}`;

  const compositeReadings: Array<{ key: CompositeSignalKey; score: number; line: number }> = [
    { key: "tightness", score: Math.round(assessment.scores.tightness), line: assessment.thresholds.tightnessRegime },
    { key: "riskAppetite", score: Math.round(assessment.scores.riskAppetite), line: assessment.thresholds.riskAppetiteRegime },
  ];

  return (
    <ContentPageShell measure="content">
      <ContentMeasurementTracker pagePath={pagePath} cluster={measurement.cluster} intent={measurement.intent} />
      <JsonLdScript data={faqData} />

      <div data-content-measurement-root={pagePath} className="weather-page-stack">
        <Breadcrumbs items={toVisibleBreadcrumbs(buildGroupBreadcrumbs(pagePath, [{ name: page.title, path: pagePath }]))} />
        {/* The answer as the card the brief opens on: the week's stamp, the question,
            this week's answer to it, the line that would change it, and the trust strip.
            This page used to open on a generic header and a "Short answer" box of
            enduring advice, with the week's conditions in small print further down,
            so a reader arriving from search met explanation before the answer. */}
        <DecisionHero
          question={page.title}
          weeklyCall={leadsWithAnswer && answer.verdict ? answer.verdict : headline.action}
          direction={dateDirectionLabel(headline.directionLabel, reportData.treasury.record_date, reportDynamics.comparedWith)}
          callDetail={leadsWithAnswer ? page.shortAnswer : leadAnswer}
          regime={assessment.regime}
          lines={[
            ...cashLines,
            ...weekLines,
            ...(leadsWithAnswer ? [{ label: "This week’s guidance", value: headline.action }] : []),
          ]}
          trust={{ ...buildTrustStripProps({
            recordDateLabel,
            // `degraded` is assembly failing outright; a read that fell back to the
            // bundled snapshot succeeds, so the fallback flags are what move under an outage.
            isFallback: degraded || isSavedCopy(reportData.treasury),
            degradedSourceCount: buildDegradedSourceRows(reportData.sourceHealth).length,
            confidenceLabel: homeBriefModel.confidenceLabel,
            assessment,
            scoringBasis: reportData.scoringBasis,
          }), baseRate: null }}
        />
        {dataCurrency ? (
          <p className="weather-caveat-band weather-caveat-mark px-3 py-2 text-xs">
            {dataCurrency.summary} {DATA_CURRENCY_ACTION}{" "}
            <ActionLink href={DATA_CURRENCY_ACTION_HREF} variant="inline">Source dates</ActionLink>
          </p>
        ) : null}

        {/* The page's one copy action, under the answer it copies. A second copy of
            this button closed a "Copy this answer" section further down; the
            decision note it sat beside is under "What to check at your company"
            now, whose inputs the note asks for (2026-11-11). */}
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          {/* A reader from search has the answer, and the next thing they need is to hear when it
              changes (2026-12-23). It leads the copy button, which is outlined for it. */}
          <div className="min-w-[min(100%,20rem)] max-w-xl flex-1" data-print-hide>
            <SubscribeForm inline watch={watch} moreHref="/share#subscribe-email" />
          </div>
          <ReportCta
            href={pagePath}
            label="Copy decision brief"
            copyText={copyText}
            copyTarget="Decision brief"
            telemetryEvent={{
              pagePath,
              cluster: measurement.cluster,
              intent: measurement.intent,
              ctaId: "copy_decision_brief_header",
            }}
            className="weather-button inline-flex min-h-[44px] items-center justify-center px-4 py-2 text-fluid-sm font-semibold"
          />
        </div>

        {/* The page's own reading (2026-12-15): how long these conditions lasted before, where
            rates stand, or the stage's guidance. Under the answer it backs, above the other
            answers, and in the first HTML like the rest of the page. */}
        {answer.reading ? (
          <SecondaryPageSection title={answer.reading.heading}>
            <ul data-answer-reading={answer.reading.kind} className="list-disc space-y-2 pl-5 text-sm text-slate-200">
              {answer.reading.lines.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </SecondaryPageSection>
        ) : null}

        {startupRaises ? (
          <SecondaryPageSection title={STARTUP_RAISES_QUESTION}>
            <StartupRaises view={startupRaises} />
          </SecondaryPageSection>
        ) : null}

        {/* The other answers, as cards, straight under the answer (2026-12-08). They closed
            the page as a row of pills under the FAQ, so a reader from search who had what they
            came for met the next page only after every section, and most left from the card. */}
        <SecondaryPageSection title={headings.next}>
          <ul data-answer-related className="weather-switch gap-3 [--col-min:13rem]">
            {relatedPages.map((related) => (
              <li key={related.slug} className="min-w-0">
                <Link href={`/answers/${related.slug}`} className="weather-hub-link-card weather-focus-ring h-full">
                  <span className="text-pretty text-fluid-sm font-semibold leading-snug text-[var(--app-text)]">{related.title}</span>
                  <span className="flex items-center justify-between gap-2 text-fluid-nano text-[var(--app-text-muted)]">
                    <span>{related.mappedDecisionAreas.map(decisionAreaLabel).join(" · ")}</span>
                    <span aria-hidden="true" className="text-[var(--app-text)]">→</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="weather-inset mt-3 text-xs text-slate-300">
            <span className="font-medium text-slate-100">Your company:</span>{" "}
            {answer.cash ? (
              <>To get your own date, put your cash and monthly spend in the <ActionLink href="/operate/financial" variant="inline">runway planner →</ActionLink> For the other decisions this week, read the <ActionLink href="/" variant="inline">Weekly Brief →</ActionLink></>
            ) : (
              <>To fit this rule and its pause line to your cash, enter your stage and runway in the <ActionLink href="/" variant="inline">Weekly Brief →</ActionLink></>
            )}
          </div>
        </SecondaryPageSection>

        <SecondaryPageSection title={headings.posture}>
          <div className="space-y-2 text-sm text-slate-200">
            {/* The guidance and its action are the card's now, dated by its trust
                strip ("Data as of"); this section says how to use them. */}
            <p>{answer.directAnswer}</p>
            <p>{contextSummary.summaryLine}</p>
            {contextSummary.classificationLine ? (
              <p className="text-xs text-slate-400">{contextSummary.classificationLine}</p>
            ) : null}
          </div>
          {leadTransmission ? (
            <div
              data-transmission-note
              className="weather-inset mt-3 space-y-2 text-xs"
            >
              {leadTransmission.startupMath ? (
                <p className="leading-snug text-slate-200">
                  <span className="font-semibold text-slate-100">Startup math:</span> {leadTransmission.startupMath}
                </p>
              ) : null}
              <p className="leading-snug text-slate-200">
                <span className="font-semibold text-slate-100">Rule of thumb:</span> {leadTransmission.ruleOfThumb}
              </p>
              <p className="leading-relaxed text-slate-400">
                <span className="font-medium text-slate-300">
                  Why this matters for {leadArea ? decisionAreaLabel(leadArea).toLowerCase() : "this decision"}:
                </span>{" "}
                {leadTransmission.transmission} {leadTransmission.whyLineMatters}
              </p>
            </div>
          ) : null}
        </SecondaryPageSection>

        <SecondaryPageSection title={page.contextHeading}>
          <p className="text-sm text-slate-200">{page.context}</p>
          <h3 className="mt-4 text-sm font-semibold text-slate-100">What to check at your company</h3>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-slate-200">
            {answer.companyInputs.map((input) => <li key={input}>{input}</li>)}
          </ul>
          <h3 className="mt-4 text-sm font-semibold text-slate-100">Decision note to fill in</h3>
          <p className="mt-2 text-sm text-slate-200">{answer.decisionNote}</p>
          <p className="mt-2 text-sm text-slate-200">Fill in your own details before you use it as an approval.</p>
          {answer.watchouts && answer.watchouts.length > 0 ? (
            <>
              <h3 className="mt-4 text-sm font-semibold text-slate-100">Common ways this goes wrong</h3>
              <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-slate-200">
                {answer.watchouts.map((watchout) => <li key={watchout}>{watchout}</li>)}
              </ul>
            </>
          ) : null}
        </SecondaryPageSection>

        <SecondaryPageSection title={headings.rules}>
          {/* The same row, in the same order, as the homepage and the plan page:
              a reader who clicks through from here meets a table they have read
              before rather than a second shape for one thing. */}
          <AreaTable
            caption="This week's rule for each decision area"
            rows={mappedRules.map((rule) => {
              /* Where this week's scores sit against the rule's own lines, in the
                 words and badge the homepage's area rows print. */
              const standing = ruleStanding.find((row) => row.area === rule.area);
              /* The one line that can change the area, beside today's score; the rule's own
                 sentence where it states no number. The copied brief keeps both sentences. */
              const change = describeRuleChange(rule, assessment.scores);
              return {
                area: rule.area,
                rule: rule.doNow[0] ?? rule.recommendation,
                pause: {
                  line: change?.side === "pause" ? change.text : rule.pauseTrigger,
                  state: standing?.pause ? resolveLineState(standing.pause.points, "pause", standing.pause.met) : undefined,
                },
                resume: {
                  line: change?.side === "resume" ? change.text : rule.resumeTrigger,
                  state: standing?.resume ? resolveLineState(standing.resume.points, "resume", standing.resume.met) : undefined,
                },
                scores: [...rule.pause.conditions, ...rule.resume.conditions].map((condition) => condition.metric),
              };
            })}
          />
        </SecondaryPageSection>

        <SecondaryPageSection title={headings.threshold}>
          <p className="text-sm text-slate-200">{thresholdTrigger}</p>
          {/*
            Both numbers were printed bare — "current tightness: 79 / 100" — on the
            pages a first-time visitor reaches from a search result, while the scale
            note and the plain-English band that make a bare score readable sat only
            on the three pages a returning reader already knows their way around.
            Same primitives, on the surface that needs them most.
          */}
          <div className="mt-3 weather-switch gap-3 [--col-min:16rem]">
            {compositeReadings.map((reading) => (
              <div key={reading.key} className="space-y-1">
                {/* Drawn against the line, not printed bare: how far the score sits
                    from where the call changes is the fact this page turns on. */}
                <ScoreLadder
                  label={signalPlainEnglish[reading.key].plainLabel}
                  value={reading.score}
                  previous={null}
                  lines={[{ kind: "callChange", value: reading.line }]}
                />
                <SignalScaleNote signalKey={reading.key} />
                <PlainEnglishScoreNote signalKey={reading.key} score={reading.score} lead="On this score alone" />
              </div>
            ))}
          </div>
          {/* Each signal read for this decision. The scenario pages hung off their hub alone, so the
              page that says what would change an answer linked to none of the pages that track it. */}
          {leadArea ? (
            <div className="mt-3 space-y-1 text-xs">
              {/* Each link names the area itself, so the lead-in no longer does ("…, for hiring:"). */}
              <p className="text-slate-400">The signals behind these lines:</p>
              {/* One link a row on a phone: each reaches up only into the gap above it
                  (`--weather-hit-up`, controls.css), not into the words of the one before. */}
              <ul className="flex flex-wrap gap-x-4 gap-y-1 [--weather-hit-up:6px]">
                {indexableSignalsClusters.map((signal) => (
                  <li key={signal.slug}>
                    <ActionLink href={`/signals/${signal.slug}/${leadArea}`} variant="inline">
                      {signalScenarioTitle(signal.name, decisionAreaLabel(leadArea))}
                    </ActionLink>
                  </li>
                ))}
              </ul>
              {/* The roles whose decisions this area bears on (2026-12-04). The role and
                  company pages hung off two footer links alone, so the page a reader reaches
                  from the plan named none of them. */}
              {leadRoles.length > 0 ? (
                <>
                  <p className="pt-2 text-slate-400">What it means for your role:</p>
                  <ul data-answer-role-links className="flex flex-wrap gap-x-4 gap-y-1 [--weather-hit-up:6px]">
                    {leadRoles.map((role) => (
                      <li key={role.slug}>
                        <ActionLink href={`/roles/${role.slug}`} variant="inline">{role.title}</ActionLink>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
          ) : null}
        </SecondaryPageSection>

        <SecondaryPageSection title={headings.citation}>
          <p className="text-xs text-slate-300">{callCitation}</p>
          <p className="text-xs text-slate-400">Data as of <time dateTime={reportData.treasury.record_date}>{recordDateLabel}</time> · checked {fetchedAtLabel}.</p>
          {reviewedAt ? (
            <p className="text-xs text-slate-400">Answer last reviewed: {reviewedAt}.</p>
          ) : null}
          {/* Each link reaches up only into the 11px between rows (`--weather-hit-up`). */}
          <ul className="mt-3 space-y-1 [--weather-hit-up:8px]">
            {page.supportingLinks.map((link) => (
              <li key={link.href}><ActionLink href={link.href} variant="inline">{link.label}</ActionLink></li>
            ))}
          </ul>
        </SecondaryPageSection>

        {answer.faq && answer.faq.length > 0 ? (
          <SecondaryPageSection title="Common questions">
            <dl className="space-y-3">
              {answer.faq.map((item) => (
                <div key={item.question}>
                  <dt className="text-sm font-semibold text-slate-100">{item.question}</dt>
                  <dd className="mt-1 text-sm text-slate-200">{item.answer}</dd>
                </div>
              ))}
            </dl>
          </SecondaryPageSection>
        ) : null}

      </div>
    </ContentPageShell>
  );
}
