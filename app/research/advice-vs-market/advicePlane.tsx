import { ScreenshotCaption } from "../../components/screenshotCaption";
import { ADVICE_STANCE_DEFINITIONS, ADVICE_STANCES, type AdviceStance } from "../../../lib/adviceStance";
import { DEFAULT_THRESHOLDS } from "../../../lib/regimeEngineCore";
import { regimeAtCoordinates } from "../../../lib/regimePhaseSpace";
import { REGIME_LABELS } from "../../../lib/regimePresentation";
import { CALL_CHANGE_RULE } from "../../../lib/report/trackRecordCopy";
import type { RegimeKey } from "../../../lib/types";
import { ConditionIcon } from "../../components/ui/conceptIcons";
import { AxisTicks } from "../../components/charts/axisTicks";
import { PlaneChangeLines, planeQuadrants } from "../../components/charts/scorePlane";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableColumnHeader,
  DataTableHead,
  DataTableRow,
  DataTableRowHeader,
} from "../../components/ui/dataTable";

/**
 * The texts on the two-score plane: one mark per text, at the month-end it came
 * out, shaped by the advice it gives.
 *
 * The plane is the one /history draws (`RegimePhaseMap`): risk appetite across,
 * funding pressure up, the two change lines where the classifier cuts, the same
 * quadrant washes (`--phase-*`) and the conditions' glyphs from
 * `ui/conceptIcons`. What is new is only the marks. Shape carries the advice, so
 * the chart reads in greyscale: an upward triangle for Expand, a downward one for
 * Conserve, a hollow ring for Craft. Colour stays with the conditions.
 *
 * Server-rendered SVG with no client code, for the reason the phase map gives:
 * a chart whose content depends on hover screenshots empty. Hover titles name
 * each mark, and a screen-reader table carries every one of them.
 */

export type AdvicePlanePoint = {
  slug: string;
  title: string;
  published: string;
  stance: AdviceStance;
  regime: RegimeKey;
  conditions: string;
  fundingPressure: number;
  riskAppetite: number;
};

const VIEW_W = 340;
const VIEW_H = 336;
const PLOT_X = 46;
const PLOT_Y = 22;
const PLOT_SIZE = 266;
const PLOT_RIGHT = PLOT_X + PLOT_SIZE;
const PLOT_BOTTOM = PLOT_Y + PLOT_SIZE;
const PLOT_BOX = { left: PLOT_X, top: PLOT_Y, right: PLOT_RIGHT, bottom: PLOT_BOTTOM };
const ICON = 13;

/* Capital marks are drawn larger than craft rings: they are the question, and
   craft is the control. */
const RADIUS: Record<AdviceStance, number> = { expand: 5.5, conserve: 5.5, craft: 3.4 };

/* Arithmetic, not the shared `scorePlane` scale: d3's interpolation rounds differently in
   the last digit, and every mark's coordinates would change. */
const xFor = (riskAppetite: number) => PLOT_X + (Math.max(0, Math.min(100, riskAppetite)) / 100) * PLOT_SIZE;
/* Funding pressure rises downward, as on every conditions map (2026-11-03): up and right are the easier side. */
const yFor = (fundingPressure: number) => PLOT_Y + (Math.max(0, Math.min(100, fundingPressure)) / 100) * PLOT_SIZE;

type PlacedMark = AdvicePlanePoint & { x: number; y: number; r: number };

/**
 * Marks at the same reading are stacked upward until none overlaps, so every
 * text shows. Capital marks are placed first, at their true positions; craft
 * rings stack around them. Most of the record sits at funding pressure 0, so
 * the stacks rise off the bottom edge, and the caption says so.
 */
const placeMarks = (points: readonly AdvicePlanePoint[]): PlacedMark[] => {
  const ordered = [...points].sort((left, right) => Number(left.stance === "craft") - Number(right.stance === "craft"));
  const placed: PlacedMark[] = [];
  for (const point of ordered) {
    const r = RADIUS[point.stance];
    const x = xFor(point.riskAppetite);
    let y = yFor(point.fundingPressure);
    const overlaps = () => placed.some((mark) => Math.hypot(mark.x - x, mark.y - y) < mark.r + r + 0.6);
    while (overlaps()) y -= 1;
    placed.push({ ...point, x, y, r });
  }
  return placed;
};

function Mark({ stance, x, y, r }: { stance: AdviceStance; x: number; y: number; r: number }) {
  if (stance === "craft") {
    return <circle cx={x} cy={y} r={r} fill="var(--bg-panel)" stroke="var(--app-text-muted)" strokeWidth="1.2" />;
  }
  const h = r * 1.15;
  const points =
    stance === "expand"
      ? `${x},${y - h} ${x + r},${y + h * 0.75} ${x - r},${y + h * 0.75}`
      : `${x},${y + h} ${x + r},${y - h * 0.75} ${x - r},${y - h * 0.75}`;
  return <polygon points={points} fill="var(--app-text)" stroke="var(--bg-panel)" strokeWidth="1" strokeLinejoin="round" />;
}

/** The legend's swatch: the same mark, in a 14px box of its own. */
function MarkSwatch({ stance }: { stance: AdviceStance }) {
  return (
    <svg viewBox="0 0 14 14" className="size-3.5 shrink-0" aria-hidden="true" focusable="false">
      <Mark stance={stance} x={7} y={7} r={stance === "craft" ? 4 : 5.5} />
    </svg>
  );
}

export function AdvicePlane({
  points,
  lines,
}: {
  points: readonly AdvicePlanePoint[];
  lines: { fundingPressure: number; riskAppetite: number };
}) {
  if (points.length === 0) return null;
  const boundaryX = xFor(lines.riskAppetite);
  const boundaryY = yFor(lines.fundingPressure);
  const marks = placeMarks(points);
  const thresholds = { ...DEFAULT_THRESHOLDS, tightnessRegime: lines.fundingPressure, riskAppetiteRegime: lines.riskAppetite };
  const offCorner = points.filter((point) => regimeAtCoordinates(point.fundingPressure, point.riskAppetite, thresholds) !== point.regime).length;
  const drawn = ADVICE_STANCES.filter((stance) => points.some((point) => point.stance === stance));

  /* Corner-anchored, with each glyph on the outer side of its word. The lower
     two sit just under the funding-pressure line, clear of the marks stacked
     along the bottom edge. */
  const quadrants = planeQuadrants(PLOT_BOX, boundaryX, boundaryY).map((quadrant) => ({
    ...quadrant,
    left: quadrant.regime === "SCARCITY" || quadrant.regime === "VOLATILE",
    labelY: quadrant.y + 8,
  }));

  return (
    <figure className="m-0 space-y-3" data-advice-plane>
      {/* 288px wide on a 320px phone, which drew the 12-unit ticks at 10px; 14.5 units draw
          every label at 12px there (typography.css). */}
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="weather-phone-labels block h-auto w-full max-w-[26rem] [--phone-label:14.5px]" aria-hidden="true">
        {quadrants.map((quadrant) => (
          <rect key={quadrant.regime} x={quadrant.x} y={quadrant.y} width={quadrant.width} height={quadrant.height} fill={quadrant.fill} />
        ))}
        <rect x={PLOT_X} y={PLOT_Y} width={PLOT_SIZE} height={PLOT_SIZE} fill="none" stroke="var(--phase-grid)" strokeWidth="1" />

        {quadrants.map((quadrant) => {
          const iconX = quadrant.left ? PLOT_X + 6 : PLOT_RIGHT - 6 - ICON;
          const textX = quadrant.left ? iconX + ICON + 4 : iconX - 4;
          return (
            <g key={`label-${quadrant.regime}`}>
              <ConditionIcon regime={quadrant.regime} x={iconX} y={quadrant.labelY} width={ICON} height={ICON} />
              <text
                x={textX}
                y={quadrant.labelY + 10.5}
                textAnchor={quadrant.left ? "start" : "end"}
                fontSize="12"
                fontWeight="600"
                letterSpacing="0.04em"
                data-regime={quadrant.regime}
                fill="var(--regime-ink)"
              >
                {REGIME_LABELS[quadrant.regime].toUpperCase()}
              </text>
            </g>
          );
        })}

        {/* The two lines that decide anything, heavier than the frame. */}
        <PlaneChangeLines box={PLOT_BOX} boundaryX={boundaryX} boundaryY={boundaryY} />

        {marks.map((mark) => (
          <g key={mark.slug} data-advice={mark.stance}>
            <title>{`${mark.title}, ${mark.published}: ${mark.conditions}, funding pressure ${mark.fundingPressure}, risk appetite ${mark.riskAppetite}`}</title>
            <Mark stance={mark.stance} x={mark.x} y={mark.y} r={mark.r} />
          </g>
        ))}

        {/* Ticks at the ends and at each change line, so the lines are numbered on the picture. */}
        <AxisTicks axis="x" values={[0, lines.riskAppetite, 100]} at={xFor} labelAt={PLOT_BOTTOM + 16} fontSize="12" />
        <AxisTicks axis="y" values={[0, lines.fundingPressure, 100]} at={yFor} labelAt={PLOT_X - 7} labelOffset={4} fontSize="12" />
        <text x={PLOT_X + PLOT_SIZE / 2} y={VIEW_H - 6} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--app-text-secondary)">
          Risk appetite →
        </text>
        <text
          x={13}
          y={PLOT_Y + PLOT_SIZE / 2}
          textAnchor="middle"
          fontSize="13"
          fontWeight="600"
          fill="var(--app-text-secondary)"
          transform={`rotate(-90 13 ${PLOT_Y + PLOT_SIZE / 2})`}
        >
          ← Funding pressure
        </text>
      </svg>

      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-300">
        {drawn.map((stance) => (
          <li key={stance} className="flex items-center gap-1.5">
            <MarkSwatch stance={stance} />
            <span>
              <span className="text-slate-100">{ADVICE_STANCE_DEFINITIONS[stance].label}.</span> {ADVICE_STANCE_DEFINITIONS[stance].definition}
            </span>
          </li>
        ))}
      </ul>


      {/* The wrapper is what hides it: a table sized to 1px still lays out at its
          content's width and pushed a 390px page to 1,050px. */}
      <DataTable
        screenReaderOnly
        caption="Each text on the chart, oldest first, with its month, the advice it gives, the conditions published that month and both scores"
      >
        <DataTableHead>
          <DataTableColumnHeader>Text</DataTableColumnHeader>
          <DataTableColumnHeader>Month</DataTableColumnHeader>
          <DataTableColumnHeader>Advice</DataTableColumnHeader>
          <DataTableColumnHeader>Conditions</DataTableColumnHeader>
          <DataTableColumnHeader>Funding pressure</DataTableColumnHeader>
          <DataTableColumnHeader>Risk appetite</DataTableColumnHeader>
        </DataTableHead>
        <DataTableBody>
          {points.map((point) => (
            <DataTableRow key={point.slug}>
              <DataTableRowHeader>{point.title}</DataTableRowHeader>
              <DataTableCell>{point.published}</DataTableCell>
              <DataTableCell>{ADVICE_STANCE_DEFINITIONS[point.stance].label}</DataTableCell>
              <DataTableCell>{point.conditions}</DataTableCell>
              <DataTableCell>{point.fundingPressure}</DataTableCell>
              <DataTableCell>{point.riskAppetite}</DataTableCell>
            </DataTableRow>
          ))}
        </DataTableBody>
      </DataTable>

      <figcaption className="max-w-prose text-fluid-nano text-slate-400">
        {`Each mark is one text, plotted at the scores for the month it came out. Marks at the same reading are stacked upward so each one shows.`}
        {offCorner > 0
          ? ` ${offCorner === 1 ? "One sits" : `${offCorner} sit`} in a different corner from the conditions published that month. ${CALL_CHANGE_RULE}`
          : null}
      </figcaption>
      <ScreenshotCaption />
    </figure>
  );
}
