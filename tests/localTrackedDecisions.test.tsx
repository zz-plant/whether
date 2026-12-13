import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  evaluateTrackedDecisions,
  formatTrackedDecisionsMarkdown,
  parseTrackedDecisions,
  type TrackedLocalDecision,
} from "../lib/report/localTrackedDecisions";
import { TrackedDecisionsQueue } from "../app/components/home/TrackedDecisionsQueue";

const makeDecision = (overrides: Partial<TrackedLocalDecision>): TrackedLocalDecision => ({
  id: "dec-1",
  title: "Hire senior engineer",
  area: "hiring",
  recordedAt: "2026-11-01T00:00:00.000Z",
  recordDate: "2026-11-01",
  assumptions: {
    tightness: 60,
    riskAppetite: 55,
    tightnessThreshold: 70,
    riskAppetiteThreshold: 50,
    runwayFloorMonths: 18,
    monthlyBurnUsd: 100_000,
  },
  ...overrides,
});

describe("local tracked decisions", () => {
  it("parses valid entries and skips malformed JSON or incomplete objects", () => {
    assert.deepEqual(parseTrackedDecisions(null), []);
    assert.deepEqual(parseTrackedDecisions("not-json"), []);
    const valid = makeDecision({ id: "ok" });
    const parsed = parseTrackedDecisions(JSON.stringify([valid, { id: "bad" }, null]));
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0]?.id, "ok");
  });

  it("evaluates and sorts decisions RECONSIDER -> WATCH -> STAND using macro and company figures", () => {
    const stand = makeDecision({
      id: "stand",
      title: "Keep support contractor",
      assumptions: {
        tightness: 85,
        riskAppetite: 45,
        tightnessThreshold: 70,
        riskAppetiteThreshold: 50,
        runwayFloorMonths: 12,
      },
    });
    const watch = makeDecision({
      id: "watch",
      title: "Expand paid acquisition",
      assumptions: {
        tightness: 85,
        riskAppetite: 45,
        tightnessThreshold: 70,
        riskAppetiteThreshold: 50,
        runwayFloorMonths: 20,
      },
    });
    const reconsider = makeDecision({
      id: "reconsider",
      title: "Sign annual cloud commit",
      assumptions: {
        tightness: 60,
        riskAppetite: 55,
        tightnessThreshold: 70,
        riskAppetiteThreshold: 50,
        runwayFloorMonths: 18,
      },
    });

    const evaluated = evaluateTrackedDecisions([stand, watch, reconsider], {
      tightness: 85,
      riskAppetite: 45,
      runwayMonths: 15,
      monthlyBurnUsd: 100_000,
    });

    assert.deepEqual(
      evaluated.map((item) => [item.decision.id, item.verdict]),
      [
        ["reconsider", "RECONSIDER"],
        ["watch", "WATCH"],
        ["stand", "STAND"],
      ],
    );

    const markdown = formatTrackedDecisionsMarkdown(evaluated, "Dec 1, 2026");
    assert.match(markdown, /Whether decision check \(Dec 1, 2026\)/);
    assert.match(markdown, /- Sign annual cloud commit: RECONSIDER/);
    assert.match(markdown, /- Expand paid acquisition: WATCH/);
    assert.match(markdown, /No change: Keep support contractor/);
  });

  it("server-renders TrackedDecisionsQueue empty so hydration stays clean", () => {
    const html = renderToStaticMarkup(
      <TrackedDecisionsQueue tightness={90} riskAppetite={49} recordDateLabel="Dec 1, 2026" />,
    );
    assert.equal(html, "");
  });
});
