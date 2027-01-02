<!-- Part of the feature log. Index: ./README.md -->

## 1) Product surfaces (UI routes)

This file is the index to section 1. The entries are in `01-product-surfaces/`, one file per area
of the site, and kept their numbers: to follow a citation such as "01-product-surfaces.md §1.1.88",
find `| 1.1.88 |` below and open its link. An entry that changed several pages is filed under the
one it changed most, so also search the folder for your component or route
(`rg -n 'RunwayPlanner' docs/decisions/feature-log/`).

#### Areas

| File | Covers |
| --- | --- |
| [home-brief.md](01-product-surfaces/home-brief.md) | `/`: its sections, order, first visit, returning reader and first screen. |
| [plan-and-runway.md](01-product-surfaces/plan-and-runway.md) | `/operate` and its runway planner and scenario studio, and the stage and runway settings the rules read. |
| [history-and-scoring.md](01-product-surfaces/history-and-scoring.md) | `/history`, `/calibration` and `/brief/[week]`, what a week is compared with, and what the scores are made from. |
| [signals-and-trust.md](01-product-surfaces/signals-and-trust.md) | `/signals`, `/trust`, `/resolve` and `/about`: where the numbers come from and whether to believe them. |
| [share-and-exports.md](01-product-surfaces/share-and-exports.md) | `/share`, every copy control, the slide, the brief card and link-preview images. |
| [answers-and-guides.md](01-product-surfaces/answers-and-guides.md) | `/answers/*`, `/resources/*`, and `/concepts` with its study of startup advice. |
| [companies-and-roles.md](01-product-surfaces/companies-and-roles.md) | `/companies/*` and `/roles/*`. |
| [navigation-and-shell.md](01-product-surfaces/navigation-and-shell.md) | The header, tab bar, menu, command palette, footer, report shell, and which routes exist. |
| [alerts-and-email.md](01-product-surfaces/alerts-and-email.md) | The Monday email and its forms, Slack posts, between-Monday alerts, consent, delivery and calendar holds. |
| [design-system.md](01-product-surfaces/design-system.md) | Type, color, spacing, glyphs, controls, touch targets, screenshots and drawings, on any page. |
| [guidance-and-lines.md](01-product-surfaces/guidance-and-lines.md) | How the rules become sentences: pause and restart lines, distances, what moved, and the same claim on every surface. |
| [wording.md](01-product-surfaces/wording.md) | Copy passes over the whole site: headings, vocabulary, retired names and repeated sentences. |
| [agents-and-search.md](01-product-surfaces/agents-and-search.md) | What an assistant or crawler reads: agent formats, `/brief.md`, `get_answer`, page titles and structured data. |

#### Adding an entry

1. Append it to the end of the area file, as `### <number> <title> (<YYYY-MM-DD>)`. The number is
   one above the highest §1.1.N in the table below.
2. Add one row to the end of the table below.

`tests/featureLogIndex.test.ts` fails with the exact row to paste when one is missing or out of date.

#### Entries

In log order. Two entries numbered in this section are in
[09-vocabulary-and-trust-state.md](09-vocabulary-and-trust-state.md): §1.1.74 and a second §1.1.73,
"Controls read as instrument parts".

| § | Entry | Date |
| --- | --- | --- |
| — | [The company-role and role-stage cross-product is retired](01-product-surfaces/companies-and-roles.md#the-company-role-and-role-stage-cross-product-is-retired-2026-12-13) | 2026-12-13 |
| — | [Three header groups, and the record band on History only](01-product-surfaces/navigation-and-shell.md#three-header-groups-and-the-record-band-on-history-only-2026-11-25) | 2026-11-25 |
| — | [Caller-owned decision checks and advisory artifact audits](01-product-surfaces/agents-and-search.md#caller-owned-decision-checks-and-advisory-artifact-audits-2026-10-17) | 2026-10-17 |
| — | [Current reading and disclosure behavior](01-product-surfaces/home-brief.md#current-reading-and-disclosure-behavior-2026-09-24) | 2026-09-24 |
| — | [Responsive reading behavior](01-product-surfaces/design-system.md#responsive-reading-behavior-2026-10-03) | 2026-10-03 |
| — | [Shared page spacing](01-product-surfaces/design-system.md#shared-page-spacing-2026-10-04) | 2026-10-04 |
| 1.0a | [Four groups: This week, Plan, History, Guides](01-product-surfaces/navigation-and-shell.md#10a-four-groups-this-week-plan-history-guides-2026-10-08-renamed-2026-10-28) | 2026-10-08 |
| 1.0b | [What the reader may hear, by role and on the brief](01-product-surfaces/answers-and-guides.md#10b-what-the-reader-may-hear-by-role-and-on-the-brief-2026-10-31) | 2026-10-31 |
| 1.0 | [Rationalized IA (one screen + reachable depth)](01-product-surfaces/navigation-and-shell.md#10-rationalized-ia-one-screen--reachable-depth) | — |
| 1.1 | [Weekly briefing (/)](01-product-surfaces/home-brief.md#11-weekly-briefing-) | — |
| 1.1.0q | [Quiet weeks fold, the reader's decision is kept, and settings live in one place](01-product-surfaces/home-brief.md#110q-quiet-weeks-fold-the-readers-decision-is-kept-and-settings-live-in-one-place-2026-11-03) | 2026-11-03 |
| 1.1.0s | [One side of each rule on the brief, the map's readings as a table, a quiet Monday email](01-product-surfaces/home-brief.md#110s-one-side-of-each-rule-on-the-brief-the-maps-readings-as-a-table-a-quiet-monday-email-2026-11-03) | 2026-11-03 |
| 1.1.0u | [One decision answered before any is picked](01-product-surfaces/home-brief.md#110u-one-decision-answered-before-any-is-picked-2026-11-03) | 2026-11-03 |
| 1.1.0t | [The card for a reader without the macro background](01-product-surfaces/home-brief.md#110t-the-card-for-a-reader-without-the-macro-background-2026-11-03) | 2026-11-03 |
| 1.1.0v | [Every area's rule, grouped by what changes it](01-product-surfaces/home-brief.md#110v-every-areas-rule-grouped-by-what-changes-it-2026-11-03) | 2026-11-03 |
| 1.1.0w | [Places a reader presses and gets nothing](01-product-surfaces/design-system.md#110w-places-a-reader-presses-and-gets-nothing-2026-11-03) | 2026-11-03 |
| 1.1.0x | [A visible way out of everything that covers the page](01-product-surfaces/design-system.md#110x-a-visible-way-out-of-everything-that-covers-the-page-2026-11-03) | 2026-11-03 |
| 1.1.1 | [Decision Hero operator shortcuts](01-product-surfaces/home-brief.md#111-decision-hero-operator-shortcuts-2026-08-29) | 2026-08-29 |
| 1.1.1-r | [Easier is up and right on every drawing](01-product-surfaces/design-system.md#111-r-easier-is-up-and-right-on-every-drawing-2026-11-03) | 2026-11-03 |
| 1.1.1a | [Bounded rules are data; the sentences are derived](01-product-surfaces/guidance-and-lines.md#111a-bounded-rules-are-data-the-sentences-are-derived-2026-09-08) | 2026-09-08 |
| 1.1.1c | [A reading follows the rule; it does not sit in parentheses inside it](01-product-surfaces/guidance-and-lines.md#111c-a-reading-follows-the-rule-it-does-not-sit-in-parentheses-inside-it-2026-10-09) | 2026-10-09 |
| 1.1.1b | [Wayfinding and visual weight](01-product-surfaces/navigation-and-shell.md#111b-wayfinding-and-visual-weight-2026-09-08) | 2026-09-08 |
| 1.1.2 | [Bounded decisions moved to Plan](01-product-surfaces/plan-and-runway.md#112-bounded-decisions-moved-to-plan-2026-09-01) | 2026-09-01 |
| 1.1.3 | [Board Governance Annex export](01-product-surfaces/history-and-scoring.md#113-board-governance-annex-export-2026-08-29) | 2026-08-29 |
| 1.1.4 | [Command palette and keyboard shortcuts](01-product-surfaces/navigation-and-shell.md#114-command-palette-and-keyboard-shortcuts-2026-08-29) | 2026-08-29 |
| 1.1.5 | [Calendar ritual integration](01-product-surfaces/alerts-and-email.md#115-calendar-ritual-integration-2026-08-29) | 2026-08-29 |
| 1.1.6 | [Heading copy pass](01-product-surfaces/wording.md#116-heading-copy-pass-2026-09-02) | 2026-09-02 |
| 1.1.7 | [One stage, one profile, honest empty states](01-product-surfaces/plan-and-runway.md#117-one-stage-one-profile-honest-empty-states-2026-09-06) | 2026-09-06 |
| 1.1.8 | [The base rate is named as the series that is read](01-product-surfaces/signals-and-trust.md#118-the-base-rate-is-named-as-the-series-that-is-read-2026-09-06) | 2026-09-06 |
| 1.1.9 | [Pages that were halves of one page](01-product-surfaces/navigation-and-shell.md#119-pages-that-were-halves-of-one-page-2026-09-06) | 2026-09-06 |
| 1.1.10 | [Copy controls that reported a copy that did not happen](01-product-surfaces/share-and-exports.md#1110-copy-controls-that-reported-a-copy-that-did-not-happen-2026-09-06) | 2026-09-06 |
| 1.1.11 | [The share panel copied a blurb about the product, not the brief](01-product-surfaces/share-and-exports.md#1111-the-share-panel-copied-a-blurb-about-the-product-not-the-brief-2026-09-07) | 2026-09-07 |
| 1.1.12 | [One weekly call, four models of it](01-product-surfaces/share-and-exports.md#1112-one-weekly-call-four-models-of-it-2026-09-08) | 2026-09-08 |
| 1.1.13 | [The week closes with a record, not a checkmark](01-product-surfaces/home-brief.md#1113-the-week-closes-with-a-record-not-a-checkmark-2026-09-08) | 2026-09-08 |
| 1.1.14 | [Two panels that were one change from failing the budget](01-product-surfaces/share-and-exports.md#1114-two-panels-that-were-one-change-from-failing-the-budget-2026-09-08) | 2026-09-08 |
| 1.1.14a | [Modes and settings that changed nothing](01-product-surfaces/navigation-and-shell.md#1114a-modes-and-settings-that-changed-nothing-2026-09-07) | 2026-09-07 |
| 1.1.14b | [Alert mail that could not reach anyone](01-product-surfaces/alerts-and-email.md#1114b-alert-mail-that-could-not-reach-anyone-2026-09-07) | 2026-09-07 |
| 1.1.14c | [Controls at the wrong layer of parentage](01-product-surfaces/navigation-and-shell.md#1114c-controls-at-the-wrong-layer-of-parentage-2026-09-07) | 2026-09-07 |
| 1.1.14d | [Header, nav and footer, looked at rather than reasoned about](01-product-surfaces/navigation-and-shell.md#1114d-header-nav-and-footer-looked-at-rather-than-reasoned-about-2026-09-07) | 2026-09-07 |
| 1.1.15 | [What the removal audit could not justify keeping](01-product-surfaces/home-brief.md#1115-what-the-removal-audit-could-not-justify-keeping-2026-09-14) | 2026-09-14 |
| 1.1.16 | [Decision latency and runway-conditioned notes](01-product-surfaces/plan-and-runway.md#1116-decision-latency-and-runway-conditioned-notes-2026-09-14) | 2026-09-14 |
| 1.1.17 | [Sitewide declutter](01-product-surfaces/design-system.md#1117-sitewide-declutter-2026-09-15) | 2026-09-15 |
| 1.1.18 | [Runway as a second axis, the slide as a file, and the day a move lands](01-product-surfaces/plan-and-runway.md#1118-runway-as-a-second-axis-the-slide-as-a-file-and-the-day-a-move-lands-2026-09-17) | 2026-09-17 |
| 1.1.19 | [The score through its weather](01-product-surfaces/home-brief.md#1119-the-score-through-its-weather-2026-09-17) | 2026-09-17 |
| 1.1.20 | [Slack weekly delivery, subscribed channels, and the flip](01-product-surfaces/alerts-and-email.md#1120-slack-weekly-delivery-subscribed-channels-and-the-flip-2026-09-18) | 2026-09-18 |
| 1.1.21 | [A first visit gets one question, not the whole brief](01-product-surfaces/home-brief.md#1121-a-first-visit-gets-one-question-not-the-whole-brief-2026-09-23) | 2026-09-23 |
| 1.1.22 | [Every copy counts, and a copy is claimed only when it happened](01-product-surfaces/share-and-exports.md#1122-every-copy-counts-and-a-copy-is-claimed-only-when-it-happened-2026-09-23) | 2026-09-23 |
| 1.1.22a | [A company's situation, read against what the rules say](01-product-surfaces/plan-and-runway.md#1122a-a-companys-situation-read-against-what-the-rules-say-2026-11-04) | 2026-11-04 |
| 1.1.22b | [A ticker fills a public company's figures](01-product-surfaces/plan-and-runway.md#1122b-a-ticker-fills-a-public-companys-figures-2026-11-04) | 2026-11-04 |
| 1.1.22c | [Guidance by company and role](01-product-surfaces/companies-and-roles.md#1122c-guidance-by-company-and-role-2026-11-04) | 2026-11-04 |
| 1.1.22d | [Guidance by role, with no company](01-product-surfaces/companies-and-roles.md#1122d-guidance-by-role-with-no-company-2026-11-05) | 2026-11-05 |
| 1.1.23 | [The runway band lives in the cookie, not the address](01-product-surfaces/plan-and-runway.md#1123-the-runway-band-lives-in-the-cookie-not-the-address-2026-09-23) | 2026-09-23 |
| 1.1.24 | [The confidence record stopped bundling the archive](01-product-surfaces/history-and-scoring.md#1124-the-confidence-record-stopped-bundling-the-archive-2026-09-23) | 2026-09-23 |
| 1.1.24a | [The phone gets the reading, not the shell](01-product-surfaces/navigation-and-shell.md#1124a-the-phone-gets-the-reading-not-the-shell-2026-09-25) | 2026-09-25 |
| 1.1.24b | [The confidence record grades the recent year](01-product-surfaces/history-and-scoring.md#1124b-the-confidence-record-grades-the-recent-year-2026-09-25) | 2026-09-25 |
| 1.1.25 | [The brief card says what the exports say](01-product-surfaces/share-and-exports.md#1125-the-brief-card-says-what-the-exports-say-2026-09-29) | 2026-09-29 |
| 1.1.26 | [Every comparison names what it is against](01-product-surfaces/history-and-scoring.md#1126-every-comparison-names-what-it-is-against-2026-09-29) | 2026-09-29 |
| 1.1.27 | [Say what moved the score](01-product-surfaces/history-and-scoring.md#1127-say-what-moved-the-score-2026-09-29) | 2026-09-29 |
| 1.1.28 | [Say what the move did to the decisions](01-product-surfaces/guidance-and-lines.md#1128-say-what-the-move-did-to-the-decisions-2026-09-29) | 2026-09-29 |
| 1.1.29 | [Put the call where the eye lands first](01-product-surfaces/design-system.md#1129-put-the-call-where-the-eye-lands-first-2026-09-30) | 2026-09-30 |
| 1.1.30 | [A visit that touched nothing can be counted, and a first visit sees its question](01-product-surfaces/home-brief.md#1130-a-visit-that-touched-nothing-can-be-counted-and-a-first-visit-sees-its-question-2026-09-30) | 2026-09-30 |
| 1.1.31 | [Alerts on the lines the rules use, and a plan's own lines](01-product-surfaces/alerts-and-email.md#1131-alerts-on-the-lines-the-rules-use-and-a-plans-own-lines-2026-10-01) | 2026-10-01 |
| 1.1.31a | [One rule for "could change next week"](01-product-surfaces/guidance-and-lines.md#1131a-one-rule-for-could-change-next-week-2026-10-01) | 2026-10-01 |
| 1.1.32 | [Consent for changes](01-product-surfaces/alerts-and-email.md#1132-consent-for-changes-2026-10-01) | 2026-10-01 |
| 1.1.32a | [Visual relationship and causal navigation across weekly brief sections](01-product-surfaces/home-brief.md#1132a-visual-relationship-and-causal-navigation-across-weekly-brief-sections-2026-10-02) | 2026-10-02 |
| 1.1.33 | [One drawing of the score ladders on the homepage](01-product-surfaces/home-brief.md#1133-one-drawing-of-the-score-ladders-on-the-homepage-2026-10-05) | 2026-10-05 |
| 1.1.34 | [One trust line per report route, drawn in the intro](01-product-surfaces/signals-and-trust.md#1134-one-trust-line-per-report-route-drawn-in-the-intro-2026-10-05) | 2026-10-05 |
| 1.1.35 | [`/share`: one format picker instead of a wall of sections](01-product-surfaces/share-and-exports.md#1135-share-one-format-picker-instead-of-a-wall-of-sections-2026-10-06) | 2026-10-06 |
| 1.1.36 | [`/operate` opens on the reader's decision, not a copy of the brief](01-product-surfaces/plan-and-runway.md#1136-operate-opens-on-the-readers-decision-not-a-copy-of-the-brief-2026-10-06) | 2026-10-06 |
| 1.1.37 | [Pages reached from search open on the brief's card](01-product-surfaces/answers-and-guides.md#1137-pages-reached-from-search-open-on-the-briefs-card-2026-10-06) | 2026-10-06 |
| 1.1.38 | [A published week opens on the brief's card](01-product-surfaces/history-and-scoring.md#1138-a-published-week-opens-on-the-briefs-card-2026-10-06) | 2026-10-06 |
| 1.1.39 | [`/history` answers its two questions in order](01-product-surfaces/history-and-scoring.md#1139-history-answers-its-two-questions-in-order-2026-10-06) | 2026-10-06 |
| 1.1.40 | [The governance guides: one copy of each section, the reference folded](01-product-surfaces/answers-and-guides.md#1140-the-governance-guides-one-copy-of-each-section-the-reference-folded-2026-10-06) | 2026-10-06 |
| 1.1.41 | [Two page frames: report and reading](01-product-surfaces/navigation-and-shell.md#1141-two-page-frames-report-and-reading-2026-10-06) | 2026-10-06 |
| 1.1.42 | [The homepage, after a product-design critique](01-product-surfaces/home-brief.md#1142-the-homepage-after-a-product-design-critique-2026-10-06) | 2026-10-06 |
| 1.1.43 | [Delivery channels: one Slack poster, one email shell, one tally, one send record](01-product-surfaces/alerts-and-email.md#1143-delivery-channels-one-slack-poster-one-email-shell-one-tally-one-send-record-2026-10-06) | 2026-10-06 |
| 1.1.44 | [The homepage's first screen carries the news](01-product-surfaces/home-brief.md#1144-the-homepages-first-screen-carries-the-news-2026-10-06) | 2026-10-06 |
| 1.1.45 | [Resolve answers, and Evidence's questions carry their answers](01-product-surfaces/signals-and-trust.md#1145-resolve-answers-and-evidences-questions-carry-their-answers-2026-10-07) | 2026-10-07 |
| 1.1.46 | [`/operate` leads with this week's rules](01-product-surfaces/plan-and-runway.md#1146-operate-leads-with-this-weeks-rules-2026-10-07) | 2026-10-07 |
| 1.1.47 | [Shared chrome: the report intro on a phone, the footer and /concepts](01-product-surfaces/navigation-and-shell.md#1147-shared-chrome-the-report-intro-on-a-phone-the-footer-and-concepts-2026-10-07) | 2026-10-07 |
| 1.1.48 | [`/trust` leads with its sources; `/share` shows what it hands over](01-product-surfaces/signals-and-trust.md#1148-trust-leads-with-its-sources-share-shows-what-it-hands-over-2026-10-07) | 2026-10-07 |
| 1.1.49 | [One sentence per slot: the template copy that filled in the wrong value](01-product-surfaces/guidance-and-lines.md#1149-one-sentence-per-slot-the-template-copy-that-filled-in-the-wrong-value-2026-10-07) | 2026-10-07 |
| 1.1.50 | [The rest of the sweep: evidence cards, summaries, embed and alerts, replayed months](01-product-surfaces/guidance-and-lines.md#1150-the-rest-of-the-sweep-evidence-cards-summaries-embed-and-alerts-replayed-months-2026-10-07) | 2026-10-07 |
| 1.1.51 | [Two owner calls: replays judged on their own inputs; "this week" against last week](01-product-surfaces/history-and-scoring.md#1151-two-owner-calls-replays-judged-on-their-own-inputs-this-week-against-last-week-2026-10-07) | 2026-10-07 |
| 1.1.52 | [Contradictions left from the sweeps](01-product-surfaces/guidance-and-lines.md#1152-contradictions-left-from-the-sweeps-2026-10-07) | 2026-10-07 |
| 1.1.53 | [The weekly basis survives a scoring change](01-product-surfaces/history-and-scoring.md#1153-the-weekly-basis-survives-a-scoring-change-2026-10-07) | 2026-10-07 |
| 1.1.54 | [One week's guidance, said once on every surface](01-product-surfaces/guidance-and-lines.md#1154-one-weeks-guidance-said-once-on-every-surface-2026-10-07) | 2026-10-07 |
| 1.1.55 | [The rest of the ledger, held on every surface](01-product-surfaces/guidance-and-lines.md#1155-the-rest-of-the-ledger-held-on-every-surface-2026-10-07) | 2026-10-07 |
| 1.1.56 | [The newcomer's guide uses the page's words; each tab says what it is for](01-product-surfaces/home-brief.md#1156-the-newcomers-guide-uses-the-pages-words-each-tab-says-what-it-is-for-2026-10-08) | 2026-10-08 |
| 1.1.57 | [Titles in the words people search, dated by the data](01-product-surfaces/agents-and-search.md#1157-titles-in-the-words-people-search-dated-by-the-data-2026-10-08) | 2026-10-08 |
| 1.1.58 | [The homepage facelift: a quiet ground and a louder call](01-product-surfaces/home-brief.md#1158-the-homepage-facelift-a-quiet-ground-and-a-louder-call-2026-10-08) | 2026-10-08 |
| 1.1.59 | [The brief remembers the decision, and the facelift's loose ends](01-product-surfaces/home-brief.md#1159-the-brief-remembers-the-decision-and-the-facelifts-loose-ends-2026-10-08) | 2026-10-08 |
| 1.1.60 | [One vocabulary, one headline, one count](01-product-surfaces/wording.md#1160-one-vocabulary-one-headline-one-count-site-review-2026-10-09) | 2026-10-09 |
| 1.1.61 | [Glyphs beside the words: conditions, areas and line states](01-product-surfaces/design-system.md#1161-glyphs-beside-the-words-conditions-areas-and-line-states-2026-10-09) | 2026-10-09 |
| 1.1.62 | [The meeting slide's cards wrap their text](01-product-surfaces/share-and-exports.md#1162-the-meeting-slides-cards-wrap-their-text-2026-10-09) | 2026-10-09 |
| 1.1.63 | [One place per fact](01-product-surfaces/wording.md#1163-one-place-per-fact-2026-10-09) | 2026-10-09 |
| 1.1.64 | [`/concepts` tests whether advice moves with the conditions](01-product-surfaces/answers-and-guides.md#1164-concepts-tests-whether-advice-moves-with-the-conditions-2026-10-09) | 2026-10-09 |
| 1.1.65 | [Decoration that encodes something: generated-design tropes removed](01-product-surfaces/design-system.md#1165-decoration-that-encodes-something-generated-design-tropes-removed-2026-10-09) | 2026-10-09 |
| 1.1.66 | [The call is scored on the record's inputs](01-product-surfaces/history-and-scoring.md#1166-the-call-is-scored-on-the-records-inputs-2026-10-09) | 2026-10-09 |
| 1.1.67 | [The archive scores the Chicago Fed index too](01-product-surfaces/history-and-scoring.md#1167-the-archive-scores-the-chicago-fed-index-too-2026-10-09) | 2026-10-09 |
| 1.1.68 | [Candidate rate ramps, scored beside each reading and used for nothing](01-product-surfaces/history-and-scoring.md#1168-candidate-rate-ramps-scored-beside-each-reading-and-used-for-nothing-2026-10-09) | 2026-10-09 |
| 1.1.69 | [The Synoptic palette](01-product-surfaces/design-system.md#1169-the-synoptic-palette-2026-10-09) | 2026-10-09 |
| 1.1.70 | [The record's charts and sentences state what the data shows](01-product-surfaces/history-and-scoring.md#1170-the-records-charts-and-sentences-state-what-the-data-shows-2026-10-09) | 2026-10-09 |
| 1.1.71 | [Generated sentences say each thing once, in order of weight](01-product-surfaces/wording.md#1171-generated-sentences-say-each-thing-once-in-order-of-weight-2026-10-12) | 2026-10-12 |
| 1.1.72 | [/history's charts say where the line is](01-product-surfaces/history-and-scoring.md#1172-historys-charts-say-where-the-line-is-2026-10-12) | 2026-10-12 |
| 1.1.73 | [Engineering work against the payback bar, in the runway planner](01-product-surfaces/plan-and-runway.md#1173-engineering-work-against-the-payback-bar-in-the-runway-planner-2026-10-13) | 2026-10-13 |
| 1.1.75 | [`/concepts` counts every post, not only the famous ones](01-product-surfaces/answers-and-guides.md#1175-concepts-counts-every-post-not-only-the-famous-ones-2026-10-13) | 2026-10-13 |
| 1.1.76 | [What a market move means at the reader's scale](01-product-surfaces/guidance-and-lines.md#1176-what-a-market-move-means-at-the-readers-scale-2026-10-13) | 2026-10-13 |
| 1.1.77 | [`/brief.md` states the decision readiness verdict](01-product-surfaces/agents-and-search.md#1177-briefmd-states-the-decision-readiness-verdict-2026-10-14) | 2026-10-14 |
| 1.1.78 | [Whether is free](01-product-surfaces/signals-and-trust.md#1178-whether-is-free-2026-10-14) | 2026-10-14 |
| 1.1.79 | [Ease-of-use pass: one answer per week, units that match, settings folded](01-product-surfaces/home-brief.md#1179-ease-of-use-pass-one-answer-per-week-units-that-match-settings-folded-2026-10-14) | 2026-10-14 |
| 1.1.80 | [Distances the reader can act on](01-product-surfaces/guidance-and-lines.md#1180-distances-the-reader-can-act-on-2026-10-21) | 2026-10-21 |
| 1.1.81 | [The ceiling tag means the ceiling; the pause line stays on the scale](01-product-surfaces/history-and-scoring.md#1181-the-ceiling-tag-means-the-ceiling-the-pause-line-stays-on-the-scale-2026-10-21) | 2026-10-21 |
| 1.1.82 | [The plain-language derivation folds on a stable week](01-product-surfaces/signals-and-trust.md#1182-the-plain-language-derivation-folds-on-a-stable-week-2026-10-21) | 2026-10-21 |
| 1.1.83 | [The brief's column joins the page-measure registry](01-product-surfaces/design-system.md#1183-the-briefs-column-joins-the-page-measure-registry-2026-10-21) | 2026-10-21 |
| 1.1.84 | [Connecting an agent covers the CLI, not only the config file](01-product-surfaces/agents-and-search.md#1184-connecting-an-agent-covers-the-cli-not-only-the-config-file-2026-10-21) | 2026-10-21 |
| 1.1.85 | [DD-043's ratchet holds; the first raw family migrates](01-product-surfaces/design-system.md#1185-dd-043s-ratchet-holds-the-first-raw-family-migrates-2026-10-21) | 2026-10-21 |
| 1.1.86 | [Crossing sentences read as American English](01-product-surfaces/wording.md#1186-crossing-sentences-read-as-american-english-2026-10-21) | 2026-10-21 |
| 1.1.87 | [Every frame is a screenshot](01-product-surfaces/design-system.md#1187-every-frame-is-a-screenshot-2026-10-27) | 2026-10-27 |
| 1.1.88 | [Frames worth opening: the open question, drawn, answer first](01-product-surfaces/design-system.md#1188-frames-worth-opening-the-open-question-drawn-answer-first-2026-10-27) | 2026-10-27 |
| 1.1.89 | [Doors to what was already built](01-product-surfaces/navigation-and-shell.md#1189-doors-to-what-was-already-built-2026-10-27) | 2026-10-27 |
| 1.1.90 | [One size per role, and nothing on a phone under 12px](01-product-surfaces/design-system.md#1190-one-size-per-role-and-nothing-on-a-phone-under-12px-2026-10-27) | 2026-10-27 |
| 1.1.91 | [One action a week, on the API surfaces too](01-product-surfaces/agents-and-search.md#1191-one-action-a-week-on-the-api-surfaces-too-2026-10-27) | 2026-10-27 |
| 1.1.92 | [Controls stay under the finger](01-product-surfaces/design-system.md#1192-controls-stay-under-the-finger-2026-10-27) | 2026-10-27 |
| 1.1.93 | [A link opens what the sender had open](01-product-surfaces/design-system.md#1193-a-link-opens-what-the-sender-had-open-2026-10-27) | 2026-10-27 |
| 1.1.94 | [What a technical audit found](01-product-surfaces/design-system.md#1194-what-a-technical-audit-found-2026-10-27) | 2026-10-27 |
| 1.1.95 | [Say it once](01-product-surfaces/wording.md#1195-say-it-once-2026-10-27) | 2026-10-27 |
| 1.1.96 | [Said the way a colleague would say it](01-product-surfaces/wording.md#1196-said-the-way-a-colleague-would-say-it-2026-10-28) | 2026-10-28 |
| 1.1.97 | [Words people search for, and the names they use](01-product-surfaces/wording.md#1197-words-people-search-for-and-the-names-they-use-2026-10-28) | 2026-10-28 |
| 1.1.98 | [The weekly call leads at every horizon](01-product-surfaces/home-brief.md#1198-the-weekly-call-leads-at-every-horizon-2026-10-29) | 2026-10-29 |
| 1.1.99 | [Wrapped rows get a row gap](01-product-surfaces/design-system.md#1199-wrapped-rows-get-a-row-gap-2026-10-29) | 2026-10-29 |
| 1.1.100 | [`/share` keeps one format per job](01-product-surfaces/share-and-exports.md#11100-share-keeps-one-format-per-job-2026-11-03) | 2026-11-03 |
| 1.1.101 | [One side of each rule per area](01-product-surfaces/guidance-and-lines.md#11101-one-side-of-each-rule-per-area-2026-11-03) | 2026-11-03 |
| 1.1.102 | [Distances a reader can judge](01-product-surfaces/guidance-and-lines.md#11102-distances-a-reader-can-judge-2026-11-03) | 2026-11-03 |
| 1.1.103 | [Phone chrome](01-product-surfaces/navigation-and-shell.md#11103-phone-chrome-2026-11-06) | 2026-11-06 |
| 1.1.104 | [Controls, one of each](01-product-surfaces/design-system.md#11104-controls-one-of-each-2026-11-06) | 2026-11-06 |
| 1.1.105 | [Ten pages got a structure, not a coat of paint](01-product-surfaces/design-system.md#11105-ten-pages-got-a-structure-not-a-coat-of-paint-2026-11-06) | 2026-11-06 |
| 1.1.106 | [The scenario studio gets keys, and one mark for a list position](01-product-surfaces/plan-and-runway.md#11106-the-scenario-studio-gets-keys-and-one-mark-for-a-list-position-2026-11-07) | 2026-11-07 |
| 1.1.107 | [The pictures that leave the site](01-product-surfaces/share-and-exports.md#11107-the-pictures-that-leave-the-site-2026-11-17) | 2026-11-17 |
| 1.1.108 | [Drawing what the pages only said](01-product-surfaces/design-system.md#11108-drawing-what-the-pages-only-said-2026-11-18) | 2026-11-18 |
| 1.1.109 | [Questions as people ask them](01-product-surfaces/agents-and-search.md#11109-questions-as-people-ask-them-2026-11-25) | 2026-11-25 |
| 1.1.110 | [`get_answer` opens on the page's sentence](01-product-surfaces/agents-and-search.md#11110-get_answer-opens-on-the-pages-sentence-2026-11-25) | 2026-11-25 |
| 1.1.111 | [The Monday email is a field under the call](01-product-surfaces/alerts-and-email.md#11111-the-monday-email-is-a-field-under-the-call-2026-11-26) | 2026-11-26 |
| 1.1.112 | [Patterns across the record, drawn](01-product-surfaces/history-and-scoring.md#11112-patterns-across-the-record-drawn-2026-12-01) | 2026-12-01 |
| 1.1.113 | [Two more ways to reach the Monday email](01-product-surfaces/alerts-and-email.md#11113-two-more-ways-to-reach-the-monday-email-2026-12-01) | 2026-12-01 |
| 1.1.114 | [Act on it and check it from the first screen](01-product-surfaces/home-brief.md#11114-act-on-it-and-check-it-from-the-first-screen-2026-12-22) | 2026-12-22 |
| 1.1.115 | [A published week keeps its source file](01-product-surfaces/history-and-scoring.md#11115-a-published-week-keeps-its-source-file-2026-12-22) | 2026-12-22 |
| 1.1.116 | [A line stands beside the score it waits on](01-product-surfaces/guidance-and-lines.md#11116-a-line-stands-beside-the-score-it-waits-on-2026-12-22) | 2026-12-22 |
| 1.1.117 | [The runway planner answers from three figures](01-product-surfaces/plan-and-runway.md#11117-the-runway-planner-answers-from-three-figures-2026-12-22) | 2026-12-22 |
| 1.2 | [Evidence report (/signals)](01-product-surfaces/signals-and-trust.md#12-evidence-report-signals) | — |
| 1.3 | [Plan overview (/operate)](01-product-surfaces/plan-and-runway.md#13-plan-overview-operate) | — |
| 1.4 | [Planning workstreams](01-product-surfaces/plan-and-runway.md#14-planning-workstreams) | — |
| 1.5 | [Home, and why there is no glossary (`/`)](01-product-surfaces/home-brief.md#15-home-and-why-there-is-no-glossary-) | — |
| 1.5.1 | [About and identity framing (`/about`)](01-product-surfaces/signals-and-trust.md#151-about-and-identity-framing-about) | — |
| 1.6 | [Trust hub (/trust) and formula reference](01-product-surfaces/signals-and-trust.md#16-trust-hub-trust-and-formula-reference) | — |
| 1.7 | [Share-preview assets for canonical hubs](01-product-surfaces/share-and-exports.md#17-share-preview-assets-for-canonical-hubs) | — |
| 1.1.118 | [Runway figures stay in the browser, and two planner readings are put right](01-product-surfaces/plan-and-runway.md#11118-runway-figures-stay-in-the-browser-and-two-planner-readings-are-put-right-2026-12-22) | 2026-12-22 |
| 1.1.119 | [`/share` asks who it is for](01-product-surfaces/share-and-exports.md#11119-share-asks-who-it-is-for-2026-12-22) | 2026-12-22 |
| 1.1.120 | [`/history` opens with "Has it been right?"](01-product-surfaces/history-and-scoring.md#11120-history-opens-with-has-it-been-right-2026-12-22) | 2026-12-22 |
| 1.1.121 | [The fundraising study names the quarters it counted](01-product-surfaces/history-and-scoring.md#11121-the-fundraising-study-names-the-quarters-it-counted-2026-12-22) | 2026-12-22 |
| 1.1.122 | [Each area and each score once on `/`](01-product-surfaces/home-brief.md#11122-each-area-and-each-score-once-on--2026-12-23) | 2026-12-23 |
| 1.1.123 | [One page for why the guidance reads as it does](01-product-surfaces/signals-and-trust.md#11123-one-page-for-why-the-guidance-reads-as-it-does-2026-12-23) | 2026-12-23 |
| 1.1.124 | [Three plainer names](01-product-surfaces/wording.md#11124-three-plainer-names-2026-12-23) | 2026-12-23 |
| 1.1.125 | [Two charts on /history](01-product-surfaces/history-and-scoring.md#11125-two-charts-on-history-2026-12-23) | 2026-12-23 |
| 1.1.126 | [One clear ask on each page](01-product-surfaces/alerts-and-email.md#11126-one-clear-ask-on-each-page-2026-12-23) | 2026-12-23 |
| 1.1.127 | [History pages are titled for what people look up](01-product-surfaces/history-and-scoring.md#11127-history-pages-are-titled-for-what-people-look-up-2026-12-25) | 2026-12-25 |
| 1.1.128 | [When to raise is answered by the reader's cash](01-product-surfaces/answers-and-guides.md#11128-when-to-raise-is-answered-by-the-readers-cash-2026-12-29) | 2026-12-29 |
| 1.1.129 | [The raise answer asks "raise now or wait"](01-product-surfaces/agents-and-search.md#11129-the-raise-answer-asks-raise-now-or-wait-2026-12-29) | 2026-12-29 |
| 1.1.130 | [The daily notice to Bing is on](01-product-surfaces/agents-and-search.md#11130-the-daily-notice-to-bing-is-on-2026-12-29) | 2026-12-29 |
| 1.1.131 | [Lines written for a Freezing week](01-product-surfaces/alerts-and-email.md#11131-lines-written-for-a-freezing-week-2026-12-30) | 2026-12-30 |
| 1.1.132 | [A week that changes says so, with areas still on hold](01-product-surfaces/guidance-and-lines.md#11132-a-week-that-changes-says-so-with-areas-still-on-hold-2026-12-30) | 2026-12-30 |
| 1.1.133 | [What changes conditions names the score that does it](01-product-surfaces/guidance-and-lines.md#11133-what-changes-conditions-names-the-score-that-does-it-2026-12-30) | 2026-12-30 |
| 1.1.134 | [What a click will do, said before it](01-product-surfaces/wording.md#11134-what-a-click-will-do-said-before-it-2026-12-30) | 2026-12-30 |
| 1.1.135 | [A company with no figures is not resilient](01-product-surfaces/wording.md#11135-a-company-with-no-figures-is-not-resilient-2026-12-30) | 2026-12-30 |
| 1.1.136 | [Portfolio triage reads spreadsheet numbers, and no cash is critical](01-product-surfaces/wording.md#11136-portfolio-triage-reads-spreadsheet-numbers-and-no-cash-is-critical-2026-12-30) | 2026-12-30 |
| 1.1.137 | [Portfolio triage goes by its header](01-product-surfaces/wording.md#11137-portfolio-triage-goes-by-its-header-2026-12-30) | 2026-12-30 |
| 1.1.138 | [The plan check holds a new cost when there's no cash](01-product-surfaces/wording.md#11138-the-plan-check-holds-a-new-cost-when-theres-no-cash-2026-12-30) | 2026-12-30 |
| 1.1.139 | [The decision box takes $0 in cash](01-product-surfaces/wording.md#11139-the-decision-box-takes-0-in-cash-2026-12-30) | 2026-12-30 |
| 1.1.140 | [A page reloads itself when a release takes its script away](01-product-surfaces/wording.md#11140-a-page-reloads-itself-when-a-release-takes-its-script-away-2026-12-30) | 2026-12-30 |
| 1.1.141 | ["Clear saved data" clears it all, and an example stays in the planner](01-product-surfaces/wording.md#11141-clear-saved-data-clears-it-all-and-an-example-stays-in-the-planner-2026-12-30) | 2026-12-30 |
| 1.1.142 | [The reload covers the header and footer too](01-product-surfaces/wording.md#11142-the-reload-covers-the-header-and-footer-too-2026-12-30) | 2026-12-30 |
| 1.1.143 | [What startups are raising, beside the guidance](01-product-surfaces/signals-and-trust.md#11143-what-startups-are-raising-beside-the-guidance-2026-12-30) | 2026-12-30 |
