import { teamsChannel } from "../delivery/teams";
import {
  briefPreviewText,
  deliverWeeklyChatBrief,
  type SlackDeliveryResult,
  type WeeklyChatBriefOptions,
} from "../slack/deliverSlackBrief";
import { buildTeamsBriefMessage } from "./teamsCard";

/**
 * The Monday brief to every Teams channel that subscribed, as an Adaptive Card,
 * through the same weekly sender as the Slack post (`deliverWeeklyChatBrief`):
 * the same text, the same readiness check, once per webhook per ISO week, the
 * same outcomes. Its own cron step, so a slow Teams edge cannot cost the Slack
 * post its deadline, nor the other way round.
 */
export const deliverTeamsBrief = (options?: WeeklyChatBriefOptions): Promise<SlackDeliveryResult> =>
  deliverWeeklyChatBrief(
    {
      channel: teamsChannel,
      route: "teams/deliver-brief",
      periodPrefix: "weekly-teams",
      label: "Teams",
      buildMessage: (text, recordDate, imageUrl) =>
        buildTeamsBriefMessage(text, { imageUrl, recordDate, fallbackText: briefPreviewText(text, recordDate) }),
    },
    options,
  );
