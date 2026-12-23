import type { RegimeAssessment, RegimeThresholds } from "../../lib/regimeEngine";
import { DEFAULT_THRESHOLDS } from "../../lib/regimeEngine";
import type { TimeMachineRegimeEntry } from "../../lib/timeMachine/timeMachineCache";
import type { ComparisonBasis } from "../../lib/report/comparisonBasis";
import type { SignalReferenceRow } from "../../lib/report/evidenceReaderModel";
import type { SourceBoardRow } from "../../lib/report/sourceHealth";
import {
  describeConditionChanges,
  formatChangeLines,
  summarizeConditionRuns,
} from "../../lib/report/evidenceInstrumentSummaries";
import { describeLinesAndInputsAnswer, hasCustomLines, type InputChoiceModel } from "../../lib/report/countedInputs";

/**
 * The questions `/signals` asks, and the answer each prints first
 * (docs/editorial-guardrails.md, "Questions and answers, as people say them").
 *
 * One object for the page and its markup: the h1 and the line under it, the scores' and the
 * sources' headings and leads, and each closed instrument's question and answer render from
 * this, and the page's `Question` nodes (`buildSignalsStructuredData`) read the same entries.
 */
type SignalsQuestion = { question: string; answer: string | null };

/** The page's question and its name in the nav. "Why it changed" and "Can I trust this?" were two pages until 2026-12-23. */
export const SIGNALS_PAGE_QUESTION = "Why this guidance?";

const round = (value: number) => Math.round(value);

/**
 * The page's answer: the guidance follows the two scores, and this is how they moved since the
 * reading the page compares with. "It follows two scores" is the reason; the numbers follow.
 * True in a week the guidance held, too: then the scores held, and the sentence says so.
 */
export const describeGuidanceChange = (
  rows: readonly Pick<SignalReferenceRow, "key" | "value" | "previous">[],
  basis: Pick<ComparisonBasis, "reference" | "since">,
): string => {
  const pressure = rows.find((row) => row.key === "tightness");
  const appetite = rows.find((row) => row.key === "riskAppetite");
  if (typeof pressure?.value !== "number" || typeof appetite?.value !== "number") {
    return "It's based on two scores, funding pressure and risk appetite, and this week's didn't load.";
  }
  const now = { pressure: round(pressure.value), appetite: round(appetite.value) };
  if (pressure.previous === null || appetite.previous === null) {
    return `It's based on two scores. Funding pressure is ${now.pressure} and risk appetite is ${now.appetite}.`;
  }
  const before = { pressure: round(pressure.previous), appetite: round(appetite.previous) };
  const pressureMoved = before.pressure !== now.pressure;
  const appetiteMoved = before.appetite !== now.appetite;
  if (!pressureMoved && !appetiteMoved) {
    return `It's based on two scores, and neither has moved ${basis.since}. Funding pressure is ${now.pressure} and risk appetite is ${now.appetite}.`;
  }
  const clause = (name: string, moved: boolean, from: number, to: number) =>
    moved ? `${name} went from ${from} to ${to}` : `${name} stayed at ${to}`;
  const since = basis.since.charAt(0).toUpperCase() + basis.since.slice(1);
  return `It's based on two scores. ${since}, ${clause("funding pressure", pressureMoved, before.pressure, now.pressure)} and ${clause(
    "risk appetite",
    appetiteMoved,
    before.appetite,
    now.appetite,
  )}.`;
};

/** Each closed instrument's question and its answer this week, in page order. */
export const buildInstrumentQuestions = ({
  assessment,
  regimeSeries,
  inputChoice = null,
  thresholds = assessment.thresholds,
}: {
  assessment: Pick<RegimeAssessment, "thresholds">;
  regimeSeries: readonly TimeMachineRegimeEntry[];
  inputChoice?: InputChoiceModel | null;
  thresholds?: RegimeThresholds;
}) => ({
  lines: {
    question: inputChoice
      ? "What would conditions be with different lines or inputs?"
      : "What would conditions be with different lines?",
    answer: describeLinesAndInputsAnswer({
      customLines: hasCustomLines(thresholds, DEFAULT_THRESHOLDS),
      inputs: inputChoice,
      linesText: formatChangeLines(thresholds),
    }),
  },
  pastMonths: {
    question: "What was the guidance in an earlier month?",
    answer: regimeSeries.length > 0 ? describeConditionChanges(summarizeConditionRuns(regimeSeries)) : null,
  },
}) satisfies Record<string, SignalsQuestion>;

export type InstrumentQuestions = ReturnType<typeof buildInstrumentQuestions>;

export const SCORES_QUESTION = {
  question: "How are the scores worked out?",
  answer:
    "From public U.S. market data. Interest rates set most of each score and other market readings adjust it. Both run from 0 to 100.",
} satisfies SignalsQuestion;

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const countWord = (count: number) => COUNT_WORDS[count] ?? String(count);

/* "Stale · 2mo old" reads "stale, 2mo old" in a sentence; "Cached copy" reads "a cached copy". */
const stateInWords = (stateLabel: string) => {
  const words = `${stateLabel.charAt(0).toLowerCase()}${stateLabel.slice(1)}`.replace(/\s·\s/g, ", ");
  return words.startsWith("cached copy") ? `a ${words}` : words;
};

/** "Is the data current?", answered from the rows the board prints. */
export const describeSourcesAnswer = (rows: readonly Pick<SourceBoardRow, "sourceName" | "stateLabel" | "asIntended">[]): string => {
  const total = rows.length;
  if (total === 0) return "We haven't heard from any source yet. Hold anything you can't undo.";
  const behind = rows.filter((row) => !row.asIntended);
  if (behind.length === 0) {
    return `Yes, all ${countWord(total)} sources are up to date.`;
  }
  const current = total - behind.length;
  const lead = current === 0 ? `No, none of the ${countWord(total)} sources is up to date` : `Mostly. ${countWord(current).charAt(0).toUpperCase()}${countWord(current).slice(1)} of ${countWord(total)} sources ${current === 1 ? "is" : "are"} up to date`;
  const detail = behind.map((row) => `${row.sourceName} is ${stateInWords(row.stateLabel)}`).join("; ");
  return `${lead}. ${detail.charAt(0).toUpperCase()}${detail.slice(1)}.`;
};
