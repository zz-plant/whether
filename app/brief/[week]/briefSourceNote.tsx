import { formatDateUTC } from "../../../lib/formatters";
import { buildPublishedBriefPath, type PublishedBrief } from "../../../lib/report/brief/publishedBriefs";
import { buildTreasuryRatesEndpoint } from "../../../lib/treasury/treasuryDailyRates";

const linkClass =
  "weather-hit font-semibold text-[var(--app-text-secondary)] underline decoration-slate-600 underline-offset-2 hover:text-[var(--app-text)]";

/**
 * Where a frozen week's rates can be checked in one file. A week that saved Treasury's file at
 * the freeze offers that copy with its hash; one that did not says so and points at the file
 * Treasury serves now, which is not presented as what the week was published with.
 */
export function BriefSourceNote({ brief }: { brief: PublishedBrief }) {
  const day = formatDateUTC(brief.recordDate);
  const files = brief.sourceFiles;
  if (!files) {
    const year = Number(brief.recordDate.slice(0, 4));
    return (
      <p data-brief-source="none" className="text-xs text-slate-400">
        We didn&rsquo;t save a copy of the source file when we published this week. The rates are the {day} row of{" "}
        <a href={buildTreasuryRatesEndpoint(year)} className={linkClass}>
          Treasury&rsquo;s {year} file
        </a>{" "}
        (CSV), as it is on Treasury&rsquo;s site today.
      </p>
    );
  }
  return (
    <div data-brief-source="saved" className="space-y-1.5 text-xs text-slate-400">
      <p>
        The rates are the {day} row of Treasury&rsquo;s own file, saved when we published this week. Download it to redo both sums:
      </p>
      <ul className="space-y-1.5">
        {files.map((file) => (
          <li key={file.name}>
            <a href={`${buildPublishedBriefPath(brief.slug)}/source/${file.name}`} download className={linkClass}>
              Treasury daily rates, {file.year} (CSV)
            </a>
            , fetched {formatDateUTC(file.retrievedAt)}. SHA-256{" "}
            <code className="break-all">{file.sha256}</code>
          </li>
        ))}
      </ul>
      <p>
        The VIX and the Chicago Fed index belong to their publishers. These links go to the originals:{" "}
        <a href="https://fred.stlouisfed.org/series/VIXCLS" target="_blank" rel="noreferrer" className={linkClass}>
          VIX
        </a>
        ,{" "}
        <a href="https://fred.stlouisfed.org/series/NFCI" target="_blank" rel="noreferrer" className={linkClass}>
          Chicago Fed index
        </a>
        .
      </p>
    </div>
  );
}
