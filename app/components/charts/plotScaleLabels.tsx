import type { ReactNode } from "react";

/**
 * A stretched plot's scale, as page text in the gutter left of it.
 *
 * A plot drawn with `preserveAspectRatio="none"` fills whatever box it gets and so cannot
 * carry text: a label inside it would stretch with the box. Its numbers are HTML instead,
 * each set at its value's height as a share of the plot (`top`, in percent from the top)
 * and right-aligned against the plot's left edge (ui-ux-standards §XVII). The parent is the
 * plot's positioned box; the gutter it sits in is the caller's padding.
 */
export function PlotScaleLabels({
  values,
  top,
  label = (value) => value,
  width = "w-7",
}: {
  values: readonly number[];
  /** A value's height on the plot, in percent from its top edge. */
  top: (value: number) => number;
  /** Defaults to the value itself. */
  label?: (value: number) => ReactNode;
  /** The gutter's width, as a Tailwind class: room for the longest label. */
  width?: "w-7" | "w-8" | "w-10";
}) {
  return (
    <div aria-hidden="true" className={`absolute inset-y-0 right-full mr-1.5 ${width} text-right text-fluid-nano tabular-nums leading-none text-slate-400`}>
      {values.map((value) => (
        <span key={value} className="absolute right-0 -translate-y-1/2" style={{ top: `${top(value)}%` }}>
          {label(value)}
        </span>
      ))}
    </div>
  );
}
