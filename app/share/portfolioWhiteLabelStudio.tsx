"use client";

import { useState } from "react";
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

type EvaluatedCompany = {
  name: string;
  stage: string;
  sector: string | null;
  runwayMonths: number | null;
  burnMultipleCapped: number | null;
  arrPerEmployeeUsd: number | null;
  riskBand: "CRITICAL" | "WATCH" | "RESILIENT";
  action: string;
  flags: string[];
};

type PortfolioApiResponse = {
  recordDate: string;
  conditionsLabel: string;
  summary: { total: number; critical: number; watch: number; resilient: number };
  companies: EvaluatedCompany[];
  markdown: string;
  csv: string;
};

const SAMPLE_CSV = [
  "name,stage,sector,cashUsd,monthlySpendUsd,monthlyRevenueUsd,headcount",
  "Vektor AI,series-a,deeptech-ai,3200000,410000,90000,18",
  "LedgerFlow,series-a,b2b-saas,5400000,380000,140000,24",
  "ClearDesk,growth,b2b-saas,18000000,620000,540000,32",
].join("\n");

const ALLOWED_STAGES = new Set(["seed", "series-a", "growth", "bootstrapped"]);
const ALLOWED_SECTORS = new Set(["b2b-saas", "consumer", "deeptech-ai"]);

const parseNumber = (raw: string | undefined): number | undefined => {
  if (!raw) return undefined;
  const parsed = Number(raw.trim());
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

const parsePortfolioCsv = (csvText: string) => {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const startIndex = lines[0]?.toLowerCase().startsWith("name,") ? 1 : 0;
  const companies = [];
  for (let i = startIndex; i < lines.length; i += 1) {
    const parts = (lines[i] ?? "").split(",").map((p) => p.trim());
    const name = parts[0];
    if (!name) continue;
    const rawStage = parts[1]?.toLowerCase();
    const rawSector = parts[2]?.toLowerCase();
    const cashUsd = parseNumber(parts[3]);
    const monthlySpendUsd = parseNumber(parts[4]);
    const monthlyRevenueUsd = parseNumber(parts[5]);
    const headcount = parseNumber(parts[6]);
    companies.push({
      name,
      ...(rawStage && ALLOWED_STAGES.has(rawStage) ? { stage: rawStage } : {}),
      ...(rawSector && ALLOWED_SECTORS.has(rawSector) ? { sector: rawSector } : {}),
      ...(cashUsd !== undefined ? { cashUsd } : {}),
      ...(monthlySpendUsd !== undefined ? { monthlySpendUsd } : {}),
      ...(monthlyRevenueUsd !== undefined ? { monthlyRevenueUsd } : {}),
      ...(headcount !== undefined && headcount > 0 ? { headcount: Math.round(headcount) } : {}),
    });
  }
  return companies;
};

const isPortfolioApiResponse = (value: unknown): value is PortfolioApiResponse =>
  typeof value === "object" &&
  value !== null &&
  typeof Reflect.get(value, "recordDate") === "string" &&
  Array.isArray(Reflect.get(value, "companies"));

const triggerDownload = (content: string, filename: string, mimeType: string) => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

export function PortfolioWhiteLabelStudio() {
  const [brand, setBrand] = useState("");
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<PortfolioApiResponse | null>(null);

  const brandParam = brand.trim() ? `&brand=${encodeURIComponent(brand.trim())}` : "";
  const slidePptxUrl = `/api/export/board-slide?format=pptx&whiteLabel=1${brandParam}`;
  const slidePdfUrl = `/api/export/board-slide?format=pdf&whiteLabel=1${brandParam}`;
  const memoMdUrl = `/api/export/board-memo?format=md&whiteLabel=1${brandParam}`;
  const memoPdfUrl = `/api/export/board-memo?format=pdf&whiteLabel=1${brandParam}`;

  const runTriage = async () => {
    setError(null);
    const companies = parsePortfolioCsv(csvText);
    if (companies.length === 0) {
      setError("Add at least one company row (name,stage,sector,cashUsd,monthlySpendUsd,monthlyRevenueUsd,headcount).");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/export/portfolio-matrix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companies }),
      });
      const json: unknown = await response.json();
      if (!response.ok || !isPortfolioApiResponse(json)) {
        const message = typeof json === "object" && json !== null && typeof Reflect.get(json, "error") === "string"
          ? String(Reflect.get(json, "error"))
          : `Request failed (HTTP ${response.status})`;
        setError(message);
        return;
      }
      setReport(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Portfolio evaluation failed.");
    } finally {
      setLoading(false);
    }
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
          portfolio. We don&rsquo;t store the figures you enter.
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

      {/* Stateless Portfolio Matrix */}
      <div className="weather-inset space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
            Portfolio triage
          </p>
          <button
            type="button"
            onClick={() => void runTriage()}
            disabled={loading}
            className="weather-button-primary weather-focus-ring weather-press-scale inline-flex min-h-[44px] cursor-pointer items-center justify-center px-4 py-2 text-fluid-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Evaluating..." : "Run portfolio triage"}
          </button>
        </div>
        <DropZone
          id="portfolio-csv-input"
          label="Portfolio CSV (name, stage, sector, cashUsd, monthlySpendUsd, monthlyRevenueUsd, headcount)"
          value={csvText}
          onChange={setCsvText}
          privacyNote="Running the triage sends these rows to our server to be scored. They aren’t stored."
        />
        {error ? <p className="text-xs text-line-crossed-fg">{error}</p> : null}

        {report ? (
          <div className="space-y-3 border-t border-[color:var(--border-subtle)] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-slate-300">
                {report.summary.total} companies ({report.conditionsLabel}, {report.recordDate}):{" "}
                <strong className="text-slate-100">{report.summary.critical} critical</strong> ·{" "}
                {report.summary.watch} watch · {report.summary.resilient} resilient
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
                {report.companies.map((company) => (
                  <DataTableRow key={company.name} className="border-b border-[color:var(--border-subtle)] last:border-0">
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
                      className={`py-2 font-mono font-semibold ${company.riskBand === "CRITICAL" ? "text-line-crossed-fg" : company.riskBand === "WATCH" ? "text-slate-300" : "text-slate-100"}`}
                    >
                      {company.riskBand}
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
