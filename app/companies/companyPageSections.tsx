import { ActionLink, PlainActionLink } from "../components/ui/actionLink";
import { CopyTextButton } from "../components/copyTextButton";
import { companyCalendarPath } from "../../lib/export/calendarFeed";
import { findLeadAnswerForArea } from "../answers/decisionPages";
import { isIndexableAnswerSlug } from "../../lib/seo/indexationPolicy";
import type { CompanyEntry } from "../../lib/companies/companyRegistry";
import { nextReportLine, type CompanyRole } from "../../lib/report/company/companyRoles";
import { DECISION_CONTRACT_LABELS } from "../../lib/report/wording/reportCopy";
import {
  decisionAreaLabel,
  describeRuleChange,
  formatBoundedDecisionAction,
  type BoundedDecisionRule,
} from "../../lib/report/decisions/boundedDecisionRules";
import type { CompanySituation } from "../../lib/report/company/companySituation";
import type { RegimeKey } from "../../lib/types";
import { ConditionIcon } from "../components/ui/conceptIcons";
import { CompanyPositionCharts } from "./companyPositionCharts";

export type WeekConditions = {
  /** The condition itself, for its glyph; the label is its word. */
  regime?: RegimeKey;
  /** The weather word: Sunny, Cloudy, Stormy, Freezing. */
  label: string;
  rationale: string;
  guidance: string;
  recordDateLabel: string;
  /** The same date, ISO, for `<time>` and the page's `dateModified`. */
  recordDateIso: string;
  /** Present when live data is late, so these rules are from a saved reading. */
  savedCopyNotice?: string;
};

const panel = "weather-panel space-y-3 px-6 max-sm:px-0 py-6";

/**
 * This week's conditions, as lines under the page's heading, with the link back to the brief
 * they come from. They were a section of their own headed "This week's conditions: Cloudy"
 * on every company and role page, an `h2` over three lines that were the page's lead
 * (2026-11-11); each page's "Where to go next" carried the brief link at the foot.
 */
export function WeekConditionsLines({ conditions }: { conditions: WeekConditions }) {
  return (
    <>
      {conditions.savedCopyNotice ? (
        <p data-testid="company-saved-copy" className="weather-caveat-band weather-caveat-mark px-4 py-3 text-xs">
          {conditions.savedCopyNotice}
        </p>
      ) : null}
      {/* The condition at the size the brief gives it (2026-12-22). It was bold body text, so
          the one word that changes week to week was the hardest thing on the page to find. */}
      <p className="flex max-w-none flex-wrap items-baseline gap-x-2.5 gap-y-1 text-fluid-base text-slate-200" data-week-condition>
        <span className="sr-only">This week&apos;s conditions: </span>
        <span className="type-stamp weather-tag-placard inline-flex items-center gap-2 text-[1.75rem] leading-none sm:text-[2.125rem]">
          {conditions.regime ? <ConditionIcon regime={conditions.regime} /> : null}
          {conditions.label}
        </span>
        <span>{conditions.rationale}</span>
      </p>
      <p className="text-sm text-slate-200">
        {/* For startups, by name: the page sits under a company that may fund itself from
            revenue, and "written for companies that depend on outside funding" beside
            Microsoft's $60B of free cash flow read as guidance for Microsoft (2026-11-17). */}
        <span className="font-semibold text-slate-100">Whether&apos;s guidance for startups that depend on outside funding:</span>{" "}
        {conditions.guidance}{" "}
        {/* At the end of the guidance it comes from, not on a line of its own: there it
            read as the first item of the role links under it on a company's overview. */}
        <ActionLink href="/" variant="inline">This week&apos;s full brief</ActionLink>
      </p>
      <p className="text-xs text-slate-400">Data as of <time dateTime={conditions.recordDateIso}>{conditions.recordDateLabel}</time>. Conditions are the same for every company.</p>
    </>
  );
}

export function CompanyPositionSection({ company, situation }: { company: CompanyEntry; situation: CompanySituation }) {
  return (
    <section className={panel}>
      <h2 className="text-lg font-semibold text-slate-100">{company.name}&apos;s position</h2>
      <CompanyPositionCharts name={company.name} balance={situation.balance} growth={situation.growth} />
      {/* The figures are what the page has that no other page does, so they take the figure
          face on one ruled sheet (2026-12-22); at body size they read as captions. Cash, debt and
          growth are drawn above it, each against what it is read against (2026-12-23). */}
      <dl className="weather-figure-sheet">
        {situation.figureRows.map((row) => (
          <div key={row.label}>
            <dt className="text-xs text-slate-400">{row.label}</dt>
            <dd className="type-figure text-slate-100">{row.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-slate-400">Worked out from SEC filings for the period ended {situation.asOf}.</p>
      {situation.reading ? (
        <div className="space-y-2" data-testid="company-reading">
          <h3 className="text-sm font-semibold text-slate-100">What that changes</h3>
          {situation.reading.map((sentence) => (
            <p key={sentence} className="text-sm text-slate-300">{sentence}</p>
          ))}
        </div>
      ) : null}
      {situation.restructurings.length > 0 ? (
        <div id="company-restructurings" className="space-y-1" data-testid="company-restructurings">
          <h3 className="text-sm font-semibold text-slate-100">Restructuring filings, last 12 months</h3>
          <ul className="space-y-1 text-sm text-slate-300">
            {situation.restructurings.map((filing) => (
              <li key={filing.url}>
                Filed {filing.filedOn} (8-K item 2.05).{" "}
                <a href={filing.url} rel="noreferrer" className="weather-hit text-[var(--accent-action)] underline underline-offset-4">
                  Read the filing
                </a>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-400">
            Companies file these to report material exit or restructuring costs. Check the filing for details, though it may not say how many people or teams are affected.
          </p>
        </div>
      ) : null}
      <p className="text-xs text-slate-400">{situation.disclaimer}</p>
    </section>
  );
}

/** A role's decisions under the startup week's rules, for the /roles pages. */
export function RoleDecisionsSection({
  role,
  askFor,
  paybackBar,
  rules,
  scores,
  copySummary,
}: {
  role: CompanyRole;
  /** What this role can ask for under this week's conditions (`askForThisWeek`). */
  askFor: string;
  paybackBar: string;
  rules: readonly BoundedDecisionRule[];
  /** This week's scores, which the rule's line is read from. */
  scores: { tightness: number; riskAppetite: number };
  /** Plain-text brief for pasting into Slack or a 1:1 doc; rendered with a copy action when present. */
  copySummary?: string;
}) {
  return (
    <section className={panel}>
      <h2 className="text-lg font-semibold text-slate-100">The decisions in front of {role.label}</h2>
      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-200">
        {role.decisions.map((decision) => <li key={decision}>{decision}</li>)}
      </ul>
      <div className="space-y-1" data-testid="role-ask">
        <h3 className="text-sm font-semibold text-slate-100">What to ask for this week</h3>
        <p className="text-sm text-slate-200">{askFor}</p>
        <p className="text-sm text-slate-300">{paybackBar}</p>
      </div>
      {rules.map((rule) => {
        /* Each general rule beside the answer page that argues it. */
        const answer = findLeadAnswerForArea(rule.area);
        const change = describeRuleChange(rule, scores);
        return (
          <div key={rule.area} className="space-y-1 border-t border-[color:var(--border-faint)] pt-3 text-sm text-slate-200">
            <h3 className="font-semibold text-slate-100">The general {decisionAreaLabel(rule.area).toLowerCase()} rule this week</h3>
            <p><span className="font-medium text-slate-100">{DECISION_CONTRACT_LABELS.action.doNow}:</span> {formatBoundedDecisionAction(rule)}</p>
            {/* The one line that can change the area, beside today's score (2026-12-22): the page
                never printed the scores, so "falls below 44" had nothing to be read against, and
                an area running said when it would restart. The copied summary keeps both. */}
            {change ? (
              <p>
                <span className="font-medium text-slate-100">
                  {change.side === "resume" ? DECISION_CONTRACT_LABELS.reversal.resumeWhen : DECISION_CONTRACT_LABELS.threshold.pauseIf}:
                </span>{" "}
                {change.text}
              </p>
            ) : null}
            {answer && isIndexableAnswerSlug(answer.slug) ? (
              <p>Full answer: <ActionLink href={`/answers/${answer.slug}`} variant="inline">{answer.title}</ActionLink></p>
            ) : null}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3 border-t border-[color:var(--border-faint)] pt-4" data-testid="role-actions">
        {copySummary ? (
          <CopyTextButton
            label="Copy this summary"
            text={copySummary}
            targetId={`role-${role.slug}`}
            compact
          />
        ) : null}
        <ActionLink href="/operate#ops-plan-lines" variant="pill">
          Set alert lines &rarr;
        </ActionLink>
        <ActionLink href="/share#ticket-brief" variant="pill">
          More formats &rarr;
        </ActionLink>
      </div>
    </section>
  );
}

/**
 * The company's planning year: when budgets are set, when the next report is due, and a calendar
 * that carries both. The dates a reader at the company plans around, ahead of anything weekly.
 */
export function CompanyCalendarSection({ company, situation }: { company: CompanyEntry; situation: CompanySituation }) {
  const report = nextReportLine(situation);
  if (!situation.budgetCalendar && !report) return null;
  return (
    <section className={panel} data-testid="company-calendar">
      <h2 className="text-lg font-semibold text-slate-100">{company.name}&apos;s planning calendar</h2>
      {situation.budgetCalendar ? <p className="text-sm text-slate-200">{situation.budgetCalendar}</p> : null}
      {report ? <p className="text-sm text-slate-200">{report}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <PlainActionLink href={companyCalendarPath(company.slug)} variant="ghost">
          Add these dates to your calendar
        </PlainActionLink>
        <p className="text-xs text-slate-400">This is a calendar subscription, so the dates update as {company.name} files.</p>
      </div>
    </section>
  );
}
