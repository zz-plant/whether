<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: email, Slack, alerts and calendar

The Monday email and its forms, Slack posts, between-Monday alerts, consent, delivery and calendar holds.

### 1.1.5 Calendar ritual integration (2026-08-29)
`SubscribeForm` (`app/components/SubscribeForm.tsx`) now offers a Google Calendar Monday Ritual
Hold option alongside the email subscription. The CTA generates a recurring Monday 9:00 AM calendar
event with a link back to `https://whether.work`, giving operators a weekly ritual trigger without
requiring an email subscription.

### 1.1.14b Alert mail that could not reach anyone (2026-09-07)
Follow-up to §1.1.14a, after tracing the alert channel toggles past the UI into the delivery
path. The toggles were not merely awaiting a delivery path — they wrote to a keyspace the
existing, working one could not route.

- **The record could never resolve.** The panel keyed preferences on
  `usePersistentClientId()`, a `crypto.randomUUID()` in `localStorage`. The cron path did
  read them: `listAlertSubscribers` collected every `alert-pref:*` record with
  `email: true`. It then called `resolveRecipientEmail(clientId)`, which accepts only a
  **subscriber token** — issued at subscribe time and reaching nobody but that
  subscriber's own inbox, as the `?token=` on the verify and unsubscribe links. A device
  UUID is never a token, so every record the panel wrote was counted and then skipped.
  `alertDelivery.ts` said as much in a comment — "no surface writes these records" — which
  had stopped being true when the panel started writing them. The one test that showed
  delivery working enrolled *by token*, which no product surface could do.
- **The opt-in moved onto the subscription.** `Subscriber` gains `alerts: boolean`;
  `subscribe(email, { alerts })` records it; `listAlertSubscribers()` returns active,
  verified subscribers who opted in. Consent now lives beside the verified address, which
  is the only place the delivery path was ever willing to accept it. Records written
  before the field existed read as `false` (`hydrateSubscriber` tests `=== true`, not a
  truthy check), so the migration enrolls nobody.
- **Both subscribe surfaces ask.** `SubscribeForm` and the settings panel offer "Also
  email me when the regime changes between Mondays", default off, and
  `requestSubscription` sends `alerts` only when it is an explicit boolean — an omitted
  value leaves a standing choice alone rather than switching it off. `/api/email/subscribe`
  applies the same rule, so no non-boolean truthy value can be read as consent.
- **Every outgoing email now carries an unsubscribe link.** `/api/email/unsubscribe` has
  always worked and nothing linked to it — not the alert templates, and not the weekly
  brief, which has been sending without one. Enabling a second stream without that link is
  exactly the harm `resolveRecipientEmail`'s own doc comment warned about, so
  `buildUnsubscribeUrl` threads the token into both footers. `EmailRecipient` carries the
  token for the weekly brief; a missing token yields no link rather than a broken one.
- **Deleted:** `lib/storage/alertPreferenceRepository.ts`, `app/api/alert-preferences/route.ts`,
  `app/components/alertPreferenceRequest.ts`, and the panel's three toggles. Slack and
  webhook are not deferred — there is no adapter for either, and the panel now says so
  instead of offering them. It points at `/#subscribe`, which is a real anchor as of this
  change; it was not one when the link was first written.

Also in this pass: `lib/report/imageBriefSearchParams.ts` gated stage on `isOperatorStage`
in two places, so `?stage=growth` on `/api/image/brief` or a shared brief link serialized
through and was then dropped — the same defect §1.1.14a fixed in `/api/embed`, still live
one route over. Both now use `parseOperatorStageParam`.

Covered by `tests/alertDelivery.test.ts`, `tests/alertsPanelClaims.test.tsx`, and
`tests/imageBriefSearchParams.test.ts`.

### 1.1.20 Slack weekly delivery, subscribed channels, and the flip (2026-09-18)

The Slack weekly brief used to post a two-line message to `SLACK_WEBHOOK_URL` and report success
for a post that never left the building; the full `buildSlackBrief` text — posture, readings,
signal check, bounded decisions, citations — sat unused in `lib/export/briefBuilders.ts`. The
cron's Slack step now posts the real brief to every delivery target and reports which of five
outcomes actually happened (`posted` / `partial` / `skipped_unconfigured` /
`refused_unpublishable` / `failed`; §1.1.43 adds `skipped_already_posted` when every target already has the week's post).

- **Channels can subscribe.** The subscribe form gained a Slack channel; `POST /api/slack/subscribe`
  pings the webhook to verify it and introduce the cadence, then stores
  `webhookUrl` + `channelName` in KV (`lib/slack/slackWebhookStore.ts`, durable
  backend with a local-fallback like the alert store). Delivery targets are the env webhook plus
  every active stored webhook; Slack revoking a webhook answers 404/410 on the next Monday post,
  which auto-deactivates the subscription. Until 2026-10-27 the store also minted a `token`,
  returned it from the subscribe call and indexed it for `POST /api/slack/unsubscribe`; no screen
  showed the token, so no reader could call that route, and both went. Records written before
  then still carry the field and still read.
- **The off-ramp is the webhook.** A Slack channel has no address the site can reach, so the
  honest stop is deleting the webhook in Slack admin; the next post 404s and the subscription
  drops. The ping message and the success screen say this instead of implying a perpetual
  channel. The compact form's footer is now channel-aware: Slack promises "Monday mornings, plus
  a flash if the call flips."
- **Same call as the email, from the same read.** The Monday email builds from the operating
  snapshot the cron just materialized; the Slack step re-assembled the whole report on a second
  read, which is a second chance to disagree about the same Monday and a second assembly under
  the step deadline. `deliverSlackBrief` now takes that snapshot — its treasury already carries
  the sensor and report-dynamics derivations — so the Slack post is the email's call in Slack's
  blocks. `GET /api/brief/slack` keeps the report-read path for on-demand automation.
  Until 2026-10-06 that last claim held for the reading but not for the call: the post re-derived
  its call slots from the lead area row and the assessment's description, with no
  policy-override branch, while the email read the snapshot's `WeeklyCallContract`. The post's
  call slots are the contract's now (§5.3.1).
- **The flip reaches subscribed channels.** `checkRegimeChange` posted regime-change, flash, and
  flip-window alerts to `SLACK_WEBHOOK_URL` alone. Those now go to every subscribed webhook as
  well (never throwing, so a slow Slack post cannot fail the KV state write after it), which is
  what "a note if the call flips" promises a channel. The daily threshold-crossing mail
  (sentiment/credit lines) deliberately stays email-only, and Slack subscriptions carry no
  per-channel delivery preferences.

### 1.1.31 Alerts on the lines the rules use, and a plan's own lines (2026-10-01)

The record moves a few times a year (22 line-crossing months in 176), so the use that fits it
is lines agreed when a plan is made and an email the day one is crossed. Two changes make that
true.

- **Published-line alerts watch the published lines.** `evaluateAlert` crossed fixed marks at
  50 and 75 on both scores, which no rule uses, and the email called 75 "the pause line". It now
  reads `publishedScoreLines(thresholds)`: pause and resume at 76 / 66 on funding pressure and
  44 / 54 on risk appetite (`sharedDecisionLines`), and the change lines at 70 and 50. A move
  that passes several lines sends one letter per score, naming the last line it crossed, the one
  whose state now holds: the pause line on a rise from 63 to 90, the 66 restart line on a fall from
  80 to 60. Until 2026-10-14 it ranked pause, then change, then resume whatever the direction, so
  that fall named the pause line and the resume letter never came. A score exactly on a line sits
  on the side where the line does not hold (`sideOfLine`): on a change line it counts as below, as
  `classifyRegime` reads it, and on a pause or restart line it counts as not met, because the rules
  state those strictly (`> 76`, `< 66`). The dedupe key is per score (`threshold:<metric>`), so a
  funding-pressure crossing no longer silences a risk-appetite one in the same week.
- **A plan's own lines.** `/operate` has a step, "Set your own rules" ("Set this plan's lines" until 2026-11-03; `ops-plan-lines`,
  after the rules, live weeks only), that starts from the published rules
  (`planLinesFromRules`) and lets a reader move each number and untick areas. The lines go with
  an email address to `/api/email/subscribe` (`planLines`, parsed whole by `parsePlanLines`;
  malformed lines are refused, not trimmed) and are held as `pendingPlanLines` until the
  confirmation link is clicked, because a request can name any inbox. A record created only to
  watch lines gets no Monday brief. Delivery judges each subscriber's lines reading against
  reading (`evaluatePlanLineCrossings` over `previousSnapshot`), so it runs on a day no
  published alert fired; a pause fires on any of its conditions, a resume on all of them, and
  each area and side mails at most once a week (`plan:<area>:<side>`).
- `/privacy` 2.1 lists the lines among what a subscription stores.

### 1.1.32 Consent for changes (2026-10-01)

- **A confirmed address changes only when its inbox says so.** `subscribe()` used to apply
  `alerts`, `weekly` and reactivation on the request, and `/api/email/subscribe` takes any address,
  so anyone could switch off someone's Monday brief or re-enroll a reader who had unsubscribed.
  For a verified record the request is held as `pendingFlags` (latest request wins; a choice that
  matches the standing one clears its pending change) and applied by `verifyEmail` with the plan
  lines (`withPendingApplied`); the confirmation email describes the record as it will read once
  confirmed. An unverified record takes a request directly, as before: it receives nothing yet.
  `/privacy` 2.1 says so.
- **Corrected 2026-10-02: who can confirm.** The link above carried the subscriber's permanent
  `token`, which every brief and alert footer carries for unsubscribing, so anyone holding one
  forwarded email could request a change and confirm it; the email described only the lines when a
  request also turned the Monday brief off; a request that omitted a flag kept an earlier stranger's
  pending value; held changes never expired and survived unsubscribing; and opening the link applied
  the change, which mail filters that open every link do on their own. Now every request (for any
  record, confirmed or not) replaces what an earlier one left waiting and issues its own
  `confirmToken`, indexed under `email:confirm:` with a 7-day TTL and checked against
  `confirmRequestedAt`; `verifyEmail` takes only that, once. A record that never confirmed and has
  no `confirmToken` (mailed before this) still confirms with its permanent token. `GET
  /api/email/verify` shows `describeConfirmation` (each change, named as a change, for a confirmed
  address, with each area's pause and resume numbers so a reader can tell their own lines from
  someone else's) and a button; `POST` applies it. A link is judged by the record in KV, never an
  isolate's in-memory copy, which can predate the request or unsubscribe that retired it.
  Unsubscribing drops the waiting request. A request that asks a confirmed address for nothing new
  (lines included) gets an email saying so, with no link. Tests:
  `tests/subscriberWeeklyFlag.test.ts` ("who can confirm a change"), `tests/emailVerifyRoute.test.ts`.
- **The rest of the review, 2026-10-02.** `GET /api/email/unsubscribe` unsubscribed on open, and
  every brief and alert carries it, so a link-scanning mail filter could stop a reader's brief on
  delivery; it now shows what stops and a button, and `POST` acts, taking the token from the form or,
  for a mail client's RFC 8058 one-click, from the query. The two pages share `lib/email/actionPage.ts`.
  Confirmation mail had only an IP rate limit; the record now keeps `confirmMailSentAt` (the last
  day's sends) and `confirmationMailCapped` holds a request past three an hour or six a day without
  changing the record or sending, answering the caller the same. Confirm links took the request's
  host as given; they now use it only when it is the site, this worker's own `workers.dev` host
  (production or a preview version, whose subscribers live in its own KV) or localhost, and fall
  back to `siteUrl`. Tests: `tests/emailUnsubscribeRoute.test.ts`, "how much confirmation mail one
  address gets" in `tests/subscriberWeeklyFlag.test.ts`, and the host cases in
  `tests/subscriptionAndCronSecurity.test.ts`. `/privacy` 2.1 says so.
- **Corrected 2026-11-12: the one-click header and http.** The brief, the alerts, the plan-line
  crossings and the month-end letter have sent `List-Unsubscribe` and `List-Unsubscribe-Post` since
  2026-10-30. Cloudflare's send refuses a `List-Unsubscribe` with an http link and refuses the
  whole message with it, and a send triggered by a request (`/api/email/send-weekly`,
  `/api/alert-deliveries`, `/api/month-end-pulse`) took the request's scheme as given, so one made
  over plain http would have failed for every recipient. `resolveEmailBaseUrl` now writes https for
  every public host, and `unsubscribeHeaders` sends nothing for an http link, which a request can
  now choose only on a developer's machine. The binding's type declares `headers`, which it never did. The
  header is now asserted on every stream, not only the brief: `tests/emailShell.test.ts`,
  `tests/alertDelivery.test.ts`, `tests/planLines.test.ts`.
- **Bounces and complaints, 2026-11-12.** A bounce never reaches this Worker: Cloudflare's Email
  Service takes it on `cf-bounce.whether.work`, lists the address, and throws
  `E_RECIPIENT_SUPPRESSED` from the next `send()` to it. Every stream counted that as a failed send,
  so one dead mailbox turned the Monday brief step and the daily alert step red and mailed the ops
  notice every run. The adapter now reports a refusal apart from a failure; the brief, the alerts,
  the plan-line crossings and the month-end letter count it in `refusedRecipients`, never in
  `errors`, and tell the record. Cloudflare also lists a soft bounce for a day, so one refusal only
  dates the record (`deliveryRefusedAt`); a second a day or more later, within 30 days, suppresses
  it. Confirming a request lifts a suppression, since the reader clicked from an email that reached
  them. The in-memory store's send lists now drop suppressed addresses, as the KV store's always
  did. `/privacy` 2.1 says so. Tests: `tests/emailRefusedRecipients.test.ts`.
- **The picker points at plan lines.** Under a picked area's published lines, "Move these lines for
  your plan →" opens `/operate#ops-plan-lines`. The alert form names everything it sends: the
  guidance changing, a score crossing one of its lines, an outsized move in a market input.
- **So does the Monday email.** Under the published lines, text and HTML both link "Move these lines
  for your own plan" to `/operate#ops-plan-lines`. `tests/weeklyBriefPublishReadiness.test.ts` reads
  the sent bodies through a fake `EMAIL` binding, since the stub keeps only the subject.
- `/trust`'s worked example quotes the published lines (`sharedDecisionLines`): resume below 66,
  not 64, which no rule used.

### 1.1.43 Delivery channels: one Slack poster, one email shell, one tally, one send record (2026-10-06)

Every send — the weekly email, the weekly Slack post, the between-Monday alerts, the month-end
pulse and the regime-change push — now goes through `lib/delivery/`.

- **One Slack channel** (`lib/delivery/slack.ts`, `slackChannel`). The targets (the
  `SLACK_WEBHOOK_URL` webhook plus every active stored one) were resolved in three places; they are
  resolved in one. Every post is bounded (10s; the alert and pulse posts had no timeout, so an edge
  that never answered held the cron step to its 60s deadline), and every post retires a webhook
  Slack answers 404/410 for. The month-end pulse never did, so a channel that deleted its webhook
  stayed a target of every pulse. Alerts and the pulse share one block shape
  (`slackAlertBlocks`: header, body, "View brief"); every post now carries
  `Content-Type: application/json`, which only the weekly post set before. The blocks and text
  are unchanged.
- **One tally** (`lib/delivery/fanOut.ts`). A target is sent to, gone (and retired), failed, or
  skipped; the five senders counted those in five shapes. Each route keeps the shape it already
  publishes — the weekly Slack post counts a retired webhook as a failed one, the push result's
  `pruned` is the tally's `retired` — so no response changed.
- **One email shell** (`lib/email/emailShell.ts`, `renderEmailShell`). The alert templates'
  `baseHtml`, the copy of it inline in the weekly brief, and the month-end pulse's own shell are
  one. The copy is why the 2026-09-17 `siteUrl` fix missed the alerts: their links, their
  unsubscribe URL and their plain-text "View full brief" / "Your lines" lines still wrote
  `https://whether.work`, so a preview deployment mailed production links. Every origin in a
  sent email now comes from `lib/siteUrl`. On production that is the same string, and the alert
  and weekly mail are byte-for-byte what they were. The month-end pulse is the one email whose
  HTML changed: it gains the shared footer and the unsubscribe link its HTML part never carried,
  its title is the shell's, and its block is fully escaped (it escaped `<` only, so an `&` or a
  quote in the pasted block went out raw); its plain-text part is unchanged. One `escapeHtml`
  serves every email and the subscription action pages.
- **One answer to "the current snapshot"** (`lib/operatingState/resolveSnapshot.ts`,
  `resolveOperatingSnapshot({ given, onMiss })`). A given snapshot is used as given, with its own
  weekly call unless one is passed; otherwise the stored one; otherwise the caller's named miss
  policy — `"refuse"` (weekly email, month-end pulse) or `"report"`, a report read that serves the
  bundled copy on an outage (alert delivery, the regime check, and the Slack post, which skips the
  store because its report read is `GET /api/brief/slack`'s path and already projects the stored
  snapshot). `lib/export/exportSnapshot.ts` keeps its own resolution on purpose: an export builds
  from the materialized inputs, which is a read, not a send.
- **One readiness check for a send** (`assessSnapshotReadiness`, `assessReadingReadiness`). The
  email judged a snapshot's own flags (`freshness.status`, `provenance.isLive`) and the Slack post
  the treasury's fallback stamp, so a reading marked one way and not the other was sent by one and
  refused by the other. Both read both now, and the email's refusal names the fallback reason when
  there is one. Since 2026-10-14 the check underneath them (`assessPublishReadiness`, which the
  freeze and agent state also call) refuses a reading that scored any of the six FRED macro series
  (the two credit spreads, the Chicago Fed index, VIX, inflation, unemployment) from the bundled
  snapshot, and the refusal names them (`listCachedLiveMacroSeries`, `lib/report/sourceHealth.ts`).
  A live Treasury used to carry a failed macro fetch's snapshot value out as this week's reading.
  The curated startup-market series are snapshots by design and do not count.
- **The weekly sends go out once a week per recipient** (`lib/delivery/onceFor.ts`). Repeat
  protection came in four schemes — per-inbox markers for alert mail (`alert:delivered:*`, a
  seven-day window), one key per month for the month-end pulse (`month-end:last-pulsed`), the
  regime check's `regime:*` last-known state — and none for the weekly email or the weekly Slack
  post, so a manual `POST /api/email/send-weekly` or `POST /api/brief/slack/deliver` after the
  Monday cron sent every subscriber and every channel the same brief again. `onceFor(periodKey)`
  writes one KV key per recipient after that recipient's send succeeds:
  `delivery:once:<period>:<sha256 of the recipient>`, where the period is
  `weekly-email:<ISO week>` or `weekly-slack:<ISO week>` of the send (`2026-w41`), kept 14 days
  (`expirationTtl`). Nothing else in the namespace starts with `delivery:`, and the recipient is
  hashed because a webhook URL is a credential. Per recipient rather than per run, so a run that
  failed part-way can be re-run and reaches only the ones it missed. The cron path respects the
  markers; the two manual routes take `?force=1` (or `?force=true`) to send again on purpose,
  which still writes markers and never overrides the readiness refusal. A skipped recipient is
  reported as `skipped` (absent when zero); an email run where everyone was skipped says so in
  `message`, and a Slack run where every channel was skipped reports
  `status: "skipped_already_posted"`, `ok: true`. A stub email send (no `EMAIL` binding outside
  production) delivered nothing and records nothing, and without a KV binding nothing is recorded
  or skipped, as before. The alert mail's markers are the same store (`sentMarkers`) with its
  seven-day window and its existing keys; the month-end key and the regime state are left as they
  are — one is a whole-run gate the pulse's own comment explains, the other a transition detector,
  not a record of a send.
- **The manual alert runs refuse a saved copy** (fix). `POST /api/check-regime-change` and
  `POST /api/alert-deliveries` pass no snapshot, and with nothing stored both fell back to a report
  read and acted on it unchecked. Offline that read is the bundled 2026-06-17 copy: a manual regime
  check posted "Conditions changed" (Sunny → Stormy) to every Slack target and wrote
  `regime:last-known`, `regime:weeks-to-flip` and `regime:confidence` from it, and a manual alert
  run mailed every opted-in subscriber a regime change and wrote `alert:state` — so the next real
  reading was judged against the copy. Both now ask the weekly sends' readiness question of a
  report read and, when it fails, judge, send and write nothing; the routes answer 503 with
  `ok: false` and `error: "refused_unpublishable: …"` (the alert route keeps its `sent` / `skipped`
  / `alerts` / `errors` fields at zero). A given or stored snapshot is judged as before: the cron
  hands one over on every run, and the stored one is what the cron last judged.
- Tests: `tests/deliveryChannels.test.ts`, `tests/emailShell.test.ts` (production output pinned
  byte for byte; the no-literal-origin rule is a source read, because on production the two are
  the same string), `tests/operatingSnapshotResolution.test.ts`, `tests/alertFallbackReadiness.test.ts`, `tests/deliveryOnceMarkers.test.ts`.

### 1.1.111 The Monday email is a field under the call (2026-11-26)

The owner asked, overriding maintenance mode, for the email signup to become the main action. The
Monday email is the one feature that brings a reader back without asking them to do anything
else. Production had one active subscriber, and the paths to the form were long: on `/` a link
under the call jumped to the fifth section, and on a dated record, where most pasted links land,
the form was at the foot.

- **One field and one button.** `SubscribeForm inline` asks for an address and sends Monday's
  email with alerts. It has no channel or frequency choice, and its button reads "Email me
  Mondays". On `/` it replaces the "Email me Mondays →" link under the call and carries
  `#email-monday`. On `/brief/[week]` it follows "What changed this week" and carries
  `#monday-email`, which the shared-arrival note links. The full form stays at the record's foot
  (`#monday-email-options`).
- **One email field on `/`.** The alert section keeps its question and answer and now links to
  the field under the call ("The Monday email includes them") and to the full form on `/share`
  ("Alerts only, or Slack"). This reverses the 2026-11-04 choice to start a first visit on
  alerts only. A first visit is now offered the Monday email first, and alerts only is one
  click away on `/share`. The homepage load budget falls: 1,325 → 1,305 words and 21 → 17 fields.
- **Counted apart.** A signup from the inline form records `committed` with
  `subscribed_inline`, so the activation report can tell which form converts.
- **Removed.** The full form's `compact`, `showTitle`, `alertsDescribed`, `condition` and
  `defaultFrequency` props, and its hash check, served only the alert section. The full form now
  always starts on Monday.

### 1.1.113 Two more ways to reach the Monday email (2026-12-01)

The owner asked, overriding maintenance mode, for ways to get signups. The signup path itself
worked: `whether.work` is an enabled Cloudflare Email Sending domain, and the form sits under the
call. Nobody reached it. The zone's request log showed no POST to `/api/email/subscribe` in four
weeks, and the activation stream had no `committed` event in 90 days. Most of the fix is
distribution outside the repository. Two gaps were in it:

- **A forwarded email asks its reader to subscribe.** Every subscriber mail (the Monday brief,
  the alerts, the month-end pulse) ends with "Forwarded to you? Get the Monday email" in both
  parts. The link is `/?ref=share#email-monday`, so the reader gets the shared-arrival note, the
  visit counts as a shared link, and the page opens on the form. A forwarded copy used to lead
  only to the brief and to the sender's own unsubscribe link. The line is tied to the
  unsubscribe token (`subscriberFooterText`, `lib/email/emailShell.ts`), so the failure notice
  to the owner carries neither.
- **`/subscribe` redirects to the form.** It is the address people guess and the one said
  aloud, and it answered 404 (three requests in the week before). It is a permanent redirect to
  `/#email-monday` in `next.config.js`; `/api/subscribe` and `/api/email/subscribe` keep their
  paths.

### 1.1.126 One clear ask on each page (2026-12-23)

The owner asked for a critique of the calls to action and took all five points.

- **Answer pages ask for the email.** Under the answer, "Email me when hiring restarts" (or "if hiring pauses", while it
  is open) for the area the answer is about. It is the plan-lines alert `/operate` already sets, on the area's published
  lines, so the email names the area. A second page's area joins the first (`addPlanLines`), and an area the reader set
  numbers for keeps them. A held week or a failed read has no standing, so those offer the Monday email. "Copy decision
  brief" is outlined beside it.
- **One name for the Monday email**, "Email me every Monday" (`MONDAY_EMAIL_LABEL`), for "Get Monday's call" and
  "Subscribe". Alerts only keeps "Email me when it changes".
- **One filled button on Home**, the plan. "Copy brief" and the email are outlined.
- **`/about` links the offer it makes.** "Set your own lines" opens the form on `/operate`. "Contact" is outlined.
- **A next step on three pages**: `/history` asks for the email after its track record, `/signals` leads to the plan and
  the runway planner to "Check a decision", which reads the same figures.

Guarded by `tests/callsToAction.test.tsx`, `tests/homeDiscoverability.test.tsx` and `tests/planLines.test.ts`.

### 1.1.131 Lines written for a Freezing week (2026-12-30)

Every surface was built for all four conditions, in weeks that haven't happened, and read. The site has only been live
in a Freezing week, and these lines were wrong or misleading in another:

- **The "Conditions turned Cloudy" email** gave the week's second action ("Conditions are steady. Continue at the current
  pace") where the brief led with "Protect the revenue you already have". It prints the headline (`weeklyHeadline`).
- **The big-move alert** said "This week's guidance hasn't changed" in the same run that could post "Conditions changed".
  The claim is gone. What to hold off on stays.
- **What would change the guidance, under the evidence against it on `/signals`** (and `get_counterevidence`) was
  written from tight or loose alone, so Cloudy said risk appetite had to clear 50 while it was at 57. It is the sentence
  every other page prints (`buildWeekCallChangesIf`).
- **Cloudy's description** said investors were picky, beside "Investors are still willing to fund you".
- **The plan check** warned that a plan assumes money will "remain cheap while funding pressure is elevated". It asks
  whether the reader can still raise or refinance on good terms.
