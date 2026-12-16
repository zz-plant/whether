import { scaleLinear } from "d3-scale";
import type { RegimeKey } from "../../../lib/types";

/** A plot's edges in the drawing's units. */
type PlotBox = { left: number; top: number; right: number; bottom: number };

/**
 * The conditions plane: risk appetite across, funding pressure down, both on their 0–100
 * scales and clamped to the frame, so a reading past either end sits on the edge rather
 * than outside the drawing. Funding pressure rises downward (2026-11-03), so up and right
 * are both the easier side and Sunny is the top-right corner, on every map that draws it.
 */
export function scorePlane({ left, top, size }: { left: number; top: number; size: number }) {
  const right = left + size;
  const bottom = top + size;
  const x = scaleLinear().domain([0, 100]).range([left, right]).clamp(true);
  const y = scaleLinear().domain([0, 100]).range([top, bottom]).clamp(true);
  return {
    left,
    top,
    right,
    bottom,
    xFor: (riskAppetite: number) => x(riskAppetite),
    yFor: (fundingPressure: number) => y(fundingPressure),
  };
}

/**
 * The four conditions' corners, cut where the two change lines cross the plot, each with
 * its wash: Freezing bottom left, Cloudy bottom right, Stormy top left, Sunny top right.
 * Always in that order, which is the order the maps draw them in.
 */
export function planeQuadrants({ left, top, right, bottom }: PlotBox, boundaryX: number, boundaryY: number) {
  return [
    { regime: "SCARCITY", x: left, y: boundaryY, width: boundaryX - left, height: bottom - boundaryY, fill: "var(--phase-scarcity)" },
    { regime: "DEFENSIVE", x: boundaryX, y: boundaryY, width: right - boundaryX, height: bottom - boundaryY, fill: "var(--phase-defensive)" },
    { regime: "VOLATILE", x: left, y: top, width: boundaryX - left, height: boundaryY - top, fill: "var(--phase-volatile)" },
    { regime: "EXPANSION", x: boundaryX, y: top, width: right - boundaryX, height: boundaryY - top, fill: "var(--phase-expansion)" },
  ] as const satisfies ReadonlyArray<{ regime: RegimeKey; x: number; y: number; width: number; height: number; fill: string }>;
}

/** The two change lines across the plane, heavier than its grid: the only lines that decide anything. */
export function PlaneChangeLines({ box: { left, top, right, bottom }, boundaryX, boundaryY }: { box: PlotBox; boundaryX: number; boundaryY: number }) {
  return (
    <>
      <line x1={boundaryX} y1={top} x2={boundaryX} y2={bottom} stroke="var(--phase-boundary)" strokeWidth="1.5" />
      <line x1={left} y1={boundaryY} x2={right} y2={boundaryY} stroke="var(--phase-boundary)" strokeWidth="1.5" />
    </>
  );
}
