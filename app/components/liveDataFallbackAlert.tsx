import { formatTimestampUTC } from "../../lib/formatters";
import { describeSavedCopyBanner, resolveDataStatusGuidance } from "../../lib/report/data/trustStatus";
import { ManualRefreshButton } from "./manualRefreshButton";
import { ActionLink } from "./ui/actionLink";

type LiveDataFallbackAlertProps = {
  lastCachedTimestamp: string;
  effectiveRecordDate?: string;
  /** When the age is measured to; the render time unless a test pins it. */
  now?: Date;
};

/*
 * Until 2026-10-21 this printed the feed URL, an ISO timestamp and the stored
 * fallback reason ("Report dependency outage: serving cached treasury
 * snapshot."), and opened on its own sentence where the homepage banner said
 * the same state another way. The headline is now the shared data-status
 * sentence, the dates read as dates, and which feed is late is one link away
 * on the source board rather than spelled out in infrastructure words.
 *
 * The timestamp is the report's last check, not a live reading: when the
 * materialized Treasury model is missing signals, the canonical build fills
 * the gaps from the snapshot and still stamps the refresh time, so calling
 * that a live reading claimed data the displayed rates never had (2026-10-24).
 *
 * The headline names the reading and its age, as the homepage banner does
 * (2026-11-02), so "Rates are as of …" no longer follows the check time.
 */
export function LiveDataFallbackAlert({
  lastCachedTimestamp,
  effectiveRecordDate,
  now = new Date(),
}: LiveDataFallbackAlertProps) {
  const headline = effectiveRecordDate
    ? describeSavedCopyBanner({ recordDate: effectiveRecordDate, now, guidanceHeld: false })
    : resolveDataStatusGuidance({ isFallbackSnapshot: true });

  return (
    /* A caveat, not a stop (2026-10-21): it drew in the amber utilities, which
       tokens.css folds onto the crossed-line red, so cached data read as a
       crossed pause line. The heavy left rule and the diamond are what set it
       apart from an ordinary band now, as on the archived-week banner; until
       2026-09-29 it drew as exactly that band, because `.weather-surface-secondary`
       paints its border and fill unlayered and beat the utilities here. The
       class is gone, so plain utilities win. */
    <section
      className="weather-caveat-band mb-6 px-5 py-4 text-sm"
      aria-live="polite"
    >
      <p className="weather-caveat-mark font-semibold">{headline}</p>
      <p className="mt-1">Last checked {formatTimestampUTC(lastCachedTimestamp)}.</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {/* The one place this control's scope matches its effect: the whole brief
            is on cached data, so reloading the whole page is the retry. */}
        <ManualRefreshButton
          label="Retry live data"
          refreshingLabel="Retrying…"
          title="Reload the page to retry a live data check for this brief."
        />
        <ActionLink href="/signals#source-board" variant="inline" className="underline underline-offset-4">
          Which sources are late
        </ActionLink>
      </div>
    </section>
  );
}
