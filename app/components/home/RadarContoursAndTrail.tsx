import type { ReactNode } from "react";

type RadarTrailPoint = {
  x: number;
  y: number;
  label?: string;
  month?: string;
  dated: boolean;
};

/**
 * Calibrated instrument contours for RegimeRadar: faint concentric distance rings
 * centered on the regime boundary crossroads plus 25/50/75 edge graduations.
 */
export function RadarContours({
  clipId,
  boundaryX,
  boundaryY,
  plotX,
  plotBottom,
  xFor,
  yFor,
}: {
  clipId: string;
  boundaryX: number;
  boundaryY: number;
  plotX: number;
  plotBottom: number;
  xFor: (riskAppetite: number) => number;
  yFor: (tightness: number) => number;
}) {
  return (
    <g clipPath={`url(#${clipId})`} data-radar-contours>
      {[
        { r: 16, opacity: 0.28 },
        { r: 32, opacity: 0.18 },
        { r: 48, opacity: 0.11 },
      ].map((ring) => (
        <circle
          key={ring.r}
          cx={boundaryX}
          cy={boundaryY}
          r={ring.r}
          fill="none"
          stroke="var(--phase-boundary)"
          strokeWidth="0.75"
          strokeDasharray="2 3"
          strokeOpacity={ring.opacity}
        />
      ))}
      {[25, 50, 75].map((tick) => (
        <g key={tick} stroke="var(--phase-boundary)" strokeWidth="0.75" strokeOpacity="0.42">
          <line x1={plotX} y1={yFor(tick)} x2={plotX + 3.5} y2={yFor(tick)} />
          <line x1={xFor(tick)} y1={plotBottom - 3.5} x2={xFor(tick)} y2={plotBottom} />
        </g>
      ))}
    </g>
  );
}

/**
 * Tapered momentum trail for RegimeRadar: older segments fainter and thinner,
 * newest segment crispest, so direction of travel reads before any number does.
 */
export function RadarMomentumTrail({
  trailPoints,
  currentX,
  currentY,
  hitRadii,
  onInspect,
  onClearInspect,
}: {
  trailPoints: readonly RadarTrailPoint[];
  currentX: number;
  currentY: number;
  hitRadii: readonly number[];
  onInspect: (index: number) => void;
  onClearInspect: (index: number) => void;
}): ReactNode {
  const pathPoints = [...trailPoints, { x: currentX, y: currentY }];
  return (
    <g data-radar-momentum-trail>
      <polyline
        points={pathPoints.map((point) => `${point.x},${point.y}`).join(" ")}
        fill="none"
        stroke="var(--app-text-muted)"
        strokeWidth="0.8"
        strokeLinejoin="round"
        strokeOpacity="0.22"
      />
      {pathPoints.slice(0, -1).map((from, index, all) => {
        const next = trailPoints[index + 1];
        const to = index === all.length - 1 || !next ? { x: currentX, y: currentY } : next;
        const share = (index + 1) / all.length;
        return (
          <line
            key={`seg-${index}`}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke={index === all.length - 1 ? "var(--app-text)" : "var(--app-text-muted)"}
            strokeWidth={0.9 + share * 0.9}
            strokeLinecap="round"
            strokeOpacity={0.22 + share * 0.6}
          />
        );
      })}
      {trailPoints.map((point, index) => (
        <g
          key={`${point.x}-${point.y}-${index}`}
          data-month={point.month}
          onPointerEnter={point.label ? () => onInspect(index) : undefined}
          onPointerLeave={point.label ? () => onClearInspect(index) : undefined}
        >
          {point.month ? (
            <circle cx={point.x} cy={point.y} r="5" fill="none" stroke="var(--app-text)" strokeWidth="1.2" className="hidden in-data-[month-active]:inline" />
          ) : null}
          <circle
            cx={point.x}
            cy={point.y}
            r="2.4"
            fill="var(--app-text-muted)"
            fillOpacity={0.28 + (0.64 * (index + 1)) / trailPoints.length}
          />
          {point.dated ? <circle cx={point.x} cy={point.y} r={hitRadii[index]} fill="transparent" /> : null}
        </g>
      ))}
    </g>
  );
}
