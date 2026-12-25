import { evaluateRegime } from "../../../lib/regimeEngine";
import {
  buildCanonicalMacroSeriesFromReadModel,
  buildCanonicalTreasuryFromReadModel,
} from "../../../lib/ingestion/materialized";
import { getDefaultIngestionStore } from "../../../lib/ingestion/store";
import type { MaterializedSignalReadModel } from "../../../lib/ingestion/types";
import { buildInputFreshness } from "../../../lib/report/data/inputFreshness";
import { buildDegradedSourceRows } from "../../../lib/report/data/sourceHealth";
import { buildWeekInputMoves } from "../../../lib/report/changes/weekInputMoves";
import { loadWeeklyBriefSnapshot } from "../../../lib/report/brief/weeklyBriefSnapshot";
import type { ReportShellModel } from "../../components/reportShell";

export const INPUTS_PAGE_PATH = "/trust/inputs";
export const INPUTS_PAGE_TITLE = "Is every input current, and what moved this week?";

/**
 * `/trust/inputs`: every input's newest reading with a stale flag, and the week's moves
 * with what each did to the scores (2026-12-16).
 *
 * The brief's own reading is the operating snapshot, scored at the last refresh; this page
 * reads the materialized model the refresh writes every hour, so it is as new as the data
 * the site holds rather than as the last scoring. The model is read, never refreshed, from
 * here: a page view does not fetch an upstream. Where there is no model (a cold store, a
 * test run), it falls back to the inputs the brief scored, and the rows say so.
 */
const readMaterializedModel = async (): Promise<MaterializedSignalReadModel | null> => {
  try {
    return await getDefaultIngestionStore().readLatestMaterialized();
  } catch {
    return null;
  }
};

export async function buildInputsPageModel(now: Date = new Date()) {
  const [{ reportData }, model] = await Promise.all([
    loadWeeklyBriefSnapshot(undefined, { route: INPUTS_PAGE_PATH }),
    readMaterializedModel(),
  ]);

  const modelTreasury = model ? buildCanonicalTreasuryFromReadModel(model, reportData.treasury) : null;
  const treasury = modelTreasury ?? reportData.treasury;
  const macroSeries = model && modelTreasury
    ? buildCanonicalMacroSeriesFromReadModel(model, reportData.macroSeries)
    : reportData.macroSeries;
  const materializedSignals = model ?? reportData.materializedSignals;
  const recentHistory = model?.recentHistory ?? null;

  const freshness = buildInputFreshness({ treasury, macroSeries, materializedSignals, now });
  const moves = buildWeekInputMoves({
    treasury,
    macroSeries,
    recentHistory,
    thresholds: reportData.assessment.thresholds,
    now,
    evaluate: evaluateRegime,
  });

  const sectionLinks = [
    { href: "#input-freshness", label: "Is every input current?" },
    { href: "#week-moves", label: "What moved this week?" },
  ];

  const reportShellModel: ReportShellModel = {
    status: {
      statusLabel: reportData.statusLabel,
      regime: reportData.assessment.regime,
      recordDateLabel: reportData.recordDateLabel,
      fetchedAtLabel: reportData.fetchedAtLabel,
    },
    page: {
      pageTitle: INPUTS_PAGE_TITLE,
      pageSummary: freshness.summary,
      sectionLinks,
    },
    trust: {
      trustStatusTone: freshness.flagged.length > 0 ? "warning" : "stable",
      /* The count /trust judges its own label by, so the two pages name one state: this one
         said "All sources live" over "6 inputs stale" (to 2026-12-22). */
      degradedSourceRows: buildDegradedSourceRows(reportData.sourceHealth),
    },
    chrome: { sidebarVariant: "full" },
  };

  return {
    freshness,
    moves,
    publishedRegime: reportData.assessment.regime,
    readsModel: Boolean(model && modelTreasury),
    reportShellModel,
  };
}
