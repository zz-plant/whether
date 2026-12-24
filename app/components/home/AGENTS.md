# `app/components/home` agent guide

This directory owns homepage orchestration after the canonical weekly guidance.

Use this guide when editing the home route shell, workspace bands, route handoffs, or homepage-only fallback/loading behavior.

## What this directory owns

- The homepage as the canonical weekly workspace
- Post-brief handoff sequencing
- The relative emphasis of Planning vs exception paths
- Homepage-specific fallback/loading states that should still feel like the weekly brief product

## What this directory must not own

- The canonical weekly-guidance semantics themselves
- Deep evidence/trust workflows that belong on `/signals`
- Export payload semantics that belong in `lib/report/*` or `/planning`
- Standalone surfaces that duplicate the weekly brief loop

## Which file holds which section

`app/page.tsx` is the route: metadata, the data boundary and the sections in order. Open the row you
are changing; the rest of the page does not need reading. Files here unless a path is given.

| Section, in page order | Reads the week, chooses what to pass | Draws |
| --- | --- | --- |
| The sky, the call and the settings behind it | `HomeWeeklyCall.tsx`, `app/homePageHero.ts` | `app/components/DecisionHero.tsx`, `AreaStrip.tsx`, `CompanyCalibration.tsx` |
| Notices over the call (late data, a shared link, an archived month) | `HomeSkyNotices.tsx` | the same file |
| Copy brief, the image card and the Monday email | `HomeCallActions.tsx` | the same file |
| The month's or quarter's guidance | `app/homePageArtifact.ts` | `app/components/CadenceCallCard.tsx` |
| The decision box | `app/page.tsx` | `AskDecision.tsx` |
| The map | `app/homePageRuleChart.ts` | `WeatherMapSection.tsx`, `WeatherMap.tsx` |
| What changed | `HomeWhatChanged.tsx` | `WhatChangedSection.tsx` |
| Why these conditions | `HomeWhyConditions.tsx` | `WhyConditionsSection.tsx`, `ScoreFigures.tsx` |
| What would change the guidance | `HomeWhatWouldChange.tsx` | `WhatWouldChangeSection.tsx` |
| How close each area is | `app/homePageAreas.ts` | `AreaDistances.tsx` |
| How unusual this is | `HomeHowUnusual.tsx` | `RecordSection.tsx` |
| The five areas, on a saved copy or an archived month | `HomeAreaList.tsx` | `DecisionPicker.tsx` |
| The page's last line | `HomeCloseLinks.tsx` | the same file |

What several sections share is built once by `app/homePageModel.ts` and handed to each as `week`:
the reading (`app/homePageReading.ts`), its signals (`app/homePageSignals.ts`), the five areas
(`app/homePageAreas.ts`), how far to trust it and whether the week is quiet (`app/homePageTrust.ts`),
then the questions, checks, chart and artifact.

- Derive a value in the section's own file until a second section needs it; then move it to the
  matching model file.
- `week` goes to server components only. Hand a client component the values it draws, or the whole
  reading ships to the browser.
- `homeElements` (`tests/fixtures/renderHome.ts`) opens whatever is handed `week`, so a test sees
  the elements inside a section. Keep that prop's name.

## Homepage sequencing rules

The homepage should read as (one order for every reader since 2026-10-22; `HOME_SECTIONS`), following
the four questions a reader arrives with — what is happening, what do I do, what would change it, how
far can I trust it:
1. settle the weekly guidance: the exception band (only a hold that started since the earlier reading, or a line that is close), the
   verdict, then the five areas and whose stage and runway their lines are scaled to (the "Rules for"
   line, which opens the stage, runway and horizon in place since 2026-12-08)
2. show the evidence as one block under the call (2026-12-08): what changed (delta before explanation,
   2026-10-31), what the conditions are made of (the two readings, the excluded inputs, the capped
   score), what would change the guidance, and how unusual this is
3. the decision box, the one test of a plan, then the map. How close each area is to changing sits inside
   the evidence block (`AreaDistances`), since the brief's rows already say where each stands
4. the pages to go to next and the formats to share. The one email ask is under the brief

Each area's standing and each score is printed once (2026-12-23). A section that needs one says
what is new about it (a distance, a move, a sum), never the standing or the figure alone.

Each evidence section leads with its one answer and folds the rest (2026-12-08): the month bars
under "On hold", every stretch under "Has this happened before?", the chart and its switches under
"What would change our mind?", score history under "What's changed". Folded content stays in the
first HTML as `<details>`, never fetched on open.

On a quiet week (2026-11-03: live, compared, no area moved, conditions held, nothing close to
changing; the rule is `quietWeek` in `app/homePageTrust.ts`) step 2's explanatory sections — what changed,
why conditions are what they are, what would change them, how unusual this is — fold
under "The full reading" (`QuietWeekFold`). The card, the
areas and the calibration line stay open: they are the answer. Settings (stage, runway, plan
horizon) live in the one calibration fold, opened from the card's "Rules for" line.

Planning is the default next step.
Evidence, trust, replay, and tools are exception paths.

## Canonical upstream sources

Prefer changing these before changing home presentation:
- `app/homePageModel.ts` and the files it is built from
- `lib/report/home/homePageAssembler.ts`
- `lib/report/home/contracts.ts`
- `lib/report/homeBrief/homeBriefModel.ts`

## Working rules

- Keep one primary CTA in the home handoff. Support routes should stay visibly subordinate.
- Use home bands to route work, not to recreate downstream pages inline.
- Route copy should stay plain-English and job-focused. Avoid internal framework language.
- If a section starts reading like a second dashboard, compress it.
- Fallback states should preserve the same ritual sequence as the resolved homepage: guidance first, then plan, then exceptions.
- Home-specific helper copy should reinforce the five-surface loop rather than invent local taxonomy.

## Tests and docs to update

When home orchestration or section order changes, update:
- `tests/app/components/home/homeRouteDecisionTransmissionContract.test.tsx` (section order and cadence placement contract)
- `tests/app/components/home/homePageHeading.test.tsx`
- `tests/app/components/reportShellSections.test.tsx` if shell behavior changes
- `docs/feature-specs-current.md`

## Anti-patterns seen in this repo

- Letting the lower homepage band compete with the weekly decision card
- Treating tools, replay, or glossary flows as peers to planning
- Expanding route chooser/navigation chrome until the homepage feels like a portal instead of a ritual brief
