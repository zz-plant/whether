# Type

Covers faces, capitals, tracking, one encoding per fact, and what the font files can draw: §XVIII and §XXII. Any other § number is in [the index](../ui-ux-standards.md).

## XVIII. Type register (capitals, faces, and one encoding per fact)

Added 2026-09-23 with DD-028 to DD-030 (`docs/design-debt-prioritized.md`).

- **Two voices** (since 2026-11-12, Forecast; `app/styles/fonts.css`). Bricolage Grotesque, a
  grotesque with optical sizes, is the display voice (`--font-display`): the guidance (`.text-display`), `h1`/`h2`, `.type-section`, the
  secondary titles, the condition word (`.type-stamp`) and a score set as a figure
  (`.type-figure`, §XV). Source Sans 3 (`--font-sans`) sets everything else: text, tables,
  controls and labels. The face separates the voices, and it reaches the page through those rules. Three call
  sites name the token themselves (`font-[family-name:var(--font-display)]`): the wordmark in the
  header and the footer, and the area names in `AreaStrip`. `.type-stamp` is the condition word
  and nothing else, in sentence case: beside the guidance, a report route's status word, the
  running head, a `Tag regime`. Besley (a Clarendon) and Archivo were the two voices from
  2026-11-10 to 2026-11-12 (Covenant). From 2026-10-05 to 2026-11-10 Archivo set every word and
  width separated the voices (a semi-condensed display, an expanded capitals stamp);
  `--font-stretch-display` and `--font-stretch-stamp` are 100% now, kept so the rules that read
  them needed no edit. NEVER: add another family, or set a width at a call site (`font-stretch`,
  `font-variation-settings`). Before 2026-10-05 a serif set the headings while the weekly call
  stayed in the sans, so the lesser lines spoke in the stronger voice; the display voice sets the
  guidance as well. Labels stay sentence case: the Forecast contract's tracked uppercase label
  was not adopted, because capitals are for stamps only (below).
- **Chivo Mono is the one monospace** (`--font-mono`), for the figures §XV assigns it and for
  the paste previews; it falls back to Source Sans 3 for arrows. Satori's cards draw the two
  voices from static instances of the site's own files (`scripts/generate-og-fonts.mjs`,
  `lib/image/ogFonts.ts`): Bricolage Grotesque 700 for the call and 800 for the condition word
  and the figures, at optical size 48, and Source Sans 3 400 and 600 for the text. They drew
  Archivo, in semi-condensed, normal and expanded instances, until 2026-11-12. Re-measure `lib/image/textFit.ts` when a
  face changes.
- **Capitals are for stamps.** A stamp is a short, fixed status mark that is not read as a sentence:
  `.type-badge`, timeline badges, the historical banner, a `<kbd>`. The condition word is not
  one: it was expanded capitals until 2026-11-10 and is a name in sentence case now. Every other
  label — section eyebrows, field names, table headers,
  `<dt>`s — is sentence case through `.type-eyebrow`. A page where every label shouts has no way
  left to mark the one that should.
- **Tracking goes with the capitals.** `0.08em`–`0.2em` is spacing for caps; on lowercase it reads
  as a typo. A sentence-case label carries at most `0.02em`.
- **Nothing clickable is capitalised or tracked.** A link or button reads as the sentence it
  completes. `tests/repoRules/typeRegister.test.tsx` holds this for `<a>` and `<Link>`.
- **Hand-rolled labels use the class.** `text-xs uppercase tracking-wide text-slate-500` beside a
  `<dt>` is `.type-eyebrow` spelled out at a different size; spelling it out is how a case change
  made once in the stylesheet misses nine call sites.
- **Monospace is for figures that must align** — columns of numbers, a code sample. A control
  label ("Workstream:") in the mono face is decoration borrowing the register of data.
- **Colour marks state, not labels.** The regime ink marks the condition word (§XVI); the crossed
  red and the clear ink mark lines and states. Three labels in three hues say "these three are different
  kinds of thing" when they are three rows of one list.
- **Draw each encoding once.** A fact already carried by position and a key does not also need a
  box, a hue and a case. When a block has a border *and* a coloured heading *and* capitals, pick
  one.
- **Print each fact once per page** (2026-10-09, `docs/decisions/feature-log/01-product-surfaces.md` §1.1.63). A fact
  restated in another element at the same level of detail is clutter: a sentence over the control
  that shows the same selection, a banner over the section that says it, a score in five places.
  Keep the richer form (a chart or bar over a sentence, a control over a sentence describing its
  state) and, when the removed copy was a visual's only text, an sr-only version. A summary over
  its detail stays. Check both widths first: two elements are duplicates only where both show.
- **Labels on a chart are laid out for the width they are drawn at.** The server cannot measure
  a track, so compute the layout for each width the component is actually drawn at and let a
  container query choose (`ScoreLadder`); computing for the narrowest width and applying it
  everywhere stacks labels that had room to spare.

## XXII. What the font files draw (type as material)

Added 2026-10-07 with DD-060 (`docs/design-debt-prioritized.md`). The habit is a type designer's
and font engineer's: Wei Huang (Work Sans, Fragment Mono) and the foundries that circle works
with. A page can only set what the font file contains, so read the file, not the font's name.
The shipped files are `public/fonts/*.woff2`: Source Sans 3 and Bricolage Grotesque since
2026-11-12, and Chivo Mono. (Archivo and Besley were removed that day, and the share cards' static
instances in `public/fonts/og` were rebuilt from the new two.) Before relying on a glyph or a feature, list the
file's characters and features with fontTools, the same Python `scripts/generate-og-fonts.mjs`
needs (swap the glob for `bricolage-grotesque-variable` or `chivo-mono-variable` to read another
face):

```
python3 -c "import glob; from fontTools.ttLib import TTFont; f=TTFont(glob.glob('public/fonts/source-sans-3-variable.*.woff2')[0]); print(''.join(sorted(chr(c) for c in f.getBestCmap() if c > 0xFF))); print(sorted({r.FeatureTag for r in f['GSUB'].table.FeatureList.FeatureRecord}))"
```

- **A character the face does not draw is set in another typeface.** Each missing character falls
  back, glyph by glyph, to whatever the reader's OS has: a different weight, size and baseline on
  every platform.
  - **What the files draw.** Since 2026-10-07 (DD-060) the files are subset to the site's text,
    and `app/styles/fonts.css` records the build. Source Sans 3 draws → ← ↑ ↓ ↔ ↕ ≤ ≥ ≈ ≠ Δ ‰ −.
    Chivo Mono draws the same less the arrows, and `--font-mono` falls back to Source Sans 3 for
    those. Bricolage Grotesque draws → ← ↑ ↓ but no ↔ ↕ or Δ, so its `unicode-range` is exactly
    what its file covers and `--font-display` lists Source Sans 3 behind it for the rest.
  - **What they don't draw.** ▾ ✓ ✕ ⌘, or any other symbol. In chrome, draw the mark with the
    icon set (`app/components/uiIcons.tsx`). The disclosure chevron is a masked SVG
    (`app/styles/controls.css`), never a triangle glyph. `tests/repoRules/craftDetails.test.ts` rejects
    ▾ ▸ ↗ ✓ ✔ ✕ ✗ under `app/`.
  - **When the copy needs a new symbol, fix the file, not the copy.** Add the codepoint to the
    subset command and the `unicode-range` in `fonts.css`, and ship the file under its new hashed
    name. `tests/app/styles/fontAssets.test.ts` checks that the text face and Chivo Mono draw the symbols
    the copy uses, that the stylesheet routes them there, that the two preloads are the Source Sans
    3 and Bricolage Grotesque files, and that each file is named by its SHA-256, since
    `public/sw.js` never refetches a `/fonts/` URL. Then run `scripts/generate-og-fonts.mjs` so
    the share cards draw it too. In copy, a word still beats a symbol where it reads as well
    ("at or below").
- **No style the files don't ship.** All three faces are upright only, so `italic` makes the browser
  slant the roman: a faux oblique that reads as a rendering fault. Mark a quotation with quotation
  marks, and a prompt with the muted ink. The one exception is the chat preview's `<em>`
  (`app/share/chatPreview.tsx`), which shows how a chat client renders `_text_`. The test rejects
  the `italic` utility and `font-style: italic` elsewhere.
- **No feature the files lack.** Source Sans 3 keeps `pnum`, `frac`, `liga`, `case` and `zero`,
  and has no `tnum` because its default figures are already tabular (`tabular-nums` changes
  nothing there; `pnum` is what would). Chivo Mono keeps `tnum`, `pnum`, `frac`, `liga` and
  `zero`. Bricolage Grotesque keeps `tnum`, `pnum`, `frac` and `case`, with proportional figures
  by default and no `liga` or `zero`; its axes are weight, 500 to 800, and optical size, 12 to 96,
  which the browser sets from the font size, so a heading takes the text cut and a score figure
  the display cut. `case` is on for `.type-badge`, where it lifts the hyphen to sit between capitals;
  `.type-stamp` carried it while the condition word was capitals (until 2026-11-10). The files
  have no small capitals or old-style figures, so
  `font-variant-caps: small-caps` would synthesize scaled capitals, lighter than the real ones
  beside them. Capitals stay full size and tracked (§XVIII).
- **The figure register absorbs the sign.** In Source Sans 3 `+` and `−` take the 497-unit figure
  width but the hyphen is 311, so a figure signed with a hyphen-minus doesn't line up down a
  column; in Bricolage the figures themselves are proportional until `tabular-nums`. In
  Chivo Mono, `-`, `+` and `−` share the 600-unit advance. That is one more reason a column of
  signed figures is mono (§XV).
- **A first visit draws a stand-in sized to the shipped face, not system-ui.** Measured 2026-10-07
  on `/` with the font requests held back in Playwright: with system-ui as the stand-in, the swap
  reflowed the decision chips at 430px, 0.108 by the layout-shift formula over element rects, and
  a metric-matched Arial took it to 0.0001. Since 2026-11-12 `"Source Sans 3 Fallback"` in
  `fonts.css` is Arial or Liberation Sans at `size-adjust: 94.19%`, with Arial Bold faces at
  89.87% (600) and 92.54% (700–900), each scaled so its average advance matches Source Sans 3's on
  the letter-frequency string next/font uses, and each override the face's own hhea metric over
  that scale. A synthetic bold does not widen the glyphs, so every weight a page sets needs a real
  face here. A `ch` width is measured on "0", which no override matches. Re-measure when a face or
  `--font-sans` changes.
- **The display face has stand-ins of its own:** `"Bricolage Grotesque Fallback"`, second in
  `--font-display`. Arial Bold, the nearer shape for a grotesque (Besley's was Georgia), at
  `size-adjust: 100.65%` for 500 to 700 (optical size 32) and `101.88%` for 800 to 900 (optical
  size 48), locking layout shift across the hero call and 92px score figures to `0.0001`.
  `fonts.css` records the measurement.
