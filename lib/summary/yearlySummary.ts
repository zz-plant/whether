/**
 * Yearly summary builder for annual planning guidance.
 * Mirrors monthly summary structure with year-specific framing.
 */
import type { RegimeAssessment } from "../regimeEngine";
import type { ConfidenceRecord } from "../report/scores/confidence";
import {
  buildCadenceSummary,
  type CadenceSummaryProvenance,
} from "./cadenceSummaryBuilder";
import { formatYearLabel } from "./summaryFormatting";

type YearlySummaryProvenance = CadenceSummaryProvenance;

export type YearlySummary = {
  title: string;
  summary: string;
  regime: RegimeAssessment["regime"];
  regimeLabel: string;
  guidance: string;
  constraints: string[];
  recordDateLabel: string | null;
  provenance: YearlySummaryProvenance;
  inputs: RegimeAssessment["inputs"];
  copy: string;
};

const yearlyActionGuidance: Record<RegimeAssessment["regime"], string> = {
  SCARCITY:
    "commit only to what keeps the company running, extend runway, and replan around cash",
  DEFENSIVE:
    "build the roadmap around retention, reliability, and margin",
  VOLATILE:
    "keep the plan flexible, give each bet a point where you can stop, and protect the core business",
  EXPANSION:
    "invest in growth, scale what already works, and hold new spending to a payback bar",
};

export const getYearlyActionGuidance = (regime: RegimeAssessment["regime"]) =>
  yearlyActionGuidance[regime];

export const buildYearlySummary = ({
  assessment,
  provenance,
  recordDateLabel,
  periodLabel,
  record,
}: {
  assessment: RegimeAssessment;
  provenance: YearlySummaryProvenance;
  recordDateLabel?: string;
  periodLabel?: string;
  /** The record the reading came from, so a stale fallback lowers the stamp's confidence. */
  record?: ConfidenceRecord | null;
}): YearlySummary =>
  buildCadenceSummary({
    cadence: "yearly",
    guidanceMap: yearlyActionGuidance,
    assessment,
    provenance,
    recordDateLabel,
    periodLabel,
    record,
  });

export const getYearLabel = formatYearLabel;
