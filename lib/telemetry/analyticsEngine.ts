// Thin wrapper around the Cloudflare Workers Analytics Engine binding.
//
// The binding is configured in cloudflare.config.ts as:
//   ANALYTICS: bindings.analyticsEngineDataset({ name: "whether_telemetry" })
//
// At runtime it is exposed on globalThis. When the binding is not present
// (local dev, tests, or any non-Workers environment) we fall back to
// `console.info` so behavior matches the previous black-hole telemetry path
// without throwing.
//
// Schema convention (kept deliberately small so this stays cheap to maintain):
//   indexes[0] = stream name (e.g. "web-vitals", "operator-workflow")
//   blobs[0]   = stream name (mirrored for SQL convenience)
//   blobs[1]   = full event payload as JSON (truncated at ~5KB by the runtime)
//   doubles[]  = caller-provided numeric fields (optional)
//
// Querying: filter on `index1 = '<stream>'` then extract from blob2.
// We can promote individual fields into typed columns later if a stream
// becomes hot; the JSON blob keeps schema evolution cheap until then.

type AnalyticsDataPoint = {
  blobs?: string[];
  doubles?: number[];
  indexes?: string[];
};

type AnalyticsEngineBinding = {
  writeDataPoint(event: AnalyticsDataPoint): void;
};

const TELEMETRY_BLOB_BYTE_LIMIT = 4_900;

const isAnalyticsEngineBinding = (value: unknown): value is AnalyticsEngineBinding =>
  (typeof value === "object" || typeof value === "function")
  && value !== null
  && typeof Reflect.get(value, "writeDataPoint") === "function";

import { getRequestBinding } from "../runtime/requestContext";

const getBinding = (): AnalyticsEngineBinding | null => {
  const candidate: unknown = getRequestBinding("ANALYTICS");
  return isAnalyticsEngineBinding(candidate) ? candidate : null;
};

const truncateBlob = (value: string) => {
  if (value.length <= TELEMETRY_BLOB_BYTE_LIMIT) {
    return value;
  }
  return `${value.slice(0, TELEMETRY_BLOB_BYTE_LIMIT)}…`;
};

/**
 * Every stream something actually writes.
 *
 * One array, and the union derived from it, because the census script kept a
 * second copy and the two could drift without anything failing.
 *
 * `regime-transition` and `degraded-state` were here too, and nothing in
 * `lib/`, `app/` or `worker/` had ever written either one, nor read them. What
 * they did have was an entry in the public intake's accepted set, so the only
 * way a row reached them was a POST from outside. A stream nobody emits is not
 * a feature waiting for a producer, it is an open write with no reader to
 * notice — `tests/repoRules/telemetryStreamReachability.test.ts` fails if one is declared
 * again.
 */
export const TELEMETRY_STREAMS = [
  "web-vitals",
  "operator-workflow",
  "activation",
  "content-measurement",
  /** Worker-authored: the ingest pipeline's own success, failure and duration. */
  "ingest-pipeline",
  /** Worker-authored, and read back on `/trust` as "Scheduled runs". */
  "cron-step",
  /**
   * The shape of a search: which job the query routed to, how many entities
   * matched, whether it matched nothing. Not the text typed, which this product
   * promises it does not collect — `isSearchTelemetryEvent` refuses a payload
   * carrying any key beyond those four, so the promise is enforced at the
   * intake rather than left as a convention.
   */
  "search",
  /**
   * A click that did nothing on something that looked as if it would: the page, the
   * section and the kind of element, never the words or the position
   * (`lib/deadClickTelemetry.ts`; `isDeadClickEvent` refuses any other key).
   */
  "dead-click",
  /**
   * A visit that arrived from outside, by page template and arrival bucket, and whether
   * that tab then opened a second page: the bounce rate (`lib/landingTelemetry.ts`;
   * `isLandingEvent` refuses any other key).
   */
  "landing",
  /**
   * Worker-authored: a call to an agent tool over HTTP, as the tool's name, how it ended and a
   * label from a closed set (`describeAgentToolCall`). Never the arguments.
   */
  "agent-tool",
  /**
   * Worker-authored: a public taxonomy fetch, as path, actor class and verified-provider flag
   * (`lib/telemetry/retrievalTelemetry.ts`). Never the prompt, raw IP or raw User-Agent.
   */
  "retrieval",
  /**
   * Browser-authored answer feedback: useful / not useful, an optional reason and the surface.
   * Never the question text (`lib/telemetry/feedbackTelemetry.ts`).
   */
  "feedback",
] as const;

export type TelemetryStream = (typeof TELEMETRY_STREAMS)[number];

type WriteAnalyticsOptions = {
  doubles?: number[];
};

export const writeAnalytics = (
  stream: TelemetryStream,
  event: unknown,
  options?: WriteAnalyticsOptions,
): void => {
  const binding = getBinding();
  let serialized: string;
  try {
    serialized = JSON.stringify(event);
  } catch {
    serialized = "[unserializable]";
  }

  if (!binding) {
    // Preserve the previous local/dev signal (still useful in `bun run dev`
    // and `bun run serve:worker` logs) while making it clear this is the
    // fallback path so engineers know durable storage requires the binding.
    console.info(`[telemetry:${stream}:fallback]`, event);
    return;
  }

  try {
    binding.writeDataPoint({
      indexes: [stream],
      blobs: [stream, truncateBlob(serialized)],
      doubles: options?.doubles,
    });
  } catch (error) {
    // Telemetry must never throw into the request path. Log and move on.
    console.warn(`[telemetry:${stream}:write-failed]`, error);
  }
};
