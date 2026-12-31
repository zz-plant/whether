"use client";

import { Search, Share2 } from "../../packages/ui/src/icons";
import { openShareRail } from "./globalShareRail";
import { ThemeToggleButton } from "./themeToggleButton";

const ICON_ACTION =
  "weather-header-action weather-focus-ring inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-[var(--app-text-muted)] transition-colors duration-150 hover:bg-[var(--bg-nested)] hover:text-[var(--app-text)]";

/**
 * Forecast-native masthead actions: flat ink controls on paper, zero dark utility cage.
 *
 * Keeps the 48px bar calm: Search (`⌘K`), Share (`⇧S`), and Theme (`md+`; inside the
 * mobile Menu drawer on phones). Presentation mode stays available via `F` and `⌘K`.
 */
export function GlobalHeaderActionsClient() {
  return (
    <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
      <button
        type="button"
        onClick={() => document.dispatchEvent(new CustomEvent("whether-open-command-palette"))}
        className={ICON_ACTION}
        aria-label="Search"
        title="Search or jump to… ⌘K"
      >
        <Search aria-hidden="true" size={16} strokeWidth={1.8} />
      </button>
      <button
        type="button"
        onClick={openShareRail}
        className={`${ICON_ACTION} lg:px-2.5`}
        aria-label="Share this page"
        title="Share this page ⇧S"
      >
        <Share2 aria-hidden="true" size={16} strokeWidth={1.8} />
        <span className="hidden lg:inline text-fluid-sm font-medium">Share</span>
      </button>
      <span className="hidden md:inline-flex">
        <ThemeToggleButton className={ICON_ACTION} />
      </span>
    </div>
  );
}
