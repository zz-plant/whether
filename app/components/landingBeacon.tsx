"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { resolveLandingStep, trackLanding } from "../../lib/landingTelemetry";
import { STORAGE_KEYS } from "../../lib/storage/keys";

/**
 * Whether a reader who landed here opened a second page (`lib/landingTelemetry.ts`).
 *
 * In the layout, so it sees every route, and keyed on the pathname, so a client-side
 * move counts as much as a full load. The tab's landing lives in session storage: it
 * ends with the tab, and a reload of the landing page is not a second landing.
 */
export function LandingBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    let stored: unknown = null;
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEYS.landing);
      stored = raw ? JSON.parse(raw) : null;
    } catch {
      /* Blocked storage, or a value this code did not write: count it as a new tab. */
      stored = null;
    }
    const { event, next } = resolveLandingStep({
      stored,
      pathname,
      referrer: document.referrer,
      currentHost: window.location.host,
    });
    if (next) {
      try {
        window.sessionStorage.setItem(STORAGE_KEYS.landing, JSON.stringify(next));
      } catch {
        /* Without storage the tab cannot remember its landing, so send nothing rather than
           a landing on every page. */
        return;
      }
    }
    if (event) trackLanding(event);
  }, [pathname]);

  return null;
}
