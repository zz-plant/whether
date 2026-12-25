/**
 * The figures an operator has told Whether about their own company, kept in
 * the browser and shared by every surface that needs a number.
 *
 * The runway planner, the plan stress test on the brief, and the stress test
 * on Planning each used to hold their own copy of runway and burn — the
 * planner reset to a fictional company on every visit, and the two testers
 * disagreed on which runway options even existed. One stored shape, one parse,
 * and a blank field means "not given", never zero.
 *
 * This is deliberately not a company model. It holds the handful of numbers
 * the engines already divide by, and nothing the product does not consume.
 */
import type { PlannerSector } from "./report/company/runwayPlanner";

export const OPERATOR_PROFILE_STORAGE_KEY = "whether.operatorProfile";
const OPERATOR_PROFILE_VERSION = 1;

export type OperatorProfileNumberKey =
  | "cashUsd"
  | "runwayMonths"
  | "monthlyBurnUsd"
  | "monthlyRevenueUsd"
  | "monthlyGrowthPct"
  | "grossMarginPct"
  | "raiseAtRunwayMonths"
  | "raiseCloseMonths"
  | "hiringPauseAtRunwayMonths"
  | "engineerWeekCostUsd";

export type PaybackProjectNumberKey =
  | "weeksToShip"
  | "engineers"
  | "hoursSavedPerMonth"
  | "hourlyCostUsd"
  | "otherMonthlySavingsUsd";

/**
 * One piece of engineering work the runway planner checks against the payback
 * bar (`lib/report/company/projectPayback.ts`). Every field is optional because a row
 * is filled in a field at a time; the model says what is still missing.
 */
export type PaybackProjectEntry = { name?: string } & Partial<Record<PaybackProjectNumberKey, number>>;

/** The public filing the figures were read from, until the reader changes one of them. */
export type ProfileFiling = {
  ticker: string;
  name: string;
  periodEnd: string;
  debtUsd: number | null;
  longTermInvestmentsUsd: number;
};

export type OperatorProfile = {
  version: typeof OPERATOR_PROFILE_VERSION;
  /**
   * Cash in the bank. The figure a founder without a finance lead can read off
   * their bank app, where runway is one somebody has to work out: with spend in,
   * `resolveProfileRunway` does that. It and an entered `runwayMonths` are two
   * answers to one question, so entering either clears the other.
   */
  cashUsd?: number;
  runwayMonths?: number;
  /**
   * The day the cash (or the typed runway) was true, "2026-12-23": the day it was entered, or the
   * filing's period end. The planner counts its dates from it, so a saved plan keeps its dates.
   */
  cashAsOf?: string;
  /** Total monthly spend (gross burn). What cash falls by is this less revenue: `netMonthlyBurnUsd`. */
  monthlyBurnUsd?: number;
  monthlyRevenueUsd?: number;
  /** Month-over-month revenue growth, in percent. */
  monthlyGrowthPct?: number;
  /** Gross margin percentage (0 to 100). */
  grossMarginPct?: number;
  /**
   * The company's own lines on its own runway, agreed before they are needed:
   * start raising when runway reaches this many months, and pause hiring at
   * this many. The planner says the month each arrives at today's net burn.
   * They are the company's, beside the published lines, never in place of them.
   * `raiseCloseMonths` is how much of the first is the time a round takes to close; the rest is
   * the cash left when it does (`resolveRaiseLine`, which holds the defaults).
   */
  raiseAtRunwayMonths?: number;
  raiseCloseMonths?: number;
  hiringPauseAtRunwayMonths?: number;
  /** What one engineer-week costs the company, loaded: the unit every project's build cost is counted in. */
  engineerWeekCostUsd?: number;
  /** The engineering work the planner checks against the payback bar, at most `MAX_PAYBACK_PROJECTS`. */
  paybackProjects?: readonly PaybackProjectEntry[];
  sector?: PlannerSector;
  filing?: ProfileFiling;
  updatedAt?: string;
};

export const EMPTY_OPERATOR_PROFILE: OperatorProfile = Object.freeze({ version: OPERATOR_PROFILE_VERSION });

/** Beyond these a value is a typo or a units mix-up, and is dropped rather than clamped. */
export const OPERATOR_PROFILE_LIMITS: Record<OperatorProfileNumberKey, { min: number; max: number }> = {
  cashUsd: { min: 0, max: 1e12 },
  runwayMonths: { min: 0, max: 240 },
  /* Up to the largest public companies, whose filed figures fill these. */
  monthlyBurnUsd: { min: 0, max: 1e11 },
  monthlyRevenueUsd: { min: 0, max: 1e11 },
  monthlyGrowthPct: { min: -100, max: 300 },
  grossMarginPct: { min: 0, max: 100 },
  raiseAtRunwayMonths: { min: 1, max: 60 },
  raiseCloseMonths: { min: 1, max: 24 },
  hiringPauseAtRunwayMonths: { min: 1, max: 60 },
  engineerWeekCostUsd: { min: 100, max: 100_000 },
};

/** Beyond these a project's figure is a typo or a units mix-up, and is dropped like a profile figure. */
const PAYBACK_PROJECT_LIMITS: Record<PaybackProjectNumberKey, { min: number; max: number }> = {
  weeksToShip: { min: 0.5, max: 104 },
  engineers: { min: 0.5, max: 100 },
  hoursSavedPerMonth: { min: 0, max: 100_000 },
  hourlyCostUsd: { min: 1, max: 5_000 },
  otherMonthlySavingsUsd: { min: 0, max: 1e8 },
};

export const PAYBACK_PROJECT_NUMBER_KEYS: readonly PaybackProjectNumberKey[] = [
  "weeksToShip",
  "engineers",
  "hoursSavedPerMonth",
  "hourlyCostUsd",
  "otherMonthlySavingsUsd",
];

/** Four rows: enough to compare a short list, few enough that the chart stays a glance. */
export const MAX_PAYBACK_PROJECTS = 4;
export const PAYBACK_PROJECT_NAME_MAX_LENGTH = 60;

const NUMBER_KEYS: readonly OperatorProfileNumberKey[] = [
  "cashUsd",
  "runwayMonths",
  "monthlyBurnUsd",
  "monthlyRevenueUsd",
  "monthlyGrowthPct",
  "grossMarginPct",
  "raiseAtRunwayMonths",
  "raiseCloseMonths",
  "hiringPauseAtRunwayMonths",
  "engineerWeekCostUsd",
];

const PLANNER_SECTORS: ReadonlySet<string> = new Set(["b2b-saas", "consumer", "infrastructure"]);

export const isPlannerSector = (value: unknown): value is PlannerSector =>
  typeof value === "string" && PLANNER_SECTORS.has(value);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const withinLimits = (key: OperatorProfileNumberKey, value: unknown): value is number =>
  typeof value === "number"
  && Number.isFinite(value)
  && value >= OPERATOR_PROFILE_LIMITS[key].min
  && value <= OPERATOR_PROFILE_LIMITS[key].max;

export const isWithinPaybackProjectLimits = (key: PaybackProjectNumberKey, value: unknown): value is number =>
  typeof value === "number"
  && Number.isFinite(value)
  && value >= PAYBACK_PROJECT_LIMITS[key].min
  && value <= PAYBACK_PROJECT_LIMITS[key].max;

/**
 * Reads stored or linked projects field by field, as the profile reads its
 * numbers: a bad figure costs that figure, not the row. An empty row is kept,
 * because it is one the reader just added and has not filled yet.
 */
export const parsePaybackProjects = (value: unknown): PaybackProjectEntry[] => {
  if (!Array.isArray(value)) return [];
  const projects: PaybackProjectEntry[] = [];
  for (const candidate of value.slice(0, MAX_PAYBACK_PROJECTS)) {
    if (!isRecord(candidate)) continue;
    const project: PaybackProjectEntry = {};
    if (typeof candidate.name === "string") {
      const name = candidate.name.trim().slice(0, PAYBACK_PROJECT_NAME_MAX_LENGTH);
      if (name) project.name = name;
    }
    for (const key of PAYBACK_PROJECT_NUMBER_KEYS) {
      const figure = candidate[key];
      if (isWithinPaybackProjectLimits(key, figure)) project[key] = figure;
    }
    projects.push(project);
  }
  return projects;
};

const parseProfileFiling = (value: unknown): ProfileFiling | null => {
  if (!isRecord(value)) return null;
  const { ticker, name, periodEnd, debtUsd, longTermInvestmentsUsd } = value;
  if (typeof ticker !== "string" || typeof name !== "string" || typeof periodEnd !== "string") return null;
  if (debtUsd !== null && (typeof debtUsd !== "number" || !Number.isFinite(debtUsd) || debtUsd < 0)) return null;
  const investments = typeof longTermInvestmentsUsd === "number" && Number.isFinite(longTermInvestmentsUsd) ? longTermInvestmentsUsd : 0;
  return { ticker, name, periodEnd, debtUsd, longTermInvestmentsUsd: investments };
};

/** A real calendar day written "2026-12-23". */
export const isCashDay = (value: unknown): value is string =>
  typeof value === "string"
  && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && new Date(`${value}T00:00:00Z`).toJSON()?.slice(0, 10) === value;

/** A date as a day on the reader's own calendar. */
export const toCashDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/**
 * The day to count the profile's runway from. Figures saved before 2026-12-24 have no day of
 * their own, and the last edit is the latest they can be from. Never later than `now`: today
 * when the figure is today's, so its dates and `now` share a clock.
 */
export const profileCashAsOf = (profile: OperatorProfile, now: Date): Date => {
  const edited = profile.updatedAt ? new Date(profile.updatedAt) : null;
  const day = profile.cashAsOf ?? (edited && !Number.isNaN(edited.valueOf()) ? toCashDay(edited) : undefined);
  if (day === undefined || day >= toCashDay(now)) return now;
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return new Date(year, month - 1, date, now.getHours(), now.getMinutes(), now.getSeconds());
};

/**
 * Reads a stored profile of any shape. Fields that are missing, the wrong
 * type, or outside their limits are dropped one at a time, so a corrupted
 * entry costs one number rather than the whole profile.
 */
export const parseOperatorProfile = (value: unknown): OperatorProfile => {
  if (!isRecord(value)) return EMPTY_OPERATOR_PROFILE;
  const record = value;
  const profile: OperatorProfile = { version: OPERATOR_PROFILE_VERSION };

  for (const key of NUMBER_KEYS) {
    const candidate = record[key];
    if (withinLimits(key, candidate)) profile[key] = candidate;
  }
  if (isPlannerSector(record.sector)) profile.sector = record.sector;
  if (isCashDay(record.cashAsOf)) profile.cashAsOf = record.cashAsOf;
  const filing = parseProfileFiling(record.filing);
  if (filing) profile.filing = filing;
  const paybackProjects = parsePaybackProjects(record.paybackProjects);
  if (paybackProjects.length > 0) profile.paybackProjects = paybackProjects;
  if (typeof record.updatedAt === "string") profile.updatedAt = record.updatedAt;

  return profile;
};

/** Editing one of these makes the figures the reader's own, so the filing stops being named. */
export const FILED_FIGURES: ReadonlySet<keyof OperatorProfile> = new Set<keyof OperatorProfile>([
  "cashUsd",
  "runwayMonths",
  "monthlyBurnUsd",
  "monthlyRevenueUsd",
  "monthlyGrowthPct",
]);

export const setOperatorProfileField = <K extends keyof OperatorProfile>(
  current: unknown,
  key: K,
  value: OperatorProfile[K] | undefined,
  now: Date = new Date(),
): OperatorProfile => {
  const next: OperatorProfile = { ...parseOperatorProfile(current), updatedAt: now.toISOString() };
  if (FILED_FIGURES.has(key)) delete next.filing;
  if (value === undefined) {
    delete next[key];
  } else {
    next[key] = value;
    // One runway: a cash figure and a typed runway would disagree about the same company.
    if (key === "cashUsd") delete next.runwayMonths;
    if (key === "runwayMonths") delete next.cashUsd;
  }
  if (key === "cashUsd" || key === "runwayMonths") {
    if (value === undefined) delete next.cashAsOf;
    else next.cashAsOf = toCashDay(now);
  }
  return next;
};

/**
 * A company's filed figures as the ones a reader would type. Spend is what makes spend less revenue
 * come to the cash it consumed, capital spending included, so net burn is the filing's own however
 * revenue is tagged. Leaving capital spending out read Rivian as 25 months of runway, not 16.
 * Annual growth reads as the monthly rate that compounds to it.
 */
export const applyCompanyFiling = (
  current: unknown,
  filing: {
    ticker: string;
    name: string;
    cashUsd: number;
    debtUsd: number | null;
    longTermInvestmentsUsd: number;
    revenueTtmUsd: number;
    operatingCashFlowTtmUsd: number;
    capitalSpendingTtmUsd: number | null;
    revenueGrowth: number | null;
    periodEnd: string;
  },
  now: Date = new Date(),
): OperatorProfile => {
  const { runwayMonths: _typed, monthlyGrowthPct: _growth, ...rest } = parseOperatorProfile(current);
  const monthlyGrowthPct = filing.revenueGrowth !== null && filing.revenueGrowth > -1
    ? Math.round((Math.pow(1 + filing.revenueGrowth, 1 / 12) - 1) * 1000) / 10
    : undefined;
  return {
    ...rest,
    cashUsd: filing.cashUsd,
    ...(isCashDay(filing.periodEnd) ? { cashAsOf: filing.periodEnd } : {}),
    monthlyBurnUsd: Math.max(0, Math.round((filing.revenueTtmUsd - (filing.operatingCashFlowTtmUsd - (filing.capitalSpendingTtmUsd ?? 0))) / 12)),
    monthlyRevenueUsd: Math.round(filing.revenueTtmUsd / 12),
    ...(monthlyGrowthPct !== undefined ? { monthlyGrowthPct } : {}),
    filing: {
      ticker: filing.ticker,
      name: filing.name,
      periodEnd: filing.periodEnd,
      debtUsd: filing.debtUsd,
      longTermInvestmentsUsd: filing.longTermInvestmentsUsd,
    },
    updatedAt: now.toISOString(),
  };
};

/**
 * What the bank balance falls by each month: spend less revenue. Negative when
 * revenue covers spending. Undefined until spend is given.
 *
 * `monthlyBurnUsd` is total spend — the runway planner subtracts revenue from
 * it — and until 2026-10-01 the commitment test, the runway notes and the plan
 * stress test divided by it as if it were already net. With 12 months of
 * runway, $200k of spend and $150k of revenue, that put the runway left after a
 * $20k-a-month hire at 10.9 months when it was 8.6. Revenue left blank counts
 * as none: the cautious reading, and the one those three gave when spend was
 * all they had.
 */
export const netMonthlyBurnUsd = (profile: OperatorProfile): number | undefined =>
  profile.monthlyBurnUsd === undefined ? undefined : profile.monthlyBurnUsd - (profile.monthlyRevenueUsd ?? 0);

export type ProfileRunway =
  /** Worked out: cash divided by net burn. */
  | { basis: "cash"; months: number; cashUsd: number; netBurnUsd: number; debtLimitsRunway?: true }
  /** Typed in as a number of months. */
  | { basis: "entered"; months: number; debtLimitsRunway?: never }
  /**
   * Revenue covers spending, so cash is not running down and there is no runway
   * to count. `cashUsd` is absent when the runway was typed rather than worked out.
   *
   * Covered is not the same as safe, and the two figures below say how far it
   * goes (`runwayBandForProfileRunway` reads them). `cushionMonths` is how long
   * the balance and a year of surplus would carry today's spending, absent when
   * spending is zero: counting the balance alone called Microsoft thin, with five
   * months of spending banked and $16B a month coming in above it.
   * `coveredForMonths` is when falling revenue meets spending, at the reader's
   * own rate, and is absent unless revenue is falling.
   */
  | { basis: "cash-flow-positive"; cashUsd?: number; surplusUsd: number; cushionMonths?: number; coveredForMonths?: number; debtLimitsRunway?: true };

const MONTHS_THE_OPEN_BAND_CLAIMS = 24;

/** Months until revenue falling at `growthPct` a month meets spending. Undefined unless it is falling toward it. */
const monthsUntilSpendOvertakesRevenue = ({ monthlyBurnUsd, monthlyRevenueUsd, monthlyGrowthPct }: OperatorProfile): number | undefined => {
  if (monthlyGrowthPct === undefined || monthlyGrowthPct >= 0) return undefined;
  if (!monthlyBurnUsd || !monthlyRevenueUsd) return undefined;
  if (monthlyGrowthPct <= -100) return 0;
  return Math.log(monthlyBurnUsd / monthlyRevenueUsd) / Math.log(1 + monthlyGrowthPct / 100);
};

/**
 * The runway every surface reads: worked out from cash and net burn when cash
 * is given, else the figure typed in, else nothing. A cash figure without spend
 * is not a runway yet, and never reads as one.
 *
 * Revenue at or above spend is cash-flow positive whichever way the runway was
 * given. Until 2026-10-01 only a cash figure was checked, so a typed 14 months
 * beside $100k of spend and $120k of revenue sized a full plan and dated a
 * cash-out month, while the same company with its cash entered was told there
 * was no runway to plan against.
 */
export const resolveProfileRunway = (profile: OperatorProfile): ProfileRunway | null => {
  const netBurn = netMonthlyBurnUsd(profile);
  const cash = profile.cashUsd !== undefined && profile.cashUsd > 0 ? profile.cashUsd : undefined;
  const typedMonths = profile.runwayMonths !== undefined && profile.runwayMonths > 0 ? profile.runwayMonths : undefined;
  /* Filings say what is owed, which a cash balance does not. There is no cushion to use if the debt
     is over what the company holds, or if the cash left after it would not last the 24 months the
     band with no ceiling claims: Rivian has $4.4B of debt against $5.5B of cash. Long-term securities
     count against debt, or Apple reads as owing more than it holds, but they never lengthen a runway. */
  const debtUsd = profile.filing?.debtUsd ?? 0;
  const held = (cash ?? 0) + (profile.filing?.longTermInvestmentsUsd ?? 0);
  const debtLimitsRunway = cash !== undefined && debtUsd > 0
    && (debtUsd > held || (netBurn !== undefined && netBurn > 0 && (held - debtUsd) / netBurn < MONTHS_THE_OPEN_BAND_CLAIMS));
  const debtFlag: { debtLimitsRunway?: true } = debtLimitsRunway ? { debtLimitsRunway: true } : {};
  if (netBurn !== undefined && netBurn <= 0 && (cash !== undefined || typedMonths !== undefined)) {
    const surplusUsd = Math.max(0, -netBurn);
    const cushionMonths = cash === undefined
      ? typedMonths
      : profile.monthlyBurnUsd ? (cash + surplusUsd * 12) / profile.monthlyBurnUsd : undefined;
    const coveredForMonths = monthsUntilSpendOvertakesRevenue(profile);
    return {
      basis: "cash-flow-positive",
      ...(cash !== undefined ? { cashUsd: cash } : {}),
      surplusUsd,
      ...(cushionMonths !== undefined ? { cushionMonths } : {}),
      ...(coveredForMonths !== undefined ? { coveredForMonths } : {}),
      ...debtFlag,
    };
  }
  if (cash !== undefined && netBurn !== undefined) {
    // Tenths of a month, and never zero: a balance under one tenth of a month is still a runway.
    const months = Math.max(0.1, Math.round((cash / netBurn) * 10) / 10);
    return { basis: "cash", months, cashUsd: cash, netBurnUsd: netBurn, ...debtFlag };
  }
  if (typedMonths !== undefined) {
    return { basis: "entered", months: typedMonths };
  }
  return null;
};

/** The runway in months, when there is one to count. */
export const resolveProfileRunwayMonths = (profile: OperatorProfile): number | undefined => {
  const runway = resolveProfileRunway(profile);
  return runway && runway.basis !== "cash-flow-positive" ? runway.months : undefined;
};

const NUMBER_PATTERN = /-?\d+(?:\.\d+)?/;

/**
 * Reads a plain number out of a field where the label already names the unit
 * ("Runway (months)", "growth (%)"). Tolerates the unit being typed again —
 * "14 months", "12%" — and returns null for anything without a number in it.
 */
export const parsePlainNumberInput = (raw: string): number | null => {
  const text = (raw ?? "").replace(/,/g, "").trim();
  if (!text) return null;
  const match = NUMBER_PATTERN.exec(text);
  if (!match) return null;
  const parsed = Number.parseFloat(match[0]);
  return Number.isFinite(parsed) ? parsed : null;
};

const compactUsd = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/** The text a stored value shows in its field; money shows grouped digits, everything else as typed. */
export const formatOperatorProfileValue = (key: OperatorProfileNumberKey, value: number | undefined): string => {
  if (value === undefined) return "";
  if (key === "cashUsd" || key === "monthlyBurnUsd" || key === "monthlyRevenueUsd" || key === "engineerWeekCostUsd") {
    return compactUsd.format(value);
  }
  return String(value);
};

/**
 * What a field shows when it loses focus, if its text is not a new figure to
 * check: the value it is showing, or null when the text must be validated.
 *
 * Two cases a validator gets wrong. A box can show a value the profile works
 * out rather than stores — a runway from cash — so emptying it clears no stored
 * figure and the plan stays sized on that runway: the box shows it again rather
 * than reading blank. And such a value can sit outside what a person may type
 * (cash $5M at $10k of net burn is 500 months, over the 240 limit), so the box
 * showing it is not an error.
 */
export const profileFieldTextOnBlur = (
  key: OperatorProfileNumberKey,
  draft: string,
  value: number | undefined,
): string | null => {
  const shown = formatOperatorProfileValue(key, value);
  if (draft.trim() === "" || draft === shown) return shown;
  return null;
};
