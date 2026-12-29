#!/usr/bin/env bun
/**
 * Which taxonomy leaves AI retrieval fetchers pull, from the `retrieval` stream.
 *
 * Reads the closed retrieval events, keeps actor classes separate, and flags nodes that
 * break out above their sibling median. No prompt, raw IP or raw User-Agent is stored.
 *
 * Needs CLOUDFLARE_ACCOUNT_ID and an analytics read token
 * (CLOUDFLARE_ANALYTICS_READ_TOKEN or CLOUDFLARE_API_TOKEN, Account Analytics: Read).
 *
 * Usage:
 *   bun run telemetry:retrieval                 # last 7 days
 *   WHETHER_TELEMETRY_WINDOW_DAYS=30 bun run telemetry:retrieval
 *   bun run telemetry:retrieval -- --json
 */
import { z } from "zod";
import {
  buildStreamQuery,
  queryAnalyticsEngine,
  queryWindowPaged,
  resolveAnalyticsReadConfig,
} from "../lib/telemetry/analyticsQuery";
import { isRetrievalEvent, type RetrievalEvent } from "../lib/telemetry/retrievalTelemetry";
import { formatRetrievalReport, summarizeRetrievalEvents } from "../lib/telemetry/retrievalReport";

const DEFAULT_WINDOW_DAYS = 7;
const ROW_LIMIT = 50_000;
const MIN_SLICE_MS = 15 * 60 * 1000;
const SLICE_TIMEOUT_MS = 30_000;

const rowSchema = z.object({ blob2: z.string().nullable().optional() });

const config = resolveAnalyticsReadConfig();
const windowDays = Number(process.env.WHETHER_TELEMETRY_WINDOW_DAYS ?? DEFAULT_WINDOW_DAYS);
const asJson = process.argv.includes("--json");

if (!config) {
  console.error("telemetry:retrieval — skipped: CLOUDFLARE_ACCOUNT_ID and an analytics read token are not both set.");
  process.exitCode = 1;
} else if (!Number.isFinite(windowDays) || windowDays <= 0) {
  console.error("telemetry:retrieval — WHETHER_TELEMETRY_WINDOW_DAYS must be a positive number.");
  process.exitCode = 1;
} else {
  const end = new Date();
  const start = new Date(end.getTime() - windowDays * 24 * 60 * 60 * 1000);
  const paged = await queryWindowPaged<typeof rowSchema>({
    window: { startIso: start.toISOString(), endIso: end.toISOString() },
    minSliceMs: MIN_SLICE_MS,
    run: (slice) =>
      queryAnalyticsEngine({
        config,
        rowSchema,
        rowLimit: ROW_LIMIT,
        timeoutMs: SLICE_TIMEOUT_MS,
        sql: buildStreamQuery({
          dataset: config.dataset,
          stream: "retrieval",
          window: slice,
          columns: ["blob2"],
          limit: ROW_LIMIT,
        }),
      }),
  });

  if (!paged.ok) {
    console.error(`telemetry:retrieval — ${paged.reason}`);
    process.exitCode = 1;
  } else {
    const events: RetrievalEvent[] = [];
    let unreadable = 0;
    for (const row of paged.rows) {
      let value: unknown;
      try {
        value = JSON.parse(row.blob2 ?? "");
      } catch {
        unreadable += 1;
        continue;
      }
      if (!isRetrievalEvent(value)) {
        unreadable += 1;
        continue;
      }
      events.push(value);
    }
    const report = summarizeRetrievalEvents(events);
    if (asJson) {
      console.log(JSON.stringify({ windowDays, eventsRead: paged.rows.length, unreadable, ...report }, null, 2));
    } else {
      console.log(`telemetry:retrieval — ${paged.rows.length} rows over ${windowDays} days (${unreadable} unreadable)`);
      console.log(formatRetrievalReport(report));
    }
  }
}
