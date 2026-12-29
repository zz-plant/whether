import type { ReactNode } from "react";
import { publishedBriefMonday, publishedBriefWeekLabel, type PublishedBrief } from "../../../lib/report/brief/publishedBriefs";

/**
 * A published week's date in `<time dateTime>` (docs/seo/quality-gates.md, "Dates are
 * machine-readable"): the Monday the week is named by, as `publishedBriefWeekLabel` prints it,
 * so the attribute and the words name the same day.
 */
export function BriefWeekTime({ brief, children }: { brief: Pick<PublishedBrief, "slug" | "recordDate">; children?: ReactNode }) {
  return <time dateTime={publishedBriefMonday(brief)}>{children ?? publishedBriefWeekLabel(brief)}</time>;
}

/**
 * A run of weeks with the same guidance, newest first, as `publishedBriefRunLabel` words it
 * ("Week of Nov 9, 2026", "Weeks of Sep 28 – Oct 5, 2026"), each date in its own `<time>`.
 */
export function BriefRunLabel({ run }: { run: readonly Pick<PublishedBrief, "slug" | "recordDate">[] }) {
  const newest = run.at(0);
  const oldest = run.at(-1);
  if (!newest || !oldest) return null;
  const last = publishedBriefWeekLabel(newest);
  if (run.length === 1) {
    return (
      <>
        Week of <BriefWeekTime brief={newest} />
      </>
    );
  }
  const first = publishedBriefWeekLabel(oldest);
  const year = last.slice(-6);
  return (
    <>
      Weeks of <BriefWeekTime brief={oldest}>{first.endsWith(year) ? first.slice(0, -6) : first}</BriefWeekTime> –{" "}
      <BriefWeekTime brief={newest}>{last}</BriefWeekTime>
    </>
  );
}
