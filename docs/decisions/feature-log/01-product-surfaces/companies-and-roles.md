<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: company and role pages

`/companies/*` and `/roles/*`.

### The company-role and role-stage cross-product is retired (2026-12-13)

`/companies/<company>/<role>` and `/roles/<role>/<stage>` were deleted; both shapes 308 to their
hub (`/companies/<company>`, `/roles/<role>`), and the company rule spares `calendar.ics`, which is
a real route under the same shape. Three facts made the call: the 2026-12-08 Search Console read
found ten soft 404s, mostly on these pages, and no clicks across the whole indexed corpus; the
sitemap had already stopped submitting them; and neither family carried a way to subscribe.

What was kept is the part with a reader: `/companies`, `/companies/<company>`, `/roles` and
`/roles/<role>` now carry the Monday email form (`app/components/mondayCallCta.tsx`,
`SubscribeForm` inline), so a hub that has just told someone what the week means offers the weekly
ritual instead of a link to another page of the same kind. The company hub keeps its filing,
position and calendar sections and the role hub its decisions, rules and questions; the
role-specific planning note, the next-links carousel and the stage section went with the pages that
rendered them.

`formatLandingPathsLine` (`lib/telemetry/activationFunnelReport.ts`) answers whether a hub earns its
keep: the stored weekly record now carries visits, returns and subscribes per arrival path, and
`/trust` prints the ranked line beside the returns count. It is still events, not people — one
browser can visit a page twice and a subscribe is counted on the page whose form sent it.

### 1.1.22c Guidance by company and role (2026-11-04)

`/companies`, `/companies/<company>` and `/companies/<company>/<role>`: this week's conditions, the
role's decisions and rules, and what the company has filed. A pilot of 50 companies and 6 roles
(`lib/companies/companyRegistry.ts`), because mass-produced pages that add little can cost a whole
site its standing. Grow it only after these are indexed and earn clicks.

- **Pages read and never fetch.** The daily cron stores 8 companies' figures a run
  (`refreshCompanyFilings`), and `data/company_filings.json` is the floor
  (`bun run companies:snapshot`). A refusal or an outage keeps the last good figures.
- **A reading only where it cannot be a judgment** (`buildCompanySituation`): free cash flow positive,
  and debt net of what the company holds under three years of it. Otherwise the figures stand alone
  with no sentence saying why. No company page speaks of runway. The reading compares growth with the
  list's median rather than saying what growth does for new work, and the week's guidance is labelled
  as written for companies that depend on outside funding.
- **Indexing:** a page is indexed and in the `companies` sitemap only with a filing inside 200 days,
  and its robots tag also needs a current week's call.
- **Debt** is the balance sheet's own where it has a debt line, a reported zero included. Otherwise
  it falls back to the last figure on file in the year before, and prints nothing when none is on
  file: Oracle and Target read as owing nothing until this.
- **A saved reading says so.** When live data is late the conditions section prints the saved-copy
  banner, since a robots tag protects search results and not a reader following a link.
- **For the people doing the work (2026-11-05).** Six roles, each with its own decisions and what to
  ask for this week (`lib/report/companyRoles.ts`), inside the published rules. Pages add R&D, stock
  pay and a dated budget calendar. A restructuring filing (8-K item 2.05) in the last 12 months prints
  with its date and a link. A company with none prints nothing, because that says nothing either way,
  and no page predicts layoffs, scores risk, or speaks to the company's stock.
- **Measured page by page** (`ContentMeasurementTracker`), so growing the list rests on which pages
  earn visits. Each page declares a `WebPage` about the company, with no review or rating.
- **Built around the company's planning year (2026-11-17).** A role page asked "what to ask for this
  week" and answered with the startup call, which a reader at Microsoft does not plan by; the pages
  were 89–93% the same words. A role page now leads with the company's calendar (next fiscal year,
  budget season as its four months before, the next report's due date at 40 days after a quarter and
  60 after the year), then what the role brings to planning, to a 1:1 and to the next report. The
  planning line quotes R&D against revenue growth, or a restructuring filing first
  (`PlanningPressure` in `companySituation.ts`), and is left out when the filings carry neither. Each
  role's lines are `CompanyRole.planning`. The page copies as a plain planning note
  (`buildPlanningNote`), and `/companies/<company>/calendar.ics` subscribes to the dates
  (`buildCompanyCalendarFeed`). The startup week follows as "This week's market", labelled as
  guidance for startups, its rules as one line each with the answer that argues them; their pause and
  restart scores stay on the answer pages, since they are a startup's lines.

### 1.1.22d Guidance by role, with no company (2026-11-05)

`/roles` and `/roles/<role>`: this week's conditions, what the role can ask for, the general rules, and
questions to ask leadership with what the first answer means (`lib/report/leadershipQuestions.ts`).
Most tech workers are at private companies with nothing filed, so the question stands in for the
filing. `/roles/<role>/<stage>` adds the stage's own rule and what it means for a request
(`lib/report/roleStages.ts`), for 40 more pages, which is what serves workers at a private company of a
known stage. Ten roles (`ROLES`); support, recruiters, finance and IT and security stay off the company
pages (`onCompanyPages: false`), since each role there is 50 more URLs. A page is noindexed while the
week's call is stale, and the questions copy as one message.

**The questions that come with the work (2026-11-05)** (`lib/report/workQuestions.ts`). `/roles` prints the
questions written for this week's conditions, one per seat at a typical stage. Engineering, product and
finance role pages print their own seat's question where it has one. The engineering and product manager
pages add eight work situations, with what you're asking and what you're being asked, and the second
half copies as a list. The questions are written examples, and the section says they are not quotes or
survey results. A question links to a tool only where that tool works on it: the payback section of the
runway planner, the stress test's more reversible version, or `/decisions`, which compares a recorded
decision with today's conditions. No tool says whether finished work paid off, so that question prints alone.
