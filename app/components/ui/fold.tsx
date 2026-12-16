import { clsx } from "clsx";
import type { ComponentProps, ReactNode } from "react";

/* The site's one fold: a native `<details>`/`<summary>` (ui-ux-standards §XII).
   Native on purpose: it works before hydration, costs no client bundle and keeps
   its content server-rendered, so this file has no "use client" and a server
   page can render it directly. `UrlDetails` (./urlDetails) is the same fold
   with its open state carried in the query string.

   `chevron` opts into the disclosure contract in app/styles/controls.css (44px
   target, focus ring, list-style reset, rotating chevron): "details" (the
   default) puts `weather-auto-chevron` on the details, "summary" puts
   `data-chevron` on the summary, and "none" leaves both off, for a fold that
   draws its own affordance or none.

   `tone` names the summary styles the folds repeat; `summaryClassName` is
   appended after it, or stands alone without a tone:
   - section: a fold that ends a section, in the action ink (the /about essays,
     the arithmetic on /trust, the runway fold on the brief).
   - inline: a quiet "see every …" fold under a figure.
   - label: a small bold label; the fold picks its ink in `summaryClassName`
     (`text-slate-200`, `-300` or `-400`), by how far down the panel it sits.

   `open` is the native attribute, passed through: a fold that opens on load
   passes `open` (or `open={condition || undefined}`), and the reader owns it
   after that. `ref` (React 19: a plain prop), `id`, `data-*` and `aria-*` land
   on the details element. */

type FoldTone = "section" | "inline" | "label";

type FoldChevron = "details" | "summary" | "none";

const SUMMARY_TONE_CLASS: Record<FoldTone, string> = {
  section:
    "flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-sky-200 hover:text-slate-100",
  inline: "cursor-pointer select-none font-medium text-slate-300 hover:text-slate-100",
  label: "text-xs font-semibold",
};

type FoldProps = Omit<ComponentProps<"details">, "children" | "className"> & {
  /** What is behind the fold, said in the summary (§XII: name the content, not the gesture). */
  summary: ReactNode;
  children?: ReactNode;
  /** Classes on the details element, after `weather-auto-chevron` when `chevron` is "details". */
  className?: string;
  /** Classes on the summary, after the tone's when a tone is named. */
  summaryClassName?: string;
  tone?: FoldTone;
  /** How the fold opts into the disclosure contract. Default "details". */
  chevron?: FoldChevron;
};

function foldSummaryClassName(tone: FoldTone | undefined, summaryClassName?: string) {
  return clsx(tone ? SUMMARY_TONE_CLASS[tone] : undefined, summaryClassName) || undefined;
}

const FOLD_OWN_PROPS = new Set(["summary", "children", "className", "summaryClassName", "tone", "chevron"]);

export function Fold(props: FoldProps) {
  const { summary, children, className, summaryClassName, tone, chevron = "details" } = props;
  const detailsClassName = clsx(chevron === "details" && "weather-auto-chevron", className) || undefined;
  /* The details' attributes keep the order the caller wrote them in, with the
     class where the caller put `className` (first when it passed none): the
     server HTML is what screenshots and tests diff, and a fold should render
     the markup its hand-written `<details>` did. */
  const detailsProps: Record<string, unknown> = {};
  if (!("className" in props)) detailsProps.className = detailsClassName;
  for (const [name, value] of Object.entries(props)) {
    if (name === "className") detailsProps.className = detailsClassName;
    else if (!FOLD_OWN_PROPS.has(name)) detailsProps[name] = value;
  }
  return (
    <details {...detailsProps}>
      <summary
        className={foldSummaryClassName(tone, summaryClassName)}
        data-chevron={chevron === "summary" || undefined}
      >
        {summary}
      </summary>
      {children}
    </details>
  );
}
