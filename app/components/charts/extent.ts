/**
 * An autoscaled axis's domain: the readings' range, widened by `pad` at each end so the
 * extremes do not sit on the frame. `includeZero` keeps zero inside it, for a spread whose
 * zero line is the point of the chart. With no readings it is `fallback`.
 *
 * An autoscaled chart must state this domain next to it (ui-ux-standards §XV); the
 * caller prints the same two numbers it draws with.
 */
export function paddedExtent(
  values: Iterable<number | null | undefined>,
  { pad, includeZero = false, fallback }: { pad: number; includeZero?: boolean; fallback: readonly [number, number] },
): readonly [number, number] {
  const numeric = [...values].filter((value): value is number => typeof value === "number");
  if (numeric.length === 0) return fallback;
  const bounds = includeZero ? [...numeric, 0] : numeric;
  return [Math.min(...bounds) - pad, Math.max(...bounds) + pad];
}
