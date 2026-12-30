import type { StartupRaisesView } from "../../lib/report/signals/startupRaises";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableColumnHeader,
  DataTableHead,
  DataTableRow,
  DataTableRowHeader,
} from "./ui/dataTable";

/**
 * What startups told the SEC they raised, this quarter beside the same one a year earlier
 * (`buildStartupRaisesView`). The section around it carries the question as its heading. All ink:
 * a count that fell is not a line crossed.
 */
export function StartupRaises({ view, showAnswer = true }: { view: StartupRaisesView; showAnswer?: boolean }) {
  return (
    <div className="space-y-4 text-sm text-slate-200" data-startup-raises>
      {showAnswer ? <p className="max-w-prose">{view.answer}</p> : null}
      <p className="max-w-prose">{view.median}</p>
      {view.late ? <p className="weather-caveat-band weather-caveat-mark px-3 py-2 text-xs" data-startup-raises-late>{view.late}</p> : null}
      <DataTable variant="ledger" className="max-w-xl" caption="Young tech and biotech companies by how much they raised, compared with a year earlier">
        <DataTableHead rule="hairline" className="text-xs">
          <DataTableColumnHeader className="py-2 pr-2 font-medium">Raised</DataTableColumnHeader>
          <DataTableColumnHeader align="end" className="px-2 py-2 font-medium">{view.columns.before}</DataTableColumnHeader>
          <DataTableColumnHeader align="end" className="px-2 py-2 font-medium">{view.columns.now}</DataTableColumnHeader>
          <DataTableColumnHeader align="end" className="py-2 pl-2 font-medium">Change</DataTableColumnHeader>
        </DataTableHead>
        <DataTableBody>
          {view.rows.map((row) => (
            <DataTableRow key={row.label} rule="hairline">
              <DataTableRowHeader className="whitespace-nowrap py-2 pr-2 font-medium text-slate-100">{row.label}</DataTableRowHeader>
              <DataTableCell align="end" figures="tabular" className="px-2 py-2 text-slate-400">{row.before}</DataTableCell>
              <DataTableCell align="end" figures="tabular" className="px-2 py-2 text-slate-100">{row.now}</DataTableCell>
              <DataTableCell align="end" figures="tabular" className="py-2 pl-2">{row.change}</DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>
      <p className="max-w-prose text-xs leading-5 text-slate-400">
        Counts companies five years old or younger. Most venture rounds are never filed with the SEC, so go by the change
        from a year ago. Neither score uses these figures. Source:{" "}
        <a
          href={view.source.url}
          target="_blank"
          rel="noreferrer"
          className="weather-hit font-medium text-sky-200 underline decoration-slate-600 underline-offset-4 hover:text-slate-100"
        >
          {view.source.label}
        </a>
        , read {view.source.readLabel}.
      </p>
    </div>
  );
}
