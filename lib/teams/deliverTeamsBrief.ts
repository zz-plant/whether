import type { OperatingSnapshot } from "../operatingState/types";
import { teamsChannel } from "../delivery/teams";
import { onceFor, weeklyPeriodKey } from "../delivery/onceFor";
import {
  briefPreviewText,
  resolveWeeklyChatBrief,
  summarizeChatDelivery,
  type SlackDeliveryResult,
} from "../slack/deliverSlackBrief";
import { buildTeamsBriefMessage } from "./teamsCard";

/**
 * The Monday brief to every Teams channel that subscribed, as the Slack post
 * goes to Slack: the same text, judged by the same readiness check
 * (`resolveWeeklyChatBrief`), posted once per webhook per ISO week, and reported
 * in the same outcomes. Its own cron step, so a slow Teams edge cannot cost the
 * Slack post its deadline, nor the other way round.
 */
export const deliverTeamsBrief = async (options?: {
  webhookUrls?: string[];
  fetchImpl?: typeof fetch;
  /** The brief text already built, as `deliverSlackBrief` takes it; omitted, it is built here. */
  payload?: { text: string; recordDate: string };
  /** Public URL of this week's stored screenshot; omitted, the card is text as before. */
  imageUrl?: string;
  snapshot?: OperatingSnapshot;
  now?: Date;
  /** Post to channels that already had this week's post. The manual route's opt-in; the cron never passes it. */
  force?: boolean;
}): Promise<SlackDeliveryResult> => {
  const now = options?.now ?? new Date();
  const urls = options?.webhookUrls ?? (await teamsChannel.listTargets());
  if (urls.length === 0) {
    return { ok: true, status: "skipped_unconfigured", attempted: 0, delivered: 0 };
  }

  let payload = options?.payload;
  if (!payload) {
    const brief = await resolveWeeklyChatBrief({ snapshot: options?.snapshot, now, route: "teams/deliver-brief" });
    if (!brief.ok) {
      return {
        ok: false,
        status: brief.status,
        attempted: brief.status === "failed" ? urls.length : 0,
        delivered: 0,
        ...(brief.recordDate ? { recordDate: brief.recordDate } : {}),
        error: brief.error,
      };
    }
    payload = { text: brief.text, recordDate: brief.recordDate };
  }

  const { text, recordDate } = payload;
  const message = buildTeamsBriefMessage(text, {
    imageUrl: options?.imageUrl,
    recordDate,
    fallbackText: briefPreviewText(text, recordDate),
  });
  const tally = await teamsChannel.deliver(urls, message, {
    fetchImpl: options?.fetchImpl,
    once: onceFor(weeklyPeriodKey("weekly-teams", now), { force: options?.force }),
  });

  return summarizeChatDelivery(tally, urls.length, recordDate, "Teams");
};
