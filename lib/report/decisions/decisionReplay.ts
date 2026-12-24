/**
 * Past decisions, put back in the month they were made and read against the lines (issue 1782).
 *
 * The reader types decisions with dates and what they cost. For each one this says whether that area
 * was on hold then, since when, when its restart lines were next met, and what the first year's cost
 * would have been for the months in between. No model, no network, no server: the month-end record
 * comes in as an argument and the words stay in the browser.
 *
 * - The reading used is the last month-end before the decision's month (before the quarter, for a
 *   quarter), so nothing is judged on a month nobody had seen yet.
 * - The record is today's formula run over past months. Whether published no guidance then.
 * - A hold starts when a pause line is crossed and lasts until every restart line is met, which is
 *   what the rules ask for. A month between the two stays on hold.
 * - It counts cash that would have been spent later. It says nothing about what the hire, the lease
 *   or the new market earned, because the reader gave no figure for that.
 */
import { DECISION_ACTION_AREA } from "../../decisionShieldConfig";
import { extractPlanCommitments, type DecisionAction } from "../../decisionShield";
import { formatMonthLongYearUtc } from "../../formatters";
import { formatCommitmentUsd } from "../../planCommitment";
import { DEFAULT_THRESHOLDS } from "../../regimeEngineCore";
import type { RegimeKey } from "../../regimeEngine";
import { buildCanonicalBoundedDecisionRules, decisionAreaLabel, isRuleConditionMet, type DecisionArea } from "./boundedDecisionRules";

/** The part of a month-end record row the replay reads (`/history/record.json`). */
export type ReplayMonth = {
  recordDate: string;
  regime: RegimeKey;
  fundingPressure: number;
  riskAppetite: number;
};

/** A stretch in which one area was on hold. `end` is the month-end whose reading met the restart lines, or null while it runs. */
type Hold = { start: string; end: string | null; crossed: string[] };

export type ReplayedDecision = {
  /** The reader's words, without the date. */
  text: string;
  /** "Q3 2021", "November 2021". */
  when: string;
  area: DecisionArea | null;
  /**
   * - `held`: a new commitment made while its area was on hold.
   * - `open`: a new commitment made while it was not.
   * - `cut-during-hold`: a pause or cut made while the area was on hold.
   * - `cut-while-open`: a pause or cut made while it was not.
   * - `ungraded`: no area covers it, or the record has no month before it.
   */
  outcome: "held" | "open" | "cut-during-hold" | "cut-while-open" | "ungraded";
  /** The month-end read, or null when the record starts later. */
  readingDate: string | null;
  firstYearUsd: number | null;
  /** Months from the decision to the reading that met the restart lines, or to the last reading while the hold runs. */
  monthsToRestart: number | null;
  /** First-year cost not yet spent had the commitment waited. Null when it wasn't held or had no price. */
  keptUsd: number | null;
  /** What happened, in one or two sentences. */
  finding: string;
};

export type DecisionReplay = {
  decisions: ReplayedDecision[];
  /** Lines with no month or quarter the reader could be held to. */
  undated: string[];
  /** Lines past `MAX_DECISIONS`, not read. */
  skipped: number;
  heldCount: number;
  /** New commitments that could be read against an area. */
  gradedCount: number;
  keptUsd: number;
  /** `keptUsd` over the monthly burn given, or null without one. */
  keptMonths: number | null;
  summary: string;
};

const MAX_DECISIONS = 40;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_NAME =
  "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const YEAR = "(?:19|20)\\d{2}";

type DecisionDate = { year: number; /** 1 to 12: the first month the decision could have been made in. */ month: number; label: string };

type DatePattern = { pattern: RegExp; read: (match: RegExpExecArray) => DecisionDate | null };

const monthDate = (year: number, month: number): DecisionDate | null =>
  month >= 1 && month <= 12
    ? { year, month, label: formatMonthLongYearUtc(year, month) }
    : null;

const quarterDate = (year: number, quarter: number): DecisionDate => ({ year, month: quarter * 3 - 2, label: `Q${quarter} ${year}` });

const monthNumber = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

/* A bare year is left out on purpose: "2022" could be either side of the hold that began that spring.
   So is 3/4/2022, which two halves of the world read as different months. */
const DATE_PATTERNS: readonly DatePattern[] = [
  { pattern: new RegExp(`\\bQ([1-4])[\\s,]*(${YEAR})\\b`, "i"), read: ([, quarter, year]) => quarterDate(Number(year), Number(quarter)) },
  { pattern: new RegExp(`\\b(${YEAR})[\\s-]*Q([1-4])\\b`, "i"), read: ([, year, quarter]) => quarterDate(Number(year), Number(quarter)) },
  { pattern: new RegExp(`\\b(${MONTH_NAME})\\.?(?:\\s+\\d{1,2})?[\\s,]+(${YEAR})\\b`, "i"), read: ([, name = "", year]) => monthDate(Number(year), monthNumber(name)) },
  { pattern: new RegExp(`\\b(${YEAR})-(\\d{1,2})(?:-\\d{1,2})?\\b`), read: ([, year, month]) => monthDate(Number(year), Number(month)) },
  { pattern: new RegExp(`(?<![\\d/])(\\d{1,2})/(${YEAR})\\b`), read: ([, month, year]) => monthDate(Number(year), Number(month)) },
];

/** The date a line names and the line without it, or null when it names no month or quarter. */
const readDatedLine = (line: string): { date: DecisionDate; text: string } | null => {
  for (const { pattern, read } of DATE_PATTERNS) {
    const match = pattern.exec(line);
    const date = match ? read(match) : null;
    if (!match || !date) continue;
    const before = line.slice(0, match.index).replace(/[\s,;:(–—-]*(?:\b(?:in|on|during|since|from|by|around))?\s*$/i, "");
    const after = line.slice(match.index + match[0].length).replace(/^[\s,;:).–—-]+/, "");
    return { date, text: [before, after].filter(Boolean).join(" ").replace(/^[\s,;:*•–—-]+/, "").trim() };
  }
  return null;
};

/* The plan reader knows plans, so it expects "acquire". A log of decisions says "acquired". */
const PAST_TENSE: Record<string, string> = {
  acquired: "acquire", bought: "buy", expanded: "expand", entered: "enter", rewrote: "rewrite",
  rebuilt: "rebuild", recruited: "recruit", brought: "bring", added: "add", grew: "grow",
};
const asPlan = (text: string) => text.replace(/\b[a-z]+\b/gi, (word) => PAST_TENSE[word.toLowerCase()] ?? word);

const monthIndexOf = (recordDate: string) => Number(recordDate.slice(0, 4)) * 12 + Number(recordDate.slice(5, 7)) - 1;

const nameMonth = (recordDate: string) => formatMonthLongYearUtc(Number(recordDate.slice(0, 4)), Number(recordDate.slice(5, 7)));

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** Every stretch an area was on hold, oldest first. */
const readHolds = (months: readonly ReplayMonth[], area: DecisionArea): Hold[] => {
  const holds: Hold[] = [];
  let current: Hold | null = null;
  for (const { recordDate, regime, fundingPressure, riskAppetite } of months) {
    const scores = { tightness: fundingPressure, riskAppetite };
    const rule = buildCanonicalBoundedDecisionRules({ regime, thresholds: DEFAULT_THRESHOLDS, scores }).find((candidate) => candidate.area === area);
    if (!rule) continue;
    const isMet = (condition: (typeof rule.pause.conditions)[number]) => isRuleConditionMet(condition, scores[condition.metric]);
    const crossed = rule.pause.conditions.filter(isMet);
    if (current === null) {
      if (crossed.length === 0) continue;
      current = { start: recordDate, end: null, crossed: crossed.map((condition) => condition.label) };
      holds.push(current);
    } else if (crossed.length === 0 && rule.resume.conditions.every(isMet)) {
      current.end = recordDate;
      current = null;
    }
  }
  return holds;
};

type ReplayContext = {
  months: readonly ReplayMonth[];
  holdsFor: (area: DecisionArea) => Hold[];
};

const ungraded = (text: string, when: string, finding: string, area: DecisionArea | null = null): ReplayedDecision => ({
  text, when, area, outcome: "ungraded", readingDate: null, firstYearUsd: null, monthsToRestart: null, keptUsd: null, finding,
});

const areaFor = (action: DecisionAction | null) => (action === null ? null : DECISION_ACTION_AREA[action]);

const replayCommitment = (
  { text, date, area, isCut, firstYearUsd }: { text: string; date: DecisionDate; area: DecisionArea | null; isCut: boolean; firstYearUsd: number | null },
  { months, holdsFor }: ReplayContext,
): ReplayedDecision => {
  const when = date.label;
  if (area === null) {
    return ungraded(text, when, "Not checked: we can only check hires, leases, cloud spend, acquisitions, new markets and rewrites.");
  }
  const decidedAt = date.year * 12 + date.month - 1;
  const reading = months.findLast((month) => monthIndexOf(month.recordDate) < decidedAt);
  const latest = months.at(-1);
  if (!reading || !latest) return ungraded(text, when, "Not checked: our record doesn't go back that far.", area);
  if (decidedAt > monthIndexOf(latest.recordDate) + 1) {
    return ungraded(text, when, `Not checked: our record ends in ${nameMonth(latest.recordDate)}.`, area);
  }

  const label = decisionAreaLabel(area);
  const holds = holdsFor(area);
  const hold = holds.find(({ start, end }) => start <= reading.recordDate && (end === null || end > reading.recordDate));
  const shared = { text, when, area, readingDate: reading.recordDate, firstYearUsd };

  if (!hold) {
    const next = holds.find(({ start }) => start > reading.recordDate);
    const later = next
      ? `The next hold on ${label.toLowerCase()} began in ${nameMonth(next.start)}, ${plural(Math.max(monthIndexOf(next.start) - decidedAt, 0), "month")} later.`
      : `There's been no hold on ${label.toLowerCase()} since.`;
    return {
      ...shared,
      outcome: isCut ? "cut-while-open" : "open",
      monthsToRestart: null,
      keptUsd: null,
      finding: later,
    };
  }

  const heldFor = decidedAt - monthIndexOf(hold.start);
  const since = `${label} had been on hold since ${nameMonth(hold.start)} (${hold.crossed.join(", ")})`;
  if (isCut) {
    return { ...shared, outcome: "cut-during-hold", monthsToRestart: null, keptUsd: null, finding: `${since}. This came ${plural(heldFor, "month")} later.` };
  }
  const monthsToRestart = Math.max(monthIndexOf(hold.end ?? latest.recordDate) - decidedAt + 1, 0);
  const restart = hold.end
    ? `By our rules, it could restart in ${nameMonth(hold.end)}.`
    : `By our rules, it still couldn't restart in ${nameMonth(latest.recordDate)}.`;
  const keptUsd = firstYearUsd === null ? null : Math.round((firstYearUsd * Math.min(monthsToRestart, 12)) / 12);
  const money = keptUsd === null
    ? " Add what it cost to see how much cash waiting would have kept."
    : keptUsd === firstYearUsd
      ? ` Waiting would have kept its whole first-year cost of ${formatCommitmentUsd(keptUsd)} in the bank.`
      : ` Waiting would have kept ${formatCommitmentUsd(keptUsd)} of its ${formatCommitmentUsd(firstYearUsd ?? 0)} first-year cost in the bank.`;
  return { ...shared, outcome: "held", monthsToRestart, keptUsd, finding: `${since}. ${restart}${money}` };
};

const formatMonths = (months: number) => (months >= 10 ? `${Math.round(months)}` : `${Math.round(months * 10) / 10}`);

const summarize = ({ gradedCount, heldCount, keptUsd, keptMonths }: Pick<DecisionReplay, "gradedCount" | "heldCount" | "keptUsd" | "keptMonths">) => {
  if (gradedCount === 0) return "None of these is a new commitment our rules cover.";
  const count = heldCount === 0
    ? `None of the ${plural(gradedCount, "commitment")} was made while its area was on hold.`
    : `${heldCount} of ${plural(gradedCount, "commitment")} ${heldCount === 1 ? "was" : "were"} made while the area was on hold.`;
  if (keptUsd === 0) return count;
  const runway = keptMonths === null ? "" : `, about ${formatMonths(keptMonths)} months of runway at the monthly burn you gave`;
  return `${count} Waiting until our rules allowed a restart would have kept ${formatCommitmentUsd(keptUsd)} in the bank through the first year${runway}.`;
};

/** Reads a log of dated decisions, one a line, against the month-end record. */
export const replayDecisions = (
  { log, monthlyBurnUsd, months }: { log: string; monthlyBurnUsd?: number | undefined; months: readonly ReplayMonth[] },
): DecisionReplay => {
  const ordered = [...months].sort((a, b) => a.recordDate.localeCompare(b.recordDate));
  const cache = new Map<DecisionArea, Hold[]>();
  const holdsFor = (area: DecisionArea) => {
    const known = cache.get(area) ?? readHolds(ordered, area);
    cache.set(area, known);
    return known;
  };

  const lines = log.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const undated: string[] = [];
  const decisions: ReplayedDecision[] = [];
  for (const line of lines.slice(0, MAX_DECISIONS)) {
    const dated = readDatedLine(line);
    if (!dated || dated.text === "") {
      undated.push(line);
      continue;
    }
    const commitments = extractPlanCommitments(asPlan(dated.text));
    for (const { text, action, direction, commitment } of commitments) {
      decisions.push(replayCommitment(
        /* One commitment keeps the reader's own words, not the present tense it was read in. */
        { text: commitments.length === 1 ? dated.text : text, date: dated.date, area: areaFor(action), isCut: direction === "REDUCE", firstYearUsd: commitment.annualUsd },
        { months: ordered, holdsFor },
      ));
    }
  }

  const gradedCount = decisions.filter(({ outcome }) => outcome === "held" || outcome === "open").length;
  const heldCount = decisions.filter(({ outcome }) => outcome === "held").length;
  const keptUsd = decisions.reduce((sum, decision) => sum + (decision.keptUsd ?? 0), 0);
  const keptMonths = monthlyBurnUsd && keptUsd > 0 ? keptUsd / monthlyBurnUsd : null;
  return {
    decisions, undated, skipped: Math.max(lines.length - MAX_DECISIONS, 0), heldCount, gradedCount, keptUsd, keptMonths,
    summary: summarize({ gradedCount, heldCount, keptUsd, keptMonths }),
  };
};

/** What the figures do and don't say. Shown under the result and carried in the copied review. */
export const REPLAY_LIMITS =
  "These months are scored with today's formula, and for months before our first brief nobody was sent this guidance. We checked each decision against the last month-end before it, and counted a hold until every restart line was met. The cash is first-year cost, spread evenly over twelve months, that you wouldn't have spent yet. We didn't count what the decision earned.";

const OUTCOME_LABELS: Record<ReplayedDecision["outcome"], string> = {
  held: "On hold", open: "Not on hold", "cut-during-hold": "Cut during a hold", "cut-while-open": "Cut with no hold", ungraded: "Not checked",
};

export const replayOutcomeLabel = (outcome: ReplayedDecision["outcome"]) => OUTCOME_LABELS[outcome];

/** The replay as text for a board or investor update. */
export const buildReplayReview = (replay: DecisionReplay, recordUrl: string): string =>
  [
    "# Past decisions checked against our rules",
    "",
    replay.summary,
    "",
    ...replay.decisions.map(({ when, text, outcome, finding }) => `- **${when}: ${text}** (${OUTCOME_LABELS[outcome].toLowerCase()}). ${finding}`),
    "",
    `How we checked: ${REPLAY_LIMITS}`,
    "",
    `Month-end record: ${recordUrl}`,
  ].join("\n");
