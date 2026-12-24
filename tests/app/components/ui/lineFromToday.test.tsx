import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { AreaTable } from "../../../../app/components/ui/areaTable";
import { TrustStrip } from "../../../../app/components/trustStrip";
import { buildAreaRows } from "../../../../app/operate/areaRows";
import { buildCanonicalBoundedDecisionRules, describeRuleChange, describeSideFromNow } from "../../../../lib/report/decisions/boundedDecisionRules";
import { buildTrustStripProps } from "../../../../lib/report/signals/evidenceReaderModel";
import { buildActionStripItems } from "../../../../lib/report/decisions/operatingCalls";
import { DEFAULT_THRESHOLDS } from "../../../../lib/regimeEngine";

/*
 * A line, wherever a page prints one, stands beside the score it waits on
 * (2026-12-22). A bare "Funding pressure < 66" left the reader to find today's score, and work
 * out how far off the line is.
 */
const FREEZING = { tightness: 90, riskAppetite: 47 };
const rulesAt = (scores: { tightness: number; riskAppetite: number }, regime: "SCARCITY" | "DEFENSIVE" | "EXPANSION") =>
  buildCanonicalBoundedDecisionRules({ regime, thresholds: DEFAULT_THRESHOLDS, scores });

describe("a line, from today's score", () => {
  const restart = {
    conditions: [
      { metric: "riskAppetite" as const, operator: ">" as const, value: 54, label: "Risk appetite > 54" },
      { metric: "tightness" as const, operator: "<" as const, value: 66, label: "Funding pressure < 66" },
    ],
  };

  it("prints each line beside its score, funding pressure first whatever order the rule stores", () => {
    assert.equal(
      describeSideFromNow(restart, FREEZING, "resume"),
      "Funding pressure below 66 (now 90) and risk appetite above 54 (now 47)",
    );
  });

  it("says a line already met is, with the score that meets it", () => {
    assert.equal(
      describeSideFromNow(restart, { tightness: 90, riskAppetite: 58 }, "resume"),
      "Funding pressure below 66 (now 90) and risk appetite above 54 (met, now 58)",
    );
    assert.equal(
      describeSideFromNow({ conditions: [{ metric: "tightness", operator: ">", value: 76, label: "Funding pressure > 76" }] }, FREEZING, "pause"),
      "Funding pressure above 76 (met, now 90)",
    );
  });

  it("is the restart for an area on hold and the pause for any other", () => {
    const held = rulesAt(FREEZING, "SCARCITY").find((rule) => rule.area === "hiring");
    assert.equal(held && describeRuleChange(held, FREEZING)?.side, "resume");
    const calm = { tightness: 32, riskAppetite: 60 };
    const clear = rulesAt(calm, "EXPANSION").find((rule) => rule.area === "hiring");
    assert.equal(clear && describeRuleChange(clear, calm)?.side, "pause");
  });
});

describe("the plan table", () => {
  const items = buildActionStripItems(rulesAt(FREEZING, "SCARCITY"), FREEZING);
  const hiring = <Row extends { area: string }>(rows: readonly Row[]) => rows.find((row) => row.area === "hiring");

  it("prints the line beside its score and the area's standing, with no distance that names no score", () => {
    const rows = buildAreaRows(items, FREEZING, { fromNow: true });
    assert.equal(hiring(rows)?.resume?.line, "Funding pressure below 66 (now 90) and risk appetite above 54 (now 47)");
    const html = renderToStaticMarkup(<AreaTable caption="This week" rows={rows} />);
    assert.match(html, /On hold/);
    assert.doesNotMatch(html, /pts away/);
  });

  it("keeps the rule's own line on a tag to paste, which outlives today's score", () => {
    assert.equal(hiring(buildAreaRows(items, FREEZING))?.resume?.line, "Funding pressure < 66 and Risk appetite > 54");
  });
});

describe("the strip under a page's title", () => {
  const props = buildTrustStripProps({
    recordDateLabel: "Dec 18, 2026",
    isFallback: false,
    confidenceLabel: "MED",
    assessment: { regime: "SCARCITY", diagnostics: { transitionWatch: true }, scores: FREEZING, thresholds: DEFAULT_THRESHOLDS },
    scoringBasis: {
      key: "record",
      value: "The same data we used for past months",
      warning: "Startup-market inputs would put risk appetite at 40, below 44.",
      warningShort: "startup-market inputs left out",
      consequence: "With them counted, Hiring, Roadmap and Fundraising would pause.",
    },
  });

  it("says which score would change conditions, which way and by how much", () => {
    assert.match(renderToStaticMarkup(<TrustStrip {...props} regime="SCARCITY" />), /Cloudy if risk appetite rises 3 pts/);
  });

  it("leaves out what the card it sits on already says", () => {
    assert.match(renderToStaticMarkup(<TrustStrip {...props} />), />Sources</);
    assert.doesNotMatch(renderToStaticMarkup(<TrustStrip {...props} caveatsOnCard />), />Sources</);
  });
});
