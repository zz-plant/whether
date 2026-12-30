/**
 * The share page's portfolio triage: pasted rows in, the portfolio matrix out, all in the
 * reader's browser. The page hands in the week, so scoring asks the server for nothing and
 * company names and cash stay where they were typed (2026-12-30). `POST
 * /api/export/portfolio-matrix` runs the same evaluator for the SDK and agents, and
 * `tests/lib/report/company/portfolioTriage.test.ts` holds the two to one answer.
 */
import { evaluatePortfolioHealth, type PortfolioMatrixReading } from "./portfolioMatrix";
import { SECTOR_KEYS } from "./sectorOverlays";

/** The part of the week the triage reads, small enough to hand to a client component. */
export type PortfolioTriageWeek = {
  assessment: PortfolioMatrixReading;
  recordDate: string;
};

const STAGES = ["seed", "series-a", "growth", "bootstrapped"] as const;

const parseNumber = (raw: string | undefined): number | undefined => {
  if (!raw) return undefined;
  const parsed = Number(raw.trim());
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

export const parsePortfolioCsv = (csvText: string) => {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const startIndex = lines[0]?.toLowerCase().startsWith("name,") ? 1 : 0;
  return lines.slice(startIndex).flatMap((line) => {
    const [name, rawStage, rawSector, cash, spend, revenue, rawHeadcount] = line.split(",").map((part) => part.trim());
    if (!name) return [];
    const stage = STAGES.find((key) => key === rawStage?.toLowerCase());
    const sector = SECTOR_KEYS.find((key) => key === rawSector?.toLowerCase());
    const cashUsd = parseNumber(cash);
    const monthlySpendUsd = parseNumber(spend);
    const monthlyRevenueUsd = parseNumber(revenue);
    const headcount = Math.round(parseNumber(rawHeadcount) ?? 0);
    return [{
      name,
      ...(stage ? { stage } : {}),
      ...(sector ? { sector } : {}),
      ...(cashUsd !== undefined ? { cashUsd } : {}),
      ...(monthlySpendUsd !== undefined ? { monthlySpendUsd } : {}),
      ...(monthlyRevenueUsd !== undefined ? { monthlyRevenueUsd } : {}),
      ...(headcount > 0 ? { headcount } : {}),
    }];
  });
};

/** Null when no row names a company. */
export const triagePortfolioCsv = ({ assessment, recordDate }: PortfolioTriageWeek, csvText: string) => {
  const companies = parsePortfolioCsv(csvText);
  return companies.length > 0 ? evaluatePortfolioHealth(assessment, recordDate, companies) : null;
};
