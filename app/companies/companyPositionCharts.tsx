import type { CompanyBalance, CompanyGrowth } from "../../lib/report/company/companySituation";
import { ScreenshotCaption } from "../components/screenshotCaption";

/* Ink only: neither a company's cash nor its growth is a condition or a crossed line (§XVI). */
const HELD = ["color-mix(in srgb, var(--app-text) 70%, var(--bg-body))", "color-mix(in srgb, var(--app-text) 36%, var(--bg-body))"];

const heading = "text-sm font-semibold text-slate-100";

/** What the company holds over what it owes, both from zero on one dollar scale. */
function BalanceBars({ balance: { held, debt } }: { balance: CompanyBalance }) {
  const total = held.reduce((sum, part) => sum + part.usd, 0);
  const most = Math.max(total, debt?.usd ?? 0, 1);
  const width = (usd: number) => `${(usd / most) * 100}%`;
  return (
    <div className="space-y-3" data-company-balance>
      <h3 className={heading}>Cash and debt</h3>
      <dl className="space-y-4 text-fluid-sm">
        <div>
          {held.map((part, index) => (
            <div key={part.label} className="flex items-baseline justify-between gap-3">
              <dt className="flex items-baseline gap-1.5 text-slate-300">
                {held.length > 1 ? <span aria-hidden="true" className="inline-block size-2.5 shrink-0" style={{ background: HELD[index] }} /> : null}
                {part.label}
              </dt>
              <dd className="shrink-0 font-semibold tabular-nums text-slate-100">{part.value}</dd>
            </div>
          ))}
          <div aria-hidden="true" className="mt-1.5 flex h-4 gap-0.5 border-l border-[color:var(--app-text)]" data-held-bar>
            {held.map((part, index) => (
              <span key={part.label} className="h-full" style={{ width: width(part.usd), background: HELD[index] }} />
            ))}
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-slate-300">{debt?.label ?? "Debt"}</dt>
            <dd className={debt ? "shrink-0 font-semibold tabular-nums text-slate-100" : "text-slate-400"}>
              {debt?.value ?? "We didn't find a figure in its filings"}
            </dd>
          </div>
          {debt ? (
            <div aria-hidden="true" className="mt-1.5 h-4 border-l border-[color:var(--app-text)]" data-debt-bar>
              <span className="block h-full" style={{ width: width(debt.usd), background: HELD[0] }} />
            </div>
          ) : null}
        </div>
      </dl>
    </div>
  );
}

const TICKS = [-0.5, 0, 0.5, 1, 1.5, 2];

/** Every company on the list as a line at its growth, with this one and the median named. */
function GrowthStrip({ name, growth: { value, label, others, median } }: { name: string; growth: CompanyGrowth }) {
  const low = Math.min(0, value, ...others) - 0.03;
  const high = Math.max(0.5, value, ...others) + 0.03;
  const share = (growth: number) => ((growth - low) / (high - low)) * 100;
  /* A label slides back by its own share of its width, so neither end can hang off the strip. */
  const at = (growth: number) => ({ left: `${share(growth)}%`, transform: `translateX(-${share(growth)}%)` });
  return (
    <div className="space-y-3" data-company-growth>
      <h3 className={heading}>Revenue growth, latest quarter vs. a year earlier</h3>
      <div className="text-fluid-sm tabular-nums">
        <p className="relative h-6 max-w-none">
          <span className="absolute whitespace-nowrap font-semibold text-slate-100" style={at(value)}>{name} {label}</span>
        </p>
        <div aria-hidden="true" className="relative h-9 bg-[color:var(--bg-nested)]">
          {others.map((growth, index) => (
            <span key={index} className="absolute inset-y-1.5 w-0.5 -translate-x-1/2 bg-[color:var(--app-text)] opacity-35" style={{ left: `${share(growth)}%` }} data-other-growth />
          ))}
          <span className="absolute -bottom-1.5 top-1/2 w-px -translate-x-1/2 bg-[color:var(--app-text)]" style={{ left: `${share(median.value)}%` }} />
          <span
            className="absolute -top-1 bottom-0 w-1.5 -translate-x-1/2 bg-[color:var(--app-text)] outline-2 outline-[color:var(--bg-nested)]"
            style={{ left: `${share(value)}%` }}
            data-company-growth-mark={label}
          />
        </div>
        <p className="relative mt-1.5 h-6 max-w-none text-slate-300">
          <span className="absolute whitespace-nowrap" style={at(median.value)}>Median of the {others.length + 1} companies {median.label}</span>
        </p>
        <div aria-hidden="true" className="relative h-4 text-fluid-nano text-slate-400">
          {TICKS.filter((tick) => tick >= low && tick <= high).map((tick) => (
            <span key={tick} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${share(tick)}%` }}>{Math.round(tick * 100)}%</span>
          ))}
        </div>
      </div>
      <p className="text-xs text-slate-400">Each line is one of the companies we list.</p>
    </div>
  );
}

/**
 * Cash against debt, and growth against the other companies on the list (2026-12-23). Both were
 * boxes of the same size as every other figure on the page, so a reader did the comparing.
 *
 * The drawings compare and say nothing more: the page prints no judgment of a company's health
 * (`companySituation.ts`), and a longer bar is not called good or bad here either.
 */
export function CompanyPositionCharts({ name, balance, growth }: { name: string; balance: CompanyBalance; growth: CompanyGrowth | null }) {
  return (
    <figure className="m-0 space-y-4 pb-3" data-company-charts>
      <div className="weather-switch items-start gap-x-10 gap-y-8 [--col-min:20rem]">
        <BalanceBars balance={balance} />
        {growth ? <GrowthStrip name={name} growth={growth} /> : null}
      </div>
      <ScreenshotCaption />
    </figure>
  );
}
