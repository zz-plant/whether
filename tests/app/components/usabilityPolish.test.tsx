import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ErrorBoundary from "../../../app/error";
import { DecisionHero } from "../../../app/components/DecisionHero";
import { PhoneCallCopyButton } from "../../../app/components/phoneCallCopyButton";
import { ScoreLadder } from "../../../app/components/ui/scoreLadder";
import { SourceBoard } from "../../../app/trust/sourceBoard";
import type { SourceBoardRow } from "../../../lib/report/data/sourceHealth";

const sourceRow = (overrides: Partial<SourceBoardRow>): SourceBoardRow => ({
  sourceName: "Treasury",
  cadenceLabel: "Daily rates",
  stateLabel: "Live",
  live: true,
  asIntended: true,
  usedInScores: true,
  updatedLabel: "Updated Dec 20, 2026, 9:00 PM UTC",
  windowUsed: 0.1,
  ...overrides,
});

describe("frontend usability polish", () => {
  it("marks the hero delta as its own emphasis and keeps the call hierarchy", () => {
    const html = renderToStaticMarkup(
      createElement(DecisionHero, {
        regime: "DEFENSIVE",
        weeklyCall: "Hold new commitments.",
        direction: "Tightening this week",
      }),
    );
    assert.match(html, /data-hero-delta/);
    assert.match(html, /Tightening this week/);
  });

  it("gives the score figure a stated position and nearest-line distance", () => {
    const html = renderToStaticMarkup(
      createElement(ScoreLadder, {
        figure: true,
        label: "Funding pressure",
        value: 90,
        lines: [
          { kind: "pause", value: 76 },
          { kind: "callChange", value: 70 },
          { kind: "resume", value: 66 },
        ],
      }),
    );
    assert.match(html, /data-ladder-position="90 of 100 · 14 pts above 76"/);
  });

  it("puts degraded source rows first and offers a copyable status summary", () => {
    const html = renderToStaticMarkup(
      createElement(SourceBoard, {
        rows: [
          sourceRow({}),
          sourceRow({ sourceName: "Market stress", stateLabel: "Stale · 6mo old", live: false, asIntended: false }),
        ],
      }),
    );
    assert.ok(html.indexOf('data-source-row="Market stress"') < html.indexOf('data-source-row="Treasury"'));
    assert.match(html, /Copy source status/);
  });

  it("offers one-tap copy of the call in the phone running head", () => {
    const html = renderToStaticMarkup(createElement(PhoneCallCopyButton, { call: "Hold new commitments." }));
    assert.match(html, /aria-label="Copy this week&#x27;s call"/);
    assert.match(html, /data-phone-call-copy/);
  });

  it("always exposes an error digest and announces the error state", () => {
    const error = Object.assign(new Error("boom"), { digest: "digest-123" });
    const html = renderToStaticMarkup(createElement(ErrorBoundary, { error, reset: () => {} }));
    assert.match(html, /role="alert"/);
    assert.match(html, /digest-123/);
  });
});
