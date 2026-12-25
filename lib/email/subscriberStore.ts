import { getJson, getWhetherKv, parseStoredJson, readKvValues, type KvNamespace } from "../runtime/kv";
import { selectStoreByBinding } from "../runtime/storeSelection";
import { parsePlanLines, parsePlanRunway, type PlanLines, type PlanRunway } from "../alert/planLines";
import { parseRolePresets, type RolePreset } from "../alert/alertEvaluator";
import { isRunwayBand, type RunwayBand } from "../report/company/operatorRunway";
import { isOperatorStage, type OperatorStage } from "../report/company/operatorStage";
/**
 * Subscriber storage using Cloudflare KV.
 * Stores individual subscriber records keyed by email
 * and verification/unsubscribe tokens for one-click links.
 *
 * The binding is WHETHER_DURABLE_KV, resolved by `getWhetherKv` like every other store.
 */

export type Subscriber = {
  email: string;
  verified: boolean;
  subscribedAt: string;
  token: string;
  active: boolean;
  /**
   * Opt-in to regime-change alert mail, separate from the weekly brief.
   *
   * It lives here rather than in a device-keyed `alert-pref:` record because that
   * keyspace could never route: the browser keys those on a random client UUID, and
   * `resolveRecipientEmail` only accepted a subscriber token — a value that reaches
   * nobody but the subscriber's own inbox. Every record written from the panel was
   * therefore skipped at delivery. Consent belongs where the verified address does.
   *
   * Absent on records written before 2026-09-07; `hydrateSubscriber` reads those as
   * false, so nobody is enrolled by the migration.
   */
  alerts: boolean;
  /**
   * Optional role presets (`CFO` | `COO` | `CTO` | `CPO`) filtering which alerts reach this inbox.
   * Absent or empty means all alerts (default).
   */
  alertRoles?: RolePreset[];
  /** Pending role-preset update awaiting inbox confirmation. */
  pendingAlertRoles?: RolePreset[];
  /**
   * Receives the Monday brief. False only for someone who asked for alert mail and
   * nothing else — the "tell me when this changes" signup, for a reader who wants
   * the one email that matters rather than a weekly one.
   *
   * Absent on every record written before 2026-09-23, and every one of those
   * subscribed to the weekly brief, so `hydrateSubscriber` reads absent as true.
   */
  weekly: boolean;
  /**
   * The lines this subscriber set for their own plan on /operate, alerted the day
   * one starts to hold (`evaluatePlanLineCrossings`). Empty for everyone else.
   */
  planLines: PlanLines[];
  /**
   * Lines a subscribe request asked for, not yet confirmed. A request can name any
   * address, so a set of lines takes effect only when the confirmation link in that
   * inbox is clicked (`verifyEmail`); until then the standing lines are untouched.
   */
  pendingPlanLines?: PlanLines[];
  /**
   * The runway band the reader had chosen when they set `planLines`, and the day
   * (`PlanRunway`): a crossing email says what the crossing means at that band, so
   * one line crossed reads differently at six months of runway than at two years.
   * The band only. It arrives with the lines, waits with them for the inbox, and
   * is replaced or cleared with them.
   */
  planRunway?: PlanRunway;
  /** The company stage this address set when it subscribed; absent means the published call. */
  stage?: OperatorStage;
  /**
   * The runway band the reader has chosen on the site, independent of plan
   * lines. A company under six months reads the cash-first note for its band;
   * without this it got the generic brief until it happened to set lines.
   */
  runwayBand?: RunwayBand;
  /** The band does not age from `subscribedAt`: revenue covered spending, so nothing was counting down. */
  runwayBandFixed?: true;
  /**
   * A hard bounce, a complaint, or an address the owner retired. Suppressed
   * addresses stay on record but are dropped from every send list, so a dead
   * mailbox is not retried every Monday.
   */
  suppressed?: boolean;
  /**
   * When Cloudflare first refused a send to this address because it is on its
   * suppression list. A second refusal a day or more later suppresses the address
   * here (`withDeliveryRefusal`); a confirmation from the inbox clears both.
   */
  deliveryRefusedAt?: string;
  /** The band sent with `pendingPlanLines`. Absent beside pending lines means they carry none. */
  pendingPlanRunway?: PlanRunway;
  /**
   * Choices a request made for an address that has already confirmed: alert mail,
   * the Monday brief, or reactivating a record that unsubscribed. Applied by
   * `verifyEmail`. Before 2026-10-01 they took effect on the request, so anyone who
   * knew an address could switch off its Monday brief or re-enroll someone who had
   * left; consent for a change now comes from the inbox, as it does for the first
   * subscription.
   */
  pendingFlags?: PendingFlags;
  /**
   * The link that confirms the pending change, or for an address that never
   * confirmed, the subscription itself. Issued fresh by every request, so a newer
   * request retires an older email's link, and good for `CONFIRM_TTL_MS`.
   *
   * Until 2026-10-02 the confirmation link carried `token`, which every Monday
   * brief and alert footer also carries for unsubscribing and which never
   * changes: anyone holding one forwarded email could request a change for its
   * reader and then confirm it themselves.
   */
  confirmToken?: string;
  /** When `confirmToken` was issued. */
  confirmRequestedAt?: string;
  /**
   * When this address was last sent a confirmation email (or a "nothing to
   * confirm" note), within the last day. Bounds how much mail a stranger can
   * point at an inbox: the IP rate limit alone let anyone rotating addresses
   * send one inbox a confirmation every few seconds.
   */
  confirmMailSentAt?: string[];
};

type PendingFlags = { alerts?: boolean; weekly?: boolean; reactivate?: boolean };

type SubscribeOptions = {
  /** Omitted leaves an existing subscriber's choice alone; a new record defaults to false. */
  alerts?: boolean;
  /** Optional role presets filtering alert mail (`CFO`, `COO`, `CTO`, `CPO`). */
  alertRoles?: RolePreset[];
  /**
   * Omitted leaves an existing subscriber's choice alone; a new record defaults to true,
   * except one created only to watch plan lines, which asked for those emails and no Monday one.
   */
  weekly?: boolean;
  /** Held as `pendingPlanLines` until the address confirms; an empty list clears the lines. */
  planLines?: PlanLines[];
  /**
   * `planLines` joins the lines the address already watches instead of replacing them: an
   * answer page asks about its one area. An area already watched keeps the reader's own numbers.
   */
  addPlanLines?: boolean;
  /** The reader's runway band, sent with `planLines`; kept only beside a non-empty set of lines. */
  runwayBand?: RunwayBand;
  /** The band does not age: revenue covers the reader's spending, so nothing counts down. */
  runwayBandFixed?: boolean;
  /**
   * The company stage the reader set on the site. Kept on the record so the
   * Monday brief can print the rules scaled to it. Set only when the record is
   * created: a request can name any address, and re-rendering someone else's
   * brief for another stage is a change only their inbox should make.
   */
  stage?: OperatorStage;
};

/**
 * Whether a request's lines would change what the record watches: different
 * lines, or the same lines with a different runway band beside them. Asking for
 * exactly what is already set issues no link, since there is nothing to confirm.
 */
const planLinesRequestChanges = (existing: Subscriber, planLines: PlanLines[], runwayBand: RunwayBand | undefined) => {
  if (JSON.stringify(planLines) !== JSON.stringify(existing.planLines)) return true;
  const requestedBand = planLines.length > 0 ? runwayBand : undefined;
  return requestedBand !== existing.planRunway?.band;
};

/** The band to hold beside a request's lines, dated today, or nothing. */
const pendingRunwayFor = (options: SubscribeOptions | undefined, now: Date): Pick<Subscriber, "pendingPlanRunway"> =>
  options?.planLines && options.planLines.length > 0 && options.runwayBand
    ? { pendingPlanRunway: { band: options.runwayBand, setOn: now.toISOString(), ...(options.runwayBandFixed ? { fixed: true } : {}) } }
    : {};

/**
 * The lines and band to hold for the inbox, or nothing when the request changes neither.
 *
 * An answer page asks about one area (`addPlanLines`), so its line joins the lines this
 * address watches or has waiting: replacing them would drop hiring when the same reader asked
 * about fundraising. An area already watched keeps the numbers the reader chose, and the band
 * beside the lines stays as it was, since that request carries none.
 */
const pendingLinesFor = (
  existing: Subscriber,
  options: SubscribeOptions | undefined,
  now: Date,
): Pick<Subscriber, "pendingPlanLines" | "pendingPlanRunway"> => {
  if (!options?.planLines) return {};
  if (!options.addPlanLines) {
    return planLinesRequestChanges(existing, options.planLines, options.runwayBand)
      ? { pendingPlanLines: options.planLines, ...pendingRunwayFor(options, now) }
      : {};
  }
  const watched = existing.pendingPlanLines ?? existing.planLines;
  const lines = [...watched, ...options.planLines.filter((line) => !watched.some((held) => held.area === line.area))];
  if (JSON.stringify(lines) === JSON.stringify(existing.planLines)) return {};
  const runway = existing.pendingPlanLines ? existing.pendingPlanRunway : existing.planRunway;
  return { pendingPlanLines: lines, ...(runway ? { pendingPlanRunway: runway } : {}) };
};

export interface SubscriberStore {
  subscribe(email: string, options?: SubscribeOptions): Promise<Subscriber>;
  unsubscribe(token: string): Promise<boolean>;
  /**
   * The record a confirmation link would change, while the link still works.
   * Changes nothing: a link scanner fetching the link must not confirm it.
   */
  getPendingConfirmation(token: string): Promise<Subscriber | null>;
  /** Applies what the link confirms and returns the record as it now stands, or null for a dead link. */
  verifyEmail(token: string): Promise<Subscriber | null>;
  /** Notes that a confirmation email went to this address at `at`. */
  recordConfirmationMail(email: string, at: Date): Promise<void>;
  getActiveSubscriptions(): Promise<string[]>;
  /** Active, verified subscribers. Carries the token, which the unsubscribe link needs. */
  listActiveSubscribers(): Promise<Subscriber[]>;
  /** The subset of those who opted into alert mail. */
  listAlertSubscribers(): Promise<Subscriber[]>;
  /** The subset of those who receive the Monday brief. */
  listWeeklySubscribers(): Promise<Subscriber[]>;
  getSubscriberByEmail(email: string): Promise<Subscriber | null>;
  getSubscriberByToken(token: string): Promise<Subscriber | null>;
  /** Stop sending to an address without deleting its record: a hard bounce or a complaint. */
  suppress(email: string): Promise<boolean>;
  /** Notes that Cloudflare refused a send to this address at `at`; true when that suppresses it. */
  recordDeliveryRefusal(email: string, at: Date): Promise<boolean>;
  backendStatus(): "durable" | "local-fallback";
}

const SUB_PREFIX = "email:sub:";
const TOKEN_PREFIX = "email:token:";
const ACTIVE_PREFIX = "email:active:";
const CONFIRM_PREFIX = "email:confirm:";

/** How long a confirmation link works. A held change nobody confirms in a week was not wanted. */
const CONFIRM_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/* A reader fixing a typo sends two or three in a row; a day's worth covers a
   reader who changes their mind twice. Past that it is someone else's mail. */
const CONFIRM_MAILS_PER_HOUR = 3;
const CONFIRM_MAILS_PER_DAY = 6;

const recentConfirmMails = (sub: Pick<Subscriber, "confirmMailSentAt">, now: Date) =>
  (sub.confirmMailSentAt ?? []).filter((at) => {
    const sent = Date.parse(at);
    return Number.isFinite(sent) && now.getTime() - sent < DAY_MS;
  });

/**
 * Whether this address has had as much confirmation mail as it gets for now.
 * A request over the cap changes nothing and sends nothing, and the caller is
 * answered exactly as if it had, so the cap says nothing about the address.
 * The cost: someone can spend an address's allowance and hold its own changes
 * for a day. Its unsubscribe link is not limited.
 */
export const confirmationMailCapped = (sub: Pick<Subscriber, "confirmMailSentAt">, now: Date): boolean => {
  const recent = recentConfirmMails(sub, now);
  const lastHour = recent.filter((at) => now.getTime() - Date.parse(at) < HOUR_MS);
  return recent.length >= CONFIRM_MAILS_PER_DAY || lastHour.length >= CONFIRM_MAILS_PER_HOUR;
};

const withConfirmationMail = (sub: Subscriber, at: Date): Subscriber => ({
  ...sub,
  confirmMailSentAt: [...recentConfirmMails(sub, at), at.toISOString()],
});

const generateToken = (): string => crypto.randomUUID();

const readStoredString = (source: object, key: string): string | undefined => {
  const value: unknown = Reflect.get(source, key);
  return typeof value === "string" ? value : undefined;
};

/** `=== true`, so a missing or non-boolean field reads as false rather than as consent. */
const readStoredFlag = (source: object, key: string): boolean => Reflect.get(source, key) === true;

/** `!== false`, for a field whose absence predates it and meant yes. */
const readStoredFlagDefaultOn = (source: object, key: string): boolean => Reflect.get(source, key) !== false;

const readPendingFlags = (raw: object): Pick<Subscriber, "pendingFlags"> => {
  const stored: unknown = Reflect.get(raw, "pendingFlags");
  if (typeof stored !== "object" || stored === null) return {};
  const flag = (key: keyof PendingFlags) => {
    const value: unknown = Reflect.get(stored, key);
    return typeof value === "boolean" ? { [key]: value } : {};
  };
  const pending: PendingFlags = { ...flag("alerts"), ...flag("weekly"), ...flag("reactivate") };
  return Object.keys(pending).length > 0 ? { pendingFlags: pending } : {};
};

/** The record with no change waiting on its inbox. */
const withoutPending = (sub: Subscriber): Subscriber => {
  const {
    pendingFlags: _flags,
    pendingPlanLines: _lines,
    pendingPlanRunway: _runway,
    pendingAlertRoles: _roles,
    confirmToken: _token,
    confirmRequestedAt: _at,
    ...rest
  } = sub;
  return rest;
};

const issueConfirmation = (now: Date): Pick<Subscriber, "confirmToken" | "confirmRequestedAt"> => ({
  confirmToken: generateToken(),
  confirmRequestedAt: now.toISOString(),
});

/**
 * What a request asks of a record that already exists, held until the inbox says
 * yes: the endpoint takes any address, so no request changes a record on arrival,
 * confirmed or not. Each request replaces whatever an earlier one left waiting,
 * with a new link, so the link in an older email stops working rather than
 * confirming a change it never described.
 */
const applySubscribeRequest = (existing: Subscriber, options: SubscribeOptions | undefined, now: Date): Subscriber => {
  const pendingFlags: PendingFlags = {};
  for (const key of ["alerts", "weekly"] as const) {
    const requested = options?.[key];
    if (requested !== undefined && requested !== existing[key]) pendingFlags[key] = requested;
  }
  if (!existing.active) pendingFlags.reactivate = true;
  const alertRolesChanged =
    options?.alertRoles !== undefined &&
    JSON.stringify(options.alertRoles) !== JSON.stringify(existing.alertRoles ?? []);
  const change: Pick<Subscriber, "pendingFlags" | "pendingPlanLines" | "pendingPlanRunway" | "pendingAlertRoles"> = {
    ...(Object.keys(pendingFlags).length > 0 ? { pendingFlags } : {}),
    ...pendingLinesFor(existing, options, now),
    ...(alertRolesChanged && options?.alertRoles ? { pendingAlertRoles: options.alertRoles } : {}),
  };
  /* A confirmed address asking for what it already has gets no link: there is
     nothing for one to confirm. */
  const needsConfirmation = !existing.verified || Object.keys(change).length > 0;
  return { ...withoutPending(existing), ...change, ...(needsConfirmation ? issueConfirmation(now) : {}) };
};

/**
 * Whether `token` confirms `sub` at `now`: its current link, inside a week. A
 * record from before confirmation links existed was mailed its permanent `token`
 * instead, which still confirms it only if it never confirmed: once it has, that
 * token is in the footer of every email it receives.
 */
const confirms = (sub: Subscriber, token: string, now: number): boolean => {
  if (sub.confirmToken) {
    if (sub.confirmToken !== token) return false;
    const issued = Date.parse(sub.confirmRequestedAt ?? "");
    return Number.isFinite(issued) && now - issued < CONFIRM_TTL_MS;
  }
  return !sub.verified && sub.token === token;
};

/**
 * The record once its inbox has said yes. A suppression is lifted with it: the
 * reader confirmed from an email that reached them, so the address takes mail.
 */
const confirmedRecord = (sub: Subscriber): Subscriber => {
  const { suppressed: _lifted, deliveryRefusedAt: _cleared, ...confirmed } = withoutPending(withPendingApplied(sub));
  return { ...confirmed, verified: true };
};

/* How long a refusal is remembered when no second one follows. */
const REFUSAL_MEMORY_MS = 30 * DAY_MS;

/**
 * The record after Cloudflare refused a send to it (`E_RECIPIENT_SUPPRESSED`).
 *
 * Cloudflare keeps the suppression list, and a bounce never reaches this Worker:
 * the refusal on the next send is how the record learns of one. One refusal is not
 * enough to stop sending. Cloudflare lists a soft bounce (a full mailbox) for 24
 * hours, a hard bounce for seven days or for good, and a complaint for good
 * (developers.cloudflare.com/email-service/concepts/suppressions/). So a second
 * refusal at least a day after the first, within 30 days, is a listing a soft bounce
 * does not explain, and the address is suppressed here. Until then each refusal is
 * a send that did not go, not a failed one.
 */
const withDeliveryRefusal = (sub: Subscriber, at: Date): Subscriber => {
  const since = at.getTime() - Date.parse(sub.deliveryRefusedAt ?? "");
  if (since >= DAY_MS && since <= REFUSAL_MEMORY_MS) return { ...sub, suppressed: true };
  if (since >= 0 && since < DAY_MS) return sub;
  return { ...sub, deliveryRefusedAt: at.toISOString() };
};

/** The record as it will read once the address confirms: what a confirmation email promises. */
export const withPendingApplied = (sub: Subscriber): Subscriber => {
  const { pendingFlags, pendingAlertRoles, ...rest } = promotePendingPlanLines(sub);
  const withRoles: Subscriber = pendingAlertRoles !== undefined
    ? { ...rest, ...(pendingAlertRoles.length > 0 ? { alertRoles: pendingAlertRoles } : {}) }
    : { ...rest };
  if (pendingAlertRoles && pendingAlertRoles.length === 0) {
    delete withRoles.alertRoles;
  }
  if (!pendingFlags) return withRoles;
  return {
    ...withRoles,
    alerts: pendingFlags.alerts ?? withRoles.alerts,
    weekly: pendingFlags.weekly ?? withRoles.weekly,
    active: pendingFlags.reactivate ? true : withRoles.active,
  };
};

const readDeliveryRefusal = (raw: object): Pick<Subscriber, "deliveryRefusedAt"> => {
  const refusedAt = readStoredString(raw, "deliveryRefusedAt");
  return refusedAt ? { deliveryRefusedAt: refusedAt } : {};
};

const readConfirmMails = (raw: object): Pick<Subscriber, "confirmMailSentAt"> => {
  const stored: unknown = Reflect.get(raw, "confirmMailSentAt");
  if (!Array.isArray(stored)) return {};
  const times = stored.filter((value): value is string => typeof value === "string");
  return times.length > 0 ? { confirmMailSentAt: times } : {};
};

const readConfirmation = (raw: object): Pick<Subscriber, "confirmToken" | "confirmRequestedAt"> => {
  const confirmToken = readStoredString(raw, "confirmToken");
  const confirmRequestedAt = readStoredString(raw, "confirmRequestedAt");
  return confirmToken && confirmRequestedAt ? { confirmToken, confirmRequestedAt } : {};
};

const readPendingPlanLines = (raw: object): Pick<Subscriber, "pendingPlanLines" | "pendingPlanRunway"> => {
  const pending = parsePlanLines(Reflect.get(raw, "pendingPlanLines"));
  if (!pending) return {};
  const runway = parsePlanRunway(Reflect.get(raw, "pendingPlanRunway"));
  return { pendingPlanLines: pending, ...(runway ? { pendingPlanRunway: runway } : {}) };
};

/**
 * A confirmed address takes the lines it asked for, and the band that came with
 * them; the pending copies are consumed. A set of lines sent without a band
 * clears the old one, which described the company when the old lines were set.
 */
const promotePendingPlanLines = (sub: Subscriber): Subscriber => {
  if (!sub.pendingPlanLines) return sub;
  const { pendingPlanLines, pendingPlanRunway, planRunway: _replaced, ...rest } = sub;
  return { ...rest, planLines: pendingPlanLines, ...(pendingPlanRunway ? { planRunway: pendingPlanRunway } : {}) };
};

const readPlanRunway = (raw: object): Pick<Subscriber, "planRunway"> => {
  const runway = parsePlanRunway(Reflect.get(raw, "planRunway"));
  return runway ? { planRunway: runway } : {};
};

/**
 * Builds a Subscriber out of a stored record, field by field.
 *
 * Stored records predate the `alerts` field, and every one of them reads as opted out —
 * the migration enrolls nobody. Read rather than asserted because this is JSON out of KV:
 * a record missing an email or a token is no record at all, and `verified` and `active`
 * default to false, so a malformed one cannot become a recipient.
 */
const hydrateSubscriber = (raw: unknown): Subscriber | null => {
  if (typeof raw !== "object" || raw === null) return null;

  const email = readStoredString(raw, "email");
  const token = readStoredString(raw, "token");
  if (!email || !token) return null;

  return {
    email,
    token,
    verified: readStoredFlag(raw, "verified"),
    active: readStoredFlag(raw, "active"),
    subscribedAt: readStoredString(raw, "subscribedAt") ?? new Date().toISOString(),
    alerts: readStoredFlag(raw, "alerts"),
    ...(parseRolePresets(Reflect.get(raw, "alertRoles")) ? { alertRoles: parseRolePresets(Reflect.get(raw, "alertRoles")) } : {}),
    ...(parseRolePresets(Reflect.get(raw, "pendingAlertRoles"))
      ? { pendingAlertRoles: parseRolePresets(Reflect.get(raw, "pendingAlertRoles")) }
      : {}),
    weekly: readStoredFlagDefaultOn(raw, "weekly"),
    planLines: parsePlanLines(Reflect.get(raw, "planLines")) ?? [],
    ...(isOperatorStage(Reflect.get(raw, "stage")) ? { stage: Reflect.get(raw, "stage") as OperatorStage } : {}),
    ...(isRunwayBand(Reflect.get(raw, "runwayBand")) ? { runwayBand: Reflect.get(raw, "runwayBand") as RunwayBand } : {}),
    ...(Reflect.get(raw, "runwayBandFixed") === true ? { runwayBandFixed: true } : {}),
    ...(Reflect.get(raw, "suppressed") === true ? { suppressed: true } : {}),
    ...readDeliveryRefusal(raw),
    ...readPlanRunway(raw),
    ...readPendingPlanLines(raw),
    ...readPendingFlags(raw),
    ...readConfirmation(raw),
    ...readConfirmMails(raw),
  };
};

/** A first request for an address: nothing is sent to it until the link this issues is clicked. */
const newSubscriber = (email: string, options: SubscribeOptions | undefined, now: Date): Subscriber => ({
  email,
  verified: false,
  subscribedAt: now.toISOString(),
  token: generateToken(),
  active: true,
  alerts: options?.alerts === true,
  ...(options?.alertRoles && options.alertRoles.length > 0 ? { alertRoles: options.alertRoles } : {}),
  weekly: options?.weekly ?? !options?.planLines,
  planLines: [],
  ...(options?.stage ? { stage: options.stage } : {}),
  ...(options?.runwayBand ? { runwayBand: options.runwayBand } : {}),
  ...(options?.runwayBand && options.runwayBandFixed ? { runwayBandFixed: true } : {}),
  ...(options?.planLines ? { pendingPlanLines: options.planLines, ...pendingRunwayFor(options, now) } : {}),
  ...issueConfirmation(now),
});

const normalizeEmail = (raw: string): string | null => {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed.includes("@") || trimmed.length < 5 || trimmed.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) return null;
  return trimmed;
};

/** An address that does not normalize: the caller's input, so the routes answer it with a 400. */
export class InvalidEmailError extends Error {
  constructor() {
    super("Invalid email address");
    this.name = "InvalidEmailError";
  }
}

class KvSubscriberStore implements SubscriberStore {
  private readonly fallback = new InMemorySubscriberStore();

  constructor(private readonly kv: KvNamespace) {}

  async subscribe(email: string, options?: SubscribeOptions): Promise<Subscriber> {
    const normalized = normalizeEmail(email);
    if (!normalized) {
      throw new InvalidEmailError();
    }

    const existing = await this.getSubscriberByEmail(normalized);
    if (existing) {
      // An omitted option keeps the standing choice: re-subscribing from a form that
      // does not ask about alerts must not silently switch them off.
      const updated: Subscriber = {
        ...applySubscribeRequest(existing, options, new Date()),
        subscribedAt: existing.subscribedAt || new Date().toISOString(),
      };
      await this.kv.put(SUB_PREFIX + normalized, JSON.stringify(updated)).catch(() => { /* non-fatal: in-memory fallback already saved */ });
      await this.kv.put(TOKEN_PREFIX + updated.token, normalized).catch(() => { /* non-fatal: token index repaired when KV is available */ });
      if (existing.confirmToken) {
        await this.kv.delete?.(CONFIRM_PREFIX + existing.confirmToken).catch(() => undefined);
      }
      await this.indexConfirmation(updated);
      if (updated.verified && updated.active) {
        await this.kv.put(ACTIVE_PREFIX + normalized, normalized).catch(() => { /* non-fatal: active index repaired when KV is available */ });
      }
      this.fallback.saveToMemory(updated);
      return updated;
    }

    const subscriber = newSubscriber(normalized, options, new Date());
    await this.kv.put(SUB_PREFIX + normalized, JSON.stringify(subscriber)).catch(() => { /* non-fatal: in-memory fallback already saved */ });
    await this.kv.put(TOKEN_PREFIX + subscriber.token, normalized).catch(() => { /* non-fatal: in-memory fallback already saved */ });
    await this.indexConfirmation(subscriber);
    this.fallback.saveToMemory(subscriber);

    return subscriber;
  }

  /** The confirm link's index entry, which KV drops on its own once the link has expired. */
  private async indexConfirmation(sub: Subscriber): Promise<void> {
    if (!sub.confirmToken) return;
    await this.kv
      .put(CONFIRM_PREFIX + sub.confirmToken, sub.email, { expirationTtl: CONFIRM_TTL_MS / 1000 })
      .catch(() => { /* non-fatal: in-memory fallback already saved */ });
  }

  async unsubscribe(token: string): Promise<boolean> {
    const email = await this.kv.get(TOKEN_PREFIX + token);
    if (!email) return false;

    /* A record that does not parse reads as none, like one that fails hydration: a
       truncated value must not turn an unsubscribe into a 500. */
    const stored = parseStoredJson(await this.kv.get(SUB_PREFIX + email), hydrateSubscriber);
    if (!stored) return false;
    // Leaving also drops anything waiting on the inbox, so no older link can undo it.
    const sub: Subscriber = { ...withoutPending(stored), active: false };
    await this.kv.put(SUB_PREFIX + email, JSON.stringify(sub)).catch(() => { /* non-fatal: in-memory fallback already saved */ });
    await this.kv.delete?.(ACTIVE_PREFIX + email).catch(() => undefined);
    if (stored.confirmToken) {
      await this.kv.delete?.(CONFIRM_PREFIX + stored.confirmToken).catch(() => undefined);
    }
    this.fallback.saveToMemory(sub);
    return true;
  }

  /*
   * From KV only, never the in-memory copy. That copy is this isolate's last sight
   * of the record, which can predate the newer request that retired a link or the
   * unsubscribe that dropped it; confirming against it wrote the stale record back
   * over the real one, so an old link could re-enroll a reader who had left.
   */
  async getPendingConfirmation(token: string): Promise<Subscriber | null> {
    const email = (await this.kv.get(CONFIRM_PREFIX + token)) ?? (await this.kv.get(TOKEN_PREFIX + token));
    if (!email) return null;
    const sub = await getJson(this.kv, SUB_PREFIX + email, hydrateSubscriber);
    return sub && confirms(sub, token, Date.now()) ? sub : null;
  }

  async verifyEmail(token: string): Promise<Subscriber | null> {
    const pending = await this.getPendingConfirmation(token);
    if (!pending) return null;

    const sub = confirmedRecord(pending);
    await this.kv.put(SUB_PREFIX + sub.email, JSON.stringify(sub)).catch(() => { /* non-fatal: in-memory fallback already saved */ });
    await this.kv.delete?.(CONFIRM_PREFIX + token).catch(() => undefined);
    if (sub.active) {
      await this.kv.put(ACTIVE_PREFIX + sub.email, sub.email).catch(() => undefined);
    }
    this.fallback.saveToMemory(sub);
    return sub;
  }

  async recordConfirmationMail(email: string, at: Date): Promise<void> {
    const current = await this.getSubscriberByEmail(email);
    if (!current) return;
    const sub = withConfirmationMail(current, at);
    await this.kv.put(SUB_PREFIX + sub.email, JSON.stringify(sub)).catch(() => { /* non-fatal: in-memory fallback already saved */ });
    this.fallback.saveToMemory(sub);
  }

  async getActiveSubscriptions(): Promise<string[]> {
    const subscribers = await this.listActiveSubscribers();
    return subscribers.map((sub) => sub.email);
  }

  async listAlertSubscribers(): Promise<Subscriber[]> {
    const subscribers = await this.listActiveSubscribers();
    return subscribers.filter((sub) => sub.alerts);
  }

  async listWeeklySubscribers(): Promise<Subscriber[]> {
    const subscribers = await this.listActiveSubscribers();
    return subscribers.filter((sub) => sub.weekly);
  }

  async listActiveSubscribers(): Promise<Subscriber[]> {
    const subscribers: Subscriber[] = [];
    let cursor: string | undefined;

    do {
      const page = await this.kv.list({ prefix: ACTIVE_PREFIX, cursor, limit: 1000 });
      const candidateEmails = page.keys
        .map((key) => key.name.slice(ACTIVE_PREFIX.length))
        .filter(Boolean);

      /* One bulk read per hundred records. The per-email read this replaced also rewrote
         each subscriber's token and active index keys on every listing — a repair that
         belongs to the single-record read, not to the weekly fan-out. */
      const raws = await readKvValues(this.kv, candidateEmails.map((email) => SUB_PREFIX + email));

      for (const raw of raws) {
        const sub = parseStoredJson(raw, hydrateSubscriber);
        if (sub?.active && sub.verified && !sub.suppressed) {
          this.fallback.saveToMemory(sub);
          subscribers.push(sub);
        }
      }
      cursor = page.cursor;
      if (page.list_complete) break;
    } while (cursor);

    return subscribers;
  }

  async getSubscriberByEmail(email: string): Promise<Subscriber | null> {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;

    const raw = await this.kv.get(SUB_PREFIX + normalized);
    if (raw) {
      const sub = parseStoredJson(raw, hydrateSubscriber);
      // A record with no email or token is unusable; fall through to the in-memory copy
      // rather than reindexing junk into the token and active keyspaces.
      if (!sub) return this.fallback.getByEmail(normalized);
      await this.kv.put(TOKEN_PREFIX + sub.token, normalized).catch(() => undefined);
      if (sub.active && sub.verified) {
        await this.kv.put(ACTIVE_PREFIX + normalized, normalized).catch(() => undefined);
      }
      this.fallback.saveToMemory(sub);
      return sub;
    }
    return this.fallback.getByEmail(normalized);
  }

  async suppress(email: string): Promise<boolean> {
    const normalized = normalizeEmail(email);
    if (!normalized) return false;
    const existing = await this.getSubscriberByEmail(normalized);
    if (!existing) return false;
    const sub: Subscriber = { ...existing, suppressed: true };
    await this.kv.put(SUB_PREFIX + normalized, JSON.stringify(sub)).catch(() => { /* non-fatal */ });
    this.fallback.saveToMemory(sub);
    return true;
  }

  async recordDeliveryRefusal(email: string, at: Date): Promise<boolean> {
    const existing = await this.getSubscriberByEmail(email);
    if (!existing) return false;
    const sub = withDeliveryRefusal(existing, at);
    if (sub !== existing) {
      await this.kv.put(SUB_PREFIX + existing.email, JSON.stringify(sub)).catch(() => { /* non-fatal */ });
      this.fallback.saveToMemory(sub);
    }
    return sub.suppressed === true && existing.suppressed !== true;
  }

  async getSubscriberByToken(token: string): Promise<Subscriber | null> {
    const email = await this.kv.get(TOKEN_PREFIX + token);
    if (!email) return this.fallback.getByToken(token);
    return this.getSubscriberByEmail(email);
  }

  backendStatus(): "durable" {
    return "durable";
  }
}

class InMemorySubscriberStore implements SubscriberStore {
  private readonly byEmail = new Map<string, Subscriber>();
  private readonly byToken = new Map<string, string>();
  /* Never pruned: `confirms` checks the record's current link, so an entry for a
     retired one finds the record and is refused. */
  private readonly byConfirmToken = new Map<string, string>();

  saveToMemory(sub: Subscriber): void {
    this.byEmail.set(sub.email, sub);
    this.byToken.set(sub.token, sub.email);
    if (sub.confirmToken) this.byConfirmToken.set(sub.confirmToken, sub.email);
  }

  /** A record by its confirm link or its permanent token. */
  getByAnyToken(token: string): Subscriber | null {
    const email = this.byConfirmToken.get(token) ?? this.byToken.get(token);
    return email ? this.byEmail.get(email) ?? null : null;
  }

  getByEmail(email: string): Subscriber | null {
    return this.byEmail.get(email) ?? null;
  }

  getByToken(token: string): Subscriber | null {
    const email = this.byToken.get(token);
    if (!email) return null;
    return this.byEmail.get(email) ?? null;
  }

  async listActiveSubscribers(): Promise<Subscriber[]> {
    const subscribers: Subscriber[] = [];
    /* Suppressed addresses leave the send lists here too. Only the KV store
       dropped them until 2026-11-12, so the fallback mailed a suppressed address. */
    for (const sub of this.byEmail.values()) {
      if (sub.active && sub.verified && !sub.suppressed) subscribers.push(sub);
    }
    return subscribers;
  }

  async listAlertSubscribers(): Promise<Subscriber[]> {
    const subscribers = await this.listActiveSubscribers();
    return subscribers.filter((sub) => sub.alerts);
  }

  async listWeeklySubscribers(): Promise<Subscriber[]> {
    const subscribers = await this.listActiveSubscribers();
    return subscribers.filter((sub) => sub.weekly);
  }

  async subscribe(email: string, options?: SubscribeOptions): Promise<Subscriber> {
    const normalized = normalizeEmail(email);
    if (!normalized) throw new InvalidEmailError();

    const existing = this.byEmail.get(normalized);
    const sub = existing ? applySubscribeRequest(existing, options, new Date()) : newSubscriber(normalized, options, new Date());
    this.saveToMemory(sub);
    return sub;
  }

  async unsubscribe(token: string): Promise<boolean> {
    const email = this.byToken.get(token);
    if (!email) return false;
    const sub = this.byEmail.get(email);
    if (!sub) return false;
    this.saveToMemory({ ...withoutPending(sub), active: false });
    return true;
  }

  async getPendingConfirmation(token: string): Promise<Subscriber | null> {
    const sub = this.getByAnyToken(token);
    return sub && confirms(sub, token, Date.now()) ? sub : null;
  }

  async verifyEmail(token: string): Promise<Subscriber | null> {
    const pending = await this.getPendingConfirmation(token);
    if (!pending) return null;
    const sub = confirmedRecord(pending);
    this.saveToMemory(sub);
    return sub;
  }

  async recordConfirmationMail(email: string, at: Date): Promise<void> {
    const current = this.byEmail.get(email);
    if (current) this.saveToMemory(withConfirmationMail(current, at));
  }

  async getActiveSubscriptions(): Promise<string[]> {
    const subscribers = await this.listActiveSubscribers();
    return subscribers.map((sub) => sub.email);
  }

  async getSubscriberByEmail(email: string): Promise<Subscriber | null> {
    return this.getByEmail(email);
  }

  async getSubscriberByToken(token: string): Promise<Subscriber | null> {
    return this.getByToken(token);
  }

  async suppress(email: string): Promise<boolean> {
    const normalized = normalizeEmail(email);
    if (!normalized) return false;
    const existing = this.getByEmail(normalized);
    if (!existing) return false;
    this.saveToMemory({ ...existing, suppressed: true });
    return true;
  }

  async recordDeliveryRefusal(email: string, at: Date): Promise<boolean> {
    const normalized = normalizeEmail(email);
    const existing = normalized ? this.getByEmail(normalized) : null;
    if (!existing) return false;
    const sub = withDeliveryRefusal(existing, at);
    if (sub !== existing) this.saveToMemory(sub);
    return sub.suppressed === true && existing.suppressed !== true;
  }

  backendStatus(): "local-fallback" {
    return "local-fallback";
  }
}

const subscriberStoreSelection = selectStoreByBinding(
  getWhetherKv,
  (kv): SubscriberStore => (kv ? new KvSubscriberStore(kv) : new InMemorySubscriberStore()),
);

export const getSubscriberStore = (): SubscriberStore => subscriberStoreSelection.get();

export const resetSubscriberStore = (): SubscriberStore => subscriberStoreSelection.reset();
