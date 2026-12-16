/**
 * The marks a series with holes in it draws (`buildSegmentedLineSeries`): its unbroken runs
 * as paths, and the months it has no reading for as shaded columns, so a break reads as
 * "no reading" rather than as a glitch in the line.
 */
export function SeriesPaths({
  paths,
  stroke,
  dash,
  strokeWidth = "2",
}: {
  paths: readonly string[];
  stroke: string;
  /** Tells two series apart without a second hue (ui-ux-standards §XVI). */
  dash?: string;
  strokeWidth?: string;
}) {
  return (
    <>
      {paths.map((path, index) => (
        <path key={index} d={path} fill="none" stroke={stroke} strokeDasharray={dash} strokeWidth={strokeWidth} />
      ))}
    </>
  );
}

/** A full-height column over each missing reading, in the faint border ink. */
export function GapColumns({ columns, height }: { columns: ReadonlyArray<{ x: number; width: number }>; height: number | string }) {
  return (
    <>
      {columns.map((column, index) => (
        <rect key={index} x={column.x} y="0" width={column.width} height={height} fill="var(--border-subtle)" />
      ))}
    </>
  );
}
