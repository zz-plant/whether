import type { SVGProps } from "react";

type HRuleProps = Omit<SVGProps<SVGLineElement>, "x1" | "x2" | "y1" | "y2"> & {
  /** The rule's height, in the drawing's units. */
  y: number;
  /** Its ends across the plot; it starts at the frame's left edge unless told otherwise. */
  x1?: number | string;
  x2: number | string;
};

/**
 * A level drawn across a plot: a scale's ends, its zero, the line where conditions change.
 * Stroke, opacity, dash and `vectorEffect` pass through, so each chart keeps the weight it
 * gives its own rules; what this fixes is that both ends sit at one `y`.
 */
export function HRule({ y, x1 = "0", x2, ...line }: HRuleProps) {
  return <line x1={x1} x2={x2} y1={y} y2={y} {...line} />;
}

type ThresholdBandProps = Omit<SVGProps<SVGRectElement>, "y" | "height"> & {
  /** The band's two edges, in the drawing's units; either order. */
  from: number;
  to: number;
  width: number | string;
};

/**
 * The stretch either side of a line that counts as close to it (the advance-warning band:
 * within a few points, the line state "close"), shaded in the crossed ink at a tint.
 */
export function ThresholdBand({ from, to, width, x = "0", fill = "var(--line-crossed)", fillOpacity = "0.2", ...rect }: ThresholdBandProps) {
  const top = Math.min(from, to);
  return <rect x={x} y={top} width={width} height={Math.max(from, to) - top} fill={fill} fillOpacity={fillOpacity} {...rect} />;
}
