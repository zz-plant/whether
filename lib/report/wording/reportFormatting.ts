import { FALLBACK_PAUSE_THRESHOLD } from "./reportCopy";
import type { RegimeAssessment, RegimeKey } from "../../regimeEngine";
import type { SourceFreshnessStatus } from "../data/sourceHealth";
import { formatScoreValue, formatThresholdNumber } from "../../formatters";
import { REGIME_LABELS, getRegimePublicLabel, isRegimeKey } from "../../regimePresentation";
import { regimeAcrossLine } from "../../regimePhaseSpace";
import { CLEAR_OF_LINE_POINTS } from "../../regimeEngineCore";
import { DECISION_CONTRACT_LABELS } from "./reportCopy";
/* Value import against a type-only back-edge: `signalTranslations` imports
   `RegimeSignalKey` from this module with `import type`, which erases, so this
   is not a runtime cycle. */
import { regimeSignalLabel } from "./signalTranslations";

export type RegimeSignalKey = "tightness" | "riskAppetite" | "baseRate" | "curveSlope";

type DecisionPhraseTriplet = {
  action: string;
  threshold: string;
  reversal: string;
};

// action/threshold/reversal are the contract's imperative forms — read them
// from the one vocabulary rather than restating them. call/evidence are this
// surface's own words and have no slot in DECISION_CONTRACT_LABELS.
export const publicDecisionLabels = {
  call: "Guidance",
  action: DECISION_CONTRACT_LABELS.action.doNow,
  threshold: DECISION_CONTRACT_LABELS.threshold.pauseIf,
  reversal: DECISION_CONTRACT_LABELS.reversal.resumeWhen,
  evidence: "Evidence",
} as const;

const boundedDecisionPhraseFallbacks: DecisionPhraseTriplet = {
  action: "Stage approvals",
  threshold: FALLBACK_PAUSE_THRESHOLD,
  reversal: "Restart once conditions recover",
};

/** The one table, re-exported under the name this module's callers already use. */
export const regimeSignalLabelByKey: Record<RegimeSignalKey, string> = regimeSignalLabel;

/**
 * "Sunny — hold the pace" without saying "Sunny" twice: a headline that already
 * leads with the conditions label stands alone. The feed and the OG images each
/**
 * A change of conditions, or a crossed call-change line, between the earlier
 * reading and this one. The earlier reading needs only its conditions and its
 * two scores, so a published brief serves as well as a full assessment; both
 * readings are judged against today's lines.
 */
export const buildRegimeAlert = (
  current: RegimeAssessment,
  previous: Pick<RegimeAssessment, "regime"> & { scores: Pick<RegimeAssessment["scores"], "tightness" | "riskAppetite"> },
  currentRecordDate: string,
  previousRecordDate: string
) => {
  const tightnessThreshold = current.thresholds.tightnessRegime;
  const riskThreshold = current.thresholds.riskAppetiteRegime;
  const wasTight = previous.scores.tightness > tightnessThreshold;
  const isTight = current.scores.tightness > tightnessThreshold;
  const wasBrave = previous.scores.riskAppetite > riskThreshold;
  const isBrave = current.scores.riskAppetite > riskThreshold;
  const regimeChanged = current.regime !== previous.regime;
  const thresholdCrossed = wasTight !== isTight || wasBrave !== isBrave;
  const reasons: string[] = [];

  if (!regimeChanged && !thresholdCrossed) {
    return null;
  }

  if (wasTight !== isTight) {
    reasons.push(
      `Funding pressure crossed ${isTight ? "above" : "below"} ${formatThresholdNumber(tightnessThreshold)}.`
    );
  }
  if (wasBrave !== isBrave) {
    reasons.push(
      `Risk appetite crossed ${isBrave ? "above" : "below"} ${formatThresholdNumber(riskThreshold)}.`
    );
  }
  if (reasons.length === 0) {
    reasons.push(
      `Funding pressure moved ${formatScoreValue(previous.scores.tightness)} → ${formatScoreValue(current.scores.tightness)} ` +
        `and risk appetite moved ${formatScoreValue(previous.scores.riskAppetite)} → ${formatScoreValue(current.scores.riskAppetite)}, ` +
        "enough to change conditions."
    );
  }

  return {
    changed: regimeChanged,
    currentRegime: current.regime,
    previousRegime: previous.regime,
    currentRecordDate,
    previousRecordDate,
    reasons,
    summary: `Conditions moved from ${REGIME_LABELS[previous.regime]} to ${REGIME_LABELS[current.regime]}.`,
  };
};

/*
 * The margin (2026-10-09). The engine and the API call it `confidence`, and every
 * page printed "Confidence: Low" — beside "Freeze new commitments", which read as
 * the product doubting its own advice. /calibration shows what the number is: how
 * far the scores sit from the line where conditions change, not a probability, and
 * conditions held in most months at every distance. So a reader is shown the
 * distance, under its own name. Codes and API fields keep `confidence`.
 */
/** The label for what the API calls `confidence`. "Margin" until 2026-10-28, which a reader takes
 *  for a profit margin; the method pages still call the quantity the margin, glossed on first use. */
export const MARGIN_LABEL = "Room before a change";

/**
 * The label where the value names the change itself: "Next change: Cloudy if risk appetite rises
 * 3 pts" (2026-12-23). "Next change: plenty" says nothing, so a line that holds only the band
 * keeps `MARGIN_LABEL`, as a published week does.
 */
export const NEXT_CHANGE_LABEL = "Next change";

/*
 * The bands say how much room, not where the line is (2026-11-03). "Close to /
 * Within reach of / Clear of the line" put "the line" on every stamp, strip and
 * paste, after a label that already said "Room before a change". The band is the
 * label's answer, so it is printed after it: "Room before a change: plenty".
 */
const marginBandWords: Record<"LOW" | "MED" | "HIGH", string> = {
  LOW: "Little",
  MED: "Some",
  HIGH: "Plenty",
};

const marginPlainLabels: Record<"LOW" | "MED" | "HIGH", string> = {
  LOW: "Little room before conditions change (stage decisions)",
  MED: "Some room before conditions change",
  HIGH: "Plenty of room before conditions change",
};

/** The band under its label, for a meta line that runs facts together, or anywhere the band stands alone: "Room before a change: little". */
export const formatMarginStamp = (confidence: string): string =>
  `${MARGIN_LABEL}: ${formatMarginBand(confidence).toLowerCase()}`;

const pointsWord = (points: number) => `${points} ${points === 1 ? "pt" : "pts"}`;

/** The room before a change as a page prints it: the nearer score, its points, and which way it has to move. */
export type MarginReading = {
  signal: "tightness" | "riskAppetite";
  points: number;
  /** Whether that score sits under its line. Absent where the caller does not know; the move is then left unsaid. */
  belowLine?: boolean;
  /** The other score is past its own line too (`isOtherScoreAcross`), so this one's move alone names the wrong conditions. */
  otherAcross?: boolean;
};

/* Which way the score has to go for conditions to leave this regime by that line. */
const leavesByRising = (regime: RegimeKey, signal: MarginReading["signal"]): boolean =>
  signal === "tightness" ? regime === "EXPANSION" || regime === "VOLATILE" : regime === "SCARCITY" || regime === "VOLATILE";

/** Whether the score the margin is not measured on already sits past its line, for the conditions published. */
export const isOtherScoreAcross = (
  regime: string | undefined,
  signal: MarginReading["signal"],
  scores: { tightness: number; riskAppetite: number },
  thresholds: { tightnessRegime: number; riskAppetiteRegime: number },
): boolean => {
  if (!regime || !isRegimeKey(regime)) return false;
  const other = signal === "tightness" ? "riskAppetite" : "tightness";
  const above = other === "tightness" ? scores.tightness > thresholds.tightnessRegime : scores.riskAppetite > thresholds.riskAppetiteRegime;
  return above === leavesByRising(regime, other);
};

/**
 * The room before a change as the move that uses it up: "Cloudy if risk appetite rises 3 pts"
 * (2026-12-22). What conditions would become, on which score, which way and by how much.
 *
 * It read "A common risk-appetite move from Cloudy" in the trust strip and "3 pts from Cloudy" in
 * the running head: the first gave no number and no direction, the second no score, and with two
 * scores that improve in opposite directions a reader could not tell what to watch.
 *
 * Null where the move can't be said: conditions unknown, which side of its line the score is on, or
 * the other score past its line too, where the change takes both and "Conditions change if" says so.
 * A score already over the line has the rest of the way to go, or, once it is far enough past, to hold.
 */
export const describeMoveToChange = (
  margin: MarginReading,
  regime: string | undefined,
  /** A paste lands where no page explains "pts", so it spells the word out. */
  distance: (points: number) => string = pointsWord,
): string | null => {
  if (!regime || !isRegimeKey(regime) || margin.belowLine === undefined || margin.otherAcross) return null;
  const across = getRegimePublicLabel(regimeAcrossLine(regime, margin.signal));
  const label = regimeSignalLabel[margin.signal].toLowerCase();
  const rises = leavesByRising(regime, margin.signal);
  /* To the score that changes conditions, not to the line (2026-12-30): "Cloudy if risk
     appetite rises 2 pts" was read at 48, and Cloudy starts at 56. */
  const crossed = margin.belowLine !== rises;
  const points = CLEAR_OF_LINE_POINTS + (crossed ? -margin.points : margin.points);
  return points > 0 ? `${across} if ${label} ${rises ? "rises" : "falls"} ${distance(points)}` : `${across} if ${label} holds`;
};

/** The margin with the score it is measured on, for the trust strip. Without the move, the score and its distance. */
export const formatMarginReading = (margin: MarginReading, regime?: string): string => {
  const move = describeMoveToChange(margin, regime);
  if (move) return move;
  const label = regimeSignalLabel[margin.signal];
  return margin.points === 0 ? `${label} on its line` : `${label} ${pointsWord(margin.points)} from its line`;
};

/** The nearest change for the running head, in the trust strip's own words, so the two match on one page. */
export const formatNearestChange = (margin: MarginReading | null | undefined, regime: string | undefined): string | null =>
  margin && regime && isRegimeKey(regime) ? formatMarginReading(margin, regime) : null;

/**
 * The one sentence for "how far is this signal from its line".
 *
 * Five builders used to write this independently — the homepage evidence list,
 * two interpretation views, the evidence rows and the Slack brief — each with
 * its own wording and precision. The command bar already shows the number
 * beside the posture map; every prose surface now states it the same way.
 */
export const formatBoundaryDistance = ({
  label,
  points,
  threshold,
}: {
  label: string;
  points: number;
  threshold: number;
}): string => `${label} is ${points.toFixed(1)} points from ${formatThresholdNumber(threshold)}.`;

export const formatConfidencePlainLabel = (confidence: "LOW" | "MED" | "HIGH"): string =>
  marginPlainLabels[confidence];

/**
 * The confidence reading as a reader meets it, not as the engine stores it.
 *
 * The chip beside the week switcher read `MED` — three letters, uppercase,
 * unexplained — on the one control whose job is telling a stranger how much to
 * trust the page they just landed on. `LOW` is worse: it is the state that most
 * needs to be understood and the one abbreviated hardest.
 *
 * Takes a widened `string` because the two surfaces that print it hold display
 * strings whose provenance the type system has lost, and one of them already
 * carried the phrase "High confidence" as its own fallback while the other
 * carried the code — the drift this collapses. An unrecognised value passes
 * through rather than being reshaped into a claim nothing produced.
 */
const isConfidenceCode = (value: string): value is "LOW" | "MED" | "HIGH" =>
  value === "LOW" || value === "MED" || value === "HIGH";

export const formatMarginBand = (confidence: string): string =>
  isConfidenceCode(confidence) ? marginBandWords[confidence] : confidence;

/**
 * The band with the score it is measured on, when the caller holds it: "Little
 * (risk appetite is 1 point from its line)", printed after its label. The points are that
 * score's own, so a reader can check them against the score printed beside it,
 * and spelled out, because a paste lands where no page explains "pts".
 */
export const formatMargin = (
  confidence: string,
  margin?: { signal: "tightness" | "riskAppetite"; points: number } | null,
): string => {
  const band = formatMarginBand(confidence);
  if (!margin) return band;
  const signal = regimeSignalLabel[margin.signal].toLowerCase();
  const distance =
    margin.points === 0
      ? `${signal} is on its line`
      : `${signal} is ${margin.points} ${margin.points === 1 ? "point" : "points"} from its line`;
  return `${band} (${distance})`;
};

/** Status tone for a confidence reading.
 *
 *  Takes the code, never the plain label. `app/trust/page.tsx` used to compare
 *  the prose from `formatConfidencePlainLabel` ("Medium (mixed signal
 *  reliability)") against "MED" and "HIGH": neither branch could ever match, so
 *  every confidence level — HIGH included — painted the alert tone on the page
 *  whose entire subject is how much to trust the call. Comparing a `string`
 *  against a literal type-checks, which is why the mistake was invisible; a
 *  parameter typed to the union rejects the plain label at the call site. */
export const resolveConfidenceTone = (
  confidence: "LOW" | "MED" | "HIGH",
): "positive" | "caution" | "alert" =>
  confidence === "HIGH" ? "positive" : confidence === "MED" ? "caution" : "alert";

export const formatRegimeSignalValue = (value: number | null, key: RegimeSignalKey): string => {
  if (value === null || Number.isNaN(value)) {
    return "—";
  }

  if (key === "tightness" || key === "riskAppetite") {
    return formatScoreValue(value);
  }

  /* Rates as they are quoted, 4.05 not 4.0: at one place the brief's chip read
     "3.9 → 4.0" beside a sentence saying the rate rose 0.2. */
  return value.toFixed(2);
};

export const formatTrendArrow = (delta: number | null): "↑" | "↓" | "→" => {
  if (delta === null || Number.isNaN(delta) || delta === 0) {
    return "→";
  }

  return delta > 0 ? "↑" : "↓";
};

/**
 * Normalizes a generated fragment into a standalone sentence: capitalized, with
 * terminal punctuation. Use this instead of splicing fragments into a carrier
 * sentence — lowercasing a clause and gluing it after "so …" produces
 * ungrammatical output whenever the fragment is itself a full sentence.
 */
const toSentence = (value: string | undefined | null): string => {
  const normalized = (value ?? "").replace(/\s+/g, " ").trim();
  if (!normalized) {
    return "";
  }

  const capitalized = `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}`;
  return /[.!?…]$/.test(capitalized) ? capitalized : `${capitalized}.`;
};

/** Joins already-complete sentences, dropping empties. */
export const joinSentences = (...parts: Array<string | undefined | null>): string =>
  parts.map(toSentence).filter((part) => part.length > 0).join(" ");

/**
 * The reading a line is already past, as its own sentence after the rule:
 * "Pause net-new hiring if funding pressure is above 76 or risk appetite falls
 * below 44. Funding pressure is 90 now." Until 2026-10-09 the reading sat inside
 * the rule as "(already true at 90)", and the change line carried "(90 today)"
 * after each score, so one sentence held two glosses of the same kind.
 */
export const formatReadingsNow = (readings: ReadonlyArray<{ label: string; value: string }>): string => {
  if (readings.length === 0) return "";
  const clauses = readings.map(({ label, value }, index) => {
    const name = index === 0 ? `${label.charAt(0).toUpperCase()}${label.slice(1)}` : label.toLowerCase();
    return `${name} is ${value}`;
  });
  return `${clauses.join(" and ")} now.`;
};

/** A sentence `formatReadingsNow` wrote: compaction keeps it with the rule it reports on. */
const READINGS_NOW_SOURCE = "[A-Z][a-z]*(?: [a-z]+)* is -?\\d+(?:\\.\\d+)?(?: and [a-z]+(?: [a-z]+)* is -?\\d+(?:\\.\\d+)?)* now";
const READINGS_NOW_SENTENCE = new RegExp(`^${READINGS_NOW_SOURCE}\\.?$`);
const TRAILING_READINGS_NOW = new RegExp(`\\s+${READINGS_NOW_SOURCE}\\.$`);

/** A rule sentence without its readings, for a surface that states the crossing itself. */
export const withoutReadingsNow = (text: string): string => text.replace(TRAILING_READINGS_NOW, "");

export const extractCompactClause = (value: string, fallback: string): string => {
  const normalized = value.trim();
  if (!normalized) {
    return fallback;
  }

  let boundaryIndex = -1;
  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index];
    if (character === ";") {
      boundaryIndex = index;
      break;
    }

    if (character !== ".") {
      continue;
    }

    const previousCharacter = normalized[index - 1] ?? "";
    const nextCharacter = normalized[index + 1] ?? "";
    const isDecimalPoint = /\d/.test(previousCharacter) && /\d/.test(nextCharacter);
    if (!isDecimalPoint) {
      boundaryIndex = index;
      break;
    }
  }

  const firstClause = boundaryIndex >= 0 ? normalized.slice(0, boundaryIndex) : normalized;
  /* The cut drops a rule's trailing sentences, except the one giving the reading
     of a line already met: without it a met line reads as a move still to come.
     That pair keeps its stops, since the clause is no longer the whole value. */
  const rest = boundaryIndex >= 0 && normalized[boundaryIndex] === "." ? normalized.slice(boundaryIndex + 1).trim() : "";
  if (firstClause.trim() && READINGS_NOW_SENTENCE.test(rest)) {
    return `${firstClause.trim()}. ${rest.replace(/\.?$/, ".")}`;
  }
  return (firstClause.trim() || fallback).replace(/\.$/, "");
};

const compactDecisionPhrase = ({
  value,
  fallback,
  stripPrefix,
}: {
  value: string;
  fallback: string;
  stripPrefix?: RegExp;
}): string => {
  const normalized = stripPrefix ? value.replace(stripPrefix, "") : value;
  return extractCompactClause(normalized, fallback);
};

const capitalizeFirst = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

/**
 * Rule sentences are written verb + object + condition ("Pause net-new hiring
 * if funding pressure rises above 76"). Under a slot label that already carries
 * the verb ("Pause if:", "Guardrail:") the object has to go too, or the row
 * reads "Pause if: net-new hiring if funding pressure…". The object is named by
 * the area heading the rule sits under, so only the condition survives here.
 */
const compactDecisionCondition = ({
  value,
  fallback,
  verbPrefix,
  conditionPrefix,
}: {
  value: string;
  fallback: string;
  verbPrefix: RegExp;
  conditionPrefix: RegExp;
}): string => {
  const stripped = conditionPrefix.test(value)
    ? value.replace(conditionPrefix, "")
    : value.replace(verbPrefix, "");
  const clause = extractCompactClause(stripped, fallback);
  return clause === fallback ? clause : capitalizeFirst(clause);
};

export const formatDecisionAction = (value: string, fallback = boundedDecisionPhraseFallbacks.action): string =>
  compactDecisionPhrase({ value, fallback });

export const formatDecisionThreshold = (value: string, fallback = boundedDecisionPhraseFallbacks.threshold): string =>
  compactDecisionCondition({
    value,
    fallback,
    verbPrefix: /^Pause\s+/i,
    conditionPrefix: /^Pause\s+(?:[^.;]*?\s+)?(?:if|when)\s+/i,
  });

export const formatDecisionReversal = (value: string, fallback = boundedDecisionPhraseFallbacks.reversal): string =>
  compactDecisionCondition({
    value,
    fallback,
    /* "Restart" since 2026-11-10, the restart line's verb; "Resume" stays matched for the
       published briefs, which stored it and are never edited. */
    verbPrefix: /^(?:Restart|Resume)\s+/i,
    conditionPrefix: /^(?:Restart|Resume)\s+(?:[^.;]*?\s+)?(?:when|once|after|if)\s+/i,
  });

export const formatDecisionTriplet = ({
  action,
  threshold,
  reversal,
  fallbacks = boundedDecisionPhraseFallbacks,
}: {
  action?: string;
  threshold?: string;
  reversal?: string;
  fallbacks?: DecisionPhraseTriplet;
}): DecisionPhraseTriplet => ({
  action: formatDecisionAction(action ?? "", fallbacks.action),
  threshold: formatDecisionThreshold(threshold ?? "", fallbacks.threshold),
  reversal: formatDecisionReversal(reversal ?? "", fallbacks.reversal),
});

export type CompactFreshnessMeta = {
  updatedAtLabel: string;
  confidenceCue: string;
  maxAge: "fresh" | "stale";
  freshnessStatus: SourceFreshnessStatus;
  mode: "live" | "cached" | "historical";
  timestamp: string | null;
  ageHours: number | null;
  line: string;
};

type TrustStripDisplay = {
  freshnessBadge: string;
  confidenceBadge: string;
  provenanceBadge: string;
  provenanceHref: "/signals";
  fallbackBadge: string | null;
  warningCopy: string | null;
  commitmentLabel: "Decision ready" | "Review before commitment";
  degraded: boolean;
};

export const buildCompactFreshnessMeta = ({
  updatedAtLabel,
  confidenceLabel,
  isFallbackSnapshot,
  isHistoricalSelection = false,
  now = new Date(),
  staleAfterHours = 6,
}: {
  updatedAtLabel: string;
  confidenceLabel: "HIGH" | "MED" | "LOW";
  isFallbackSnapshot: boolean;
  isHistoricalSelection?: boolean;
  now?: Date;
  staleAfterHours?: number;
}): CompactFreshnessMeta => {
  const normalizedUpdatedAt = updatedAtLabel.trim().length > 0 ? updatedAtLabel.trim() : "Unavailable";
  const timestamp = Date.parse(normalizedUpdatedAt);
  const hasParseableTimestamp = Number.isFinite(timestamp);
  const ageHours = hasParseableTimestamp ? Math.max(0, (now.getTime() - timestamp) / 3_600_000) : null;
  const staleByDate = normalizedUpdatedAt === "Unavailable" || ageHours === null;
  const staleByAge = ageHours !== null && ageHours > staleAfterHours;
  const maxAge: "fresh" | "stale" = isFallbackSnapshot || staleByDate || staleByAge ? "stale" : "fresh";
  const freshnessStatus: SourceFreshnessStatus = staleByDate
    ? "unknown"
    : staleByAge || isFallbackSnapshot
      ? "stale"
      : "fresh";
  const mode: "live" | "cached" | "historical" = isHistoricalSelection
    ? "historical"
    : isFallbackSnapshot
      ? "cached"
      : "live";
  /* The margin, where this said "high-reliability": the band measures distance from a change line, not reliability. */
  const confidenceCue = formatMarginStamp(confidenceLabel).toLowerCase();
  const fallbackCue = mode === "historical"
    ? "historical"
    : maxAge === "stale"
      ? "degraded"
      : "live";
  const ageCue = ageHours === null
    ? ""
    : ageHours < 1
      ? " (<1h old)"
      : ` (${Math.round(ageHours)}h old)`;

  return {
    updatedAtLabel: normalizedUpdatedAt,
    confidenceCue,
    maxAge,
    freshnessStatus,
    mode,
    timestamp: hasParseableTimestamp ? new Date(timestamp).toISOString() : null,
    ageHours,
    line: `Updated ${normalizedUpdatedAt}${ageCue} · ${fallbackCue} · ${confidenceCue}`,
  };
};

export const formatTrustStripDisplay = ({
  updatedAtLabel,
  confidenceLabel,
  isFallbackSnapshot,
  provenanceCount,
  now = new Date(),
  staleAfterHours = 6,
}: {
  updatedAtLabel: string;
  confidenceLabel: "HIGH" | "MED" | "LOW";
  isFallbackSnapshot: boolean;
  provenanceCount: number;
  now?: Date;
  staleAfterHours?: number;
}): TrustStripDisplay => {
  const freshness = buildCompactFreshnessMeta({
    updatedAtLabel,
    confidenceLabel,
    isFallbackSnapshot,
    now,
    staleAfterHours,
  });
  const freshnessBadge = freshness.updatedAtLabel === "Unavailable"
    ? "Freshness unavailable"
    : freshness.maxAge === "stale"
      ? "Freshness stale"
      : "Freshness fresh";
  const confidenceBadge = formatMarginBand(confidenceLabel);
  const safeProvenanceCount = Math.max(0, Math.round(provenanceCount));
  const provenanceBadge = `Sources ${safeProvenanceCount}`;
  const degraded = isFallbackSnapshot || freshness.maxAge === "stale";

  return {
    freshnessBadge,
    confidenceBadge,
    provenanceBadge,
    provenanceHref: "/signals",
    fallbackBadge: degraded ? "Fallback active" : null,
    warningCopy: degraded ? "Some inputs aren't fresh. Check them before you commit." : null,
    commitmentLabel: degraded ? "Review before commitment" : "Decision ready",
    degraded,
  };
};
