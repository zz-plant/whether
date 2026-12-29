/**
 * The week written around the reader's own figures: a board memo, a note to the team, and terms to
 * ask a vendor for (issue 1781).
 *
 * The page builds the public half on the server (`buildPrivateArtifactWeek`) and hands it to the
 * browser, which adds the reader's cash, work and vendor there. Nothing typed is sent anywhere.
 *
 * Templates, not a model. The rules and their lines are copied in word for word, so a memo cannot
 * soften "Pause if" on its way to a board, and what the reader hasn't said stays a bracketed blank,
 * as in the investor update.
 */
import { formatDateUTC, formatThresholdNumber } from "../formatters";
import { resolveProfileRunway, type OperatorProfile } from "../operatorProfile";
import { formatCommitmentUsd } from "../planCommitment";
import { DECISION_CONTRACT_LABELS } from "../report/wording/reportCopy";
import { formatMonthAfter } from "../timeMachine/monthFormatting";

/** The public half: this week's rules, as plain data a cached page can hand to the browser. */
export type PrivateArtifactWeek = {
  recordDate: string;
  conditions: string;
  call: string;
  scores: { fundingPressure: string; riskAppetite: string };
  areas: { label: string; onHold: boolean; action: string; pauseIf: string; restartWhen: string; holdLimit?: string }[];
  /** The spending area's own lines on funding pressure, which the vendor terms turn on. */
  spendingLines: { pause: number; restart: number; reading: number };
  source: string;
  permalink: string;
  recordUrl: string;
};

export type PrivateArtifactKind = "board-memo" | "team-note" | "vendor-terms";

/** What the reader types beside the shared company figures. Kept in the page's memory and nowhere else. */
export type PrivateArtifactInput = {
  boardDate: string;
  /** One a line. */
  paused: string;
  /** One a line. */
  goingAhead: string;
  vendor: string;
  vendorMonthlyUsd?: number | undefined;
  vendorTermEnds: string;
};

export const EMPTY_PRIVATE_ARTIFACT_INPUT: PrivateArtifactInput = { boardDate: "", paused: "", goingAhead: "", vendor: "", vendorTermEnds: "" };

const { action, threshold, reversal } = DECISION_CONTRACT_LABELS;

const listLines = (text: string, blank: string) => {
  const items = text.split(/\r?\n/).map((line) => line.replace(/^[\s•*-]+/, "").trim()).filter(Boolean);
  return items.length > 0 ? items.map((item) => `- ${item}`) : [`- [${blank}]`];
};

const joinNames = (names: readonly string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;

const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const holdSentence = (week: PrivateArtifactWeek) => {
  const held = week.areas.filter(({ onHold }) => onHold).map(({ label }) => label.toLowerCase());
  if (held.length === 0) return "Nothing is on hold this week.";
  return `${sentenceCase(joinNames(held))} ${held.length === 1 ? "is" : "are"} on hold this week.`;
};

const DAYS_PER_MONTH = 365.25 / 12;

/** Months from today to a date in a date box, or null when it is empty or past. */
const monthsUntil = (date: string, now: Date) => {
  const at = Date.parse(`${date}T00:00:00Z`);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Number.isFinite(at) && at >= today ? (at - today) / (DAYS_PER_MONTH * 86_400_000) : null;
};

const roundMonths = (months: number) => `${Math.round(months * 10) / 10}`;

const cashLines = (profile: OperatorProfile, boardDate: string, now: Date): string[] => {
  const runway = resolveProfileRunway(profile);
  if (runway === null) return ["- [our runway and net burn]"];
  if (runway.basis === "cash-flow-positive") {
    return [`- Revenue covers our spending${runway.surplusUsd > 0 ? `, with ${formatCommitmentUsd(runway.surplusUsd)} a month left over` : ""}.`];
  }
  const burn = runway.basis === "cash" ? ` at ${formatCommitmentUsd(runway.netBurnUsd)} net burn a month, from ${formatCommitmentUsd(runway.cashUsd)} in cash` : "";
  const until = monthsUntil(boardDate, now);
  const left = until === null ? null : runway.months - until;
  return [
    `- Runway: ${roundMonths(runway.months)} months${burn}. That reaches ${formatMonthAfter(now, runway.months)}.`,
    ...(left === null ? [] : [left > 0
      ? `- At the board meeting: about ${roundMonths(left)} months, if net burn doesn't change.`
      : "- Cash runs out before the board meeting if net burn doesn't change."]),
  ];
};

/** The reader's list, or a blank to fill when an area is on hold. A calm week with nothing listed needs neither. */
const pausedLines = (week: PrivateArtifactWeek, paused: string) =>
  paused.trim() === "" && !week.areas.some(({ onHold }) => onHold) ? [] : ["", ...listLines(paused, "what we've paused, and the cash it saves")];

const formatBoardMemo = (week: PrivateArtifactWeek, input: PrivateArtifactInput, profile: OperatorProfile, now: Date) => [
  "# Board memo: conditions and our plan",
  "",
  `Data as of ${formatDateUTC(week.recordDate)}. Board meeting: ${input.boardDate ? formatDateUTC(input.boardDate) : "[date]"}.`,
  "",
  "## Conditions",
  `${week.conditions}. Funding pressure is ${week.scores.fundingPressure} and risk appetite is ${week.scores.riskAppetite}, each out of 100.`,
  "",
  week.call,
  "",
  "## Our cash",
  ...cashLines(profile, input.boardDate, now),
  "",
  "## What we've paused",
  holdSentence(week),
  ...pausedLines(week, input.paused),
  "",
  "## What's going ahead",
  ...listLines(input.goingAhead, "what's going ahead, and why it's still worth doing"),
  "",
  "## The rules we're following",
  ...week.areas.flatMap(({ label, onHold, action: rule, pauseIf, restartWhen, holdLimit }) => [
    "",
    `### ${label}${onHold ? " (on hold)" : ""}`,
    `- ${action.actionNow}: ${rule}`,
    `- ${threshold.pauseIf}: ${pauseIf}`,
    `- ${reversal.resumeWhen}: ${restartWhen}`,
    ...(holdLimit ? [`- ${holdLimit}`] : []),
  ]),
  "",
  "## What we need from the board",
  "[the decision you want from this meeting]",
  "",
  week.source,
  week.permalink,
].join("\n");

const formatTeamNote = (week: PrivateArtifactWeek, input: PrivateArtifactInput) => {
  const held = week.areas.filter(({ onHold }) => onHold);
  const shown = held.length > 0 ? held : week.areas;
  return [
    held.length > 0
      ? "Some of our plans are paused right now. Here's what's on hold and what has to change before we restart."
      : "Our plans are going ahead. Here's what would make us pause them.",
    "",
    `${holdSentence(week)} We decided ahead of time when we'd pause and restart, and you can check the numbers yourself any week.`,
    "",
    ...(held.length > 0 ? ["Paused:", ...listLines(input.paused, "the work that's paused"), ""] : []),
    "Going ahead:",
    ...listLines(input.goingAhead, "the work that matters most this month"),
    "",
    held.length > 0 ? `${reversal.resumeWhen}:` : `${threshold.pauseIf}:`,
    ...shown.map(({ label, pauseIf, restartWhen }) => `- ${label}: ${held.length > 0 ? restartWhen : pauseIf}`),
    "",
    ...(held.length > 0 ? ["If your work isn't on the paused list, nothing changes for you.", ""] : []),
    `The scores, updated every Monday: ${week.permalink}`,
  ].join("\n");
};

const formatVendorTerms = (week: PrivateArtifactWeek, input: PrivateArtifactInput) => {
  const { pause, restart } = week.spendingLines;
  return [
    `Terms to ask ${input.vendor.trim() || "[vendor]"} for`,
    "Draft for a lawyer to review. This is not legal advice.",
    "",
    "1. Term. This agreement runs for three months and renews for three months at a time.",
    `2. Ending early. Customer may end this agreement on 30 days' written notice, without a fee, if Funding Pressure is above ${pause} at the end of any month.`,
    `3. Using less. While Funding Pressure is above ${pause}, Customer may lower its committed volume by up to [n]% for the next renewal.`,
    `4. When these rights stop. Sections 2 and 3 no longer apply once Funding Pressure is below ${restart} at the end of a month, until it is next above ${pause}.`,
    `5. Funding Pressure means the month-end score from 0 to 100 published at ${week.recordUrl}, as it reads on the fifth business day of the next month. Later corrections do not change it. If it is no longer published, the parties will agree on a public measure of short-term U.S. interest rates to replace it.`,
  ].join("\n");
};

/** The text to copy. */
export const formatPrivateArtifact = (
  kind: PrivateArtifactKind,
  { week, input, profile, now }: { week: PrivateArtifactWeek; input: PrivateArtifactInput; profile: OperatorProfile; now: Date },
): string => {
  if (kind === "board-memo") return formatBoardMemo(week, input, profile, now);
  return kind === "team-note" ? formatTeamNote(week, input) : formatVendorTerms(week, input);
};

/** What the reader should know before sending the vendor terms. Shown beside them and never copied. */
export const describeVendorTerms = ({ spendingLines }: PrivateArtifactWeek, input: PrivateArtifactInput, now: Date): string[] => {
  const { pause, reading } = spendingLines;
  const monthsLeft = monthsUntil(input.vendorTermEnds, now);
  const monthly = input.vendorMonthlyUsd;
  return [
    ...(monthly !== undefined && monthsLeft !== null
      ? [`You owe about ${formatCommitmentUsd(Math.round(monthly * monthsLeft))} over the ${roundMonths(monthsLeft)} months left on this contract. With these terms, you could end it once the line is crossed and owe one month's notice, ${formatCommitmentUsd(monthly)}.`]
      : []),
    ...(reading > pause
      ? [`Funding pressure is ${formatThresholdNumber(reading)}, already past ${pause}, so you could use section 2 from the first month-end. Expect the vendor to notice.`]
      : []),
  ];
};
