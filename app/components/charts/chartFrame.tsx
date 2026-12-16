import type { SVGProps } from "react";

type FrameAccessibility =
  /**
   * One sentence that names what the drawing shows, its domain and its latest reading. Left
   * out (or `undefined`), the drawing's words are page text beside it (a caption, a table),
   * so it is hidden.
   */
  | { label?: string; title?: never; desc?: never; labelId?: never }
  /** A title and an optional longer description, drawn as `<title>`/`<desc>` and named by id. */
  | { label?: never; title: string; desc?: string; labelId: string };

type ChartFrameProps = Omit<SVGProps<SVGSVGElement>, "aria-label" | "aria-labelledby" | "aria-hidden"> &
  FrameAccessibility & { viewBox: string };

/**
 * The `<svg>` a data chart draws in, with its text alternative decided once.
 *
 * A chart is one of two things to assistive tech. Either it carries its own name (an
 * `aria-label`, or a `<title>` and `<desc>` drawn first and named by `aria-labelledby`),
 * or its words are on the page beside it, in a caption, a sentence or a screen-reader
 * table, and the drawing is hidden. A chart that is neither is not allowed: the props take
 * a `label`, a `title` (with `labelId`), or nothing, and nothing hides it.
 *
 * Everything else (`viewBox`, `className`, `preserveAspectRatio`, size, data attributes)
 * passes through to the `<svg>` unchanged.
 */
export function ChartFrame({ label, title, desc, labelId, children, ...svg }: ChartFrameProps) {
  if (title !== undefined && labelId !== undefined) {
    const descId = desc !== undefined ? `${labelId}-desc` : null;
    return (
      <svg {...svg} aria-labelledby={descId ? `${labelId}-title ${descId}` : `${labelId}-title`}>
        <title id={`${labelId}-title`}>{title}</title>
        {descId ? <desc id={descId}>{desc}</desc> : null}
        {children}
      </svg>
    );
  }
  if (label !== undefined) {
    return (
      <svg {...svg} aria-label={label}>
        {children}
      </svg>
    );
  }
  return (
    <svg {...svg} aria-hidden="true">
      {children}
    </svg>
  );
}
