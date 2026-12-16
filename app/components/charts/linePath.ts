type PathPoint = readonly [x: number, y: number];

/**
 * Points to an SVG path's `d`: `M` at the first point and after every break, `L` between.
 *
 * Every hand-drawn chart built this string itself, each with its own rounding and
 * separators, so two charts of one series could disagree in the last digit. The options
 * keep each chart's string exactly as it was drawn: `digits` is the rounding
 * (`toFixed`), `join` what goes between commands, `pair` what goes between x and y.
 *
 * A `null` point breaks the line: the next point opens a new run with `M`, so a missing
 * reading is a gap rather than a straight line across months nobody measured.
 */
export function linePath(
  points: Iterable<PathPoint | null>,
  { digits = 2, join = " ", pair = " " }: { digits?: number; join?: string; pair?: string } = {},
): string {
  const commands: string[] = [];
  let drawing = false;
  for (const point of points) {
    if (point === null) {
      drawing = false;
      continue;
    }
    commands.push(`${drawing ? "L" : "M"}${point[0].toFixed(digits)}${pair}${point[1].toFixed(digits)}`);
    drawing = true;
  }
  return commands.join(join);
}
