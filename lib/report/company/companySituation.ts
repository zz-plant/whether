/**
 * What a company's filed figures say on a page bearing its name.
 *
 * Every page prints the figures. A reading of them is printed only where it cannot be a judgment
 * of the company's health: free cash flow positive, and debt beyond what it holds under three years
 * of that. Otherwise the figures stand alone, with no sentence saying why, because that sentence
 * would be the judgment. Free cash flow, not operating cash flow: Oracle brought in $46.9B from
 * operations and spent $75.7B on capital, and was told it brought in more than it used.
 *
 * Nothing here speaks of runway: this is a public page about a company the reader may not run, and
 * "under six months of cash" is not ours to print beside a name. The reading states what the
 * figures show against other companies, and leaves out what growth "usually" does for new work,
 * which nothing here could support.
 */
import { formatDateUTC } from "../../formatters";
import { STALE_PERIOD_DAYS, type SecCompanyFigures, type SecRestructuringFiling } from "../../marketData/secEdgar";
import { formatCommitmentUsd } from "../../planCommitment";
import type { CompanyEntry } from "../../companies/companyRegistry";

type FiguresRow = { label: string; value: string };

/** A quarterly or annual report the company is due to file, worked out from its last one. */
type ExpectedReport = { quarterEndIso: string; dueByIso: string; annual: boolean };

/** What the company holds and what it owes, in dollars on one scale. */
export type CompanyBalance = {
  held: { label: string; usd: number; value: string }[];
  /** Null when no borrowings are on file, which is not the same as none. */
  debt: { label: string; usd: number; value: string } | null;
};

/** The latest quarter's revenue growth, and every other company on the list's, as fractions. */
export type CompanyGrowth = { value: number; label: string; others: number[]; median: { value: number; label: string } };

export type CompanySituation = {
  rows: FiguresRow[];
  /** The rows the page prints as figures: the ones its two charts do not carry. */
  figureRows: FiguresRow[];
  balance: CompanyBalance;
  /** Null without the company's growth or the list's. */
  growth: CompanyGrowth | null;
  /** The period the figures run to, for the sentence that dates them. */
  asOf: string;
  /** Null for a company whose figures stand alone. */
  reading: string[] | null;
  /** When next year's budgets are likely to be set. Neutral, so every company has it. */
  budgetCalendar: string | null;
  /** The same calendar as dates, for the subscribed feed. */
  fiscalYear: { startIso: string; budgetSeasonOpensIso: string } | null;
  /** The next few reports, the first one due after today. */
  nextReports: ExpectedReport[];
  /** Restructuring filings from the last 12 months, newest first. Empty says nothing either way. */
  restructurings: Array<{ filedOn: string; url: string }>;
  /** Filed recently enough that a page can stand behind them. */
  current: boolean;
  disclaimer: string;
};

/** Where the rest of the list sits, so a company's growth is read against something. */
export type PeerGrowth = {
  median: number;
  companies: number;
  /** Each company's own growth, for the page that draws them. */
  byTicker?: Readonly<Record<string, number>>;
};

const MAX_NET_DEBT_YEARS_OF_FREE_CASH_FLOW = 3;
const MS_PER_DAY = 86_400_000;

const percent = (fraction: number) => Math.round(Math.abs(fraction) * 100);

/** Budgets for the next year are usually being settled inside this many months of it ("four" in the copy). */
const BUDGET_SEASON_MONTHS = 4;

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

/** The day after a fiscal year ending on MMDD, next after `now`. Null for a malformed MMDD. */
const nextFiscalYearStart = (mmdd: string, now: Date): Date | null => {
  const month = Number(mmdd.slice(0, 2)) - 1;
  const day = Number(mmdd.slice(2));
  if (mmdd.length !== 4 || !(month >= 0 && month <= 11) || !(day >= 1 && day <= 31)) return null;
  const start = new Date(Date.UTC(now.getUTCFullYear(), month, day + 1));
  return start.getTime() <= now.getTime() ? new Date(Date.UTC(now.getUTCFullYear() + 1, month, day + 1)) : start;
};

const monthsBefore = (date: Date, months: number) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - months, date.getUTCDate()));

/**
 * Next fiscal year's start and how far off it is, worked out from today, so the page stays current
 * between filings. A 52-week year ends within days of this date, hence "around".
 */
const describeBudgetCalendar = (start: Date | null, now: Date): string | null => {
  if (!start) return null;
  const months = Math.max(1, Math.round((start.getTime() - now.getTime()) / MS_PER_DAY / 30.44));
  /* Days inside a month (2026-12-22): Jan 1 read "about a month away" on Dec 22. */
  const days = Math.ceil((start.getTime() - now.getTime()) / MS_PER_DAY);
  const away = days <= 21
    ? `${days} ${days === 1 ? "day" : "days"} away`
    : months === 1 ? "about a month away" : `about ${months} months away`;
  const season = months <= BUDGET_SEASON_MONTHS
    ? "Budgets for it are usually being set about now."
    : `Budgets for it are usually set in the four months before, from about ${formatDateUTC(isoDay(monthsBefore(start, BUDGET_SEASON_MONTHS)))}.`;
  return `Its next fiscal year starts around ${formatDateUTC(isoDay(start))}, ${away}. ${season}`;
};

/* A large filer's deadlines: 40 days after a quarter, 60 after the year. */
const QUARTERLY_FILING_DAYS = 40;
const ANNUAL_FILING_DAYS = 60;
const REPORTS_AHEAD = 4;

/** Months after a date, keeping a month-end a month-end (Sep 30 → Dec 31). */
const addMonths = (iso: string, months: number): Date => {
  const date = new Date(`${iso}T00:00:00.000Z`);
  const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const endOfMonth = date.getUTCDate() === lastDay(year, date.getUTCMonth());
  const day = endOfMonth ? lastDay(year, month) : Math.min(date.getUTCDate(), lastDay(year, month));
  return new Date(Date.UTC(year, month, day));
};

/**
 * The quarters after the last filed one, each with the date its report is due by. A quarter whose
 * deadline has passed is skipped: its report is out, and the store catches up within a week.
 */
export const expectedReports = (periodEnd: string, fiscalYearEnd: string, now: Date): ExpectedReport[] => {
  const yearEndMonth = Number(fiscalYearEnd.slice(0, 2)) - 1;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const reports: ExpectedReport[] = [];
  for (let quarter = 1; quarter <= 12 && reports.length < REPORTS_AHEAD; quarter += 1) {
    const end = addMonths(periodEnd, quarter * 3);
    const annual = end.getUTCMonth() === yearEndMonth;
    const due = new Date(end.getTime() + (annual ? ANNUAL_FILING_DAYS : QUARTERLY_FILING_DAYS) * MS_PER_DAY);
    if (due.getTime() >= today) reports.push({ quarterEndIso: isoDay(end), dueByIso: isoDay(due), annual });
  }
  return reports;
};

const describeResearchChange = (figures: SecCompanyFigures): string | null => {
  const { researchFiscalYearUsd: latest, researchPriorFiscalYearUsd: prior } = figures;
  if (latest === null) return null;
  if (prior === null || prior <= 0) return formatCommitmentUsd(latest);
  const change = latest / prior - 1;
  return `${formatCommitmentUsd(latest)}, ${change >= 0 ? "up" : "down"} ${percent(change)}%`;
};

/** The middle value, or null for an empty list. */
export const medianOf = (values: readonly number[]): number | null => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle];
  const lower = sorted[middle - 1];
  if (upper === undefined) return null;
  return sorted.length % 2 === 1 || lower === undefined ? upper : (lower + upper) / 2;
};

const growthSentence = (growth: number, peers: PeerGrowth): string => {
  const verb = growth < 0 ? "fell" : "grew";
  const median = `the ${percent(peers.median)}% median of these ${peers.companies} companies`;
  const comparison = percent(growth) === percent(peers.median) && growth >= 0
    ? `in line with ${median}`
    : `${growth > peers.median ? "above" : "below"} ${median}`;
  return `Revenue ${verb} ${percent(growth)}% in the latest quarter from a year earlier, ${comparison}.`;
};

export const buildCompanySituation = (
  company: CompanyEntry,
  figures: SecCompanyFigures & { restructurings?: readonly SecRestructuringFiling[] },
  peers: PeerGrowth | null,
  now: Date = new Date(),
): CompanySituation => {
  const cashFlow = figures.operatingCashFlowTtmUsd;
  const capital = figures.capitalSpendingTtmUsd;
  const freeCashFlow = capital === null ? null : cashFlow - capital;
  const netDebt = (figures.debtUsd ?? 0) - figures.cashUsd - figures.longTermInvestmentsUsd;
  const readable = freeCashFlow !== null && freeCashFlow > 0 && netDebt <= freeCashFlow * MAX_NET_DEBT_YEARS_OF_FREE_CASH_FLOW;
  const research = describeResearchChange(figures);
  const yearAgo = now.getTime() - 365 * MS_PER_DAY;
  const restructurings = (figures.restructurings ?? [])
    .filter((filing) => Date.parse(filing.filedOn) >= yearAgo)
    .map((filing) => ({ filedOn: formatDateUTC(filing.filedOn), url: filing.url }));
  const fiscalYearStart = nextFiscalYearStart(company.fiscalYearEnd, now);
  const debtLabel = figures.debtAsOf && figures.debtAsOf !== figures.periodEnd
    ? `Debt on file, as of ${formatDateUTC(figures.debtAsOf)}`
    : "Debt on file";
  const signedPercent = (fraction: number) => `${fraction < 0 && percent(fraction) > 0 ? "-" : ""}${percent(fraction)}%`;
  const amount = (label: string, usd: number) => ({ label, usd, value: formatCommitmentUsd(usd) });
  const balance: CompanyBalance = {
    held: [
      amount("Cash and short-term investments", figures.cashUsd),
      ...(figures.longTermInvestmentsUsd > 0 ? [amount("Long-term investments", figures.longTermInvestmentsUsd)] : []),
    ],
    debt: figures.debtUsd === null ? null : amount(debtLabel, figures.debtUsd),
  };
  const others = Object.entries(peers?.byTicker ?? {}).flatMap(([ticker, growth]) => (ticker === company.ticker ? [] : [growth]));
  const growth: CompanyGrowth | null =
    figures.revenueGrowth === null || !peers || others.length === 0
      ? null
      : { value: figures.revenueGrowth, label: signedPercent(figures.revenueGrowth), others, median: { value: peers.median, label: signedPercent(peers.median) } };
  const growthRow = figures.revenueGrowth === null
    ? []
    : [{ label: "Revenue growth, latest quarter vs. a year earlier", value: signedPercent(figures.revenueGrowth) }];
  const revenueRow = { label: "Revenue, last 12 months", value: formatCommitmentUsd(figures.revenueTtmUsd) };
  const flowRows = [
    { label: "Cash from operations, last 12 months", value: formatCommitmentUsd(cashFlow) },
    ...(capital === null ? [] : [{ label: "Capital spending, last 12 months", value: formatCommitmentUsd(capital) }]),
    ...(freeCashFlow === null ? [] : [{ label: "Free cash flow, last 12 months", value: formatCommitmentUsd(freeCashFlow) }]),
    ...(research && figures.researchFiscalYearEnd
      ? [{ label: `R&D, fiscal year ended ${formatDateUTC(figures.researchFiscalYearEnd)}`, value: research }]
      : []),
    ...(figures.stockCompensationTtmUsd === null ? [] : [{ label: "Stock pay, last 12 months", value: formatCommitmentUsd(figures.stockCompensationTtmUsd) }]),
  ];
  return {
    rows: [
      revenueRow,
      ...growthRow,
      ...flowRows,
      ...[...balance.held, ...(balance.debt ? [balance.debt] : [])].map(({ label, value }) => ({ label, value })),
    ],
    figureRows: [revenueRow, ...(growth ? [] : growthRow), ...flowRows],
    balance,
    growth,
    asOf: formatDateUTC(figures.periodEnd),
    reading: readable && capital !== null && freeCashFlow !== null
      ? [
          `Over the last year, cash from operations covered capital spending with ${formatCommitmentUsd(freeCashFlow)} left over. Capital spending took ${percent(capital / cashFlow)}% of it.`,
          "If you work there, you're more likely to feel this week's conditions in budgets and priorities than in the company's cash.",
          ...(figures.revenueGrowth === null || !peers ? [] : [growthSentence(figures.revenueGrowth, peers)]),
        ]
      : null,
    budgetCalendar: describeBudgetCalendar(fiscalYearStart, now),
    fiscalYear: fiscalYearStart
      ? { startIso: isoDay(fiscalYearStart), budgetSeasonOpensIso: isoDay(monthsBefore(fiscalYearStart, BUDGET_SEASON_MONTHS)) }
      : null,
    nextReports: fiscalYearStart ? expectedReports(figures.periodEnd, company.fiscalYearEnd, now) : [],
    restructurings,
    current: (now.getTime() - Date.parse(figures.periodEnd)) / MS_PER_DAY <= STALE_PERIOD_DAYS,
    disclaimer: `We aren't affiliated with ${company.name}, and we don't know its internal plans, budgets or priorities. This is general guidance, not advice about the company or its stock.`,
  };
};
