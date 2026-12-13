import type { ReactNode } from "react";
import { DatedText, type KnownDate } from "../ui/datedText";

/**
 * One of the homepage's questions, as a filed sheet with its own heading.
 *
 * The five answers used to be interleaved inside one hero card; each is a
 * section now, in the reader's order, so a reader who has learned the page can
 * link to, skip or copy one on its own, and J/K can stop on it
 * (`data-page-section`). Since 2026-12-02 the section is a paper sheet on the
 * page ground (`.weather-home-section`), the same stock as the call's panel and
 * the report rows: the bare column under a 2px rule read as unfinished beside
 * them. The heading sits over the sheet's first line at the 20–26px step: the
 * brief is five answers in a row, and at the 16–18px the report shells use for
 * their subsections the five read as one long section with captions in it.
 */
export function HomeSection({
  id,
  heading,
  lead,
  action,
  dates,
  surface = "open",
  className = "",
  children,
}: {
  id: string;
  heading: string;
  /**
   * The section's answer, under the question its heading asks, before the evidence
   * (2026-10-27). Set larger than the body and smaller than the heading: a reader's
   * eye goes to a frame's title first and keeps its claim, so the claim is what a
   * screenshot of the section should lead with.
   */
  lead?: ReactNode;
  /** A control that belongs to the whole section, drawn beside the heading. */
  action?: ReactNode;
  /**
   * The yearless dates the heading and a string lead print ("since Nov 9"), so each sits in
   * `<time dateTime>` (`DatedText`); a date with its year is found without one.
   */
  dates?: readonly KnownDate[];
  /**
   * Visual surface role to break stacked-card monotony:
   * - "open": directly on the paper ground with a clean top hairline (editorial/explanatory)
   * - "sheet": elevated paper sheet for dense data tables and interactive workbenches
   */
  surface?: "open" | "sheet";
  className?: string;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section
      id={id}
      data-page-section={id}
      data-section-surface={surface}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={`weather-section-stack weather-home-section focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400 ${className}`.trim()}
    >
      {/* Heading and claim are one rail, so the sheet's two columns can flow
          independently at desktop widths: the rail answers the question, the body
          carries the evidence and controls. Without the wrapper the grid let the
          left rail's height push a short right column's controls down the sheet
          (2026-12-05). */}
      <div className="weather-home-section-rail">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          {/* 22px on a phone, from the fluid step's 20 (2026-10-27): the heading is a phone
              frame's title, and Slack previews a phone screenshot at about 0.43 of its
              size, where 20px type lands under the 9px a reader can make out. */}
          <h2 id={headingId} className="type-section">
            <DatedText text={heading} dates={dates} />
          </h2>
          {action}
        </div>
        {lead ? (
          <p className="text-fluid-lg font-normal leading-snug text-[var(--app-text-secondary)]" data-section-lead>
            {typeof lead === "string" ? <DatedText text={lead} dates={dates} /> : lead}
          </p>
        ) : null}
      </div>
      <div className="weather-home-section-body">{children}</div>
    </section>
  );
}
