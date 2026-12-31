"use client";

import { useEffect } from "react";
import type { RegimeAssessment } from "../../../lib/regimeEngine";
import { formatScoreValue } from "../../../lib/formatters";
import { formatDateLabel } from "../../../lib/report/wording/signalFormatting";
import { TrendGlyph, trendDirectionFromDelta } from "../illustrations/TrendGlyph";
import { useBrowserSource } from "../browserSource";
import {
  hasAssessmentChanged,
  lastReadSnapshotSource,
  rememberReadSnapshot,
} from "./storage";

type DeltaMetricKey = "tightness" | "riskAppetite" | "baseRate";

/**
 * Which way counts as favourable per metric. Tightness and base rate rise when
 * capital gets more expensive; risk appetite rises when it loosens.
 */
const METRIC_INCREASE_IS_POSITIVE: Record<DeltaMetricKey, boolean> = {
  tightness: false,
  riskAppetite: true,
  baseRate: false,
};

/**
 * Signed, deliberately. This used to return `Math.abs(...)`, which meant the
 * one panel whose whole job is "what moved since you last looked" could never
 * say which way anything moved.
 */
const getDeltaValueForMetric = ({
  metric,
  current,
  previous,
}: {
  metric: DeltaMetricKey;
  current: RegimeAssessment;
  previous: RegimeAssessment;
}) => {
  switch (metric) {
    case "tightness":
      return current.scores.tightness - previous.scores.tightness;
    case "riskAppetite":
      return current.scores.riskAppetite - previous.scores.riskAppetite;
    case "baseRate":
      return current.scores.baseRate - previous.scores.baseRate;
    default:
      return 0;
  }
};

/** The metric as the page prints it: a score in whole points, the rate in hundredths of a percent. */
const formatMetric = (metric: DeltaMetricKey, { scores }: RegimeAssessment) =>
  metric === "baseRate" ? `${scores.baseRate.toFixed(2)}%` : formatScoreValue(scores[metric]);

/*
 * `impactLinks` and `openPanelHref` were optional, with defaults pointing at
 * `#weekly-action-summary`, `#executive-snapshot`, `#signal-matrix` and
 * `#change-since-last-read`. None of those four ids is rendered anywhere in the
 * app. The one caller passes its own links, so the fallback never shipped — it
 * was a set of dead anchors kept alive by never being reached, and the next
 * caller to leave the prop off would have shipped three links to nowhere.
 * Required now: a link target is the caller's to know.
 */
export const ReturningVisitorDeltaStrip = ({
  assessment,
  recordDate,
  impactLinks,
  openPanelHref,
  openPanelLabel = "See everything that changed",
}: {
  assessment: RegimeAssessment;
  recordDate: string;
  impactLinks: Array<{ label: string; href: string; metric: DeltaMetricKey }>;
  openPanelHref: string;
  openPanelLabel?: string;
}) => {
  const previous = useBrowserSource(lastReadSnapshotSource);

  useEffect(() => {
    rememberReadSnapshot({ assessment, recordDate });
  }, [assessment, recordDate]);

  if (!previous) {
    return null;
  }

  const hasChange = hasAssessmentChanged(previous, assessment, recordDate);
  if (!hasChange) {
    return null;
  }

  /* The scores as printed, so a move the page rounds away is not announced as one. */
  const movedItems = impactLinks
    .map((item) => {
      const [from, to] = [previous.assessment, assessment].map((reading) => formatMetric(item.metric, reading));
      return {
        ...item,
        from,
        to,
        delta: getDeltaValueForMetric({ metric: item.metric, current: assessment, previous: previous.assessment }),
      };
    })
    .filter((item) => item.from !== item.to);

  /* The same day's reading, revised, is not news since a review (2026-12-22): the strip said
     "Previous snapshot Dec 18 · now Dec 18 · Risk appetite Up" above a table that says it fell
     from 48 to 47 since Nov 30. */
  if (previous.recordDate === recordDate || movedItems.length === 0) return null;

  /*
   * This heading and subtitle used to be one of four pairs, chosen by a
   * `preferredFocus` read from `whether.literacy.focus`. Nothing in the repo
   * ever wrote that key, and the impact links it also selected came from a
   * `focusImpactLinks` prop no caller passed — so the decision pair below is
   * what every visitor has always seen. The other three went with the key.
   */

  return (
    <section
      aria-labelledby="returning-visitor-delta-title"
      className="weather-panel border-[color:var(--border-default)] bg-[color:var(--bg-panel)] px-4 py-4 sm:px-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2">
          {/* "Since your last review" was a kicker over "What changed for your
              current guidance."; the heading says it in one line (2026-10-09). */}
          <h2 id="returning-visitor-delta-title" className="text-base font-semibold text-slate-100 sm:text-lg">
            What changed since you were last here
          </h2>
          <p className="text-xs text-slate-300">
            From the {formatDateLabel(previous.recordDate)} scores you last saw here to {formatDateLabel(recordDate)}.
          </p>
        </div>
        <a
          href={openPanelHref}
          className="weather-hit inline-flex items-center text-xs font-semibold text-sky-200 underline decoration-slate-500 underline-offset-4 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
        >
          {openPanelLabel}
        </a>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2" aria-label="Scores that moved">
        {movedItems.map((item) => (
          <li key={item.label}>
            {/* The two numbers, not "Up · Medium impact" (2026-12-22): the bands behind "impact" were
                printed nowhere, and "up" is good on one score and bad on the other. */}
            <a
              href={item.href}
              className="weather-pill weather-focus-ring weather-press-scale inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold tabular-nums text-slate-100"
            >
              <TrendGlyph direction={trendDirectionFromDelta(item.delta)} className="h-3.5 w-3.5 shrink-0" />
              {item.label} {item.from} to {item.to}, {(item.delta > 0) === METRIC_INCREASE_IS_POSITIVE[item.metric] ? "better" : "worse"}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
};
