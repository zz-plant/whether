import type { Metadata } from "next";
import Link from "next/link";
import { buildPageMetadata } from "../../../lib/seo";
import { getRegimePublicLabel } from "../../../lib/regimePresentation";
import type { InputFreshnessRow } from "../../../lib/report/data/inputFreshness";
import type { DayMove, InputMove, ScoreReading } from "../../../lib/report/changes/weekInputMoves";
import { ReportShell } from "../../components/reportShell";
import { ReportSection } from "../../components/reportSection";
import { INPUTS_PAGE_PATH, INPUTS_PAGE_TITLE, buildInputsPageModel } from "./inputsPageModel";
import { CALL_CHANGE_RULE } from "../../../lib/report/history/trackRecordCopy";

/* The same window as /trust: the materialized model is rewritten hourly, so fifteen
   minutes keeps the page within a quarter-hour of what the site holds. */
export const revalidate = 900;

export const metadata: Metadata = buildPageMetadata({
  title: INPUTS_PAGE_TITLE,
  description:
    "Every input behind the weekly guidance: how new it is, where it comes from and whether it's stale. Then what moved this week and what each move did to the two scores.",
  path: INPUTS_PAGE_PATH,
  imageAlt: "Whether input freshness and this week's moves",
  imageParams: { template: "method", eyebrow: "Trust" },
});

const statusTone = (row: InputFreshnessRow) =>
  row.status === "current"
    ? "text-semantic-easing-fg"
    : row.status === "bundled"
      ? "text-slate-300"
      : "text-caveat-fg font-semibold";

const linkClass =
  "weather-hit font-medium text-sky-200 underline decoration-slate-600 underline-offset-4 hover:text-slate-100";

const groupRows = (rows: readonly InputFreshnessRow[]) => {
  const groups = new Map<string, InputFreshnessRow[]>();
  for (const row of rows) groups.set(row.group, [...(groups.get(row.group) ?? []), row]);
  return [...groups.entries()];
};

function FreshnessRow({ row }: { row: InputFreshnessRow }) {
  return (
    <li
      data-input-row={row.key}
      data-input-status={row.status}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 py-3 text-sm @3xl:grid-cols-[minmax(0,16rem)_minmax(0,8rem)_minmax(0,1fr)]"
    >
      <span className="font-medium text-slate-100">{row.name}</span>
      <span className={`flex items-center gap-1.5 ${statusTone(row)}`}>
        <span aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
        {row.statusLabel}
      </span>
      <span className="col-span-2 space-y-0.5 text-xs leading-5 text-slate-400 @3xl:col-span-1 @3xl:text-sm">
        <span className="block tabular-nums text-slate-200">
          {row.valueLabel ?? "No value"}
          {row.observedLabel ? <> · newest figure {row.observedLabel}</> : null}
        </span>
        <span className="block">
          {/* A bundled row already says so in its status. */}
          {row.originLabel === row.statusLabel ? null : <>{row.originLabel} · </>}
          {row.sourceUrl ? (
            <>
              <a href={row.sourceUrl} target="_blank" rel="noreferrer" className={linkClass}>
                {row.seriesId ? `${row.sourceLabel} ${row.seriesId}` : row.sourceLabel}
              </a>
            </>
          ) : (
            row.sourceLabel
          )}
          {row.readAtLabel ? <> · read {row.readAtLabel}</> : null}
        </span>
        <span className="block">
          {row.roleLabel} · {row.publishesLabel}
        </span>
        <span className="block">{row.statusDetail}</span>
      </span>
    </li>
  );
}

const scoreLine = (name: string, start: number | null, now: number, line: number) => (
  <li className="flex flex-wrap items-baseline gap-x-2">
    <span className="font-medium text-slate-100">{name}</span>
    <span className="tabular-nums text-slate-200">{start === null ? now : `${start} → ${now}`}</span>
    <span className="text-xs text-slate-400">change line {line}</span>
  </li>
);

function MoveItem({ move }: { move: InputMove }) {
  return (
    <li data-move-row={move.key} className="py-2 text-sm">
      <span className="font-medium text-slate-100">{move.name}</span>
      <span className="block tabular-nums text-slate-200">
        {move.fromLabel && move.toLabel ? `${move.fromLabel} → ${move.toLabel}` : (move.toLabel ?? "No reading")} (
        {move.changeLabel})
      </span>
      <span className={`block text-xs ${move.counts && move.moved ? "text-slate-200" : "text-slate-400"}`}>
        {move.effectLabel}
      </span>
    </li>
  );
}

const readingWords = (reading: ScoreReading | null) =>
  reading
    ? `funding pressure ${reading.fundingPressure}, risk appetite ${reading.riskAppetite}, ${reading.conditions}`
    : null;

function DayItem({ day }: { day: DayMove }) {
  return (
    <li data-day={day.date} className="space-y-2 py-3">
      <h3 className="text-sm font-semibold text-slate-100">
        <time dateTime={day.date}>{day.label}</time>
        {day.crossed ? <span className="ml-2 text-caveat-fg">crossed a change line</span> : null}
      </h3>
      <ul className="space-y-1">
        {day.changes.map((move) => (
          <li key={move.key} className="text-sm text-slate-200">
            {move.name}: {move.fromLabel} → {move.toLabel} ({move.changeLabel}).{" "}
            <span className="text-slate-400">{move.effectLabel}.</span>
          </li>
        ))}
      </ul>
      {day.after ? <p className="text-xs text-slate-400">After this day: {readingWords(day.after)}.</p> : null}
    </li>
  );
}

const joinNames = (names: string[]) =>
  names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

export default async function InputsPage() {
  const { freshness, moves, publishedRegime, readsModel, reportShellModel } = await buildInputsPageModel();
  const groups = groupRows(freshness.rows);
  const counted = moves.inputs.filter((move) => move.counts);
  const notCounted = moves.inputs.filter((move) => !move.counts);

  return (
    <ReportShell model={reportShellModel}>
      <ReportSection id="input-freshness" title="Is every input current?" description={freshness.summary}>
        <p className="text-sm leading-6 text-slate-300">
          We check rates, market and economic data every hour or two at Federal Reserve Economic Data (FRED), the St. Louis Fed&rsquo;s service. If a check fails, the brief uses the copy saved with
          the site. We update the startup-market numbers by hand.{" "}
          {readsModel
            ? "Each row is the newest figure we have."
            : "The hourly figures aren't available here, so these are the ones this week's brief used."}
        </p>
        {freshness.flagged.length > 0 ? (
          <div
            data-stale-flag
            role="note"
            className="mt-4 border-l-2 border-[color:var(--color-caveat-fg)] pl-3 text-sm text-slate-200"
          >
            <p className="font-semibold text-caveat-fg">
              {freshness.flagged.length === 1
                ? "1 input is out of date"
                : `${freshness.flagged.length} inputs are out of date`}
            </p>
            <ul className="mt-1 space-y-1">
              {freshness.flagged.map((row) => (
                <li key={row.key}>
                  {row.name}: {row.statusLabel.toLowerCase()}, newest figure {row.observedLabel ?? "unknown"}.{" "}
                  <span className="text-slate-400">{row.roleLabel}.</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="mt-6 space-y-6">
          {groups.map(([group, rows]) => (
            <div key={group}>
              <h3 className="text-sm font-semibold text-slate-100">{group}</h3>
              <ul className="@container mt-2 divide-y divide-[color:var(--border-default)] border-y border-[color:var(--border-default)]">
                {rows.map((row) => (
                  <FreshnessRow key={row.key} row={row} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </ReportSection>

      <ReportSection id="week-moves" title="What moved this week?" description={moves.headline}>
        {moves.quiet ? (
          <p className="text-sm text-slate-300">New figures will show up here day by day.</p>
        ) : (
          <div className="space-y-6 text-sm text-slate-300">
            <p>
              These are the scores day by day, from {moves.baselineLabel ?? "the first reading"} to{" "}
              {moves.latestLabel ?? "the newest reading"}, worked out the same way as the brief. Each figure is the effect of that one input, if nothing
              else had changed. The published conditions are {getRegimePublicLabel(publishedRegime)}. {CALL_CHANGE_RULE}
              {moves.fundingPressureAtCeiling
                ? " Funding pressure is already as high as it goes, so higher rates won't move it."
                : null}
            </p>
            {moves.now ? (
              <ul aria-label="The two scores this week" className="space-y-1">
                {scoreLine(
                  "Funding pressure",
                  moves.start?.fundingPressure ?? null,
                  moves.now.fundingPressure,
                  moves.changeLines.fundingPressure,
                )}
                {scoreLine(
                  "Risk appetite",
                  moves.start?.riskAppetite ?? null,
                  moves.now.riskAppetite,
                  moves.changeLines.riskAppetite,
                )}
              </ul>
            ) : null}
            <div>
              <h3 className="text-sm font-semibold text-slate-100">By input, {moves.windowName.toLowerCase()}</h3>
              <ul className="divide-y divide-[color:var(--border-default)]">
                {counted.map((move) => (
                  <MoveItem key={move.key} move={move} />
                ))}
              </ul>
              {notCounted.length > 0 ? (
                <>
                  <h4 className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Shown but not counted
                  </h4>
                  <ul className="divide-y divide-[color:var(--border-default)]">
                    {notCounted.map((move) => (
                      <MoveItem key={move.key} move={move} />
                    ))}
                  </ul>
                </>
              ) : null}
              {moves.missing.length > 0 ? (
                <p className="mt-3 text-xs text-slate-400">
                  We don&rsquo;t have daily figures for {joinNames(moves.missing)}, so they&rsquo;re left out.
                </p>
              ) : null}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-100">Day by day, newest first</h3>
              {moves.days.length === 0 ? (
                <p className="mt-1">
                  No new figures since {moves.baselineLabel ?? "the week began"}.
                </p>
              ) : (
                <ol className="divide-y divide-[color:var(--border-default)]">
                  {moves.days.map((day) => (
                    <DayItem key={day.date} day={day} />
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </ReportSection>

      <p className="text-sm text-slate-300">
        <Link href="/signals#source-board" className={linkClass}>
          Back to the source summary
        </Link>{" "}
        and how the two scores are worked out.
      </p>
    </ReportShell>
  );
}
