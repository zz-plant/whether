import { createWebhookStoreSelection, type WebhookStore } from "../delivery/webhookStore";
import { isTeamsWebhookUrl } from "./teamsCard";

/**
 * The Teams channels that subscribed through the form: the shared webhook
 * registry (`lib/delivery/webhookStore.ts`) under its own keys, so a Slack
 * listing never returns a Teams URL.
 */
const teamsStoreSelection = createWebhookStoreSelection({
  keyPrefix: "teams:",
  isWebhookUrl: isTeamsWebhookUrl,
  invalidUrlMessage: "Invalid Microsoft Teams workflow webhook URL",
});

export const getTeamsWebhookStore = (): WebhookStore => teamsStoreSelection.get();

export const resetTeamsWebhookStore = (): WebhookStore => teamsStoreSelection.reset();
