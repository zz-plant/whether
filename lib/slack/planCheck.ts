import { stressTestDecisionPlan } from "../decisionShield";
import { EMPTY_OPERATOR_PROFILE } from "../operatorProfile";
import type { RegimeAssessment } from "../regimeEngine";
import { answerAskedDecision, type AskedDecision } from "../report/home/askDecision";
import { siteUrl } from "../siteUrl";

/**
 * A plan checked where it is being argued about (#1783): `/whether hire 2 SDRs`, or "Check with
 * Whether" on someone's message. The answer is the site's own "Check a decision"
 * (`answerAskedDecision`), as Slack blocks, so a plan gets the same call in a channel as on the
 * page. No model reads the text, and nothing here keeps it.
 *
 * Every reply is ephemeral: only the person who asked sees it. Posting a verdict on a colleague's
 * message to the whole channel is their decision to make, by pasting it.
 */

export type SlackReply = {
  response_type: "ephemeral";
  /** The notification and screen-reader text. */
  text: string;
  blocks: { type: "section" | "context"; text?: SlackText; elements?: SlackText[] }[];
};

type SlackText = { type: "mrkdwn"; text: string };

/** Longer than any plan, and short enough that a pasted thread is not read in full. */
const MAX_PLAN_CHARACTERS = 2_000;
const QUOTED_CHARACTERS = 200;

/* Slack reads these three as markup; escaped, a message cannot ping a channel or fake a link through us. */
const escapeSlack = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const section = (text: string) => ({ type: "section" as const, text: { type: "mrkdwn" as const, text } });
const context = (text: string) => ({ type: "context" as const, elements: [{ type: "mrkdwn" as const, text }] });

const reply = (text: string, ...blocks: SlackReply["blocks"]): SlackReply => ({ response_type: "ephemeral", text, blocks });

export const SLACK_HELP: SlackReply = reply(
  "Check a plan against this week's guidance",
  section(
    [
      "*Check a plan against this week's guidance*",
      "• `/whether hire 2 SDRs at $90k each` checks a plan",
      "• `/whether standup` gives the week in three lines",
      "• On any message, open *More actions* and pick *Check with Whether*",
      "Only you see the answer.",
    ].join("\n"),
  ),
);

/* The plan as typed, one line, cut for the quote. Slack wraps links and mentions in angle brackets; the reader wants the words. */
const plainPlan = (text: string) =>
  text
    .replace(/<(?:https?:[^|>]+|mailto:[^|>]+)\|([^>]+)>/g, "$1")
    .replace(/<[@#!][^>]*>/g, " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .trim()
    .slice(0, MAX_PLAN_CHARACTERS);

const quotePlan = (plan: string) => {
  const oneLine = plan.replace(/\s+/g, " ");
  const cut = oneLine.length > QUOTED_CHARACTERS ? `${oneLine.slice(0, QUOTED_CHARACTERS).trimEnd()}…` : oneLine;
  return `> ${escapeSlack(cut)}`;
};

type FindAnswer = Parameters<typeof answerAskedDecision>[0]["findAnswer"];

type SlackReading = {
  assessment: RegimeAssessment;
  /** "Dec 21, 2026" */
  recordDateLabel: string;
  /** False for a saved copy or a reading too old to name this week, which the reply says. */
  current: boolean;
};

const readingLine = ({ recordDateLabel, current }: SlackReading) =>
  current
    ? `Data as of ${recordDateLabel}. <${siteUrl}|Full brief>`
    : `This isn't current. It's the last saved reading, from ${recordDateLabel}. <${siteUrl}|Full brief>`;

const answerLines = (answer: AskedDecision, revisit: string | null): { headline: string; lines: string[] } => {
  switch (answer.kind) {
    case "graded":
      return {
        headline: `${answer.call}. ${answer.why}`,
        lines: [
          ...answer.reads,
          ...(revisit ? [revisit] : []),
          ...(answer.instead ? [`If you go ahead: ${answer.instead}`] : []),
          ...(answer.change ? [`What would change this: ${answer.change}`] : []),
        ],
      };
    case "answer":
      return {
        headline: "We can't check this kind of plan.",
        lines: [`${answer.nearest ? "The nearest answer" : "The answer that covers it"} is <${siteUrl}${answer.href}|${escapeSlack(answer.title)}>.`],
      };
    case "cuts":
      return { headline: "You can go ahead. This only cuts or pauses something.", lines: ["The guidance only limits new commitments."] };
    case "unplaced":
      return {
        headline: "We couldn't tell what this commits you to.",
        lines: ["Say what you'd do and what it costs, like `hire 2 SDRs at $90k each` or `sign a 1-year AWS commit for $80k`."],
      };
  }
};

/** One plan's answer, for the person who asked. */
export const buildSlackPlanReply = ({ text, reading, findAnswer }: { text: string; reading: SlackReading; findAnswer: FindAnswer }): SlackReply => {
  const plan = plainPlan(text);
  if (plan === "") return SLACK_HELP;
  const { assessment } = reading;
  const answer = answerAskedDecision({ text: plan, assessment, profile: EMPTY_OPERATOR_PROFILE, stage: null, findAnswer });
  const graded = answer.kind === "graded" ? stressTestDecisionPlan(assessment, { planText: plan }) : null;
  /* A plan that fits, or goes ahead because it can be undone, waits on no line, so it is told none. */
  const { headline, lines } = answerLines(answer, graded?.verdict && !["REVERSIBILITY", "REPLACEMENT", "PAID_UP_FRONT"].includes(graded.verdictDriver) ? graded.reversalTrigger : null);
  return reply(
    headline,
    section(quotePlan(plan)),
    section([`*${headline}*`, ...lines.map((line) => `• ${line}`)].join("\n")),
    context(readingLine(reading)),
  );
};

/** The week in three lines, for a standup. */
export const buildSlackStandupReply = ({
  status,
  onHold,
  changesIf,
  reading,
}: {
  status: string;
  /** The areas paused this week, as a reader names them. */
  onHold: readonly string[];
  changesIf: string;
  reading: SlackReading;
}): SlackReply =>
  reply(
    status,
    section(
      [`• ${status}`, `• ${onHold.length > 0 ? `On hold: ${onHold.join(", ")}.` : "Nothing is on hold."}`, `• ${changesIf}`].join("\n"),
    ),
    context(readingLine(reading)),
  );
