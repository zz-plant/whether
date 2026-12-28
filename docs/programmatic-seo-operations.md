# Programmatic SEO operations runbook

> **Scope decision (2026-08-29, from ~~`docs/archive/product-marketing-review-2026-08-29.md`~~).** SEO is no
> longer resourced as a growth channel in its own right. The corpus stood at 11 answer pages and 2
> resource articles; that will not compound, and the fix is not to relax the thin-page guardrail,
> which is correct and protects the brand more than the pages would earn. The answer corpus has
> since grown to 21 decision-query pages (2026-11-02) by adding the backlog clusters below
> (pricing, layoffs, retention vs acquisition, bridge rounds, compensation, international
> expansion, vendor consolidation) on the same bounded-decision template.
>
> What stays: **decision-query answer pages** — "should we hire engineers right now" and its
> neighbours. Those are the pages where the live posture makes the page non-thin automatically, which
> is a durable advantage a static competitor cannot copy, and they satisfy this runbook's own quality
> gates by construction.
>
> What is deprioritized: concept-explainer pages, resource-pillar breadth, and any page whose value
> does not change when the call changes. The effort those would take goes to the share loop
> (`lib/export/briefPermalink.ts`) instead, which is better matched to a weekly-ritual product.
>
> The sequence below still governs any page that *is* built.

This runbook codifies the repo-standard sequence for scaling SEO without weakening decision transmission:

1. Expand high-intent decision-answer coverage.
2. Score answer pages before launch with quality gates.
3. Generate fresh payload artifacts and refresh queue weekly.
4. Flag sustained low-conversion pages for merge/prune review.
5. Keep every secondary/programmatic page linked back to the Weekly Brief.

## Strategies most likely to succeed in this repo

Prioritize these in order. They are aligned to Whether's core loop (`signals -> posture -> decision -> artifact`) and current quality gates.

### 1) Build intent clusters around bounded operator decisions

Focus page generation on concrete operator questions that imply an action now, a trigger, and a reversal condition.

- Preferred page shape: **question -> current posture -> action this week -> what flips the call**.
- Preferred intents: budget tightening/loosening, hiring pace, pricing changes, GTM efficiency thresholds, runway guardrails.
- Avoid pages that only explain macro concepts without an operator action.

Why this works here:
- It matches existing answer-page semantics and avoids thin SEO pages.
- It reuses the same decision language operators already see in `/` and `/resolve`.

### 2) Reuse canonical evidence and trust metadata on every generated page

Ensure each programmatic page carries freshness, provenance, and degraded-state markers using the same data model as the weekly brief.

- Include capture timestamp and source continuity in the rendered page contract.
- Block indexing when freshness/provenance gates fail.
- Show compact trust signals inline (not long method copy).

Why this works here:
- Trust consistency improves conversion and lowers re-litigation risk in meetings.
- It reinforces existing guardrails in SEO payload generation and index eligibility.

### 3) Generate fewer pages, but with higher decision delta density

Prefer smaller, higher-intent clusters over wide long-tail expansion.

- Prioritize terms where users are making immediate operating decisions ("freeze hiring now?", "raise burn cap?", "cut CAC target?").
- Prune or merge pages with persistent low conversion or duplicate intent.
- Keep per-page copy compressed for screenshot/copy/share use.

Why this works here:
- It improves decision transmission and artifact quality.
- It reduces new-system overhead and content freshness risk.

### 4) Treat weekly refresh and stale-page suppression as revenue-critical

Operationalize a weekly runbook so stale decision pages do not stay indexed.

- Run artifact generation and refresh queue updates every week.
- Fail fast on stale payloads or missing trust contract fields.
- Add merge-or-prune reviews for pages that miss conversion thresholds across multiple cycles.

Why this works here:
- This product's value is time-sensitive; stale advice erodes trust quickly.
- Existing scripts already support this workflow.

### 5) Design internal links for decision progression, not content sprawl

Use link architecture that moves readers toward action and the canonical weekly artifact.

- Link from each answer page to:
  - the relevant weekly brief section,
  - the matching `/resolve` role view,
  - the operational guardrail page in `/operate` when applicable.
- Keep one clear next action CTA above the fold.
- Avoid unrelated "related articles" grids that diffuse operator intent.

Why this works here:
- It improves conversion from search landing -> decision artifact -> reusable meeting output.

### 6) Measure success with decision metrics, not only traffic metrics

Track outcomes that reflect operator action, not just impressions.

- Primary: brief click-through, copy/export actions, return cadence, and decision-page to weekly-brief transition rate.
- Secondary: qualified organic sessions and rank coverage.
- Guardrail: stale-page index share should trend toward zero.

Why this works here:
- A lower-traffic page that drives operating decisions is more valuable than a high-traffic explainer.

## 90-day implementation sequence

1. **Weeks 1-2:** map top operator-intent clusters to existing answer-page templates and identify thin/duplicate pages.
2. **Weeks 3-4:** tighten contracts (freshness/provenance/noindex reasons) and enforce launch-readiness failures.
3. **Weeks 5-8:** expand only high-intent clusters with bounded-rule copy and strict internal-link progression.
4. **Weeks 9-12:** prune/merge underperformers and rebalance generation toward conversion-positive clusters.

## Start-here backlog (highest-confidence opportunities)

Use this shortlist before creating any additional long-tail pages.

| Cluster | Example query intent | Recommended page/output contract | Primary CTA |
| --- | --- | --- | --- |
| Hiring pace | "Should we freeze hiring this quarter?" | Current posture + role-specific action + trigger + reversal condition + citation timestamp | Go to `/operate` hiring guardrails |
| Burn discipline | "How much should we cut burn now?" | Bounded burn action with threshold bands and explicit revisit date | Open weekly brief decision delta on `/` |
| GTM efficiency | "Should we prioritize efficiency over growth?" | Current efficiency/growth call + threshold that flips posture + what to pause | Go to `/resolve` role lens |
| Pricing posture | "Can we raise prices in this macro regime?" | Action now + customer risk trigger + rollback condition + source freshness | Copy/share weekly posture artifact |
| Runway planning | "How many months runway should we target now?" | Target runway band + assumptions + reversal trigger + source confidence | Open operator checklist in `/operate` |

All five backlog clusters now have at least one answer page (2026-11-02): hiring pace
(`should-startups-hire-engineers-right-now`, `should-we-freeze-or-selectively-hire`), burn
discipline (`when-should-startups-cut-burn`), GTM efficiency
(`how-fast-should-we-scale-go-to-market`), pricing posture
(`should-startups-raise-prices-now`), and runway planning
(`how-much-runway-should-we-have-before-we-raise`). The adjacent clusters — retention vs
acquisition, bridge rounds, layoffs, compensation, international expansion and vendor
consolidation — were added in the same pass, each mapped to the bounded-decision contract.
The next candidates are deeper variants inside a cluster (e.g. segment-level pricing, down vs
bridge terms) rather than new top-level questions.

Selection rule:
- Expand a cluster only when it can map to the bounded-decision contract above.
- If intent cannot produce an action + threshold + reversal condition, merge it into an existing page instead of launching new URLs.

Per-page depth (2026-11-02): an answer page also carries `watchouts` (the common ways the
decision goes wrong) and `faq` (page-specific questions, distinct from the weekly payload). Both
are optional in `lib/answerContentSource.ts` and render on the page and in its `FAQPage` node.
They exist so a page is not a template body with a swapped title: a new page should add at least
two watchouts and one page-specific question that a sibling page would not answer the same way.

A page's own reading (2026-12-15): `liveSection` names one block of the week's data that the page
prints under its answer and `get_answer` returns as `reading` (`lib/answers/answerReading.ts`):
`conditions-run` (how long earlier stretches of the current conditions lasted and what followed,
from the month-end record), `rates` (the short rate, the 2-year and 10-year yields and the scores
they feed), and `seed` / `series-a` (the stage's guidance from the Weekly Brief's stage switch and
the runway planner's band for that stage). Four pages use it, each a different block, so a
question the funding-climate or raise page answered in passing has its own page with its own
data. A question with no new data behind it goes into a sibling's `askedAs` instead: "how many
months of runway do startups need" joined the runway page, and year-tagged questions ("startup
hiring outlook 2027") got no page, since a dated title goes stale and every title already
carries its "(updated Mon YYYY)" marker.

## Distinctness audit: count distinct bodies before generating URLs

Before generating one page per record from any dataset, group the candidate page
bodies by whatever drives them and count how many are actually distinct. A record
count is not a page count.

**Worked example (Aug 2026).** `data/summary_archive.json` holds 432 weekly
summaries spanning 2018–2026, which looks like 432 publishable weekly briefs. It
is not. Every rendered field — `climate`, `recommendedMoves`,
`executionPriorities`, `watchouts`, `planningLanguage`, `executionConstraints`,
`guidance` — is a pure function of `regime`, and only three regimes ever occur in
that range. Across 432 weeks there are **3 distinct bodies**. The only per-week
variation is the date and four rate values.

Publishing that as 432 URLs would have been the textbook thin-template pattern,
and the resulting sitewide quality signal would have dragged down the pages that
do carry distinct content.

What was built instead:

- **Aggregates, not records.** `/history/[period]` publishes 81 pages (16 yearly,
  65 quarterly) that *derive* content the individual records do not contain —
  regime mix, posture transitions inside the period, and sample counts. Each page
  is distinct because the aggregation is distinct, not because the source rows are.
- **Frozen live briefs, not simulated history.** `/brief/[week]` freezes the live
  weekly brief, whose per-week content (decision deltas, numeric thresholds,
  evidence) genuinely varies. The corpus grows one real page per week via
  `bun run brief:freeze` rather than being backfilled from templates.

Rule: **if N records collapse to K distinct bodies, you have at most K pages —
aggregate the rest or don't ship them.** Run the count before writing the route.

## Review checklist for each new programmatic page

Ship only when all checks pass:

0. **Distinctness:** the generating dataset was grouped and counted, and the page count does not exceed the number of distinct bodies (see the distinctness audit above).
1. **Decision transmission:** operator can answer "what should I do this week?" in under 60 seconds.
2. **Bounded rule:** page contains action, trigger, and reversal condition.
3. **Trust compactness:** freshness/provenance/confidence/fallback are visible in-line or one click away.
4. **Artifact readiness:** page has screenshot-safe summary bullets and copyable decision text.
5. **Canonical progression:** page links to `/` and the relevant `/resolve` or `/operate` destination.
6. **No thin duplication:** page has distinct intent and does not restate nearby content without added decision value.

Failure policy:
- Any failed check should set `noindex` until resolved.
- Two consecutive low-conversion or low-distinctness reviews should trigger merge-or-prune.

## Commands

```bash
bun run seo:answers:launch-readiness
bun run seo:corpus-audit
bun run seo:weekly-runbook
bun run brief:freeze
bun run brief:redo 2026-w52
bun run archive:index
```

## Notes

- `seo:answers:launch-readiness` fails if any answer page cannot pass baseline completeness/trust/uniqueness checks.
- `seo:corpus-audit` is the traffic-independent structural check: duplicate enduring answers and thin onward-link depth fail; missing watchouts, page questions or `updatedAt` warn. Run it quarterly and before a corpus expansion.
- `seo:weekly-runbook` generates payload artifacts, refreshes page metrics from telemetry, then generates the refresh queue/status artifacts, and freezes the current week's brief. The metrics step runs before the queue because the queue ranks pages against whatever metrics file is on disk. It is skipped without Cloudflare credentials (the queue still runs, reading a missing file as "no metrics yet"); if it fails with credentials present, the runbook stops rather than ranking pages against metrics it could not refresh. See `docs/seo/refresh-loop.md`.
- `brief:freeze` appends the current ISO week to `data/published_briefs.json`. It refuses to run on a degraded snapshot and never rewrites an existing week without `--force`, because a published brief that silently changes is not citable.
- `brief:redo <week>` downloads the Treasury file saved with a published week, checks its hash and scores the week again. For a week with no saved file, pass one: `--file <Treasury CSV>`. It refuses a week that an earlier engine scored.
- `archive:index` regenerates the `/history/[period]` period index from the summary archive. Run it after the summary archive changes.
- Refresh queue records include `merge-or-prune-candidate` when high-intent pages underperform conversion targets for multiple evaluations.
