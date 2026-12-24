import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { GET as getCliCommand } from "../../../app/api/cli/[command]/route";
import { DEFAULT_THRESHOLDS } from "../../../lib/regimeEngineCore";
import { buildCanonicalBoundedDecisionRules } from "../../../lib/report/decisions/boundedDecisionRules";
import { buildActionStripItems } from "../../../lib/report/decisions/operatingCalls";
import {
  buildCliCallContract,
  buildCliChangesContract,
  buildCliRegimeContract,
  buildCliStatusContract,
  buildCliStatusExpandedContract,
  buildScenarioContract,
} from "../../../lib/cli/contracts";
import { buildCliPostureStateFixture, buildCliReportDataFixture } from "../../fixtures/cliContractFixtures";

const reportData = buildCliReportDataFixture();
const postureState = await buildCliPostureStateFixture(reportData);

describe("cli contracts", () => {
  it("builds status/call/changes/regime contracts", () => {
    const status = buildCliStatusContract({ reportData, postureState, degraded: false });
    assert.equal(status.version, "v1");
    assert.equal(status.decisionStability, "unstable");
    assert.match(status.freshness.line, /Updated/);
    assert.equal(status.call.do[0], "Selective hiring for revenue-linked roles");

    const call = buildCliCallContract({ reportData, postureState, degraded: false });
    assert.equal(call.call, status.call.summary, "`whether call` and the status print one guidance");
    assert.match(call.freshness.line, /Updated/);

    const changes = buildCliChangesContract({ reportData, postureState, degraded: false });
    const [fundingChange, baseRateChange, curveSlopeChange] = changes.changed;
    assert.ok(fundingChange);
    assert.ok(baseRateChange);
    assert.ok(curveSlopeChange);
    assert.equal(fundingChange.from, 68);
    assert.equal(fundingChange.to, 62);
    assert.equal(baseRateChange.metric, "base_rate");
    assert.equal(baseRateChange.to, 5.25);
    assert.equal(curveSlopeChange.metric, "curve_slope");
    assert.equal(curveSlopeChange.to, -0.4);

    assert.equal(status.cyclePhase, "Late");

    const regime = buildCliRegimeContract({ reportData, postureState, degraded: false });
    assert.equal(regime.regime, "Guarded Expansion");

    const expanded = buildCliStatusExpandedContract({ reportData, postureState, degraded: false });
    assert.equal(expanded.view, "expanded");
    assert.ok(expanded.boundedDecision.flipConditionsCompact.length >= 1);
  });

  /*
   * The changes were headed "Since Last Refresh" while measuring against the previous month-end
   * snapshot, and named the signals by engine key. The contract carries the reading it compared
   * with, the name a reader sees, and what each score's move is made of.
   */
  it("names the reading the changes are measured against, what each signal is called, and what a score's move is made of", () => {
    const dated = {
      ...reportData,
      reportDynamics: {
        ...reportData.reportDynamics,
        comparedWith: { recordDate: "2026-02-28", label: "Feb 28" },
        changedSignals: [
          { key: "tightness", label: "Funding pressure", delta: -6 },
          { key: "riskAppetite", label: "Risk appetite", delta: -13 },
          { key: "baseRate", label: "Base rate", delta: 0.25 },
        ],
        movement: {
          riskAppetite: { parts: [{ source: "curve", points: -2 }, { source: "startupMarket", points: -11 }] },
        },
      },
    };
    const changes = buildCliChangesContract({ reportData: dated, postureState, degraded: false });

    assert.equal(changes.basis, "since Feb 28");
    assert.deepEqual(changes.comparedWith, { recordDate: "2026-02-28", label: "Feb 28" });
    assert.deepEqual(changes.changed.map((item) => item.label), ["Funding pressure", "Risk appetite", "Base rate"]);
    const [fundingChange, riskChange, baseRateChange] = changes.changed;
    assert.ok(fundingChange);
    assert.ok(riskChange);
    assert.ok(baseRateChange);
    assert.deepEqual(riskChange.moved, [
      { source: "curve", label: "the yield curve", points: -2 },
      { source: "startupMarket", label: "startup-market inputs", points: -11 },
    ]);
    assert.deepEqual(fundingChange.moved, [], "a score whose split is not available says nothing rather than inventing one");
    assert.deepEqual(baseRateChange.moved, [], "and a signal that is not a score has none");

    // A source that names no date keeps the old wording rather than inventing one.
    const undated = buildCliChangesContract({ reportData, postureState, degraded: false });
    assert.equal(undated.basis, "since last week");
    assert.equal(undated.comparedWith, null);
  });

  /*
   * "Pressure increased by +3.0 … Slow new commitments" was the archive's account of a week that
   * crossed no line. The CLI names what the change did to the decisions in the sentence the page,
   * the state and the pastes carry, and says nothing where nothing was compared.
   */
  it("names what the change did to the decisions, in the page's own sentence", () => {
    const scores = { tightness: 90, riskAppetite: 43 };
    const rules = buildCanonicalBoundedDecisionRules({ regime: "SCARCITY", thresholds: DEFAULT_THRESHOLDS, scores });
    const crossing = {
      ...reportData,
      assessment: { ...reportData.assessment, regime: "SCARCITY", scores: { ...reportData.assessment.scores, ...scores }, thresholds: DEFAULT_THRESHOLDS },
      actionStripItems: buildActionStripItems(rules, scores),
      reportDynamics: {
        directionLabel: "deteriorating",
        changedSignals: [
          { key: "tightness", label: "Funding pressure", delta: 27 },
          { key: "riskAppetite", label: "Risk appetite", delta: -13 },
        ],
        anomalySignals: [],
        comparedWith: { recordDate: "2026-08-31", label: "Aug 31" },
      },
    };

    assert.equal(
      buildCliChangesContract({ reportData: crossing, postureState, degraded: false }).decision,
      "Since Aug 31, conditions changed from Sunny to Freezing. Every area paused, because funding pressure rose above 76 and risk appetite fell below 44.",
    );
    assert.equal(
      buildCliChangesContract({ reportData: { ...crossing, reportDynamics: { ...crossing.reportDynamics, directionLabel: "unavailable", changedSignals: [] } }, postureState, degraded: false }).decision,
      null,
    );
  });

  it("builds scenario contract", () => {
    const scenario = buildScenarioContract({
      postureBefore: "Guarded Expansion",
      postureAfter: "Sunny",
      inputs: { tightness: 58, riskAppetite: 56 },
    });
    assert.equal(scenario.version, "v1");
    assert.equal(scenario.likelyOutcome.changed, true);
  });

  it("documents commands that route with common params", () => {
    const script = fs.readFileSync(path.join(process.cwd(), "scripts", "whether-cli.mjs"), "utf8");

    const expectedRoutes = [
      "/api/cli/status",
      "/api/cli/call",
      "/api/cli/regime",
      "/api/cli/changes",
      "/api/cli/diagnostics",
      "/api/cli/history",
    ];

    for (const route of expectedRoutes) {
      assert.ok(script.includes(`routeWithCommonParams("${route}"`));
    }
    assert.match(script, /const keyMap = \{/);
    assert.match(script, /"as-of": "asOf"/);
    assert.match(script, /for \(const flag of allowedFlags\)/);
    assert.match(script, /params\.set\(keyMap\[flag\] \?\? flag, String\(value\)\)/);
  });

});

describe("the /api/cli route handler", () => {
  const call = (command: string) =>
    getCliCommand(new NextRequest(`https://whether.work/api/cli/${command}`), {
      params: Promise.resolve({ command }),
    });

  /*
   * One handler now answers seven commands, so an unknown one must 404 rather than fall
   * through to whatever the object inherits: `constructor` and `toString` are functions on
   * Object.prototype, and calling one would answer 200 with nonsense.
   */
  it("answers only the seven commands, never an inherited property", async () => {
    for (const command of ["constructor", "toString", "__proto__", "hasOwnProperty", "status2"]) {
      const response = await call(command);
      assert.equal(response.status, 404, command);
    }
  });
});
