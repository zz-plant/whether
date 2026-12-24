import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { buildHomeBriefModel } from "../../../../lib/report/homeBrief/homeBriefModel";
import { buildPostureStateContract } from "../../../../lib/report/brief/postureStateContract";
import { buildWeeklyOperatorBriefPayload } from "../../../../lib/export/weeklyOperatorBrief";
import { buildCanonicalDecisionCopy, buildFlipConditionsWithoutTriggerDuplication } from "../../../../lib/report/wording/canonicalDecisionCopy";
import { buildWeeklyCallContract } from "../../../../lib/report/brief/weeklyCallContract";
import { buildWeeklyMandateEnvelope } from "../../../../lib/integrationBriefs";
import { buildBriefDocument } from "../../../../lib/report/brief/briefDocument";
import { buildPostureTransitionEvent } from "../../../../lib/storage/postureTransitionEventRepository";
import type { RegimeAssessment } from "../../../../lib/regimeEngine";
import { buildAssessmentFixture, buildTreasuryFixture } from "../../../fixtures/reportFixtures";

const assessment = buildAssessmentFixture({ regime: "DEFENSIVE" });

const treasury = buildTreasuryFixture({ source: "https://example.com" });

describe("posture state contract consumers", () => {
  it("keeps homepage, exports, and integration envelope aligned", () => {
    const postureState = buildPostureStateContract({
      assessment,
      record: treasury,
      postureLabel: "Contraction",
      decisionEventStore: [
        buildPostureTransitionEvent({
          id: "evt_1",
          recordedAt: "2026-03-01T10:00:00Z",
          effectiveRecordDate: treasury.record_date,
          idempotencyKey: `${treasury.record_date}:DEFENSIVE`,
          fromState: "VOLATILE",
          toState: "DEFENSIVE",
          reason: "Tightness crossed above 70.",
        }),
      ],
    });

    const homeBriefModel = buildHomeBriefModel({
      assessment,
      stopItems: ["Guardrail"],
      regimeAlert: { previousRegime: "VOLATILE" },
      reportDynamics: {
        directionLabel: "deteriorating",
        changedSignals: [{ key: "tightness", delta: 2 }],
        anomalySignals: [],
      },
      postureState,
    });

    const canonicalDecisionCopy = buildCanonicalDecisionCopy({ homeBriefModel, postureState });
    const weeklyCall = buildWeeklyCallContract({ assessment, homeBriefModel, canonicalDecisionCopy });
    const document = buildBriefDocument(
      { assessment, treasury, macroSeries: [], recordDateLabel: "Mar 1, 2026", sourceLabel: "Federal Reserve Economic Data (FRED)" },
      weeklyCall,
    );
    const operatorBrief = buildWeeklyOperatorBriefPayload(document);
    const envelope = buildWeeklyMandateEnvelope(document, postureState);

    assert.equal(homeBriefModel.confidenceLabel, postureState.currentState.confidenceLabel);
    assert.equal(homeBriefModel.flipThreshold, postureState.whatFlipsNext.flipTrigger);
    assert.equal(operatorBrief.callChangesIf, postureState.whatFlipsNext.flipTrigger);
    assert.equal(envelope.lastChange.timestamp, postureState.lastCommittedChangeEvent.timestamp);
    assert.equal(envelope.lastChange.reason, postureState.lastCommittedChangeEvent.reason);
    assert.deepEqual(
      operatorBrief.flipConditionLabels,
      buildFlipConditionsWithoutTriggerDuplication({
        flipTrigger: postureState.whatFlipsNext.flipTrigger,
        flipConditions: canonicalDecisionCopy.flipConditions,
      }),
    );
  });
});

describe("posture state contract under a held call", () => {
  it("carries the pending transition the machine is holding", () => {
    // 2026-09-15: committed EXPANSION, candidate SCARCITY at 1/2. The contract
    // reported regime EXPANSION and transition watch OFF, with nothing to say the
    // readings had already crossed.
    const held: RegimeAssessment = {
      ...assessment,
      regime: "EXPANSION",
      scores: { ...assessment.scores, tightness: 77, riskAppetite: 42 },
      diagnostics: { ...assessment.diagnostics, nearestThresholdDelta: 7, confidence: "MEDIUM", transitionWatch: false },
      regimeTransition: {
        nextState: "EXPANSION",
        candidateState: "SCARCITY",
        committed: false,
        pending: true,
        transitionReason: "Risk appetite crossed below 50. Transition pending confidence gate (1/2).",
        transitionPendingCount: 1,
        snapshot: { committedState: "EXPANSION", pendingState: "SCARCITY", pendingCount: 1 },
      },
    };

    const postureState = buildPostureStateContract({
      assessment: held,
      record: { record_date: "2026-09-11" },
      postureLabel: "Sunny",
      decisionEventStore: [],
    });

    assert.equal(postureState.currentState.regime, "EXPANSION");
    assert.equal(postureState.currentState.transitionWatch, "OFF");
    assert.deepEqual(postureState.pendingTransition, {
      candidate: "SCARCITY",
      candidateLabel: "Freezing",
      pendingCount: 1,
      reason: "Risk appetite crossed below 50. Transition pending confidence gate (1/2).",
    });
  });

  it("reports null when the readings agree with the call", () => {
    const postureState = buildPostureStateContract({
      assessment,
      record: { record_date: "2026-03-01" },
      postureLabel: "Cloudy",
      decisionEventStore: [],
    });

    assert.equal(postureState.pendingTransition, null);
  });
});
