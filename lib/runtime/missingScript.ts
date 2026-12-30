import { STORAGE_KEYS } from "../storage/keys";

/**
 * A page that asked for a script the site no longer has, or doesn't have yet (2026-12-30).
 *
 * Each release gives changed scripts new names, and only the current release's files are served.
 * While a release spreads, a page from one release can ask a server that still holds the other,
 * and a tab left open from before asks for names that are gone. Reloading fixes both, the first
 * within a minute or so, so the page reloads itself a few times before it says anything failed.
 */

/** Chrome and Edge, Firefox, then Safari. */
const MISSING_SCRIPT_RE = /dynamically imported module|Importing a module script failed/i;

export const isMissingScript = (error: unknown): boolean =>
  error instanceof Error && MISSING_SCRIPT_RE.test(error.message);

/** 65 seconds in all. A release took about 70 to settle on 2026-12-30, and each reload adds its own load time. */
export const RELOAD_WAITS_MS = [0, 5_000, 10_000, 20_000, 30_000] as const;

/** Reloads further back than this belong to an earlier release. */
const FORGET_AFTER_MS = 2 * 60_000;

type Reload = { waitMs: number; save: string };

/** The wait before the next reload, and what to save for it. Null once this tab has used them all. */
export const planReload = (saved: string | null, now: number): Reload | null => {
  const [count = 0, at = 0] = (saved ?? "").split("@").map(Number);
  const used = count > 0 && now - at < FORGET_AFTER_MS ? count : 0;
  const waitMs = RELOAD_WAITS_MS[used];
  return waitMs === undefined ? null : { waitMs, save: `${used + 1}@${now + waitMs}` };
};

/**
 * This tab's next reload, or null when it won't reload: offline, out of tries, or no session
 * storage to count them in, without which it could reload without end.
 */
export const nextReload = (): Reload | null => {
  if (navigator.onLine === false) return null;
  try {
    const saved = window.sessionStorage.getItem(STORAGE_KEYS.scriptReloads);
    window.sessionStorage.setItem(STORAGE_KEYS.scriptReloads, saved ?? "");
    return planReload(saved, Date.now());
  } catch {
    return null;
  }
};

/** Counts the reload and reloads the page when it's time to. Returns how to cancel it. */
export const scheduleReload = ({ waitMs, save }: Reload): (() => void) => {
  window.sessionStorage.setItem(STORAGE_KEYS.scriptReloads, save);
  const timer = window.setTimeout(() => window.location.reload(), waitMs);
  return () => window.clearTimeout(timer);
};
