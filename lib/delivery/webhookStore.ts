import { getWhetherKv, parseStoredJson, readKvValues, type KvNamespace } from "../runtime/kv";
import { selectStoreByBinding } from "../runtime/storeSelection";
import { sha256Hex } from "../crypto";
import { parseRolePresets, type RolePreset } from "../alert/alertEvaluator";

/**
 * The registry of channel webhooks a chat channel posts to: Slack's incoming
 * webhooks and, since 2026-12-04, Microsoft Teams' Workflows webhooks.
 *
 * This was the Slack store alone (`lib/slack/slackWebhookStore.ts`). Teams needs
 * the same thing — a webhook URL a channel pasted into the form, kept in KV,
 * listed for each send and retired when the channel deletes it — so the store is
 * one implementation keyed by a prefix and a URL check, rather than a copy that
 * would drift from it. Each channel keeps its own keys, so a Slack listing never
 * returns a Teams URL and the other way round.
 *
 * No token. One was minted for `/api/slack/unsubscribe` (deleted 2026-10-27), and
 * no screen ever showed it, so no reader could call that route. The off-ramp is
 * the webhook: deleting it makes the next post 404, and `deactivateByUrl` drops
 * the subscription. Older records still carry a `token`; hydration ignores it.
 */
type WebhookSubscription = {
  webhookUrl: string;
  channelName?: string;
  teamName?: string;
  /** Optional role presets filtering mid-week alerts for this channel; absent/empty receives all. */
  alertRoles?: RolePreset[];
  active: boolean;
  subscribedAt: string;
};

type WebhookSubscribeOptions = {
  channelName?: string;
  teamName?: string;
  alertRoles?: RolePreset[];
};

export interface WebhookStore {
  subscribe(webhookUrl: string, options?: WebhookSubscribeOptions): Promise<WebhookSubscription>;
  deactivateByUrl(webhookUrl: string): Promise<boolean>;
  listActiveWebhooks(): Promise<string[]>;
  listActiveSubscriptions(): Promise<WebhookSubscription[]>;
  getSubscriptionByUrl(webhookUrl: string): Promise<WebhookSubscription | null>;
  backendStatus(): "durable" | "local-fallback";
}

type WebhookStoreSpec = {
  /** The KV key prefix this channel's records sit under, e.g. `slack:`. */
  keyPrefix: string;
  /** Only a URL this passes is stored or listed: the server posts to it, so anything else is a request forgery risk. */
  isWebhookUrl: (url: string) => boolean;
  /** The error a refused URL throws. */
  invalidUrlMessage: string;
};

const hashUrl = (url: string): Promise<string> => sha256Hex(url.trim());

const readStoredString = (source: object, key: string): string | undefined => {
  const value: unknown = Reflect.get(source, key);
  return typeof value === "string" ? value : undefined;
};

const readStoredFlag = (source: object, key: string): boolean => Reflect.get(source, key) === true;

const hydrateWith = (spec: WebhookStoreSpec) => (raw: unknown): WebhookSubscription | null => {
  if (typeof raw !== "object" || raw === null) return null;

  const webhookUrl = readStoredString(raw, "webhookUrl");
  if (!webhookUrl || !spec.isWebhookUrl(webhookUrl)) return null;

  const alertRoles = parseRolePresets(Reflect.get(raw, "alertRoles"));
  return {
    webhookUrl,
    channelName: readStoredString(raw, "channelName"),
    teamName: readStoredString(raw, "teamName"),
    ...(alertRoles ? { alertRoles } : {}),
    active: readStoredFlag(raw, "active"),
    subscribedAt: readStoredString(raw, "subscribedAt") ?? new Date().toISOString(),
  };
};

class InMemoryWebhookStore implements WebhookStore {
  private readonly byUrl = new Map<string, WebhookSubscription>();

  constructor(private readonly spec: WebhookStoreSpec) {}

  saveToMemory(sub: WebhookSubscription): void {
    this.byUrl.set(sub.webhookUrl, sub);
  }

  getByUrl(url: string): WebhookSubscription | null {
    return this.byUrl.get(url) ?? null;
  }

  async listActiveWebhooks(): Promise<string[]> {
    const subs = await this.listActiveSubscriptions();
    return subs.map((s) => s.webhookUrl);
  }

  async listActiveSubscriptions(): Promise<WebhookSubscription[]> {
    const active: WebhookSubscription[] = [];
    for (const sub of this.byUrl.values()) {
      if (sub.active) active.push(sub);
    }
    return active;
  }

  async subscribe(webhookUrl: string, options?: WebhookSubscribeOptions): Promise<WebhookSubscription> {
    const trimmed = webhookUrl.trim();
    if (!this.spec.isWebhookUrl(trimmed)) throw new Error(this.spec.invalidUrlMessage);

    const existing = this.byUrl.get(trimmed);
    if (existing) {
      existing.active = true;
      existing.channelName = options?.channelName ?? existing.channelName;
      existing.teamName = options?.teamName ?? existing.teamName;
      if (options?.alertRoles !== undefined) existing.alertRoles = options.alertRoles;
      return existing;
    }

    const sub: WebhookSubscription = {
      webhookUrl: trimmed,
      channelName: options?.channelName?.trim() || undefined,
      teamName: options?.teamName?.trim() || undefined,
      ...(options?.alertRoles && options.alertRoles.length > 0 ? { alertRoles: options.alertRoles } : {}),
      active: true,
      subscribedAt: new Date().toISOString(),
    };
    this.saveToMemory(sub);
    return sub;
  }

  async deactivateByUrl(webhookUrl: string): Promise<boolean> {
    const sub = this.byUrl.get(webhookUrl);
    if (!sub) return false;
    sub.active = false;
    return true;
  }

  async getSubscriptionByUrl(webhookUrl: string): Promise<WebhookSubscription | null> {
    return this.getByUrl(webhookUrl);
  }

  backendStatus(): "local-fallback" {
    return "local-fallback";
  }
}

class KvWebhookStore implements WebhookStore {
  private readonly fallback: InMemoryWebhookStore;
  private readonly subPrefix: string;
  private readonly activePrefix: string;
  private readonly hydrate: (raw: unknown) => WebhookSubscription | null;

  constructor(
    private readonly kv: KvNamespace,
    private readonly spec: WebhookStoreSpec,
  ) {
    this.fallback = new InMemoryWebhookStore(spec);
    this.subPrefix = `${spec.keyPrefix}sub:`;
    this.activePrefix = `${spec.keyPrefix}active:`;
    this.hydrate = hydrateWith(spec);
  }

  async subscribe(webhookUrl: string, options?: WebhookSubscribeOptions): Promise<WebhookSubscription> {
    const trimmed = webhookUrl.trim();
    if (!this.spec.isWebhookUrl(trimmed)) {
      throw new Error(this.spec.invalidUrlMessage);
    }

    const key = await hashUrl(trimmed);
    const existing = await this.getSubscriptionByUrl(trimmed);
    if (existing) {
      const updated: WebhookSubscription = {
        ...existing,
        active: true,
        channelName: options?.channelName ?? existing.channelName,
        teamName: options?.teamName ?? existing.teamName,
        ...(options?.alertRoles !== undefined ? { alertRoles: options.alertRoles } : {}),
        subscribedAt: existing.subscribedAt || new Date().toISOString(),
      };
      await this.kv.put(this.subPrefix + key, JSON.stringify(updated)).catch(() => undefined);
      await this.kv.put(this.activePrefix + key, key).catch(() => undefined);
      this.fallback.saveToMemory(updated);
      return updated;
    }

    const sub: WebhookSubscription = {
      webhookUrl: trimmed,
      channelName: options?.channelName?.trim() || undefined,
      teamName: options?.teamName?.trim() || undefined,
      ...(options?.alertRoles && options.alertRoles.length > 0 ? { alertRoles: options.alertRoles } : {}),
      active: true,
      subscribedAt: new Date().toISOString(),
    };

    await this.kv.put(this.subPrefix + key, JSON.stringify(sub)).catch(() => undefined);
    await this.kv.put(this.activePrefix + key, key).catch(() => undefined);
    this.fallback.saveToMemory(sub);

    return sub;
  }

  async deactivateByUrl(webhookUrl: string): Promise<boolean> {
    const key = await hashUrl(webhookUrl);
    const sub = parseStoredJson(await this.kv.get(this.subPrefix + key), this.hydrate);
    if (!sub) return false;
    sub.active = false;

    await this.kv.put(this.subPrefix + key, JSON.stringify(sub)).catch(() => undefined);
    await this.kv.delete?.(this.activePrefix + key).catch(() => undefined);
    this.fallback.saveToMemory(sub);
    return true;
  }

  async listActiveWebhooks(): Promise<string[]> {
    const subscriptions = await this.listActiveSubscriptions();
    return subscriptions.map((sub) => sub.webhookUrl);
  }

  async listActiveSubscriptions(): Promise<WebhookSubscription[]> {
    const subscriptions: WebhookSubscription[] = [];
    let cursor: string | undefined;

    do {
      const page = await this.kv.list({ prefix: this.activePrefix, cursor, limit: 1000 });
      const candidateKeys = page.keys
        .map((k) => k.name.slice(this.activePrefix.length))
        .filter(Boolean);

      const raws = await readKvValues(this.kv, candidateKeys.map((k) => this.subPrefix + k));

      for (const raw of raws) {
        const sub = parseStoredJson(raw, this.hydrate);
        if (sub?.active) {
          this.fallback.saveToMemory(sub);
          subscriptions.push(sub);
        }
      }
      cursor = page.cursor;
      if (page.list_complete) break;
    } while (cursor);

    return subscriptions;
  }

  async getSubscriptionByUrl(webhookUrl: string): Promise<WebhookSubscription | null> {
    const key = await hashUrl(webhookUrl);
    const raw = await this.kv.get(this.subPrefix + key);
    if (raw) {
      const sub = parseStoredJson(raw, this.hydrate);
      if (!sub) return this.fallback.getByUrl(webhookUrl);
      this.fallback.saveToMemory(sub);
      return sub;
    }
    return this.fallback.getByUrl(webhookUrl);
  }

  backendStatus(): "durable" {
    return "durable";
  }
}

/** One channel's store, chosen by the KV binding as every store is (`lib/runtime/storeSelection.ts`). */
export const createWebhookStoreSelection = (spec: WebhookStoreSpec) =>
  selectStoreByBinding(
    getWhetherKv,
    (kv): WebhookStore => (kv ? new KvWebhookStore(kv, spec) : new InMemoryWebhookStore(spec)),
  );
