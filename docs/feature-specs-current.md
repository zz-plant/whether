# Current feature specs (as built)

This is the short index by surface. The dated record behind it moved to
[docs/decisions/feature-log/](decisions/feature-log/README.md) — open the file the
table below links, or search the log's headings, when you need the why; do not read it end to end.

Whether is an operator briefing system for leadership teams answering three recurring
questions: what regime are we in, what should we do now, and which decisions are misaligned
with current macro conditions. Dynamic decision copy follows one bounded contract across
weekly, evidence, trust, export and monthly-summary surfaces: name the action, the measurable
pause threshold, and the reversal condition.

## Surfaces

The homepage's visible area rows retain every required restart condition. `buildHomeAreaRows` carries the complete canonical restart text separately from the one-line distance slots used for measurement (`tests/app/components/home/intuitiveReading.test.tsx`). A pause may show one sufficient trigger because its numeric conditions combine with `or`.

The homepage's first screen is the call, what is on hold and when it restarts (2026-12-08). One "Before you act" line under the call carries its caveats (`describeHeroConfidence`, `tests/lib/report/home/heroConfidence.test.ts`): sources not current, inputs the scores leave out and the areas counting them would add (areas already on hold are not repeated), and a rates-only comparison. The explanatory sections fold every week under one "Why" (`QuietWeekFold`); a quiet week keeps its "Nothing is close to changing" line. The Monday email field under the call is the page's one email call to action ("Email me every Monday"); the held-area rows point to it, and alerts only, Slack and Teams are its options line. On the score figures both rules read worse on the left, with the ends labelled and the gap between an area's pause and restart lines shaded.

The direction beside the conditions says which way they went (2026-12-30). A change to milder conditions reads "Easing this week" even while areas are still on hold, and the action stays the holding one until they restart. The same conditions read "Conditions unchanged this week", also in a week that puts areas on hold (`resolveWeeklyTone`, `tests/repoRules/fourConditions.test.tsx`). Log §1.1.132.

What would change the conditions names the score that changes them (2026-12-30): six points past a line, at a second reading, with the other score six points clear of its own line too. "Conditions change if" and "Next change" count the points to that score (56, not 50), the interest-rate terms translate the same move, and a week already past a line says only what is left. The change lines themselves stay 70 and 50, "where conditions can change" (`clearOfLine`, `buildFlipThreshold`, `tests/lib/callChangeWording.test.ts`). Log §1.1.133.

Each area row opens in place on what not to say yes to, what each of its lines takes in market terms and a note to copy (`buildAreaDecision`, 2026-12-22), and each score prints the sum that makes it with its public series linked, on `/` and on every weekly record that stored its rates (`buildScoreCheck`, `tests/lib/report/scores/scoreCheck.test.tsx`). Log §1.1.114. A week frozen with Treasury's rates file offers it for download under its sums (`BriefSourceNote`, `tests/lib/report/brief/briefSourceData.test.tsx`); earlier weeks say none was saved. Log §1.1.115.

Every line a page prints stands beside the score it waits on (`describeSideFromNow`, 2026-12-22), and a page prints the one side of a rule that can change its area: the restart of one on hold, the pause of any other. Pastes, exports and the API keep the bare line (`tests/app/components/ui/lineFromToday.test.tsx`). Log §1.1.116.

Progressive disclosure on the homepage (2026-12-08): the evidence (what changed, why, what would change it, the record) is one block behind "Why Freezing?", with how close each area is to changing in it since 2026-12-23. The page prints each area's standing and each score once (log §1.1.122). Each part leads with one answer and folds the rest in first-HTML `<details>`: "On hold" gives how many months moved this far and the latest, with the month bars under "See every month"; "Has this happened before?" names the closest earlier stretch, with the plot under "See every stretch"; each "What's changed" row says what its signal measures in one line (`signalPlainEnglish[key].inBrief`), with history under "Score history and market inputs"; "What would change our mind?" gives the nearest trigger and the rules, with the chart, its switches and the rate translation under "Explore the chart". The card's "Rules for" line is the stage, runway and horizon panel itself (`CompanyCalibration` `rulesFor`), and a brief row opens that area's own detail in the areas section (`DecisionPicker`).

| Surface | Canonical code | Tests | Log |
| --- | --- | --- | --- |
| Weekly brief / homepage | `app/page.tsx`, `app/homePageModel.ts`, `app/components/DecisionHero.tsx`, `lib/report/homeBrief/homeBriefModel.ts`, `lib/report/decisions/decisionKnobs.ts` | `tests/lib/report/homeBrief/homeBriefModel.test.ts`, `tests/app/components/home/homeRouteDecisionTransmissionContract.test.tsx` | [01 home-brief](decisions/feature-log/01-product-surfaces/home-brief.md), [01 guidance-and-lines](decisions/feature-log/01-product-surfaces/guidance-and-lines.md) |
| Plan / operate | `app/operate/`, `app/operate/planningPageModel.ts` | `tests/app/operate/planningExecutionStepper.test.ts`, `tests/app/operate/planningCliPage.test.tsx` | [01 plan-and-runway](decisions/feature-log/01-product-surfaces/plan-and-runway.md), [05](decisions/feature-log/05-playbooks-summaries-and-briefings.md) |
| Share / export | `app/share/page.tsx`, `lib/export/`, `lib/report/brief/briefDocument.ts` | `tests/lib/export/briefFormatsPinned.test.ts`, `tests/lib/report/brief/briefDocument.test.ts` | [01 share-and-exports](decisions/feature-log/01-product-surfaces/share-and-exports.md), [05](decisions/feature-log/05-playbooks-summaries-and-briefings.md) |
| Signals / evidence | `app/signals/`, `lib/report/data/reportEvidence.ts` | `tests/app/signals/signalReadingPanelCopy.test.tsx`, `tests/lib/report/signals/signalClusterReading.test.ts` | [01 signals-and-trust](decisions/feature-log/01-product-surfaces/signals-and-trust.md), [02](decisions/feature-log/02-data-sourcing-and-provenance.md) |
| Trust / provenance | `app/signals/components/guidanceChecks.tsx`, `app/trust/`, `lib/report/data/trustStatus.ts` | `tests/lib/report/data/trustStatusFailureModes.test.ts` | [01 signals-and-trust](decisions/feature-log/01-product-surfaces/signals-and-trust.md), [02](decisions/feature-log/02-data-sourcing-and-provenance.md), [09](decisions/feature-log/09-vocabulary-and-trust-state.md) |
| History / archive | `app/history/page.tsx`, `lib/report/brief/publishedBriefs.ts` | `tests/lib/report/brief/publishedBriefs.test.ts`, `tests/app/brief/publishedBriefPageOrder.test.tsx` | [01 history-and-scoring](decisions/feature-log/01-product-surfaces/history-and-scoring.md), [05](decisions/feature-log/05-playbooks-summaries-and-briefings.md) |
| Answers / SEO | `app/answers/`, `lib/seo/` | `tests/app/answers/answerPageReaderCopy.test.tsx`, `tests/lib/seo/answerIndexationPolicy.test.ts` | [01 answers-and-guides](decisions/feature-log/01-product-surfaces/answers-and-guides.md), [01 agents-and-search](decisions/feature-log/01-product-surfaces/agents-and-search.md), [06](decisions/feature-log/06-apis.md) |
| Companies / roles | `app/companies/`, `app/roles/`, `lib/report/company/companyRoles.ts` | `tests/app/companyPages.test.tsx`, `tests/app/rolePages.test.tsx` | [01 companies-and-roles](decisions/feature-log/01-product-surfaces/companies-and-roles.md) |
| APIs / agent | `app/api/`, `lib/agent/`, `lib/mcp/` | `tests/lib/agentInterface.test.ts`, `tests/lib/agent/agentDiscoveryParity.test.ts` | [01 agents-and-search](decisions/feature-log/01-product-surfaces/agents-and-search.md), [06](decisions/feature-log/06-apis.md) |
| Regime engine | `lib/regimeEngine.ts`, `lib/regimeEngineCore.ts`, `lib/regimeEngineScoring.ts`, `lib/report/wording/regimeDescription.ts` | `tests/lib/regimeEngine.test.ts`, `tests/lib/regimeEngineProperties.test.ts` | [01 history-and-scoring](decisions/feature-log/01-product-surfaces/history-and-scoring.md), [03](decisions/feature-log/03-regime-engine-and-scoring.md) |
| Playbooks / bounded decisions | `lib/playbook.ts`, `lib/report/decisions/operatingCalls.ts`, `lib/thresholds.ts` | `tests/lib/playbook.test.ts` | [04](decisions/feature-log/04-decision-support-tooling.md), [05](decisions/feature-log/05-playbooks-summaries-and-briefings.md) |
| Data sourcing | `lib/marketData/`, `lib/fred.ts`, `data/` | `tests/lib/macroSnapshot.test.ts` | [02](decisions/feature-log/02-data-sourcing-and-provenance.md) |
| Email, Slack and alerts | `lib/email/`, `lib/delivery/`, `lib/alert/` | `tests/lib/slack/slackBriefDelivery.test.ts`, `tests/lib/alert/alertRouting.test.ts` | [01 alerts-and-email](decisions/feature-log/01-product-surfaces/alerts-and-email.md) |
| Header, footer and page frames | `lib/navigation/informationArchitecture.ts`, `app/components/globalHeaderNavClient.tsx` | `tests/lib/navigation/navigationInformationArchitecture.test.ts`, `tests/lib/navigation/globalHeaderNavigation.test.ts` | [01 navigation-and-shell](decisions/feature-log/01-product-surfaces/navigation-and-shell.md) |

## Cross-cutting

- **Perceived latency** — route-shaped loading shells (`RouteLoadingShell`, `PageLoadingShell`), optimistic setting controls with a pending state, decorative data loaded after paint (`/search` bee), intent-based artifact warmup (`app/components/assetWarmup.ts`), touch prefetch on the shared segmented control, and the shared homepage report cache (`lib/report/home/homePageData.ts`) read by route context and `/api/health`.
- **Non-goals** — [07](decisions/feature-log/07-non-goals.md)
- **Demo and interactive features** — [08](decisions/feature-log/08-demo-and-interactive-features.md)
- **Vocabulary and trust-state consolidation** — [09](decisions/feature-log/09-vocabulary-and-trust-state.md)
- **Layout, type, color and controls** — [01 design-system](decisions/feature-log/01-product-surfaces/design-system.md)
- **Editorial vocabulary** — [`docs/editorial-guardrails.md`](editorial-guardrails.md); log [01 wording](decisions/feature-log/01-product-surfaces/wording.md)
- **One-screen brief contract** — [`docs/one-screen-weekly-brief-spec.md`](one-screen-weekly-brief-spec.md)

## Where old § references went

The entries kept their numbers. If you followed a `docs/feature-specs-current.md §1.1.x`
link, the entry is in the log file for its top-level section:

| Old reference | Now |
| --- | --- |
| §1.x | [01-product-surfaces](decisions/feature-log/01-product-surfaces.md), the index: find the number in its table |
| §2.x | [02-data-sourcing-and-provenance](decisions/feature-log/02-data-sourcing-and-provenance.md) |
| §3.x | [03-regime-engine-and-scoring](decisions/feature-log/03-regime-engine-and-scoring.md) |
| §4.x | [04-decision-support-tooling](decisions/feature-log/04-decision-support-tooling.md) |
| §5.x | [05-playbooks-summaries-and-briefings](decisions/feature-log/05-playbooks-summaries-and-briefings.md) |
| §6.x | [06-apis](decisions/feature-log/06-apis.md) |
| §7.x | [07-non-goals](decisions/feature-log/07-non-goals.md) |
| §8.x | [08-demo-and-interactive-features](decisions/feature-log/08-demo-and-interactive-features.md) |
| §9.x | [09-vocabulary-and-trust-state](decisions/feature-log/09-vocabulary-and-trust-state.md) |
