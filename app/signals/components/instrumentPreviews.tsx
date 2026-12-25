import { regimeDataAttribute } from "../../../lib/regimeAccent";
import type { RegimeKey } from "../../../lib/types";
import { toMonthKey } from "../../../lib/monthCursor";

/**
 * One cell per month-end, filled with its conditions and their pattern, the
 * encoding the record band and the month-by-month timeline in the panel use
 * (`.record-week-cell`, ui-ux-standards §XXX), so a colour and a pattern each
 * name the conditions. The answer counts the changes; the strip shows where
 * they fell.
 *
 * A picture of the answer beside it, at the height of its line, so the summary hides it from
 * assistive tech. Each cell carries its month (`data-month`, `lib/monthCursor.ts`), so a month
 * read anywhere on the page is ringed here too (month-active.css).
 */
export function ConditionCellsPreview({ series }: { series: ReadonlyArray<{ year: number; month: number; regime: RegimeKey }> }) {
  if (series.length === 0) return null;
  return (
    <span className="flex gap-px" data-preview="conditions">
      {series.map((entry) => (
        <span
          key={`${entry.year}-${entry.month}`}
          data-regime={regimeDataAttribute(entry.regime)}
          className="record-week-cell block h-4 w-[5px]"
          data-month={toMonthKey(entry.year, entry.month)}
        />
      ))}
    </span>
  );
}
