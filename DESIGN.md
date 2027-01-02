---
name: Whether
description: Weekly operating guidance for startup leaders, set as the week's weather report: the condition is the sky, and the brief is filed on paper beneath it
colors:
  paper: "#f6f8fb"
  paper-sheet: "#ffffff"
  paper-raised: "#ffffff"
  paper-nested: "#e5eaf1"
  ink: "#0f1419"
  ink-secondary: "#2a3442"
  ink-muted: "#4a5568"
  crossed-ink: "#b81f27"
  crossed: "#c4242b"
  crossed-tint: "#f6e2df"
  night: "#10141c"
  night-sheet: "#161b26"
  night-raised: "#1f2738"
  night-nested: "#0a0d14"
  night-ink: "#e8ecf4"
  night-ink-secondary: "#b8c2d4"
  night-ink-muted: "#9aa8c0"
  night-crossed-ink: "#f0666a"
  night-crossed: "#e5484d"
  night-crossed-tint: "#2a1719"
  sunny: "#e8a81c"
  cloudy: "#6a8aaa"
  stormy: "#465290"
  freezing: "#9fd0f2"
  sunny-ink: "#765600"
  cloudy-ink: "#46607a"
  stormy-ink: "#3d4880"
  freezing-ink: "#1a5e94"
  night-sunny-ink: "#f0c95a"
  night-cloudy-ink: "#a9bdd1"
  night-stormy-ink: "#aab4ec"
  night-freezing-ink: "#a3d6fa"
  band-line-on-light: "#0f1419"
  band-line-on-dense: "#eef1f6"
  sunny-sky-top: "#fae08c"
  sunny-sky: "#e8b133"
  cloudy-sky-top: "#c0ceda"
  cloudy-sky: "#97acc0"
  stormy-sky-top: "#36426e"
  stormy-sky: "#222a49"
  freezing-sky-top: "#cde6f8"
  freezing-sky: "#9acbec"
  night-sunny-sky-top: "#12101f"
  night-sunny-sky: "#6b430f"
  night-cloudy-sky-top: "#0b1118"
  night-cloudy-sky: "#26394d"
  night-stormy-sky-top: "#090a1b"
  night-stormy-sky: "#262f5c"
  night-freezing-sky-top: "#07101f"
  night-freezing-sky: "#17405f"
typography:
  guidance:
    fontFamily: "Source Serif 4, Source Serif 4 Fallback, IBM Plex Sans, Georgia, serif"
    fontSize: "clamp(1.75rem, 1.2rem + 2.2vw, 3.25rem)"
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: "-0.018em"
  figure:
    fontFamily: "Source Serif 4, Source Serif 4 Fallback, IBM Plex Sans, Georgia, serif"
    fontSize: "5.75rem"
    fontWeight: 800
    lineHeight: 0.9
    letterSpacing: "-0.03em"
    fontFeature: "tnum, lnum"
  condition:
    fontFamily: "Source Serif 4, Source Serif 4 Fallback, IBM Plex Sans, Georgia, serif"
    fontSize: "2.125rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.01em"
  page-title:
    fontFamily: "Source Serif 4, Source Serif 4 Fallback, IBM Plex Sans, Georgia, serif"
    fontSize: "clamp(1.625rem, 1.15rem + 1.8vw, 2.125rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.015em"
  section:
    fontFamily: "Source Serif 4, Source Serif 4 Fallback, IBM Plex Sans, Georgia, serif"
    fontSize: "clamp(1.375rem, 1rem + 1.1vw, 1.625rem)"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.012em"
  area-name:
    fontFamily: "Source Serif 4, Source Serif 4 Fallback, IBM Plex Sans, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Fallback, system-ui, sans-serif"
    fontSize: "clamp(1.125rem, 0.95rem + 0.7vw, 1.25rem)"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Fallback, system-ui, sans-serif"
    fontSize: "clamp(1rem, 0.85rem + 0.5vw, 1.0625rem)"
    fontWeight: 400
  secondary:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Fallback, system-ui, sans-serif"
    fontSize: "clamp(0.875rem, 0.75rem + 0.45vw, 0.9375rem)"
    fontWeight: 400
  label:
    fontFamily: "IBM Plex Sans, IBM Plex Sans Fallback, system-ui, sans-serif"
    fontSize: "clamp(0.75rem, 0.66rem + 0.15vw, 0.8125rem)"
    fontWeight: 600
    lineHeight: 1
  mono:
    fontFamily: "Chivo Mono, IBM Plex Sans, ui-monospace, monospace"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  sm: "2px"
  md: "3px"
  lg: "4px"
  xl: "8px"
  2xl: "12px"
  3xl: "14px"
  4xl: "16px"
  full: "9999px"
spacing:
  content-gap: "16px"
  card-padding: "16px"
  section-gap: "24px"
  space-lg: "24px"
  space-xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.lg}"
    padding: "0.55rem 1.05rem"
    height: "46px"
  button-secondary:
    backgroundColor: "{colors.paper-sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 1.05rem"
    height: "46px"
  input:
    backgroundColor: "{colors.paper-sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0.625rem 0.875rem"
    height: "44px"
  condition-word:
    textColor: "{colors.cloudy-ink}"
    typography: "{typography.condition}"
  guidance:
    textColor: "{colors.ink}"
    typography: "{typography.guidance}"
  area-row:
    textColor: "{colors.ink}"
    typography: "{typography.area-name}"
    height: "44px"
  score-figure:
    textColor: "{colors.ink}"
    typography: "{typography.figure}"
  record-band:
    height: "68px"
  record-band-wide:
    height: "150px"
  caveat-band:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
  line-band:
    backgroundColor: "{colors.crossed-tint}"
    textColor: "{colors.crossed-ink}"
    rounded: "{rounded.sm}"
  chip:
    textColor: "{colors.ink-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0.2rem 0.6rem"
---

# Design System: Whether

## Overview

**Creative North Star: "The Forecast"** (since 2026-11-12; Covenant, 2026-11-10 to 2026-11-12)

The weekly brief is the week's weather report for a startup: the condition is the sky, and how
to proceed follows from it. The homepage opens on that sky, edge to edge and the height of the
window, drawn from the week's two scores, and it holds one idea: the condition, the call and the
two scores (2026-12-22). A storm week and a sunny week look like different pages, and so do two
Freezing weeks with different scores. Beneath the sky the brief is filed on cool paper in a
blue-black ink, read top to bottom: what qualifies the call, the five areas with their action and
line, the calibration, then the sections that explain them. The record band under History's navigation is every
month-end reading since January 2012, drawn as the same four conditions, folded under a
one-line summary that carries the category line. No other route prints a strip under the header.

The world borrows a modern weather app's glanceability and an investor update's restraint: the
condition drives the page, structure stays quiet, every engraved line on the band is drawn from
data, and every mark in the sky is a reading: the sun, the lines, the cloud, the snow. It refuses the dark data
panel with glowing accents, the credit-agreement document Covenant was, and the editorial
broadsheet. "Forecast" names the world for contributors; it never appears in reader copy beyond
the weather words the site already uses.

Light is the identity; dark is the second theme, the same page at night: the paper goes
blue-black and each sky becomes its own night, with a dark zenith, stars, a moon where the sun
was and the condition's colour along the horizon. With no stored choice the device
setting picks the theme, and a stored choice wins (`app/layout.tsx`, the theme bootstrap). With
scripts off, the stylesheet's base draws, which is the dark `:root` block.

The direction contract is `.impeccable/surfaces/app-page-tsx.md`.

**Key Characteristics:**

- Colour commits at page scale in two forms: the record band, and the sky a page opens on.
  The homepage's sky holds the call; every other page that reads the week opens on the same
  sky at the height of its heading. Everything under an opening is ink on paper.
- Two voices: Bricolage Grotesque binds, Source Sans 3 explains.
- Space before lines: on the homepage, sections and area rows are set apart by space and one
  heading size, with no rule, outline or plate (2026-12-22). Hairlines stay for tables, ruled
  records and fields. A card or a button carries a layered three-step shadow, and nothing nested
  repeats it.
- Every drawing puts the easier side up or to the right.
- A quiet week moves only the sky, slowly. It has a pause button, and it holds still under reduced
  motion and for a data saver.
- The sky is one thing: it stays while the page under it changes, and it goes back through the
  record when a reader drags it.

**Open.** The earlier open decisions (per-area history, condition fills on their weak ground)
live in `docs/design/rebuild-covenant.md` and the surface brief, not here.

## Colors

Colour carries two meanings and nothing else: the four conditions, and a crossed line. The
action colour is the ink, in every week.

### Primary

- **Blue-black ink** (`ink`, `night-ink` in the dark theme): text, links, buttons and focus
  rings. Links keep their underline (offset 0.18em, thickness from the font). A primary button
  is a solid ink fill with the paper as its label; a secondary is outlined in the strong border.
  The week's condition never colours a control.
- **Secondary and muted ink** (`ink-secondary`, `ink-muted`; `night-` pair): the two most
  rendered inks after the ink, for supporting prose and metadata. Muted is the floor that clears
  AA at 12–13px on both grounds.

### Secondary: the four conditions

Each condition owns one fill, identical in both themes, one text ink per theme, and one sky per
theme.

- **Sunny gold** (`sunny`; ink `sunny-ink` / `night-sunny-ink`): risk appetite on, cheap money.
- **Cloudy overcast** (`cloudy`, a grey-blue; ink `cloudy-ink` / `night-cloudy-ink`): risk
  appetite on, dear money.
- **Stormy slate** (`stormy`, a deep blue-violet; ink `stormy-ink` / `night-stormy-ink`): risk
  appetite off, cheap money.
- **Freezing ice** (`freezing`, a pale blue; ink `freezing-ink` / `night-freezing-ink`): risk
  appetite off, dear money.

The fills follow the weather each word names, not the two axes: gold sun, overcast grey-blue,
storm slate and pale ice. Stormy is the one dense field; Sunny, Cloudy and Freezing are light, and
the record band draws its lines dark on them and pale on Stormy (`isLightField`,
`lib/report/history/recordBandCodec.ts`). The closest pair under simulated colour-vision deficiency is
Cloudy and Stormy, 16.5 apart in OKLab, so the glyph beside every word and the pattern in every
field carry the condition as well. The fills are the same four hexes as `REGIME_HEX_COLORS`
(`lib/regimePhaseSpace.ts`), `OG_CONDITION_INK` (`lib/image/ogTheme.ts`, for the inks) and the
`[data-regime]` map in `app/styles/tokens.css`; `tests/app/styles/regimeColourContract.test.tsx` holds them
together. A component never picks a condition hue: it names its regime with `data-regime` and
reads `--regime-accent` (the fill), `--regime-ink` (the text ink) or the sky tokens.

The fill appears as a field in the record band and History's week cells, as a quadrant wash on
the conditions map, and nowhere else. As text, the condition word prints in its ink, in every
list, table, legend and caveat: `ConditionWord` (`app/components/ui/conceptIcons.tsx`) sets it,
and `ConditionLabel` adds the glyph. A column of months then reads as stretches in the inks the
band draws as fields.

### The sky

The homepage's first screen is its sky (2026-12-22): edge to edge, up under the header, and the
height of the window less a strip of the page below (`app/styles/forecast.css`, drawn by
`DecisionHero` wherever it has a margin). Each sky is a vertical gradient from
`--regime-sky-top` to `--regime-sky`, with its own two inks, `--regime-sky-ink` and
`--regime-sky-muted`, that clear 4.5:1 at both ends (`tests/app/components/home/forecastVisualWorld.test.tsx`), and a
`--regime-sky-light` for its sun, cloud and frost:

| Condition | Light theme sky | Ink on it | Dark theme sky | Ink on it |
| --- | --- | --- | --- | --- |
| Sunny | `#fae08c` → `#e8b133` | `#1b1404` | `#12101f` → `#6b430f` | `#faedd0` |
| Cloudy | `#c0ceda` → `#97acc0` | `#0e1620` | `#0b1118` → `#26394d` | `#e6eef6` |
| Stormy | `#36426e` → `#222a49` | `#eef2f9` | `#090a1b` → `#262f5c` | `#edf0fa` |
| Freezing | `#cde6f8` → `#9acbec` | `#0a1b34` | `#07101f` → `#17405f` | `#e6f2ff` |

On the light theme a sky is light where its fill is, so Stormy's is the one dark sky and takes
the paper as its ink. Text on the sky takes the sky's inks, the condition word and its glyph
included: the sky already says the condition in colour, and the glyph says it in shape. No paper
sits on the sky. A page with no condition gets the plain paper.

**The living sky (2026-12-22).** Over the gradient a WebGL drawing (`skyRenderer.ts`, loaded on
idle by `livingSky.tsx`) reads the scores, and every mark is one of them
(`lib/report/home/skyWeather.ts`):

| Mark | Reading |
| --- | --- |
| The sun's height, or the moon's at night | risk appetite |
| How close the contour lines run, as isobars do | funding pressure |
| Cloud cover | what risk appetite is short of 100 |
| Rays, strata, rain, or snow and frost | the condition, in the amount the scores give |

One line in the margin says how to read it. The same week draws the same sky every
time. It never holds up the page: the stylesheet's gradient and motif are the sky until the drawing
is ready, and stay the sky with scripts off or on a device with no graphics chip. It draws at most
24 frames a second at a capped size, only while it is on screen, gives up pixels and then motion on
a device that falls behind, and carries a pause button. It is a still under reduced motion, for a
data saver, in print and in screenshot mode (`tests/lib/report/home/skyWeather.test.tsx`).

**Back through the record (2026-12-22).** A slider at the foot of the homepage's sky
(`HeroSky.tsx`) runs from January 1990 to this week over the record's own stretches, each in its
condition's fill. Drag it, and the sky, the condition, the headline and the two scores are that
month's, in this week's places: the sun and the lines ease to the month's scores in 340ms on the
same clouds. The headline is the one that month's own page prints (`lib/report/home/skyTravel.ts`),
and all of them are held together by `tests/lib/report/home/skyTravel.test.tsx`. Every month before the first
published brief says that nobody was sent that call. This week's words keep their place while a
month shows, so nothing moves under the finger. "Back to this week", Escape or the slider's right
end returns, and the page's month is set, so the map marks it too.

**The opening sky (2026-12-22).** Every page that reads the week opens on it, drawn from the same
tokens and the same motif (`--regime-sky-motif`) by one rule in `forecast.css`: a report route's
intro (`.weather-report-banner`), the guidance block where it has no margin (answer pages,
published briefs), and the lead of a company or role page (`.weather-page-sky`). It holds the
title, the condition word and the facts, and never a sheet of paper. A filled button on it inverts
to the sky's ink. History carries no regime of its own, so its intro stays paper under the band.

**The link-preview cards** (`/api/og`) are the light page too (2026-12-22; they were the night slate).
The weekly card and an answer's card sit on the day sky of the reading they state, and a published
brief's card opens on its week's sky with the chart on paper below it, since a Freezing bar is the
colour of a Freezing sky. Every other card is paper with a rule in the ink; a History period names its
condition with a band of the fill. Stormy's sky is the one dark card. The bee's picture is framed in
the sky's ink, because its own ground is the same day sky. `CARD_PAPER` and `cardSky`
(`app/api/og/ogTheme.tsx`) hold the colours.
Until then the site's colour stopped at the homepage: a company page printed "Freezing" in bold
body ink on grey paper.

### Tertiary: a crossed line

- **Front red** (`crossed` as a mark, `crossed-ink` as text, `crossed-tint` as a band's ground;
  `night-` trio): a pause line crossed or close. A cleared line, or a restart line met, prints
  in the ink and lets the play glyph say "clear". Red always travels with a glyph and a word.
  A crossed line is a filled stamp (`--line-crossed-fill`) and a close one an outline
  (2026-12-22), so "On hold" and "Close to pausing" differ before they are read.

### Neutral

- **Paper** (`paper`): the ground. **Sheet** (`paper-sheet`) is the paper a step lighter, for
  panels and fields; a sheet is told from the ground by its hairline, not by white.
  **Raised** (`paper-raised`) for a selected key and the caveat band. **Nested**
  (`paper-nested`) steps below the ground in its own hue.
- **Night** (`night`, `night-sheet`, `night-raised`, `night-nested`): the dark theme's tiers, a
  blue-black that keeps the ink's hue.
- **Borders** are the ink thinned, never a second grey: faint, subtle, default and strong at
  0.10 / 0.16 / 0.24 / 0.50 alpha on paper and 0.08 / 0.13 / 0.20 / 0.42 on night.
- **Paper** is a cool blue-white and the ink a blue-black (Forecast); Covenant's were a pale
  green-grey safety paper and a green-black.
- **Band line inks** (`band-line-on-light`, `band-line-on-dense`): constants of the plate, the
  same in both themes. The dark line prints on the light fields, the pale line on the dense.

### Named Rules

**The Two Meanings Rule.** A hue on the page is a condition or a crossed line. Anything else is
ink. A caveat (cached sources, a scoring note, an archived week, guidance held back) is ink with
an outlined diamond, never red: shape carries the state where hue cannot.

**The Ink Is the Action Rule.** Links, buttons, focus rings, the selected pill and the caret are
the ink in every week. A condition's colour means the condition and nothing else.

**The Two Fields Rule.** Colour commits at page scale in two forms: the record band on History,
and the sky a page opens on. Both draw the four conditions and nothing else. Until 2026-12-22 the
sky was the homepage's alone. A page that does not read the week (about, contact, the legal pages,
the API docs, the indexes) has no sky, and nothing below an opening is washed in the condition.

## Typography

**Binding voice:** Source Serif 4 (optical-size variable editorial serif, with Source Serif 4
Fallback via metric-matched Georgia Bold, then IBM Plex Sans)
**Explaining voice:** IBM Plex Sans (with IBM Plex Sans Fallback, metric-matched Arial)
**Figure columns:** Chivo Mono (with IBM Plex Sans for arrows)

**Character:** Source Serif 4 is a high-contrast transitional editorial serif with an optical-size
axis (`opsz` 8–60); at display scale it carries the institutional authority of a financial
broadsheet (*FT* / *Economist* / *Bloomberg* register) rather than the indie-SaaS grotesque
monoculture (`Bricolage Grotesque` + `Source Sans 3`, used 2026-11-12 to 2027-01-01). IBM Plex Sans
is a crisp, disciplined neo-grotesque built for financial tables, numbers, and dense UI copy.

All three are self-hosted variable files, subset to the site's text, with hashed file names
(`app/styles/fonts.css` records the build). IBM Plex Sans and Source Serif 4 are preloaded.
The share cards draw the same two voices from static instances of these files
(`public/fonts/og`, `scripts/generate-og-fonts.mjs`): the call in Source Serif 4 700, the
condition word and the score figures at 800, the text in IBM Plex Sans.

### Hierarchy

- **Guidance** (Source Serif 4 800, 42 → 104px on the homepage's sky, line-height 0.98, tracking
  -0.038em): the week's guidance, the only `h1` on `/`, about twice its size before 2026-12-22. It
  takes the window's height as well as its width, so a laptop still shows the scores under it, and
  a call over 88 characters steps down to 38 → 88px. At most 101 characters
  (`tests/lib/report/homeBrief/heroCallAssumptions.test.ts`). Where the block has no margin (answer pages, published
  briefs) it keeps 26 → 52px.
- **Figure** (Source Serif 4 800, 60 → 112px on the sky, 44px on the ladders under it, line-height 0.9,
  tabular lining digits): the two published scores. `.type-figure`; the size comes from the caller.
- **Condition word** (Source Serif 4 800, 30 → 44px on the homepage's sky, 27 → 34px elsewhere): Sunny, Cloudy, Stormy or Freezing, in
  its own ink. `.type-stamp`; on a report intro and in lists it sets at body size.
- **Page title** (Source Serif 4 700, 26 → 34px): a report route's `h1`.
- **Section** (Source Serif 4 700, 22 → 26px): a page's `h2` and a panel's title. `.type-section`.
- **Area name** (Source Serif 4 700, 20px): the five area rows.
- **Wordmark** (Source Serif 4 800, 17px).
- **Title** (IBM Plex Sans 600, 18 → 20px): a card's own heading, `h3` and below.
- **Body** (IBM Plex Sans 400, 16 → 17px): prose, capped at 60ch.
- **Secondary** (IBM Plex Sans, 14 → 15px): supporting prose, captions, labels.
- **Label** (IBM Plex Sans 600, 12 → 13px): metadata, the band's labels, axis years, badges.
- **Mono** (Chivo Mono, inherits size, tabular): only where figures align with each other.

Every IBM Plex Sans size is a fluid `clamp()` step (`--text-fluid-nano` through `--text-fluid-2xl`),
and Tailwind's `text-xs` through `text-xl` resolve to them, so there is no second scale.
`text-2xl` and up stay fixed, for figures.

### Named Rules

**The Binding Voice Rule.** Source Serif 4 sets what the page commits to: the guidance,
the condition word, area names, score figures, headings and the wordmark. IBM Plex Sans sets
everything that explains. The voice reaches the page through real rules only (`:where(h1, h2)`,
`.type-section`, `.text-display`, `.type-stamp`, `.type-figure`); there is no `font-display`
utility.

**The Type Step Rule.** Every step is at least 1.125x the one below it at both ends of the
range (`tests/app/styles/typeSteps.test.tsx`). Two sizes closer than that read as one job set twice.

**The One Number, One Face Rule.** A figure in a sentence or beside its label stays in its
voice with `tabular-nums`. Mono is for a column, a before/after pair or a rail's own labels. A
figure that appears on more than one surface is the same figure everywhere.

**The Measure Rule.** Prose stops at 60ch, about 69 characters in Source Sans 3, from a base-layer
rule on `p` and on list items holding text; a utility on the element overrides it, and a flex
or grid row is exempt.

The floor is 12px for anything read as a word. Headings and labels are sentence case; capitals
are for `.type-badge` alone. No italics.

## Layout

One frame on every route: the global header, the record band on History alone, then the document.
The category line ran under the header on every other route until 2026-12-22. The page gutter is
`--weather-shell-pad-inline` (16px). The homepage's text keeps the wide 84rem measure over a sky
that runs edge to edge.

On `/` the first screen is one idea at every width: the sky, with the week line and the brief's
number at the top, the condition word and its gloss, the call, and at the foot the two scores and
one link, "4 of 5 areas are on hold", down to the areas. News of a change of conditions sits over
the call; a caveat about which reading this is (an archived month, late data, no network) sits
over that. The sky ends a strip short of the window, so the page says there is more.

Under it, on the paper, the notes: what qualifies the call ("Before you act", a line that is
close), then from `md` a column of the five areas and a margin of up to 20rem with the trust
facts, the plan button and the way to every number's source. On a phone the same parts run in one
column. Each score is on its ladder once, inside "Why Freezing?" (2026-12-23). Until 2026-12-22 the first screen held the five
areas too; they start one short scroll down now, which is the price of the one idea. The bottom
tab bar and the running head stay.

Spacing has one owner per distance: a page separates sections (`section-gap`, 24px, 32px from
640px), a section groups its heading and body (`content-gap`, 16px, 24px from 640px), and a
framed card owns its inset (`card-padding`, 16px, 24px from 640px). Inside the frame, a box sets
its children side by side from its own width (`.weather-switch`, `.weather-sidebar`,
`.weather-grid`), not the viewport's. Past 1800px the root size steps up, so the page scales as
a whole.

On the homepage sections are separated by space alone (48px, 72px from 640px), and a folded section
takes the section heading's voice, so the page reads down one column of headings. On the reading
pages a hairline still separates sections. A record or a table is ruled rows: a 2px ink rule above,
a default hairline under each row.

## Elevation & Depth

Sheets lift off the paper (Forecast, 2026-11-12). A sheet carries `--elev-card`: three layers,
a contact edge, a short lift and a soft fall pulled in under it (1/2, 2/6 spread −1 and 8/16
spread −6, in `--shadow-color-faint`; quietened 2026-12-08 from a 12/24 fall that haloed every
box), so a sheet reads as a physical sheet rather than a drawn box. Which boxes are sheets is
the card-chrome rule below.
A button carries `--elev-control`, the same three layers at a third of the reach, and rises to
the card's on hover. A container nested inside another drops its shadow and blur, and at the
third level its border and fill (`app/styles/surfaces.css`, the de-escalation ladder), so depth
is only ever said once. Every layer is offset downward: there is no zero-offset shadow and no
glow. Pills and fields stay flat; a field is a well, not a key. What floats over the page (menus,
dialogs, the toast) lifts on `--elev-1` to `--elev-4`. Every shadow token is a complete value,
scaled by `--shadow-scale` per viewport, and only the shadow colours flip between themes (the
light theme's are the ink at about a quarter of the dark alpha).

The sky carries the page's atmosphere instead: the living sky behind the first screen, whose light
is a soft falloff round the sun, inside the drawing. No box, button or text is given a glow. The body below it stays flat and readable.

Depth also has an order, one scale named by relationship (`app/styles/tokens.css`):

| Step | Value | What lives there |
| --- | --- | --- |
| `--z-raised` | 10 | in-page sticky: section chips, a sticky panel |
| `--z-chrome` | 20 | global header, running head, tab bar, floating CTA |
| `--z-chrome-top` | 30 | the scroll-progress rule and the skip link |
| `--z-overlay` | 40 | a backdrop |
| `--z-modal` | 50 | the panel a backdrop dims |
| `--z-menu` | 60 | menus, selects, popovers, tooltips |
| `--z-toast` | 70 | toasts |
| `--z-presentation` | 80 | presentation focus mode |

Anything that can meet a global layer uses `z-[var(--z-…)]`; `tests/repoRules/zLayers.test.ts` fails a
hand-picked 40 or 50. Bare `z-10`/`z-20` stay legal for stacking inside a positioned parent.

### Named Rules

**The Say-It-Once Rule.** Depth is said once per stack: the outermost sheet lifts, everything in
it is flat. A card inside a card is still wrong, shadow or not. Covenant's Flat Paper Rule (no
surface casts a shadow, 2026-11-10 to 2026-11-12) is retired.

**Card chrome: one sheet per job, nothing inside it boxed (2026-12-08).** A box is one of four
things, and each is drawn one way on both themes:

| Kind | What it is | Chrome |
| --- | --- | --- |
| Opening | the sky a page that reads the week opens on | the condition's sky, no outline and no rule, no shadow. The homepage's is edge to edge; a page's own is `2xl` radius |
| Sheet | a report route's sections, a hub section, an index of links, a company's figures | panel fill, 1px `--border-default`, `sm` radius, no shadow (2026-12-22; `2xl` and lifted before) |
| Tile | an item in a grid or list: `.weather-card`, `.weather-hub-card`, a link tile | panel fill, 1px `--border-subtle`, `xl` radius, no shadow; a link tile's hairline darkens to `--border-strong` on hover and does not move |
| Inset | a note set apart inside a sheet: `.weather-inset` | `--bg-nested-light` tint, `lg` radius, no edge, no shadow |
| Section | a reading page's sections under the hero (company, brief, about) | no box: flush with the hero's text, a `--border-faint` hairline between sections |

Rules carry meaning, not decoration. A 3px condition rule tops the one hero or banner per page;
a 2px ink rule sits over a ruled list; a 2px ink rule tops a caveat. The homepage's area rows are
type on the paper, with no rule (2026-12-22).
Nothing else wears a cap. Before this, 15 hand-rolled sheet classes and about 60 inline boxes
drew the same idea four ways: company pages stacked six shadowed sheets (one round the title
alone) while answer pages set the same sections bare, every homepage section wore the ink cap,
and notes sat in a hairline well inside a sheet.

## Shapes

Small radii, in two registers assigned by role (`--radius-*`, mirrored in the `@theme inline`
block; `tests/repoRules/shapeRegister.test.ts` fails a drift). Sharp asserts: a status stamp or chip
(`sm`, 2px), a data tile or rule segment (`md`, 3px), a control or an inset (`lg`, 4px). Soft
holds: a card or tile (`xl`, 8px), a surface, sheet or dialog (`2xl`, 12px). A card is never on the control radius and
a stamp never on the card radius. `full` is for round things (dots, markers, switches, the
ladder's reading ring) and never for a text-bearing element.

The record band, the area rows, the guidance block and History's week cells have square
corners: they are print, not furniture.

## Components

### Buttons

- **Shape:** the control radius (4px), 46px tall, 44px minimum target everywhere.
- **Primary:** a solid ink fill with the paper as its label, at the control depth
  (`--elev-control`), rising to the card's on hover.
- **Secondary:** the sheet with a strong ink-thinned border and the ink as its label, at the
  same control depth.
- **Hover / Focus:** a link or a button rises 1px under a fine pointer; a label never does.
  Focus is a 2px ink outline at 2px offset with a soft halo, declared once on every focusable
  element. Press is a 1px sink.

### Chips and tags

- **Style:** sentence case, 12–13px semibold, 2px radius, a hairline border.
- **Line states:** a crossed stamp is the filled red with a white label, a close one a red
  outline, a clear one the ink.
  There is no action-colour tag: a tag is a display.
- **Condition:** no box. The word in Bricolage Grotesque and its condition ink is the whole mark.

### Inputs / Fields

- **Style:** `--field-ground`, the sheet on paper (the nested tier on night), a strong border, 4px radius, 44px
  tall, 16px text so a phone does not zoom.
- **Focus:** the shared ink outline and halo.

**The decision box** (`app/components/home/AskDecision.tsx`, `app/styles/forecast.css`, 2026-12-22)
is the one field set at a heading's size, on a 2px ink rule with no box, because it is the page's
question to its reader. The answer opens on its call in the line-state ink ("Hold this week"), then
why, how the figures were read, and the area's own action and line. Under a rule, three quiet lines
follow: size it against your cash, watch this decision, and what the plan assumes. It is the site's one
test of a decision, on `/` and on `/operate`, and the rules run in the browser. No model reads the text
and nothing is sent.

**The tool runner** (`app/api-docs/ToolRunner.tsx`, `app/styles/forecast.css`, 2026-12-22): the
question on the sheet, the answer beside it on a night ground in both themes, in the mono face with
no syntax colour, since colour means a condition or a crossed line.

### Navigation

- **Global masthead:** full-bleed sticky Forecast bar (`48px`) on paper ground; over the homepage's sky it has no ground of its own and takes the sky's ink until the page scrolls (2026-12-22). At the top of a page it carries the Bricolage wordmark, the three primary groups (`This week`, `Plan`, `History`) as plain links with a 2px ink active underline (no submenus since 2026-11-25; Guides left the header then and is reached from the footer, the phone's Menu sheet, the palette and search), `About`, and flat ink action controls (`Search` as an icon since 2026-12-22, `Present F` on desktop `/`, a single `Share` button opening `ShareRail`, and `Theme` on `md+`). Past the hero, the same single 48px masthead morphs in place into the reading running head (conditions, nearest change, date, current section jumper popover, site address, and a `Nav` reveal toggle on desktop), so top chrome never stacks into two bars.
- **Phone:** the same 48px masthead carries Brand + `Search` + `Share` on every route (morphing into the reading head with a section-jumper popover on scroll, replacing any second sticky chip strip), paired with a sticky bottom tab bar in Forecast's ink register whose active tab opens a sibling-page popover directly above the thumb bar and whose fourth tab (`Menu`) opens the compact 2-column route sheet, which lists all four groups' pages, Guides included.

### The record band (signature)

One of the page's two fields of colour, with the homepage's sky, an `aside` labelled "The record" directly
under the header on History (`app/components/recordBand.tsx`, `lib/report/history/recordBand.ts`,
`app/styles/record-band.css`). It was on every route until 2026-11-25; elsewhere it was a second
way into History beside the header's tab (`RecordBandRouteGate`). Server-rendered SVG from the bundled month-end series; the still
image needs no script.

- **Construction.** One slot per month-end reading. Each stretch of conditions is a field in
  that condition's fill, drawn as a small sky (Forecast, 2026-11-12): the fill at its foot,
  lifted a fifth toward the paper at its top, so the fields read as weather and keep their line
  inks. Each field is a hair wider than its months so no ground shows between fields; a
  pale seam marks each boundary, and a 1px default border rules the plate top and bottom. Two
  bundles of fine lines cross it: risk appetite above, funding pressure below and drawn
  downward as pressure rises, so easier is up. Lines are 1px, non-scaling, smoothed over three
  months. A dashed pale line marks where publication began.
- **Line inks.** On a light field (Sunny, Cloudy, Freezing) the dark line ink at 0.62 opacity;
  on the dense field (Stormy) the pale line ink at 0.86. The same in both themes.
- **Line pattern per condition** (`recordBandLineY`, `lib/report/history/recordBandCodec.ts`): plain for
  Sunny, a slow sine wave for Stormy (four-month wavelength), a tight triangle ripple for Cloudy
  (four-thirds of a month), a zigzag for Freezing (two months). The band reads in greyscale.
- **Sizes.** 68px on a phone, drawn with four plain lines a bundle and no pattern, which would
  alias at 2px a month. From a 46rem container, 150px with five patterned lines a bundle, the
  two bundles named in place in the first field, and a longer caption. From 64rem each long
  stretch is named in its own field ("Sunny · 83 months"), above the funding-pressure lines where they run
  along its foot. On History the band opened to 300px until 2026-12-22, which put the page's
  answer below the first screen.
- **Under the band.** A year axis (every fourth year on a phone, every second from 46rem, every
  year from 80rem) and one 2px ink mark per published brief; a week with no brief has no mark.
  The caption counts both records by name: month-end readings "scored with today's formula",
  briefs "published as written", and links to History.
- **Readout** (`recordBandReadout.tsx`, a lazy island). Once live, the plate becomes a slider
  ("Month on the record"). Moving along it shows a 2px ink cursor and replaces the caption with
  that month, its condition and both scores; arrow keys step a month, Shift steps a year, Home
  and End jump, Enter, Space or a click opens that month's brief, Escape, leaving, cancelling or
  blur restores the caption. A vertical swipe that starts on the band still scrolls the page.
  The readout has no easing.
- **The weather strip's card.** The same reading also shows on the band as a card of paper, which
  floats and so lifts (`--elev-card`): the month, the condition word with its glyph in its ink,
  and the two scores as large figures (24px on a phone, 36px from 46rem). It slides with the
  pointer and never leaves the band, and it is hidden from assistive tech, which hears the
  slider's value instead. The homepage's sky has its own slider ("Back through the record").

### History's plate

`app/history/recordPlateCanvas.tsx` lays a canvas over the band's fields on History and redraws
the engraving at fourteen lines a bundle from the same geometry. Under the pointer the bundles
open like a lens, so a month's two readings part from their neighbours. It is off under 736px,
where the band keeps its vector lines; under reduced motion it draws one still frame and does
not follow the pointer; it animates only while the lens is opening or closing.

### Published weeks

`app/components/history/publishedWeeks.tsx`: one 28px cell per week since the first brief, 3px
apart. A published week is its condition's fill with its own pattern (plain Sunny, ruled
Stormy, hatched Cloudy, cross-hatched Freezing); a week with no brief is an empty cell with a
dashed strong border. The caption counts the empty weeks and states no reason. Where a brief and
its month-end name different conditions, a caveat note states both facts and no cause. In the list
of runs under it, and under the week links at the foot of each `/brief/<week>` page, each stretch
of weeks with no brief is one muted line with no link and no tag ("No brief was published for the
weeks of Oct 12 and Oct 19, 2026."), followed by the reason where one is recorded
(`UNPUBLISHED_WEEKS` in `lib/report/brief/publishedBriefs.ts`). The weeks are never added to the archive.

### Brief covers

`app/components/briefCoverArt.tsx`, `app/styles/forecast.css` (2026-12-22). Each published brief
opens on artwork drawn from its own record, above its card on one sky, and stands in the history
list by the same drawing. The hills are the week's 1-month to 10-year rates with the four briefs
before it stepping back behind, the contour lines are funding pressure, the sun or moon is risk
appetite, and snow, rain, cloud bars or rays are the condition. A figure the week did not store is
left out, never guessed. Colors are the condition's sky tokens. It does not move.

### The guidance block

`app/components/DecisionHero.tsx`. No box: the document's opening, on the sky where the hero has
a margin (the homepage) and on an opening sky of its own height where it has none (the answer pages).
On the homepage's sky, in order: the week control and the brief's number ("No. 2026-W45"); the
condition word in the sky's ink with its glyph and gloss; the guidance as the `h1`; the two scores
(`SkyScores`) and the link to the areas. Under it: since when and the week's direction, with "Feels
like" run in as a caveat; "Before you act"; the five area rows; whose rules these are ("Rules for …
· change"); then the margin. An answer page keeps one column: the condition, the direction, the
guidance and a facts line with both scores and "Why". It names its
regime with `data-regime`, and the week's move is keyed on it.

### The source of a figure

`app/components/home/FigureSources.tsx`, on the homepage (2026-12-22). Point at a number and a small
paper card over it says what the figure is, its source as a link and its date, and the figure is
tinted while it shows. On a touch screen a tap does the same, except on a figure inside a link or a
button. Escape, a scroll or a press elsewhere closes it. "Every number's source", in the margin,
lists them all in a dialog for a keyboard and a screen reader. The figure is read from its own
sentence (`lib/report/home/figureSources.ts`), so a new number needs no markup. One that fits two facts or
none shows nothing: a wrong source is worse than none. Ink on paper, no color.

### Area rows

**On a phone** (under 640px) the rows are cards (2026-12-22, `area-cards.css`): one area fills the
screen on the condition's own sky, with its icon, its name in Bricolage at up to 56px, the action
at 24px, its line and "What to do" at the foot. A swipe brings the next, one at a time, with the
next card's edge showing. Over them a row of five icons, each a 44px link, shows every area's
standing at once: a red bar for a hold, a dashed one for close, a plain one for clear. This is the
one place the site scrolls sideways by design. It is the same list at every width, so print, a
screen reader and a page without script read the rows.

`app/components/home/AreaStrip.tsx`: five numbered rows set apart by space (2026-12-22), each a link
at least 44px tall whose ground tints on hover. Number, the area name in Bricolage Grotesque, the standing with its
line-state glyph (red and a pause glyph when on hold, ink and a play glyph when clear), and from
`lg` the action beside it. Numbered in the one order the areas are always given.

### Score figure and ladder

**On the sky** (`app/components/home/SkyScores.tsx`) a press on either score takes it apart under
the pair: the published rate, each thing done to it, and the score, arriving 420ms apart, once, and
all at once under reduced motion, and closes on the public series to check it against. The same
sum is printed under the score's ladder in "Why Freezing?".

`app/components/ui/scoreLadder.tsx`, two displays of one component.

- **Figure** (`figure`): the number in Bricolage Grotesque 800, the label with "(higher is worse)" or
  "(higher is better)", one sentence of standing led by its glyph, and a 2px ink rule with the
  pause range as a red bar, a 3px red pause tick, 2px ink ticks, an 18px ink reading ring, and
  "pause 76" / "restart 66" named in place in 12px. The two names read away from each other.
- **Working ladder** (default): a 0–100 track with ticks for the change, pause and restart
  lines, a dot for the reading, the month range, and a scrub. Labels never overlap; the track
  is `aria-hidden` and the sentence beside it carries the meaning.

Every ladder puts its pause range on the left and its restart range on the right; funding
pressure, which is worse higher, is drawn high to low.

### Conditions map

A quadrant plane with a monthly trail, washed in the four fills at a fifth to a third of their
strength. Funding pressure rises downward, so up and right are both the easier side: Sunny top
right, Freezing bottom left. The same orientation on `/`, `/history`, `/signals` and `/research/advice-vs-market`.

**The weather map** (`app/components/home/WeatherMap.tsx`, `app/styles/forecast.css`, 2026-12-22)
is this drawing at the size of the page on `/`, open, in a section of its own. Each corner is its
condition's sky with that sky's inks, whole under the point and stepped back elsewhere. The year's
month-ends run to this week as one line. An area's pause lines are the crossed red, solid, and its
restart lines the ink, dashed, each named where it sits. The point is a 44px handle, and only the
handle holds the page still under a finger. Two sliders are the same two numbers for a keyboard and
a screen reader. A moved point reads "If the scores were here", and this week's place stays drawn. At rest it
prints no score and no area's standing, which the sky and the brief's rows already say.

**Easier is up and right.** The two scores point opposite ways and the published record prints
both as they are. Every drawing aligns instead: a plot, ladder, corridor or band puts the easier
side up or to the right. Time-series line charts keep the natural axis and say
"(higher is worse)".

### Report intros

`app/components/report-shell/CommandCenterNavBlock.tsx`: the page title leads, then a line of
facts with the condition word in its ink and the date, then the summary and the trust strip.
No kicker above the title. The block is the page's opening sky (2026-12-22); it carried a
quarter-strength wash before that.

### Caveat and line bands

- **Caveat band:** ink on a `--bg-nested-light` tint under a 2px ink top rule, no side
  hairlines (2026-12-08), 2px radius, an outlined diamond on its first line.
- **Line band:** the crossed red's tint, a red hairline with a 2px red top rule, red text. On the
  homepage the same sentence is a note under the sky: its glyph and red text, no band. The
  week's exception, above the guidance.

Both are leaves, never containers.

### Icons

whether.work draws its own (`packages/ui/src/icons.tsx`, 2026-12-22), and one rule makes them a
set: a line, with the one part that matters filled. The sun's disc, the bolt under the cloud, the
person already hired beside the plus, the sand that has run through. The filled part keeps an icon
readable at 16px, where an outline alone turns grey. One 24-unit grid, round ends, a 1.8 stroke and
the ink of the words beside it. Arrows, chevrons, the tick and the cross are lines alone, because
they point and picture nothing. A new icon is drawn there by the same rule. No icon package is
installed.

### The bee (mascot)

One mascot, a honeybee, in four poses read from the week's label: out foraging far from the
hive (Sunny), working a flower close to it (Cloudy), guarding the hive's entrance (Stormy), and
in the winter cluster on the comb (Freezing). Honey is runway. It is drawn once, in
`lib/image/beeMascot.tsx`, as plain SVG on the condition's day sky (`OG_SKY.light`), so the same
picture serves the site, the weekly social card and the Monday email's header (a PNG in
`public/mascot/`, drawn by `bun run assets:mascot`).

It appears where a reader has nothing else to look at: the 404, an empty search, an empty preset
list, the email header and the weekly card. It stays off the brief, the record and the answer
pages, where a reading is the point, and it never stands in for the condition word. Where the
week cannot be read, the page draws no bee rather than a guessed pose.

### Motion

Motion is functional and short: `120ms` for a press (`--transition-press`), `150–200ms` for
control state changes (`--transition-fast`, `--transition-base`, `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`),
and none under `prefers-reduced-motion` or `data-screenshot="true"`. Overlays (dialogs, native
top-layer popovers, term definitions, and tooltips) enter with ease-out (`150–200ms`) and exit
quicker with ease-in (`100–120ms`, `--ease-in: cubic-bezier(0.4, 0, 1, 1)`), using `@starting-style`,
`overlay`, `display`, and separate `transition-behavior: allow-discrete`. Disclosures unfurl with a
160ms compositor-only opacity and translate reveal. Pages cross-fade (100ms out, 220ms in) with the
title in place. Between two pages of the site the sky is carried (`skyCarry.tsx`, 2026-12-22): its
colour glides to the next page's place and height in 380ms while the words on it swap at their own
size. The old page is held for up to 600ms while the next one arrives, so the grey placeholder shows
only on a slow one. Under reduced motion the page simply changes. A pressed score's steps arrive one after another in under two seconds. The sky cross-fades to another condition in 300ms (its colours are
registered with `@property`, so they interpolate): a week picked in the stepper, or a month read
off the record band. Nothing animates on scroll, and nothing loops except a GPU-composited loading
shimmer (`transform` only) and the homepage's living sky, both still under reduced motion. The bee plays once on arrival and settles inside four seconds (wings, a bob, its weather;
`app/styles/mascot.css`), still under reduced motion, print and screenshot mode.

**The week's move** is the one authored exception: on a week the conditions changed or an area
changed standing, the guidance block replays it once on arrival. The reading travels from the
earlier scores to this week's (760ms, `cubic-bezier(0.65, 0, 0.35, 1)`), the condition word
turns as the reading crosses the change line, and each moved area ticks from its earlier
standing in row order. CSS keyed on `data-week-move` (`app/styles/week-move.css`), transform
and opacity only, under two seconds, still under reduced motion, print and screenshot mode
(`tests/lib/report/home/weekMove.test.tsx`). A week nothing moved has no motion, which is most weeks.

## Do's and Don'ts

### Do:

- **Do** name a condition with `data-regime` and read `--regime-accent` or `--regime-ink`;
  never type a condition hex at the call site.
- **Do** print a condition word through `ConditionWord` or `ConditionLabel`, never as a bare
  label in the surrounding ink.
- **Do** draw links, buttons and focus rings in the ink, with links underlined.
- **Do** set the guidance, condition word, area names, score figures, headings and wordmark in
  Bricolage Grotesque, and everything that explains in Source Sans 3.
- **Do** lift a sheet with `--elev-card` and a button with `--elev-control`, keep tiles flat,
  set a note inside a sheet as `.weather-inset`, and rule a table or a record with a 2px ink rule
  over hairline rows. On the homepage, separate with space.
- **Do** make every mark in the sky a reading, and say what it reads.
- **Do** read a sky from its tokens (`--regime-sky-*`) and give anything on it the sky's ink.
- **Do** give every condition a pattern as well as a fill wherever it fills an area, so the
  drawing survives greyscale and colour-vision deficiency.
- **Do** label each line and tick where it sits, and keep the easier side up or to the right.
- **Do** keep red for a crossed line, always with a glyph and a word.
- **Do** keep the record band's two records apart: fields are month-end readings scored today;
  marks are briefs as published.

### Don't:

- **Don't** put a card inside a card, or a shadow on anything nested in a lifted sheet.
- **Don't** hand-roll a bordered well (`rounded-lg border … bg-nested`) inside a sheet, or cap a
  sheet with a rule that does not mean a list, a condition or a caveat.
- **Don't** draw a zero-offset shadow or a glow on a box, a control or text. The light round the
  sky's sun is part of the drawing.
- **Don't** use a condition's colour for a control or a section label, or wash a page in it
  below its opening sky.
- **Don't** add a hue that is neither a condition nor a crossed line; a caveat is ink with a
  diamond.
- **Don't** add a legend where a label in place will do.
- **Don't** add a decorative mark the record did not draw.
- **Don't** set Chivo Mono for a figure that does not align with another.
- **Don't** set a word under 12px, set italics, or type capitals outside a badge.
- **Don't** hand-pick a z-index that can meet a global layer.

## Voice & Content

Copy is part of the design system and is governed by `docs/editorial-guardrails.md`: one name
per thing, sentence case, no superlatives, no fear. Headings name what the reader gets in the
reader's words. Numbers always carry their meaning: "90 of 100" never appears alone. The world's
name never appears in reader copy, and neither does the vocabulary the Covenant world borrowed
(covenant, certificate, compliance, attestation).
