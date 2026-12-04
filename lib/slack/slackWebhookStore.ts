import { createWebhookStoreSelection, type WebhookStore } from "../delivery/webhookStore";
import { isSlackWebhookUrl } from "./deliverSlackBrief";

/**
 * The channels that subscribed to the Slack post through the form. The store
 * itself is the shared webhook registry (`lib/delivery/webhookStore.ts`), which
 * Teams uses too; this keeps Slack's keys (`slack:sub:`, `slack:active:`), so
 * every subscription stored before the store was shared still lists.
 */
export type SlackWebhookStore = WebhookStore;

const slackStoreSelection = createWebhookStoreSelection({
  keyPrefix: "slack:",
  /* Called, not passed: this module and deliverSlackBrief import each other, so the
     function is not defined yet when this line first runs. */
  isWebhookUrl: (url) => isSlackWebhookUrl(url),
  invalidUrlMessage: "Invalid Slack webhook URL",
});

export const getSlackWebhookStore = (): SlackWebhookStore => slackStoreSelection.get();

export const resetSlackWebhookStore = (): SlackWebhookStore => slackStoreSelection.reset();
