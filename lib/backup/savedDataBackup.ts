/**
 * A daily copy of the saved data nothing else could rebuild, kept in a private R2 bucket.
 *
 * Subscribers, chat channels, alerts already sent and the record of condition changes live only
 * in `WHETHER_DURABLE_KV`. Workers KV has no undo: a bad write, a wrong delete or a dropped
 * namespace loses them for good, and until 2026-12-24 nothing kept a second copy. Readings,
 * filings, prices and pictures are left out, because the site fetches or draws them again.
 *
 * The copy holds subscribers' addresses and channels' webhook URLs. So the bucket is private and
 * bound to production only, no route reads it, nothing here logs a key or a value, and copies are
 * deleted after `KEEP_DAYS` (the privacy page says so). It is in the same Cloudflare account as
 * the original: it covers a mistake, not a lost account. The copy outside Cloudflare is the Mac's
 * (`upkeep/browser-check/README.md`).
 *
 * It also counts. A list that shrank overnight is reported while the copies from before are still
 * there, and none is deleted on a day that looks wrong. Restoring is `scripts/restore-backup.ts`.
 */
import { z } from "zod";
import { toHex } from "../crypto";
import { getWhetherKv, parseStoredJson, readKvValues, type KvNamespace } from "../runtime/kv";
import { getRequestBinding } from "../runtime/requestContext";

type StepResult = { ok: boolean; error?: string };

/** The part of an R2 binding this module uses, structural so tests can pass a double. */
export type BackupBucket = {
  get(key: string): Promise<{ text(): Promise<string> } | null>;
  put(
    key: string,
    value: ArrayBuffer | string,
    options?: { sha256?: string; httpMetadata?: { contentType: string } },
  ): Promise<unknown>;
  list(options: { prefix: string; cursor?: string }): Promise<{
    objects: Array<{ key: string }>;
    truncated: boolean;
    cursor?: string;
  }>;
  delete(keys: string[]): Promise<void>;
};

const isBackupBucket = (value: unknown): value is BackupBucket =>
  typeof value === "object"
  && value !== null
  && ["get", "put", "list", "delete"].every((method) => typeof Reflect.get(value, method) === "function");

/** The bucket, or null where none is bound: tests, local scripts and every Worker Preview. */
export const getBackupBucket = (): BackupBucket | null => {
  const binding = getRequestBinding("WHETHER_BACKUPS");
  return isBackupBucket(binding) ? binding : null;
};

/**
 * Keys the site fills again without help, by prefix. Everything else is copied, so a new kind of
 * record is backed up from its first day without anyone adding it to a list.
 */
const REBUILT_PREFIXES = [
  "ingestion:", // market readings, fetched from their publishers
  "comps:", // market prices
  "company:sec:", // SEC lookups
  "companies:filing:", // figures read from those filings
  "startup-raises:", // quarterly counts, read again from the SEC's files
  "artifact:", // rendered pictures
  "snapshot:2", // one reading per date, scored again from the readings above; `snapshot:latest` is kept
  "ops:", // when each job last ran
  "seo:", // what search engines were last told
] as const;

const isRebuilt = (key: string) => REBUILT_PREFIXES.some((prefix) => key.startsWith(prefix));

/**
 * Records whose count only grows: leaving marks a subscriber or a channel inactive and keeps the
 * record. The labels go in the owner's email, so they name a list, never a person.
 */
const COUNTED = {
  subscribers: "email:sub:",
  slackChannels: "slack:sub:",
  teamsChannels: "teams:sub:",
  conditionChanges: "posture-event:entry:",
} as const;
type CountedList = keyof typeof COUNTED;
const COUNTED_LABELS: Record<CountedList, string> = {
  subscribers: "subscribers",
  slackChannels: "Slack channels",
  teamsChannels: "Teams channels",
  conditionChanges: "recorded changes in conditions",
};
const COUNTED_LISTS = Object.keys(COUNTED).filter((name): name is CountedList => name in COUNTED);

const DAY_MS = 24 * 60 * 60 * 1000;
export const KEEP_DAYS = 35;
/** Kept whatever their age, so a site that stopped backing up never deletes its last good copies. */
const KEEP_AT_LEAST = 7;
/** Below a Worker's 128 MB with room for the compressed bytes beside it. */
const MAX_BYTES = 40 * 1024 * 1024;

const COPY_PREFIX = "kv/";
export const LATEST_BACKUP_KEY = "latest.json";

const BackupEntrySchema = z.object({
  key: z.string(),
  value: z.string(),
  /** When KV drops the record, in seconds since 1970. */
  expiration: z.number().optional(),
  metadata: z.unknown().optional(),
});
export type BackupEntry = z.infer<typeof BackupEntrySchema>;

export const BackupSchema = z.object({
  format: z.literal(1),
  createdAt: z.string(),
  entries: z.array(BackupEntrySchema),
});
export type Backup = z.infer<typeof BackupSchema>;

/** What `latest.json` says about the newest copy: counts and a hash, and nothing about anyone. */
const ManifestSchema = z.object({
  key: z.string(),
  createdAt: z.string(),
  sha256: z.string(),
  bytes: z.number(),
  entries: z.number(),
  counts: z.object({
    subscribers: z.number(),
    slackChannels: z.number(),
    teamsChannels: z.number(),
    conditionChanges: z.number(),
  }),
});
type Manifest = z.infer<typeof ManifestSchema>;

const listKeys = async (kv: Pick<KvNamespace, "list">) => {
  const keys: Awaited<ReturnType<KvNamespace["list"]>>["keys"] = [];
  let cursor: string | undefined;
  do {
    const page = await kv.list({ cursor });
    keys.push(...page.keys.filter(({ name }) => !isRebuilt(name)));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return keys;
};

const collectEntries = async (kv: Pick<KvNamespace, "get" | "list">): Promise<BackupEntry[]> => {
  const keys = await listKeys(kv);
  const values = await readKvValues(kv, keys.map(({ name }) => name));
  return keys.flatMap(({ name, expiration, metadata }, index) => {
    const value = values[index];
    /* Gone between the listing and the read: it expired, and an expired record is not a loss. */
    if (value === null || value === undefined) return [];
    return [{
      key: name,
      value,
      ...(expiration === undefined ? {} : { expiration }),
      ...(metadata === undefined || metadata === null ? {} : { metadata }),
    }];
  });
};

const countLists = (entries: readonly Pick<BackupEntry, "key">[]): Manifest["counts"] => {
  const count = (list: CountedList) => entries.filter(({ key }) => key.startsWith(COUNTED[list])).length;
  return {
    subscribers: count("subscribers"),
    slackChannels: count("slackChannels"),
    teamsChannels: count("teamsChannels"),
    conditionChanges: count("conditionChanges"),
  };
};

/**
 * The lists that lost more than a person tidying up would explain. An address deleted on request
 * takes one record; three at once, or a tenth of a long list, is worth a look.
 */
const listsThatShrank = (before: Manifest["counts"], after: Manifest["counts"]): string[] =>
  COUNTED_LISTS.flatMap((list) => {
    const lost = before[list] - after[list];
    return lost > 0 && (after[list] === 0 || lost > Math.max(2, before[list] * 0.1))
      ? [`${COUNTED_LABELS[list]} went from ${before[list]} to ${after[list]}`]
      : [];
  });

const gzip = async (text: string): Promise<ArrayBuffer> =>
  new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();

/** `kv/2026-12-24T02-03-11Z.json.gz`: sorts by time, and the day can be read back from the name. */
const copyKey = (at: Date) => `${COPY_PREFIX}${at.toISOString().slice(0, 19).replaceAll(":", "-")}Z.json.gz`;

const copyDay = (key: string) => Date.parse(`${key.slice(COPY_PREFIX.length, COPY_PREFIX.length + 10)}T00:00:00Z`);

const deleteOldCopies = async (bucket: BackupBucket, now: Date) => {
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: COPY_PREFIX, cursor });
    keys.push(...page.objects.map(({ key }) => key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  const old = keys
    .sort((left, right) => right.localeCompare(left))
    .slice(KEEP_AT_LEAST)
    .filter((key) => now.getTime() - copyDay(key) > KEEP_DAYS * DAY_MS);
  if (old.length > 0) await bucket.delete(old);
};

/** Copies the saved data, then compares its lists with yesterday's copy. Throws only when no copy was made. */
export const backUpSavedData = async ({
  kv = getWhetherKv(),
  bucket = getBackupBucket(),
  now = new Date(),
}: {
  kv?: Pick<KvNamespace, "get" | "list"> | null;
  bucket?: BackupBucket | null;
  now?: Date;
} = {}): Promise<StepResult> => {
  if (!kv || !bucket) return { ok: false, error: `No backup was made: the site has no ${kv ? "backup bucket" : "saved-data store"} connected.` };

  const entries = await collectEntries(kv);
  const previous = parseStoredJson(await (await bucket.get(LATEST_BACKUP_KEY))?.text(), ManifestSchema);
  if (entries.length === 0) {
    return { ok: false, error: `No backup was made: the site's saved data is empty.${previous ? ` ${previous.key} is the last good copy.` : ""}` };
  }

  const text = JSON.stringify({ format: 1, createdAt: now.toISOString(), entries } satisfies Backup);
  if (text.length > MAX_BYTES) {
    return { ok: false, error: `No backup was made: the saved data is now ${Math.round(text.length / 1024 / 1024)} MB, too big to copy in one go. lib/backup/savedDataBackup.ts needs to split it.` };
  }

  const body = await gzip(text);
  const sha256 = toHex(await crypto.subtle.digest("SHA-256", body));
  const key = copyKey(now);
  const counts = countLists(entries);
  /* R2 checks the bytes it received against the hash and refuses a copy that does not match. */
  await bucket.put(key, body, { sha256, httpMetadata: { contentType: "application/gzip" } });

  const shrank = previous ? listsThatShrank(previous.counts, counts) : [];
  if (previous && shrank.length > 0) {
    /* `latest.json` stays on the last copy that looked right, so this is said again tomorrow
       unless the lists recover, and the Mac keeps fetching the good copy. */
    return {
      ok: false,
      error: `Saved data shrank since the last good backup: ${shrank.join("; ")}. The last good copy is ${previous.key}. If you deleted these yourself, delete latest.json from the whether-backups bucket and tomorrow's backup starts counting again. If not, docs/cloudflare-deployment-runbook.md, "Backups", has the restore steps.`,
    };
  }

  const manifest: Manifest = { key, createdAt: now.toISOString(), sha256, bytes: body.byteLength, entries: entries.length, counts };
  await bucket.put(LATEST_BACKUP_KEY, JSON.stringify(manifest), { httpMetadata: { contentType: "application/json" } });
  await deleteOldCopies(bucket, now);
  return { ok: true };
};
