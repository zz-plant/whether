import { insightDatabase } from "../../../data/recommendations";
import { UrlDetails } from "../../components/ui/urlDetails";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableColumnHeader,
  DataTableHead,
  DataTableRow,
} from "../../components/ui/dataTable";
import { describeFossilSummary } from "../../../lib/report/evidenceInstrumentSummaries";
import { InstrumentQuestion } from "./instrumentQuestion";
import type { SignalsQuestion } from "../signalsQuestions";

/**
 * The last of the evidence page's instruments: a disclosure titled with the
 * question it answers. It was a heading block with a second, boxed "Show the
 * table" disclosure inside the instruments list, the only item that opened
 * twice. One disclosure now, URL-carried so a shared link opens it.
 */
export function FossilRecordSection({
  regime,
  open = false,
  className,
  summaryClassName,
  question,
}: {
  regime?: string;
  open?: boolean;
  className?: string;
  summaryClassName?: string;
  /** The question and its answer, from the page model; without one, the same words built here. */
  question?: SignalsQuestion;
}) {
  const { fossilRecord } = insightDatabase;
  const isTightClimate = regime === "SCARCITY" || regime === "DEFENSIVE";

  return (
    <UrlDetails
      id="fossil-record"
      queryKey="fossil"
      initialOpen={open}
      className={className}
      summaryClassName={summaryClassName}
      summary={
        <InstrumentQuestion
          question={question?.question ?? "Which zero-rate habits should we check for?"}
          answer={question ? question.answer : describeFossilSummary(fossilRecord.rows)}
        />
      }
    >
      {/* The header used to carry a mono chip reading "Now: {regime}", which
          restated the page's status line one screen up, and the table ended
          on a "Source: Whether Insight Database" footer — the product citing
          itself. Both are gone; the regime still shapes the sentence below. */}
      <div>
        <p className="type-eyebrow">
          {fossilRecord.title} · {fossilRecord.subtitle}
        </p>
        <p className="mt-1 text-fluid-sm leading-relaxed text-slate-400">
          {isTightClimate
            ? "With money this expensive, check whether any of these still shape your budget."
            : "Check how your company is set up against habits from low-rate and high-rate years."}
        </p>
      </div>
      <DataTable scroll="x" wrapperClassName="mt-3" variant="ledger" className="min-w-[640px] table-fixed text-fluid-sm">
        <colgroup>
          <col className="w-1/6" />
          <col className="w-1/4" />
          <col className="w-1/4" />
          <col className="w-1/3" />
        </colgroup>
        <DataTableHead rowClassName="border-b border-slate-800 text-slate-400">
          <DataTableColumnHeader className="py-2.5 pr-3 font-medium">
            {fossilRecord.columns.domain}
          </DataTableColumnHeader>
          <DataTableColumnHeader className="py-2.5 pr-3 font-medium">
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-500" aria-hidden="true" />
              {fossilRecord.columns.lowRateArtifact}
            </span>
          </DataTableColumnHeader>
          <DataTableColumnHeader className="py-2.5 pr-3 font-medium">
            <span className="inline-flex items-center gap-1.5 text-slate-100">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-200" aria-hidden="true" />
              {fossilRecord.columns.highRateArtifact}
            </span>
          </DataTableColumnHeader>
          <DataTableColumnHeader className="py-2.5 font-medium text-slate-300">
            {fossilRecord.columns.insight}
          </DataTableColumnHeader>
        </DataTableHead>
        <DataTableBody>
          {fossilRecord.rows.map((row) => (
            <DataTableRow key={row.domain} rule="hairline">
              <DataTableCell className="py-3 pr-3 font-semibold text-slate-200 align-top">
                {row.domain}
              </DataTableCell>
              <DataTableCell className="py-3 pr-3 text-slate-400 align-top leading-relaxed">
                {row.lowRateArtifact}
              </DataTableCell>
              <DataTableCell className="py-3 pr-3 text-slate-100 font-medium align-top leading-relaxed">
                {row.highRateArtifact}
              </DataTableCell>
              <DataTableCell className="py-3 text-slate-300 align-top leading-relaxed text-fluid-nano">
                &ldquo;{row.insight}&rdquo;
              </DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>
    </UrlDetails>
  );
}
