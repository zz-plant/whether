"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { showsRecordBand } from "../../lib/navigation/globalHeader";

/**
 * The record band on History, and nothing under the header anywhere else (2026-12-22). From
 * 2026-11-25 the other routes printed the category line there.
 *
 * The band is server-drawn in the root layout and handed in as a prop, so it still reads only
 * bundled data and makes no request. `usePathname()` answers during the server render, so the
 * right one is in the first paint; reading `headers()` in the layout instead would make every
 * page dynamic (see `GlobalHeaderRouteGate`).
 */
export function RecordBandRouteGate({ band }: { band: ReactNode }) {
  return showsRecordBand(usePathname() ?? "/") ? <>{band}</> : null;
}
