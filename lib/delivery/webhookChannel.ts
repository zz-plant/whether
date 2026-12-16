/**
 * A chat channel that posts JSON to webhooks: who gets a post, how one is sent,
 * and what happens to a webhook the channel has deleted.
 *
 * This was the Slack channel alone (`lib/delivery/slack.ts`, which keeps its
 * history). Microsoft Teams posts the same way — a JSON body to a URL a channel
 * pasted into the form — and needs the same three guards: a bounded post, the
 * one tally (`./fanOut.ts`), and a webhook that answers 404/410 retired so the
 * next send does not count it. One poster for both, so a fix to one reaches the
 * other.
 */
import { releaseBody } from "../marketData/upstream";
import { readSetting } from "../runtime/settings";
import { withDeadline } from "../withDeadline";
import { fanOut, type DeliveryOutcome, type SentMarkers } from "./fanOut";
import type { WebhookStore } from "./webhookStore";
import { alertMatchesRolePreset, type RolePreset } from "../alert/alertEvaluator";

/**
 * How long one webhook post may take. Slack and Teams answer in well under a
 * second; a post still open after this is an edge that will not answer, and
 * every chat send runs inside a cron step whose whole budget is 60s.
 */
const WEBHOOK_POST_TIMEOUT_MS = 10_000;

/** What Slack and Teams answer for a webhook that has been revoked or deleted. */
const GONE_STATUSES = new Set([404, 410]);

type WebhookPostOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

type WebhookChannelSpec = {
  /** Names the channel in logs and in the deadline label. */
  name: string;
  /** Only URLs this passes are posted to. */
  isWebhookUrl: (url: string) => boolean;
  /** The channels that subscribed through the form. */
  getStore: () => WebhookStore;
  /** The operator's own webhook, read from the environment on each send, when the channel has one. */
  envUrlVar?: string;
};

export const createWebhookChannel = <Message>(spec: WebhookChannelSpec) => {
  /** Every webhook a post goes to: the operator's own, plus every channel that subscribed through the form. */
  const listTargets = async (options?: { rolePreset?: RolePreset }): Promise<string[]> => {
    const urls = new Set<string>();
    /* The Worker binding first, then the environment, like every other setting. */
    const envUrl = spec.envUrlVar ? readSetting(spec.envUrlVar) : null;
    if (envUrl && spec.isWebhookUrl(envUrl)) urls.add(envUrl);
    try {
      if (options?.rolePreset) {
        for (const sub of await spec.getStore().listActiveSubscriptions()) {
          if (spec.isWebhookUrl(sub.webhookUrl) && alertMatchesRolePreset({ rolePreset: options.rolePreset }, sub.alertRoles)) {
            urls.add(sub.webhookUrl);
          }
        }
      } else {
        for (const url of await spec.getStore().listActiveWebhooks()) {
          if (spec.isWebhookUrl(url)) urls.add(url);
        }
      }
    } catch (error) {
      console.warn(`[${spec.name}] failed to load stored webhooks`, error);
    }
    return [...urls];
  };

  /** One post to one webhook, bounded. Never throws. */
  const post = async (url: string, message: Message, options: WebhookPostOptions = {}): Promise<DeliveryOutcome> => {
    const doFetch = options.fetchImpl ?? globalThis.fetch;
    const timeoutMs = options.timeoutMs ?? WEBHOOK_POST_TIMEOUT_MS;
    try {
      const response = await withDeadline(
        doFetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(message),
          signal: AbortSignal.timeout(timeoutMs),
        }),
        timeoutMs,
        `${spec.name}-post`,
      );
      /* Only the status is read. The fan-out runs posts side by side, and an unread body
         holds one of a Worker's six connections until the runtime cancels it. */
      await releaseBody(response);
      if (response.ok) return "sent";
      return GONE_STATUSES.has(response.status) ? "gone" : "failed";
    } catch {
      return "failed";
    }
  };

  /** Stops counting a deleted webhook as a target. Awaited by the fan-out, never thrown. */
  const retire = async (url: string): Promise<void> => {
    await spec.getStore().deactivateByUrl(url).catch(() => undefined);
  };

  /** One message to every target, retiring the ones the channel says are gone. */
  const deliver = (
    targets: readonly string[],
    message: Message,
    options: WebhookPostOptions & { once?: SentMarkers } = {},
  ) =>
    fanOut(targets, (url) => post(url, message, options), {
      retire,
      once: options.once ? { markers: options.once, keyOf: (url) => url } : undefined,
    });

  /**
   * One message to every current target, for the alert and pulse senders that
   * have no target list of their own. How many posts landed; 0 with no targets.
   * Throws as `listTargets` and `deliver` do, so each caller keeps its own guard.
   */
  const broadcast = async (message: Message, options?: { rolePreset?: RolePreset }): Promise<number> => {
    const targets = await listTargets(options);
    if (targets.length === 0) return 0;
    const tally = await deliver(targets, message);
    return tally.sent;
  };

  return { listTargets, post, retire, deliver, broadcast };
};
