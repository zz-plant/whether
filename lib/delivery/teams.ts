/**
 * The Microsoft Teams channel (2026-12-04): the shared webhook poster
 * (`./webhookChannel.ts`) over the Teams webhooks channels subscribed through
 * the form. Bounded like every Slack post, counted in the one tally, and a
 * workflow a team deleted (404/410) is retired so the next send does not count
 * it. No operator webhook from the environment: the operator's own Teams
 * channel subscribes through the form like any other.
 */
import { isTeamsWebhookUrl, type TeamsMessage } from "../teams/teamsCard";
import { getTeamsWebhookStore } from "../teams/teamsWebhookStore";
import { createWebhookChannel } from "./webhookChannel";

export const teamsChannel = createWebhookChannel<TeamsMessage>({
  name: "teams",
  isWebhookUrl: isTeamsWebhookUrl,
  getStore: () => getTeamsWebhookStore(),
});
