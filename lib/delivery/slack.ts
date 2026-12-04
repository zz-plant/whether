/**
 * The Slack channel: who gets a post, how one is sent, and what happens to a
 * webhook Slack has revoked.
 *
 * Three senders resolved their targets and posted on their own — the weekly
 * brief (`lib/slack/deliverSlackBrief.ts`), the between-Monday alerts
 * (`lib/alert/checkRegimeChange.ts`) and the month-end pulse
 * (`lib/alert/monthEndPulse.ts`). They agreed on the targets (the env webhook
 * plus every active stored one) and disagreed on the rest: the alerts and the
 * pulse posted with no timeout, so one Slack edge that accepted the connection
 * and never answered held the cron step to its deadline; and the pulse never
 * retired a 404/410 webhook, so a channel that deleted its webhook stayed a
 * target of every month-end. One poster, bounded, for all three — since
 * 2026-12-04 the shared webhook poster (`./webhookChannel.ts`), which Teams
 * posts through too.
 */
import { isSlackWebhookUrl } from "../slack/deliverSlackBrief";
import { getSlackWebhookStore } from "../slack/slackWebhookStore";
import { siteUrl } from "../siteUrl";
import { createWebhookChannel } from "./webhookChannel";

type SlackMessage = { blocks: unknown[]; text?: string };

export const slackChannel = createWebhookChannel<SlackMessage>({
  name: "slack",
  /* Called, not passed: this module and deliverSlackBrief import each other, so the
     function is not defined yet when this line first runs. */
  isWebhookUrl: (url) => isSlackWebhookUrl(url),
  getStore: () => getSlackWebhookStore(),
  envUrlVar: "SLACK_WEBHOOK_URL",
});

/** The block shape every alert and pulse uses: a header, the body, and a button to the brief. */
export const slackAlertBlocks = (header: string, body: string) => [
  { type: "header", text: { type: "plain_text", text: header } },
  { type: "section", text: { type: "mrkdwn", text: body } },
  {
    type: "actions",
    elements: [{ type: "button", text: { type: "plain_text", text: "View brief" }, url: siteUrl, action_id: "open_brief" }],
  },
];
