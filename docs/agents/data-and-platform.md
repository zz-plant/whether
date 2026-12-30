# Data sourcing & platform readiness

## Data and provenance requirements
- Surface freshness (timestamp) and source metadata for fetched series.
- Distinguish live, snapshot-backed, and fallback/degraded source modes instead of collapsing all non-live data into one state.
- Prefer explicit source URLs in metadata objects and/or comments.
- Avoid silent fallbacks; return debuggable errors when data is missing.
- Keep snapshots/cache artifacts clearly named and documented in nearby docs.

## Platform readiness guidance
- Isolate external API calls behind small client interfaces.
- Refresh materialized signal models by per-signal cadence when they are missing or due, not only on cold start.
- Keep transform logic runtime-portable (Node today, edge/serverless-friendly tomorrow).
- Avoid Node-only APIs in shared logic unless intentionally server-only.

## FRED: API path and vintages

`lib/fred.ts` reads FRED two ways. Without a key it fetches the chart export
(`fredgraph.csv`), as it always has. With `FRED_API_KEY` (a Worker secret or an environment
variable) `fetchFredRows` asks the FRED API for JSON, and can ask for a **vintage**:
`fetchFredRows(fetcher, "UNRATE", { asOf: "2024-03-31" })` returns the series as it was known on
that date (ALFRED `realtime_start`/`realtime_end`). A vintage request without a key throws rather
than returning today's revision, because a revised number presented as what was known then is
the one provenance error this product cannot afford. An API failure on a non-vintage read falls
back to the CSV export with one redacted warning; the key never appears in a URL that is logged
or an error that is thrown.

The two paths mark a missing observation differently, and the CSV export changed its mark. The
API sends `"."`; the export used to, and now leaves the field empty. `isMissingFredValue` in
`lib/fred.ts` is the one guard, and every parser — the client's CSV and API readers and the
archive generators' shared `parseSeries` in `lib/summary/regimeArchiveContext.ts` — goes through it,
because `Number("")` is `0` and a parser that only checks for `"."` reads a market holiday as a
zero print. That is how seven month-end Treasury records shipped with every yield at 0, and ~160
holiday VIX closes sat at 0 in the veto's trailing mean, until 2026-09-14. A holiday stays in a
generator's series as a null point, so a period that ends on one resolves to the last real close.

Vintages are not yet stored. The time machine still reconstructs months from today's series;
the next step is a design note on carrying a vintage date per observation so `/history` can say
what a month's call was made on.

## Market data provider

`lib/saasMultiples.ts` computes the SaaS comps median (`/comps`, `/api/comps`, the `get_comps` tool)
from a chain of providers, each behind a small client in `lib/marketData/`. The first to read at
least half the basket answers, and the snapshot's `source` names it; that is the provider the page's
"As of [date], from [source]" line credits.

1. **Alpha Vantage** (`ALPHA_VANTAGE_API_KEY` set). OVERVIEW reports EV/Revenue and growth directly,
   but the free tier allows 5 requests a minute and 25 a day
   (`docs/research/2026-09-03-alternative-data-endpoints.md`), so it refuses most of a basket fetched
   at once and hands over to EDGAR. Unset in production.
2. **SEC EDGAR filings and Cboe delayed prices** (`sec-cboe`, the default). `secEdgar.ts` reads each
   company's XBRL company facts (`data.sec.gov/api/xbrl/companyfacts/CIK##########.json`, with a
   User-Agent naming the site and a contact, as SEC's fair-access policy asks) and derives trailing
   four-quarter revenue, latest-quarter growth year on year, cash with short-term investments, debt
   (convertible notes included, leases not) and shares outstanding. A fiscal fourth quarter is the
   10-K's year less its three quarters; a company whose latest quarter is more than 200 days old has
   stopped filing and reads as missing. `cboe.ts` prices each company from Cboe's public
   delayed-quote file (`cdn.cboe.com/api/global/delayed_quotes/quotes/<SYMBOL>.json`), no key.
   EV/Revenue is (price × shares + debt − cash) / trailing revenue. Checked against Yahoo's own
   figures on 2026-10-09: revenue, growth and cash matched for all fourteen companies, and the basket
   median was 8.9x on both.
3. **Yahoo Finance** (`yahoo.ts`). quoteSummary now answers 429 to a request without a browser user
   agent and 401 "Invalid Crumb" without a session, so the client mints one — the cookie
   `fc.yahoo.com` sets, then a crumb from `query2.finance.yahoo.com/v1/test/getcrumb` — caches it in
   KV for twelve hours, and on a 401 mints one fresh session and retries only the refused symbols.
   Market cap is Yahoo's `marketCap`, which covers every share class; `sharesOutstanding` counts one,
   which understated Atlassian by a third.

When no provider answers, `fetchSaaSValuations` throws `QuoteSourceUnavailableError` with each
provider's reason and `/api/comps` answers its documented 503. A provider that knows none of the
companies counts as down, not as an empty basket.

**Caches, all in `WHETHER_DURABLE_KV`.** The basket snapshot for an hour (`comps:basket:v1`), so the
page, the API and the tool share one upstream read; each company's derived filing figures for twelve
hours (`comps:sec:v1:<cik>`), not the multi-megabyte filing; the Yahoo session for twelve hours.
A refusal is never cached.

**Why not Yahoo first, and why not Stooq (checked 2026-10-09).** From a remote Worker session on
Cloudflare's network, EDGAR, Cboe and Yahoo's cookie-and-crumb flow all answered for the whole
basket; from a residential connection Yahoo refused the crumb itself with 429. Yahoo is unofficial
and blocks by address without notice, so it is the fallback. Stooq's CSV quote endpoint answers 404
and its history download now serves a JavaScript proof-of-work page, so it is not a source.

**The basket lost Confluent.** IBM's acquisition closed and Confluent deregistered (Form 15, March
2026); no provider had a quote for it, and the page was listing a company that no longer trades.

## Ingest coordinator

**`/api/health` reports degraded feeds (2026-10-13).** It used to ask only whether a report
loaded, and a report built from stale inputs loads: it said "ok" while `/trust` read
"Treasury · Stale · 14h old". It now lists every live source `/signals` counts as degraded
(`listDegradedLiveSources`, `lib/report/data/sourceHealth.ts`) under `degradedSources`, each with a
`state`: `stale` (past its window), `unconfirmed` (no fetch on record) or `cached` (a fallback
inside its window). `staleSources` is the `stale` subset. Any entry makes the overall status
`"degraded"` (HTTP 200). `dependencies.dataFreshness` is `stale`, `ok`, or `unknown` when no
report loaded. `bun run smoke:prod` fails on `"degraded"` and names the feeds, and
`whether doctor` reports it as a warning.

**Two freshness checks, because readers and the alarm see different data (2026-10-13).** The
source rows follow the stored `OperatingSnapshot`, which only the scheduled cron writes (02:00
UTC daily), so Treasury's window is the ingest cadence's 26h: a 6h window called every healthy
afternoon stale. The coordinator's hourly alarm refreshes the materialized model behind the
snapshot, and nothing republishes the snapshot from it, so the source rows cannot see a stopped
alarm. `dependencies.ingestModel` (`ok` / `stale` / `unknown`, with `ingestModelAsOf`) judges the
model's `asOf` against `INGEST_MODEL_STALE_AFTER_MS` (6h, `lib/ingestion/cadence.ts`); stale is
also `"degraded"`. #1587 and #1586 each fixed one of these by breaking the other. Treasury's 26h
is calendar hours, not business hours: the cron runs every day, and counting business hours let a
Friday fetch read "fresh" on Monday with three runs missed.

**Operational state is part of the health payload (2026-12-20).** `/api/health` also exposes the
active `ingestionStore` (backend, `sqlite`/`kv` storage mode, model and snapshot state, next alarm,
and whether a legacy KV model was migrated), `decisionEventLog` (backend and latest index),
`runOutcomes` for every scheduled lane (`ok` / `failing` / `overdue` / `never`, with duration and
age), and the last `homePageCache` observation (strategy, outcome, cache key). `searchEngineNotice`
(2026-12-29) is `off` where `INDEXNOW_KEY` is unset: the daily step that tells Bing which pages
changed then sends nothing and still passes. Production sets the key in `cloudflare.config.ts`; it
is public, and its file is `public/<key>.txt`, at the root because IndexNow lets a key cover only the
folder its file sits in. `searchEngineNoticeSent` is when a batch was last accepted and how many
pages it named. `/signals`' scheduled
runs section falls back to the KV-backed latest outcomes when the Analytics Engine read is not
configured or unavailable, so automation stays observable without a telemetry token.

**It installs its env (2026-10-13).** The object is an entry point like the fetch and scheduled
handlers, and may run in an isolate neither has primed. Its constructor ignored `env` until
2026-10-13, so the hourly alarm's ingest read no `FRED_API_KEY` through `readSetting`; in
production every feed sat at the 02:00 cron's fetch all day ("Treasury · Stale · 14h old" on
`/trust`). It calls `installBindings(env)` now, and `tests/worker/ingestCoordinator.test.ts` holds it.
Any new Durable Object or Workflow that calls into `lib/` does the same. A Workflow also takes its
steps from `stepsWithBindings` (`worker/workflows/stepsWithBindings.ts`): Cloudflare calls a step's
body outside the request context, so with the plain `step` nothing is bound inside it.

`worker/ingestCoordinator.ts` is a SQLite-backed Durable Object that owns the materialized
model, the refresh lock, and an hourly alarm that ingests due families. It replaces KV's
best-effort lock (two isolates can win the same expired lock) with real mutual exclusion and
moves refresh off the request path entirely. Promoted to production
(`WHETHER_INGEST_COORDINATOR=1`); `lib/ingestion/durableStorageStore.ts` is the store the object
runs against and `lib/ingestion/coordinatorStore.ts` the Worker-side client. Invariants 1, 1b,
and 1c describe the behavior it must keep.

## Regime history Workflow

`worker/workflows/regimeHistoryRefresh.ts` rebuilds the regime archive from FRED's full history and
lands every file that changed behind one pull request on `automation/regime-archive-rebuild`: the
summary archive, the month rail, the homepage's four weeks, the Time Machine cache, the calibration extract and the `/history` index. It runs the generators'
own code (`lib/summary/regimeArchiveRebuild.ts` over `regimeArchiveFiles.ts` and
`regimeArchiveReplay.ts`), reads the base branch at one commit and commits on top of that same
commit, never over the series bundled into the running deployment. The daily 02:00 UTC cron starts
it; it opens a pull request on Tuesdays, or on any day a month-end the base lacks appears on FRED.
Until 2026-11-03 it only copied the KV month in progress into the month rail, which
`tests/lib/summary/summaryDerivedHistory.test.ts` rejects whenever the archive does not have that month yet.
Promoted to production (`WHETHER_HISTORY_WORKFLOW=1`); needs `GITHUB_TOKEN`.

## Brief freeze Workflow

`worker/workflows/weeklyBriefFreeze.ts` appends this week's brief to `data/published_briefs.json`
behind a pull request, from inside Cloudflare. The routine it stands in for ran in a sandbox whose
egress proxy denies FRED, so every run failed before it had a week to write. The record comes from
`lib/report/brief/publishedBriefRecord.ts`, which `scripts/freezeWeeklyBrief.ts` also uses, and passes
`assessPublishReadiness` before anything is built; a week that is not publishable makes the first
step throw, and the platform retries it hourly up to five times. A week still missing after Monday is
tried again by every later night's daily run (`isBriefFreezeDue`), and an open pull request without a
passing branch build gets a new commit on today's main, because nothing rebuilds the old one. A pull
request a person closed is left closed. The archive is append-only at the
merge: a slug the base branch already carries is left exactly as it is. The week is the one the run
happens in; Monday's reading is from the week before and keeps its own date. Promoted to production
(`WHETHER_BRIEF_FREEZE_WORKFLOW=1`); needs `GITHUB_TOKEN`, which it checks before the live
read rather than after it, so the flag and the secret can be set in either order when the lane is
promoted. Checklist: `docs/cloudflare-deployment-runbook.md`, "Promoting the brief freeze to
production".

## Backups and browser checks

Since 2026-12-24 the daily run copies `WHETHER_DURABLE_KV` to the private `whether-backups` bucket
(`lib/backup/savedDataBackup.ts`). It copies every key except the prefixes in `REBUILT_PREFIXES`, so
**a new kind of record is backed up without being added anywhere**. Add a prefix to that list only
when the site can fetch or work the records out again. The copies hold subscribers' addresses: keep
them, and anything read from them, out of logs, errors, fixtures and pull requests. Restoring:
runbook, "Backups".

The same run reads what two outside checks found when they opened the site in WebKit and in Safari
(`lib/delivery/browserChecks.ts`, `upkeep/browser-check/README.md`). `upkeep/browser-check/` deploys
as its own Worker and is not part of the site's bundle.

## Source files for a published week

Since 2026-12-22 the freeze also keeps the file a week's rates can be checked in
(`lib/report/brief/briefSourceData.ts`): Treasury's own daily rates CSV for the year, fetched when the week
is published, stored in the `whether-source-data` R2 bucket under `weeks/<slug>/<sha256>.csv` and named
in the week's record as `sourceFiles`. `/brief/<week>` links it, `/brief/<week>/source/<file>` serves
it, and `bun run brief:redo <week>` downloads it, checks its hash and scores the week again.

A file is kept only if the rates in it score the week to the record's own numbers. If it does not, or
cannot be fetched or stored, the week is published without one and the `brief-source-file` row and
notice say why. No later run adds a file to a published week, and none may be added by hand: a file
fetched afterwards is what the source says now, not what the week was published with. The weeks up to
2026-w51 have none, and their pages say so.

What may be copied was read from each publisher's terms on 2026-12-22. Read them again before adding a
source:

| Source | Used for | Terms | So |
| --- | --- | --- | --- |
| US Treasury daily rates | all three rates both scores start from | US government work; no reuse restriction found on its site | copied |
| FRED (site and API) | usual route for the same rates, the VIX and the index | bars storing, caching or archiving any of its content, or passing on a stored copy, without written consent | never copied into the bucket |
| Cboe (VIX) | the volatility points in risk appetite | redistribution needs its approval | linked; the closes used are in the record |
| Chicago Fed (NFCI) | the credit points in funding pressure | republication needs written permission | linked; the value used is in the record |

So the saved file is usually not the response the scorer read, because the live read prefers FRED.
Page copy says what is true of it (Treasury's file, saved at publication, whose rates are the week's)
and nothing more. The bucket's lock can be lifted by whoever owns the account, so no copy may say the
files cannot change; the hash in the repository is what a reader can hold the file to.

## Pages that repeat each other

On Tuesdays the daily run reads the site's own pages in process and compares what they say
(`lib/copy/repeatedPages.ts`). A page that shares half its sentences with one other page, word for
word or reworded, is emailed to the owner once. Pages filled from a template (companies, briefs,
history, signal scenarios) are left out, and so is a sentence that more than three pages carry, like
the week's reading on every answer page. A copy pasted onto four pages would pass for such a block. Workers AI's `@cf/google/embeddinggemma-2` does the
comparing, on production only, and is the site's only use of the `AI` binding: **no page, brief or call
is written by a model**. `bun run audit:near-duplicates -- --copy` asks the same question sentence by
sentence, on a local model, before a page ships.

## Retrieval telemetry (2026-12-25)

Public taxonomy pages under `/answers/*`, `/signals/*` and `/companies/*` write a closed `retrieval` event from `worker/index.ts` (`lib/telemetry/retrievalTelemetry.ts`): normalized path, family, hub/leaf, actor class (human, live-fetcher, search-index, training, monitor, unknown), the provider token claimed by the User-Agent, whether the caller's address matched that provider's configured CIDR range, response status, Markdown negotiation, method and UTC hour. No query string, prompt, raw IP or raw User-Agent is stored.

`WHETHER_RETRIEVAL_PROVIDER_CIDRS` is an optional JSON object mapping provider tokens to CIDR lists (for example `{"ChatGPT-User":["203.0.113.0/24"]}`). Unset or malformed means every provider claim is `ipVerified: false`, which is the safe default. `bun run telemetry:retrieval` reads the stream over the last 7 days (override with `WHETHER_TELEMETRY_WINDOW_DAYS`; `--json` for machine output), keeps live user-fetchers separate from search-index and training crawlers, and flags frontier nodes: live fetchers >= 3 and at least 2x the sibling median. `tests/lib/telemetry/retrievalTelemetry.test.ts` holds the taxonomy, actor and report rules. `/privacy` section 2.5 accounts for the stream.

## Reading telemetry back

The Analytics Engine binding is write-only from a Worker. `lib/telemetry/runHistory.ts` reads the
`cron-step` stream through the SQL API with `CLOUDFLARE_ACCOUNT_ID` and
`CLOUDFLARE_ANALYTICS_READ_TOKEN`, and `/signals` renders it as "When the data jobs last ran": one row per cron
step with runs, failures, and last success over 30 days. Unconfigured renders nothing; a failed
read renders its reason. Every scheduled step writes that stream, including the signal refresh
itself since 2026-09-14, so an empty window means the cron did not fire, not that nothing was
measured.

The activation funnel is the second read. `lib/telemetry/activationFunnelReport.ts` counts the
`activation` stream's four steps per completed ISO week — never the week in flight — and the
Monday cron records the result to KV (`lib/telemetry/recordActivationFunnel.ts`) so `/signals` can
render "Reader returns" from one KV get instead of a paged SQL query on the render path. An
unconfigured or failed read writes nothing, so absent credentials never overwrite last week's
counts with zeros.
