/**
 * A runway plan you can send someone.
 *
 * The planner's figures live in the operator profile, which is local storage,
 * so a plan existed only in the browser that typed it. That is the wrong home
 * for the one output on this page whose whole point is to be taken to a board
 * meeting — the panel already builds a memo and offers to copy it, and the
 * memo's figures were unreachable from the link beside it.
 *
 * The scenario studio next to it has had `?rate=` and `?slope=` since it was
 * written, and `/history/compare` takes its two months from the URL. This is
 * the tool that was left out.
 *
 * Precedence is stated once, in render, rather than resolved by whichever
 * effect runs last — the rule `thresholdsPanel` paid for: **a link with figures
 * is a whole plan, and the reader's saved figures are neither read into it nor
 * written from it.** Until 2026-12-22 the saved profile filled what a link left
 * out, so the sender's plan was sized at the reader's stage and growth, and an
 * edit, an example, a filing or Clear on it overwrote the reader's own figures.
 * A link with only a stage or a sector is no one's plan, and sits over them.
 *
 * The plan travels after the `#`, which a browser never sends (2026-12-22). Until
 * then every edit was written into the query with `router.replace`, so each figure
 * typed reached the server, and its request logs, while `/privacy` said the
 * operator profile is never sent. Now typing leaves the address alone, a link
 * exists only when someone copies one, and an edit to an opened link rewrites
 * its fragment in place. Links copied before that date still open: their figures
 * are moved behind the `#` on arrival, so no later request repeats them.
 */
import {
  EMPTY_OPERATOR_PROFILE,
  isCashDay,
  isPlannerSector,
  MAX_PAYBACK_PROJECTS,
  FILED_FIGURES,
  OPERATOR_PROFILE_LIMITS,
  PAYBACK_PROJECT_NUMBER_KEYS,
  parsePaybackProjects,
  toCashDay,
  type OperatorProfile,
  type OperatorProfileNumberKey,
  type PaybackProjectEntry,
} from "../../../lib/operatorProfile";

import { DEFAULT_OPERATOR_STAGE, isOperatorStage, type OperatorStage } from "../../../lib/report/company/operatorStage";
import { isRunwayBand } from "../../../lib/report/company/operatorRunway";

/** Short names, because this ends up in something a person pastes into Slack. */
const NUMBER_PARAMS: Record<OperatorProfileNumberKey, string> = {
  cashUsd: "cash",
  runwayMonths: "runway",
  monthlyBurnUsd: "burn",
  monthlyRevenueUsd: "revenue",
  monthlyGrowthPct: "growth",
  grossMarginPct: "margin",
  raiseAtRunwayMonths: "raiseAt",
  raiseCloseMonths: "closeIn",
  hiringPauseAtRunwayMonths: "hirePauseAt",
  engineerWeekCostUsd: "engWeek",
};

/* Iterated instead of `Object.keys`, which widens to string and then needs a
   cast back on every use — the kind of assertion `review:hotspot-preflight`
   exists to keep out of a parser reading a URL someone else wrote. */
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

/* `isPlannerSector` and `isOperatorStage` are the guards the select controls
   already use, so a link cannot accept a value the dropdown beside it would
   refuse — which is the way a URL becomes the one path around a validator. */

const SECTOR_PARAM = "sector";
const STAGE_PARAM = "stage";

/** The day the link's cash was true, so whoever opens it later reads the dates the sender read. */
const CASH_DAY_PARAM = "asOf";

/*
 * One `project` per row of the planner's project list, in its order:
 * `weeks_engineers_hours_hourly_other_name`, a blank between underscores for
 * a figure not given. An underscore because a URL leaves it as typed, where a
 * tilde comes out as `%7E` in the link people paste. Figures first and the name
 * last, so a name with an underscore in it costs nothing. An empty row is written too: it is one the reader just
 * added, and a link that dropped it would take it off their screen, since the
 * link wins over the stored list where it speaks.
 */
const PROJECT_PARAM = "project";

/** Marks a fragment as a plan, so an anchor (`#saas-multiples`) is never read as one. */
const PLAN_FRAGMENT_KEY = "plan";
const PROJECT_SEPARATOR = "_";

/*
 * The whole value is the number, or it is not one. `parseFloat` read the digits
 * off the front and dropped the rest, so a hand-edited `?cash=2.1M` was $2.10 of
 * cash and `?runway=14months` passed as 14. A link the app builds is a plain
 * `String(value)`, which this always reads back; money also takes the k/M/B
 * shorthand the money boxes accept, since that is how a person edits one.
 */
const PLAIN_NUMBER = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i;
const SUFFIXED_MONEY = /^(\d+(?:\.\d+)?)([kmb])$/i;
const MONEY_KEYS: ReadonlySet<OperatorProfileNumberKey> = new Set([
  "cashUsd",
  "monthlyBurnUsd",
  "monthlyRevenueUsd",
  "engineerWeekCostUsd",
]);
const MONEY_SUFFIXES: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };

const readLinkNumber = (key: OperatorProfileNumberKey, raw: string): number | null => {
  const text = raw.trim();
  if (PLAIN_NUMBER.test(text)) return Number(text);
  const suffixed = MONEY_KEYS.has(key) ? SUFFIXED_MONEY.exec(text) : null;
  const multiplier = suffixed?.[2] ? MONEY_SUFFIXES[suffixed[2].toLowerCase()] : undefined;
  return suffixed?.[1] && multiplier !== undefined ? Number(suffixed[1]) * multiplier : null;
};

/* Each figure is checked against the project limits by `parsePaybackProjects`,
   the same parse a stored row goes through. */
const readLinkProject = (raw: string): Record<string, unknown> => {
  const parts = raw.split(PROJECT_SEPARATOR);
  const project: Record<string, unknown> = { name: parts.slice(PAYBACK_PROJECT_NUMBER_KEYS.length).join(PROJECT_SEPARATOR) };
  PAYBACK_PROJECT_NUMBER_KEYS.forEach((key, index) => {
    const text = (parts[index] ?? "").trim();
    if (PLAIN_NUMBER.test(text)) project[key] = Number(text);
  });
  return project;
};

const writeLinkProject = (project: PaybackProjectEntry): string =>
  [
    ...PAYBACK_PROJECT_NUMBER_KEYS.map((key) => {
      const value = project[key];
      return typeof value === "number" && Number.isFinite(value) ? String(value) : "";
    }),
    project.name ?? "",
  ].join(PROJECT_SEPARATOR);

type SharedRunwayPlan = {
  profile: Partial<OperatorProfile>;
  stage: OperatorStage | null;
};

/**
 * What a link asks for, dropping anything it cannot mean.
 *
 * A figure outside the profile's own limits is a typo or a units mix-up, and
 * `lib/operatorProfile` already refuses to store one — a link must not be a way
 * around that, or a pasted URL becomes the one path by which a nonsense burn
 * rate reaches a board memo.
 */
export const readSharedRunwayPlan = (params: URLSearchParams | null): SharedRunwayPlan => {
  const profile: Partial<OperatorProfile> = {};
  if (!params) return { profile, stage: null };

  for (const numberKey of NUMBER_KEYS) {
    const raw = params.get(NUMBER_PARAMS[numberKey]);
    if (raw === null) continue;

    const parsed = readLinkNumber(numberKey, raw);
    if (parsed === null || !Number.isFinite(parsed)) continue;
    const limits = OPERATOR_PROFILE_LIMITS[numberKey];
    if (parsed < limits.min || parsed > limits.max) continue;
    profile[numberKey] = parsed;
  }

  const sector = params.get(SECTOR_PARAM);
  if (sector && isPlannerSector(sector)) profile.sector = sector;

  const cashAsOf = params.get(CASH_DAY_PARAM);
  if (isCashDay(cashAsOf) && (profile.cashUsd !== undefined || profile.runwayMonths !== undefined)) profile.cashAsOf = cashAsOf;

  const projects = params.getAll(PROJECT_PARAM);
  if (projects.length > 0) profile.paybackProjects = parsePaybackProjects(projects.slice(0, MAX_PAYBACK_PROJECTS).map(readLinkProject));

  const stage = params.get(STAGE_PARAM);
  return { profile, stage: stage && isOperatorStage(stage) ? stage : null };
};

/**
 * The query string for a plan as it currently stands.
 *
 * Omits anything not entered, so a half-filled planner produces a short link
 * rather than one asserting zeros nobody typed — the same reason the panel
 * refuses to size a plan until the three required figures are there.
 */
export const buildSharedRunwayPlanQuery = (profile: OperatorProfile, stage: OperatorStage | null): string => {
  const params = new URLSearchParams();

  for (const numberKey of NUMBER_KEYS) {
    const value = profile[numberKey];
    if (typeof value === "number" && Number.isFinite(value)) {
      params.set(NUMBER_PARAMS[numberKey], String(value));
    }
  }

  if (profile.cashAsOf && (profile.cashUsd !== undefined || profile.runwayMonths !== undefined)) params.set(CASH_DAY_PARAM, profile.cashAsOf);
  if (profile.sector) params.set(SECTOR_PARAM, profile.sector);
  for (const project of profile.paybackProjects ?? []) params.append(PROJECT_PARAM, writeLinkProject(project));
  if (stage && stage !== DEFAULT_OPERATOR_STAGE) params.set(STAGE_PARAM, stage);

  return params.toString();
};

/**
 * The plan a copied link carries. `countedFrom` is the day the sender's page counts its dates from
 * (`profileCashAsOf`). Figures saved before 2026-12-24 have no day of their own, and a link copied
 * from them left it out, so it counted from whichever day it was opened.
 */
export const buildCopiedRunwayPlanQuery = (profile: OperatorProfile, stage: OperatorStage | null, countedFrom: Date): string =>
  buildSharedRunwayPlanQuery({ ...profile, cashAsOf: toCashDay(countedFrom) }, stage);

/** Whether two plans are the same company's, whichever day each one's cash is from. */
export const isSamePlan = (
  a: { profile: OperatorProfile; stage: OperatorStage | null },
  b: { profile: OperatorProfile; stage: OperatorStage | null },
): boolean => {
  const [left, right] = [a, b].map(({ profile, stage }) => buildSharedRunwayPlanQuery({ ...profile, cashAsOf: undefined }, stage));
  return left === right;
};

/** Whether a link holds a plan, not only the stage or sector to read one at. */
export const linkHoldsFigures = (shared: Partial<OperatorProfile>): boolean =>
  NUMBER_KEYS.some((key) => shared[key] !== undefined) || shared.paybackProjects !== undefined;

/**
 * What the planner shows for a link: its plan alone where it holds one, else its
 * sector over the stored profile. A sender's runway beside the reader's own spend
 * would size one company on another's figures, under the sender's name.
 */
export const resolveSharedRunwayProfile = (
  stored: OperatorProfile,
  shared: Partial<OperatorProfile>,
): OperatorProfile => {
  const merged: OperatorProfile = linkHoldsFigures(shared)
    ? { ...EMPTY_OPERATOR_PROFILE, ...shared, filing: stored.filing }
    : { ...stored, ...shared };
  /* A filing vouches for the figures it filled and no others: a link's figures would otherwise
     read as that company's, with its debt warning beside them. The reader's own link, written
     when the filing filled the plan, carries the same figures and keeps the name. */
  const stillFiled = [...FILED_FIGURES].every((figure) => merged[figure] === stored[figure]);
  if (stillFiled) return merged;
  const { filing: _filing, ...withoutFiling } = merged;
  return withoutFiling;
};

/** The plan a fragment holds, or null for an anchor or no fragment. Takes it with or without its `#`. */
export const readPlanFragment = (hash: string): URLSearchParams | null => {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  if (!params.has(PLAN_FRAGMENT_KEY)) return null;
  params.delete(PLAN_FRAGMENT_KEY);
  return params;
};

/** An opened plan with every figure cleared: still a link's, so the reader's own figures don't fill it. */
export const EMPTIED_PLAN_FRAGMENT = `#${PLAN_FRAGMENT_KEY}`;

/** The fragment that carries a plan, `#` included, or nothing for a plan with nothing in it. */
export const planFragment = (planQuery: string): string => (planQuery ? `#${PLAN_FRAGMENT_KEY}&${planQuery}` : "");

const PLAN_PARAMS: ReadonlySet<string> = new Set([...Object.values(NUMBER_PARAMS), SECTOR_PARAM, STAGE_PARAM, PROJECT_PARAM, CASH_DAY_PARAM]);

/**
 * An address's query as the plan in it and everything else. `?runway=` is two
 * things: a plan's months, or the band (`?runway=tight`) that the embed and the
 * exports link with and the server reads, which is no one's figure and stays.
 */
export const splitPlanFromQuery = (query: string): { plan: string; rest: string } => {
  const plan = new URLSearchParams();
  const rest = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(query)) {
    const isBand = key === NUMBER_PARAMS.runwayMonths && isRunwayBand(value);
    (PLAN_PARAMS.has(key) && !isBand ? plan : rest).append(key, value);
  }
  return { plan: plan.toString(), rest: rest.toString() };
};

/** The plan a link opened, beside the address it was last read against. An empty plan is no link's. */
export type OpenedPlan = {
  hash: string;
  query: string;
  plan: string;
  /** The plan as edited here: what its link can't hold (a filing's name, every figure cleared) stays on screen. */
  edited?: { profile: OperatorProfile; stage: OperatorStage | null; /** Opened by an example button. */ example?: true };
};

/**
 * The opened plan after the address moves.
 *
 * The fragment is also where a section link goes, so reading the plan straight from it lost the
 * sender's figures on `#saas-multiples` and put the reader's own in their place. And the query an
 * older link came in can outlast the address, so reading that left the plan on screen after Clear
 * (both 2026-12-22, found on the live page). So a plan in the address is taken up, a section link
 * keeps the one open, and a fragment that goes away takes its plan with it.
 */
export const followOpenedPlan = (opened: OpenedPlan | null, address: { hash: string; query: string }): OpenedPlan => {
  const moved = opened !== null && address.hash !== opened.hash;
  if (moved && !address.hash) return { ...address, plan: "" };
  const keep = opened?.plan ?? "";
  const inAddress = moved ? readPlanFragment(address.hash)?.toString() : splitPlanFromQuery(address.query).plan || undefined;
  const plan = inAddress ?? keep;
  return { ...address, plan, ...(plan === keep && opened?.edited ? { edited: opened.edited } : {}) };
};
