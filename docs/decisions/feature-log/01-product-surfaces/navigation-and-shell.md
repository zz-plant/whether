<!-- Part of the feature log. Index of entries: ../01-product-surfaces.md -->

## 1) Product surfaces: navigation, header, footer and page frames

The header, tab bar, menu, command palette, footer, report shell, and which routes exist.

### Three header groups, and the record band on History only (2026-11-25)

The header and the frame under it are cut back to the weekly habit:

- **Guides has no header tab.** The header draws This week, Plan and History
  (`headerNavigationGroups`, the groups with `inHeader`); the phone's bottom bar draws those three
  and Menu. Guides keeps its hub, sub-tabs and breadcrumbs, a footer column, a block in the Menu
  sheet (which lists every group, `resolveNavigationGroupLinks`) and its palette entries. Its pages
  keep the route label beside the wordmark, as utility routes do, since no tab marks them.
- **No header submenus.** Each tab opened a popover of its group's pages on hover or from a
  chevron. The sub-tab row, the Menu sheet, the footer and the palette list the same pages, so the
  tabs are plain links; the one-key jump stays in each tab's title and in the palette.
- **Advice vs. market moved from History to Guides.** It studies what investors and essayists
  advised, not the product's own past calls.
- **The record band is History's.** It sat under the header of every route as a disclosure, a
  second way into History beside the header's tab. Every other route now prints its category line
  alone (`CategoryLine`, chosen in the layout by `RecordBandRouteGate` via `showsRecordBand`).
- **Three pages became sections or moved** (the same day, after #1869):
  - The calibration study (`/calibration`) is a section of `/history`, under the "Has it been
    right?" tiles that summarised it (`CalibrationStudy`). `/calibration` redirects to
    `/history#confidence-record`. Its Highwire `citation_*` tags for Google Scholar went with the
    page; the `ScholarlyArticle` and `Dataset` markup now names the section. The study's footnote
    no longer repeats the change rule, which the tiles above state. History is one page now and
    keeps its sub-tab row for the two cross-links into `/trust`.
  - The SaaS basket (`/comps`) is a section of the runway planner (`SaasMultiplesSection`, under a
    Suspense boundary so a slow quote source never holds the calculator). `/comps` redirects to
    `/operate/financial#saas-multiples`. Its "Against this week's guidance" block, which restated
    the fundraising rule, did not come along. The monthly search title went with the page.
  - The advice study moved from `/concepts` to `/research/advice-vs-market`, beside its
    registration and results files; `/concepts` and its old sub-paths redirect there.
- **One home for the change lines.** `/trust`'s "How close conditions are to changing" dropped its
  "What to watch" list — where conditions change, the lead area's pause line and its restart line —
  for one line linking the brief's "What would change our mind?", which carries every area's lines
  and the rate-cut readings. The section keeps the distance-held evidence only it holds.

### 1.0a Four groups: This week, Plan, History, Guides (2026-10-08; renamed 2026-10-28)

The header carries four groups, each with a hub, read from one module
(`navigationGroups` and `navigationPages`, `lib/navigation/informationArchitecture.ts`). The groups
were "This week, Decide, Record, Guides" until 2026-10-28; the code keys (`decide`, `record`) kept
those names.

| Group | Hub | Pages (sub-tabs, then secondary links) |
| --- | --- | --- |
| This week | `/` | Why it changed (`/signals`); Can I trust this? (`/trust`) |
| Plan | `/operate` | Runway planner (`/operate/financial`, with the SaaS basket as a section since 2026-11-25), Scenarios (`/operate/scenarios`); Your decisions (`/decisions`) |
| History | `/history` | Compare periods (`/history/compare`); the calibration study as a section since 2026-11-25 (it was `/calibration`); cross-links to Sources (`/trust#source-board`) and How the scores are built (`/trust#formula-reference`). Advice vs. market moved to Guides on 2026-11-25 |
| Guides | `/resources` | Roles (`/roles`), Companies (`/companies`), since 2026-11-06; Advice vs. market (`/research/advice-vs-market`, formerly `/concepts`), since 2026-11-25; the answers, `/resolve/<slug>` and `/toolkits/<slug>` belong to it by prefix. No header tab since 2026-11-25 |

- **One name per address.** A hub page carries its group's label: the H1 on `/operate` is "Plan"
  and on `/history` "History". `/signals` keeps its URL; it is "Why it changed" in the tabs, the
  breadcrumb and the header sublabel. A page under a grouped page takes that page's name over the
  wordmark: a role's page reads "Roles", a company's "Companies".
- **Roles and Companies are Guides' tabs** (2026-11-06). The role and company pages sat outside the
  IA: two links in Guides' More tools, at the foot of the page, were the one way in, and each family
  had three names ("Role guidance" over the wordmark, "Roles" in the trail, "This week's conditions
  by role" as the title). As pages they take one name, the tab row on `/resources`, `/roles` and
  `/companies`, and an entry in the phone's More sheet, the footer and the palette; a role's or a
  company's own page keeps its trail ("Guides › Roles › Software engineers").
- **Header.** From `md`: the wordmark, the four group tabs (one-key jumps `w`, `p`, `h`, `g`), then
  the utility links Share and embed (`/share`, from `lg`) and About in lighter type, then search
  (⌘K), share and theme. There is no More menu. Below `md` the bottom bar carries the four groups and
  More; More opens a sheet with Search, share, theme, every group's pages and the utility links
  (`app/components/MobileTabBar.tsx`, `app/components/globalHeaderNavClient.tsx`).
- **Sub-tabs.** `SectionTabs` (`app/components/sectionTabs.tsx`) draws the group's pages above the
  intro on every grouped working page (the report shell takes `page.currentPath`;
  `/comps`, `/calibration`, `/concepts`, `/resources`, `/roles` and `/companies` render it
  themselves). It replaced the planning
  switcher and the "Signals · Conditions · Plan · Share" loop strip beside the intro. Three routes
  deliberately keep the breadcrumb trail instead of the row (verified 2026-10-23): `/`, whose
  first screen is the one-screen brief and whose siblings it reaches by its own links (each changed
  signal links `Why it changed`; the trust strip links `/trust`); and the
  frozen archive reads `/brief/<week>` and `/history/<period>`, which are shareable artifacts and
  closed records, not group workspaces.
- **Breadcrumbs** come from `buildGroupBreadcrumbs` (`lib/navigation/breadcrumbs.ts`): the group,
  the page when it is not the hub, then the caller's crumbs — "This week › Why it changed",
  "Plan › Runway planner", "History › Week of …", "Guides › Roles › <role>", "Guides › <question>",
  "Guides › More tools › For CEO". A hub alone gets Home first.
- **Footer.** The brand column carries the utility links (Share and embed, API & MCP, About,
  Contact, Search, RSS, Calendar); then one column per group (from `md`), headed by the group's name linking its hub.
  Contact is a utility link since 2026-10-23: until then no page, nav, footer or palette linked
  `/contact` — only the sitemap named it — so the corrections policy pointed at an editor a
  reader could not reach. As a utility link it reaches the footer, the phone's More sheet, the
  palette and `/llms.txt` from the one array; the header's text row still leaves it out
  (`header: null`), beside About.
- **Resolve folded in.** `/resolve` 308s to `/operate#ops-decision-shield` (Test a decision); with
  a `stakeholder`, `stage`, `library` or `toolkitQuery` selection it goes to
  `/resources#more-tools`, where those views render (`resolveSelectionRedirects`, `next.config.js`).
  Its direct answers, with this week's standing stamped beside each, are on Guides grouped by
  decision area; Help by role, Help by situation, the role and stage guides and the toolkit library
  are Guides' More tools. `/resolve/<slug>` and `/toolkits/<slug>` keep their addresses.
  `/answers` goes to `/resources#answers`, `/guides/*` to Guides' More tools.
  Role and stage selections land on `#guided-translation-results`, above the browse
  disclosure; clearing the last valid selection returns to `#guided-translation`
  inside the browse controls. Invalid selections must not target an absent result.
- **Sharing has one home.** `/share` holds every format, the slide and card clipboard buttons
  (moved from the brief), the meeting snippet (moved from `/trust`; folded into the agenda in §1.1.100) and the links to API & MCP and
  RSS. The brief and Trust carried one "Share or embed this →" link each until 2026-11-11, when
  both went as repeats of the header's and the footer's; Decide's Share step is gone, and its
  closing card to `/share` went in §1.1.65. Trust's one-line citation
  is served by `/share`'s Citation format. A frozen week keeps its date-pinned copy panel.
- **Discoverability.** The sitemap drops `/resolve` and ranks `/resources` as a hub; `/llms.txt`
  carries a Site section built from the same groups.

### 1.0 Rationalized IA (one screen + reachable depth)
*Superseded for navigation by §1.0a; the route notes below still hold unless §1.0a says otherwise.*
Primary IA is now a single surface — the **Weekly Brief** — with everything else reachable
as supporting layers, deep links, or URL-driven states of `/`:
- `/` — **Weekly Brief**: the canonical posture, decision delta, and share artifact (the product)
- `/operate` (Plan), `/signals` (Evidence), `/resolve` (Resolve), `/trust` (Trust): reachable
  but **supporting**, one click from the brief — not peer routes that invite a second scan
- `/history`, `/history/compare`: supporting archive and scrub/playback

Supporting surfaces are intentionally subordinate:
- `/toolkits/[slug]` pages are supporting instruments under **Resolve**
- `/resources` and `/resources/*`, `/answers/[slug]`, and `/concepts` remain secondary discovery or distribution surfaces rather than primary workflow hubs
- SEO concentration now favors a smaller authority set: the five primary workflow hubs, a curated subset of high-intent answer pages, and a curated subset of authority resource pages.
- Secondary pages such as `/toolkits/[slug]`, `/search`, most resource utilities, and most answer/detail bridge pages remain available in-product but default to noindex.
- `/guides` is a compatibility redirect to Guides (`/resources`), and its sub-paths go to query-selected states of Guides' More tools (`/guides/[stakeholder]` to `?stakeholder=`, `/guides/stage/[stage]` to `?stage=`, `/guides/stage` to `?library=stages`, each at `#more-tools`), so role and stage translation live on Guides rather than on a parallel library page.
- `/toolkits` permanently redirects to `/` (`next.config.js`). Toolkit search state (`?toolkitQuery=`) lives in the toolkit library under Guides' More tools (`/resources#toolkit-library`), and each toolkit keeps its own `/toolkits/[slug]` page.
- `/posture` and `/startup-macro-posture` redirect back to the Weekly Brief (`/startup-macro-posture/index` to `/trust#formula-reference`), and `/solutions/*` redirects into `/resolve` or a toolkit page. Live posture reference no longer ships as a standalone workflow.
- `/search` renders its results on the server (`app/search/page.tsx`); the hub the top match belongs to is offered as the first action rather than redirected to.
- `/resources` is a hub page (`app/resources/page.tsx`) listing the governance frameworks and the decision guides; deeper governance material lives on focused `/resources/[slug]` detail pages.
- `/answers`, `/sources`, and `/confidence` no longer ship standalone page implementations; those URLs now permanently redirect to their canonical parent workflow states
- `/guides/stage`, `/guides/[stakeholder]`, `/guides/stage/[stage]`, `/concepts/conflicts`, `/concepts/focus/[focus]`, and `/concepts/audience/[audience]` are retired as standalone implementations and now permanently redirect into canonical hub-selected states on `/resources` or `/concepts`
- `/learn/failure-modes` permanently redirects into the trust workflow (`/trust#revisit-call`) rather than acting as an independently indexable content hub. The hub's earlier names follow it: `/library` and `/reference` go to `/trust`, their failure-mode paths to `/trust#revisit-call`, and the concept paths under all three (`/learn/concepts/*`, `/library/canon/*`, `/reference/concepts/*`) to `/concepts`.
- `/concepts` is a page again (restored 2026-09-23): one list of widely read product-management writing and, since 2026-10-09, capital-allocation essays and investor memos, each entry placed on the month-end record (conditions that month, how long they had held, both scores) and tagged Expand, Conserve or Craft, with each kind's share per set of conditions beside the months' share so no coincidence reads as a cause (§1.1.64). Every entry's first-publication month was checked against its source. Sub-paths (the first version's detail, focus, audience and conflicts pages) redirect to `/concepts`. Modules: `lib/productCanon.ts`, `lib/productCanonMeasures.ts`, `lib/adviceStance.ts`; test: `tests/productCanon.test.ts`.

`/` reads no `?view=` and no `?sector=` (2026-10-27). A non-default `?view=` selected an interpretation layer that the home assembly built and nothing drew: its panel was deleted on 2026-08-14 and the exports stopped receiving it on 2026-10-06 (§5.3.1). `?sector=` chose the sector row of the brief model's `history.macroOverlay`, which no surface had drawn since its panel went on 2026-08-06; the overlay went the same day (§3.4.1). `lib/report/interpretationLayer.ts` went with them, and so did `lib/report/companyProfile.ts`, the one module only it imported. `/api/image/brief` dropped `?view=` too and keeps `?sector=` for its context label.

Primary workflow pages now expose a top-of-page scroll path that explains the down-page sequence and highlights the current checkpoint as the operator moves through long surfaces.
Report-shell routes (`/signals`, `/operate`, `/resolve`, `/trust` and nested report paths) use a reduced global header mode with one intro block before page-specific content; the homepage now suppresses report-shell header chrome so the weekly card remains the first dominant surface, compact report-shell intros now merge route purpose, trust state, and the first CTA into one priority card, and do not inject a default export CTA on non-home routes.
Navigation reads the loop from one array in IA order (`navigationLayers`,
`lib/navigation/informationArchitecture.ts`). The Weekly Brief is the one `primary` layer; Plan,
Evidence, Resolve, Trust and History are `supporting` layers that name a parent. From `md` up the
header draws all six as text tabs with the active one underlined
(`app/components/globalHeaderNavClient.tsx`); below `md` a bottom tab bar carries Brief, Plan and
Evidence beside Search and More, and More opens a sheet with the rest
(`app/components/MobileTabBar.tsx`). The command palette mounts every loop layer.

### 1.1.1b Wayfinding and visual weight (2026-09-08)
Every page buried its one strong graphic under text, and phones had no in-page navigation on
pages between 2,500 and 8,000px tall. The changes, per surface:

- **Shell.** `MobileSectionChips` (`app/components/mobileSectionChips.tsx`) renders the outline
  rail's anchors as a sticky, horizontally scrolling chip row below `md`, marking the section on
  screen with the same `useActiveSectionId` hook the rail uses. `regimeAccentStyle`
  (`lib/regimeAccent.ts`) sets `--regime-accent` on both shells from `REGIME_HEX_COLORS`, and
  `ReportSection`'s top rule and eyebrow, and the active chip, draw in it, so a page reads as "this
  week is Sunny" outside the hero.
- **History** leads with the phase-space plane; the month-by-month table sits inside the
  `?months=1` disclosure under the track-record tiles, and dates print as "Jul 2026" below `sm`.
- **Evidence** puts the reading-depth toggle directly under the decision summary, then the
  key-number gauges and the inversion timeline; the two twelve-month lines are a
  `SignalSparklineStrip` (current value, move over the window, series with interquartile band);
  the fossil-record table is behind a `?fossil=1` disclosure.
- **Plan** opens with "This week's rule for each area" (§1.1.46; it opened with "Test a decision"
  from §1.1.36 until 2026-10-07); the sticky one-row strip is section navigation
  only (the checklist toggles, which did nothing but turn themselves on, were retired 2026-09-08).
- **Weekly brief** no longer carries "Decisions to reconsider" or "Close the week" (retired
  2026-09-08: each asked the reader to maintain browser-local state the product could not pay
  back). In their place, computed from data the product already holds: "Last week, in hindsight"
  (`lib/report/hindsight.ts` — last week's readings from this week's deltas, the regime lines,
  and whether either was crossed), "Since you were last here" (the call this browser last saw,
  written on every visit, compared on the next), and the five most-asked direct answers. The
  subscribe row sits directly under the hero as one promise — Monday's call, and a note the day
  it changes. The stress tester opens on three graded example plans; the cash position is an
  optional sharpener behind a disclosure. The first-visit explainer asks the stage once.
- **Trust** states system status as one five-cell strip (data, freshness, sources, confidence,
  warnings) instead of five stacked cards.
- **Resolve** renders its two link groups as divided menus with a chevron, not panels in panels.
- The Plan and published-brief rule tables carry `weather-stack-table`, which stacks rows and
  prints each cell's column heading from `data-label` below `sm`.

These sit inside the hero's action bar and secondary provenance row, following a routine-first
hierarchy: the Slack copy button is the primary visible action, while Present and developer access
are progressive disclosures. The bounded-condition rails are not — threshold distance is what the
week's call turns on, so it stays on the default screen.

### 1.1.4 Command palette and keyboard shortcuts (2026-08-29)
The command palette (`Cmd+K`) now includes quick actions beyond navigation:
- `Copy Slack brief` (shortcut: `C`)
- `Toggle focus / present mode` (shortcut: `F`)
- `Add Monday calendar reminder`
- `Export Board Governance Annex`
- `Agent & MCP setup`
- `Share brief` (shortcut: `⇧S`)
- `View history & track record` (shortcut: `H`)

Plus navigation commands for all primary and supporting routes. The `HelpModal` (`?` shortcut)
documents the full keyboard shortcut set including section navigation (`j`/`k`), route shortcuts
(`e`/`p`/`h`/`t`/`r`), and the new action shortcuts.
The palette printed `⇧S` from the day it shipped while nothing bound it; since 2026-10-06
`KeyboardShortcuts` binds it to the share rail (Shift alone: `⌘⇧S` is focus mode's) and the help
dialog lists it.
`F` acts only with no `⌘`, `Ctrl` or `Alt` held, and never from a text field, select or
contenteditable (`isFocusModeShortcut`, since 2026-10-07). It used to ignore the modifiers, so
`⌘F`/`Ctrl+F` opened the presentation and blocked the browser's find-in-page.

### 1.1.9 Pages that were halves of one page (2026-09-06)
A route-set pass against the IA boundary rules found three consolidations worth making, and one
that looked worth making and was not.

- **The method moved to `/about#method` (2026-10-09)**, beside "What is new here", as "How to use
  the pause and restart lines", in the screen vocabulary (pause and restart lines, not threshold and
  reversal). It is the product's thesis, and as the last section of `/trust` it read as an appendix
  to a page a reader opens to check this week's reading; `/trust` keeps a one-line link.
  `/threshold` redirects to `/about#method` and `/template` to `/about#template`.
- **`/threshold` folded into `/trust#framework` (2026-09-08)**, beside the formula its thresholds
  come from; it had no inbound link from any primary surface. Before that,
  **`/template` folded into `/threshold`.** `/threshold` explained the bounded-decision framework —
  action, threshold, reversal — and `/template` was a printable blank form asking for exactly those
  three parts. Each ended with a "next steps" row whose first suggestion was the other one. The form
  is now the `#template` section of the framework page, `/template` is a permanent redirect to that
  anchor (`iaConsolidationRedirectPairs`), and the two utility-nav rows became one. Nobody wants the
  form without the explanation, and the explanation's payoff is filling one in.
- **`/mockups/identicons` and `/mockups/visual-system` deleted.** 537 effective lines of WebGL and
  design experiments, noindex but publicly reachable and rebuilt on every deploy, referenced by no
  spec. `/mockups/operator-brief` stays: `docs/one-screen-weekly-brief-spec.md` cites it as a design
  reference.
- **`/state` now says it is a view of the brief.** It calls `assembleHomePage` — the weekly brief's
  own pipeline — and renders a subset of the hero, so presenting the call under its own H1 read as a
  second, independently-derived answer. It also credited "Yahoo Finance" as a data source; Yahoo is
  read only by `lib/saasMultiples.ts` for the SaaS comps on `/comps` and contributes nothing to the
  two scores on that page. The line now reads "U.S. Treasury · FRED".
- **`/share` was left alone**, against the first read. `ShareRail` is reachable from a visible
  control (the profile sheet's "Share brief"), so the page is not the only discoverable path — but
  `/share` is server-rendered, indexed, and already the redirect target for `/export` and
  `/export/board-packet`. Deleting it drops an indexed page and orphans two redirects for no reader
  gain. The duplication that remains is component-level: `ShareCopyControls` and `ShareRail` build
  the same artifacts from the same `lib/export/briefBuilders`. That is the smaller follow-up.

Covered by `tests/pageConsolidation.test.tsx`.

### 1.1.14a Modes and settings that changed nothing (2026-09-07)
A settings-layer pass, tracing every mode and toggle in the product to whatever was supposed to
consume it. Four did not reach one.

- **TV / kiosk display mode is deleted, subsystem and all.** Settings offered "Auto" and
  "TV / Kiosk" under the promise *"Larger text and buttons for screens across the room."* It wrote
  `whether-display-mode` to `localStorage` and set `data-display-mode` on the root element, and no
  stylesheet in the repo has ever selected on that attribute or on `data-display-preference`. The
  choice persisted, the pill highlighted, "Saved" appeared, and nothing resized. The tell sits in
  the same bootstrap script: three lines after writing `data-display-mode` it injects a `<style>`
  element so `data-home-orientation-dismissed` has a reader. One attribute got its consumer; the
  other never did. Four further modules existed to serve the mode and three of them never
  executed — `displayModeManager` (~180 lines) and `displayGuardian` (~145: burn-in pixel drift,
  screen wake lock, idle auto-refresh) mount only under `ambientMode="tv"`, which no caller ever
  passed, and `displayModeToggle` renders only inside a `tv-action-rail` gated the same way. The
  `.tv-action-rail` and `.tv-rail-safe` classes had no CSS rule either. Deleted: those three
  modules, `tests/displayModeManager.test.ts` (172 lines testing a module that never mounted), the
  `ambientMode` prop chain through `pageShell` and `reportShell`, the Settings fieldset, and the
  `displayMode` entry in `lib/storage/keys.ts`, whose own doc comment promises every key has a
  reader and a writer. The layout bootstrap keeps the orientation half that always worked, and
  `tests/persistedUiBootstrap.test.ts` now pins the absence of the display half.
- **`/embed`'s company stage offered two options the API rejects.** The picker listed `seed`,
  `series-a`, `growth` and `public`; `isOperatorStage` accepts `seed`, `series-a`, `series-b` and
  `bootstrapped`. So `growth` and `public` resolved to `companyStage: null` — a stage-agnostic
  brief — while `stageLabel` carried the raw parameter through, so the widget could name a stage the
  brief had not been calibrated for. The two stages that do work were not offered at all. The picker
  now derives from `OPERATOR_STAGE_OPTIONS`, and a shared `parseOperatorStageParam` folds the legacy
  `growth`/`public` values into Series B+ so snippets already embedded in newsletters keep working.
  Label and calibration now come from one parse, and the HTML embed shows the stage in its meta line
  because it can only show one that was applied.
- **The literacy-assist key table is deleted.** `visitorStrip` read `whether.literacy.focus` to pick
  one of four heading/subtitle pairs and a set of impact links. Nothing wrote that key, and the
  `focusImpactLinks` prop the focus also selected was passed by no caller — so every visitor has
  always seen the `decision` pair and the default links. The other five keys
  (`decisionHelp`, `evidenceHelp`, `trustHelp`, `shareHelp`, `whether.artifact.mode`) were neither
  read nor written anywhere, and `artifactModeLabels` was exported and unused. `lib/literacyAssist.ts`
  is gone; the strip renders the copy it always rendered. The telemetry union went with it:
  `OperatorWorkflowEvent` carried `assist_panel_opened` and `artifact_mode_selected` variants typed
  against those modes, validated by `/api/telemetry/[stream]`, with no emitter — the one caller of
  `trackOperatorWorkflowEvent` sends `route_transition`. A validator that accepts events nothing
  produces reads as coverage of a feature that was never built.
- **Alert channel toggles kept the checkmark on a failed write.** The POST to
  `/api/alert-preferences` was fire-and-forget behind a `.catch()` that preserved the optimistic
  flip, and a 4xx or 5xx resolves rather than throwing, so it never reached that catch either. The
  panel's copy is honest about delivery ("Push delivery is not live yet… nothing is sent from here"),
  so what was at stake was only whether the channel was recorded — but it is the same shape as the
  copy buttons in §1.1.10. The request moved to `app/components/alertPreferenceRequest.ts`, which
  returns a boolean the caller must act on; a failure reverts that one channel (not the whole
  snapshot, which would undo a concurrent toggle) and says the save did not land.

Covered by `tests/persistedUiBootstrap.test.ts`, `tests/embedRoute.test.ts`,
`tests/telemetryDynamicRoute.test.ts`, and `tests/alertPreferenceRequest.test.ts`.

### 1.1.14c Controls at the wrong layer of parentage (2026-09-07)
A pass over every control whose effect leaves the container it sits in. Three did.

- **A page reload was rendered eleven times, each looking panel-scoped.**
  `DataProvenanceStrip` carried a "Refresh" pill titled *"Request a fresh snapshot
  for this provenance context"*, whose implementation is `window.location.reload()`.
  The strip mounts at eleven call sites — `decisionShieldPanel`, `exportBriefPanel`,
  `executiveBriefingPanel`, `playbookPanel`, `financeStrategyPanel`, both
  `ReferencePanels`, `timeMachinePanel`, `thresholdsPanel`,
  `advancedThresholdsSection` and `TrustBlocks`, with `showProvenance = true` the
  default on six — so a single `/operate` or `/signals` view showed several of them,
  each reading as scoped to the panel around it, all reloading the document and
  discarding unsaved plan text and planner inputs elsewhere on the page. The title
  was wrong twice over: a reload re-renders the same materialized model and requests
  nothing. The strip is now what its name says, and the control lives only on
  `LiveDataFallbackAlert`, where the page is genuinely the unit being retried.
  `ManualRefreshButton` also lost a `successLabel` ("Updated just now") and its 8s
  clearing timer, neither of which could ever render: `isRefreshing` is set true in
  the handler and never cleared, so the ternary could not reach the success arm.
- **Present mode sat in the hero's artifact row.** `DecisionHero` ran
  Copy Brief · Copy Meeting Slide · Track in Memory · Present under a comment reading
  "One copy control per artifact". The first three act on the brief; the fourth
  changes the page's display mode by rewriting `[data-home-shell-main]`. Display
  modes belong beside theme and settings in the global header, which is where this
  app already puts them, so that is where it went — icon-only to match its new
  siblings, and rendered only on the home brief, because focus mode targets a
  landmark that only `Shell` renders. It stays reachable from `F` and the command
  palette, which were always the right layers.
- **The share rail had two mount points at different depths.** `GlobalShareRail` is
  mounted once from `app/layout.tsx`; `profileSheet` rendered a second `ShareRail`
  inside its own dialog — an overlay within an overlay, leaving the sheet mounted
  behind it and returning the reader to the sheet rather than the page on close. The
  sheet now closes itself and dispatches, as the command palette already did. The
  event name moved out of two string literals into `openShareRail`.

**Checked and clean**, so the list above is a result rather than a filename scan: no
nested interactive elements anywhere; no invalid block-in-`<p>` nesting (the one
`<button>` inside a `<p>` is valid — `button` is phrasing content); `FreshnessDot`'s
absolute dropdown sets `relative` on its own wrapper and mounts at page top level.
`exportBriefPanel` puts a Tailwind `shadow-lg` on a nested `weather-surface`, which
looked like a §XIII elevation violation and is not one — neither `surfaces.css` nor
`globals.css` uses `@layer`, so the depth ladder's `:is(…) :is(…)` selector (0,2,0)
outranks `.shadow-lg` (0,1,0) and zeroes it. The class is dead weight, not a floating
box. The remaining offset shadows sit on portaled popups and dialogs, or are
zero-offset halos, which §XIII allows as emphasis.

Covered by `tests/pageScopedControls.test.ts`.

### 1.1.14d Header, nav and footer, looked at rather than reasoned about (2026-09-07)
A screenshot pass over the global chrome — `bun run ui:iterate` plus header/footer crops at
430px and 1600px, before and after. Four of the five findings were only visible in a picture.

- **The route named itself twice or three times.** On a report route the header printed the
  route beside the wordmark, again on the nav trigger below `md`, and again as the active
  item in the nav row above it — "Evidence" three times inside 130px. §XI's rule against
  restating route state before the first task block. The span beside the brand is gone; the
  route is named where the navigation that sets it lives. The trigger's label, previously
  hidden below 400px because the span already carried it, now shows at every width.
- **Two adjacent buttons, one destination.** `primaryNavigationLayers` holds exactly one
  layer — the weekly brief at `/` — so `resolveReportHeaderUtilityAction` fell through on
  every report route to `{ href: "/", label: "Home" }`, rendered as a pill beside the
  `Weekly Brief` CTA that `resolveReportHeaderNextStep` also points at `/`. A matching layer
  would have been no better: it would link to the page the reader is on. The slot now returns
  null unless it names somewhere the primary action does not, and the caller renders nothing.
- **The right edge was a strip of identical squares.** Each header control carried its own
  border and fill — five of them on the home brief once Present moved up in §1.1.14c —
  competing with the cadence segmented control beside them for the same "bordered group"
  reading. One container now owns the border; the buttons are hairline-divided cells.
- **The footer had no brand and three anonymous centred rows.** Twenty-four links, ranked by
  nothing, on the second-most-common surface a reader checks to find out what a product is.
  It now opens with the wordmark and `canonicalPositioningLine` — the same sentence the
  metadata ships, so it cannot drift — beside two labelled groups derived, as before, from
  `navigationLayers` and `utilityLinks`. The lists wrap horizontally on mobile and stack on
  `sm`, which was worth measuring: a plain vertical list gives every link its own 44px row and
  took the mobile footer from ~400px to 1028px before the reflow brought it back to 664px.
   Wrapped rows get their own gap (2026-10-29): both wrapping rows used `gap-y-0`, so at
   320–430px a wrapped row sat on the one above it.
- **The legal row stranded its separators.** `<span>·</span>` siblings are text nodes, so they
  wrap like any other, regularly leaving a dot at the end of a line. Moving them to a CSS
  `::before` only moved the defect — the item that lands first on a wrapped line still carries
  one, which the after-shot showed. They are gone; spacing separates six items well enough and
  cannot wrap badly.
- **The keyboard hint strip rendered after `</footer>`**, so it floated under the copyright
  attached to nothing. It sits inside the footer's bottom row now.

Two review-bot findings on the first pass, both real and both fixed in the same PR:

- **"The nav names the route" holds for six routes and no others.** Dropping the label beside
  the wordmark left `/pricing`, `/about`, `/brief/<week>` and `/resources/...` showing the
  wordmark alone on desktop: no loop link is active there, the mobile trigger is hidden from
  `md`, and a matching utility link sits inside the closed More menu. (Since 2026-09-09 the six
  loop layers render as underlined tabs at `md+` with their one-key shortcut on hover, More holds
  only the utility links, and below `md` a fixed bottom tab bar — Brief, Plan, Evidence, Search,
  More — carries the loop; the cadence control lives in the brief.) `hasVisibleActiveNavLink`
  now gates the label, so it returns for exactly the routes the navigation does not mark —
  `/history/compare` included, since `compare` is filtered out of the loop links.
- **The grouped icon cluster clipped its own focus rings.** `overflow-hidden` cut the top and
  bottom off the theme toggle's ring: `.weather-pill:focus-visible` draws an outward 2px
  outline plus a halo from unlayered CSS, which outranks any Tailwind offset utility, and
  `PresentModeButton` had no offset at all. The group rounds through its end cells instead, so
  nothing clips and a child added later cannot silently lose its ring. Verified in the browser:
  computed `outline-offset: -2px`, group `overflow: visible`.

Not changed, and worth naming: the home brief still spends a second full band on the cadence
chips, ~240px of chrome on a 430px viewport before any content. Narrowing that is an IA
question about whether monthly and quarterly deserve top-level persistence, not a styling one.

### 1.1.24a The phone gets the reading, not the shell (2026-09-25)

A mobile review of `/operate`, `/signals` and the archive mode found the report routes opening
with chrome that restated the route instead of the week: a "Weekly brief" kicker above every H1,
the operating-loop glyph as a second navigation band under the bottom tab bar, a hero Share button
duplicating the page's own Share step, and a chips row that clipped its overflow with no affordance.
The intro also inverted the hierarchy the product claims — "Freezing" printed in micro type under a
display-size "Plan", on a page whose route name the bottom bar already carries. Changes, all in the
shell so every report route inherits them:

- **`CommandCenterNavBlock`: no kicker.** "Weekly brief" above every H1 restated the route the
  header tab, the sidebar and the bottom bar already name, and made distinct pages read as
  variations of one landing page.
- **The status word leads the intro.** The regime word prints first, in the regime ink, at the
  reading's own size; the trust headline and record date follow it in the meta half of the same
  line. The H1 drops to `text-fluid-base` below `lg` — the bottom bar owns the route name on a
  phone; the week's word is the fact the reader came for.
- **The operating-loop glyph is desktop-only** (`hidden lg:flex`): on a phone its four steps are
  the bottom bar's tabs, and under the intro it was a second navigation band pushing the first
  task block down.
- **`/operate` drops the hero Share button.** The Share step further down the same page owns
  sharing; on a phone both were in one viewport as "Share the brief" twice. With no route left
  setting it, the shell's `showShare` slot and `ShareRailButton` were deleted on 2026-10-06; the
  global share rail opens from the command palette and `⇧S`.
- **The refresh stamp reads "Signals refreshed …"**, not "Updated …" — two dates print inside one
  viewport and the reader has to be able to tell the pipeline's fetch from the reading's record
  date apart. The data-status vocabulary renames `live` to "All sources live": "Live" beside a
  dated reading claimed something about the page, when what is live is the sources.
- **`MobileSectionChips` fades its hidden edges** wherever content sits beyond them — a row that
  silently clips reads as broken labels, not as something you can scroll (the DD-001 affordance
  call, applied to the outline row).
- **Shell spacing tightens below `lg`** (`space-y-6 sm:space-y-8 lg:space-y-12`, section paddings
  `py-5 lg:py-8`): 40px between the chips row, the offline notice and the intro was unused space
  above the first task block, not separation.
- **The week checklist count is `text-sm`.** "0 of 5 done this week" is the most actionable fact
  under the intro and printed in the same micro size as the trust metadata above it. Since
  2026-10-02 it heads the checklist ("Steps for this week", the count at the right over the Done
  boxes, a rule under both) with 24px above, instead of sitting directly under the trust strip as
  if it were one of its facts (DD-037).

**Command palette (`Cmd+K`).** Below `md` the palette is a bottom sheet, not a centered dialog:
touch-height rows (`min-h-11`), no keyboard-shortcut badges, no shortcut footer, no pre-selected
highlight (with no hardware keyboard the index never moves, and a permanent first-row highlight
only competes with the field above), and a neutral placeholder — the e/p/h mnemonics are for the
keyboard help, not the phone's only path to `/search`. The `.weather-kbd` badges hide behind a
wrapper span because the class is unlayered CSS and outranks the `hidden` utility.

**Archive mode.** The historical banner is one row with one action — "Archived view · Viewing
August 2026 · data as of Aug 31 · Back to this week". It was an eyebrow, a title, a paragraph and
up to three buttons, occupying half a phone screen before the historical guidance began; "Earlier
month" and "Pick a date" went with it, because the calendar picker beside the week title and the
palette's archive commands are where going deeper into the archive lives. The "Past week" tag
beside the week title is gone too — the banner is the mode's one marker, and the tag read as
another control while saying what the banner had already said. `CompactTrustPopover` renders
nothing in historical mode; its sources and dates are only truth for a live reading.

**The weather rationale is the condition, not the advice.** `REGIME_WEATHER_RATIONALES` keeps
the money fact and drops the instruction half ("Move faster", "Conserve cash"): beside a cautionary
call it read as two recommendations disagreeing, when the truth is one condition and one
constraint — the stamp states the condition, the heading owns the instruction. Consumers that
already took the fact half (the OG subtitle, the investor snippet) are unchanged.

**The trust strip's flip-risk cell answers "Not expected"**, not "No": the boolean says nothing is
near its line this reading; printed as "No" beside Medium confidence it read as a promise about
the future the confidence cell had just declined to make.

Measured at 430px after the change: no document overflow on `/`, `/operate`, `/signals`,
`/history` or archive mode; `/operate`'s first task block begins at y≈498 (intro ends at 317);
the archive banner is 123px with one action; the palette sheet spans the bottom 613px of the
viewport with 56px rows.

### 1.1.41 Two page frames: report and reading (2026-10-06)

Report routes (`/signals`, `/trust`, `/operate`, `/resolve`, `/history`) use `ReportShell`, which builds
on `PageShell`; the utility pages (`/share`, `/search`, the API docs, the legal pages) use
`PageShell` directly, without the status-led intro. Every page that is read rather than operated uses
`ContentPageShell` (`app/components/ui/contentPageShell.tsx`) with one of three measures: `prose`
(48rem), `content` (56rem) or `wide` (72rem, new).

Before, the reading pages had three frames. `SecondaryPageShell` (answers, calibration, concepts,
decisions, the 404) had its own widths and a navy backdrop, so an answer page and a signal-watch page
opened on the same card at different widths. Five routes hand-rolled a `<main>` with no `id`: the
published brief record, `/about`, `/contact`, the decision-shield overview and every resource
article. On those the layout's "Skip to content" link went nowhere. The landmark audit passed them,
because its streamed-route fallback found the 404 boundary's `<main>` in every flight payload.

- Answers and the 404 take `content`; calibration, concepts, decisions and the articles (with their
  rail) take `wide`; the brief record, about, contact and the overview take `prose`.
- `SecondaryPageShell` and its CSS (`.weather-secondary-shell*`, the compact and narrow widths) are
  deleted; `SecondaryPageHeader` and `SecondaryPageSection` stay as section components.
- Resource articles lose the "Start from Weekly Brief" and "Return to Planning" pills that rendered
  above their `<main>`. The link back to the brief is in the live-guidance block, under a dated line
  ("As of Oct 2, 2026 · signals refreshed …") that replaces the paste-ready citation and its URLs.
- Resource articles render one forwardable summary, followed by their own sections. The shared
  deep-dive appendices are removed. Edited headings keep their public links through the optional
  section `anchor` in `content/resources/articles.json`; the former second-summary anchor points
  to the remaining summary.
- `tests/readingFrameRoutes.test.tsx` renders each reading route and holds it to one
  `<main id="main-content">`, and the article to nothing before it.

### 1.1.47 Shared chrome: the report intro on a phone, the footer and /concepts (2026-10-07)

A screenshot review of the shared chrome found the report intro restating the homepage's trust
strip across a phone's first screen, a footer set louder than the pages above it, and `/concepts`
as about 6,000px of one small-text column.

- **The report intro on a phone** (`CommandCenterNavBlock`, every `ReportShell` route). Below `sm`
  a route with a trust strip draws three lines: the status word in the regime ink with the
  screenshot caption beside it (the caption left the intro in §1.1.65), the title, and the strip
  as one wrapped meta line
  (`TrustStrip` `phoneLayout="line"`). The line always carries the record date and "Could change
  next week"; it leaves out "Sources" and "Confidence" while they are routine (every source live,
  confidence not Low) and the strip links to `/trust`, and prints them whenever they are not. On
  `/trust`, where the strip is the page's System status and has no link, all four facts print. The
  refresh stamp ("Signals refreshed …") is a desktop line; a route whose status line carries
  "sources • as of" (`/resolve`, `/history`) keeps the caption at the foot of the block, where it
  does not wrap under the status line. Measured at 430×932 with touch: the intro on `/operate`
  and `/signals` 259 → 127px (the first section starts at 282px instead of 414px), `/trust`
  235 → 147px, `/resolve` 180 → 153px. From `sm` up nothing changed. Tests: `tests/visualPrimitives.test.tsx` (what folds), `tests/screenshotCaption.test.tsx`
  (where the caption sits on a phone).
- **The footer** (`app/layout.tsx`). Its seventeen links were `text-fluid-sm` in 44px rows at
  every width, larger than most body copy on the pages above, and each group was split into two
  equal halves of an equal half, so short words sat about 100px apart. Links are `text-fluid-xs`
  now and take `.weather-list-link` (`controls.css`): a 44px row on a touch screen, a 28px row with
  a fine pointer and hover from `sm`, the same condition the compact controls use. From `sm` each
  group is as wide as its links, 48px from the next. The Shortcuts button is hidden on a screen
  with no hover, where it listed keys for a keyboard the phone does not have. Measured with a
  mouse at 1280px: 439 → 359px tall; on a 430px touch phone 679 → 587px, the rows keeping 44px.
- **`/concepts` (Product writing).** Each entry's conditions were 14px grey text after "Conditions
  that month:", the smallest thing in the entry and the one fact the page adds. They are the
  regime's stamp now: `Tag` takes a `regime` and draws `.weather-tag-regime` with `.type-stamp`,
  its wash, edge and ink from the `data-regime` tokens (§XVI), followed by how long the conditions
  had held. From `sm` each entry has a 10rem rail (date, stamp, run) beside the title, authors and
  argument, so the rail reads down the page as a timeline; on a phone the rail is the entry's first
  line. The date, not the conditions word, opens that year in the archive (the stamp is not a link:
  nothing capitalised is clickable, §XVIII). Above the list, a year strip draws one square per
  essay from the oldest year to the newest, filled in the conditions that month and hollow before
  the record, with a key of only the conditions it draws; it reads the timeline the entries print
  and adds no data or claim. Measured: 6,293 → 5,455px desktop, about 8,220 → 7,680px phone.
  `tests/productCanon.test.ts` holds the stamps and one square per essay.

### 1.1.89 Doors to what was already built (2026-10-27)

A discoverability audit listed what a reader could use but had no visible way to reach. These are the
reader-side fixes; the API, robots and tooling ones are separate changes.

- **The runway note links to the control.** Before a band is chosen, the area rules' runway note said
  "pick your cash runway above", but the calibration section follows the area rules on a wide screen.
  It now links `#company-calibration`, which `AnchorFeedback` opens at every width.
- **The calendar feed sits beside RSS.** `/calendar.ics` was offered only under the Meeting pack and
  Monday agenda formats on `/share`, two of fifteen. It is now also in `/share`'s feed list (Apple or
  Outlook, and Google) and in the footer as Calendar, a `webcal:` link.
- **The share rail has a door.** It opened only from ⇧S and the palette after the report shell's nav
  block and the header's Export entry went. The header's actions group carries a Share cell on every
  route (the first cell below `md`, where Search hides), and the phone's More sheet a Share this page
  row beside a labelled theme toggle, the brief's only theme control below `sm`.
- **The toolkits are named outside the fold.** The seven one-decision worksheets were listed only
  inside the closed "Browse by role, company stage, situation or toolkit" disclosure on `/resources`;
  More tools now names each one above it.
- **Shortcuts say where they work.** C presses Copy Brief and F narrows the brief's `Shell` main, so
  the help list prefixes both "On the brief", and the palette offers those two actions only when the
  page has the control. They used to close the palette and do nothing. ⇧S and the palette entry read
  "Share this page", because the rail serves every route.
- **Not changed: quarter pages.** They are reached from each year page's "Quarter by quarter", two
  clicks from `/history`. Fifty-six quarter links on `/history` would cost more than the click saves.

### 1.1.103 Phone chrome (2026-11-06)

A pass over the header, running head, tab bar, More sheet and tab rows at 320, 360, 390 and 700px,
in both themes, found the frame around the page working against it:

- **The header runs edge to edge below `md`.** Its fill sat on a box inside a 16px gutter, so the
  sticky header was a card with the page scrolling past in the strips either side of it. The
  wordmark now sits on the page's 16px gutter, over the content and the running head's mark.
- **One header row at every width.** Below 360px it wrapped the share and theme cells onto a
  second row, 106px of a 640px screen; the wrap was for the company pills, gone since 2026-10-31.
- **The theme cell is a cell.** It was a `.weather-pill`, whose fill and border beat the header's
  utilities from unlayered CSS, so it drew as a raised, lit key beside a flat share cell and read
  as switched on. `ThemeToggleButton` now takes its caller's class; the More sheet's matches the
  share row beside it.
- **Sheets are opaque on the light theme.** The More sheet, the share rail and the time-machine
  picker filled with `bg-slate-950/95`, which the light theme maps to a 3.5% tint: clear glass
  over the page. They take `--bg-panel`, as the command palette does.
- **A group's page tabs fade the end they run past** on a phone, as the section chips do
  (`watchRowEdges`, `app/components/rowEdges.ts`; `data-row-fade` in layout-effects.css). The row
  cut its last tab mid-word ("Test a c", "Finance s") with nothing to say it scrolled.
- **The running head drops its mark while the header shows.** On a scroll up the head sits under
  the header's wordmark and printed "Whether" twice in 95px.
- **Targets and labels.** Breadcrumbs (16px tall) and the header wordmark (35px) grow to a 44px
  tap area without moving the line; the sheet's search and share rows are 44px; "This week" in
  the tab bar stays on one line at 320px; on a tablet held upright the tab bar's tabs sit within
  36rem rather than 140px apart.
