/**
 * Offline research stress test: replays the regime engine across the Volcker
 * tightening and 1980s disinflation (1981-09 through 1989-12) using FRED
 * DGS3MO, DGS2, DGS10 and NFCI.
 *
 * Kept strictly out of the product record: VIXCLS starts 1990-01-02, so this
 * window cannot match the record basis's market-stress inputs. Useful for
 * inspecting saturation, uncapped tightnessPressure, and transition behavior
 * under 10–15%+ policy rates.
 *
 *   bun scripts/research/volckerStressTest.ts
 */
import { fetchSeries } from "../fredSeriesFetch";
import { replayArchivePeriods, type TreasuryDatasets } from "../../lib/summary/regimeArchiveContext";
import { resolveHistoricalDate } from "../../lib/timeMachine/timeMachine";

const START_YEAR = 1981;
const START_MONTH = 9; // DGS3MO begins 1981-09-01
const END_YEAR = 1989;
const END_MONTH = 12;

const main = async () => {
  const [threeMonth, twoYear, tenYear, chicagoFciDataset] = await Promise.all([
    fetchSeries("DGS3MO"),
    fetchSeries("DGS2"),
    fetchSeries("DGS10"),
    fetchSeries("NFCI"),
  ]);
  const emptyOneMonth = { points: [], map: new Map<string, number>() };
  const datasets: TreasuryDatasets = { oneMonth: emptyOneMonth, threeMonth, twoYear, tenYear };

  const periods: { year: number; month: number; asOf: string }[] = [];
  for (let year = START_YEAR; year <= END_YEAR; year += 1) {
    const firstMonth = year === START_YEAR ? START_MONTH : 1;
    const lastMonth = year === END_YEAR ? END_MONTH : 12;
    for (let month = firstMonth; month <= lastMonth; month += 1) {
      periods.push({ year, month, asOf: resolveHistoricalDate(year, month) });
    }
  }

  const readings = replayArchivePeriods({
    periods,
    datasets,
    vixDataset: null,
    chicagoFciDataset,
    fetchedAt: new Date().toISOString(),
    coverage: "period-end",
  });

  const regimeCounts = new Map<string, number>();
  const transitions: string[] = [];
  let saturatedMonths = 0;
  let peakPressure = { value: -Infinity, date: "", baseRate: 0 };

  for (let index = 0; index < readings.length; index += 1) {
    const current = readings[index];
    if (!current) continue;
    const { regime, scores } = current.assessment;
    regimeCounts.set(regime, (regimeCounts.get(regime) ?? 0) + 1);
    if (scores.tightnessSaturated) saturatedMonths += 1;
    const pressure = scores.tightnessPressure ?? scores.tightness;
    if (pressure > peakPressure.value) {
      peakPressure = {
        value: pressure,
        date: current.treasury.record_date,
        baseRate: current.treasury.yields.threeMonth ?? 0,
      };
    }
    const previous = index > 0 ? readings[index - 1] : undefined;
    if (previous && previous.assessment.regime !== regime) {
      transitions.push(`${current.treasury.record_date.slice(0, 7)}: ${previous.assessment.regime} → ${regime}`);
    }
  }

  console.log(`Volcker / 1980s stress test (${readings.length} month-ends, 1981-09 to 1989-12, rates + NFCI only, no VIX)`);
  console.log("Regime mix:", Object.fromEntries(regimeCounts));
  console.log(`Tightness saturated: ${saturatedMonths}/${readings.length} months (${Math.round((saturatedMonths / readings.length) * 100)}%)`);
  console.log(`Peak uncapped tightnessPressure: ${peakPressure.value} on ${peakPressure.date} (3M bill ${peakPressure.baseRate}%)`);
  console.log(`Transitions (${transitions.length}):`);
  for (const line of transitions) console.log(`  ${line}`);
};

await main();
