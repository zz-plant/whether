import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { StartupRaises } from "../../../app/components/startupRaises";
import { buildStartupRaisesView } from "../../../lib/report/signals/startupRaises";
import type { StoredRaises } from "../../../lib/marketData/startupRaisesStore";

const raises = (quarter: string, companies: number, medianUsd: number) => ({
  quarter,
  companies,
  medianUsd,
  bySize: { from1m: companies - 40, from5m: 25, from20m: 12, from100m: 3 },
});
const stored = (now: number, before: number): StoredRaises => ({
  readAt: "2026-12-31T02:00:10.000Z",
  quarters: [raises("2026Q3", now, 4_250_000), raises("2026Q2", 900, 4_000_000), raises("2025Q3", before, 4_000_000)],
});
const DECEMBER = new Date("2026-12-31T12:00:00Z");
const viewOf = (record: StoredRaises | null, now = DECEMBER) => {
  const view = buildStartupRaisesView(record, now);
  assert.ok(view);
  return view;
};

describe("Are startups raising money right now?", () => {
  it("answers first, against the same months a year earlier", () => {
    assert.equal(
      viewOf(stored(1012, 1204)).answer,
      "Yes, but fewer than a year ago. From July to September 2026, 1,012 young tech and biotech companies told the SEC they had raised $1 million or more, against 1,204 in the same months of 2025.",
    );
    assert.match(viewOf(stored(1204, 1012)).answer, /^Yes, more than a year ago\./);
    assert.match(viewOf(stored(1012, 1030)).answer, /^Yes, about as many as a year ago\./);
    assert.match(viewOf(stored(1012, 1204)).median, /more than \$4\.3 million\. A year earlier that was \$4 million\./);
  });

  it("gives no percentage of a handful", () => {
    const record = stored(1012, 1204);
    const latest = record.quarters[0];
    assert.ok(latest);
    latest.bySize = { ...latest.bySize, from20m: 15, from100m: 1 };
    assert.deepEqual(viewOf(record).rows.map((row) => row.change), ["−16%", "No change", "3 more", "2 fewer"]);
  });

  it("says nothing until both quarters are stored", () => {
    assert.equal(buildStartupRaisesView(null, DECEMBER), null);
    assert.equal(buildStartupRaisesView({ readAt: "2026-12-31T02:00:00Z", quarters: [raises("2026Q3", 1012, 4_000_000)] }, DECEMBER), null);
  });

  it("says when a newer quarter should have been here", () => {
    const record = stored(1012, 1204);
    assert.equal(viewOf(record).late, null);
    assert.equal(viewOf(record, new Date("2027-01-20T00:00:00Z")).late, null);
    assert.match(viewOf(record, new Date("2027-02-20T00:00:00Z")).late ?? "", /^The filings for October to December 2026 should be out by now/);
  });

  it("names the quarter, the source and the day it was read", () => {
    const html = renderToStaticMarkup(<StartupRaises view={viewOf(stored(1012, 1204))} />);
    assert.match(html, /SEC Form D filings, July to September 2026/);
    assert.match(html, /read Dec 31, 2026/);
    assert.match(html, /Neither score uses these figures/);
    assert.equal(html.match(/scope="col"/g)?.length, 4);
    assert.ok(!html.includes("data-startup-raises-late"));
  });
});
