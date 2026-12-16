"use client";

import { useState, type RefObject } from "react";
import { Field } from "@base-ui/react/field";
import { Popover } from "@base-ui/react/popover";
import { MonthGrid } from "../../components/history/monthGrid";

type MonthOption = {
  value: number;
  label: string;
};

type TimeMachineMonthPickerProps = {
  calendarMonths: number[];
  calendarYear: number;
  coverageMax?: string;
  coverageMin?: string;
  errorId: string;
  isInvalid: boolean;
  maxYear: number;
  minYear: number;
  month: number;
  monthOptions: ReadonlyArray<MonthOption>;
  monthRef: RefObject<HTMLButtonElement | null>;
  onCalendarYearChange: (nextYear: number) => void;
  onSelectMonth: (nextYear: number, nextMonth: number) => void;
  onUnavailableSelection: () => void;
  selectedLabel: string;
  year: number;
};

const yearStepperButtonClass =
  "weather-button inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center px-0 py-0 text-xs font-semibold text-slate-300 disabled:cursor-not-allowed disabled:border-slate-800/70 disabled:text-slate-400";

export const TimeMachineMonthPicker = ({
  calendarMonths,
  calendarYear,
  coverageMax,
  coverageMin,
  errorId,
  isInvalid,
  maxYear,
  minYear,
  month,
  monthOptions,
  monthRef,
  onCalendarYearChange,
  onSelectMonth,
  onUnavailableSelection,
  selectedLabel,
  year,
}: TimeMachineMonthPickerProps) => {
  /* Held here so a month closes the popover: the cells were each a Popover.Close, and
     MonthGrid draws its own buttons. Closing returns focus to the trigger as before. */
  const [open, setOpen] = useState(false);
  return (
    <Field.Root className="space-y-2 text-xs font-semibold text-slate-300">
      <Field.Label>Month</Field.Label>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger
          ref={monthRef}
          id="time-machine-month"
          type="button"
          aria-invalid={isInvalid}
          aria-describedby={isInvalid ? errorId : undefined}
          className="weather-input inline-flex min-h-[44px] w-full items-center justify-between gap-3 px-3 py-2 text-base transition-colors hover:border-sky-500/70"
        >
          <span>{selectedLabel}</span>
          <span className="text-xs text-slate-400">Pick month</span>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="bottom" align="start" sideOffset={10}>
            <Popover.Popup className="weather-panel-static w-72 p-4 text-xs text-slate-300 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onCalendarYearChange(Math.max(minYear, calendarYear - 1))}
                  disabled={calendarYear <= minYear}
                  className={yearStepperButtonClass}
                >
                  ‹
                </button>
                <div className="text-center">
                  <p className="type-label text-slate-400">Calendar year</p>
                  <span className="mt-1 block text-sm font-semibold text-slate-100">{calendarYear}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onCalendarYearChange(Math.min(maxYear, calendarYear + 1))}
                  disabled={calendarYear >= maxYear}
                  className={yearStepperButtonClass}
                >
                  ›
                </button>
              </div>
              {/* MonthGrid's `panel` paint (2026-12-16). Every month of the calendar year is
                  drawn; one with no reading is disabled. The chosen month now says so to a
                  screen reader (`aria-pressed`), which these cells never did. */}
              <div className="mt-3">
                <MonthGrid
                  label={`Month in ${calendarYear}`}
                  paint="panel"
                  months={monthOptions.map((option) => ({
                    month: option.value,
                    label: option.label.slice(0, 3),
                    disabled: !(calendarMonths.length > 0 && calendarMonths.includes(option.value)),
                  }))}
                  selectedMonth={calendarYear === year ? month : undefined}
                  onSelect={(nextMonth) => {
                    setOpen(false);
                    if (calendarMonths.includes(nextMonth)) {
                      onSelectMonth(calendarYear, nextMonth);
                    } else {
                      onUnavailableSelection();
                    }
                  }}
                />
              </div>
              <div className="weather-surface mt-3 px-3 py-2">
                <p className="type-label text-slate-400">Available range</p>
                <p className="mt-1 text-fluid-sm text-slate-300">
                  {coverageMin && coverageMax ? `${coverageMin} → ${coverageMax}` : "No months available yet."}
                </p>
              </div>
              <Popover.Arrow className="h-3 w-3 translate-y-[1px] rotate-45 rounded-[3px] bg-slate-950/95" />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </Field.Root>
  );
};
