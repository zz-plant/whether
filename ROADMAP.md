# Whether Roadmap

This roadmap focuses on shipping a defensible, operator-facing “product strategy weather report.”
Each milestone is tied to the core loop: ingest Treasury data → compute regime → translate into
plain‑English operational constraints with traceable sources.
Prioritized specs for the open items below previously lived in ~~`docs/archive/roadmap-prioritized-spec.md`~~.

## Active focus (2026-10-23): the decision-intelligence loop

The brief's own guidance is now measured, not just published: recorded decisions get followed
up week to week, and each week's call can be stress-tested against evidence for and against
it. This is the loop that feeds the brief back into itself — prioritized by the product rule
(one-screen brief → bounded decisions → transmission → trust), each item with its measure.
Specs for the open items will be added alongside their PRs as they start.

### Shipped (2026-10-23)
- [x] **Decision follow-up records** — ~~`lib/decisionFollowUp.ts`~~, `/api/decision-memory`,
  ~~`app/decisions/decisionRecordPanel.tsx`~~: a WATCH/RECONSIDER row on `/decisions` offers
  Continued / Changed / Deferred with an optional note, stored per-browser (`df:` keyspace)
  against the reading being reviewed, joined newest-first into the record view; the form
  re-offers until the commitment is reviewed against the current reading. Staleness detection
  existed; the operator's response was the missing half.
- [x] **Counterevidence review packet** — `bun run audit:jev-copy -- --mode counterevidence`
  (`lib/jev/counterevidence.ts`): Clef judges relevance, whether the excerpt supports the
  claim, and the challenge direction per candidate. The packet lists what could weaken the
  call (source-supported challenges only), what backs it, the printed change line as the
  reconsideration line, and a review list. No generated claims — every finding carries its own
  wording and citation.
- [x] **Reviewed-case registry** — `data/reviewed-cases/cases.json` +
  `bun run reviewed-cases:add|export-eval|list`: human labels on findings (useful /
  false-alarm) become versioned eval cases; `--mode eval` scores them (artifact and
  counterevidence kinds) with precision/recall/Brier and per-case question versions.
- [x] **Source-pool builder** — `bun run evidence:pool` (`lib/evidencePool.ts`,
  `scripts/pool-builder.ts`): EmbeddingGemma 2 (local Ollama) embeds a recurring passage file
  against the weekly call and writes the counterevidence input. Side tags are retrieval
  hypotheses, not verdicts — measured 2026-10-23: embedding similarity is topic similarity,
  not stance, so Clef classifies stance and the packet's challenge list comes from the model's
  judgment.

### Prioritized next work (build order)

**P1 — wire the measurement into the weekly ritual** (each independently shippable)
1. **Cold-reader as the publish gate** (one-time visitor lens) — the comprehension eval runs
   on the frozen brief; a first-time visitor must find the action, pause line and reversal
   within 60 seconds, or the week ships flagged for a fix. *Measure: comprehension pass/fail
   per published week.*
2. **Weekly packet into the brief data** — the counterevidence packet is generated with the
   weekly freeze so the trust and share surfaces can render it. *Measure: packet present per
   week; challenges found vs review noise.*
3. **Review trail on the agent/export surface** — an MCP tool and a follow-up export so the
   review trail rides the ledger. *Measure: trail reads.*

**P2 — sharper decisions** (needs the draft+verify module, which unlocks 4–7)
4. **Frontier-drafting module** (keystone) — local-model structured draft + Clef fidelity
   check, the pattern in `scripts/advice-corpus/classify.ts` and `scripts/evals/cold-reader.ts`
   lifted into `lib/`. *Measure: draft fidelity against the canonical document.*
5. **Advice corpus → conditional operating rules** into `lib/playbook.ts` (proposal loop 3) —
   cluster the 2,598 classified posts by mechanism (EmbeddingGemma), extract action /
   circumstances / pause / reversal / exceptions, Clef checks each field against its passage,
   a reviewer promotes to the playbooks. Highest product value: bounded decisions. *Measure:
   source-supported rules recovered; important exceptions missed.*
6. **Revisit explanations on the follow-up record** (loop 1's model half) — "this assumption
   moved; here's the reversal line; here's why it matters", drafted and fidelity-checked.
   *Measure: accepted revisit suggestions; unnecessary interruptions.*
7. **Plan repair under company constraints** (loop 4) — frontier proposes two alternative
   commitment sizes/timings, existing `scenarioStudio.ts` arithmetic evaluates cost/runway,
   Clef checks the objective survives. *Measure: constraint violations resolved; adoptions.*

**P3 — trust and transmission**
8. **"What could weaken this call" on the public surface** — the packet rendered compactly on
   the trust page, and one line in the card/Slack artifact with its source. *Measure:
   share/click events on the artifact.*
9. **Social-ready posts** (X / Bluesky / LinkedIn) from the weekly document — canonical copy,
   one-click copy; the card/OG image carries the flip line so the image stands alone in a
   feed. *Measure: copy events per surface.*
10. **Complete answer pages** — every `/answers/` page carries the short answer, this week's
    condition, pause/resume lines, "what would change this", and a link back to the brief; no
    thin pages. *Measure: cold-reader pass on answer pages.*

**P4 — compounding loops**
11. **Cold-reader → targeted revision → retest** (loop 5) — group recurring misunderstandings,
    draft a focused fix, retest. *Measure: 60-second findability trend.*
12. **Reviewed-case sampling of accepted outputs** + duplicate detection (the near-duplicates
    pattern) → Flash/Omni routing tuning (loop 6). *Measure: precision, missed issues,
    abstentions, cost per useful result.*
13. **Meeting material → decision records** (loop 8) — Clef Omni media adapters, draft record,
    operator confirmation, follow-up. *Measure: correction burden; follow-through.*
14. **Forecast tournament** (loop 7, shadow research) — frozen inputs, competing predictions,
    resolution scoring. *Measure: Brier / calibration.*

**Deliberately not prioritized:** per-company share cards on public social (the public artifact
carries the company-agnostic bounded call); retrieval stance-separation (measured to be an
embedding-similarity limit — Clef classifies stance).

## Surface health (2026-10-23): redesign vs rewrite audit

The design-debt sweep (DD-001–DD-063, `docs/design-debt-prioritized.md`) left the core surfaces
clean — `/`, `/signals`, `/operate`, `/trust`, `/resolve`, `/share`, `/history`, `/brief/[week]`
and the answer pages all delegate to the shared shells and follow the design register. A
screenshot pass of both themes and both widths (2026-10-23) confirmed this: no page is broken.

### Redesign — one page, plus the design system

- ~~**`/concepts`**~~ — Shipped (2026-10-23): row dividers migrated to the semantic
  `--border-subtle` token (DD-065).
- **DD-042 — shared primitives.** No `ActionButton` to match `ActionLink`; six tone-chip maps,
  ten container classes against the three documented tiers, four overlay call sites. A pixel-safe
  swap needs a design pass first. *In progress.*
- **DD-043 — light theme is a patch layer.** Remaining raw-palette floors: `text-white` (79),
  `bg-slate` (94), `border-slate` (130), `border-white` (1). Held by
  `tests/repoRules/themeRawPaletteRatchet.test.ts`. *In progress.* It surfaces as low-contrast subtext on
  `/` and near-invisible table borders on `/signals` (both light theme).

### Rewrite — one thin page

- ~~**`/resources/decision-shield-overview`**~~ — Shipped (2026-10-23): rewritten decision-first —
  the page leads with this week's posture, states the three verdicts, the guardrail and the
  reversal, and links to the plan and the decision record (DD-064).

## Immediate priority backlog (live-gap focused)

### Shipped baseline (2026-08-29)
1. ~~**Promote export/share to the Overview header**~~ — Shipped: `CopySlackBriefButton` and `PresentModeButton` in `DecisionHero` header (2026-08-29).
2. ~~**Ship source health panel (stale/failed feed visibility)**~~ — Shipped: System status and Source board on `/trust` with per-source freshness, fallback reasons, and fetch metadata.
3. ~~**Harden API contracts for summary and Signal Ops payloads**~~ — Shipped: `tests/app/api/apiSummaryContracts.test.ts` and `tests/lib/cli/cliContracts.test.ts` provide contract coverage for `/api/weekly`, `/api/monthly`, alerts, and digest.
4. ~~**Finish historical structured archive materialization**~~ — Shipped: `lib/summary/summaryArchive.ts` with deterministic regression coverage.
5. ~~**Consolidate operations IA around live routes**~~ — Shipped: `lib/navigation/informationArchitecture.ts` consolidates live routes (`/`, `/operate`, `/signals`, `/resolve`, `/trust`, `/history`).

### Active focus (community & operator demand)
1. ~~**Scheduled Monday Slack & Email delivery**~~ (Top request #1 & #3) — Shipped: KV-backed multi-team webhook registry (`lib/slack/slackWebhookStore.ts`), connection & test API (`/api/slack/subscribe`), UI destination toggle, and automated Monday delivery fan-out with auto-pruning (2026-09-17). Microsoft Teams joined it (2026-12-04): the same Monday brief, flash and regime alerts and month-end pulse, posted as Adaptive Cards to the Workflows webhook a channel pastes into the form (`lib/teams/`, `/api/teams/subscribe`), through the store and poster Slack now shares (`lib/delivery/webhookStore.ts`, `lib/delivery/webhookChannel.ts`).
2. ~~**Runway & stage decision calibration**~~ (Top request #11 & #12) — Shipped: runway bands (`lib/report/company/operatorRunway.ts`: <6, 6–12, 12–24, 24+ months) scale every stage rule's do-now, pause and reversal lines (`scaleAdjustmentToRunway`), selectable from the hero and the phone header, carried by `?runway=` and the `whether-company-runway` cookie (2026-09-17).
3. ~~**1-slide board deck & investor memo exports**~~ (Top request #31 & #32) — Shipped: `/api/export/board-slide?format=pptx|pdf` writes the meeting slide as a native one-slide PPTX (hand-written OOXML, `lib/export/boardSlideDeck.ts`) or a 16:9 PDF, downloadable from `/share`; the monthly investor update block (`lib/export/investorUpdateSnippet.ts`) copies from `/share` with the regime, its move since the prior month-end, the call, and the runway sentence for the browser's band (2026-09-17).
4. **Linear / Jira epic guardrail tagging** (Top request #4) — Sync macro posture to engineering planning tools to warn on high-risk, speculative bets. *Open decision (2026-09-17): the sync needs each team's Linear API key or Jira token stored server-side, which is a new class of stored secret and a new `/privacy` entry; deferred behind items 3 and 5. A credential-free slice — a per-epic guardrail label and description block an operator pastes themselves, extending the issue-tracker brief on `/share` — is the fallback if tokens are not to be held.*
5. ~~**Mid-week flash alerts & proximity-to-flip watch**~~ (Top request #21 & #22) — Shipped: the daily cron judges the short rate and the 10Y−2Y curve against the previous read (`lib/alert/flashMoves.ts`: a quarter point on the rate or twenty points on the curve between consecutive reads) and pushes a critical alert by email and Slack the day it lands, outside the weekly cooldown; the hero's Conditions cell carries a flip watch (`lib/report/scores/flipProximity.ts`) stating the market move that would change the call, in the input's units (2026-09-17).

## Engagement by cadence (WAU / DAU / QAU / engineering cadences)

The product's own activation model (`lib/activationFunnel.ts`) declares weekly return the north star, so WAU is the natural metric and DAU is the structural stretch. Treating the cadences as one problem breaks the weekly ritual. Each cadence gets its own loop, and no cadence uses cadence-synced notifications — ~~`lib/push/sendRegimePush.ts`~~ only wakes subscribers on real moves because a notification that fires whether or not anything happened is one people turn off, and then the one that mattered never arrives.

### WAU — breadth of the weekly ritual
- [x] **Deliver to a room, not a person** — Monday fan-out into `#leadership` ships; growth is channel presence (multi-channel, bot invite) so one adopter carries a roomful of weekly readers. Reuses `lib/slack/slackWebhookStore.ts`.
- [x] **Meeting artifact for the Monday slot** — board slide, investor memo, and `/share` formats ship; the return payoff is keeping the artifact calendar-timed so the brief is pulled into recurring staff syncs.
- [x] **Sharpen the delta so the return pays** — Shipped: the weekly operator brief (Slack/email/export) now carries the flip watch in the market's units (`lib/export/weeklyOperatorBrief.ts`, `DECISION_CONTRACT_LABELS.watch.flipWatch`), the same sentence the hero prints, so a pasted artifact states what has to happen on the curve or the bill (2026-09-18).
- [ ] **Fix the funnel leak before adding surface** — `visited → oriented → committed → returned` is measured; the biggest WAU win is whichever step is leaking, not a new feature. Since 2026-10-01 16:37 UTC (#1480) `oriented` counts any deliberate act on `/` for every visit and a browser can opt out of measurement, so read the funnel from then with the owner's browsers turned off. The report covers completed ISO weeks only: the first full week measured this way is 2026-w41 (Oct 5–11), in the Monday report from Oct 12. Reading it outside the cron needs `CLOUDFLARE_ACCOUNT_ID` and an analytics read token (`lib/telemetry/analyticsQuery.ts`).

### DAU — event and state only, never cadence
- [x] **Flash days are the honest DAU spikes** — `lib/alert/flashMoves.ts` fires on real market moves, irregularly; DAU rises on those days and cannot be scheduled.
- [x] **Productize the quiet day** — Shipped: `buildQuietDayRead` (`lib/report/scores/flipProximity.ts`) + `QuietDayRead` render a call-unchanged verdict with the nearest flip distance under the live call on `/`, from the same snapshot the hero draws; nothing on a week the call moved (2026-09-18). Since 2026-10-07 it says what would change the guidance through the contract's own line (`buildQuietDayRead` in `lib/report/changes/decisionMovement.ts`: the nearer change line in points, or a held week's condition), not the nearest market move (`docs/decisions/feature-log/01-product-surfaces.md` §1.1.55).
- [x] **Push only on real moves** — already the design (`sendRegimePush.ts`); preserve it, it is the guardrail that keeps push an accelerator instead of a churn driver.

### QAU — monthly/quarterly stakes as return reasons
- [x] **Month-end pulse** — Shipped: `lib/alert/monthEndPulse.ts` fires once per month rollover, only when the reading differs from the prior month-end (same 0.5-point cut the investor update's own wording uses), delivering the investor-update block by email and Slack; wired into the daily cron after `summary-history` and `/api/month-end-pulse` for manual runs (2026-09-18).
- [x] **Regenerate the investor update at month-end** — Shipped with the pulse: the block is regenerated from `buildInvestorUpdateSnippetParts` against the prior month-end and delivered on the operator's letter deadline, not the app's (2026-09-18).
- [x] **Board-deck return** — Shipped: `SinceLastVisit` classifies the return gap off the stored last-seen week and, for `within_month`/`lapsed`, leads with a delta panel (regime, call, flip proximity) plus a one-click board deck at the browser's stage; no identity joins (2026-09-18).
- [x] **Planning-window returns** — Shipped: the lapsed-return panel links back to the runway bands (`#runway-notes`), whose notes rescale client-side without a reload (2026-09-18).
- [x] **History/compare as the lapsed-user magnet** — Shipped: `SinceLastVisit` (`app/components/home/SinceLastVisit.tsx`) links a `within_month`/`lapsed` returner to `/history/compare` with their last-visit month pre-selected from the stored week slug; no date picking, no identity join.

### Sprint ceremonies — weekly execution commitments
- [x] **Grooming guardrail tags** — Shipped: `buildGuardrailTagBlocks` (`lib/export/issueTrackerBrief.ts`) builds one paste-ready block per business area (posture, `Action now` / `Pause if` / `Change course if`, flip watch, week stamp), copyable from `/share` (`GuardrailTagControls`); no tokens, no tracker integration (2026-09-18). Since 2026-10-07 the block's "What would change this guidance" is the brief's own "Conditions change if" sentence, not a market move (§1.1.55).
- [x] **Commitment lint in planning** — Shipped: MCP `lint_sprint_goal` (`lib/agent/tools.ts`) takes a sprint goal or story plan and returns `holds | pauses | needs_reversal_guardrail` with the bounded rule's pause trigger and reversal, reusing `stressTestDecisionPlan` (2026-09-18).
- [x] **Standup flip line** — Shipped: `buildStandupFlipLine` (`lib/report/scores/flipProximity.ts`) produces a one-sentence standup input ("Call unchanged, 0.08% from flip; no pace change"), copyable from `/share` (`ShareCopyControls`) for daily and sprint ceremonies (2026-09-26). Since 2026-10-07 it is `buildStandupLine` (`lib/report/changes/decisionMovement.ts`): "Conditions changed to Stormy; review pace. Conditions change if: Risk appetite rises 9 pts to clear 50 (41 today).", and on a held week "Guidance on hold this week; no pace change." with the hold's condition (§1.1.55).
- [x] **Sprint-posture recap + retro violation report** — Shipped: `auditSprintDecisions` (`lib/report/decisions/sprintRetro.ts`) compares logged decisions or candidate commitments against the regime's bounded pause lines and returns the mismatches; read-only, exposed as MCP `audit_sprint_retro` (#1636, 2026-10-22).

**Non-goal for sprint presence**: do not become a sprint tool (scrum dashboards, burndown, velocity). Presence stays decision-shaped — the macro guardrail attached to commitments, not a project manager.

### Kanban — posture on the flow, not on a calendar
- [x] **WIP caps derived from the regime** — Shipped: `buildWipGuidance` (~~`lib/report/wipPolicy.ts`~~) turns the regime into a numeric cap on parallel bets (SCARCITY/DEFENSIVE 1, VOLATILE 2, EXPANSION 3), scaled by the runway bands and floored at one, copyable from `/share` (2026-09-18).
- [x] **Card-level guardrail tags** — Shipped with the sprint grooming tags above: one block per business area from `/share`, carrying posture, pause trigger, flip condition, and flip watch (2026-09-18).
- [x] **Persistent board embed** — Shipped: `data-whether-embed="call-strip"` in `public/embed.js` renders regime + call + flip distance from the same snapshot the hero draws (~~`app/api/embed/route.ts`~~), with a format toggle in ~~`app/share/embedBuilder.tsx`~~.
- [x] **Pull-policy pause/resume language** — Shipped: `buildPullPolicyBlocks` (`lib/report/decisions/operatingCalls.ts`) re-verbs the pause/resume conditions as pull rules ("Pull: … / Stop pulling when: … / Resume when: …"), copyable from `/share` (`PullPolicyControls`); the stop/resume lines are the bounded rules' own conditions verbatim (2026-09-18).
- [x] **Flash alerts as an expedite signal** — Shipped: `FLASH_EXPEDITE_LINE` (`lib/alert/flashMoves.ts`) frames every flash as the expedite lane ("before the next pull, review in-flight work that depends on this move") in the email (text + HTML) and the Slack post; the guidance sentence is now one constant (`FLASH_GUIDANCE`) both channels share, where Slack carried its own copy (2026-10-29).

**Non-goal for kanban presence**: do not become a board tool (WIP tracking, cycle-time analytics, flow dashboards). Presence stays decision-shaped — the regime sets the pull policy, cards carry the guardrail, the board carries the live call.

## Milestone 0 — Repo scaffolding (Week 0)
- [x] Establish Next.js 14 + TypeScript strict + Tailwind baseline.
- [x] Add core directories: `app/`, `lib/`, `data/`, `public/`.
- [x] Add `lib/types.ts` with Regime Engine interfaces.
- [x] Add `lib/regimeEngine.ts` with explainable scoring and classification.
- [x] Add `data/snapshot_fallback.json` for offline mode.

## Milestone 1 — Live Sensor Array (Week 1)
- [x] Implement `/api/treasury` route:
  - [x] Fetch from FRED Treasury constant-maturity series.
  - [x] Keep US Treasury Fiscal Data API for validation/provenance cross-checks.
  - [x] Normalize to `TreasuryData` shape.
  - [x] Cache daily (`revalidate: 86400`).
  - [x] Fallback to snapshot with `isLive: false`.
  - [x] Always return `source`, `record_date`, `fetched_at`.
- [x] Build Sensor cards:
  - [x] Base rate (1M yield) with tooltip explanation.
  - [x] Curve slope (10Y − 2Y) with tooltip explanation.
  - [x] Source + timestamp on every card.

## Milestone 2 — Regime Hero + Playbook (Week 2)
- [x] Regime Hero:
  - [x] Regime badge (Scarcity/Defensive/Volatile/Expansion).
  - [x] Short description that translates jargon into operational constraints.
- [x] Playbook lists:
  - [x] STOP / START / FENCE with reasons.
  - [x] Keep lists short and action‑oriented.

## Milestone 3 — Decision Shield (Week 3)
- [x] Dropdown-driven inputs (Lifecycle, Category, Action).
- [x] Verdict card (Safe / Risky / Dangerous) with:
  - [x] 2–4 bullets tied to sensor states.
  - [x] Guardrail constraint.
  - [x] Reversal trigger.
- [x] Copy-to-clipboard output for easy sharing.

## Milestone 4 — Time Machine (Week 4)
- [x] Historical mode:
  - [x] Month/Year picker.
  - [x] Server fetch with `record_date:lte:YYYY-MM-DD`.
  - [x] Banner that clearly marks historical context.
- [x] Handle missing data and “latest available” lookup.

## Milestone 5 — UX Polish + Verification (Week 5)
- [x] Cockpit-style layout with high-density panels.
- [x] Accessibility pass: keyboard nav, focus states, reduced motion.
- [x] Verify offline mode + snapshot labeling.
- [x] Add footer disclaimer: “Not Financial Advice.”
- [x] Add an executive decision brief block with a single recommendation + risk badge.
- [x] Add a “what changed since last read” delta panel on Overview with a Time Machine link.
- [x] Add inline “signal translation” helpers for jargon-heavy metrics.
- [x] Promote export/share actions (copy-ready leadership brief) to the Overview header. Shipped: `CopySlackBriefButton` and `PresentModeButton` in `DecisionHero` header (2026-08-29).

## Milestone 6 — Reliability + Regression Tests (Week 6)
- [x] Unit tests for:
  - [x] Regime scoring boundaries.
  - [x] Classification rules.
  - [x] Decision Shield verdicts.
- [x] Add data parsing tests for Treasury response normalization.

## Milestone 7 — Operator Demand Expansion (Week 7)
- [x] Broaden macro inputs beyond the yield curve (inflation, unemployment, credit spreads) with explicit source links.
- [x] Add adjustable regime thresholds with audit trails for custom tuning.
- [x] Expose Decision Shield on a primary live route. Shipped: the `Test a decision` step on `/operate` (`#ops-decision-shield`, `DecisionShieldPanel`).
- [x] Add export/share flows (PDF, slide-ready summary, scheduled email or Slack brief).
- [x] Build an Insight Database with citations to evidence and historical precedents.
- [x] Add time-series comparisons (“then vs now”) with regime change diffs.
- [x] Add alerts/notifications on regime changes.
- [x] Surface saved Decision Shield scenarios/presets. Shipped: the `Saved scenarios` section inside `DecisionShieldPanel` on `/operate`.
- [x] Surface deep data provenance per sensor (direct source URLs, formulas, timestamps).
- [x] Introduce an API/export endpoint for embedding regimes in internal dashboards.

## Milestone 8 — CXO Function Replacement (Week 8)
- [x] CFO / Finance Strategy mode:
  - [x] Translate regime outputs into runway, burn, and capital efficiency guardrails.
  - [x] Budget planning export with macro posture summary and source citations.
- [x] COO / Operating Strategy posture board:
  - [x] Company-wide execution constraints and operating cadences tied to regime shifts.
  - [x] Guardrail checklists for cross-functional planning reviews.
- [x] CTO/CPO Strategic Planning overlays:
  - [x] Roadmap posture toggles (growth vs. efficiency) with regime-aligned guidance.
  - [x] Hiring and pricing decision templates tied to current sensors.
- [x] Head of Strategy briefing suite:
  - [x] One-page executive brief with regime narrative, risk flags, and reversal triggers.
  - [x] Planning memo generator for leadership syncs with copy-ready language.

## Milestone 9 — Signal Ops + Briefing Pack (Week 9)
- [x] Promote export/share actions (copy-ready leadership brief) to the Overview header. Shipped (2026-08-29).
- [x] Launch executive briefing pack (Slack/email/slide-ready) with citations and regime summary.
- [x] Add regime-shift alerting with reason codes and Time Machine deep links.
- [x] Add weekly digest output with “what changed” delta summary.
- [ ] Allow role-specific alert routing (CFO/COO/CTO/CPO presets). Partial: alert decisions carry `department` and `rolePreset` tags (`lib/alert/alertEvaluator.ts`, 2026-09-04), but no delivery path reads them, so every subscriber and Slack webhook receives every alert.

## Milestone 10 — Decision Memory + Scenario Studio (Week 10)
- [x] Decision Memory log with immutable records (regime, sensors, thresholds, sources). Shipped: append-only ledger on `/operate/memory` with CSV export (2026-09).
- [x] Scenario presets library with shareable templates on a shipped route. Shipped: presets on `/operate/scenarios` (2026-09-04).
- [x] Counterfactual slider view with explicit “Simulated” labeling on a shipped route. Shipped: dual rate/slope sliders and banner on `/operate/scenarios` (2026-09-04).
- [x] Then-vs-now comparisons baked into the Scenario Studio. Shipped: live baseline vs counterfactual delta panel on `/operate/scenarios` (2026-09-04).
- [x] Assumption locking banner to keep posture choices explicit in reviews. Shipped: assumption health verdicts and simulation guardrails (2026-09-04).

## Milestone 11 — Evidence + Data Reliability (Week 11)
- [x] Live macro fetchers for CPI, unemployment, and BBB spreads with source URLs.
- [x] Evidence pack upgrades: Insight Database citations and Fossil Record view. Shipped: Fossil Record table on `/signals` (2026-09-04).
- [x] Data freshness health checks with explicit fallback reasons. Shipped: freshness timestamps and fallback status on `/trust` Source board.
- [x] Add a "source health" panel that surfaces stale/failed data feeds. Shipped: System status and Source board on `/trust`.

## Milestone 12 — Automated Transmission & Ritual Embedding (Week 12)
- [x] Multi-team Slack delivery with scheduled Monday digest into `#leadership` with welcome test ping. Shipped: `SlackWebhookStore`, `/api/slack/subscribe`, UI channel toggle, and `deliverSlackBrief` fan-out with auto-pruning (2026-09-17).
- [x] Zero-login automated executive email brief delivery with copy-ready decision bullets. Shipped: `sendWeeklyBrief` and `subscriberStore` with Cloudflare Email adapter.
- [ ] Live Notion and Coda embed / sync block for PRDs and quarterly planning documents.
- [ ] Linear and Jira initiative / epic macro-guardrail sync (flag speculative bets during Scarcity/Defensive).
- [x] Mid-week emergency flash alerts for unexpected regime changes (intraday spread blowouts, emergency rate cuts). Shipped: `lib/alert/flashMoves.ts`, wired through `checkRegimeChange` (Slack) and `runScheduledAlertDelivery` (email) on both crons (2026-09-17).
- [x] Proximity-to-flip watch indicator ("0.08% on 10Y-2Y curve away from shifting regime"). Shipped: `lib/report/scores/flipProximity.ts`, rendered in the hero's Conditions cell (2026-09-17).

## Milestone 13 — Company-Calibrated Decisions (Week 13)
- [x] Dynamic runway-scaled guardrails (<6m, 12m, 24m+ cash bands) scaling stop/start/fence rules. Shipped: `lib/report/company/operatorRunway.ts` and `scaleAdjustmentToRunway` in `boundedDecisionRules.ts` (2026-09-17).
- [x] Stage profile presets (Seed vs. Series A vs. Growth) adjusting hiring speed and burn tolerance. Shipped: `lib/report/company/operatorStage.ts` and the per-stage adjustments in `boundedDecisionRules.ts` (see `docs/decisions/feature-log/01-product-surfaces.md` §1.1.7, 2026-09-06).
- [ ] Sector overlays (B2B SaaS vs. Consumer vs. DeepTech / AI Infrastructure).
- [x] Bootstrapped / profitable mode (decoupling VC fundraising assumptions, calibrating for pricing power and gross margin). Shipped: decoupled investor assumptions in Decision Shield, added gross margin calibration and buffer checks (2026-09-26).
- [ ] ARR-per-employee and burn multiple efficiency benchmark thresholds.
- [x] Plan without a finance lead: cash in the bank, spend and revenue in place of a runway figure. Shipped: `cashUsd` and `resolveProfileRunway` in `lib/operatorProfile.ts` work runway out as cash ÷ (spend − revenue) for every surface; one net-burn definition (`netMonthlyBurnUsd`) fixes the commitment test, runway notes and stress test, which divided by spend and overstated runway whenever revenue came in; the runway planner restates its plan as the cash-out month, raise dates and cuts in dollars (`describeRunwayPlanInYourNumbers`) (#1485, 2026-10-01).
- [x] Testing a decision against your own cash on `/` was first-visit only. Shipped: `CommitmentTestDisclosure` under the area table in "What it changes" (2026-10-02).
- [x] Runway planner raise-window calibration. The burn multiple (spend ÷ revenue) was uncapped, so $1k of revenue scored critical where $0 scored moderate, and 20 months at $150k spend and $20k revenue read "start the raise now". Shipped: capped at the no-revenue 4x (2026-10-02).
- [x] A company's own lines on its own runway ("start raising at 12 months", "pause hiring at 9"), each dated at today's net burn. Shipped: `#ops-runway-lines` on the planner, carried by the link and the memo (2026-10-02).
- [x] Crossing emails that differ by company. Every company on the published lines is emailed the same day; the plan-lines form can now send the reader's runway band, and the email says what the crossing means at it (`describePlanLineCrossing`) (2026-10-02).
- [ ] Tech talent heat index integration (WARN notices and layoffs tracking) to calibrate hiring pacing.

## Milestone 14 — Governance & Executive Artifacts (Week 14)
- [x] 1-slide board deck export (native PPTX and presentation-ready PDF). Shipped: `/api/export/board-slide`, linked from `/share` and `/api-docs` (2026-09-17).
- [x] Monthly investor update snippet generator (2-paragraph copyable block with regime, delta, and runway implications). Shipped: "Investor update" on `/share` (2026-09-17).
- [ ] White-label / unbranded PDF and slide exports for PE/advisors and board directors.
- [ ] Board pre-read memo template (structured 2-page Markdown/PDF for leadership syncs).
- [ ] Audit-proof Decision Memory export for compliance, board scrutiny, and compensation reviews.

## Milestone 15 — Platform Ecosystem & Portfolio Intelligence (Week 15)
- [ ] Model Context Protocol (MCP) server expansion and typed client SDK (`@whether/sdk`).
- [ ] Native Zapier and Make.com connectors for custom operator workflows.
- [ ] GitHub Action for macro-aware PR & architecture reviews (flagging high-variable-cost cloud spend in tight regimes).
- [ ] VC / Multi-Company Health Matrix (portfolio-wide runway vs. macro sensitivity view).
- [ ] Bulk portfolio broadcast tools for VC platform and accelerator leads.

---

### Development stories (planned)
- As a product leader, I can see a curated Insight Database so I understand how macro regimes translate into concrete product and engineering constraints.
- As an operator, I can copy Decision Shield guidance tied to current sensors so I can validate hires, rewrites, and launches with traceable reasoning.
- As a team lead, I can receive the Monday brief directly in our `#leadership` Slack channel without logging in.
- As a founder, I can export a 1-slide PPTX board summary that aligns investors on macro posture in under a minute.
- As a CFO, I can enter our cash runway and see stop/fence/start rules scaled specifically to our remaining months.
- As a founder without a finance lead, I enter cash in the bank, monthly spend and monthly revenue and see the month cash runs out, when to start raising, and any cut in dollars. (Shipped #1485, 2026-10-01.)
- As an engineering executive, I can tag epics in Linear that violate current capital efficiency bounds.
- As a strategy lead, I can subscribe to mid-week flash alerts when a rate shock or credit blowout threatens our posture.
- As a VC operating partner, I can inspect a health matrix of 40 portfolio companies against current macro tightness.
- As an operator returning after a long gap, I see what changed since my last read and a fresh board deck, not a blank page. (QAU)
- As a sprint lead, I paste this sprint's goal and see whether it holds, pauses, or needs a reversal guardrail under the current regime. (Sprint ceremonies)
- As an engineering manager, I paste a per-epic guardrail label into Linear without storing any token. (Sprint ceremonies)
- As a kanban team, I see the current call and flip distance on a persistent board embed, and the regime sets our WIP cap and pull-policy pauses. (Kanban)
- As an operator, I record what I did about a decision whose conditions moved (kept / changed / deferred), and next week's record shows the trail. (Decision-intelligence loop, shipped.)
- As a leader, I see what could weaken this week's call, with the source, before I share it — the call comes with its strongest objection. (Decision-intelligence loop, P3.)
- As a first-time visitor, I can find what to do, when to pause, and what would reverse it within a minute — and the published week was tested for exactly that. (Decision-intelligence loop, P1.)
- As a strategy lead, I adopt a bounded operating rule the archive surfaced — action, circumstances, pause and reversal — or reject it with a reason that banks an eval case. (Decision-intelligence loop, P2.)

### Success criteria
- Every output is traceable to a public source and includes timestamps.
- Operators can copy/paste a defensible, plain‑English decision rationale in under 60 seconds.
- Ritual transmission works without requiring the user to open a browser tab every Monday.
- Offline mode is explicit and safe.
- WAU and QAU each have a working return loop; DAU spikes are event-driven only, never cadence-synced.
- Every published week passes the first-visitor comprehension test: action, pause line and reversal are findable in under 60 seconds.

---

## Explicit Non-Goals & Rejected Feature Traps (What We Will Not Build)

To protect the core product loop (**signals → posture → decision delta → bounded action → shareable artifact**) and prevent product sprawl, the following high-demand community requests are explicitly rejected:

1. **No Bloomberg / TradingView Terminal Replication:**
   - *Why rejected:* Operators repeatedly upvote requests for crypto liquidity, oil/energy commodity prices, and intraday stock tick charts. Whether's mission is not to explain or display the market; it is to deliver an operational verdict.
2. **No Speculative Fed Forecasting / Prediction Crystal Ball:**
   - *Why rejected:* Users ask "Predict what the Fed will do next month." Whether is a pacing instrument with explicit numeric thresholds, not a macroeconomic opinion blog or speculative forecasting tool.
3. **No Black-Box Monte Carlo Financial Models:**
   - *Why rejected:* Complex probabilistic multi-variable simulations obscure the derivation. Decisions must remain traceable to public formulas with visible constants on `/trust`.
4. **No Generic Uncurated BI Dashboards:**
   - *Why rejected:* Adding custom SQL queries or arbitrary chart widgets creates new-system overhead and destroys the 60-second decision transmission speed.

---

## Acquisition readiness (Reforge)
Track these items to present Whether as a Reforge-grade operating system.
- [x] Executive brief CTA is primary in the Overview header. Shipped: `CopySlackBriefButton` is the primary hero action (2026-08-29).
- [x] Weekly/monthly briefing APIs are stable and copy-ready with citations. Shipped: `/api/weekly`, `/api/monthly`, `/brief.md`, and `/api/integrations/weekly-mandate` (2026-08).
- [ ] Insight Database includes precedent case studies per regime.
- [x] Decision Memory logs are immutable and exportable. Shipped: `/api/decision-memory` and `/decisions` (2026-09), both removed 2026-11-15. `/operate/memory` was retired into a redirect to `/history` — which is the *published* archive, not the reader's own — and this line went on claiming it for weeks, during which no browser could read or write the ledger at all.
- [x] Role-based presets ship for CFO/COO/CTO/CPO workflows. Shipped: stakeholder briefs on /operate (2026-09-04). Alerts are tagged by role but not yet routed by it (see Milestone 9).
- [x] Source health panel surfaces stale or failed data feeds. Shipped: System status and Source board on `/trust`.
- [x] Live macro fetchers replace snapshot-only CPI/unemployment/BBB inputs. Shipped: live FRED fetchers in `lib/fred.ts` (2026-08).
