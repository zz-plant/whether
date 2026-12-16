"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { ChevronDownIcon } from "./uiIcons";
import { ActionLink } from "./ui/actionLink";
import { DatedText } from "./ui/datedText";
import { MonthGrid } from "./history/monthGrid";
import { getRegimePublicLabel } from "../../lib/regimePresentation";

/**
 * Four months a reader already has a memory of, offered above the trailing
 * three-year grid. The grid shows the record exists; these show it reaching
 * back through weeks the reader can check against their own — which is the
 * only answer to "this is a two-number model" that does not require reading
 * the method. Each is described by what happened, not by how it felt, and the
 * chip prints the call the record holds for that month rather than a verdict
 * written here. Every one sits inside the snapshot store's coverage
 * (`getTimeMachineCoverage`), so the selection resolves to an archived brief
 * rather than falling back to the live one.
 */
export const KNOWN_PERIODS: readonly { year: number; month: number; label: string }[] = [
  { year: 2020, month: 3, label: "Pandemic shutdown" },
  { year: 2021, month: 11, label: "Zero-rate peak" },
  { year: 2022, month: 6, label: "Rate hikes" },
  { year: 2023, month: 3, label: "Bank failures" },
];

const MONTH_YEAR_LABEL = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

interface TimeMachineCalendarPickerProps {
  currentDateLabel: string;
  isHistorical: boolean;
  history: Array<{
    record_date: string;
    regime: string;
  }>;
}

/**
 * The week title, and behind it the archive of past briefs.
 *
 * The popover is Base UI's (`thresholdsPanel` and `dataProvenanceStrip` use the
 * same one); this file used to carry its own outside-click and Escape
 * listeners, the fourth copy of that pair on the site. Open state is held here
 * only so that picking a week closes the panel before the route changes. The
 * title is an `h2` wrapping the trigger rather than a button wrapping a
 * heading, which is the order HTML allows.
 */
export function TimeMachineCalendarPicker({
  currentDateLabel,
  isHistorical,
  history,
}: TimeMachineCalendarPickerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);

  const selectedMonth = searchParams?.get("month");
  const selectedYear = searchParams?.get("year");

  // Group history entries by year
  const entriesByYear = history.slice(-36).reduce<Record<string, typeof history>>((acc, entry) => {
    const year = new Date(entry.record_date).getUTCFullYear().toString();
    if (!acc[year]) acc[year] = [];
    acc[year].push(entry);
    return acc;
  }, {});

  const sortedYears = Object.keys(entriesByYear).sort((a, b) => Number(b) - Number(a));

  const handleSelect = (year: number, month: number) => {
    setOpen(false);
    router.push(`/?month=${month}&year=${year}`);
  };
  const selectedMonthNumber = selectedMonth ? Number(selectedMonth) : undefined;
  const selectedYearNumber = selectedYear ? Number(selectedYear) : undefined;

  return (
    <Popover.Root open={open} onOpenChange={(next) => setOpen(next)}>
      {/* A label, not a heading (2026-10-09): it printed as an h2 above the page's
          h1, so the outline opened on the week's date rather than its verdict, and
          at title size it competed with the verdict under it. It names the week
          the verdict is for, by its Monday. */}
      <p className="text-fluid-sm font-semibold tracking-tight text-slate-200">
        <Popover.Trigger className="group inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-left transition-colors hover:text-[color:var(--app-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400">
          <span><DatedText text={currentDateLabel} /></span>
          <ChevronDownIcon
            className={`h-[18px] w-[18px] text-slate-400 transition-transform duration-200 group-hover:text-[color:var(--app-text)] ${
              open ? "rotate-180 text-sky-400" : ""
            }`}
          />
        </Popover.Trigger>
      </p>

      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={8} className="z-[var(--z-menu)]">
          <Popover.Popup
            aria-label="Select brief period"
            className="max-h-96 w-80 overflow-y-auto overscroll-contain rounded-xl border border-[color:var(--border-strong)] bg-[color:var(--bg-raised)] p-3 shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between border-b border-[color:var(--border-subtle)] pb-2">
              <span className="text-xs font-semibold text-slate-50">Past weeks</span>
              {isHistorical && (
                /* A link, not a button that pushes the router, and in the inline-link
                   register rather than `weather-chip`, which is a stamp (§XXVII): it
                   goes to an address (2026-11-06). */
                <ActionLink href="/" variant="inline" onClick={() => setOpen(false)}>
                  Back to this week
                </ActionLink>
              )}
            </div>

            {/* The months are MonthGrid's `key` paint (2026-12-16): this was the third hand-drawn
                copy of the month buttons. Each grid is a fieldset named by its heading, which is
                hidden from a screen reader so it is not read twice. */}
            <div className="mb-2 space-y-1.5 border-b border-[color:var(--border-subtle)] pb-2.5">
              <span className="type-eyebrow block px-1" aria-hidden="true">Replay a known period</span>
              <MonthGrid
                label="Replay a known period"
                paint="key"
                columns={2}
                months={KNOWN_PERIODS.map((period) => {
                  const entry = history.find((candidate) => {
                    const d = new Date(candidate.record_date);
                    return d.getUTCFullYear() === period.year && d.getUTCMonth() + 1 === period.month;
                  });
                  return {
                    month: period.month,
                    year: period.year,
                    label: MONTH_YEAR_LABEL.format(new Date(Date.UTC(period.year, period.month - 1, 1))),
                    sublabel: `${period.label}${entry ? ` · ${getRegimePublicLabel(entry.regime)}` : ""}`,
                  };
                })}
                selectedMonth={selectedMonthNumber}
                selectedYear={selectedYearNumber ?? -1}
                onSelect={(month, year) => {
                  if (year) handleSelect(year, month);
                }}
              />
            </div>

            <div className="space-y-3">
              {sortedYears.map((year) => {
                const yearEntries = entriesByYear[year] ?? [];
                return (
                  <div key={year} className="space-y-1">
                    <span className="type-eyebrow px-1" aria-hidden="true">{year}</span>
                    <MonthGrid
                      label={year}
                      paint="key"
                      columns={3}
                      months={yearEntries.map((entry) => {
                        const d = new Date(entry.record_date);
                        return {
                          id: entry.record_date,
                          month: d.getUTCMonth() + 1,
                          year: d.getUTCFullYear(),
                          sublabel: getRegimePublicLabel(entry.regime),
                        };
                      })}
                      selectedMonth={selectedMonthNumber}
                      selectedYear={selectedYearNumber ?? -1}
                      onSelect={(month) => handleSelect(Number(year), month)}
                    />
                  </div>
                );
              })}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
