# Shared pieces

Every shared control, drawing part and table in whether.work, in one list.
Start a change here: if a piece already does it, use it; if one nearly does,
extend it rather than writing a second.

There are three homes:

- **`packages/ui/src` (`@whether/ui`)**: controls that know nothing about rates,
  scores or briefs. Other sites can take these later. The app imports them
  through one-line re-exports under `app/components/ui/` with the same names.
- **`app/components/ui`**: whether's own controls, many of which speak in its
  terms (areas, conditions, scores).
- **`app/components/charts`**: the parts the SVG charts are built from.

Three guards keep it that way: `bun run lint` runs
`shared-pieces/use-shared-piece` (scripts/lint/sharedPiecesPlugin.mjs), which
flags a hand-written `<details>`, `<table>`, clipboard write or share-sheet call
outside the shared pieces; each piece's own test checks its markup; and
`tests/sharedPiecesCatalog.test.ts` fails when a file in any of the three
folders is missing from this page.

The variables the `@whether/ui` pieces read are listed in
`packages/ui/src/tokens.css`; whether declares the same names in
`app/styles/tokens.css`, light and dark (`tests/uiPackageTokens.test.ts`).

## @whether/ui (packages/ui/src)

| File | Use it for |
| --- | --- |
| `fold.tsx` | `Fold`: any open/close section. `tone` sets the summary style, `chevron` the marker. Server-safe. |
| `clipboard.ts` | `useClipboard`, `writeClipboard`, `isClipboardAvailable`: any copy, as text, text with HTML or `ClipboardItem` data. The app uses it through `app/components/useClipboardCopy.ts`, which adds the activation report. |
| `nativeShare.ts` | `shareNatively`, `canShareNatively`, `canShareImageFiles`: the phone's share sheet, telling a dismissed sheet from a refusal. |
| `segmentedControl.tsx` | `SegmentedControl` and `LabeledSegmentedControl`: picking one of a few options, with press-again-to-clear when asked. |
| `tooltip.tsx` | Tooltip parts (Base UI). |
| `dialog.tsx` | Dialog parts (Base UI): modals and the help sheet. |
| `slidePanel.tsx` | `SlidePanel`: a dialog that slides in from the corner or up as a sheet (share rail, time machine). |
| `dataTable.tsx` | `DataTable` and its head, body, row, header and cell parts: every table. Caption first, scopes set, optional stacked phone layout. |
| `button.tsx` | `Button`, `buttonVariants`. |
| `closeControl.ts` | `CLOSE_CONTROL_CLASS`: the one 44px close key. |
| `icons.tsx` | `CloseIcon`, `ICON_STROKE_WIDTH`. |
| `cn.ts` | `cn`: clsx with tailwind-merge. |
| `tokens.css` | The token contract above. Not imported by whether. |

## whether's controls (app/components/ui)

| File | Use it for |
| --- | --- |
| `actionLink.tsx` | `ActionLink`, `PlainActionLink`: a link that reads as text inside a sentence. |
| `areaTable.tsx` | `AreaTable`: a decision area as a stable row (built on `DataTable`). |
| `boundedValue.tsx` | `BoundedValue`: a bounded rule read at a glance. |
| `breadcrumbs.tsx` | `Breadcrumbs`, with its structured data. |
| `button.tsx` | Re-export of `@whether/ui/button`. |
| `cellLabel.tsx` | `CellLabel`: column names repeated inside a stacked phone row. |
| `closeControl.ts` | Re-export of `@whether/ui/closeControl`. |
| `conceptIcons.tsx` | The glyphs for the four conditions, the five areas and line states. |
| `contentPageShell.tsx` | `ContentPageShell`: the outer frame for a page that is read. |
| `dataTable.tsx` | Re-export of `@whether/ui/dataTable`. |
| `datedText.tsx` | `DatedText`, `KnownDate`: a short date with the ISO date it names. |
| `definedTerm.tsx` | `DefinedTerm`, `TermDefinitionLayer`: tap-to-define for coined terms. |
| `dialog.tsx` | Re-export of `@whether/ui/dialog`. |
| `disclosureUrlState.ts` | Helpers for a fold whose open state lives in the URL. |
| `factList.tsx` | `FactList`, `Fact`: labelled figures as a definition list. |
| `findingCard.tsx` | `FindingCard`: a claim, its evidence and its one limit. |
| `fold.tsx` | Re-export of `@whether/ui/fold`. |
| `governedAreas.tsx` | `GovernedAreas`: the areas a brief speaks to. |
| `hearingBubbles.tsx` | `HearingBubbles`: what the reader may hear in the room, each copyable. |
| `inputTrail.tsx` | `InputTrailChart`: an input's recent path. |
| `ladderLines.ts` | `buildLadderLines`: the lines a score ladder draws, as data. |
| `linkTileList.tsx` | `LinkTileList`: an index of short names as link tiles on one ruled sheet. |
| `markReadout.tsx` | `MarkReadout` and its tap helpers: one readout for a drawing's marks on hover, focus and tap. |
| `ordinalMarker.tsx` | `OrdinalMarker`: where an item sits in a list. |
| `plainLanguage.tsx` | The plain-English notes under scores and signals. |
| `ruleRegionMap.tsx` | `RuleRegionMap`: the 0–100 plane of rule regions. |
| `ruleRegionShapes.tsx` | `RuleRegionShapes`, `RuleRegionOutline`: a reader's own region lines over the map. |
| `scoreCell.tsx` | `ScoreCell` and formatters: a score with its reference. |
| `scoreCheckNote.tsx` | `ScoreCheckNote`: a score as a sum a reader can redo, with its public series linked. |
| `scoreLadder.tsx` | `ScoreLadder`: a score drawn against its lines. |
| `segmentedControl.tsx` | Re-export of `@whether/ui/segmentedControl`. |
| `slidePanel.tsx` | Re-export of `@whether/ui/slidePanel`. |
| `sparkline.tsx` | `Sparkline`: a word-sized trend. |
| `tabRow.tsx` | `TabRow`: any row of tabs, underline or pill. The section tabs are built on it. |
| `tag.tsx` | `Tag`: a small display label. |
| `tooltip.tsx` | Re-export of `@whether/ui/tooltip`. |
| `urlDetails.tsx` | `UrlDetails`: a `Fold` whose open state lives in the URL. |

## Chart parts (app/components/charts)

| File | Use it for |
| --- | --- |
| `chartFrame.tsx` | `ChartFrame`: the `<figure>`, its SVG and the one sentence that names what it shows. |
| `axisTicks.tsx` | `AxisTicks`: gridlines and tick marks. |
| `rules.tsx` | `HRule`, `ThresholdBand`: a horizontal rule or a shaded band at a threshold. |
| `plotScaleLabels.tsx` | `PlotScaleLabels`: a stretched plot's scale as page text in the gutter. |
| `scorePlane.tsx` | `scorePlane`, `planeQuadrants`, `PlaneChangeLines`: the two-score plane. |
| `series.tsx` | `SeriesPaths`, `GapColumns`: a series with holes in it. |
| `linePath.ts` | `linePath`: points to a path's `d`, breaking at gaps. |
| `extent.ts` | `paddedExtent`: an autoscaled axis's padded domain. |

## Elsewhere

| File | Use it for |
| --- | --- |
| `app/components/useClipboardCopy.ts` | `useClipboardCopy`: `@whether/ui`'s copy hook plus the `commitment` activation report. Use this in the app. |
| `app/components/nativeShare.ts` | Re-export of `@whether/ui/nativeShare`. |
| `app/components/history/monthGrid.tsx` | `MonthGrid`: the month picker grid behind the time machine, the calendar picker and the Signals month picker. |
| `app/components/sectionTabs.tsx` | `SectionTabs`: a page's section tabs, on `TabRow`. |

## Left bespoke on purpose

- The home page calibration fold (`app/components/home/CompanyCalibration.tsx`):
  its summary carries reading-location data and swaps between two summaries,
  which `Fold` does not carry.
- The four navigation bars (global header, mobile tab bar, sidebar, running
  head): they are site chrome, not tabs.
- Ten drawings whose shapes are one-offs (the formula reference charts, the
  margin reliability chart, change follow-through, the record band, the
  signal flow diagram, the corridor strip, the advice study teaser, the quiet
  week fold, the rule region map and the score ladder), and the social card
  images under `app/api/og`.
