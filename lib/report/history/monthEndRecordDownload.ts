/**
 * The month-end record as a file: every month-end reading since January 2012, as CSV and JSON.
 *
 * /history's Dataset said it held "every month-end reading since January 2012" and named
 * `/api/cli/history` as its download, which answers the last 52 weeks (twelve rows) and no
 * scores. A writer who wanted the record to chart or cite had to scrape the page. These two
 * files are the record the page draws: the same series (`getTimeMachineRegimeSeries`), the
 * same room-to-move formula (`buildBoldnessScore`) and the same condition names, so a row and
 * the chart point for its month cannot disagree (2026-12-04).
 */
import { getRegimePublicLabel } from "../../regimePresentation";
import { publishedDataLicenseUrl } from "../../publisher";
import type { TimeMachineRegimeEntry } from "../../timeMachine/timeMachineCache";
import { MONTH_END_RECORD_CSV_PATH } from "./monthEndRecordPaths";
import { buildBoldnessScore } from "../homeBrief/weeklyLeadershipBrief";

type MonthEndRecordRow = {
  /** The month-end reading's record date, YYYY-MM-DD. */
  recordDate: string;
  /** The condition by the name readers see ("Freezing"). */
  conditions: string;
  /** The engine's key for it, as `/api/agent` and `/api/scores` print it. */
  regime: TimeMachineRegimeEntry["regime"];
  fundingPressure: number;
  fundingPressureUncapped: number;
  riskAppetite: number;
  roomToMove: number;
  /** True when the conditions differ from the month before. */
  changed: boolean;
};

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Oldest first, one row per month-end. */
export const buildMonthEndRecordRows = (series: readonly TimeMachineRegimeEntry[]): MonthEndRecordRow[] =>
  [...series]
    .sort((a, b) => a.recordDate.localeCompare(b.recordDate))
    .map((entry, index, ordered) => ({
      recordDate: entry.recordDate,
      conditions: getRegimePublicLabel(entry.regime),
      regime: entry.regime,
      fundingPressure: round1(entry.tightness),
      fundingPressureUncapped: round1(entry.tightnessPressure ?? entry.tightness),
      riskAppetite: round1(entry.riskAppetite),
      roomToMove: buildBoldnessScore(entry.tightness, entry.riskAppetite),
      changed: index > 0 && entry.regime !== ordered[index - 1]?.regime,
    }));

const CSV_COLUMNS = [
  ["record_date", "recordDate"],
  ["conditions", "conditions"],
  ["regime", "regime"],
  ["funding_pressure", "fundingPressure"],
  ["funding_pressure_uncapped", "fundingPressureUncapped"],
  ["risk_appetite", "riskAppetite"],
  ["room_to_move", "roomToMove"],
  ["conditions_changed", "changed"],
] as const satisfies readonly (readonly [string, keyof MonthEndRecordRow])[];

/** No field holds a comma, quote or newline today; quote one that ever does. */
const csvCell = (value: string | number | boolean) => {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const buildMonthEndRecordCsv = (rows: readonly MonthEndRecordRow[]) =>
  [
    CSV_COLUMNS.map(([header]) => header).join(","),
    ...rows.map((row) => CSV_COLUMNS.map(([, key]) => csvCell(row[key])).join(",")),
  ].join("\n") + "\n";

export const buildMonthEndRecordJson = (rows: readonly MonthEndRecordRow[], siteUrl: string) => ({
  name: "Whether month-end record",
  description:
    "Every month-end reading since January 1990: funding pressure and risk appetite (0 to 100), the room to move they make, and the conditions they set. Scored from public US Treasury and market series with today's formula.",
  url: `${siteUrl}/history`,
  method: `${siteUrl}/about#method`,
  license: publishedDataLicenseUrl,
  attribution: `Whether (${siteUrl})`,
  csv: `${siteUrl}${MONTH_END_RECORD_CSV_PATH}`,
  from: rows.at(0)?.recordDate ?? null,
  to: rows.at(-1)?.recordDate ?? null,
  count: rows.length,
  rows,
});
