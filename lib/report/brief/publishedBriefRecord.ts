/**
 * Turns the current week's live brief into the record `data/published_briefs.json` carries.
 *
 * Two writers share this: `scripts/freezeWeeklyBrief.ts`, which appends to the file on a
 * workstation or in a routine, and `worker/workflows/weeklyBriefFreeze.ts`, which does the
 * same from inside Cloudflare behind a pull request. They used to be one script, which
 * meant the Workflow would have had to re-derive the record shape and drift from it.
 *
 * Readiness is judged by `assessPublishReadiness` before a record is built at all: the
 * archive is append-only and citable, so a week frozen from fallback data is a permanent
 * wrong record (lib/report/brief/briefPublishGuard.ts has the 2026-08-29 history).
 */
import { formatDateUTC } from "../../formatters";
import { formatIsoWeekSlug, getIsoWeekInfo, isoWeekMonday, type IsoWeek } from "../../isoWeek";
import { previousScoresFromDynamics } from "../../export/scoreReference";
import { ENGINE_VERSION, evaluateRegime } from "../../regimeEngine";
import { assessPublishReadiness } from "./briefPublishGuard";
import { buildStoredInputs, observedBaseRate, rescoreStoredInputs } from "../changes/comparisonReading";
import type { PublishedBrief } from "./publishedBriefs";
import { FRED_SOURCE_LABEL } from "../data/provenanceStatus";
import { loadWeeklyBriefSnapshot, type WeeklyBriefSnapshot, type WeeklyBriefSnapshotResult } from "./weeklyBriefSnapshot";

/**
 * The two scores' moves, and the reading they are measured against.
 *
 * The comparison behind the week's dynamics was the previous month-end snapshot
 * until 2026-10-07, and the record used to keep the moves without the date: w38,
 * w39 and w40 all stored a move from Aug 31's 63/56, and the page printed each
 * as "vs prior week". It is last week's published brief now, with the month-end
 * as the fallback (`lib/report/changes/comparisonReading.ts`); either way a move is
 * stored only with the reading it is against, so a record with no named
 * comparison stores none rather than one nobody can date. The earlier scores
 * come from `previousScoresFromDynamics`, the derivation every paste and page
 * shares, so a signal that moved under the reporting floor is a zero move rather
 * than a missing one.
 *
 * The short-term rate and the recession warning gauge are stored as published,
 * so next week's brief can compare its own with them. Records frozen before
 * these were stored carry the two scores alone, and a week compared with one of
 * them prints no move for either rate. So is the engine that scored them: next
 * week compares with these scores as stored only if the same engine scores it,
 * and otherwise with the record's inputs scored again (`storedInputs`).
 *
 * The engine is stamped only when this engine reproduces the scores from the
 * record's own inputs (`inputsReproduced`). It was stamped on every record, but
 * the scores can come from an operating snapshot a previous deploy stored, and a
 * record naming this engine beside an earlier engine's scores would be compared
 * as stored next week: a move made by the scoring change, printed as the
 * market's. Unstamped and without inputs, next week passes it over for the
 * month-end, as it does every record frozen before the engine was stored.
 */
const scoresWithComparison = (
  reportData: WeeklyBriefSnapshotResult["reportData"],
  inputsReproduced: boolean,
): NonNullable<PublishedBrief["scores"]> => {
  const { scores } = reportData.assessment;
  const current = { tightness: scores.tightness, riskAppetite: scores.riskAppetite };
  const rates = {
    baseRate: observedBaseRate(scores),
    curveSlope: scores.curveSlope,
    ...(inputsReproduced ? { engineVersion: ENGINE_VERSION } : {}),
  };
  const previous = previousScoresFromDynamics(reportData.reportDynamics, current);
  const comparedWith = previous?.comparedWith;
  if (!previous || !comparedWith) return { ...current, tightnessDelta: null, riskAppetiteDelta: null, ...rates };
  const move = (metric: keyof typeof current) => Math.round((current[metric] - previous[metric]) * 10) / 10;
  return {
    ...current,
    tightnessDelta: move("tightness"),
    riskAppetiteDelta: move("riskAppetite"),
    comparedWith: { recordDate: comparedWith.recordDate, label: comparedWith.label },
    ...rates,
  };
};

/**
 * What the engine scored this week from, so that after a scoring change next
 * week can score it again rather than drop to the month-end
 * (`rescoreStoredInputs`, lib/report/changes/comparisonReading.ts). Before 2026-10-07 a
 * record stored its scores and the engine that produced them, and nothing else,
 * so every `ENGINE_VERSION` bump left no brief to compare with for a week or two.
 *
 * Stored only when re-scoring them now, through the same path next week will
 * take, reproduces the week's scores exactly. A record is append-only and
 * citable, and inputs that did not produce its scores would print a move that
 * no market made, so on a mismatch the record keeps none and a later engine
 * passes it over, as it does every record frozen before inputs were stored. The
 * conditions are not compared: the published ones went through the machine's
 * confirmation gate, which the re-score does not (the comparison's note on
 * `rescoreStoredInputs` says why).
 */
const storedInputs = (reportData: WeeklyBriefSnapshotResult["reportData"], recordDate: string) => {
  const { assessment } = reportData;
  const inputs = buildStoredInputs(reportData.treasury, reportData.macroSeries);
  const { scores } = rescoreStoredInputs(evaluateRegime, assessment.thresholds)(inputs, recordDate);
  const reproduced =
    scores.tightness === assessment.scores.tightness &&
    scores.riskAppetite === assessment.scores.riskAppetite &&
    scores.baseRate === observedBaseRate(assessment.scores) &&
    scores.curveSlope === assessment.scores.curveSlope;
  return reproduced ? inputs : null;
};

type PublishedBriefRecordInput = {
  reportData: WeeklyBriefSnapshotResult["reportData"];
  snapshot: WeeklyBriefSnapshot;
  recordDate: string;
  isoWeek: IsoWeek;
  /** A record already frozen for this week; its `publishedAt` and `correction` are kept. */
  existing?: PublishedBrief;
  /** The moment of the freeze: when this week's permalink starts to exist. */
  now?: Date;
};

export const buildPublishedBriefRecord = ({
  reportData,
  snapshot,
  recordDate,
  isoWeek,
  existing,
  now = new Date(),
}: PublishedBriefRecordInput): PublishedBrief => {
  const { homeBriefModel } = snapshot;
  const inputs = storedInputs(reportData, recordDate);
  return {
    slug: formatIsoWeekSlug(isoWeek),
    year: isoWeek.year,
    week: isoWeek.week,
    /* The freeze, not the record date. It was the record date, and the freeze runs days after
       it, so each week arrived already older than the two days a news sitemap may list. */
    publishedAt: existing?.publishedAt ?? now.toISOString(),
    recordDate,
    recordDateLabel: reportData.recordDateLabel,
    headline: `${homeBriefModel.postureWithStageLabel} — week of ${formatDateUTC(isoWeekMonday(isoWeek).toISOString().slice(0, 10))}`,
    /* The week's call as the contract states it, the sentence every paste and
       the Monday sends printed that week. It was the home model's own stance
       line, which on a week the conditions changed came from another branch of
       the stance rule than the stored call: "Ship fixes and releases that pay
       back quickly; hold anything you could not reverse." frozen beside pastes
       that said "Favour releases that pay back quickly and can be rolled back." */
    summary: snapshot.weeklyCall.currentCall,
    postureLabel: homeBriefModel.postureWithStageLabel,
    regime: reportData.assessment.regime,
    confidenceLabel: homeBriefModel.confidenceLabel,
    /* No `??` here. The summary is always a string, so the fallback that used
       to sit on this line — "No material change from the prior week." — could
       only ever have written a claim about a comparison into an append-only,
       citable record without one having been made. The summary itself now says
       when nothing was compared. */
    whatChanged: homeBriefModel.weeklyMovement.summary,
    actionNow: reportData.actionNowShort,
    guardrailThreshold: reportData.guardrailThreshold ?? homeBriefModel.guardrailThreshold ?? homeBriefModel.guardrail,
    flipThreshold: reportData.flipThreshold,
    decisions: homeBriefModel.decisionRules.map((rule) => ({
      area: rule.area,
      call: rule.recommendation,
      doNow: rule.doNow[0] ?? "",
      pauseTrigger: rule.pauseTrigger,
      resumeTrigger: rule.resumeTrigger,
      pause: rule.pause.conditions,
      resume: rule.resume.conditions,
      pauseQualifier: rule.pause.qualifier,
      resumeQualifier: rule.resume.qualifier,
    })),
    /*
     * The moves come from `reportDynamics`. They used to read `diagnostics`,
     * whose two fields carry a distance from the regime threshold — so a week
     * that moved nothing at all would have been published, permanently, as
     * having moved by however far the score sat above the line. A comment here
     * then called the `reportDynamics` move "the week-over-week move", which it
     * was not until 2026-10-07: it was the move since the previous month-end.
     * It is the move since last week's brief where the archive has one, and it
     * carries that reading's date either way (`scoresWithComparison`).
     */
    scores: scoresWithComparison(reportData, inputs !== null),
    ...(inputs ? { inputs } : {}),
    evidence: reportData.reportEvidenceItems.map((item) => ({
      title: item.title,
      detail: item.immediateImplication,
      sourceUrl: reportData.treasury.source,
    })),
    /* The source, not the status. This stored `treasuryProvenance.statusLabel`, so
       every record froze "Canonical snapshot (high confidence)" as its source, a
       confidence it never computed (`publishedBriefDisplay` still translates those).
       The status now reads "Latest recorded reading", which a record would keep
       saying long after it stopped being true. */
    sourceLabel: reportData.treasuryProvenance?.sourceLabel ?? FRED_SOURCE_LABEL,
    sourceUrl: reportData.treasury.source,
    freshnessLabel: reportData.fetchedAtLabel,
    correction: existing?.correction ?? null,
  };
};

type AssembleCurrentWeekBriefResult =
  | { ok: true; record: PublishedBrief; slug: string; recordDate: string }
  | { ok: false; reason: string; recordDate: string | null };

type AssembleCurrentWeekBriefOptions = {
  now?: Date;
  /** Names the caller in the report path's context, as the script and the Workflow do. */
  route?: string;
  /** Injectable for tests; defaults to the live report path. */
  load?: () => Promise<Pick<WeeklyBriefSnapshotResult, "reportData" | "degraded" | "snapshot">>;
  /** Looks up a record already frozen under the slug, so a re-freeze keeps its stamps. */
  findExisting?: (slug: string) => PublishedBrief | undefined;
};

/**
 * Loads the live brief, refuses it unless it is publishable, and builds this week's record.
 * The refusal carries the guard's reason so both writers can print it and stop.
 *
 * The week is the one it is published in, not the one its reading is from. Monday's reading is
 * four to six days old, so until 2026-12-29 Monday's run always filed its brief under the week
 * that had just ended. On Dec 28 that week already had Thursday's brief, so the run published
 * nothing and reported success, and agents were told the week's brief was overdue. The routine
 * published on Thursdays, when the reading and the day fall in one week, so every record before
 * then carries the same slug under either rule except w51, frozen on a Sunday evening in Chicago.
 */
export const assembleCurrentWeekBrief = async ({
  now = new Date(),
  route = "brief:freeze",
  load = () => loadWeeklyBriefSnapshot(undefined, { route }),
  findExisting,
}: AssembleCurrentWeekBriefOptions = {}): Promise<AssembleCurrentWeekBriefResult> => {
  const { reportData, degraded, snapshot } = await load();
  const recordDate = reportData.treasury.record_date ?? reportData.treasury.fetched_at;

  const readiness = assessPublishReadiness({
    degraded,
    isFallback: snapshot.isFallback,
    isLive: reportData.treasury.isLive,
    fallbackReason: reportData.treasury.fallback_reason,
    macroSeries: reportData.macroSeries,
    recordDate,
    now,
  });

  if (!readiness.ok) {
    return { ok: false, reason: readiness.reason, recordDate: recordDate ?? null };
  }

  const isoWeek = getIsoWeekInfo(now);
  const slug = formatIsoWeekSlug(isoWeek);
  const record = buildPublishedBriefRecord({
    reportData,
    snapshot,
    recordDate,
    isoWeek,
    existing: findExisting?.(slug),
    now,
  });

  return { ok: true, record, slug, recordDate };
};
