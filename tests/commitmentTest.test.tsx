import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { CommitmentTest, CommitmentTestDisclosure } from "../app/components/home/CommitmentTest";
import { decisionAreaLabel, decisionAreaOrder } from "../lib/report/boundedDecisionRules";

/**
 * "Test it against your runway" asks for what a founder without a finance lead
 * knows, and a returning reader can reach it from the full brief.
 */
describe("the commitment test", () => {
  it("asks for cash and spend first, not a runway figure, and holds the rest until both are in", () => {
    const html = renderToStaticMarkup(<CommitmentTest regime="DEFENSIVE" area="hiring" />);
    for (const label of ["Cash in the bank", "Monthly spend"]) {
      assert.ok(html.includes(label), `missing field: ${label}`);
    }
    for (const label of ["Monthly revenue", "This decision adds, per month"]) {
      assert.ok(!html.includes(label), `${label} comes after cash and spend`);
    }
    assert.ok(html.includes("data-commitment-start"), "says what comes next");
    assert.ok(!html.includes("Runway (months)"));
    // No figures on the server: the profile is the browser's, so nothing is sized.
    assert.ok(!html.includes("data-testid=\"commitment-runway\""));
  });

  it("has a folded copy for returning readers, whose area picker waits with the rest", () => {
    const html = renderToStaticMarkup(<CommitmentTestDisclosure regime="DEFENSIVE" />);
    assert.match(html, /<details[^>]*data-testid="commitment-test-disclosure"(?![^>]*\sopen)/, "folded by default");
    assert.ok(html.includes("Test a decision against your runway"));
    for (const area of decisionAreaOrder) {
      assert.ok(!html.includes(`>${decisionAreaLabel(area)}</option>`), `${area} is picked after cash and spend`);
    }
    assert.ok(html.includes("data-testid=\"commitment-test\""), "the same test, not a second one");
  });

  it("offers one-click Seed, Series A, and Series B+ presets", () => {
    const html = renderToStaticMarkup(<CommitmentTest regime="DEFENSIVE" area="hiring" />);
    assert.ok(html.includes("data-testid=\"commitment-company-presets\""));
    for (const label of ["Seed", "Series A", "Series B+"]) {
      assert.ok(html.includes(`>${label}</button>`), `missing preset: ${label}`);
    }
  });
});
