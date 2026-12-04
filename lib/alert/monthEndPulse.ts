/**
 * The month-end pulse: one deliverable a month, at the cadence an investor
 * letter actually runs on.
 *
 * The Monday brief is weekly; the investor update block
 * (`lib/export/investorUpdateSnippet.ts`) compares against the prior month-end
 * reading and is what a monthly letter quotes. This module fires that block
 * once per month — when the record date's month advances past the month last
 * pulsed — and only when the reading actually differs from the prior month-end.
 * A quiet month-end sends nothing: a message that arrives whether or not
 * anything moved is a cadence-synced nag, which is the one kind of
 * notification this repo refuses to send.
 *
 * State is one KV key holding the month key of the last pulse, so a re-run
 * within the same month is a no-op and a deploy that doubles the daily cron
 * cannot double the letter.
 */
import type { OperatingSnapshot } from "../operatingState/types";
import type { WeeklyCallContract } from "../report/weeklyCallContract";
import { briefSourceFromSnapshot, buildBriefDocument } from "../report/briefDocument";
import type { MonthlyRegimeHistoryEntry } from "../summary/monthlyRegimeHistory";
import { getMonthlyRegimeHistory } from "../summary/monthlyRegimeHistory";
import {
  buildInvestorUpdateSnippetParts,
  findPriorMonthEnd,
  formatInvestorUpdateSnippet,
} from "../export/investorUpdateSnippet";
import { getWhetherKv } from "../runtime/kv";
import { monthKeyFor } from "../summary/monthlyRegimeHistory";
import { getSubscriberStore } from "../email/subscriberStore";
import { createCloudflareEmailAdapter, emailDeliveryOutcome, recordRefusedRecipient } from "../email/emailDelivery";
import { escapeHtml, renderEmailShell, subscriberFooterText, unsubscribeHeaders } from "../email/emailShell";
import { slackAlertBlocks, slackChannel } from "../delivery/slack";
import { teamsChannel } from "../delivery/teams";
import { teamsAlertMessage } from "../teams/teamsCard";
import { fanOut } from "../delivery/fanOut";
import { resolveOperatingSnapshot } from "../operatingState/resolveSnapshot";
import { getRegimePublicLabel } from "../regimePresentation";
import { OG_TEXT_SECONDARY } from "../image/ogTheme";

const LAST_PULSED_KEY = "month-end:last-pulsed";

/** A move smaller than this on a score reads as "unchanged" to the investor
 *  update's own `describeMove`; the pulse uses the same cut so the trigger and
 *  the copy cannot disagree about whether a month changed. */
const SCORE_CHANGE_CUT = 0.5;

type MonthEndPulseVerdict = {
  monthKey: string;
  /** True when this month's reading differs from the prior month-end. */
  changed: boolean;
  /** Human line naming what moved, for the subject/header. */
  headline: string;
  /** The investor update block as pasted, when changed. */
  block?: string;
};

const describeMonthChange = (
  assessment: OperatingSnapshot["assessment"],
  prior: MonthlyRegimeHistoryEntry,
): { changed: boolean; headline: string } => {
  const regimeChanged = prior.regime !== assessment.regime;
  const tightness = assessment.scores.tightness;
  const riskAppetite = assessment.scores.riskAppetite;
  const tightnessMoved =
    typeof prior.tightness === "number" && Math.abs(tightness - prior.tightness) >= SCORE_CHANGE_CUT;
  const riskMoved =
    typeof prior.riskAppetite === "number" && Math.abs(riskAppetite - prior.riskAppetite) >= SCORE_CHANGE_CUT;

  if (!regimeChanged && !tightnessMoved && !riskMoved) {
    return {
      changed: false,
      headline: "Month-end reading unchanged from the prior month-end.",
    };
  }

  const parts: string[] = [];
  if (regimeChanged) {
    parts.push(`conditions moved to ${getRegimePublicLabel(assessment.regime)} from ${getRegimePublicLabel(prior.regime)}`);
  }
  if (tightnessMoved) parts.push(`funding pressure moved ${tightness > prior.tightness! ? "up" : "down"} to ${tightness}`);
  if (riskMoved) parts.push(`risk appetite moved ${riskAppetite > prior.riskAppetite! ? "up" : "down"} to ${riskAppetite}`);

  /* "Call moved" only when the conditions did; a score moving inside the same conditions is a change, not a new call. */
  const lead = regimeChanged ? "Conditions changed since last month-end" : "Changed since last month-end";
  return { changed: true, headline: `${lead}: ${parts.join("; ")}.` };
};

/** The month-end evaluation, pure and testable. */
export const evaluateMonthEndPulse = ({
  assessment,
  recordDate,
  monthlyHistory,
}: {
  assessment: OperatingSnapshot["assessment"];
  recordDate: string;
  monthlyHistory: readonly MonthlyRegimeHistoryEntry[];
}): MonthEndPulseVerdict => {
  const monthKey = monthKeyFor(recordDate);
  const prior = findPriorMonthEnd(monthlyHistory, recordDate);
  if (!prior) {
    return { monthKey, changed: false, headline: "No prior month-end reading to compare against." };
  }
  const { changed, headline } = describeMonthChange(assessment, prior);
  return { monthKey, changed, headline };
};

/** The block plus its stamp, assembled from the same builder /share reads. */
const buildBlock = (
  snapshot: OperatingSnapshot,
  weeklyCall: WeeklyCallContract,
): string => {
  const parts = buildInvestorUpdateSnippetParts(
    buildBriefDocument(briefSourceFromSnapshot(snapshot), weeklyCall),
    getMonthlyRegimeHistory(),
  );
  return formatInvestorUpdateSnippet(parts, null);
};

type MonthEndPulseResult = {
  ok: boolean;
  error?: string;
  monthKey?: string;
  changed?: boolean;
  sentEmail?: number;
  postedSlack?: number;
  postedTeams?: number;
  headline?: string;
};

/**
 * Post one month-end block to every Slack target, never throwing. Through the
 * shared channel, so a post is bounded and a webhook Slack has revoked (404/410)
 * is retired — this was the one Slack sender that kept posting to a deleted
 * webhook every month.
 */
const postSlackPulse = async (headline: string, block: string): Promise<number> => {
  try {
    const targets = await slackChannel.listTargets();
    if (targets.length === 0) return 0;
    const tally = await slackChannel.deliver(targets, { blocks: slackAlertBlocks(headline, block) });
    return tally.sent;
  } catch {
    return 0;
  }
};

/** The same block to every Teams channel that subscribed, as an Adaptive Card, never throwing. */
const postTeamsPulse = async (headline: string, block: string): Promise<number> => {
  try {
    const targets = await teamsChannel.listTargets();
    if (targets.length === 0) return 0;
    const tally = await teamsChannel.deliver(targets, teamsAlertMessage(headline, block));
    return tally.sent;
  } catch {
    return 0;
  }
};

/** Send the month-end block to every alert subscriber, never throwing. */
const sendEmailPulse = async (headline: string, block: string, baseUrl?: string): Promise<number> => {
  const adapter = createCloudflareEmailAdapter();
  try {
    const subscribers = await getSubscriberStore().listAlertSubscribers();
    if (subscribers.length === 0) return 0;
    const tally = await fanOut(subscribers, async (subscriber) => {
      const result = await adapter.send({
        to: subscriber,
        subject: `Whether — ${headline}`,
        headers: unsubscribeHeaders(subscriber.token, baseUrl),
        text: [block, "", ...subscriberFooterText(subscriber.token, baseUrl)].join("\n"),
        /* The shell every Whether email uses, which gives this one the footer
           and the unsubscribe link its HTML part never carried. The block is
           text a reader pastes into a letter, so all of it is escaped: this
           escaped `<` alone, and an `&` or a quote in a stamp went out raw. */
        html: renderEmailShell({
          title: headline,
          body: `<div style="white-space:pre-wrap;color:${OG_TEXT_SECONDARY};font-size:0.9rem;line-height:1.6;">${escapeHtml(block).replace(/\n/g, "<br/>")}</div>`,
          unsubscribeToken: subscriber.token,
          baseUrl,
        }),
      });
      return emailDeliveryOutcome(result);
    }, { retire: recordRefusedRecipient });
    return tally.sent;
  } catch {
    return 0;
  }
};

/**
 * Cron entry point: fire the month-end pulse when the month advances and the
 * reading differs from the prior month-end. Shared by the daily cron (direct
 * call from worker/index.ts) and the authenticated POST /api/month-end-pulse.
 */
export const runMonthEndPulse = async (options?: {
  snapshot?: OperatingSnapshot;
  weeklyCall?: WeeklyCallContract;
  /** The origin the mail's links carry; a request-triggered run passes its own host. */
  baseUrl?: string;
}): Promise<MonthEndPulseResult> => {
  /* The cron's snapshot, or the stored one for a manual run. With neither there
     is nothing to compare: a report read would serve the bundled copy on an
     outage, and a letter compares month-ends, not fallbacks. */
  const resolved = await resolveOperatingSnapshot({
    given: { snapshot: options?.snapshot, weeklyCall: options?.weeklyCall },
    onMiss: "refuse",
  });
  if (!resolved) {
    return { ok: false, error: "No operating snapshot is available; nothing to compare." };
  }
  const { snapshot, weeklyCall } = resolved;
  const verdict = evaluateMonthEndPulse({
    assessment: snapshot.assessment,
    recordDate: snapshot.recordDate,
    monthlyHistory: getMonthlyRegimeHistory(),
  });

  const kv = getWhetherKv();
  if (!kv) {
    return { ok: false, error: "KV not available; month-end state cannot be recorded." };
  }

  /* This marker is the only thing between a daily cron and a second send to
     every subscriber, so a failed read stops the step rather than reading as
     "never pulsed": an outage is not a missing record. */
  let lastPulsed: string | null;
  try {
    lastPulsed = await kv.get(LAST_PULSED_KEY);
  } catch (error) {
    return {
      ok: false,
      error: `Month-end marker could not be read; nothing sent. ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  if (lastPulsed === verdict.monthKey) {
    return { ok: true, monthKey: verdict.monthKey, changed: verdict.changed, headline: verdict.headline };
  }

  if (!verdict.changed) {
    /* Quiet month: record the pulse so a daily cron does not re-evaluate until
       the next month, but send nothing. */
    await kv.put(LAST_PULSED_KEY, verdict.monthKey).catch(() => undefined);
    return { ok: true, monthKey: verdict.monthKey, changed: false, headline: verdict.headline };
  }

  const block = buildBlock(snapshot, weeklyCall);
  const sentEmail = await sendEmailPulse(verdict.headline, block, options?.baseUrl);
  const postedSlack = await postSlackPulse(verdict.headline, block);
  const postedTeams = await postTeamsPulse(verdict.headline, block);
  await kv.put(LAST_PULSED_KEY, verdict.monthKey).catch(() => undefined);

  return {
    ok: true,
    monthKey: verdict.monthKey,
    changed: true,
    headline: verdict.headline,
    sentEmail,
    postedSlack,
    postedTeams,
  };
};