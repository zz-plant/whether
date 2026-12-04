/**
 * Playbook selectors for mapping regimes to operational stop/start/fence guidance.
 * Keeps playbook copy centralized and traceable to the insight database.
 */
import { insightDatabase } from "../data/recommendations";
import type { RegimeKey } from "./regimeEngine";
import { getRegimePublicLabel } from "./regimePresentation";

export interface PlaybookEntry {
  key: RegimeKey;
  title: string;
  tone: string;
  mandate: string;
  insight: string;
  leadershipPhrases: {
    more: readonly string[];
    less: readonly string[];
  };
  stop: readonly string[];
  start: readonly string[];
  metric: string;
}

interface PlaybookGuidance {
  playbook: PlaybookEntry | null;
  stopItems: string[];
  startItems: string[];
}

const DEFAULT_STOP_ITEMS = ["Avoid unbudgeted bets."];
const DEFAULT_START_ITEMS = ["Invest in margin-positive moves."];

/**
 * The public title is derived, not stored.
 *
 * `data/recommendations.ts` used to carry its own `title` per regime, and it
 * carried the *internal* names — "Scarcity", "Defensive", "Volatile",
 * "Expansion". That string is the `<h3>` of the rules panel on `/operate`, so
 * the same week the brief stamped FREEZING the plan page headlined Scarcity:
 * one condition under two public names, on two pages of a five-page loop.
 *
 * `REGIME_LABELS` exists to stop exactly that, and its own comment says four
 * byte-identical tables "drifted because readers picked one at random". A fifth
 * copy living in a data file is outside what that comment can reach, so the
 * field is gone rather than corrected — a stored title can drift again, a
 * derived one cannot.
 */
export const getPlaybookForRegime = (regime: RegimeKey): PlaybookEntry | null => {
  const match = insightDatabase.regimePlaybooks.regimes.find((entry) => entry.key === regime);
  return match ? { ...match, title: getRegimePublicLabel(match.key) } : null;
};

export const getPlaybookGuidance = (regime: RegimeKey): PlaybookGuidance => {
  const playbook = getPlaybookForRegime(regime);
  return {
    playbook,
    stopItems: playbook ? [...playbook.stop] : DEFAULT_STOP_ITEMS,
    startItems: playbook ? [...playbook.start] : DEFAULT_START_ITEMS,
  };
};
