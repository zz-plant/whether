import type { TimeMachineRegimeEntry } from "../../../lib/timeMachine/timeMachineCache";
import { buildRegimeTrackRecord } from "../../../lib/summary/regimeTrackRecord";
import { countRecord } from "../../../lib/report/history/trackRecord";
import { formatMonthYearShortFromValue } from "../../../lib/formatters";
import type { ChangeAlignment, buildAdvanceWarningMarks } from "../../../lib/report/history/advanceWarning";
import { describePremiseVerdict } from "./calibrationQuestions";

/**
 * The questions `/history` asks in its headings and the sentence that answers each, answer
 * first (docs/editorial-guardrails.md, "Questions and answers, as people say them").
 *
 * One object each for the section and the page's markup: the heading and its lead render from
 * it, and `buildHistoryStructuredData` carries the same words as `Question` nodes. "Has it been
 * right?" was the page summary's opening and the metadata title, over a section headed "Track
 * record"; it is that section's heading now, asked once (2026-11-25).
 */
export type HistoryQuestion = { question: string; answer: string };

const HAS_IT_BEEN_RIGHT = "Has it been right?";

/** The share in the words a person would say, true at every count: "half" is exactly half. */
const shareLead = (part: number, whole: number) => {
  if (part === 0) return "Not once.";
  if (part === whole) return "Every time so far.";
  if (part * 2 === whole) return "Half the time.";
  return part * 2 > whole ? "More than half the time." : "Less than half the time.";
};

/**
 * "Has it been right?", from the advance-warning marks the section draws: how many changes in
 * conditions had warning, across the whole record, with the ones that had none counted in the
 * same sentence. The guidance does not forecast, so this is what the record can grade it on:
 * whether the score that changed conditions had been near its line first.
 *
 * The answer said the misses "came from a single month's move" until 2026-12-22. Most did;
 * Mar 2022 did not (risk appetite had crossed the month before), so it counts them and
 * claims no cause.
 */
export const describeTrackRecordAnswer = (
  warnings: Pick<ReturnType<typeof buildAdvanceWarningMarks>, "total" | "warned">,
  firstRecordDate: string | undefined,
): HistoryQuestion => {
  const since = firstRecordDate ? ` since ${formatMonthYearShortFromValue(firstRecordDate)}` : "";
  const { total, warned } = warnings;
  if (total === 0) {
    return { question: HAS_IT_BEEN_RIGHT, answer: `Conditions haven't changed${since}, so there's nothing to grade yet.` };
  }
  const times = total === 1 ? "once" : `${total} times`;
  const split =
    warned === 0
      ? total === 1 ? "with no advance warning" : "none with advance warning"
      : warned === total
        ? total === 1 ? "with advance warning" : "all with advance warning"
        : `${warned} with advance warning and ${total - warned} without`;
  return { question: HAS_IT_BEEN_RIGHT, answer: `${shareLead(warned, total)} Conditions have changed ${times}${since}: ${split}.` };
};

/** A year of weekly briefs. Under it the published record holds too few changes to grade. */
const GRADABLE_BRIEFS = 52;

/**
 * The three other things a reader can mean by "right", each asked and answered in a line under
 * the section's own question, with a link to what it rests on (2026-12-22). The counts are the
 * models' the page draws further down (`buildChangeAlignment`, the premise test,
 * `countPublishedAgainstRecord`); nothing is graded again here.
 */
export type RecordCheck = HistoryQuestion & { id: "lasted" | "fundraising" | "published"; link: { href: string; label: string } };

export const buildRecordChecks = ({
  alignment,
  premise,
  published,
  changesHref,
}: {
  alignment: Pick<ChangeAlignment, "settled" | "sentences"> | null;
  premise: Parameters<typeof describePremiseVerdict>[0];
  published: { briefs: number; compared: number; differed: number; firstWeek: string } | null;
  /** The link that opens the drawing of every change, with the page's other open panels kept. */
  changesHref: string;
}): RecordCheck[] => {
  const checks: RecordCheck[] = [];
  const after = alignment?.sentences[1];
  if (alignment && after) {
    const { followed, past } = alignment.settled;
    const lead = past === followed ? "So far, yes." : past === 0 ? "No." : past * 2 > followed ? "Mostly." : "Not usually.";
    checks.push({ id: "lasted", question: "Did the changes last?", answer: `${lead} ${after}`, link: { href: changesHref, label: "See every change" } });
  }
  checks.push({
    id: "fundraising",
    question: "Was money harder to raise?",
    answer: describePremiseVerdict(premise),
    link: { href: "#premise-test", label: "See the test" },
  });
  if (published && published.briefs > 0) {
    const { briefs, compared, differed, firstWeek } = published;
    const count = `We've published ${briefs} ${briefs === 1 ? "brief" : "briefs"} since the week of ${firstWeek}${briefs < GRADABLE_BRIEFS ? ", too few to grade" : ""}.`;
    const against =
      compared === 0
        ? ""
        : ` We can check ${compared} against today's formula, and ${differed === 0 ? "none come" : differed === 1 ? "1 comes" : `${differed} come`} out with different conditions.`;
    checks.push({
      id: "published",
      question: "What did we say at the time?",
      answer: `${count}${against}`,
      link: { href: "#published-briefs", label: "Read the briefs" },
    });
  }
  return checks;
};

const YEAR_WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** "the last five years" for 60 month-ends, "the last 18 months" otherwise. */
const windowWords = (months: number) =>
  months % 12 === 0 && YEAR_WORDS[months / 12] ? `the last ${YEAR_WORDS[months / 12]} years` : `the last ${months} months`;

/**
 * The grading section's question and answer, over the trailing window it grades: how many of
 * its changes had warning, and how many changed back within a month. Those two facts were the
 * section's "Near the line the month before" and "Changed back within a month" tiles.
 */
export const buildRecentRecordQuestion = (series: readonly TimeMachineRegimeEntry[]): HistoryQuestion | null => {
  if (series.length < 2) return null;
  const record = buildRegimeTrackRecord([...series]);
  const counts = countRecord([...series]);
  const months = counts?.readings ?? record.observations;
  const graded = record.transitions.length;
  const question = `How has it done in ${windowWords(months)}?`;
  if (graded === 0) {
    return { question, answer: `Conditions didn't change in any of the ${months} months, so there's nothing to grade.` };
  }
  const back = record.whipsawCount === 0 ? "none" : String(record.whipsawCount);
  return {
    question,
    answer: `${record.signaledCount} of ${graded} changes had advance warning, and ${back} changed back within a month.`,
  };
};
