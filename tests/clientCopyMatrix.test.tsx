import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { CommitmentTest } from "../app/components/home/CommitmentTest";
import { RunwayConditionedNotes } from "../app/components/RunwayConditionedNotes";
import {
  evaluateTrackedDecisions,
  formatTrackedDecisionsMarkdown,
  summarizeTrackedDecisions,
  type TrackedLocalDecision,
} from "../lib/report/localTrackedDecisions";

const sampleDecision = (overrides: Partial<TrackedLocalDecision>): TrackedLocalDecision => ({
  id: "d-1",
  title: "Hire staff engineer",
  area: "hiring",
  recordedAt: "2026-11-01T00:00:00.000Z",
  recordDate: "2026-11-01",
  assumptions: {
    tightness: 60,
    riskAppetite: 55,
    tightnessThreshold: 70,
    riskAppetiteThreshold: 50,
    runwayFloorMonths: 18,
  },
  ...overrides,
});

/**
 * Copy-matrix guard for client-interactive widgets whose populated states never
 * appear in SSR-only vocabulary tests (because browser storage is empty on the server).
 */
describe("client widget copy matrix", () => {
  it("renders RunwayConditionedNotes with a self-contained default sentence even when nested", () => {
    const nestedHtml = renderToStaticMarkup(<RunwayConditionedNotes regime="DEFENSIVE" nested />);
    assert.match(nestedHtml, /Default runway until you/);
    assert.doesNotMatch(
      nestedHtml,
      /It[’']s the default/,
      "Nested RunwayConditionedNotes must not rely on a parent summary as an antecedent for 'It'.",
    );
  });

  it("keeps tracked-decision summaries grammatically sound and free of banned verdict synonyms", () => {
    const evaluated = evaluateTrackedDecisions(
      [
        sampleDecision({ id: "reconsider", title: "Sign annual lease" }),
        sampleDecision({
          id: "watch",
          title: "Increase paid spend",
          assumptions: {
            tightness: 85,
            riskAppetite: 45,
            tightnessThreshold: 70,
            riskAppetiteThreshold: 50,
            runwayFloorMonths: 20,
          },
        }),
        sampleDecision({
          id: "stand",
          title: "Renew support tool",
          assumptions: {
            tightness: 85,
            riskAppetite: 45,
            tightnessThreshold: 70,
            riskAppetiteThreshold: 50,
            runwayFloorMonths: 12,
          },
        }),
      ],
      { tightness: 85, riskAppetite: 45, runwayMonths: 15, monthlyBurnUsd: 100_000 },
    );

    const states = [
      summarizeTrackedDecisions([evaluated[0]!]),
      summarizeTrackedDecisions([evaluated[1]!]),
      summarizeTrackedDecisions([evaluated[0]!, evaluated[1]!]),
      summarizeTrackedDecisions([evaluated[2]!]),
      summarizeTrackedDecisions([evaluated[2]!, evaluated[2]!]),
      formatTrackedDecisionsMarkdown(evaluated, "Dec 1, 2026"),
    ];

    for (const copy of states) {
      assert.doesNotMatch(copy, /needs? attention/i, `Banned verdict synonym in: ${copy}`);
      assert.doesNotMatch(copy, /\bAll 1\b/i, `Singular/plural grammar bug in: ${copy}`);
    }
  });

  it("labels CommitmentTest presets clearly without internal jargon", () => {
    const html = renderToStaticMarkup(<CommitmentTest regime="DEFENSIVE" area="hiring" />);
    assert.match(html, /Examples:/);
    assert.doesNotMatch(html, /track staleness/i);
  });
});
