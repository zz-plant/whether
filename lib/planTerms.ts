import type { DecisionAction } from "./decisionShield";

/**
 * What a plan's own words say about the ways out a held week allows (2026-12-23).
 *
 * The week's rule for Hiring reads "Only replace people who leave", and the box held a plan to
 * replace someone who left. It also suggested contract-to-hire terms, and held the plan again when
 * a reader typed them back. These readers are how a plan says either thing, so every suggestion in
 * `DECISION_WAY_IN` (`lib/decisionShieldConfig.ts`) has to be recognised here;
 * `tests/lib/decisionWayIn.test.ts` types each one back in.
 *
 * They decide direction only. The size of a plan is graded after them, so no wording shrinks a cost.
 */

const COUNTS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const COUNT = `\\d{1,3}|${Object.keys(COUNTS).join("|")}`;
const readCount = (raw: string) => COUNTS[raw.toLowerCase()] ?? Number(raw);

const UNDOABLE =
  /\b(?:contract[- ]to[- ]hire|month[- ]to[- ]month|(?:monthly|flexible) rolling|rolling monthly|on[- ]demand|convertible|short[- ]term|reversible|break clauses?|cancel(?:lable)? (?:at )?any ?time|milestone[- ](?:based|gated)|(?:paid|released|converts?) (?:by|on|at) (?:an? )?milestones?|(?:\d{1,2}|one|two|three|four)[- ]week (?:\S+ )?slices?)\b/i;

/* A person on an end date. "Hire our contractor full-time" is the opposite, so a permanent offer rules it out. */
const TEMPORARY_HIRE = new RegExp(
  `\\b(?:contractors?|freelancers?|temps?|temporary|interim|fixed[- ]term|(?:${COUNT})[- ]month contracts?|contracts? (?:that|which) ends?|contract until)\\b`,
  "i",
);
const PERMANENT_HIRE = /\b(?:full[- ]time|permanent(?:ly)?|convert(?:s|ing)?)\b/i;

const NEGATED = /\b(?:no|not|non|without|never|isn['’]t|aren['’]t|don['’]t|can['’]t)[- ]+(?:an?[- ]+)?(?:contract[- ]to[- ]hire|month[- ]to[- ]month|cancel\w*|reversible|short[- ]term|convertible|break clauses?|contractors?|backfill\w*|replac\w*|temporary)\b/i;

/* "A three-year lease, month to month" names two terms that cannot both hold, and the long one is what gets signed. */
const LOCKED_FOR_YEARS = /(?<!\b(?:skip|avoid|no|not)\s)\b(?:multi|[2-9]|1\d|two|three|four|five|six|seven|eight|nine|ten)[- ]year\b/i;
const LEAVES_EARLY = /\bbreak clauses?\b|\bcancel(?:lable)? (?:at )?any ?time\b/i;

/** Whether the plan's words say it can be undone: month to month, a contract with an end, a break clause. */
export const readsAsUndoable = (text: string, action: DecisionAction): boolean => {
  if (NEGATED.test(text)) return false;
  if (LOCKED_FOR_YEARS.test(text) && !LEAVES_EARLY.test(text)) return false;
  return UNDOABLE.test(text) || (action === "HIRE" && TEMPORARY_HIRE.test(text) && !PERMANENT_HIRE.test(text));
};

const PERSON =
  "engineers?|developers?|designers?|architects?|leads?|hires?|reps?|sdrs?|aes?|managers?|analysts?|people|persons?|someone|somebody|heads?|roles?|recruiters?|marketers?|salespe(?:rson|ople)|directors?|vps?|ctos?|cfos?|coos?|cmos?|employees?|teammates?|staff";
const LEFT = "who(?:['’]s| is| are| has| have)? (?:just |recently )?(?:left|leaving|leaves|quit|resigned|gone)|leavers?|departing|outgoing|departures?";

/* "replace the engineer who left", "replacement for our lead designer", "backfill two roles". Not "replace our billing system",
   and not "replace the agency with 3 engineers": the people have to be the ones replaced, so the reading stops at "with". */
const REPLACES = new RegExp(`\\breplac(?:e|es|ed|ing|ements?)\\b((?:\\s+(?!(?:with|by|so|and|to|from|using|via)\\b)\\S+){0,6}?\\s+(?:${PERSON}|${LEFT}))\\b|\\breplacement\\s+(?:hires?|${PERSON})\\b`, "i");
const BACKFILLS = new RegExp(`(?:\\b(${COUNT})\\s+(?:\\S+\\s+){0,2}?)?\\bbackfill(?:s|ed|ing)?\\b((?:\\s+\\S+){0,4})`, "i");
const PLURAL_LEAVERS = /\b(?:those|people|leavers|departures|\w+(?:ers|ors|sts|ads|eps|drs|les)) (?:who|that)\b|\b(?:those|people|leavers|departures)\b/i;

/** How many people the replaced words name: a number, more than one, or one. */
const countNamed = (words: string): number => {
  const named = new RegExp(`\\b(${COUNT})\\b`, "i").exec(words)?.[1];
  if (named) return readCount(named);
  return PLURAL_LEAVERS.test(words) ? Number.POSITIVE_INFINITY : 1;
};

/** The words name a backfill or a replacement for a person, however many are hired. */
export const namesReplacement = (text: string): boolean => !NEGATED.test(text) && (BACKFILLS.test(text) || REPLACES.test(text));

/**
 * Whether the plan only replaces people who left. Hiring more than it replaces adds the difference
 * ("hire 3 engineers to replace the one who left"), so that is a new hire.
 */
export const readsAsReplacement = (text: string, hired: number | null): boolean => {
  if (!namesReplacement(text)) return false;
  const backfill = BACKFILLS.exec(text);
  const replaced = backfill
    ? backfill[1] ? readCount(backfill[1]) : /\bbackfills\b/i.test(backfill[0]) ? Number.POSITIVE_INFINITY : countNamed(backfill[2] ?? "")
    : countNamed(REPLACES.exec(text)?.[1] ?? "");
  const offered = new RegExp(`\\bwith\\s+(${COUNT})\\b`, "i").exec(text)?.[1];
  return Math.max(hired ?? 1, offered ? readCount(offered) : 1) <= replaced;
};

/* A discount customers pay a year up front for brings cash in. Paying a vendor up front to get one sends it out. */
const WE_PAY = /\b(?:vendor|supplier|prepay (?:an?|our|the|annual)|lock in|negotiat\w+|ask|get|from)\b/i;

/** Whether the plan is a discount to customers for paying a year ahead. */
export const bringsAYearOfCashIn = (text: string, action: DecisionAction): boolean =>
  action === "DISCOUNT" && /\bdiscounts?\b/i.test(text) && /\b(?:up[- ]?front|prepay\w*|in advance)\b/i.test(text) && !WE_PAY.test(text);
