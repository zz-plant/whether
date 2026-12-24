import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { evaluateSeoQualityGates } from "../../../../lib/report/signals/seoQualityGates";

describe("seo quality gates", () => {
  it("passes when decision, freshness, uniqueness, thin-page, and trust gates pass", () => {
    const result = evaluateSeoQualityGates({
      pageKey: "/resolve/ceo/capital-raising",
      currentCall: "Run financing decisions with strict term gates.",
      immediateAction: "Prioritize extension runway and diligence prep.",
      triggerThreshold: "Trigger tighter mode if tightness > 70.",
      reversalCondition: "Reverse after two easing reads.",
      evidenceCount: 3,
      evidenceTitles: ["Yield curve inversion", "Venture pace", "Treasury volatility"],
      fetchedAtIso: "2026-02-10T12:00:00.000Z",
      provenanceStatusLabel: "Live (high confidence)",
      provenanceLinks: ["https://fred.stlouisfed.org/series/DGS10"],
      confidenceLabel: "HIGH",
      fallbackLabel: "live",
      trustSummary: "High confidence • fresh signals",
      citationMeta: "Cite: 2026-02-10 UTC",
      interpretationLabel: "capital strategy",
      siblingsInCluster: [
        {
          pageKey: "/resolve/board/capital-raising",
          interpretationLabel: "board oversight",
          evidenceTitles: ["Treasury volatility"],
        },
      ],
      enforceLaunchChecklist: true,
      scanSecondsEstimate: 35,
      hasDecisionBullets: true,
      hasCopyableDecision: true,
      linksToWeeklyBrief: true,
      linksToDecideOrOperations: true,
    }, new Date("2026-02-12T00:00:00.000Z"));

    assert.equal(result.eligible, true);
    assert.equal(result.noindex, false);
    assert.deepEqual(result.reasons, []);
  });

  it("fails launch checklist gates when decision transmission, artifact readiness, and canonical links are missing", () => {
    const result = evaluateSeoQualityGates({
      pageKey: "/answers/should-we-freeze-or-selectively-hire",
      currentCall: "Default to selective hiring with stop triggers.",
      immediateAction: "Approve reliability and revenue-adjacent roles first.",
      triggerThreshold: "Trigger tighter mode if tightness > 70.",
      reversalCondition: "Reverse after two easing reads.",
      evidenceCount: 2,
      evidenceTitles: ["Treasury volatility", "Credit spreads"],
      fetchedAtIso: "2026-02-10T12:00:00.000Z",
      provenanceStatusLabel: "Live (high confidence)",
      provenanceLinks: ["https://fred.stlouisfed.org/series/DGS10"],
      confidenceLabel: "HIGH",
      fallbackLabel: "live",
      trustSummary: "High confidence",
      citationMeta: "Cite: 2026-02-10 UTC",
      enforceLaunchChecklist: true,
      scanSecondsEstimate: 90,
      hasDecisionBullets: false,
      hasCopyableDecision: false,
      linksToWeeklyBrief: false,
      linksToDecideOrOperations: false,
    }, new Date("2026-02-12T00:00:00.000Z"));

    assert.equal(result.eligible, false);
    assert.ok(result.reasons.includes("decision-transmission-over-60s"));
    assert.ok(result.reasons.includes("artifact-missing-decision-bullets"));
    assert.ok(result.reasons.includes("artifact-missing-copyable-decision"));
    assert.ok(result.reasons.includes("canonical-link-weekly-brief-missing"));
    assert.ok(result.reasons.includes("canonical-link-decide-or-operations-missing"));
    assert.equal(result.gates["decision-transmission"].passed, false);
    assert.equal(result.gates["artifact-readiness"].passed, false);
    assert.equal(result.gates["canonical-progression"].passed, false);
  });

  it("fails uniqueness when sibling pages share the same data points and interpretation", () => {
    const result = evaluateSeoQualityGates({
      pageKey: "/signals/capital-tightness-watch/hiring",
      currentCall: "Hold hiring pace.",
      immediateAction: "Backfill only critical roles.",
      triggerThreshold: "Trigger tighter mode if tightness > 70.",
      reversalCondition: "Reverse after two easing reads.",
      evidenceCount: 2,
      evidenceTitles: ["Treasury volatility", "Credit spreads"],
      fetchedAtIso: "2026-02-10T12:00:00.000Z",
      provenanceStatusLabel: "Live (high confidence)",
      provenanceLinks: ["https://fred.stlouisfed.org/series/DGS10"],
      confidenceLabel: "MED",
      fallbackLabel: "live",
      trustSummary: "Medium confidence",
      citationMeta: "Cite: 2026-02-10 UTC",
      interpretationLabel: "same-view",
      siblingsInCluster: [
        {
          pageKey: "/signals/capital-tightness-watch/product-tempo",
          interpretationLabel: "same-view",
          evidenceTitles: ["Treasury volatility", "Credit spreads"],
        },
      ],
    }, new Date("2026-02-12T00:00:00.000Z"));

    assert.equal(result.eligible, false);
    assert.equal(result.noindex, true);
    assert.ok(result.reasons.includes("cluster-duplicate-no-distinct-datapoint-or-interpretation"));
    assert.equal(result.gates.uniqueness.passed, false);
  });

  it("keeps a page eligible when the reading is a few days old but the call is current", () => {
    /* The read clock (72h) would flag this fetchedAt, but the call's record date
       is what gates indexing, and it is within the ten-day call window. */
    const result = evaluateSeoQualityGates({
      pageKey: "/answers/should-startups-raise-prices-now",
      currentCall: "Hold base prices.",
      immediateAction: "Test on new customers first.",
      triggerThreshold: "Pause if churn rises above 8%.",
      reversalCondition: "Restart when churn holds.",
      evidenceCount: 2,
      evidenceTitles: ["Treasury volatility", "Credit spreads"],
      fetchedAtIso: "2026-02-08T12:00:00.000Z",
      recordDateIso: "2026-02-10T00:00:00.000Z",
      provenanceStatusLabel: "Live (high confidence)",
      provenanceLinks: ["https://fred.stlouisfed.org/series/DGS10"],
      confidenceLabel: "HIGH",
      fallbackLabel: "live",
      trustSummary: "High confidence",
      citationMeta: "Cite: 2026-02-10 UTC",
    }, new Date("2026-02-12T00:00:00.000Z"));

    assert.equal(result.gates.freshness.passed, true, "a four-day-old read is not a stale call");
    assert.deepEqual(result.gates.freshness.details, { clock: "call", windowHours: 10 * 24 });
  });

  it("fails thin-page and trust gates for incomplete sections and missing trust labels", () => {
    const result = evaluateSeoQualityGates({
      pageKey: "/answers/should-we-hire-engineers-right-now",
      currentCall: "Hold.",
      immediateAction: "Reduce burn.",
      triggerThreshold: "",
      reversalCondition: "",
      evidenceCount: 1,
      evidenceTitles: ["Treasury volatility"],
      fetchedAtIso: "2026-02-10T12:00:00.000Z",
      provenanceStatusLabel: "Cached (fallback)",
      provenanceLinks: [],
      confidenceLabel: "",
      fallbackLabel: "",
      trustSummary: "",
      citationMeta: "",
    }, new Date("2026-02-12T00:00:00.000Z"));

    assert.equal(result.eligible, false);
    assert.ok(result.reasons.includes("section-incomplete"));
    assert.ok(result.reasons.includes("decision-value-below-minimum"));
    assert.ok(result.reasons.includes("provenance-links-missing"));
    assert.ok(result.reasons.includes("confidence-label-missing"));
    assert.ok(result.reasons.includes("fallback-label-missing"));
    assert.equal(result.gates["thin-page"].passed, false);
    assert.equal(result.gates.trust.passed, false);
  });
});
