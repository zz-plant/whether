import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionLink } from "../../components/ui/actionLink";
import { DECISION_CONTRACT_LABELS } from "../../../lib/report/wording/reportCopy";
import { MARGIN_LABEL, publicDecisionLabels } from "../../../lib/report/wording/reportFormatting";
import { BoundedValue } from "../../components/ui/boundedValue";
import { Breadcrumbs } from "../../components/ui/breadcrumbs";
import { buildGroupBreadcrumbs, toVisibleBreadcrumbs } from "../../../lib/navigation/breadcrumbs";
import {
  buildCanonicalUrl,
  buildPageMetadata,
  homeOrientationLine,
} from "../../../lib/seo";
import { googlePreferredSourceUrl, publisherAuthor } from "../../../lib/publisher";
import { buildPublishedBriefStructuredData } from "../../../lib/seo/pageStructuredData";
import {
  buildPublishedBriefEmailUpdate,
  buildPublishedBriefImageParams,
  buildPublishedBriefImageUrls,
  buildPublishedBriefDescription,
  buildPublishedBriefPath,
  buildPublishedBriefTitle,
  buildPublishedBriefSlackUpdate,
  buildPublishedBriefBoardUpdate,
  describeBriefOutcome,
  describeUnpublishedWeeks,
  findAdjacentPublishedBriefs,
  findPublishedBrief,
  findUnpublishedWeeks,
  getPublishedBriefs,
  labelForArea,
  latestPublishedBrief,
  publishedBriefDisplay,
  publishedBriefHeadline,
  publishedBriefModifiedAt,
  correctionBody,
  publishedBriefWeekLabel,
  publishedBriefStaticParams,
  type PublishedBrief,
  type PublishedRuleLine,
} from "../../../lib/report/brief/publishedBriefs";
import { formatDateUTC } from "../../../lib/formatters";
import { BriefUnchangedCheck } from "./briefUnchangedCheck";
import { PublishedBriefCopyControls } from "./publishedBriefCopyControls";
import { ThresholdLadder } from "../../components/illustrations/ThresholdLadder";
import { DecisionHero } from "../../components/DecisionHero";
import { BriefCoverArt } from "../../components/briefCoverArt";
import { buildBriefCover, describeBriefCover } from "../../../lib/report/brief/briefCover";
import { RuleLines } from "../../components/boundedRuleLines";
import {
  buildBoundedConditionRails,
  parenthesizePointsToLine,
  toThresholdDistance,
  type RuleThresholdDistance,
} from "../../../lib/report/decisions/operatingCalls";
import { ContentPageShell } from "../../components/ui/contentPageShell";
import { AreaLabel, LineStateIcon } from "../../components/ui/conceptIcons";
import { isDecisionArea, ruleMetricLabel } from "../../../lib/report/decisions/boundedDecisionRules";
import { buildScoreChecks } from "../../../lib/report/scores/scoreCheck";
import { dateDirectionLabel } from "../../../lib/report/data/reportEvidence";
import { DEFAULT_THRESHOLDS } from "../../../lib/regimeEngine";
import { ScoreCheckNote } from "../../components/ui/scoreCheckNote";
import { emphasisWhenChosen, quietUnlessMoves } from "../../components/home/chosenAreaInk";
import { BriefWeekTime } from "../../components/history/briefWeekTime";
import { BriefAreaScope } from "./briefAreaScope";
import { BriefSourceNote } from "./briefSourceNote";
import { briefAreaRowId, describeOutcomeAnswer } from "./briefQuestions";

/* A frozen record stores its area as a string; a known area prints with its glyph. */
const BriefAreaName = ({ area }: { area: string }) =>
  isDecisionArea(area) ? <AreaLabel area={area} /> : <>{labelForArea(area)}</>;

/* A row's ink while a copied link names an area (`BriefAreaScope`): the named row's name in
   full ink and weight, the homepage's chosen-area emphasis, and every other row quieted. */
const chosenRowInk = (area: string) => (isDecisionArea(area) ? quietUnlessMoves([area]) : "");
const chosenNameInk = (area: string) => (isDecisionArea(area) ? emphasisWhenChosen(area) : "");

/**
 * The nearest of a decision's lines to the frozen reading, for the distance
 * column. Mirrors what `resolveDecisionLaneState` computes for the live page,
 * on the record's own numbers rather than today's.
 */
const nearestLine = (
  lines: readonly PublishedRuleLine[] | undefined,
  scores: NonNullable<PublishedBrief["scores"]>,
): RuleThresholdDistance | undefined =>
  (lines ?? [])
    .map((line) => toThresholdDistance(line, scores))
    .sort((left, right) => left.pointsToLine - right.pointsToLine)[0];

type Params = { week: string };

/**
 * Published weeks are frozen records. They are generated once and never revalidated,
 * so a brief cited in a meeting still says what it said on the day.
 */
export const dynamicParams = false;
export const revalidate = false;

export function generateStaticParams() {
  return publishedBriefStaticParams;
}

const briefTitle = buildPublishedBriefTitle;

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { week } = await params;
  const brief = findPublishedBrief(week);

  if (!brief) return {};

  const metadata = buildPageMetadata({
    title: briefTitle(brief),
    description: buildPublishedBriefDescription(brief),
    path: buildPublishedBriefPath(brief.slug),
    imageAlt: `Whether's guidance for the week of ${publishedBriefWeekLabel(brief)}`,
    imageParams: buildPublishedBriefImageParams(brief),
  });

  metadata.authors = [{ name: publisherAuthor.name, url: buildCanonicalUrl("/about") }];
  metadata.keywords = [
    "startup operating guidance",
    "startup hiring guidance",
    "venture funding macro",
    "burn rate discipline",
    `week of ${publishedBriefWeekLabel(brief)}`,
    brief.slug,
    brief.regime,
  ];
  metadata.openGraph = {
    ...metadata.openGraph,
    type: "article",
    publishedTime: brief.publishedAt,
    modifiedTime: publishedBriefModifiedAt(brief),
    authors: [buildCanonicalUrl("/about")],
  };

  return metadata;
}

import { SubscribeForm } from "../../components/SubscribeForm";
import { SharedArrivalNote } from "../../components/sharedArrival";
import { JsonLdScript } from "../../components/jsonLdScript";
import { compositeSignalScales, regimeSignalLabel, signalReadingMeaning } from "../../../lib/report/wording/signalTranslations";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableColumnHeader,
  DataTableHead,
  DataTableRow,
  DataTableRowHeader,
} from "../../components/ui/dataTable";

export default async function PublishedBriefPage({ params }: { params: Promise<Params> }) {
  const { week } = await params;
  const brief = findPublishedBrief(week);

  if (!brief) notFound();

  const display = publishedBriefDisplay(brief);
  const headline = publishedBriefHeadline(brief);
  const canonicalUrl = buildCanonicalUrl(buildPublishedBriefPath(brief.slug));
  const { previous, next } = findAdjacentPublishedBriefs(brief.slug);
  /* The weeks the two links pass over, in the links' order (2026-11-11): w41's next week
     read "Week of Oct 26, 2026" with nothing saying Oct 12 and Oct 19 have no brief. */
  const unpublished = [
    previous ? describeUnpublishedWeeks(findUnpublishedWeeks(previous, brief)) : null,
    next ? describeUnpublishedWeeks(findUnpublishedWeeks(brief, next)) : null,
  ].filter((line): line is string => line !== null);
  /* A newer week is frozen, so this one is no longer the current guidance. */
  const superseded = Boolean(next && latestPublishedBrief && latestPublishedBrief.slug !== brief.slug);
  const slackUpdate = buildPublishedBriefSlackUpdate(brief);
  const emailUpdate = buildPublishedBriefEmailUpdate(brief);
  const boardUpdate = buildPublishedBriefBoardUpdate(brief);
  /* What the record says happened next: the line this week published, beside the
     conditions the next published week read. A cited week is where the product is
     checked against itself, and this is the only surface that can show it. */
  const outcome = describeBriefOutcome(brief, next);
  /* "What happened next?", answered first; the markup carries the same sentence. */
  const outcomeAnswer = outcome.kind === "superseded" ? describeOutcomeAnswer(outcome) : null;

  // The record's readings and corridor, drawn. Records frozen before the lines
  // were data carry neither and fall back to the sentences below.
  const corridorDecision = brief.decisions.find((decision) => (decision.pause?.length ?? 0) > 0);
  const rails = brief.scores
    ? buildBoundedConditionRails({
        pause: corridorDecision?.pause,
        resume: corridorDecision?.resume,
        scores: brief.scores,
      })
    : [];
  /* Each move names the reading it is against ("+5 vs Sep 22"). This printed
     the stored delta as "+27.0 vs prior week" on w40, and the delta was against
     Aug 31: five weeks, a decimal the scores never had, and the wrong week. */
  const readings = brief.scores
    ? [
        { key: "tightness" as const, label: regimeSignalLabel.tightness, value: brief.scores.tightness, change: display.scoreChange("tightness"), worseWhenUp: true },
        { key: "riskAppetite" as const, label: regimeSignalLabel.riskAppetite, value: brief.scores.riskAppetite, change: display.scoreChange("riskAppetite"), worseWhenUp: false },
      ]
    : [];
  const frozenScores = brief.scores;
  const cover = buildBriefCover(brief, getPublishedBriefs().filter((other) => other.recordDate < brief.recordDate));
  /* The week's two scores as sums, from the rates the record stored: worked out at render,
     so no published field is edited. Empty for a week frozen before rates were stored. */
  const scoreChecks = brief.scores && brief.inputs
    ? buildScoreChecks({
        scores: brief.scores,
        yields: brief.inputs.yields,
        recordDate: brief.recordDate,
        baseRateLine: DEFAULT_THRESHOLDS.baseRateTightness,
      })
    : [];

  const structuredData = buildPublishedBriefStructuredData({
    brief,
    canonicalUrl,
    imageUrls: buildPublishedBriefImageUrls(brief),
    headline: briefTitle(brief),
    description: buildPublishedBriefDescription(brief),
    dateModified: publishedBriefModifiedAt(brief),
    questions: outcomeAnswer ? [outcomeAnswer] : [],
  });

  return (
    <ContentPageShell measure="prose">
      <JsonLdScript data={structuredData} />

      <Breadcrumbs
        items={toVisibleBreadcrumbs(
          buildGroupBreadcrumbs(buildPublishedBriefPath(brief.slug), [
            { name: `Week of ${publishedBriefWeekLabel(brief)}`, path: buildPublishedBriefPath(brief.slug) },
          ]),
        )}
      />

      <article className="flex flex-col gap-6">
        {superseded ? (
          <ActionLink data-newer-guidance href="/" variant="inline" className="self-start">
            Read this week&apos;s guidance
          </ActionLink>
        ) : null}
        {/* The record in the card the live brief and its share image use:
            stamp, call, lines, date, source. It used to be a panel of tags with
            the call as body text under a generic title, so a screenshot of a
            cited week looked like nothing the reader had seen on Monday. */}
        {/* The card's heading is the week, without the conditions: the stamp
            directly above it names them, and the heading said "Freezing:" again
            (2026-10-09). The page's <title> and its structured data keep the
            full title, where there is no stamp. The caption at the card's foot
            carries the margin only, since the heading in the same card dates it. */}
        <div className="space-y-2">
          <div className="brief-cover" data-regime={brief.regime} data-brief-cover={brief.slug}>
            <BriefCoverArt cover={cover} />
            <DecisionHero
              question={`Guidance for the week of ${publishedBriefWeekLabel(brief)}`}
              /* The week's headline action, from the one source the live brief uses
                 (`weeklyHeadline`): the stored call, with the stored action's direction
                 on the stamp line. The action itself printed as a do-now line here, a
                 second headline for the same week; the per-area do-now lines below
                 are the area lines. */
              weeklyCall={headline.action}
              direction={dateDirectionLabel(headline.directionLabel, brief.recordDate, brief.scores?.comparedWith)}
              /* A correction rides inside the card, under the lines it corrects: the
                 card is the block people crop, and a crop that dropped the note
                 would carry the uncorrected line on its own. */
              callDetail={brief.correction ? `Correction: ${correctionBody(brief.correction)}` : undefined}
              regime={brief.regime}
              lines={[
                ...(display.pauseIf ? [{ label: DECISION_CONTRACT_LABELS.threshold.pauseIf, value: display.pauseIf }] : []),
                { label: DECISION_CONTRACT_LABELS.watch.postureFlips, value: display.conditionsChangeIf },
              ]}
              trust={null}
              /* The margin and the basis, inside the card's border: a crop of a cited week
                 keeps which inputs set its scores (2026-10-09). */
              captionDetail={`${MARGIN_LABEL}: ${display.confidence.toLowerCase()} · ${display.basis.sentence.replace(/\.$/, "")}`}
            />
          </div>
          <p className="max-w-[72ch] px-1 text-fluid-nano text-slate-400" data-cover-key>{describeBriefCover(cover)}</p>
        </div>

        <header className="space-y-3">
          <p className="text-xs text-slate-400">
            By{" "}
            <Link
              href="/about"
              className="text-sky-300 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
              rel="author"
            >
              {publisherAuthor.name}
            </Link>{" "}
            ·{" "}
            <time dateTime={brief.publishedAt}>Published {formatDateUTC(brief.publishedAt)}</time>
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {superseded ? null : (
              <ActionLink href="/" variant="inline">
                Read this week&apos;s guidance
              </ActionLink>
            )}
            <a
              href={`/api/export/board-slide?week=${brief.slug}&format=pptx`}
              download
              data-brief-pptx-download
              className="weather-hit weather-focus-ring text-fluid-sm font-semibold text-sky-300 underline decoration-slate-600 underline-offset-4 transition-colors hover:text-sky-200"
            >
              Download board slide (.pptx)
            </a>
          </div>
          <SharedArrivalNote orientation={homeOrientationLine} />
        </header>

        {/* The delta follows the card, then the outcome beside it when a later
            brief exists, so two short cards share one row on desktop instead of
            stacking vertically. */}
        <div className={outcome.kind === "superseded" && outcomeAnswer ? "weather-switch gap-6 [--col-min:20rem]" : ""}>
          <section className="weather-panel space-y-3 px-6 py-6">
            <h2 className="type-section">What changed this week</h2>
            <p className="text-sm text-slate-300">{display.whatChanged}</p>
          </section>

          {/* What the record says happened next. The page ended at the week's own
              delta, so a cited link showed a claim and never an outcome; the one
              thing a reader forwarding it cannot check is whether the line the
              brief published is the line the next reading met. It states both and
              claims nothing about which score crossed, because the record holds
              month-ends and published weeks, not the reading between them. */}
          {outcome.kind === "superseded" && outcomeAnswer ? (
            <section className="weather-panel space-y-3 px-6 py-6" aria-labelledby="what-happened-next">
              {/* The question a reader checking a cited week asks, answered first (2026-11-25). It
                  was "What happened after this week", over "The next published brief, for the
                  week of …", which left whether conditions held for the end of the sentence. */}
              <h2 id="what-happened-next" className="type-section">{outcomeAnswer.question}</h2>
              <p className="text-sm text-slate-300" data-section-answer>
                {outcomeAnswer.lead}{" "}
                {next ? <BriefWeekTime brief={next}>{outcomeAnswer.weekLabel}</BriefWeekTime> : outcomeAnswer.weekLabel}
                {outcomeAnswer.tail}
              </p>
              <p className="text-sm text-slate-300">
                They were set to change if <BoundedValue>{outcome.changeLine}</BoundedValue>.
              </p>
              <ActionLink href={buildPublishedBriefPath(outcome.slug)} variant="inline" className="self-start">
                Read the week of {outcome.weekLabel}
              </ActionLink>
            </section>
          ) : null}
        </div>

        {/* The Monday email after the call and the delta (2026-11-26; a link
            since 2026-12-02). The full form sat here and again at the foot, so a
            shared link met two subscribe boxes around the readings. One line
            points at the form below, where the alerts-only and Slack choices
            already live. */}
        <p id="monday-email" className="max-w-2xl px-1 text-sm text-slate-300" data-print-hide>
          Get next week&rsquo;s guidance by email:{" "}
          <ActionLink href="#monday-email-options" variant="inline">
            every Monday, or only when it changes
          </ActionLink>
          .
        </p>

        {readings.length > 0 ? (
          <section className="weather-panel space-y-4 px-6 max-sm:px-0 py-6" aria-labelledby="published-readings">
            <h2 id="published-readings" className="type-section">The numbers behind the guidance</h2>
            <dl className="weather-switch gap-4 [--col-min:16rem]">
              {readings.map((reading) => {
                const rail = rails.find((candidate) => candidate.metric === reading.key);
                const deltaUp = reading.change ? reading.change.delta > 0 : undefined;
                const deltaTone = reading.change
                  ? deltaUp === reading.worseWhenUp
                    ? "text-semantic-caution-fg"
                    : "text-semantic-easing-fg"
                  : "text-slate-500";
                return (
                  <div key={reading.key} className="min-w-0">
                    <dt className="text-fluid-nano text-slate-400">{reading.label}</dt>
                    <dd className="mt-0.5 flex items-baseline gap-2 tabular-nums">
                      <span className="text-2xl font-semibold text-slate-100">{reading.value}</span>
                      <span className="text-sm text-slate-500">/100</span>
                      {reading.change ? <span className={`text-sm ${deltaTone}`}>{reading.change.label}</span> : null}
                    </dd>
                    {/* What the number meant that week, so a cited record does not
                        need the reader to know which end of the scale is bad. */}
                    <dd className="mt-0.5 text-fluid-nano text-slate-300">{signalReadingMeaning(reading.key, reading.value)}</dd>
                    {rail ? (
                      <dd className="mt-2">
                        <ThresholdLadder
                          idPrefix={`published-${brief.slug}-${rail.metric}`}
                          min={0}
                          max={100}
                          current={rail.current}
                          trigger={rail.guardrail}
                          triggerLabel={DECISION_CONTRACT_LABELS.threshold.pauseIf}
                          reversal={rail.clearsAt}
                          reversalLabel={publicDecisionLabels.reversal}
                          hysteresisBand
                          invert={rail.invert}
                          signalLabel={rail.label}
                          /* Same argument as the hero's rails: the flip that
                             puts trouble on the right for both signals was
                             announced only by 8px numeric end-labels. */
                          scaleDirection={compositeSignalScales[rail.metric]?.directionLabel}
                          viewBoxWidth={320}
                        />
                        <p className="mt-1 grid grid-cols-2 gap-x-3 text-fluid-nano tabular-nums text-slate-400">
                          <span>
                            {/* The pause and play glyphs the signal bars' keys use. */}
                            <LineStateIcon state="crossed" className="mr-1 inline align-[-3px]" />
                            {DECISION_CONTRACT_LABELS.threshold.pauseIf} {rail.invert ? "<" : ">"} {rail.guardrail}
                            <span className={`ml-1 ${rail.guardrailTripped ? "text-semantic-caution-fg" : "text-slate-500"}`}>
                              {parenthesizePointsToLine(rail.pointsToGuardrail, "pause", rail.guardrailTripped)}
                            </span>
                          </span>
                          {rail.clearsAt !== undefined ? (
                            <span>
                              <LineStateIcon state="clear" className="mr-1 inline align-[-3px]" />
                              {publicDecisionLabels.reversal} {rail.invert ? ">" : "<"} {rail.clearsAt}
                              <span className={`ml-1 ${rail.clearHolds ? "text-semantic-easing-fg" : "text-slate-500"}`}>
                                {parenthesizePointsToLine(rail.pointsToClear, "resume", rail.clearHolds)}
                              </span>
                            </span>
                          ) : null}
                        </p>
                      </dd>
                    ) : null}
                  </div>
                );
              })}
            </dl>
          </section>
        ) : null}

        {brief.decisions.length ? (
          <section className="weather-panel space-y-4 px-6 max-sm:px-0 py-6">
            <h2 className="type-section">Guidance by area</h2>
            {/* A copied link names the sender's area (`?decision=`); the scope gives that row
                the homepage's emphasis and brings it into view (2026-11-25). */}
            <BriefAreaScope>
              {/* One ledger for every record, scored or not (2026-12-02). The
                  scoreless branch was five blocks of four stacked sentences; the
                  table says the same rule four ways across and reads as the
                  ledger the scored branch already was. A row without scores keeps
                  its lines and drops only the distance badge. */}
                <DataTable
                  scroll="x"
                  variant="ledger"
                  className="weather-stack-table text-sm text-slate-300"
                  caption="Action, pause line and restart line for each area"
                >
                  <DataTableHead rowClassName="border-b border-[color:var(--border-default)] text-fluid-nano text-slate-400">
                    <DataTableColumnHeader className="py-1.5 pr-3 font-medium">Area</DataTableColumnHeader>
                    <DataTableColumnHeader className="py-1.5 pr-3 font-medium">{DECISION_CONTRACT_LABELS.action.doNow}</DataTableColumnHeader>
                    <DataTableColumnHeader className="py-1.5 pr-3 font-medium">{DECISION_CONTRACT_LABELS.threshold.pauseIf}</DataTableColumnHeader>
                    <DataTableColumnHeader className="py-1.5 font-medium">{publicDecisionLabels.reversal}</DataTableColumnHeader>
                  </DataTableHead>
                  <DataTableBody>
                    {brief.decisions.map((decision) => (
                      <DataTableRow
                        key={decision.area}
                        id={briefAreaRowId(decision.area)}
                        data-area-row={decision.area}
                        className={`border-b border-[color:var(--border-default)] align-top ${chosenRowInk(decision.area)}`.trim()}
                      >
                        <DataTableRowHeader className={`py-3 pr-3 font-semibold text-slate-100 ${chosenNameInk(decision.area)}`.trim()}>
                          <BriefAreaName area={decision.area} />
                        </DataTableRowHeader>
                        <DataTableCell className="py-3 pr-3" data-label={DECISION_CONTRACT_LABELS.action.doNow}>{display.sentence(decision.doNow || decision.call)}</DataTableCell>
                        <DataTableCell className="py-3 pr-3 text-xs" data-label={DECISION_CONTRACT_LABELS.threshold.pauseIf}>
                          <RuleLines
                            conditions={decision.pause ?? []}
                            fallback={display.sentence(decision.pauseTrigger)}
                            nearest={frozenScores ? nearestLine(decision.pause, frozenScores) : undefined}
                            kind="pause"
                            qualifier={decision.pauseQualifier}
                          />
                        </DataTableCell>
                        <DataTableCell className="py-3 text-xs" data-label={publicDecisionLabels.reversal}>
                          <RuleLines
                            conditions={decision.resume ?? []}
                            fallback={display.sentence(decision.resumeTrigger)}
                            nearest={frozenScores ? nearestLine(decision.resume, frozenScores) : undefined}
                            kind="resume"
                            qualifier={decision.resumeQualifier}
                          />
                        </DataTableCell>
                      </DataTableRow>
                    ))}
                  </DataTableBody>
                </DataTable>
            </BriefAreaScope>
          </section>
        ) : null}

        {/* Share after the guidance, not between "What changed" and the area
            rules: a cold reader arriving from a pasted link met a copy panel
            before the rules it was copying (2026-11-06). */}
        <PublishedBriefCopyControls
          weekLabel={publishedBriefWeekLabel(brief)}
          slackUpdate={slackUpdate}
          emailUpdate={emailUpdate}
          boardUpdate={boardUpdate}
          permanentUrl={canonicalUrl}
          slidePptxUrl={`/api/export/board-slide?week=${brief.slug}&format=pptx`}
        />

        {scoreChecks.length ? (
          <section id="check-the-scores" className="weather-panel space-y-4 px-6 max-sm:px-0 py-6">
            <h2 className="type-section">Where do the two scores come from?</h2>
            <div className="weather-switch gap-4 [--col-min:16rem]">
              {scoreChecks.map((check) => (
                <ScoreCheckNote key={check.metric} check={check} name={`${ruleMetricLabel[check.metric]} ${brief.scores?.[check.metric] ?? ""}`} />
              ))}
            </div>
            <p className="text-xs text-slate-400">
              We used the figures we had when we published this week. If one is revised later, the live page changes but this brief doesn&rsquo;t.
            </p>
            <BriefSourceNote brief={brief} />
          </section>
        ) : null}

        {brief.evidence.length ? (
          <section className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
            <h2 className="type-section">Evidence behind the guidance</h2>
            <ul className="space-y-3 text-sm text-slate-300">
              {brief.evidence.map((item) => (
                <li key={item.title}>
                  <span className="font-semibold text-slate-100">{display.evidenceTitle(item.title)}</span> — {item.detail}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section id="check-this-brief" className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
          <h2 className="type-section">Check that this brief hasn&rsquo;t changed</h2>
          <BriefUnchangedCheck slug={brief.slug} publishedAt={brief.publishedAt} />
        </section>

        <footer className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
          <h2 className="type-section">Provenance</h2>
          <p className="text-sm text-slate-300">
            Data as of <time dateTime={brief.recordDate.slice(0, 10)}>{brief.recordDateLabel}</time> · {display.source} · captured{" "}
            {brief.freshnessLabel}
          </p>
          {brief.sourceUrl && scoreChecks.length === 0 ? (
            <p className="text-sm">
              <a
                href={brief.sourceUrl}
                className="text-sky-300 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                rel="noreferrer"
                target="_blank"
              >
                View the source series
              </a>
            </p>
          ) : null}
          {/* "This record is frozen." opened this line until 2026-10-09; the header
              says it to every arrival, so the footer keeps only the corrections rule. */}
          <p className="text-xs text-slate-400">
            If something here needs correcting, we&rsquo;ll add a note.
          </p>
        </footer>
      </article>

      {previous || next ? (
        <nav aria-label="Adjacent weeks" className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {previous ? (
              <ActionLink href={buildPublishedBriefPath(previous.slug)} variant="ghost" className="gap-1.5">
                <span aria-hidden="true">←</span>
                <span>Week of <BriefWeekTime brief={previous} /></span>
              </ActionLink>
            ) : null}
            {next ? (
              <ActionLink href={buildPublishedBriefPath(next.slug)} variant="ghost" className="gap-1.5">
                <span>Week of <BriefWeekTime brief={next} /></span>
                <span aria-hidden="true">→</span>
              </ActionLink>
            ) : null}
          </div>
          {unpublished.map((line) => (
            <p key={line} className="text-fluid-sm text-slate-400" data-unpublished-weeks>
              {line}
            </p>
          ))}
        </nav>
      ) : null}

      {/* No closing row of buttons (2026-11-11): "This week's brief" was the second link
          to / on the page after "Read this week's guidance", "All past guidance" was the
          breadcrumb's History, and "About Whether" the header's About. */}

      {/* A shared brief used to be a dead end: the recipient got the citation
          and nothing that brought next Monday's call to them. */}
      {/* The one-field form under "What changed" links here for alerts only or Slack. */}
      <div id="monday-email-options" data-print-hide>
        <SubscribeForm />
        {/* The other way a week reaches a reader who did not come looking: Google shows a
            preferred source's pages more often in that reader's Top Stories. */}
        <p className="mt-3 text-fluid-sm text-slate-400" data-preferred-source>
          Reading on Google instead?{" "}
          <ActionLink href={googlePreferredSourceUrl} variant="inline" target="_blank" rel="noreferrer">
            Add Whether as a preferred source
          </ActionLink>{" "}
          and its weekly briefs show up more often in your Top Stories.
        </p>
      </div>
    </ContentPageShell>
  );
}
