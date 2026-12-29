# Cloudflare deployment runbook

## How production actually deploys

Cloudflare Workers Builds watches `main` and deploys on its own, roughly two
minutes after a merge — `npx cf workers deployments list --worker whether` shows one
deployment per merge commit. Nothing in GitHub Actions deploys this Worker, and nothing should:
a second lane would race Workers Builds for the same Worker.

There was a `Deploy` workflow that ran `wrangler deploy` on every push to main.
It never once succeeded — the repo has no `CLOUDFLARE_API_TOKEN` secret, so
Wrangler exited on every run from 2026-05-30 onward — while Workers Builds
shipped those same commits. It was removed in Aug 2026 because a permanently
red check on every merge is the signal that hides a real deploy failure. GitHub `CI` has
been dispatch-only since 2026-08-21 (billed Actions minutes), so verification moved to
`.husky/pre-push` locally and to Cloudflare Workers Builds, whose `bun run check:vinext`
gates every push — nothing stopped being verified.

The commands below are for out-of-band deploys from a workstation (`npx cf auth login` first)
and for verifying a build locally.

Since 2026-11-03 the deployment configuration is `cloudflare.config.ts` and the CLI is `cf`
(beta, pinned in `package.json`); `wrangler.toml` and the Wrangler dependency are gone. vinext's
Cloudflare adapter deploys with `cf` whenever that file exists, and the Cloudflare Vite plugin
(v2 beta) reads it for dev and build. Two things `cf` cannot do yet still go through
`npx wrangler … --name whether`: setting a single secret, and live logs (`npx wrangler tail whether`).

## What Workers Builds runs

The build command configured in the Workers Builds dashboard is `bun run check:vinext`. It is
the deploy gate, not the full local check:

```bash
bun scripts/run-checks.mjs --preset deploy
```

The `deploy` preset (`scripts/check-tasks.ts`, where the pre-push hook's preset is declared too)
is two stages: lint, typecheck, test, assets, suppressions and dead-exports together, then the
landmark audit on its own once they pass, under `WHETHER_DEPLOY_GATE=1` for the run and every task
it spawns. The landmark audit runs second and alone: it previews the production worker's Build
Output in workerd (the `serve:worker` script, `scripts/serve-worker.mjs`; `wrangler dev` until
2026-11-03), which loads the bundle once and renders every route from it, and a workerd container sharing a small box's cores with lint, tsc and the
suite still turns a cold start into a timeout — the reason it is a stage of its own. (Until
2026-10-21 it served `vite dev` instead, which compiled each route on first fetch; the audit
against the worker is not only faster, it is the code that ships.)

The deploy step (`bun run deploy:cloudflare`) now runs with `--skip-build-if-current`, so it
uploads the bundle the audit just built instead of building a second time: one Workers Builds
push pays one Vite build, not two. The freshness check is the audit's own
(`scripts/worker-bundle.ts`, shared), and the reuse applies to the production lane only — a
missing or stale bundle still builds first, and a Worker Preview (`--env preview`) always
builds its own.

`WHETHER_DEPLOY_GATE=1` (read in one place, `scripts/deploy-gate.ts`) makes `scripts/run-tests.ts` shuffle test order, pin `NODE_ENV=test`, run
with a 120s ceiling, and skip `tests/tools/` (it shells out to `python3`, which the build image does
not guarantee), and gives the landmark audit's dev-server readiness and per-route bounds room for a
cold start. A start that still misses its 180s deadline gets one fresh start before the audit fails
(2026-10-14: two `main` builds that day failed on a dev server that never answered, between builds
that passed), and every failed start prints the last 30 lines of the dev server's log into the build
log, which used to name a file inside the container and nothing else. It did once also drop to "2 workers"; `--max-concurrency` never bounded workers and the
knob is gone. `audit` needs the network and `hotspot-preflight` needs git history, so both stay
on `bun run check` and pre-push rather than the deploy path. It runs on every push, `main` included,
so a red gate is a blocked deploy — read the build log in the dashboard, where `run-checks.mjs` names the failing
task and attaches its output. **Read it from the bottom.** The viewer keeps a bounded window and the
gate's own output can be thousands of lines, so the per-task `❌` scrolls out of reach; since
2026-09-15 the run ends by repeating each failure with the lines that named it, which is the part
that survives.

**The same lines go on the pull request (2026-12-24).** When a build command fails on Workers Builds,
`scripts/build-failure.ts` takes the end of its output, removes anything the environment calls a
secret, and saves it to production's KV under `ops:build-failure:<commit>` for a day. The live
Worker's ten-minute release watch posts it as one comment on the pull request and replaces that
comment on the next failure (`lib/delivery/buildFailureNotes.ts`), so nobody needs a Cloudflare
sign-in to read why a build failed. A failed production release is posted on the pull request that
was merged. It uses the build's own token, which needs Workers KV Storage: Edit; Cloudflare's default
build token has it, and without it the build log says so and nothing else changes. If no comment has
come fifteen minutes after a red check, either `bun install` failed (nothing here has run by then)
or the live Worker is down, and the dashboard is the place to look.

If the build command in the dashboard is ever changed, change `check:vinext` (or the `deploy`
preset) instead: the tests in `tests/scripts/deployGateTestScope.test.ts` pin what that script runs, and
the dashboard has no test.

### "the working tree is not the commit it claims to be"

The gate prints `[run-checks] HEAD <sha>` before it runs anything, and stops with this message when
a tracked file on disk differs from that commit. It is not a code failure: the container is holding
content the commit does not have, so nothing the gate could report would be about the commit, and
the assets the deploy uploads come from that same tree.

It happened on 2026-09-17. `public/` held the previous successful build's files — the blank memo
example and the pre-fix `embed.js` — over an otherwise fresh clone, which the log's
`Restoring from build output cache` step explains. Two tests failed on content their own commit had
replaced, everything else passed, and it read as a flaky suite for a day.

**The gate repairs it now (2026-10-14).** Inside Workers Builds (`WORKERS_CI=1`) the gate resets
every drifted tracked file to HEAD with `git reset --hard`, lists the files it reset under
`[run-checks] … resetting them to the commit`, and carries on. Git in the container holds the commit,
so the cache can no longer decide what gets checked or deployed, and nobody has to clear it by hand.
Untracked leftovers are still only reported. Outside a build container the gate still refuses and
touches nothing, because there a drifted file is someone's uncommitted work.

If the refusal still appears in a build log, the reset ran and the files differ again, so something
is rewriting them during the build; clearing the cache will not fix that. Before 2026-10-14 the
remedy was clearing the build cache in the dashboard (Settings → Build → clear build cache).

## Tracing

`cloudflare.config.ts` enables Workers automatic tracing (open beta) on both lanes under
`observability.traces` with `headSamplingRate: 0.1` (10% of invocations, cut from 1 on 2026-12-04). The runtime emits spans for every sampled handler
invocation, external fetch, and KV or Durable Object operation, with no code change. Export goes
to an OTLP destination configured in the dashboard (Observability → Destinations); Honeycomb,
Grafana Cloud, Axiom, and Sentry all accept it. Spans move to unified volume pricing on December 1,
2026 (50 GB/mo included, $0.25/GB thereafter), and `headSamplingRate` is the cost knob — the invariant-level questions (how long did FRED take
against the 10s read deadline, what wrote to KV on a read) need a fraction of traffic.

## Source maps

`vite.config.ts` sets `build.sourcemap` for the `rsc` and `ssr` environments only, and `cf deploy`
uploads every map in the Build Output (Wrangler needed `upload_source_maps = true` for that). Workers
Logs stack traces name a file and a line in this repository instead of an offset into `index.js`;
the map is fetched after the invocation completes, so there is no runtime cost, and the client build stays map-free so no
source reaches a browser. The entry's map is under 1MB against the 15MB limit. Until 2026-09-14
the flag was `false` while `[observability]` was on, which is the combination that leaves every
stack trace pointing into minified code.

## Secrets and provider keys

Secrets are set on the Worker with `npx wrangler secret put <NAME> --name whether` (`cf`
cannot set a single secret yet; Worker Previews inherit none, which is why a branch preview never
holds the GitHub token or a Slack webhook) and reach library code through `globalThis`, like every binding; `readSetting`
(`lib/runtime/settings.ts`) reads one by name, falling back to `process.env` for scripts and
local runs, and treats an empty value as unset at either source. The site serves
without any of them: each provider key switches a read from a keyless path to a keyed one, and
the Slack signing secret gates the two routes the Slack app calls.

The list itself is `DEPLOYMENT_SECRETS` in `lib/runtime/deploymentSecrets.ts`, and two things read
it. `bun run secrets:check` compares it with `wrangler secret list` for production and exits 1 when a
required one is missing; `/api/health` names the required secrets the running lane lacks in
`missingSecrets` and reports `dependencies.automation: "unconfigured"`. A secret is required by the
switch it serves: `GITHUB_TOKEN` wherever a data Workflow is switched on, `WHETHER_OPS_EMAIL`
wherever the lane has the `EMAIL` binding. A Worker Preview switches neither on, so it needs none.
The same endpoint reads each scheduled run's last outcome from KV (`ops:last-run:<run>`, written by
`lib/delivery/runOutcomes.ts` at the end of both crons and both Workflows) and lists any whose last
run had a failed step in `failingRuns`, as `"failing"`. `runOutcomes` adds every scheduled lane with
its status (`ok`, `failing`, `overdue`, or `never`), duration and age; a lane past its schedule also
marks automation as `"failing"`. `ingestionStore` names the active ingestion backend and storage mode
(`durable-object` + `sqlite`/`kv`, `kv`, or `local-file`), model/snapshot state, next alarm, and
whether a legacy KV materialized model was migrated; `decisionEventLog` names its backend and latest
index; `homePageCache` is the last observed homepage cache strategy and outcome (live, fallback, or
error) in that isolate. Both count as `degraded`. This exists because
production held one secret from 2026-11-02 to at least 2026-11-25: every data Workflow failed, the
failure notice had no address, and `/api/health` said `ok`. Add a secret to that list in the commit
that first reads it.

| Secret | Read by | Without it |
| --- | --- | --- |
| `FRED_API_KEY` | `lib/fred.ts` (`fetchFredRows`) | FRED reads stay on the chart-export CSV. A vintage request (`asOf`) throws instead of returning today's revision. |
| `ALPHA_VANTAGE_API_KEY` | `lib/saasMultiples.ts` | The SaaS comps median reads SEC EDGAR filings priced with Cboe's delayed quotes, falling back to Yahoo Finance. Neither needs a key. |
| `GITHUB_TOKEN` | `worker/workflows/regimeHistoryRefresh.ts`, `worker/workflows/weeklyBriefFreeze.ts` | Both Workflows fail loudly at their first line rather than skipping, the freeze before it spends a live read and the archive rebuild before it fetches FRED. Production has never had it: every regime-history instance from 2026-10-19 to at least 2026-11-25, and the 2026-11-23 brief freeze, ended "GITHUB_TOKEN is not configured". Each writes a failing `cron-step` row naming the missing secret, so a lane switched on without it says so on `/trust` instead of going quiet. Fine-grained token on this repository only: contents and pull requests, write (metadata, read, comes with it). There is no checks permission to grant: GitHub offers none for fine-grained tokens. The Workflow reads its branch build before merging (`WHETHER_AUTOMERGE_DATA_PRS`) from the check-runs endpoint (`lib/github/repoClient.ts`), which a public repository answers to any token; if the repository goes private, that read needs a GitHub App or a classic token with `repo` (corrected 2026-11-26). |
| `SLACK_SIGNING_SECRET` | `lib/api/slackSignature.ts` (`requireSlackSignature`), from `app/api/webhooks/slack/actions/route.ts` and `app/api/slack/command/route.ts` | Production answers every interactive Slack action, `/whether` and "Check with Whether" with 503 `slack_signing_secret_not_configured`; outside production the route accepts unsigned requests so it can be exercised without a Slack app. With it, the route checks `X-Slack-Signature` (HMAC-SHA256 over `v0:{timestamp}:{raw body}`) and refuses timestamps more than five minutes off, both with 401. Set it on both lanes; the value is the app's signing secret under Basic Information at api.slack.com. |
| `SLACK_WEBHOOK_URL` | `lib/delivery/slack.ts` (`slackChannel.listTargets`), for the Monday brief, both crons' `check-regime-change` alerts and the month-end pulse | The operator's own channel is not a target. Every post still goes to the channels subscribed through the form (the per-team webhook registry), and the three tripwire alerts — a regime change, a flip window narrowing, and (since 2026-09-17) a flash, an outsized move in the short rate or the curve since the previous read — are still recorded in the step's result and still reach alert subscribers by email through `alert-deliveries`. |
| `WHETHER_OPS_EMAIL` | `lib/delivery/opsNotice.ts` (`sendOpsFailureNotice`), at the end of each cron run and from both Workflows when they fail | Failures are recorded on `/signals` and reach nobody: every run with a failed step writes a failing `ops-notice` row saying the address is unset. With it, a run where any step failed sends one email to that address through the `EMAIL` binding, naming each failed step and its error; a run where everything succeeded sends nothing. The coordinator's hourly alarm mails the same address when a scheduled run stops running. The address is not a secret, but set it with `npx wrangler secret put … --name whether` so it stays out of the repository. |
| `CLOUDFLARE_ACCOUNT_ID` | `lib/telemetry/runHistory.ts`, `lib/export/briefScreenshot.ts` | Both readers below report themselves unconfigured. The account id is not a secret, but it is set the same way so the two tokens cannot be present without it. |
| `CLOUDFLARE_ANALYTICS_READ_TOKEN` | `lib/telemetry/runHistory.ts` (`loadCronRunHistory`), from `app/signals/evidencePageModel.ts` | `/signals` renders no "When the data jobs last ran" section. With it, the page reads the `cron-step` stream back through the Analytics Engine SQL API and shows runs, failures, and last success per scheduled step for the trailing 30 days, cached 15 minutes per isolate under a 2.5s deadline. Token permission: Account Analytics: Read. |
| `CLOUDFLARE_BROWSER_RENDERING_TOKEN` | `lib/export/briefScreenshot.ts` (`captureAndStoreBriefScreenshot`), from the Monday cron | The `artifact/brief-screenshot` cron step reports `skipped_unconfigured` and the Slack brief goes out as text blocks. With it, the cron captures the weekly-call block at `/?screenshot=1` through the Browser Rendering screenshot endpoint, stores the PNG in KV under the record date for 60 days, and the Slack post carries it as an image block served from `/api/image/brief-screenshot?date=YYYY-MM-DD`. Token permission: Browser Rendering: Edit. One capture a week sits well inside the free plan's ten minutes of browser time a day. |

The FRED key is free and allows 120 requests a minute. Alpha Vantage's free tier allows 25 requests
a day and 5 a minute: each symbol is fetched at most once a day (`next: { revalidate: 86400 }`), but
a basket fetched at once still exceeds the per-minute limit, and the comps then fall through to EDGAR.

## Trial infrastructure

Two platform pieces are declared on both lanes and switched on by text variables in
`cloudflare.config.ts` (both are on in production now):

- **`IngestCoordinator`** (`worker/ingestCoordinator.ts`), a SQLite-backed Durable Object bound
  as `INGEST_COORDINATOR`, holds the materialized signal model, the refresh lock, and an hourly
  alarm that refreshes due families. `WHETHER_INGEST_COORDINATOR = "1"` makes
  `getDefaultIngestionStore()` use it instead of KV. The object's own `GET /status` (reachable
  from a Worker through the stub, not publicly) reports whether a model exists and when the next
  alarm fires.
- **`RegimeHistoryRefreshWorkflow`** (`worker/workflows/regimeHistoryRefresh.ts`), bound as
  `REGIME_HISTORY_WORKFLOW`, rebuilds the regime archive from FRED and puts every changed data
  file behind one pull request on `automation/regime-archive-rebuild`.
  `WHETHER_HISTORY_WORKFLOW = "1"` makes the daily 02:00 UTC cron start one instance; it opens a
  pull request on Tuesdays, or the day a new month-end reaches FRED, and otherwise ends with
  "Tuesday's rebuild lands them" (`npx cf workflows instances list --workflow-name
  whether-regime-history-refresh` shows the runs). To land a change by hand on another day:
  `npx wrangler workflows trigger whether-regime-history-refresh '{"landAnyChange":true}'` (`cf
  workflows instances create` sends `params` as a JSON string, which the Workflow reads as no payload). It
  needs `GITHUB_TOKEN` and `GITHUB_REPOSITORY`. One run is six FRED requests and about 22 GitHub
  requests; memory, not CPU, is its tight limit (`lib/summary/regimeArchiveRebuild.ts` has the
  numbers).

- **`WeeklyBriefFreezeWorkflow`** (`worker/workflows/weeklyBriefFreeze.ts`), bound as
  `BRIEF_FREEZE_WORKFLOW`, freezes this week's brief into `data/published_briefs.json` behind a
  pull request, from inside Cloudflare where FRED is reachable. `WHETHER_BRIEF_FREEZE_WORKFLOW =
  "1"` makes the Monday cron start one instance after the email and Slack steps, and the daily cron
  start another on each later night the week is still missing. Its first step
  runs the same readiness guard as `bun run brief:freeze` (`lib/report/brief/publishedBriefRecord.ts`
  builds the record for both) and retries hourly, up to five times, when the live read is not
  publishable yet. The archive stays append-only: a week the base branch already carries is left
  untouched and the run reports no change. It needs `GITHUB_TOKEN` and `GITHUB_REPOSITORY`; the
  branch is `automation/weekly-brief-freeze-<slug>`, the same name the manual GitHub workflow uses,
  so the two never collide on a week.

### Promoting the brief freeze to production

Two operator actions, and since 2026-09-17 they can be done in either order — the Workflow checks
`GITHUB_TOKEN` at its first line, before the live read, so a lane that has the flag and not the
secret refuses in seconds and names the secret in its `brief-freeze` row rather than reporting
"gave up after five hours" for something that was true at hand-off:

1. `npx wrangler secret put GITHUB_TOKEN --name whether`, with the same fine-grained scope the
   preview lane's token has.
2. Both lanes come from one builder in `cloudflare.config.ts`, so the variables are in its shared
   `env` block (they already are):

   ```ts
   WHETHER_BRIEF_FREEZE_WORKFLOW: bindings.text("1"),
   GITHUB_REPOSITORY: bindings.text("zz-plant/whether"),
   ```

   `GITHUB_REPOSITORY` only restates `DEFAULT_GITHUB_REPOSITORY`, but a lane that writes to a
   repository should say which one rather than inherit it from a constant two modules away.

Then watch `/signals` → When the data jobs last ran for a `Brief freeze outcome` row on the next Monday, and
`automation/weekly-brief-freeze-<slug>` for the pull request.

### Data pull requests merge themselves (2026-10-14)

With `WHETHER_AUTOMERGE_DATA_PRS` set to `"1"` on the production lane, both data Workflows merge the pull request they opened (`worker/workflows/landDataPullRequest.ts`). Each waits five minutes for Cloudflare's branch build to start, checks it every five minutes for up to 45 more, then squash-merges only if `lib/github/dataPullRequestMerge.ts` allows it: the pull request is open, it changes exactly the Workflow's one data file, and every Workers Builds check run on its head commit concluded `success`. The merge is pinned to that commit, so GitHub refuses it if anyone pushed after the check.

The branch build is a real gate only because its deploy command became `bun run deploy:cloudflare:branch-check` on 2026-10-14 ("Branch builds" below). Under `npx wrangler preview`, every branch build failed after the gate passed, so a Workflow would never have merged anything. If that command changes again, check that a green branch build still means the deploy gate passed.

A pull request the Workflow may not merge stays open, and the run fails with the reason. That puts it on `/signals` as a failing outcome row and, where `WHETHER_OPS_EMAIL` is set, in the owner's failure email. Set the var to `"0"` to hand merging back to a person.

Why not wait for a longer preview trial: `data/published_briefs.json` is deliberately never
backfilled, so every week spent proving this is a week the record can never honestly claim. The
failure modes are bounded — `assembleCurrentWeekBrief` refuses degraded and fallback data outright,
a bad run throws and opens nothing, and it now writes its own failing row either way.

To retire one, remove its binding and, for the object, change its export to
`exports.durableObject({ state: "deleted" })` rather than dropping it: `worker.exports` replaced
Wrangler's ordered `migrations` list, so the declaration is the class's whole lifecycle, and
`tests/worker/cloudflareConfig.test.ts` holds it to SQLite on both lanes until someone means otherwise. The
coordinator's promotion criterion, so it is a decision and not a drift: two consecutive weeks on
the preview lane in which its `GET /status` reports a model and a scheduled alarm on every check,
and the `refresh-operating-state` row on the preview `/signals` run history shows no failures.

### Source files for published weeks (`WHETHER_SOURCE_DATA`)

Production binds the R2 bucket `whether-source-data`, where the Monday freeze keeps Treasury's rates
file for the week (`docs/agents/data-and-platform.md`, "Source files for a published week"). The
binding names the bucket, so **create the bucket before the first deploy that carries the binding**:

```bash
npx wrangler r2 bucket create whether-source-data
npx wrangler r2 bucket lock add whether-source-data keep-published-weeks weeks/ --retention-indefinite
npx wrangler r2 bucket lock list whether-source-data
```

The rule stops anything under `weeks/` from being overwritten or deleted for as long as the rule is
there. Whoever owns the account can remove it. Leave the bucket private: the site serves the files
through `/brief/<week>/source/<file>`, which checks each one against the hash in its record. Worker
Previews bind no bucket, so a freeze there publishes without a file and says so.

Then watch `/signals` → When the data jobs last ran for a "Brief source file saved" row on the next Monday.

### Backups (`WHETHER_BACKUPS`)

Every day at 02:00 UTC production copies the records nothing else could rebuild (subscribers, Slack
and Teams channels, alerts, the log of condition changes) from `WHETHER_DURABLE_KV` to the private R2
bucket `whether-backups` (`lib/backup/savedDataBackup.ts`). A copy that fails, or a list that lost
records overnight, is emailed to the owner like any other failed step. **Create the bucket before the
first deploy that carries the binding**:

```bash
npx wrangler r2 bucket create whether-backups
```

The copies hold subscribers' addresses and channels' webhook URLs. Leave the bucket private, turn on
no public address for it, and never attach a copy to an issue or a pull request. The site deletes a
copy after 35 days and always keeps the newest seven.

**To put records back**, download the newest good copy and look before writing:

```bash
npx wrangler r2 object get whether-backups/latest.json --remote --pipe
npx wrangler r2 object get whether-backups/kv/<name from latest.json> --remote --file copy.json.gz
bun run backup:restore copy.json.gz            # counts what is missing, writes nothing
bun run backup:restore copy.json.gz --apply    # puts back only what is missing
rm copy.json.gz
```

It never overwrites a record that still exists, so somebody who left the list since the copy was made
stays off it. A record deleted on purpose, such as an address someone asked to have removed, would
come back: delete it again after a restore. For a record that is damaged but still there, delete the
key first.

`latest.json` names the last copy that looked right. When a list shrinks it stays where it was and
the email repeats daily, until the list recovers or you delete `latest.json` to accept the new count.

The bucket is in the same Cloudflare account as the site, so it covers a mistake and not a lost
account. The copy outside Cloudflare is the Mac's, and is optional: `upkeep/browser-check/README.md`.
The same bucket holds what the two browser checks last found, under `browser-checks/`.

## Releases nobody is watching (2026-12-22)

Everything here runs on Cloudflare. None of it needs GitHub Actions, a new secret, or anyone's session.

**The check after a release.** When Workers Builds releases `main`, `scripts/cloudflare-run.ts` reads the main pages
(`scripts/smoke-page-checks.ts`) before the upload and again after it (`scripts/release-check.ts`). A page that worked
before and fails five tries in a row, over more than a minute, makes the release broken and fails its build. With the
build variable `WHETHER_RELEASE_UNDO=1` (Cloudflare, Workers, whether, Settings, Build), it also puts the version before
back, using the token the build deploys with. Without the variable it reports and changes nothing. It leaves the release
alone when the answers say nothing about the site (403, 429, no connection), when another version is live by then, and when
Cloudflare refuses the rollback, which it does across a Durable Object class change. Undoing starts no build, so it
cannot loop.

**The release watch.** A cron every ten minutes (`lib/delivery/releaseWatch.ts`) compares the newest commit on `main`, its
Workers Builds check, and the commit that is running. It sends `WHETHER_OPS_EMAIL` one email per release that failed, was
undone, or is not live after two hours. While `main` is in that state nothing else reaches production, the weekly brief
included, so the email says to fix or revert it. If a broken release stops the Worker's cron and undo is off or fails, no
email can go out.

**Routine merges.** The same cron merges an open pull request the owner labeled `routine`. `lib/github/routineMerge.ts`
lists the conditions: the owner set the label last, nothing was pushed since (by GitHub's record of the push), it is a branch
of this repository, every file is on the list in `lib/github/routinePaths.ts`, its Workers Builds check passed, and the
newest release is live and healthy. It merges one at a time. One it may not merge stays open, and the owner gets one email
saying why. Create the label to switch this on; delete it to switch it off. The site's `GITHUB_TOKEN` already has the
permissions it needs. GitHub cannot tell the owner's own click from a tool signed in as the owner, so a tool with that access
can set the label too.

## Validating config without deploying

`bun run test tests/worker/cloudflareConfig.test.ts tests/worker/cronSchedule.test.ts` evaluates
`cloudflare.config.ts` for production and for a preview offline. `bun run deploy:cloudflare:dry-run`
builds production and runs `cf deploy --prebuilt --dry-run`, which validates the Build Output and
prints every binding it resolved without credentials or a request; run it after any config edit.
`bun run deploy:cloudflare:preview:dry-run` builds a preview and runs the adapter's contract check
only: `cf previews deploy` has no dry run.

## Build + deploy commands

This repo has one configuration, [`cloudflare.config.ts`](../cloudflare.config.ts), for one Worker,
`whether`, in two shapes:
- production: every ordinary build
- a Worker Preview: a build with `isPreview` set (`CLOUDFLARE_PREVIEW_BUILD=true`), deployed with
  `cf previews deploy` under the branch's name

Use this command sequence in CI to keep Cloudflare Workers deploys deterministic and auditable:

```bash
bun install --frozen-lockfile
bun run check
bun run build:cloudflare
bun run deploy:cloudflare
```

This flow keeps dependency installation to a single explicit `bun install --frozen-lockfile` step and uses Vinext as the only build/deploy adapter.

`bun run build:cloudflare` and `bun run deploy:cloudflare` route through [`scripts/cloudflare-run.ts`](../scripts/cloudflare-run.ts), which builds with Vinext (setting `CLOUDFLARE_PREVIEW_BUILD=true` for `--env preview`) and then deploys that Build Output: production with `cf deploy --prebuilt`, a preview with `cf previews deploy --prebuilt`. `cf` refuses a preview build on the first and a production build on the second, so the build and the deploy target cannot drift apart.

## Branch deploy commands

- **Production deploy:** `bun run deploy:cloudflare`
- **Production deploy dry run:** `bun run deploy:cloudflare:dry-run`
- **Preview build only:** `bun run build:cloudflare:preview`
- **Preview deploy (named after the current branch):** `bun run deploy:cloudflare:preview`
- **Preview build and adapter check:** `bun run deploy:cloudflare:preview:dry-run`

## Production lane

- Production is the default lane of [`cloudflare.config.ts`](../cloudflare.config.ts)
- Worker entrypoint is [`worker/index.ts`](../worker/index.ts)
- Generic Vinext commands still route through [`scripts/vinext-run.mjs`](../scripts/vinext-run.mjs)
- Cloudflare-targeted build/deploy commands route through [`scripts/cloudflare-run.ts`](../scripts/cloudflare-run.ts)

`deploy:cloudflare` builds the production lane and then runs the dedicated `@vinext/cloudflare deploy --skip-build` CLI, which runs `cf deploy --prebuilt` against the Build Output in `.cloudflare/output/v0/`, without relying on Vinext's deprecated deploy compatibility shim. It runs with `--skip-build-if-current`: when the Build Output is a production build current for this tree — the gate's landmark audit just built one — it uploads that instead of rebuilding; a missing, stale or preview-mode build still builds first.

The dry-run commands run both validation layers, because neither sees what the other does. They first build the selected environment, then run the adapter's own `--dry-run --skip-build`, which checks the adapter contract — router mode, ISR wiring, and the data and image adapters the routes require — and finally run the repo-local `cf deploy --prebuilt --dry-run` in the lane's mode, which validates the Build Output and resolves every binding without publishing. A successful dry run therefore provides deploy-package evidence rather than only a scaffold check, and an adapter-contract break reports itself as an adapter error instead of a later packaging failure.

Locally the production dry run is a manual check: `bun run deploy:cloudflare:dry-run`. The GitHub workflow that ran it on every pull request has been dispatch-only since the account stopped paying for Actions minutes, while the repo was private.

### Branch builds (Workers Builds Previews)

Every pushed branch gets its own Workers Builds run from the Worker's Previews base config: the same build command (`bun run check:vinext`), then the base config's deploy command, `bun run deploy:cloudflare:branch-check`. Since 2026-11-03 that deploys a Worker Preview of the branch: it builds with `isPreview` set, runs the adapter's contract check, uploads with `cf previews deploy`, and prints the Preview's URL into the build log (`[cloudflare-run] preview: …`). Packaging, binding and bundle-size failures still show on the pull request's check before the merge, and so does a Preview that would not upload — which also keeps a data pull request from merging itself, so a red preview upload is worth reading.

What a Preview runs against is the reason this waited. A Preview gets none of production's secrets, and cron triggers never fire on one; but a Durable Object bound by the Worker's name, KV, Analytics Engine, rate-limit counters and Workflows are shared unless the configuration says otherwise, and the read path writes to KV in the background. So `cloudflare.config.ts` gives a Preview the preview resources (`WHETHER_DURABLE_KV_PREVIEW`, created 2026-11-03 because the id `wrangler.toml` named had never existed; `VINEXT_KV_CACHE_PREVIEW`; `whether_telemetry_preview`; its own rate-limit namespaces), no `INGEST_COORDINATOR` binding (it would write production's signal store; until 2026-12-24 a Preview had one), no Workflow binding (it would start the production Workflow), no `EMAIL`, and the mockups switch on. `tests/worker/cloudflareConfig.test.ts` fails if a Preview ever shares a resource with production. Preview URLs are public, like the site.

The command was `npx wrangler preview` until 2026-10-14, which every branch failed: it ran Wrangler against the raw sources, without the vinext build, and could not resolve `@opentelemetry/api` or `virtual:vinext-image-adapters`. From then until 2026-11-03 it validated a separate `whether-preview` Worker that was never deployed, and uploaded nothing. Previews cap at 500 per Worker and 100 deployments each, and every pushed branch makes one; remove a merged branch's with `npx cf previews delete <branch>` if the count nears the cap.

The base config lives in Cloudflare, not in this repo. Read it with `cf builds workers get <script tag>` (`cf workers list` gives the tag as `id`).

### Current toolchain notes

- Tailwind now runs on v4 via [`app/globals.css`](../app/globals.css) and [`postcss.config.js`](../postcss.config.js) using `@tailwindcss/postcss`; the legacy `tailwind.config.ts` file was removed during the CSS-first migration.
- Keep `vinext` and `@vinext/cloudflare` on the same pinned release (currently `0.2.1`). The `postinstall` repair that restored `dist/` files Bun left out of `vinext@0.0.38` was retired on 2026-10-06: cold installs of `0.2.1` (fresh cache, scripts off) were complete — all 858 published files — on every Bun this repo runs on (1.1.38 as seen in the build container, the pinned 1.3.14, and 1.4.2), 19 times out of 19, and the script returned early in CI regardless. If a Vinext bump ever fails with a missing `node_modules/vinext/dist/...` module, compare the installed file count with `npm view vinext@<version> dist.fileCount` before suspecting the code.
- Web-vitals telemetry now uses the official [`web-vitals`](https://www.npmjs.com/package/web-vitals) package in [`app/components/webVitalsTracker.tsx`](../app/components/webVitalsTracker.tsx) instead of `next/web-vitals`, which keeps the current Vinext compatibility check free of that prior warning.
- Root layout fonts now load from CSS in [`app/globals.css`](../app/globals.css) instead of `next/font/google` in [`app/layout.tsx`](../app/layout.tsx), which removes the last repo-local compatibility gap on the active Vinext lane.

## Worker Previews

A Worker Preview is the `isPreview` shape of [`cloudflare.config.ts`](../cloudflare.config.ts), deployed under the `whether` Worker with its own URL ("Branch builds" above has what it shares and what it does not).

`bun run deploy:cloudflare:preview` (also what a branch build runs):
- runs the Vinext build with `CLOUDFLARE_PREVIEW_BUILD=true`
- runs the adapter's contract check
- uploads the Build Output with `cf previews deploy --prebuilt`, named after the current branch, and prints its URL

To deploy one from a workstation, `npx cf auth login` first.

## Runtime bindings

`cloudflare.config.ts` declares the following bindings, on both lanes unless one says otherwise:

- `ASSETS` — Workers Static Assets binding for vinext output.
- `IMAGES` — Workers Images binding used by the `/_vinext/image` worker route.
- `WHETHER_SUBSCRIBE_RATE_LIMITER` and `WHETHER_PUBLIC_WRITE_RATE_LIMITER` — Workers [rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) bindings (`bindings.rateLimit`), read through `lib/runtime/rateLimit.ts`. The first fronts every path that sends a verification email (`/api/email/subscribe`, `/api/subscribe`, `/api/mcp?tool=subscribe`, all through `subscribeAndSendVerification`) at 5 a minute per connecting address; the second fronts the browser telemetry intake at 60 a minute. A refused request answers 429 with `Retry-After`. Counters are per Cloudflare location and eventually consistent, so this is abuse control, not accounting. The namespace is account-wide and shared counters follow it, which is why the preview lane declares its own. Absent (tests, `bun run dev`), every check allows.
- `WHETHER_SOURCE_DATA` — R2 bucket `whether-source-data`, on production only; see "Source files for published weeks" above.
- `WHETHER_BACKUPS` — R2 bucket `whether-backups`, private and on production only; see "Backups" above.
- `CF_VERSION_METADATA` — Workers [Version Metadata](https://developers.cloudflare.com/workers/runtime-apis/bindings/version-metadata/) binding. Surfaces `id`, `tag`, and `timestamp` for the live deploy. `app/api/health/route.ts` reads `globalThis.CF_VERSION_METADATA.id` to populate the `commitSha` field, replacing the previous Pages-only `CF_PAGES_COMMIT_SHA` lookup.
- `ANALYTICS` — Workers [Analytics Engine](https://developers.cloudflare.com/analytics/analytics-engine/) dataset (`whether_telemetry` on production, `whether_telemetry_preview` on the preview lane). All three first-party telemetry routes (`/api/telemetry/web-vitals`, `/api/telemetry/operator-workflow`, `/api/telemetry/content-measurement`) write through `lib/telemetry/analyticsEngine.ts`. Schema: `index1 = stream`, `blob1 = stream`, `blob2 = JSON event payload`, with optional typed `doubles` (e.g. web-vitals `value` and `delta`). Datasets auto-create on first write — no extra provisioning needed. When the binding is absent (local dev / tests) the helper falls back to a tagged `console.info` line so behavior matches the previous black-hole path without throwing. **Querying**: the Analytics Engine binding only supports `writeDataPoint` from Workers; to read the data, use the [Cloudflare GraphQL Analytics API](https://developers.cloudflare.com/analytics/graphql-api/) with an API token that has `Workers Analytics Engine` read permissions. Filter on `dataset = 'whether_telemetry'` and extract fields from the JSON blob in `blob2`. `lib/telemetry/runHistory.ts` does this from the Worker for the `cron-step` stream so `/trust` can show what the scheduled jobs did (see `CLOUDFLARE_ANALYTICS_READ_TOKEN` above); `WHETHER_TELEMETRY_DATASET` names the lane's dataset for that read, and is set on the preview lane only.

`observability.enabled` is set on both lanes so tail logs and runtime errors land in the Workers dashboard for the active deploy without extra plumbing. Invocation logs keep `headSamplingRate: 1` (no sampling) until invocation volume warrants tuning; traces sample 10% (see Tracing above).

### Durable KV (`WHETHER_DURABLE_KV`)

All repositories (`lib/operatingState/snapshotStore.ts`, `lib/storage/postureTransitionEventRepository.ts`, `lib/storage/regimeAlertRepository.ts`, `lib/ingestion/store.ts`, and the subscriber, Slack-webhook and alert stores) store in `WHETHER_DURABLE_KV`; the shared accessor is `getWhetherKv()` in `lib/runtime/kv.ts`, which refuses a binding without `list()`. Stored JSON is read back through `getJson` / `parseStoredJson` in the same module, narrowed by a zod schema or the store's own parser; an unparseable or non-matching record reads as no record. Every `get…Store()` / `get…Repository()` picks KV or its in-memory fallback through `selectStoreByBinding` (`lib/runtime/storeSelection.ts`), which re-checks the binding on each call the way `getDefaultIngestionStore` does, so a call that ran before the binding was installed no longer leaves the isolate writing to memory.

The consolidated state architecture operates around `refreshOperatingState()`, which executes the single authoritative signal refresh, pure regime evaluation, `OperatingSnapshot` persistence, state machine update, and transition recording. Current brief reads project the latest committed `OperatingSnapshot`; explicit historical reads continue to reconstruct the requested period. Read paths perform zero writes while the materialized signal store is current; a cold store ingests inline, and a stale one takes the refresh lock and refreshes off the request (Invariants 1, 1b, 1c in `tests/repoRules/architectureInvariants.test.ts`).

Both lanes' namespaces exist and their ids are in `cloudflare.config.ts`. To create another
namespace, `npx cf kv namespaces create --title <title>`, then add a `bindings.kv({ id })` entry to
the lane that needs it. Local dev and `serve:worker` simulate every namespace, so a new one costs
nothing until a deploy binds it. In production, write operations strictly require durable storage
and refuse silent local fallback.

## Auth preflight

Real deploys run a lightweight `cf` auth preflight before upload:
- local interactive use: `npx cf auth login` (`cf` keeps its own credentials and does not reuse a Wrangler login)
- CI/non-interactive use: set `CLOUDFLARE_API_TOKEN`; Workers Builds supplies it

Dry-run commands skip this preflight because they do not upload.

## Warning policy

The active `vinext@0.2.1` lane no longer emits the prior Rolldown option-validation warnings for `treeshake.preset` or `experimentalMinChunkSize` during `bun run build`.

If a build (local, or the Workers Builds log) reports a new warning class, treat it as action-required until triaged and either:
1. fixed in code/dependencies, or
2. intentionally accepted and documented in the build/deploy notes for the current Vinext version.

## Shared UI import exceptions

- None live today: every icon is drawn in `packages/ui/src/icons.tsx` with no package behind it, and `simple-icons` is not a dependency (the inlined-SVG workaround that ~~`app/components/workAppIcon.tsx`~~ carried is gone with it).
- If a shared client module ever needs per-icon or third-party brand icons again, treat any deep import path inside shared UI (such as `simple-icons/components/*`) as an explicit bundle-cost tradeoff that must be re-measured in `bun run build`.
