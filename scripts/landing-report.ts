#!/usr/bin/env bun
/**
 * The bounce rate, from the `landing` stream (`lib/landingTelemetry.ts`): visits that
 * arrived from outside, by page template, how many of those tabs opened a second page,
 * and the share that did not. Most-landed first, then the arrival buckets overall.
 *
 * Needs CLOUDFLARE_ACCOUNT_ID and an analytics read token
 * (CLOUDFLARE_ANALYTICS_READ_TOKEN or CLOUDFLARE_API_TOKEN, Account Analytics: Read).
 *
 * Usage:
 *   bun run telemetry:landings            # last 30 days
 *   WHETHER_TELEMETRY_WINDOW_DAYS=7 bun run telemetry:landings
 */
import { z } from "zod";
import { buildStreamQuery, queryAnalyticsEngine, resolveAnalyticsReadConfig } from "../lib/telemetry/analyticsQuery";
import { isLandingEvent, summarizeLandings } from "../lib/landingTelemetry";

const DEFAULT_WINDOW_DAYS = 30;
const ROW_LIMIT = 10_000;

const rowSchema = z.object({ blob2: z.string().nullable().optional() });

const config = resolveAnalyticsReadConfig();
const windowDays = Number(process.env.WHETHER_TELEMETRY_WINDOW_DAYS ?? DEFAULT_WINDOW_DAYS);

if (!config) {
  console.error("telemetry:landings — skipped: CLOUDFLARE_ACCOUNT_ID and an analytics read token are not both set.");
  process.exitCode = 1;
} else if (!Number.isFinite(windowDays) || windowDays <= 0) {
  console.error("telemetry:landings — WHETHER_TELEMETRY_WINDOW_DAYS must be a positive number.");
  process.exitCode = 1;
} else {
  const end = new Date();
  const start = new Date(end.getTime() - windowDays * 24 * 60 * 60 * 1000);
  const result = await queryAnalyticsEngine({
    config,
    rowSchema,
    rowLimit: ROW_LIMIT,
    timeoutMs: 30_000,
    sql: buildStreamQuery({
      dataset: config.dataset,
      stream: "landing",
      window: { startIso: start.toISOString(), endIso: end.toISOString() },
      limit: ROW_LIMIT,
    }),
  });

  if (!result.ok) {
    console.error(`telemetry:landings — ${result.reason}`);
    process.exitCode = 1;
  } else {
    const events = [];
    const sources = new Map<string, number>();
    let unreadable = 0;
    for (const row of result.rows) {
      let event: unknown;
      try {
        event = JSON.parse(row.blob2 ?? "");
      } catch {
        unreadable += 1;
        continue;
      }
      if (!isLandingEvent(event)) {
        unreadable += 1;
        continue;
      }
      events.push(event);
      if (event.type === "landed") sources.set(event.source, (sources.get(event.source) ?? 0) + 1);
    }
    const rows = summarizeLandings(events);
    const width = Math.max(12, ...rows.map((row) => row.page.length));
    console.log(`telemetry:landings — ${result.rows.length} events over ${windowDays} days${result.truncated ? " (row limit reached; narrow the window)" : ""}`);
    console.log(`  ${"landed on".padEnd(width)}  ${"landed".padStart(6)}  ${"went on".padStart(7)}  ${"bounce".padStart(6)}`);
    for (const row of rows) {
      const bounce = row.bounce === null ? "—" : `${Math.round(row.bounce * 100)}%`;
      console.log(`  ${row.page.padEnd(width)}  ${String(row.landed).padStart(6)}  ${String(row.continued).padStart(7)}  ${bounce.padStart(6)}`);
    }
    if (sources.size > 0) {
      console.log(`  arrived from: ${[...sources.entries()].sort(([, a], [, b]) => b - a).map(([source, count]) => `${source} ${count}`).join(", ")}`);
    }
    if (unreadable > 0) console.log(`  ${unreadable} row(s) did not parse as a landing event`);
  }
}
