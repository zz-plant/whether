import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ReportShell } from "../../../../app/components/reportShell";
import { describeSourcesAnswer } from "../../../../app/signals/signalsQuestions";
import {
  buildDegradedSourceRows,
  buildSourceBoardRows,
  summarizeSourcesBehind,
  type SourceHealthRow,
} from "../../../../lib/report/data/sourceHealth";
import { buildTrustStatus } from "../../../../lib/report/data/trustStatus";

/*
 * On Dec 24, 2026 the runway planner said "All sources live" and /brief.md "all sources
 * answered" in a week /signals named the startup figures three months old. All three read
 * one sentence now; this holds them to it.
 */
const row = (overrides: Partial<SourceHealthRow>): SourceHealthRow => ({
  sourceName: "Treasury",
  cadenceLabel: "Daily rates",
  freshnessStatus: "fresh",
  freshnessSlaHours: 26,
  lastSuccessfulFetchAt: "2026-12-23T02:00:00.000Z",
  ageLabel: "1h",
  activeFallbackReason: null,
  mode: "live",
  expectsLive: true,
  ...overrides,
});
const startup = row({
  sourceName: "Startup/private markets",
  cadenceLabel: "Curated snapshot",
  freshnessStatus: "stale",
  lastSuccessfulFetchAt: "2026-09-14T18:00:00.000Z",
  ageLabel: "3mo",
  mode: "snapshot",
  expectsLive: false,
});
const cachedMarkets = row({ sourceName: "Market stress", mode: "snapshot" });
const NOTE = "The startup market data is out of date (3 months old), but the scores don't use it.";

const status = (rows: SourceHealthRow[]) =>
  buildTrustStatus({
    historicalSelection: false,
    isFallback: false,
    sourcesBehind: summarizeSourcesBehind(rows),
    historicalAction: "unused",
    fallbackAction: "unused",
    stableAction: "None.",
  });

const intro = (rows: SourceHealthRow[]) =>
  renderToStaticMarkup(
    <ReportShell
      model={{
        status: { statusLabel: "Freezing", recordDateLabel: "Dec 21, 2026" },
        page: { pageTitle: "Runway planner", sectionLinks: [] },
        trust: {
          trustStatusTone: "stable",
          degradedSourceRows: buildDegradedSourceRows(rows),
          sourcesNote: summarizeSourcesBehind(rows).detail,
        },
      }}
    />,
  ).replace(/&#x27;/g, "'");

describe("one source status on every surface", () => {
  it("names a source that is behind on the page intro, the brief and /signals alike", () => {
    const rows = [row({}), startup];
    const page = intro(rows);
    assert.ok(!page.includes("All sources live"));
    assert.ok(page.includes("Sources partly current"));
    assert.ok(page.includes(NOTE));
    assert.equal(status(rows).trustStatusLabel, "Partly current");
    assert.equal(status(rows).trustStatusDetail, NOTE);
    assert.ok(describeSourcesAnswer(buildSourceBoardRows(rows)).endsWith(NOTE));
  });

  it("adds a hold only when a score uses the source that is behind", () => {
    assert.equal(status([row({}), startup]).trustStatusAction, "None.");
    const both = status([row({}), cachedMarkets, startup]);
    assert.equal(both.trustStatusAction, "Hold anything you can't undo until every source is live.");
    assert.equal(
      both.trustStatusDetail,
      "The market stress data is a saved copy. The startup market data is out of date. The scores don't use the startup market data.",
    );
  });

  it("says every source is live only when every source is", () => {
    const page = intro([row({})]);
    assert.ok(page.includes("All sources live"));
    assert.ok(!page.includes("Check the sources"));
    assert.equal(status([row({})]).trustStatusLabel, "Live · all sources answered");
  });
});
