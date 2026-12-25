/**
 * Quarterly summary builder for longer-range action guidance.
 * Mirrors monthly summary structure with quarter-specific framing.
 */
import type { RegimeAssessment } from "../regimeEngine";
import type { ConfidenceRecord } from "../report/scores/confidence";
import {
  buildCadenceSummary,
  type CadenceSummaryProvenance,
} from "./cadenceSummaryBuilder";
import { formatQuarterLabel } from "./summaryFormatting";

type QuarterlySummaryProvenance = CadenceSummaryProvenance;

export type QuarterlySummary = {
  title: string;
  summary: string;
  regime: RegimeAssessment["regime"];
  regimeLabel: string;
  guidance: string;
  constraints: string[];
  recordDateLabel: string | null;
  provenance: QuarterlySummaryProvenance;
  inputs: RegimeAssessment["inputs"];
  copy: string;
};

const quarterlyActionGuidance: Record<RegimeAssessment["regime"], string> = {
  SCARCITY:
    "freeze discretionary spend, extend runway, and require a shorter payback before expanding plans",
  DEFENSIVE:
    "put revenue that repeats first, cut fixed cost, and order new bets by how easily they can be undone",
  VOLATILE:
    "run experiments you can stop, keep approvals reversible, and protect core metrics",
  EXPANSION:
    "scale what is working best, invest in the channels that bring growth, and hold new spending to a payback bar",
};

export const getQuarterlyActionGuidance = (regime: RegimeAssessment["regime"]) =>
  quarterlyActionGuidance[regime];

export const buildQuarterlySummary = ({
  assessment,
  provenance,
  recordDateLabel,
  periodLabel,
  record,
}: {
  assessment: RegimeAssessment;
  provenance: QuarterlySummaryProvenance;
  recordDateLabel?: string;
  periodLabel?: string;
  /** The record the reading came from, so a stale fallback lowers the stamp's confidence. */
  record?: ConfidenceRecord | null;
}): QuarterlySummary =>
  buildCadenceSummary({
    cadence: "quarterly",
    guidanceMap: quarterlyActionGuidance,
    assessment,
    provenance,
    recordDateLabel,
    periodLabel,
    record,
  });

export const getQuarterLabel = formatQuarterLabel;
