import type { RegimeKey } from "../../regimeEngine";
import { loadReportDataSafe } from "./reportData";

/** How long a page waits for the week before drawing without the bee. */
const CURRENT_REGIME_WAIT_MS = 500;

/**
 * This week's condition for a page that shows it only as a picture: the 404 and an
 * empty search pose the bee by it (lib/image/beeMascot.tsx). The report data is
 * memoized per isolate, so a warm read is what the homepage already loaded. A cold
 * one is not worth holding a 404 for, so past a short wait, or on a failed read, it
 * is null and the page draws no bee: a wrong pose would state a condition the week
 * does not have.
 */
export const loadCurrentRegime = async (route: string, waitMs = CURRENT_REGIME_WAIT_MS): Promise<RegimeKey | null> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), waitMs);
  });
  try {
    return await Promise.race([
      loadReportDataSafe(undefined, { route }).then((result) => (result.ok ? result.data.assessment.regime : null)),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
};
