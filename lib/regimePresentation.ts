import { Cloud, CloudLightning, Snowflake, Sun, type Icon } from "../packages/ui/src/icons";
import type { RegimeKey } from "./regimeEngine";

export const REGIME_ORDER: readonly RegimeKey[] = [
  "SCARCITY",
  "DEFENSIVE",
  "VOLATILE",
  "EXPANSION",
] as const;

export const REGIME_LABELS: Record<RegimeKey, string> = {
  SCARCITY: "Freezing",
  DEFENSIVE: "Cloudy",
  VOLATILE: "Stormy",
  EXPANSION: "Sunny",
};

/**
 * The weather word drawn: one glyph per condition, printed beside the word and
 * never in place of it (`ConditionIcon`, app/components/ui/conceptIcons.tsx).
 * The word was the only mark, and on `/history` the band and its legend told
 * Sunny, Cloudy and Freezing apart by colour alone. The abstract strokes of
 * `RegimeGlyph` drew one condition once, on the hero's stamp; these are the
 * weather the words already name.
 */
export const REGIME_ICONS: Record<RegimeKey, Icon> = {
  SCARCITY: Snowflake,
  DEFENSIVE: Cloud,
  VOLATILE: CloudLightning,
  EXPANSION: Sun,
};

// One table. SHORT, LEGEND, WEATHER and PUBLIC were four byte-identical literals
// of the same four words; readers picked one at random and nothing stopped them
// drifting. As of 2026-10 the alias exports are gone — every caller reads
// REGIME_LABELS directly, and only the internal legend reader keeps a local alias.
const REGIME_LEGEND_LABELS: Record<RegimeKey, string> = REGIME_LABELS;

/**
 * One fact about money per weather word — the condition, not the advice.
 *
 * The instruction half these sentences used to carry ("Move faster", "Fund
 * what is already working") belongs to the call, which is computed from the
 * week's scores, the stage and the runway. Beside a call it can contradict —
 * a Sunny stamp that said "Move faster" under a call that said to cap new
 * experiments read as two recommendations disagreeing, when the truth is one
 * condition and one constraint. The stamp states the condition; the heading
 * owns the instruction.
 */
export const REGIME_WEATHER_RATIONALES: Record<RegimeKey, string> = {
  SCARCITY: "Money is expensive and hard to raise.",
  DEFENSIVE: "Money is available but pricey.",
  /* Stormy is cheap money and wary investors (below both change lines). It read
     "Conditions are changing week to week" until 2026-10-21, a leftover of the
     engine key's name that described neither score; every other surface said
     what the quadrant measures. */
  VOLATILE: "Money is cheap but investors are wary.",
  EXPANSION: "Money is cheap and available.",
};

/**
 * What the two scores add up to: what money costs, and whether investors are willing. It
 * closes the section that explains the word; the facts above it are the evidence. It was
 * said as weather ("investors won't go out in it") until 2026-12-23.
 */
export const REGIME_WEATHER_LINES: Record<RegimeKey, string> = {
  SCARCITY: "Money is expensive, and investors are holding back.",
  DEFENSIVE: "Investors are still willing to fund you, but the money is expensive.",
  VOLATILE: "Money is cheap, but investors are holding back.",
  EXPANSION: "Money is cheap, and investors are willing to fund you.",
};

/**
 * What each side of the two change lines means in money terms, for a reader who
 * has not learned the scores: above the funding-pressure line money is pricey,
 * above the risk-appetite line investors are willing. The conditions legend
 * builds each condition's meaning from these, and the conditions chart labels
 * its axes with them, so the two cannot drift apart.
 */
export const CONDITION_SIDE_MEANINGS = {
  pressureAbove: "pricey money",
  pressureBelow: "cheap money",
  appetiteAbove: "willing investors",
  appetiteBelow: "wary investors",
} as const;

/* The same sentence, led by the weather word, for the legend's screen-reader label. */
const REGIME_LEGEND_ARIA_LABELS: Record<RegimeKey, string> = {
  SCARCITY: `${REGIME_LABELS.SCARCITY}: ${REGIME_WEATHER_RATIONALES.SCARCITY}`,
  DEFENSIVE: `${REGIME_LABELS.DEFENSIVE}: ${REGIME_WEATHER_RATIONALES.DEFENSIVE}`,
  VOLATILE: `${REGIME_LABELS.VOLATILE}: ${REGIME_WEATHER_RATIONALES.VOLATILE}`,
  EXPANSION: `${REGIME_LABELS.EXPANSION}: ${REGIME_WEATHER_RATIONALES.EXPANSION}`,
};

export const getOrderedRegimeLegend = () => REGIME_ORDER.map((regime) => ({
  regime,
  label: REGIME_LEGEND_LABELS[regime],
  weather: REGIME_LABELS[regime],
  weatherRationale: REGIME_WEATHER_RATIONALES[regime],
  ariaLabel: REGIME_LEGEND_ARIA_LABELS[regime],
}));


export const isRegimeKey = (regime: string): regime is RegimeKey =>
  Object.prototype.hasOwnProperty.call(REGIME_LABELS, regime);

/** Takes any string: a known key maps to its label, anything else passes through. */
export const getRegimePublicLabel = (regime: string) =>
  isRegimeKey(regime) ? REGIME_LABELS[regime] : regime;

export const getRegimeWeatherRationale = (regime: RegimeKey) => REGIME_WEATHER_RATIONALES[regime];

export const REGIME_SEVERITY_RANK: Record<RegimeKey, number> = {
  EXPANSION: 0,
  VOLATILE: 1,
  DEFENSIVE: 2,
  SCARCITY: 3,
};

/**
 * A condition as Tailwind classes, for markup that names a regime without a
 * `data-regime` attribute. Every class reads the condition utilities in
 * app/styles/tokens.css (`bg-condition-*` is the fill, `text-condition-*-ink`
 * the text colour), never a stock hue: until 2026-10-09 these were emerald,
 * amber, violet and rose, the same ramps the line states and the warnings use,
 * so a Sunny marker and a "copied" tick were one green.
 */
export const REGIME_STYLE_TOKENS: Record<
  RegimeKey,
  {
    marker: string;
    badge: string;
    accent: {
      text: string;
    };
  }
> = {
  SCARCITY: {
    marker: "bg-condition-freezing",
    badge: "border-condition-freezing/60 bg-condition-freezing/15 text-condition-freezing-ink",
    accent: { text: "text-condition-freezing-ink" },
  },
  DEFENSIVE: {
    marker: "bg-condition-cloudy",
    badge: "border-condition-cloudy/60 bg-condition-cloudy/15 text-condition-cloudy-ink",
    accent: { text: "text-condition-cloudy-ink" },
  },
  VOLATILE: {
    marker: "bg-condition-stormy",
    badge: "border-condition-stormy/60 bg-condition-stormy/15 text-condition-stormy-ink",
    accent: { text: "text-condition-stormy-ink" },
  },
  EXPANSION: {
    marker: "bg-condition-sunny",
    badge: "border-condition-sunny/60 bg-condition-sunny/15 text-condition-sunny-ink",
    accent: { text: "text-condition-sunny-ink" },
  },
};

/**
 * Which way the week moved. `"unavailable"` is a fifth case rather than a
 * synonym for `"stable"`: it means no previous reading was compared, which is
 * what a degraded read and a freshly built snapshot both have.
 */
export type RegimeMomentum = "improving" | "deteriorating" | "mixed" | "stable" | "unavailable";
type RegimeStageLabel = "Early" | "Mid" | "Late";
export type RegimeConfidenceLabel = "LOW" | "MED" | "HIGH";

export const getRegimeDisplayLabel = ({
  regime,
  momentum,
  confidence,
  transitionWatch,
}: {
  regime: RegimeKey;
  momentum?: RegimeMomentum;
  confidence?: RegimeConfidenceLabel | "MEDIUM";
  transitionWatch?: boolean;
}) => {
  // The label is the weather name, full stop. This used to return "Contraction",
  // "Transitional Mixed" and "Guarded Expansion" — a third vocabulary for a state
  // the hero already called Cloudy, Stormy or Sunny. The modifier survives as data
  // for callers that want to qualify the name.
  if (regime === "VOLATILE") {
    return {
      canonicalRegime: regime,
      modifier: "Transitional" as const,
      label: REGIME_LABELS[regime],
    };
  }

  if (regime === "DEFENSIVE" || regime === "SCARCITY") {
    return {
      canonicalRegime: regime,
      modifier: null,
      label: REGIME_LABELS[regime],
    };
  }

  /* An unknown direction qualifies the expansion for the same reason a mixed one
     does: the modifier says "do not read this as a clean run", and not having
     looked is not evidence that it is one. */
  const guardedExpansion =
    transitionWatch ||
    confidence === "LOW" ||
    momentum === "deteriorating" ||
    momentum === "mixed" ||
    momentum === "unavailable";

  return {
    canonicalRegime: regime,
    modifier: guardedExpansion ? ("Guarded" as const) : null,
    label: REGIME_LABELS[regime],
  };
};

/**
 * The engine's stage word. No reader surface prints it any more: the homepage
 * and every export name how long the conditions have held instead
 * (`formatRegimeWithDuration`), because Early/Mid/Late needed a glossary. The
 * CLI (`lib/cli/contracts.ts`) is the one remaining caller.
 */
export const deriveRegimeStage = ({
  regime,
  momentum,
  confidence,
  distanceToFlip,
}: {
  regime: RegimeKey;
  momentum: RegimeMomentum;
  confidence: RegimeConfidenceLabel;
  distanceToFlip: number;
}) => {
  const normalizedDistance = Number.isFinite(distanceToFlip) ? Math.max(0, distanceToFlip) : 0;

  let label: RegimeStageLabel = "Mid";
  if (momentum === "improving") {
    if (regime === "SCARCITY" || regime === "DEFENSIVE") {
      label = "Early";
    } else if (normalizedDistance >= 12 && confidence === "HIGH") {
      label = "Late";
    }
  } else if (momentum === "deteriorating") {
    label = regime === "EXPANSION" ? "Late" : "Mid";
  } else if (momentum === "stable" || momentum === "mixed" || momentum === "unavailable") {
    /* Distance to the boundary is known without a previous reading, so an
       unknown direction still gets the proximity rung. */
    label = normalizedDistance <= 8 ? "Late" : "Mid";
  }

  const fragile = confidence === "LOW" || normalizedDistance <= 4;
  const displayLabel = fragile ? `${label} (Fragile)` : label;

  return {
    label,
    fragile,
    displayLabel,
  };
};
