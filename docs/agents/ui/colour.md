# Colour

Covers the palette and its tokens, condition and line-state colour, the homepage's sky, and both themes: §XVI. Any other § number is in [the index](../ui-ux-standards.md).

## XVI. Colour that means something (the regime accent)

Scope: every surface that tints, rules, or labels itself by the week's regime, and every colour on
the site, since 2026-10-09.

The palette's rule is Synoptic's, from 2026-10-09 (`docs/design/palette-directions.md`, applied in
`docs/decisions/feature-log/01-product-surfaces.md` §1.1.69): colour carries two things and nothing else, the four
conditions and where a line stands. Everything else is ink. Its values are Forecast's since
2026-11-12 (`.impeccable/surfaces/app-page-tsx.md`, DESIGN.md); Covenant's from 2026-11-10
(`docs/design/rebuild-covenant.md`) were a green-grey paper with sienna and periwinkle conditions. Light is the site's identity and dark the second
theme; with no stored choice a page follows the device setting, and a stored choice wins (the
bootstrap script in `app/layout.tsx`, `app/components/themeToggleButton.tsx`).

| Role | Token | Dark | Light |
| --- | --- | --- | --- |
| Ground (night ground / paper) | `--bg-body` | `#10141c` | `#f6f8fb` |
| Panel | `--bg-panel` | `#161b26` | `#f8fafc` |
| Ink, and the action colour (§XXVII) | `--app-text`, `--accent-action` | `#e8ecf4` | `#0f1419` |
| Secondary ink | `--app-text-secondary` | `#b8c2d4` | `#2a3442` |
| Muted ink | `--app-text-muted` | `#9aa8c0` | `#4a5568` |
| A line crossed or close (front red) | `--line-crossed-ink` / `--line-crossed` | `#f0666a` / `#e5484d` | `#b81f27` / `#c4242b` |
| A line clear | `--line-clear-ink` | the ink | the ink |
| Sunny (gold) | `--color-condition-sunny` / `-ink` | `#e8a81c` / `#f0c95a` | `#e8a81c` / `#765600` |
| Cloudy (overcast) | `--color-condition-cloudy` / `-ink` | `#6a8aaa` / `#a9bdd1` | `#6a8aaa` / `#46607a` |
| Stormy (slate) | `--color-condition-stormy` / `-ink` | `#465290` / `#aab4ec` | `#465290` / `#3d4880` |
| Freezing (ice) | `--color-condition-freezing` / `-ink` | `#9fd0f2` / `#a3d6fa` | `#9fd0f2` / `#1a5e94` |

- MUST: draw a condition from the condition tokens and a line state from the line-state tokens,
  never one from the other. Since 2026-11-12 the fills follow the weather each word names (gold
  sun, overcast grey-blue, storm slate, pale ice) rather than the two axes; Stormy is the one
  dense fill (`isLightField`, `lib/report/history/recordBandCodec.ts`). The closest pair under simulated
  protan, deutan and tritan vision is Cloudy and Stormy, 16.5 apart in OKLab, which is why every
  condition also carries a glyph (§XXIV) and, where it fills an area, a pattern (§XXX). Covenant's
  fills encoded the axes (warm for risk on, light for cheap money). A cleared
  line printed in Sunny's green and a crossed one in Cloudy's amber until 2026-10-09; on the light
  theme those two would have been one brown. `tests/app/styles/regimeColourContract.test.tsx` holds the badge
  to the line-state utilities and the data-regime map to the condition inks.
- MUST: name the role, not the hue, in new code: `text-line-crossed-fg`, `border-line-clear-border`,
  `bg-condition-sunny`, `text-condition-freezing-ink`, the `--accent-*` and text tokens. The stock
  ramps components already name are folded onto the roles in `tokens.css` (emerald is the clear
  ink, amber and rose the front red, with amber at half strength as a fill, sky and cyan the
  action ink); they are kept so 630 class names did not move, not as a vocabulary.
- MUST: take the regime's colour from the two tokens, never from a hue picked at the call site.
  `--regime-accent` is the condition's fill, the one hex the regime plane and the band draw in
  (`REGIME_HEX_COLORS`, the same in both themes), for tints, rules and washes through `color-mix`.
  `--regime-ink` is the condition as text: the light ink on the dark ground, the dark one that
  clears 4.5:1 on the light ground. Both resolve from a `data-regime` attribute (`tokens.css`), which the page
  shells and `DecisionHero` carry via `regimeDataAttribute` (`lib/regimeAccent.ts`). Every
  `ReportShell` caller passes `regime` from its report data — `regimeAccentStyle` was written for
  the section eyebrows and rules to read the week, and until 2026-09-15 no report page fed it, so
  every shell rendered slate under a call its own intro line named. `/history/compare` is the one
  deliberate exception: two weeks on one page, and keying it to either would mislead.
- SHOULD: keep the regime ink for the condition word: beside the guidance, a report intro's status
  word, the running head, a `Tag regime` in a list. Chrome takes the ink since 2026-11-10:
  `.type-eyebrow-section` on the label of a reading (`SignalReadingPanel`) drew in the regime ink
  until then and is the secondary ink now, and the section tabs and section chips mark the
  current item in `--app-text`, not the week's fill. The
  `ReportSection` eyebrow and its gradient rule, which carried it on every section, are gone
  (2026-10-09, §XXV). A card's own label inside a section is neutral (`.type-eyebrow` alone);
  `/signals` carried sky card eyebrows beside a rose section eyebrow, two accents for one
  hierarchy.
- MUST: keep the action colour the ink, in every week. Links, buttons and focus rings draw in
  `--accent-action`, which no `data-regime` rule may repoint. From 2026-10-14 to 2026-11-10 a
  shell that knew its regime drew them in the week's ink (`--accent-action: var(--regime-ink)`),
  so "Cloudy" and "click" shared one colour across the first screen and the controls changed with
  the weather. There is no hue that means "click" either: sky meant that until 2026-10-09, forced
  Stormy off blue, and under a Stormy call made the regime and the controls one colour. A
  condition's colour names the condition and nothing else; form tells a control from a display
  (§XXVII). Links keep their underline; the primary button is the action colour as a fill with
  the ground as its label (`--cta-fill`, `--cta-ink`). `tests/app/styles/regimeColourContract.test.tsx`
  holds both.
- MUST: keep a focus ring visible in both themes. It is the ink, 15.4:1 on the dark ground and
  14.6:1 on the light one, with the soft halo (`--focus-halo`) behind it.
- MUST: tell data series apart by ink and dash, not by a hue, when they are neither a condition
  nor a line state. The rates chart on `/signals` draws its four terms as muted dotted, muted
  solid, ink dashed and ink solid, and its key draws the same lines.
- MUST: paint the page atmosphere from `--regime-atmosphere`, via `.weather-regime-ground`, on
  both shells. The brief's container and the report backdrop each held a regime → tint table of
  their own — the report one had Sunny in teal and never faded, so the ground under every card on
  every report route was lifted to a grey and the depth ladder lost half its separation. The four
  washes are transparent since 2026-11-10. Colour commits at page scale in two places: the record
  band (§XXX) and, since 2026-11-12, the homepage's sky (below). The token and the class stay, so
  a shell still paints nothing of its own.
- MUST: draw the homepage's sky from its tokens: `--regime-sky-top` and `--regime-sky` for the
  gradient, `--regime-sky-ink` and `--regime-sky-muted` for text on it, one set per condition and
  theme in `app/styles/tokens.css` (DESIGN.md "The sky" lists them). Each ink clears 4.5:1 at both
  ends of its gradient, and on the light theme Stormy's is the one dark sky
  (`tests/app/components/home/forecastVisualWorld.test.tsx`). Text on the sky takes the sky's inks through the
  overrides on `.weather-hero-sky`, the condition word and its glyph included, and no paper sits on
  it. A custom property resolves where it is declared, so an element on the sky
  that carries its own `data-regime` re-declares `--regime-ink` from the map: the glyph did, and
  drew Stormy's dark ink on the light theme's Stormy sky until `forecast.css` gave it the sky's.
  `DecisionHero` draws the full sky only where it has a margin (the homepage), edge to edge and the
  height of the window (2026-12-22). Its living layer (`app/components/home/livingSky.tsx`) draws
  the two scores, so a new mark needs a reading behind it. It loads on idle, stops off screen, gives
  up pixels and then motion on a slow device, holds still under reduced motion and for a data saver,
  and has a pause button, because it moves for more than five seconds (WCAG 2.2.2). Since
  2026-12-22 every page that reads the week opens on the same sky, through one rule in
  `forecast.css`: `.weather-report-banner`, `.weather-page-sky`, and the guidance block without a
  margin. An opening is a leaf: never put a sheet of paper in it. The sky's colours are
  registered with `@property` (`tokens.css`), so a change of condition cross-fades in 300ms
  (`forecast.css`), still under reduced motion.
- MUST: print the report intro's status word (`CommandCenterNavBlock`) in `--regime-ink`, and give
  the intro card no other hue. From 2026-09-16 to 2026-10-09 the card also carried the hero's wash,
  border tint and 3px top rule (`.weather-page-intro`, now deleted): a second and third drawing of
  the fact the word states (§XXV). The brief's hero kept its rule until 2026-11-10; it has no box
  now, and the record band above it carries the week's colour.
- NEVER: print text in `--regime-accent`. On the light ground Sunny's fill is 1.9:1 and Stormy's
  2.3:1; the section eyebrows did this until 2026-09-15.
- MUST: key a surface's colour to the regime the copy on it states, from the same source. The
  hero used to be fixed teal — the stripe's colour for Sunny — under every call, and the page
  atmosphere was keyed to the last month-end in the regime history while the hero stated the
  week, so a Freezing call sat on a Sunny wash. `PageContent` mounts the Shell now so the two
  cannot disagree.
- MUST: draw the four regimes in the four canonical hues everywhere they are drawn, and let a
  legend list only what is on the surface. The brief's posture stripe folded Freezing and Stormy
  into one rose and labelled it "Stormy" under two years of Freezing months.
- NEVER: a literal ink or fill in a stylesheet under `app/styles/` (`color: white`,
  `rgb(226 232 240)`, `background: rgba(34, 34, 34, 0.55)`). Those rules are unlayered, outrank
  any utility, and read the same on both themes; every one found on 2026-09-15 was a blank
  heading, an invisible tag, or a dark slab on the light theme — the legal pages rendered their
  sections as grey blocks. Use the text roles (`--app-text`, `--app-text-secondary`,
  `--app-text-muted`), the surface ladder (`--bg-*`), or a semantic token. Print rules are the
  exception: they commit to paper.
- MUST: delete a stylesheet rule when its last consumer goes. A rule nothing renders still ships
  and still carries whatever colour it was written in; the 2026-09-15 sweep removed 52 dead
  classes (the `home-band` system, the cadence checklist, the hub hero and stat tiles, the lever
  and trust cards), most of them dark-only, and the depth ladder had been naming five of them.
- MUST: review a visual change in both themes. `bun run ui:iterate -- --theme light` captures
  the light set beside the dark one; until 2026-09-15 the harness could not, and the light theme
  carried a hard-edged artwork rectangle, invisible tags, and a grey slab behind `/pricing` that
  no capture had shown. Since 2026-11-10 light is the site's identity, so the light captures are
  the primary set; the harness's default run is still dark.
