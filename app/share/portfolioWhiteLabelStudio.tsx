"use client";

import { useState } from "react";
import { isUnscoredBand, portfolioRiskBandLabel } from "../../lib/report/company/portfolioMatrix";
import { triagePortfolioCsv, unreadRowLine, type PortfolioTriageWeek } from "../../lib/report/company/portfolioTriage";
import { PlainActionLink } from "../components/ui/actionLink";
import { DropZone } from "../components/agent/DropZone";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableColumnHeader,
  DataTableHead,
  DataTableRow,
  DataTableRowHeader,
} from "../components/ui/dataTable";

const SAMPLE_CSV = [
  "name,stage,sector,cashUsd,monthlySpendUsd,monthlyRevenueUsd,headcount",
  "Vektor AI,series-a,deeptech-ai,3200000,410000,90000,18",
  "LedgerFlow,series-a,b2b-saas,5400000,380000,140000,24",
  "ClearDesk,growth,b2b-saas,18000000,620000,540000,32",
].join("\n");

const triggerDownload = (content: string, filename: string, mimeType: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

export function PortfolioWhiteLabelStudio({ week }: { week: PortfolioTriageWeek }) {
  const [brand, setBrand] = useState("");
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReturnType<typeof triagePortfolioCsv>>(null);
  const report = result?.report ?? null;
  const unread = result?.unread ?? [];
  const notes = result?.notes ?? [];

  const brandParam = brand.trim() ? `&brand=${encodeURIComponent(brand.trim())}` : "";
  const slidePptxUrl = `/api/export/board-slide?format=pptx&whiteLabel=1${brandParam}`;
  const slidePdfUrl = `/api/export/board-slide?format=pdf&whiteLabel=1${brandParam}`;
  const memoMdUrl = `/api/export/board-memo?format=md&whiteLabel=1${brandParam}`;
  const memoPdfUrl = `/api/export/board-memo?format=pdf&whiteLabel=1${brandParam}`;

  const runTriage = () => {
    const next = triagePortfolioCsv(week, csvText);
    setResult(next);
    if (!next) {
      setError("Add at least one company row (name,stage,sector,cashUsd,monthlySpendUsd,monthlyRevenueUsd,headcount).");
      return;
    }
    setError(null);
  };

  return (
    <section id="portfolio-studio" aria-labelledby="portfolio-studio-heading" className="weather-section-stack">
      <div className="space-y-1">
        <h2 id="portfolio-studio-heading" className="type-section">
          White-label board packs &amp; portfolio triage
        </h2>
        <p className="text-sm text-slate-300">
          For VC platform teams, accelerators and fractional CFOs: download unbranded board slides and 2-page
          pre-read memos under your own firm name, or run a runway and burn-multiple triage across a
          portfolio.
        </p>
      </div>

      {/* White-label board exports */}
      <div className="weather-inset space-y-3">
        <div className="weather-switch items-end gap-3 [--col-min:16rem]">
          <label className="grow-[2] min-w-0 space-y-1 text-xs">
            <span className="font-mono uppercase tracking-wider text-slate-400">
              Optional fund or advisory brand name
            </span>
            <input
              type="text"
              value={brand}
              onChange={(event) => setBrand(event.target.value)}
              placeholder="e.g. Northstar Ventures"
              maxLength={60}
              className="weather-input w-full px-3 py-2"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <PlainActionLink href={slidePptxUrl} variant="ghost" className="font-mono" download="">
              Slide PPTX
            </PlainActionLink>
            <PlainActionLink href={slidePdfUrl} variant="ghost" className="font-mono" download="">
              Slide PDF
            </PlainActionLink>
            <PlainActionLink href={memoPdfUrl} variant="ghost" className="font-mono" download="">
              2-Page Memo PDF
            </PlainActionLink>
            <PlainActionLink href={memoMdUrl} variant="ghost" className="font-mono" download="">
              Memo MD
            </PlainActionLink>
          </div>
        </div>
      </div>

      {/* Portfolio triage, scored in this component: no request leaves the page. */}
      <div className="weather-inset space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
            Portfolio triage
          </p>
          <button
            type="button"
            onClick={runTriage}
            className="weather-button-primary weather-focus-ring weather-press-scale inline-flex min-h-[44px] cursor-pointer items-center justify-center px-4 py-2 text-fluid-sm font-semibold"
          >
            Run portfolio triage
          </button>
        </div>
        <DropZone
          id="portfolio-csv-input"
          label="Portfolio CSV (name, stage, sector, cashUsd, monthlySpendUsd, monthlyRevenueUsd, headcount)"
          value={csvText}
          onChange={setCsvText}
          privacyNote="Scored in your browser. Nothing is uploaded or stored."
        />
        {error ? <p className="text-xs text-line-crossed-fg">{error}</p> : null}

        {unread.length > 0 ? (
          <div aria-live="polite" className="space-y-1 text-sm text-slate-300">
            <p className="font-semibold text-slate-100">
              {unread.length === 1 ? "1 row wasn't scored" : `${unread.length} rows weren't scored`}
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {unread.map((entry) => (
                <li key={entry.row} className="break-words">{unreadRowLine(entry)}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {notes.length > 0 ? (
          <div aria-live="polite" className="space-y-1 text-sm text-slate-300">
            <p className="font-semibold text-slate-100">Worth checking</p>
            <ul className="list-disc space-y-1 pl-5">
              {notes.map((note) => (
                <li key={note} className="break-words">{note}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {report ? (
          <div className="space-y-3 border-t border-[color:var(--border-subtle)] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-slate-300">
                {report.summary.total} companies ({report.conditionsLabel}, {report.recordDate}):{" "}
                <strong className="text-slate-100">{report.summary.critical} critical</strong> ·{" "}
                {report.summary.watch} watch · {report.summary.resilient} resilient
                {report.summary.noFigures > 0 ? <> · {report.summary.noFigures} with no figures</> : null}
                {report.summary.notEnoughFigures > 0 ? <> · {report.summary.notEnoughFigures} without enough figures</> : null}
              </span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => triggerDownload(report.markdown, `portfolio-matrix-${report.recordDate}.md`, "text/markdown;charset=utf-8")}
                  className="weather-hit weather-focus-ring cursor-pointer text-fluid-sm font-semibold text-[var(--accent-action)] underline underline-offset-4"
                >
                  Download MD
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownload(report.csv, `portfolio-matrix-${report.recordDate}.csv`, "text/csv;charset=utf-8")}
                  className="weather-hit weather-focus-ring cursor-pointer text-fluid-sm font-semibold text-[var(--accent-action)] underline underline-offset-4"
                >
                  Download CSV
                </button>
              </div>
            </div>
            <DataTable variant="ledger" scroll="x" className="w-full text-left text-sm">
              <DataTableHead rowClassName="border-b border-[color:var(--border-subtle)] text-xs text-slate-400">
                <DataTableColumnHeader className="py-2 pr-3 font-medium">Company</DataTableColumnHeader>
                <DataTableColumnHeader className="py-2 pr-3 font-medium">Sector</DataTableColumnHeader>
                <DataTableColumnHeader className="py-2 pr-3 text-right font-medium">Runway</DataTableColumnHeader>
                <DataTableColumnHeader className="py-2 pr-3 text-right font-medium">Burn mult</DataTableColumnHeader>
                <DataTableColumnHeader className="py-2 pr-3 text-right font-medium">ARR/emp</DataTableColumnHeader>
                <DataTableColumnHeader className="py-2 font-medium">Risk</DataTableColumnHeader>
              </DataTableHead>
              <DataTableBody>
                {report.companies.map((company, index) => (
                  <DataTableRow key={`${index}-${company.name}`} className="border-b border-[color:var(--border-subtle)] last:border-0">
                    <DataTableRowHeader className="py-2 pr-3 font-semibold text-slate-100">{company.name}</DataTableRowHeader>
                    <DataTableCell className="py-2 pr-3 font-mono text-slate-400">{company.sector ?? "—"}</DataTableCell>
                    <DataTableCell className="py-2 pr-3 text-right font-mono tabular-nums">
                      {company.runwayMonths !== null ? `${company.runwayMonths}m` : "—"}
                    </DataTableCell>
                    <DataTableCell className="py-2 pr-3 text-right font-mono tabular-nums">
                      {company.burnMultipleCapped !== null ? `${company.burnMultipleCapped}x` : "—"}
                    </DataTableCell>
                    <DataTableCell className="py-2 pr-3 text-right font-mono tabular-nums">
                      {company.arrPerEmployeeUsd !== null ? `$${company.arrPerEmployeeUsd.toLocaleString("en-US")}` : "—"}
                    </DataTableCell>
                    <DataTableCell
                      className={`py-2 font-mono font-semibold ${company.riskBand === "CRITICAL" ? "text-line-crossed-fg" : isUnscoredBand(company.riskBand) ? "text-slate-400" : company.riskBand === "WATCH" ? "text-slate-300" : "text-slate-100"}`}
                    >
                      {portfolioRiskBandLabel(company.riskBand)}
                    </DataTableCell>
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          </div>
        ) : null}
      </div>
    </section>
  );
}
