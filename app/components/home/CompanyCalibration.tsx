"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Hourglass } from "../../../packages/ui/src/icons";
import { StagePersonaSelector } from "../StagePersonaSelector";
import { RunwayPersonaSelector } from "../RunwayPersonaSelector";
import { HOME_SECTIONS } from "../../../lib/report/home/homeSectionModel";
import type { StartupVariantMode } from "../../../lib/report/decisions/boundedDecisionRules";
import { DEFAULT_RUNWAY_BAND, runwayBandPhrase, type RunwayBand } from "../../../lib/report/company/operatorRunway";

/**
 * Whose lines these are, under the verdict (2026-10-09).
 *
 * The stage and runway controls sat in "What that changes for you", the eighth
 * thing on the page, under the area answers they rescale, and the picker above
 * carried a "Change" link down to them. They lead the areas now, as one sentence
 * and two compact tablists, and nothing lower on the page repeats them.
 *
 * Since 2026-10-14 the two tablists fold under one sentence, "Same weather, your
 * rules: a Series A company with 12–24 months of runway · Change". Since 2026-10-31 the
 * section renders at every width (the mobile header pills were removed), and
 * clicking the card's stage/runway chip (`#your-stage-and-runway`) opens the
 * disclosure automatically so the reader is not asked to click twice.
 */
export function CompanyCalibration({
  stageLabel,
  activeStage,
  activeRunway,
  runwayEmphasis,
  stageAction,
  horizon,
  namedAbove = false,
  rulesFor,
  runwayNotes,
}: {
  /** The chosen stage's name, for the stage line. */
  stageLabel: string;
  activeStage: StartupVariantMode;
  activeRunway?: RunwayBand;
  /** Which constraint binds this week — cash or the lines — once a band reshaped the rule. */
  runwayEmphasis?: string;
  /** The chosen stage's own action; only for a reader who chose one, as a stage line under the headline. */
  stageAction?: string;
  /**
   * The plan-horizon control, folded here with the other settings (2026-11-03). It sat
   * beside Copy Brief on the card, so every reading of the call passed a control that
   * is set once; setup lives in one place now, one click from the card's chip.
   * `current` is named in the folded line, which otherwise said only stage and runway,
   * so the fold did not say a horizon was in it.
   */
  horizon?: { control: ReactNode; current: "weekly" | "monthly" | "quarterly" };
  /**
   * The card already names whose rules these are ("Rules for Series A · 12–24 mo ·
   * change"), and that link opens this fold (2026-11-25, distill). The closed summary
   * said the same sentence a second time a screen lower, so with the card's line on the
   * page the fold stays out of sight until the link targets it or it is open. The
   * stage and runway lines below it still print.
   */
  namedAbove?: boolean;
  /**
   * The card's own "Rules for Series A · 12–24 mo · change" line, which is this fold's
   * summary when set (2026-12-08): the line was a link to this section a screen lower,
   * under the areas, so the page named the reader's settings in two places and opened
   * them in the second. The panel opens where the line is now, and the section's id
   * stays on it, so every `#company-calibration` link still opens it.
   */
  rulesFor?: { label: string; hint: string };
  /**
   * What the chosen runway means this week, and a check on a band set months ago
   * (`RunwayConditionedNotes`), under the control that sets it (2026-12-23). It opened
   * "Test a decision against your runway" lower on the page, which linked back here.
   */
  runwayNotes?: ReactNode;
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [justCalibrated, setJustCalibrated] = useState(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const targetHash = `#${HOME_SECTIONS.calibration.id}`;
    const openIfTargeted = () => {
      if (window.location.hash === targetHash && detailsRef.current) {
        detailsRef.current.open = true;
      }
    };
    const handleDocumentClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest(`a[href="${targetHash}"]`) : null;
      if (target && detailsRef.current) {
        detailsRef.current.open = true;
      }
    };
    openIfTargeted();
    window.addEventListener("hashchange", openIfTargeted);
    document.addEventListener("click", handleDocumentClick);
    return () => {
      window.removeEventListener("hashchange", openIfTargeted);
      document.removeEventListener("click", handleDocumentClick);
    };
  }, []);

  return (
    <section
      id={HOME_SECTIONS.calibration.id}
      aria-label="Your stage and runway"
      data-calibration-updated={justCalibrated ? "" : undefined}
      className={
        rulesFor
          ? "group/calibration space-y-2 transition-colors duration-150 motion-reduce:transition-none"
          : `group/calibration space-y-3 border-t border-[color:var(--border-subtle)] pt-4 transition-colors duration-150 motion-reduce:transition-none target:block ${
              namedAbove && !stageAction && !runwayEmphasis ? "hidden has-[details[open]]:block" : ""
            }`
      }
    >
      {/* Folded to one line (2026-10-14). The two four-key rows stood between
          the call and "What are you deciding?", so the first thing asked of a
          reader was to configure the page. The line says whose rules these are,
          which is the part every reader needs; the keys are one click away. */}
      <details
        ref={detailsRef}
        className={`group ${namedAbove && !rulesFor ? "hidden open:block" : "block"} group-target/calibration:block`}
        data-company-calibration
      >
        {rulesFor ? (
          <summary
            title={rulesFor.hint}
            data-reading-location
            className="weather-hit cursor-pointer list-none text-fluid-sm leading-snug text-[var(--app-text-muted)] [&::-webkit-details-marker]:hidden"
          >
            <span>
              Rules for{" "}
              <span className="font-medium text-[var(--app-text-secondary)] underline decoration-slate-600 underline-offset-4 group-hover:text-[var(--app-text)]">
                {rulesFor.label}
                <span aria-hidden="true" className="text-[var(--app-text-muted)]"> · </span>
                <span className="group-open:hidden">change</span>
                <span className="hidden group-open:inline">done</span>
                <span className="sr-only"> stage and runway</span>
              </span>
            </span>
          </summary>
        ) : (
        <summary className="weather-hit cursor-pointer list-none text-fluid-sm text-slate-300 [&::-webkit-details-marker]:hidden">
          {/* One span: the site's summary rule lays its children out as a flex row, which spread the sentence's words across the line. */}
          <span>
            Your rules: a <span className="font-semibold text-slate-100">{stageLabel}</span> company with{" "}
            <span className="font-semibold text-slate-100">{runwayBandPhrase(activeRunway ?? DEFAULT_RUNWAY_BAND)}</span> of runway
            {horizon ? (
              <>
                , planned <span className="font-semibold text-slate-100">{horizon.current}</span>
              </>
            ) : null}
            <span aria-hidden="true"> · </span>
            <span className="text-[var(--accent-action)] underline underline-offset-4 group-open:hidden">{horizon ? "Change" : "Change stage and runway"}</span>
            <span className="hidden text-[var(--accent-action)] underline underline-offset-4 group-open:inline">Done</span>
          </span>
        </summary>
        )}
        <div
          className="mt-3 grid gap-3 weather-company-options"
          onClickCapture={(event) => {
            if (event.target instanceof Element && event.target.closest("a, button, input")) {
              if (timerRef.current) clearTimeout(timerRef.current);
              setJustCalibrated(true);
              timerRef.current = setTimeout(() => setJustCalibrated(false), 1400);
            }
          }}
        >
          <StagePersonaSelector activeStage={activeStage} className="@xl:grid @xl:grid-cols-[6rem_minmax(0,1fr)]" />
          <RunwayPersonaSelector activeRunway={activeRunway} className="@xl:grid @xl:grid-cols-[6rem_minmax(0,1fr)]" />
          {horizon ? (
            <div className="flex flex-wrap items-center gap-1.5 @xl:grid @xl:grid-cols-[6rem_minmax(0,1fr)]" data-plan-horizon>
              <span className="type-eyebrow mr-1">Planning for</span>
              {horizon.control}
            </div>
          ) : null}
          <p className="text-fluid-nano text-slate-400">
            Pauses and limits depend on your stage and runway.
          </p>
          {runwayNotes}
        </div>
      </details>
      {stageAction ? (
        <p className="text-fluid-sm text-slate-300" data-stage-action>
          <span className="font-semibold text-slate-100">At {stageLabel}:</span> {stageAction}
        </p>
      ) : null}
      {runwayEmphasis ? (
        <p data-testid="runway-emphasis" className="flex items-start gap-1.5 text-xs leading-snug text-amber-200/90">
          {/* An hourglass for runway: the wallet is Spending's glyph. */}
          <Hourglass size={14} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
          <span>{runwayEmphasis}</span>
        </p>
      ) : null}
    </section>
  );
}
