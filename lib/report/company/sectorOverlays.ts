/**
 * Sector overlays and efficiency benchmark thresholds (B2B SaaS, Consumer, DeepTech / AI Infrastructure).
 * Every overlay stays bounded (action, pause threshold, reversal condition) and derives from the
 * canonical regime key so it cannot drift from the weekly brief.
 */
import type { RegimeKey } from "../../regimeEngineCore";

export const SECTOR_KEYS = ["b2b-saas", "consumer", "deeptech-ai"] as const;
export type SectorKey = (typeof SECTOR_KEYS)[number];

type SectorEfficiencyBenchmarks = {
  /** Target maximum CAC payback in months under this regime. */
  cacPaybackCapMonths: number;
  /** Target maximum burn multiple (net burn ÷ net new ARR, capped at 4x). */
  maxBurnMultiple: number;
  /** Healthy ARR-per-employee floor in USD for scaled efficiency. */
  arrPerEmployeeFloorUsd: number;
};

type SectorOverlay = {
  sector: SectorKey;
  label: string;
  regime: RegimeKey;
  benchmarks: SectorEfficiencyBenchmarks;
  actionNow: string;
  pauseIf: string;
  resumeWhen: string;
};

export const SECTOR_LABELS: Record<SectorKey, string> = {
  "b2b-saas": "B2B SaaS",
  consumer: "Consumer",
  "deeptech-ai": "DeepTech / AI Infrastructure",
};

const OVERLAY_MATRIX: Record<SectorKey, Record<RegimeKey, Omit<SectorOverlay, "sector" | "label" | "regime">>> = {
  "b2b-saas": {
    SCARCITY: {
      benchmarks: { cacPaybackCapMonths: 12, maxBurnMultiple: 1.5, arrPerEmployeeFloorUsd: 200_000 },
      actionNow: "Hold net-new AE hiring until net dollar retention exceeds 105% and CAC payback stays under 12 months.",
      pauseIf: "Stop adding outbound quota if burn multiple exceeds 1.5x or payback stretches past 12 months.",
      resumeWhen: "Restart quota-carrying hiring when funding pressure drops below 66 and risk appetite clears 54.",
    },
    DEFENSIVE: {
      benchmarks: { cacPaybackCapMonths: 15, maxBurnMultiple: 2.0, arrPerEmployeeFloorUsd: 175_000 },
      actionNow: "Go after expansion revenue and annual upfront billing first. Add new enterprise pods if they pay back within 15 months.",
      pauseIf: "Pause non-quota GTM spend if burn multiple rises above 2.0x or gross margin slips below 75%.",
      resumeWhen: "Restart broad GTM hiring once funding pressure falls below 66 for two consecutive readings.",
    },
    VOLATILE: {
      benchmarks: { cacPaybackCapMonths: 18, maxBurnMultiple: 2.2, arrPerEmployeeFloorUsd: 160_000 },
      actionNow: "Run short GTM experiments you can stop. Avoid multi-year contracts for sales tools or offices.",
      pauseIf: "Pause channel expansion if payback exceeds 18 months or pipeline conversion drops 15% quarter over quarter.",
      resumeWhen: "Restart multi-quarter GTM commitments when risk appetite stays above 54.",
    },
    EXPANSION: {
      benchmarks: { cacPaybackCapMonths: 24, maxBurnMultiple: 3.0, arrPerEmployeeFloorUsd: 150_000 },
      actionNow: "Take share in customer segments you've already proven, with burn multiple under 3.0x and payback under 24 months.",
      pauseIf: "Pause launches into unproven segments if funding pressure rises above 76 or risk appetite falls below 44.",
      resumeWhen: "Keep expanding while funding pressure stays below 70 and risk appetite stays above 50.",
    },
  },
  consumer: {
    SCARCITY: {
      benchmarks: { cacPaybackCapMonths: 6, maxBurnMultiple: 1.2, arrPerEmployeeFloorUsd: 250_000 },
      actionNow: "Cut paid acquisition channels that don't pay back within 6 months. Work on organic retention and contribution margin.",
      pauseIf: "Pause paid social and brand campaigns whenever contribution margin after marketing turns negative.",
      resumeWhen: "Restart scaling paid acquisition when funding pressure falls below 66 and D90 retention stabilizes.",
    },
    DEFENSIVE: {
      benchmarks: { cacPaybackCapMonths: 9, maxBurnMultiple: 1.5, arrPerEmployeeFloorUsd: 220_000 },
      actionNow: "Cap paid acquisition at 9-month payback. Put repeat purchases ahead of top-of-funnel volume.",
      pauseIf: "Pause new geography or category launches if burn multiple exceeds 1.5x.",
      resumeWhen: "Restart new-market acquisition when funding pressure falls below 66.",
    },
    VOLATILE: {
      benchmarks: { cacPaybackCapMonths: 9, maxBurnMultiple: 1.8, arrPerEmployeeFloorUsd: 200_000 },
      actionNow: "Keep performance budgets adjustable every week. Test pricing and packaging before you commit to fixed brand spend.",
      pauseIf: "Pause upfront media buys if blended CAC rises 20% above target or risk appetite drops below 44.",
      resumeWhen: "Restart quarterly brand commitments once risk appetite clears 54.",
    },
    EXPANSION: {
      benchmarks: { cacPaybackCapMonths: 12, maxBurnMultiple: 2.5, arrPerEmployeeFloorUsd: 180_000 },
      actionNow: "Scale proven acquisition channels up to 12-month payback, and check cohort retention every week.",
      pauseIf: "Pause channel expansion if funding pressure climbs above 76 or blended payback exceeds 12 months.",
      resumeWhen: "Keep expanding while funding pressure remains below 70 and risk appetite stays above 50.",
    },
  },
  "deeptech-ai": {
    SCARCITY: {
      benchmarks: { cacPaybackCapMonths: 15, maxBurnMultiple: 2.0, arrPerEmployeeFloorUsd: 220_000 },
      actionNow: "Avoid multi-year take-or-pay contracts for GPUs or compute. Tie training runs to signed customer milestones.",
      pauseIf: "Pause fixed infrastructure commitments if runway drops below 18 months or gross margin falls under 55%.",
      resumeWhen: "Restart multi-year compute or R&D expansion when funding pressure falls below 66 and risk appetite clears 54.",
    },
    DEFENSIVE: {
      benchmarks: { cacPaybackCapMonths: 18, maxBurnMultiple: 2.5, arrPerEmployeeFloorUsd: 200_000 },
      actionNow: "Use on-demand or short-term reserved compute. Prove inference unit economics before you add model R&D headcount.",
      pauseIf: "Pause speculative model-training runs if burn multiple exceeds 2.5x or runway dips under 15 months.",
      resumeWhen: "Restart long-horizon R&D expansion once funding pressure drops below 66.",
    },
    VOLATILE: {
      benchmarks: { cacPaybackCapMonths: 18, maxBurnMultiple: 2.5, arrPerEmployeeFloorUsd: 190_000 },
      actionNow: "Release compute and hardware spend as customer-funded pilots or milestones come through. Avoid fixed contracts you can't get out of.",
      pauseIf: "Pause non-milestone capex if risk appetite drops below 44 or gross margin falls below 60%.",
      resumeWhen: "Restart multi-quarter compute reservations when risk appetite stays above 54.",
    },
    EXPANSION: {
      benchmarks: { cacPaybackCapMonths: 24, maxBurnMultiple: 3.5, arrPerEmployeeFloorUsd: 175_000 },
      actionNow: "Invest in infrastructure competitors can't easily copy and in enterprise distribution, with gross margin staying above 65%.",
      pauseIf: "Pause unhedged multi-year capacity commitments if funding pressure rises above 76.",
      resumeWhen: "Keep building while funding pressure stays below 70 and risk appetite stays above 50.",
    },
  },
};

export const getSectorOverlay = (sector: SectorKey, regime: RegimeKey): SectorOverlay => ({
  sector,
  label: SECTOR_LABELS[sector],
  regime,
  ...OVERLAY_MATRIX[sector][regime],
});
