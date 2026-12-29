import { formatNumberWithUnit } from "../formatters";
import { weeklyHeadline } from "../report/data/reportEvidence";
import type { RegimeAssessment } from "../regimeEngine";
import { formatWeekAnswer, type BriefDocument } from "../report/brief/briefArtifact";
import { buildComplianceStamp } from "../exportNotices";
import { buildSharedCorridorRails, formatPointsToLine, selectPauseCondition, type ActionStripItem } from "../report/decisions/operatingCalls";
import { DECISION_CONTRACT_LABELS } from "../report/wording/reportCopy";
import { MARGIN_LABEL, formatDecisionReversal, formatDecisionThreshold, joinSentences, publicDecisionLabels } from "../report/wording/reportFormatting";
import { regimeSignalLabel } from "../report/wording/signalTranslations";
import { decisionAreaLabel, decisionAreaOrder } from "../report/decisions/boundedDecisionRules";
import { operatingLeverToDecisionArea } from "../report/decisions/businessAreaMap";
import { buildScoreMovementLine, buildScoreReferenceLines, type PreviousReading } from "./scoreReference";
import { areaLinesFromActionStrip, buildDecisionMovement } from "../report/changes/decisionMovement";
import { describeBaseRateSource, formatDocumentMargin, formatExportConfidence } from "./exportTerms";
import { describeNotCountedLine, NOT_COUNTED_REASON } from "../report/scores/scoringBasis";

/*
 * Every paste reads in the page's order: the call, what changed, what it
 * changes for you (one row per area, in the page's row order), what would
 * change the call, then sources. The headings are the page's own.
 *
 * Each builder here renders a `BriefDocument` (`lib/report/brief/briefDocument.ts`).
 * They used to take the assessment, the treasury record, the sensors and the
 * macro series, plus an options bag (`ExportLayerOptions`, with a
 * `ModeledExportDecisionPayload` inside it) carrying a fallback chain of its
 * own: the call from the stance line or the assessment's description, the
 * action from the lead area, the change line from the posture state. Every
 * caller filled a different part of it, so the Monday post, the GET route, the
 * weekly artifact script and /share printed four calls for one week.
 */
export const EXPORT_SECTION_HEADINGS = {
  changed: "What changed this week",
  areas: "What that changes for you",
} as const;

/** The curve reading's name on first use, per the vocabulary table in `lib/report/AGENTS.md`. */
export const RECESSION_GAUGE_LABEL = `${regimeSignalLabel.curveSlope} (10-year minus 2-year rate)`;
/** The stamp's margin note when no label was modeled: what the number measures. */
const CONFIDENCE_STAMP_NOTE = "how far the scores are from changing conditions";

const buildExportStamp = (document: BriefDocument, confidence: string) =>
  buildComplianceStamp({
    sourceLine: document.provenance.sourceUrl,
    timestamp: document.provenance.recordDate,
    confidence,
    basis: document.provenance.scoringBasis.sentence,
  });

type CallSlot = { label: string; value: string };

/**
 * Whether an area is on hold: the pause line it is judged by holds
 * (`selectPauseCondition`, the line the homepage's rows and ladder judge it by).
 * Only one side of a rule can change the area then — its restart line — and
 * only the pause line can for any other area, so a paste prints that side alone.
 */
const isOnHold = (item: ActionStripItem, scores: BriefDocument["readings"]["scores"]) =>
  selectPauseCondition(item.pauseConditions, scores)?.satisfied === true;

/**
 * The call's slots, in the order every paste prints them: the contract's call,
 * action and pause line (its condition only, as the email prints it), the
 * restart line, and where conditions change. The restart line is the lead area's
 * while that area is on hold, then a stage's discipline when one is chosen: both
 * say when a hold lifts. A lead area that is not on hold has none to lift, and
 * printed "Restart when … Funding pressure is 32 and risk appetite is 52 now."
 * beside a pause line 44 points off until 2026-11-03. A held call prints none,
 * because its change line is its one restart line (`applyStageToWeeklyCall`
 * keeps a stage's out for the same reason) and an area's would compete with it.
 */
/** The restart line beside the call, or null for a held call or a week with none. */
export const briefResumeLine = (document: BriefDocument): string | null => {
  const { slots } = document;
  if (slots.policyOverrideActive) return null;
  const lead = document.areaRows[0];
  const leadResume = lead && isOnHold(lead, document.readings.scores) ? lead.reversalCondition.trim() : undefined;
  const lines = [
    ...(leadResume ? [formatDecisionReversal(leadResume)] : []),
    ...(slots.resumeWhen ? [slots.resumeWhen] : []),
  ];
  return lines.length > 0 ? lines.join("; ") : null;
};

/**
 * The guidance as a paste leads with it: the week's headline action
 * (`weeklyHeadline`), opened by the week's direction when there is one. One
 * sentence of instruction, the same one the homepage h1, the frozen brief, the
 * Monday email and the share card lead with.
 *
 * It printed the action and then the call, so a paste carried two instructions
 * for one week ("Freeze new commitments and protect runway. Approve only
 * renewals…"), and the frozen brief printed them the other way round.
 */
export const formatGuidance = (
  slots: Pick<BriefDocument["slots"], "actionNow" | "currentCall"> & { policyOverrideActive?: boolean },
): string =>
  joinSentences(weeklyHeadline(slots).composed);

const briefCallSlots = (document: BriefDocument): CallSlot[] => {
  const { slots } = document;
  const resumeLine = briefResumeLine(document);
  return [
    { label: publicDecisionLabels.call, value: formatGuidance(slots) },
    { label: publicDecisionLabels.threshold, value: slots.pauseIf },
    ...(resumeLine ? [{ label: publicDecisionLabels.reversal, value: resumeLine }] : []),
    { label: DECISION_CONTRACT_LABELS.watch.postureFlips, value: slots.callChangesIf },
  ];
};

/** The call itself: the slots every surface prints first. */
export const buildCallLines = (document: BriefDocument) =>
  briefCallSlots(document).map(({ label, value }) => `• ${label}: ${value}`);

const areaOrderIndex = (item: ActionStripItem) => decisionAreaOrder.indexOf(operatingLeverToDecisionArea[item.lever]);

/**
 * One row per decision area, in the page's row order (`decisionAreaOrder`),
 * each with its rule, the one side of it that can change the area with a
 * distance (its restart line on hold, else its pause line), and its timing.
 * The rows used to follow the model's priority order and skip the lead item,
 * so a reader who checks Fundraising every Monday found it in a different
 * place in every paste — and never in the same place as on the page.
 */
export const buildAreaRowLines = (document: BriefDocument) =>
  [...document.areaRows]
    .sort((left, right) => areaOrderIndex(left) - areaOrderIndex(right))
    .flatMap((item) => [
      `• ${decisionAreaLabel(operatingLeverToDecisionArea[item.lever])}: ${item.areaActionNow}`,
      isOnHold(item, document.readings.scores)
        ? `  ${publicDecisionLabels.reversal}: ${formatItemLines(item, "resume")}`
        : `  ${publicDecisionLabels.threshold}: ${formatItemLines(item, "pause")}`,
      ...(item.holdLimit ? [`  ${item.holdLimit}`] : []),
      ...(item.latencyLine ? [`  ${DECISION_CONTRACT_LABELS.timing.latency}: ${item.latencyLine}`] : []),
    ]);

/**
 * A lever's lines as `Funding pressure > 76 (44 pts away)`, or its sentence
 * when it carries no numeric line.
 */
const formatItemLines = (item: ActionStripItem, kind: "pause" | "resume") => {
  const lines = kind === "pause" ? item.pauseConditions : item.resumeConditions;
  const nearest = kind === "pause" ? item.nearestPause : item.bindingResume;
  const qualifier = kind === "pause" ? item.pauseQualifier : item.resumeQualifier;
  if (!lines || lines.length === 0) {
    return kind === "pause" ? formatDecisionThreshold(item.triggerThreshold) : formatDecisionReversal(item.reversalCondition);
  }
  return [
    ...lines.map((line) =>
      nearest && nearest.metric === line.metric && nearest.value === line.value
        ? `${line.label} (${formatPointsToLine(nearest.pointsToLine, kind, nearest.satisfied)})`
        : line.label,
    ),
    // The qualifier is part of the rule, not decoration: "or two consecutive
    // weaker weekly reads print" is a second way the pause fires.
    ...(qualifier ? [qualifier] : []),
  ].join(` ${kind === "pause" ? "or" : "and"} `);
};

/**
 * The readings against their lines, one line per score, in the shape every
 * export and the page's `ScoreCell` share (`lib/export/scoreReference.ts`),
 * then one line saying what the scores' moves are made of when the week has a
 * split to print. The sentences elsewhere in the brief say the rule; this says
 * where the reading sits against it, so nobody pastes a paragraph to answer
 * "how close".
 *
 * "Last week" prints only from `previousScores`. An earlier version read
 * `diagnostics.tightnessDelta` as a weekly move, and that field was a distance
 * from the regime threshold — so an unchanged week still claimed one.
 *
 * Takes the reading rather than the document because the plan page prints the
 * same lines above its own picker from the report read.
 */
/** What the week did to the decisions against the earlier reading ("Since Sep 30, conditions changed …"); null without one. */
const weekChangeLine = (
  reading: { scores: { tightness: number; riskAppetite: number }; thresholds: RegimeAssessment["thresholds"]; regime: RegimeAssessment["regime"] },
  items: readonly ActionStripItem[],
  previous: PreviousReading | null,
): string | null =>
  buildDecisionMovement({
    scores: { tightness: reading.scores.tightness, riskAppetite: reading.scores.riskAppetite },
    previous,
    thresholds: reading.thresholds,
    regime: reading.regime,
    areas: areaLinesFromActionStrip(items),
  })?.sentence ?? null;

/**
 * The document's "What changed this week" lead, the line every paste opens that
 * section with. The Monday email prints it too: it listed the two scores and said
 * nothing about what moved, or since when.
 */
export const briefWeekChangeLine = (document: BriefDocument): string | null =>
  weekChangeLine(
    { scores: document.readings.scores, thresholds: document.readings.thresholds, regime: document.conditions.regime },
    document.areaRows,
    document.readings.previous,
  );

/**
 * Whether the document's week is quiet (2026-11-03): an earlier reading was compared,
 * no area paused or restarted, the conditions held, the room before a change is
 * plenty, and the guidance is not on hold. Most Mondays are (seven changes in 177 months), and on them the Monday email
 * leaves out the two readings and their basis, which say again what held. The homepage
 * folds the same sections on the same kind of week (`quietWeek` in `app/homePageTrust.ts`).
 */
export const briefIsQuietWeek = (document: BriefDocument): boolean => {
  const movement = buildDecisionMovement({
    scores: { tightness: document.readings.scores.tightness, riskAppetite: document.readings.scores.riskAppetite },
    previous: document.readings.previous,
    thresholds: document.readings.thresholds,
    regime: document.conditions.regime,
    areas: areaLinesFromActionStrip(document.areaRows),
  });
  /* Not a held week: the guidance is on hold because of the readings, and they are what explains it. */
  if (document.slots.policyOverrideActive) return false;
  /* Nor a week whose conditions changed, even when the sentence could not name the pair. */
  if (document.readings.previous?.regimeChanged === true) return false;
  return movement !== null && movement.moved.length === 0 && movement.conditions === null && document.confidence === "HIGH";
};

const buildReadingLines = (
  reading: {
    scores: { tightness: number; riskAppetite: number };
    thresholds: RegimeAssessment["thresholds"];
    regime: RegimeAssessment["regime"];
  },
  options: {
    actionStripItems?: readonly ActionStripItem[];
    previousScores?: PreviousReading | null;
    /** What each score leaves out (`describeNotCountedLine`), after what moved it. */
    notCountedLine?: string | null;
  } = {},
): string[] => {
  const items = options.actionStripItems ?? [];
  const scores = { tightness: reading.scores.tightness, riskAppetite: reading.scores.riskAppetite };
  const previous = options.previousScores ?? null;
  const movementLine = buildScoreMovementLine(previous);
  /* What the week did to the decisions leads: the readings under it are the evidence,
     and a paste read by someone who never sees the page should get the consequence
     first. Absent, like the earlier reading it is measured against, without one. */
  const decisionLine = weekChangeLine(reading, items, previous);
  return [
    ...(decisionLine ? [decisionLine] : []),
    ...buildScoreReferenceLines({
      scores,
      thresholds: reading.thresholds,
      rails: buildSharedCorridorRails(items, scores),
      previous,
    }),
    ...(movementLine ? [movementLine] : []),
    ...(options.notCountedLine ? [options.notCountedLine] : []),
  ];
};

/** The document's readings against its own area rows and comparison. */
export const briefReadingLines = (document: BriefDocument) =>
  buildReadingLines(
    { scores: document.readings.scores, thresholds: document.readings.thresholds, regime: document.conditions.regime },
    {
      actionStripItems: document.areaRows,
      previousScores: document.readings.previous,
      notCountedLine: describeNotCountedLine(document.provenance.scoringBasis),
    },
  );

/*
 * One block, not two. The transmission check and the "false-signal warning"
 * both printed `failureModes[0].warning`, so a brief with a warning carried it
 * twice under two headers. No caller has passed a failure mode since, so the
 * block states what the confidence measures and where to look if it is wrong.
 *
 * The middle line is the contract's, which reads the confidence. It was "The
 * scores sit near a line; a small move could change conditions" every week,
 * including a High week twenty points from both lines, and the last line
 * opened "If it is:", a question the reader had not been asked.
 */
/*
 * The inputs the record cannot test are a reason the call could be wrong when
 * they would put a score past a line the published score is not past
 * (`ScoringBasis.warning`), so the block says what they would do, after the margin.
 */
const buildWhyThisCouldBeWrongBlock = (document: BriefDocument) => [
  "",
  "Why this could be wrong:",
  `• ${formatDocumentMargin(document)}`,
  ...(document.provenance.scoringBasis.warning
    ? [`• ${document.provenance.scoringBasis.warning} ${NOT_COUNTED_REASON}`]
    : []),
  `• ${document.slots.whyCouldBeWrong}`,
  `• How you'd know: watch "${DECISION_CONTRACT_LABELS.watch.postureFlips}" above, and the readings.`,
];

const buildCitationLines = (document: BriefDocument) => [
  `Treasury source: ${document.provenance.sourceUrl} (${document.provenance.recordDate})`,
  ...document.readings.macros.map((macro) => `${macro.label}: ${macro.sourceUrl} (${macro.record_date})`),
];

export const buildBoardSlideBullets = (document: BriefDocument) => {
  const areaRows = buildAreaRowLines(document);
  return [
    `Conditions: ${document.conditions.line}`,
    ...buildCallLines(document),
    "",
    `${EXPORT_SECTION_HEADINGS.changed}:`,
    ...briefReadingLines(document),
    ...document.readings.macros.map((macro) => `${macro.label}: ${formatNumberWithUnit(macro.value, macro.unit)}`),
    ...(areaRows.length > 0 ? ["", `${EXPORT_SECTION_HEADINGS.areas}:`, ...areaRows] : []),
    "",
    ...buildExportStamp(document, CONFIDENCE_STAMP_NOTE),
  ].join("\n");
};

/**
 * The weekly Slack brief: the Monday post, `GET /api/brief/slack` and the
 * weekly artifact script all print this, from the same document.
 *
 * A message, not a form (2026-11-25, docs/editorial-guardrails.md "Pastes are messages"):
 * it opens on the line the copied brief and the Monday email open on, "*This week
 * (Aug 28, 2026): put more into what's already working… Conditions are steady.*"
 * (`formatWeekAnswer`), and the title rides on the source line at the foot. It opened on
 * "Whether Weekly Brief — 2026-08-28" and then "• Guidance: …", a heading and a label
 * before the answer, in a channel between other people's messages.
 */
export const buildSlackBrief = (document: BriefDocument) => {
  const { readings } = document;
  const macroLines = readings.macros.map(
    (macro) => `• ${macro.label}: ${formatNumberWithUnit(macro.value, macro.unit)} · refreshed ${macro.record_date}`,
  );
  const areaRows = buildAreaRowLines(document);
  /* The guidance is the opening line; the lines it is bounded by follow under their labels. */
  const [guidance, ...boundingSlots] = briefCallSlots(document);
  const [stampLine, ...stampRest] = buildExportStamp(document, CONFIDENCE_STAMP_NOTE);

  /*
   * The page's order: the call, what changed, what that changes for you, what
   * would change the call, then sources. The readings and the rate inputs used
   * to lead, above the call they explain.
   */
  return [
    `*${formatWeekAnswer(guidance?.value ?? formatGuidance(document.slots), document.recordDateLabel)}*`,
    `Conditions: ${document.conditions.line}`,
    ...boundingSlots.map(({ label, value }) => `• ${label}: ${value}`),
    "",
    `${EXPORT_SECTION_HEADINGS.changed}:`,
    ...briefReadingLines(document),
    `${regimeSignalLabel.baseRate}: ${formatNumberWithUnit(readings.baseRate, "%")} (read from ${describeBaseRateSource(readings.baseRateUsed)})`,
    `${RECESSION_GAUGE_LABEL}: ${formatNumberWithUnit(readings.curveSlope, "%")}`,
    ...macroLines,
    ...(areaRows.length > 0 ? ["", `${EXPORT_SECTION_HEADINGS.areas}:`, ...areaRows] : []),
    "",
    "What to hold:",
    ...document.constraints.map((item) => `• ${item}`),
    ...buildWhyThisCouldBeWrongBlock(document),
    "",
    "Citations:",
    ...buildCitationLines(document),
    "",
    `Full brief: ${document.provenance.permalink}`,
    "",
    `Whether Weekly Brief · ${stampLine ?? ""}`,
    ...stampRest,
  ].join("\n");
};

/**
 * The dated reference the answer pages print under their own reading. It reads
 * the document's fields rather than the assessment, the treasury record and a
 * label of the caller's choosing, so the confidence is the published one and
 * the conditions carry the brief's own label. The share formats' citation is
 * the document's (`formatBriefArtifact(document, "citation")`); /share offered
 * both, two citations for one week, and offers that one now.
 */
export const buildCallCitation = ({
  conditions,
  confidence,
  provenance,
}: {
  conditions: Pick<BriefDocument["conditions"], "line">;
  confidence: BriefDocument["confidence"];
  provenance: Pick<BriefDocument["provenance"], "sourceUrl" | "recordDate" | "permalink">;
}) => [
  `Whether Weekly Brief — ${provenance.recordDate}`,
  `Conditions: ${conditions.line}`,
  `${MARGIN_LABEL}: ${formatExportConfidence(confidence).toLowerCase()} (${CONFIDENCE_STAMP_NOTE})`,
  `Source note: ${provenance.sourceUrl}`,
  `Full brief: ${provenance.permalink}`,
].join("\n");
