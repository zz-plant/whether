/**
 * The auditable record of what this product has called.
 *
 * Published constants and a derivable score prove the number is *derived*. They
 * do not prove the call is *worth following* — which is the actual objection this
 * category attracts ("macro horoscope for founders"). What answers that is the
 * record: how far back the call goes, how often it moved, and how long the
 * current one has stood.
 *
 * Deliberately not a claim about accuracy. Nothing here says the call was right,
 * because the engine does not forecast and cannot be scored that way. It claims
 * consistency and auditability, which are the two things the engine does deliver
 * and which a static competitor cannot copy.
 */
import type { TimeMachineRegimeEntry } from "../../timeMachine/timeMachineCache";
import { getRegimePublicLabel } from "../../regimePresentation";
import { buildBoldnessScore } from "../homeBrief/weeklyLeadershipBrief";
import { sharedDecisionLines } from "../decisions/boundedDecisionRules";
import { RISK_APPETITE_REGIME_THRESHOLD, TIGHTNESS_REGIME_THRESHOLD } from "../../regimeEngineCore";

export type TrackRecordRow = {
  recordDate: string;
  regime: TimeMachineRegimeEntry["regime"];
  regimeLabel: string;
  boldness: number;
  /** Change in boldness from the preceding month. Null for the oldest row. */
  boldnessDelta: number | null;
  /** True when this month's regime differs from the month before it. */
  changed: boolean;
};

export type TrackRecord = {
  /** Months of continuous record. */
  monthsCovered: number;
  firstRecordDate: string;
  latestRecordDate: string;
  /** Consecutive months the current regime has held, including the latest. */
  currentHoldMonths: number;
  /** Record date the current regime began. Independent of `rows`, which is capped. */
  currentHoldStartDate: string;
  /** Regime changes across the covered window. */
  regimeChanges: number;
  /**
   * Months in which a pause or resume condition started or stopped holding,
   * against the month before. These lines move a rule, so this is how often the
   * record gave an area's guidance a reason to change, which happens more often
   * than the conditions change and far less often than once a week.
   */
  lineCrossingMonths: number;
  currentRegime: TimeMachineRegimeEntry["regime"];
  currentRegimeLabel: string;
  /** Newest first, capped by `rowLimit`. */
  rows: TrackRecordRow[];
  /**
   * Every month, newest first, uncapped. `rows` is what the surface leads with;
   * this is what lets it offer the rest. Without it the page advertised
   * "175 months on record" directly above a table of twelve, with no way to ask
   * for the other 163 — the audit claim stopped at the fold.
   */
  allRows: TrackRecordRow[];
};

/**
 * The record's counts, from one place (2026-10-09).
 *
 * /history printed "7 changes" for the whole record and "5 in 60 mo" beside it under
 * the same label; /calibration said "Six changes in conditions in fourteen years",
 * written at the August close and stale once September's change landed; /about
 * said "7 times in 177 months" and /calibration "176 month-end readings". Every page
 * that counts the record reads this, and prints the window beside the number.
 *
 * `comparisons` is `readings - 1`: a month counts as held or changed only against
 * the month after it, so the newest reading has nothing to compare against yet.
 * That is the 176 beside the 177.
 */
type RecordCounts = {
  firstRecordDate: string;
  latestRecordDate: string;
  /** Month-end readings in the window. */
  readings: number;
  /** Readings with a following month in the window. */
  comparisons: number;
  /** Months whose conditions differ from the month before. */
  changes: number;
};

/**
 * Counts for the whole series, or for its last `lastMonths` readings. Null when the
 * window holds no reading.
 */
export const countRecord = (
  series: readonly { recordDate: string; regime: string }[],
  lastMonths?: number,
): RecordCounts | null => {
  const ordered = [...series].sort((a, b) => a.recordDate.localeCompare(b.recordDate));
  const window = lastMonths === undefined ? ordered : ordered.slice(-lastMonths);
  const first = window[0];
  const latest = window[window.length - 1];
  if (!first || !latest) return null;
  return {
    firstRecordDate: first.recordDate,
    latestRecordDate: latest.recordDate,
    readings: window.length,
    comparisons: window.length - 1,
    changes: window.filter((entry, index) => index > 0 && entry.regime !== window[index - 1]?.regime).length,
  };
};

/**
 * Below this the window is too short for "held for N months" to mean anything,
 * so the surface renders nothing rather than a stat that overstates the record.
 */
export const TRACK_RECORD_MIN_MONTHS = 6;

const DEFAULT_ROW_LIMIT = 12;

const DECISION_LINES = sharedDecisionLines({
  tightnessRegime: TIGHTNESS_REGIME_THRESHOLD,
  riskAppetiteRegime: RISK_APPETITE_REGIME_THRESHOLD,
});

/** Which of the four shared pause and resume conditions a month-end reading meets. */
const conditionsHeld = ({ tightness, riskAppetite }: TimeMachineRegimeEntry) => [
  tightness > DECISION_LINES.tightnessPause,
  tightness < DECISION_LINES.tightnessResume,
  riskAppetite < DECISION_LINES.riskPause,
  riskAppetite > DECISION_LINES.riskResume,
];

export const buildTrackRecord = (
  series: TimeMachineRegimeEntry[],
  rowLimit = DEFAULT_ROW_LIMIT,
): TrackRecord | null => {
  if (series.length < TRACK_RECORD_MIN_MONTHS) {
    return null;
  }

  const ordered = [...series].sort((a, b) => a.recordDate.localeCompare(b.recordDate));
  const first = ordered[0];
  const latest = ordered[ordered.length - 1];
  if (first === undefined || latest === undefined) {
    return null;
  }

  const counts = countRecord(ordered);
  let lineCrossingMonths = 0;
  let currentHoldMonths = 1;
  let currentHoldStartIndex = ordered.length - 1;

  for (let i = 1; i < ordered.length; i += 1) {
    const previousEntry = ordered[i - 1];
    const currentEntry = ordered[i];
    if (previousEntry === undefined || currentEntry === undefined) continue;
    const before = conditionsHeld(previousEntry);
    if (conditionsHeld(currentEntry).some((held, index) => held !== before[index])) {
      lineCrossingMonths += 1;
    }
  }

  for (let i = ordered.length - 1; i > 0; i -= 1) {
    const currentEntry = ordered[i];
    const previousEntry = ordered[i - 1];
    if (currentEntry === undefined || previousEntry === undefined || currentEntry.regime !== previousEntry.regime) {
      break;
    }
    currentHoldMonths += 1;
    currentHoldStartIndex = i - 1;
  }

  const rows: TrackRecordRow[] = ordered.map((entry, index) => {
    const previous = index > 0 ? ordered[index - 1] : null;
    const boldness = buildBoldnessScore(entry.tightness, entry.riskAppetite);

    return {
      recordDate: entry.recordDate,
      regime: entry.regime,
      regimeLabel: getRegimePublicLabel(entry.regime),
      boldness,
      boldnessDelta: previous
        ? boldness - buildBoldnessScore(previous.tightness, previous.riskAppetite)
        : null,
      changed: previous ? entry.regime !== previous.regime : false,
    };
  });

  const holdStart = ordered[currentHoldStartIndex];
  if (holdStart === undefined) {
    return null;
  }

  return {
    monthsCovered: counts?.readings ?? ordered.length,
    firstRecordDate: first.recordDate,
    latestRecordDate: latest.recordDate,
    currentHoldMonths,
    currentHoldStartDate: holdStart.recordDate,
    regimeChanges: counts?.changes ?? 0,
    lineCrossingMonths,
    currentRegime: latest.regime,
    currentRegimeLabel: getRegimePublicLabel(latest.regime),
    rows: rows.slice(-rowLimit).reverse(),
    allRows: [...rows].reverse(),
  };
};
