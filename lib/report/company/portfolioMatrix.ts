/**
 * Multi-company / VC portfolio health matrix evaluator.
 * Runs the existing single-company runway & burn calibration math across a portfolio,
 * applies optional sector overlays, and renders a Markdown/CSV broadcast summary.
 */
import type { RegimeAssessment } from "../../regimeEngine";
import { getRegimePublicLabel } from "../../regimePresentation";
import {
  EMPTY_OPERATOR_PROFILE,
  netMonthlyBurnUsd,
  resolveProfileRunwayMonths,
  type OperatorProfile,
} from "../../operatorProfile";
import { getSectorOverlay, type SectorKey } from "./sectorOverlays";

/** The part of the week's assessment the matrix reads. */
export type PortfolioMatrixReading = Pick<RegimeAssessment, "regime"> & {
  scores: Pick<RegimeAssessment["scores"], "tightness" | "riskAppetite">;
};

export type PortfolioCompanyInput = {
  name: string;
  stage?: "seed" | "series-a" | "growth" | "bootstrapped";
  sector?: SectorKey;
  cashUsd?: number;
  monthlySpendUsd?: number;
  monthlyRevenueUsd?: number;
  runwayMonths?: number;
  headcount?: number;
};

/**
 * Two bands are not scores. Both used to come out RESILIENT (2026-12-30), and both are
 * counted apart. `NO_FIGURES` is a company listed with no cash, spend, revenue or runway.
 * `NOT_ENOUGH_FIGURES` gave some of those, but cash or spend is missing, so there is no
 * runway to count, and nothing it did give raised a flag or showed revenue covering spend.
 */
type PortfolioRiskBand = "CRITICAL" | "WATCH" | "RESILIENT" | "NO_FIGURES" | "NOT_ENOUGH_FIGURES";

/** The band as a reader sees it. The JSON and the CSV carry the code. */
export const portfolioRiskBandLabel = (band: PortfolioRiskBand): string =>
  band === "NO_FIGURES" ? "No figures" : band === "NOT_ENOUGH_FIGURES" ? "Not enough figures" : band;

/** The two bands that say a company was not scored. */
export const isUnscoredBand = (band: PortfolioRiskBand): boolean =>
  band === "NO_FIGURES" || band === "NOT_ENOUGH_FIGURES";

type PortfolioCompanyEvaluation = {
  name: string;
  stage: string;
  sector: SectorKey | null;
  runwayMonths: number | null;
  netMonthlyBurnUsd: number | null;
  burnMultipleCapped: number | null;
  arrPerEmployeeUsd: number | null;
  riskBand: PortfolioRiskBand;
  action: string;
  flags: string[];
};

type PortfolioMatrixReport = {
  recordDate: string;
  regime: RegimeAssessment["regime"];
  conditionsLabel: string;
  scores: { tightness: number; riskAppetite: number };
  summary: {
    total: number;
    critical: number;
    watch: number;
    resilient: number;
    noFigures: number;
    notEnoughFigures: number;
  };
  companies: PortfolioCompanyEvaluation[];
  markdown: string;
  csv: string;
};

const MAX_BURN_MULTIPLE = 4;

export const csvCell = (value: string | number | null): string => {
  if (value === null) return "";
  const str = String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

export const evaluatePortfolioHealth = (
  assessment: PortfolioMatrixReading,
  recordDate: string,
  companies: readonly PortfolioCompanyInput[],
): PortfolioMatrixReport => {
  const tightMarket = assessment.regime === "SCARCITY" || assessment.regime === "DEFENSIVE";
  const conditionsLabel = getRegimePublicLabel(assessment.regime);

  const evaluations: PortfolioCompanyEvaluation[] = companies.map((company) => {
    const profile: OperatorProfile = {
      ...EMPTY_OPERATOR_PROFILE,
      cashUsd: company.cashUsd,
      monthlyBurnUsd: company.monthlySpendUsd,
      monthlyRevenueUsd: company.monthlyRevenueUsd,
      runwayMonths: company.runwayMonths,
    };

    const netBurn = netMonthlyBurnUsd(profile) ?? null;
    /* No cash and more going out than coming in is a runway of zero. The shared runway code reads a
       zero as a box left empty, so a company that had run out came out RESILIENT (2026-12-30). */
    const outOfCash = (company.cashUsd === 0 && netBurn !== null && netBurn > 0)
      || (company.runwayMonths === 0 && (netBurn === null || netBurn > 0) && resolveProfileRunwayMonths(profile) === undefined);
    const runwayMonths = outOfCash ? 0 : resolveProfileRunwayMonths(profile) ?? null;
    const annualRevenue = company.monthlyRevenueUsd !== undefined ? company.monthlyRevenueUsd * 12 : null;
    const arrPerEmployeeUsd =
      annualRevenue !== null && company.headcount && company.headcount > 0
        ? Math.round(annualRevenue / company.headcount)
        : null;
    const burnMultipleCapped =
      netBurn !== null && netBurn > 0 && company.monthlyRevenueUsd !== undefined
        ? company.monthlyRevenueUsd > 0
          ? Math.min(MAX_BURN_MULTIPLE, Number((netBurn / company.monthlyRevenueUsd).toFixed(2)))
          : MAX_BURN_MULTIPLE
        : netBurn !== null && netBurn <= 0
          ? 0
          : null;

    const overlay = company.sector ? getSectorOverlay(company.sector, assessment.regime) : null;
    const flags: string[] = [];

    if (runwayMonths !== null && runwayMonths < (tightMarket ? 12 : 9)) {
      flags.push(`Runway ${runwayMonths.toFixed(1)}m below ${tightMarket ? "12m" : "9m"} floor`);
    } else if (runwayMonths !== null && runwayMonths < (tightMarket ? 18 : 12)) {
      flags.push(`Runway ${runwayMonths.toFixed(1)}m in watch window`);
    }

    if (overlay && burnMultipleCapped !== null && burnMultipleCapped > overlay.benchmarks.maxBurnMultiple) {
      flags.push(`Burn multiple ${burnMultipleCapped}x exceeds ${overlay.benchmarks.maxBurnMultiple}x ${overlay.label} cap`);
    }
    if (overlay && arrPerEmployeeUsd !== null && arrPerEmployeeUsd < overlay.benchmarks.arrPerEmployeeFloorUsd) {
      flags.push(`ARR/employee $${arrPerEmployeeUsd.toLocaleString("en-US")} below $${overlay.benchmarks.arrPerEmployeeFloorUsd.toLocaleString("en-US")} benchmark`);
    }

    const hasFigures = [company.cashUsd, company.monthlySpendUsd, company.monthlyRevenueUsd, company.runwayMonths]
      .some((figure) => figure !== undefined);
    const missingFigures = [
      ...(company.cashUsd === undefined ? ["cash"] : []),
      ...(company.monthlySpendUsd === undefined ? ["monthly spend"] : []),
    ];
    let riskBand: PortfolioRiskBand = "RESILIENT";
    if (!hasFigures) {
      riskBand = "NO_FIGURES";
    } else if (
      (runwayMonths !== null && runwayMonths < (tightMarket ? 12 : 9)) ||
      (flags.length >= 2 && tightMarket)
    ) {
      riskBand = "CRITICAL";
    } else if (
      flags.length > 0 ||
      (runwayMonths !== null && runwayMonths < (tightMarket ? 18 : 12))
    ) {
      riskBand = "WATCH";
    } else if (missingFigures.length > 0 && company.runwayMonths === undefined && (netBurn === null || netBurn > 0)) {
      riskBand = "NOT_ENOUGH_FIGURES";
    }

    const action =
      isUnscoredBand(riskBand)
        ? `Add ${missingFigures.join(" and ")} to see where this company stands.`
        : riskBand === "CRITICAL"
          ? "Review burn and raise timing now. Cut non-essential fixed spend and extend runway past 18 months."
          : riskBand === "WATCH"
            ? overlay?.actionNow ?? "Hold new fixed costs, and check payback and runway monthly."
            : overlay?.actionNow ?? "Healthy buffer for current conditions. Stick to commitments you can undo.";

    return {
      name: company.name,
      stage: company.stage ?? "unspecified",
      sector: company.sector ?? null,
      runwayMonths: runwayMonths !== null ? Number(runwayMonths.toFixed(1)) : null,
      netMonthlyBurnUsd: netBurn !== null ? Math.round(netBurn) : null,
      burnMultipleCapped,
      arrPerEmployeeUsd,
      riskBand,
      action,
      flags,
    };
  });

  const summary = {
    total: evaluations.length,
    critical: evaluations.filter((c) => c.riskBand === "CRITICAL").length,
    watch: evaluations.filter((c) => c.riskBand === "WATCH").length,
    resilient: evaluations.filter((c) => c.riskBand === "RESILIENT").length,
    noFigures: evaluations.filter((c) => c.riskBand === "NO_FIGURES").length,
    notEnoughFigures: evaluations.filter((c) => c.riskBand === "NOT_ENOUGH_FIGURES").length,
  };

  const markdown = [
    `# Portfolio Health Matrix (${recordDate})`,
    "",
    `**Conditions:** ${conditionsLabel} (${assessment.regime}) · **Funding pressure:** ${assessment.scores.tightness}/100 · **Risk appetite:** ${assessment.scores.riskAppetite}/100`,
    `**Summary:** ${summary.total} companies — ${summary.critical} critical, ${summary.watch} watch, ${summary.resilient} resilient${summary.noFigures > 0 ? `, ${summary.noFigures} with no figures` : ""}${summary.notEnoughFigures > 0 ? `, ${summary.notEnoughFigures} without enough figures` : ""}`,
    "",
    "| Company | Stage | Sector | Runway (mo) | Burn Multiple | ARR / Emp | Risk | Next Action |",
    "| --- | --- | --- | ---: | ---: | ---: | --- | --- |",
    ...evaluations.map(
      (c) =>
        `| ${c.name} | ${c.stage} | ${c.sector ?? "—"} | ${c.runwayMonths ?? "—"} | ${c.burnMultipleCapped !== null ? `${c.burnMultipleCapped}x` : "—"} | ${c.arrPerEmployeeUsd !== null ? `$${c.arrPerEmployeeUsd.toLocaleString("en-US")}` : "—"} | **${portfolioRiskBandLabel(c.riskBand)}** | ${c.action} |`,
    ),
  ].join("\n");

  const csvHeader = "company,stage,sector,runway_months,net_monthly_burn_usd,burn_multiple,arr_per_employee_usd,risk_band,flags,action";
  const csvRows = evaluations.map((c) =>
    [
      c.name,
      c.stage,
      c.sector,
      c.runwayMonths,
      c.netMonthlyBurnUsd,
      c.burnMultipleCapped,
      c.arrPerEmployeeUsd,
      c.riskBand,
      c.flags.join("; "),
      c.action,
    ]
      .map(csvCell)
      .join(","),
  );

  return {
    recordDate,
    regime: assessment.regime,
    conditionsLabel,
    scores: {
      tightness: assessment.scores.tightness,
      riskAppetite: assessment.scores.riskAppetite,
    },
    summary,
    companies: evaluations,
    markdown,
    csv: [csvHeader, ...csvRows].join("\n"),
  };
};
