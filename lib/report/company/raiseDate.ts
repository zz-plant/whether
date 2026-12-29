import type { OperatorProfile } from "../../operatorProfile";
import { dateAfterMonths, formatMonthLongLabel } from "../../timeMachine/monthFormatting";
import type { TimeMachineRegimeEntry } from "../../timeMachine/timeMachineCache";
import { anyPauseConditionMet, isRuleConditionMet, type BoundedDecisionRule, type DecisionArea } from "../decisions/boundedDecisionRules";

/*
 * One date to start raising by (2026-12-24).
 *
 * The planner gave a window counted from today by risk level, so it moved a day with every day
 * and said "raise Jan to Mar" beside "Fundraising on hold this week". The date is arithmetic on
 * the reader's own cash now: the month their runway falls to the months a round takes to close
 * plus the months of cash they want left when it does. Nothing here reads the market. A hold
 * says only how the week fits the date.
 */

/** Starting guesses, not findings: every surface that prints them says they are the reader's to change. */
export const DEFAULT_RAISE_CLOSE_MONTHS = 6;
export const DEFAULT_RAISE_CUSHION_MONTHS = 6;

export type RaiseLine = {
  /** Months the round takes to close. */
  closeMonths: number;
  /** Months of cash left when the money arrives. */
  cushionMonths: number;
  /** The two together: the months of runway to start raising at. */
  atMonths: number;
};

const roundTenth = (value: number) => Math.round(value * 10) / 10;
const months = (count: number) => `${count} ${count === 1 ? "month" : "months"}`;

/** A profile saved before the two parts existed holds only their sum, and keeps the date it gave. */
export const resolveRaiseLine = (profile: Pick<OperatorProfile, "raiseAtRunwayMonths" | "raiseCloseMonths">): RaiseLine => {
  const close = profile.raiseCloseMonths ?? DEFAULT_RAISE_CLOSE_MONTHS;
  const atMonths = profile.raiseAtRunwayMonths ?? close + DEFAULT_RAISE_CUSHION_MONTHS;
  const closeMonths = Math.min(close, atMonths);
  return { closeMonths, cushionMonths: roundTenth(atMonths - closeMonths), atMonths };
};

/** The date's arithmetic for a reader who hasn't typed any cash: the planner's starting guesses. */
export const STARTING_RAISE_LINE = resolveRaiseLine({});

/** What those months are, after a sentence that gives the total. Say beside it that the reader can change them. */
export const RAISE_LINE_PARTS =
  `That's ${months(STARTING_RAISE_LINE.closeMonths)} to close the round and ${months(STARTING_RAISE_LINE.cushionMonths)} of cash left when the money arrives.`;

const RAISE_ON_HOLD_NOTE =
  `Cash sets the date: start raising when runway is down to about ${months(STARTING_RAISE_LINE.atMonths)}, even if fundraising is still on hold.`;

/**
 * What a hold on fundraising leaves to the reader's cash (2026-12-29). "Fundraising: on hold"
 * beside a restart line read as "wait", and at today's rates a founder could wait for years. The
 * planner has always said to start on its date anyway, so every row, paste and tool that puts
 * the area on hold says it too, in words that fit a paste in a founder's own name. The rule and its lines are untouched. Undefined for any other
 * area, and for a week fundraising is open.
 */
export const describeHoldLimit = (area: DecisionArea, held: boolean): string | undefined =>
  held && area === "capital-raising" ? RAISE_ON_HOLD_NOTE : undefined;

export type RaiseDate = {
  /** The date is here or behind: raise now. */
  due: boolean;
  /** Months from the day of the cash figure, for the chart. */
  month: number;
  /** "Start raising by October 2027." */
  headline: string;
  /** What the date leaves, or what is left once it has passed. */
  leaves: string;
  /** How a week with fundraising on hold fits the date. Null when it isn't. */
  hold: string | null;
};

const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
const longMonth = (date: Date) => formatMonthLongLabel(date.getFullYear(), date.getMonth() + 1);

/**
 * `asOf` is the day the cash figure was true, and every month is counted from it. Counted from
 * the day the page is opened, a saved plan's date slid a month later for each month nobody
 * retyped the cash.
 */
export const describeRaiseDate = ({
  runwayMonths,
  line,
  asOf,
  elapsedMonths,
  now,
  held,
}: {
  runwayMonths: number;
  line: RaiseLine;
  asOf: Date;
  /** Months from `asOf` to `now`. */
  elapsedMonths: number;
  now: Date;
  held: boolean;
}): RaiseDate => {
  const month = runwayMonths - line.atMonths;
  const start = dateAfterMonths(asOf, month);
  const leavesAsPlanned = `That leaves ${months(line.closeMonths)} to close and ${
    line.cushionMonths > 0 ? `${months(line.cushionMonths)} of cash` : "no cash to spare"
  } when the money arrives.`;

  if (start.getTime() > now.getTime()) {
    const thisMonth = sameMonth(start, now);
    const by = longMonth(start);
    return {
      due: false,
      month,
      headline: thisMonth ? "Start raising this month." : `Start raising by ${by}.`,
      leaves: leavesAsPlanned,
      hold: !held
        ? null
        : thisMonth
          ? "Your cash sets this date, so start even if fundraising is still on hold."
          : `If fundraising restarts before ${by}, go then. If it hasn't, start in ${by.split(" ")[0]} anyway.`,
    };
  }

  const left = roundTenth(runwayMonths - elapsedMonths);
  const leftAtClose = roundTenth(left - line.closeMonths);
  const leaves =
    left <= 0
      ? `On these figures your cash ran out around ${longMonth(dateAfterMonths(asOf, runwayMonths))}. Put in today's cash to check.`
      : leftAtClose <= 0
        ? `You have ${months(left)} of cash, and we've allowed ${months(line.closeMonths)} to close. Cut spending too, or look for money that comes sooner.`
        : leftAtClose >= line.cushionMonths
          ? leavesAsPlanned
          : `You have ${months(left)} of cash. If the round takes ${months(line.closeMonths)} to close, you'd have about ${months(leftAtClose)} left, less than the ${line.cushionMonths} you want.`;
  return {
    due: true,
    month: Math.min(Math.max(month, elapsedMonths, 0), runwayMonths),
    headline: "Start raising now.",
    leaves,
    hold: held ? "Your cash sets the date, so don't wait for fundraising to restart." : null,
  };
};

/** What hiring does to the date, for people starting today: "Hiring 2 people at $180k each brings the date forward to July 2027." */
export const describeHiresAgainstRaise = ({
  people,
  yearlyCostUsd,
  costLabel,
  cashUsd,
  netBurnUsd,
  line,
  asOf,
  now,
}: {
  people: number;
  yearlyCostUsd: number;
  costLabel: string;
  cashUsd: number;
  netBurnUsd: number;
  line: RaiseLine;
  asOf: Date;
  now: Date;
}): string => {
  const hires = `Hiring ${people} ${people === 1 ? "person" : "people"} at ${costLabel}${people === 1 ? "" : " each"} a year`;
  const before = dateAfterMonths(asOf, cashUsd / netBurnUsd - line.atMonths);
  const after = dateAfterMonths(asOf, cashUsd / (netBurnUsd + (people * yearlyCostUsd) / 12) - line.atMonths);
  if (after.getTime() <= now.getTime()) return `${hires} would mean raising now.`;
  if (sameMonth(before, after)) return `${hires} wouldn't change the month.`;
  return `${hires} would bring the date forward to ${longMonth(after)}.`;
};

/** How long each finished hold on an area lasted, in months, on the month-end record: on at a pause line, off at both restart lines. */
export const pastHoldMonths = (
  series: readonly TimeMachineRegimeEntry[],
  rule: Pick<BoundedDecisionRule, "pause" | "resume">,
): number[] => {
  const lengths: number[] = [];
  let running: number | null = null;
  for (const entry of [...series].sort((a, b) => a.recordDate.localeCompare(b.recordDate))) {
    const scores = { tightness: entry.tightness, riskAppetite: entry.riskAppetite };
    if (running === null) {
      if (anyPauseConditionMet(rule, scores)) running = 1;
    } else if (rule.resume.conditions.every((condition) => isRuleConditionMet(condition, scores[condition.metric]))) {
      lengths.push(running);
      running = null;
    } else {
      running += 1;
    }
  }
  return lengths.sort((a, b) => a - b);
};

/** Says how far apart past holds ran, and nothing about when this one ends. */
export const describePastHolds = (lengths: readonly number[]): string | null =>
  lengths.length < 2
    ? null
    : `Since 1990, fundraising holds have lasted ${lengths.slice(0, -1).join(", ")} and ${lengths.at(-1)} months. We can't tell you when this one will end.`;
