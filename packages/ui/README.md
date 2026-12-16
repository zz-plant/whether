# @whether/ui

The controls whether.work shares that know nothing about rates, scores or
briefs: a fold, a copy-to-clipboard hook, the native share sheet, a segmented
picker, a tooltip, a dialog, a slide-in panel, a data table, a button and the
close key. whether.work imports every one of them from here (through short
re-exports under `app/components/ui/`), so the package is never a copy that
drifts.

It is private and unpublished for now. Other sites can take it once they are
ready; nothing outside this repo uses it yet.

## Pieces

| Import | What it is |
| --- | --- |
| `@whether/ui/fold` | `Fold`, a `<details>` with one summary style and an opt-in chevron. Server-safe. |
| `@whether/ui/clipboard` | `useClipboard` (copy with copied/failed states and an `onCopied` callback), `writeClipboard`, `isClipboardAvailable`. Plain text, text with HTML, or any `ClipboardItem` data. |
| `@whether/ui/nativeShare` | `shareNatively` (tells a dismissed sheet from a refusal), `canShareNatively`, `canShareImageFiles`. |
| `@whether/ui/segmentedControl` | `SegmentedControl` (radio group, optional press-again-to-clear) and `LabeledSegmentedControl`. |
| `@whether/ui/tooltip` | Base UI tooltip parts. |
| `@whether/ui/dialog` | Base UI dialog parts. |
| `@whether/ui/slidePanel` | `SlidePanel`, a dialog that slides in from a corner or up as a sheet. |
| `@whether/ui/dataTable` | `DataTable` and its head, body, row, header and cell parts (caption first, scopes set). |
| `@whether/ui/button` | `Button`, `buttonVariants`. |
| `@whether/ui/closeControl` | `CLOSE_CONTROL_CLASS`, the one 44px close key. |
| `@whether/ui/icons` | `CloseIcon`, `ICON_STROKE_WIDTH`. |
| `@whether/ui/cn` | `cn` (clsx + tailwind-merge). |

## Tokens

`src/tokens.css` lists every variable the pieces read: the slate and sky
ink, the semantic button/dialog colors, `--radius-md`, `--bg-panel`, the three
hairlines, the three stacking layers and `--text-fluid-nano`. Spacing is
Tailwind's own scale. whether.work declares all of them itself and does not
import the file; another host imports it after Tailwind and overrides what it
likes in its own `@theme`. `tests/uiPackageTokens.test.ts` fails when a piece
reads a variable missing from either list.

## Host classes

A few pieces carry a class whose rules live in the host's CSS (for whether,
`app/styles/`). A host must define them:

- `weather-focus-ring`: the focus outline on `:focus-visible`.
- `weather-auto-chevron`: on a `<details>`, draws the open/closed chevron after its summary.
- `weather-segment-track`, `weather-segment-option`, `weather-segment-lamp`, `weather-segment-scale`, `weather-segment-apart`: the segmented picker's track, keys, lit lamp, ordinal scale and the gap that splits a "clear" key off.
- `weather-slide-panel`: the slide-in animation, off under reduced motion.
- `type-eyebrow`: the small caps label over a table or panel.

## Peers

React 19, `@base-ui/react`, `class-variance-authority`, `clsx`,
`tailwind-merge`, `lucide-react`, and Tailwind v4 in the host.
