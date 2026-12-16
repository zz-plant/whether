import type { ReactNode } from "react";

type TickLine = {
  /** Where the line starts and ends across the axis: a gridline's x1–x2, a tick mark's y1–y2. */
  from: number;
  to: number;
  stroke: string;
  /** One dash for every tick, or one per tick ("none" on the baseline, dashed above it). */
  dash?: string | ((value: number) => string | undefined);
};

type AxisTicksProps = {
  /** `y` labels sit left of the plot, right-aligned; `x` labels sit under it, centred. */
  axis: "x" | "y";
  values: readonly number[];
  /** A value's position along the axis, in the drawing's units. */
  at: (value: number) => number;
  /** Defaults to the value itself. */
  label?: (value: number) => ReactNode;
  /** The label's other coordinate: its x on a `y` axis, its baseline y on an `x` axis. */
  labelAt: number;
  /** Added to a `y` label's position, to centre the text's cap height on its line. */
  labelOffset?: number;
  fontSize: number | string;
  fill?: string;
  /** A gridline across the plot (`y`) or a tick mark below it (`x`), drawn with each label. */
  line?: TickLine;
};

/**
 * An axis's numbered stops, drawn as SVG text in the drawing's own units, each with an
 * optional gridline or tick mark. The charts that drew these by hand all placed a `y`
 * label right-aligned left of the plot, nudged down by a few units to sit on its line,
 * and an `x` label centred under its stop; this is that layout, once.
 *
 * A chart whose labels must reflow at phone widths keeps them in HTML instead
 * (`PlotScaleLabels`, ui-ux-standards §XVII).
 */
export function AxisTicks({ axis, values, at, label = (value) => value, labelAt, labelOffset = 0, fontSize, fill = "var(--app-text-muted)", line }: AxisTicksProps) {
  return (
    <>
      {values.map((value) => {
        const position = at(value);
        const text =
          axis === "y" ? (
            <text key={line ? undefined : value} x={labelAt} y={position + labelOffset} textAnchor="end" fontSize={fontSize} fill={fill}>
              {label(value)}
            </text>
          ) : (
            <text key={line ? undefined : value} x={position} y={labelAt} textAnchor="middle" fontSize={fontSize} fill={fill}>
              {label(value)}
            </text>
          );
        if (!line) return text;
        const dash = typeof line.dash === "function" ? line.dash(value) : line.dash;
        return (
          <g key={value}>
            {axis === "y" ? (
              <line x1={line.from} x2={line.to} y1={position} y2={position} stroke={line.stroke} strokeDasharray={dash} />
            ) : (
              <line x1={position} x2={position} y1={line.from} y2={line.to} stroke={line.stroke} strokeDasharray={dash} />
            )}
            {text}
          </g>
        );
      })}
    </>
  );
}
