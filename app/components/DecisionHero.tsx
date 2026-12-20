import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { NO_LIVE_READING_CALL } from "../../lib/report/reportCopy";
import type { RegimeKey } from "../../lib/types";
import { REGIME_LABELS, REGIME_WEATHER_RATIONALES, getRegimePublicLabel, isRegimeKey } from "../../lib/regimePresentation";
import { TrustStrip, type TrustStripProps } from "./trustStrip";
import { ScreenshotCaption } from "./screenshotCaption";
import { ConditionIcon } from "./ui/conceptIcons";
import { DefinedTerm } from "./ui/definedTerm";
import { ReplayMoveButton } from "./home/ReplayMoveButton";
import { LineStateBand } from "./home/LineStateBand";
import type { LineStateBandModel } from "../../lib/report/home/homeSectionModel";
import type { WeekMove } from "../../lib/report/home/weekMove";
import type { HeroConfidence } from "../../lib/report/home/heroConfidence";
import { DatedText, type KnownDate } from "./ui/datedText";

type Props = {
  /**
   * The yearless dates the stamp line and the detail print ("Was Cloudy on Nov 9"), with
   * their ISO dates, so each sits in `<time dateTime>` (`DatedText`).
   */
  dates?: readonly KnownDate[];
  /** The call, as the page's heading. Absent on a read that produced no live call. */
  weeklyCall?: string;
  /** Live week navigation shares the card header instead of occupying a separate band. */
  periodControl?: ReactNode;
  /**
   * Where this reading is scaled to — the reader's stage and runway, as a chip
   * on the stamp line that opens the control which sets them (2026-10-31).
   *
   * The shared call is correctly shared: every reader gets the same evidence
   * and the same headline. What differs is the rule behind it, and the stage
   * and runway that set that rule sat 2,000px down the page, so the card read
   * as if one company's answer were everyone's. A weather reading opens with
   * the place it is for; this is that, and it is the only place on `/` the
   * choice is visible without scrolling.
   */
  location?: { label: string; href: string; hint: string };
  /**
   * The stage-and-runway panel whose summary is the `location` line (2026-12-08), so the
   * settings open in place. Printed instead of the location link when given.
   */
  calibration?: ReactNode;
  /**
   * This week's published brief, by its number ("2026-W45"), beside the week control
   * (docs/design/rebuild-covenant.md): the brief is a dated, numbered statement, and
   * the number is what a reader cites. Absent where no brief is published for the week.
   */
  briefNumber?: { label: string; href: string };
  /** The longer sentence behind the call; printed only when it says more than the call does. */
  callDetail?: string;
  regime: string;
  /** The week's direction ("Tightening this week"), printed after what the regime means. */
  direction?: string;
  /**
   * What conditions were at the earlier reading, on a reading whose conditions
   * differ from it ("Was Sunny on Aug 31"). The change is the week's news, so it
   * sits on the stamp line in the regime ink rather than in a section below.
   */
  earlier?: string;
  /**
   * Since when these conditions have held ("Since Apr 2026"), on the stamp line before
   * the direction (2026-11-03): without it a reader can't tell the week's news from the
   * standing state. Absent on a week the conditions changed, which `earlier` says.
   */
  since?: string;
  /**
   * A graphic for the card's right-hand column from `md` up: on the brief, the
   * conditions map. The card is what people screenshot, so a picture of where
   * the reading sits travels with the call. Hidden below `md`, where the card
   * must leave the decision picker on the first phone screen.
   */
  aside?: ReactNode;
  /**
   * The call's caveats in one line under it (`describeHeroConfidence`): how current
   * the sources are, what the scores leave out and what counting it would add.
   */
  confidence?: HeroConfidence | null;
  /** Freshness and confidence, drawn once under the call. Absent on an archived week, which the banner above marks. */
  trust?: Omit<TrustStripProps, "href" | "className"> | null;
  /**
   * Which reading this is, for the caption at the foot of the card. Only an
   * archived week passes one: a live card dates itself in the trust strip, and
   * an archived card has no strip, so a crop of it would otherwise carry no date.
   */
  captionDetail?: string;
  /**
   * A question this card answers, for the pages a reader reaches from search
   * (`/answers/*`, `/signals/[cluster]`). It becomes the heading, set above the
   * call, and the call becomes the answer under it — the same card the brief
   * opens on, so a search visitor meets the artifact before any explanation.
   */
  question?: string;
  /**
   * The week's exception, inside the call (2026-11-21): a hold that started since the
   * earlier reading, or a line close enough to warn about. It sat in a band above the
   * card, so the first screen opened on a box about the call before the call; the
   * one-page brief prints it under the sentence it qualifies, in the crossed line's ink.
   */
  notice?: LineStateBandModel | null;
  /**
   * The two published scores the meaning rests on, and where the rules behind
   * them are read (2026-10-31): "Funding pressure 90, risk appetite 55."
   *
   * The meaning line is the one place on the card that can join "what this
   * means" to "what it rests on", and it printed a constant — the same words
   * every Cloudy week — while the two scores lived only inside the map. A
   * reader could screenshot the weather word but not cite it. The numbers ride
   * behind the meaning as a sentence, not a second element, and `whyHref` is
   * the one click to the section that shows the change lines and what is left
   * out of the score.
   */
  reading?: {
    numbers: string;
    whyHref: string;
    /**
     * The name of the section `whyHref` opens, as its heading asks it ("Why Freezing?",
     * 2026-11-18): a link that said only "Why" or "Why this call" did not say where it
     * went. Defaults to the same question for this card's conditions.
     */
    whyLabel?: string;
    /**
     * The two current scores, each set against the
     * record (`describeConditionFacts`, 2026-11-03). When present it is the whole
     * meaning line, in place of the regime's rationale and the bare numbers.
     */
    facts?: string | null;
  };
  /**
   * The week's published brief, where it read different conditions from this
   * card: a caveat under the call, with the brief it links to. Without it a
   * reader comparing the card with /history found two answers for one week.
   */
  published?: { text: string; href: string };
  /**
   * The areas across the card: where each stands and a way to its answer. The call
   * is a sentence about every decision at once; this says which decisions it binds.
   */
  areaStrip?: ReactNode;
  /**
   * The conditions the left-out inputs would give, beside the ones published
   * (`ScoringBasis.countedRegime`), the way a forecast sets "feels like" beside the
   * temperature. Only where the two differ; `href` is the section that says why.
   */
  feelsLike?: { regime: RegimeKey; href: string };
  /** The lines this answer is bounded by, under the call: pause, resume, where the call changes. */
  lines?: ReadonlyArray<{ label: string; value: string }>;
  /**
   * The two scores as compact figures, on a phone only, under the areas (2026-11-10):
   * the number and where it stands against its pause line. From `md` the margin
   * draws both on their ruled lines (`aside`). It was the nearer score's ladder
   * alone (2026-10-27), so the score holding four areas could be the one left out.
   */
  phoneFigure?: ReactNode;
  /**
   * The week's move, on a week the conditions changed or an area changed standing
   * (`buildWeekMove`): the card replays it once on arrival, and the stamp line carries
   * the control that plays it again. The stamp turns here; the map, the ladder and the
   * area strip are passed the same model and move themselves.
   */
  move?: WeekMove | null;
  /**
   * The page's one next step, in the margin under the trust sheet (2026-12-08): on the
   * first screen from `md` up, and on a phone after the areas, ahead of the share bar
   * and the picker. The plan button sat after the areas and the picker, past the first
   * screen at every width, so a desktop reader who had read the call had no next page
   * in view. One copy, after the areas in source order, so it adds nothing to the words
   * read before them (`HOME_LOAD_BASELINE`), and the phone's tab bar already carries
   * Plan on every screen. Hidden in print; the shared image is drawn server-side.
   */
  nextStep?: ReactNode;
};

/**
 * The state tier, and nothing else: the weather word, the call as the page's
 * heading, what the word means for money in one line under it, the call's
 * longer sentence where it says more, and the trust strip. Everything the card used to carry after that —
 * the four signals, the rules by area, the lines and the flip watch, the share
 * actions — is a section of its own under it, in the order a reader asks the
 * questions. What is left fits above the fold on a phone.
 *
 * The card names its own regime so the surface and the stamp take their
 * colour from `data-regime` (tokens.css) — the same source as the copy, so
 * they cannot disagree with it.
 *
 * Two things the brief adds, because the card is what people screenshot: what
 * conditions were at the earlier reading, on the stamp line, and from `md` up a
 * graphic beside the call (the conditions map and its month-end path). Neither
 * renders unless passed, so the answer pages draw the card as before.
 */
/* The two score names in the facts line, each a tap-to-define button (2026-11-03). */
const SCORE_TERMS = [
  { name: "funding pressure", term: "tightness" },
  { name: "risk appetite", term: "risk-appetite" },
] as const;

/* The condition word, in the binding voice and the condition's own ink (typography.css,
   layout-shells.css). It was an expanded-capitals placard until 2026-11-10. */
const STAMP_CLASS =
  "type-stamp weather-tag-placard inline-flex items-center gap-2 text-[1.75rem] leading-none sm:text-[2.125rem]";

const withDefinedScores = (facts: string): ReactNode[] =>
  facts.split(/(funding pressure|risk appetite)/i).map((part, index) => {
    const match = SCORE_TERMS.find((candidate) => candidate.name === part.toLowerCase());
    return match ? (
      <DefinedTerm key={index} term={match.term}>
        {part}
      </DefinedTerm>
    ) : (
      part
    );
  });

export function DecisionHero({
  weeklyCall,
  periodControl,
  location,
  calibration,
  briefNumber,
  callDetail,
  regime,
  direction,
  earlier,
  since,
  aside,
  confidence,
  trust,
  captionDetail,
  question,
  lines,
  published,
  areaStrip,
  feelsLike,
  reading,
  phoneFigure,
  move,
  notice,
  dates,
  nextStep,
}: Props) {
  const regimeDisplay = getRegimePublicLabel(regime);
  const regimeKey = isRegimeKey(regime) ? regime : undefined;
  /* Where "Why" goes, by the question that section's heading asks. */
  const whyLabel = reading?.whyLabel ?? `Why ${regimeKey ? REGIME_LABELS[regimeKey] : regimeDisplay}?`;
  const regimeWeatherLabel = regimeKey ? REGIME_LABELS[regimeKey] : regimeDisplay;
  const call = weeklyCall ?? NO_LIVE_READING_CALL.currentCall;
  const detail = callDetail && callDetail.trim() !== call.trim() ? callDetail : undefined;
  /* When the stamp turns, as a share of the travel (week-move.css reads it). */
  const turnStyle: (CSSProperties & { "--week-move-cross": number }) | undefined = move?.conditions
    ? { "--week-move-cross": move.conditions.at }
    : undefined;

  /* "Feels like": a caveat about the reading, so the caveat's ink and mark. It was drawn
     in the other condition's colour, a second condition's hue beside this week's. */
  const feelsLikeLink = feelsLike ? (
    <Link
      href={feelsLike.href}
      data-feels-like
      className="weather-hit weather-caveat-mark text-fluid-sm font-medium text-caveat-fg underline decoration-slate-600 underline-offset-4"
    >
      Feels like <span className="font-semibold">{REGIME_LABELS[feelsLike.regime]}</span>
    </Link>
  ) : null;

  /* The week control and the brief's number: a control, and the citation it selects.
     It heads the call on every layout (2026-11-21): the one-page brief dates the
     statement before it makes it, rather than setting the date in the margin beside
     the scores. */
  const weekLine = periodControl || briefNumber ? (
    <div className="weather-hero-period flex flex-wrap items-center gap-x-3 gap-y-1 basis-full">
      {periodControl}
      {briefNumber ? (
        <Link
          href={briefNumber.href}
          data-brief-number
          className="weather-hit text-fluid-sm tabular-nums text-[var(--app-text-muted)] underline decoration-slate-600 underline-offset-4 hover:text-[var(--app-text)]"
        >
          <span className="sr-only">Published brief </span>No. {briefNumber.label}
        </Link>
      ) : null}
    </div>
  ) : null;

  /* Freshness and confidence, once, where every reading route puts them. */
  const trustStrip = trust ? (
    <TrustStrip
      {...trust}
      regime={regime}
      href="/trust"
      phoneLayout="line"
      compactLabels={Boolean(periodControl)}
      className="border-t border-[color:var(--border-faint)] pt-3 sm:pt-4"
    />
  ) : null;

  /* The block's parts, laid out two ways below: on the sky with the scores in its margin
     (the homepage), or as one column (the answer pages, which pass no margin). */
  const conditionRow = (
    <>
      {/* The kicker: the regime stamp, then what the week did — its direction
          and, on a week conditions moved, what they were. The regime's
          meaning is the line under the call, not this one: on the eyebrow it
          ran four facts together ("hard to raise · Tightening this week ·
          Was Cloudy on Sep 30") ahead of the call they lead into. */}
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
        {/* The word and what it means, as one unit (2026-12-08): as two flex items a
            phone set the meaning on a line of its own below the direction, so
            "Freezing" opened the card with nothing beside it to say what it means. */}
        <span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1" data-regime-word>
        <span className="relative inline-flex">
          {/* The earlier conditions' stamp, over this week's until the reading
              crosses the change line (week-move.css). Its word is printed from
              an attribute, so the page's text names this week's conditions once. */}
          {move?.conditions ? (
            <span
              aria-hidden="true"
              data-regime={move.conditions.from}
              data-week-move-stamp
              className={`week-move-old week-move-stamp-old ${STAMP_CLASS}`}
            >
              <ConditionIcon regime={move.conditions.from} />
              <span className="week-move-attr" data-text={REGIME_LABELS[move.conditions.from]} />
            </span>
          ) : null}
          <span className={`${STAMP_CLASS} ${move?.conditions ? "week-move-stamp-new" : ""}`}>
            {/* The weather the word names, beside it. An unknown regime prints
                its word alone: the sun it used to fall back to claimed a
                condition nobody had read. */}
            {regimeKey ? <ConditionIcon regime={regimeKey} /> : null}
            <span>{regimeWeatherLabel}</span>
          </span>
        </span>

        {/* What the word means for money, beside it, where the line under the guidance
            carries the two scores instead (2026-11-10): a returning reader met "Cloudy"
            with no gloss on the first screen once the facts took that line. */}
        {regimeKey && (reading?.facts || aside) ? (
          <span className="text-fluid-base leading-snug text-[var(--app-text-secondary)]" data-regime-gloss>
            {REGIME_WEATHER_RATIONALES[regimeKey]}
          </span>
        ) : null}
        </span>

        {since || direction || earlier ? (
          <span data-hero-delta className="text-fluid-sm font-semibold leading-snug text-[var(--app-text)]">
            {since && !earlier ? (
              <span data-conditions-since>
                <DatedText text={since} dates={dates} />
                {direction ? " · " : null}
              </span>
            ) : null}
            {direction}
            {earlier ? (
              <span className="font-semibold" style={{ color: "var(--regime-ink)" }} data-earlier-conditions>
                {/* The separator stays on the line before; a wrapped line must not open with "·". */}
                {direction ? " · " : null}<span className="whitespace-nowrap"><DatedText text={earlier} dates={dates} /></span>
              </span>
            ) : null}
            {/* In the sentence, not beside it: as a flex item it took a row of its
                own on a phone, above the call. "Feels like" too (2026-11-10), with a
                non-breaking space so a wrapped line never opens with the separator.
                The caveat's diamond is drawn turned, so its corner reaches into the
                space before it: a plain space left the dot and the diamond touching
                ("·◇") on the first screen. The padding rides on the separator, so a
                wrapped line still opens flush. */}
            {move ? <> <ReplayMoveButton since={move.since} /></> : null}
            {feelsLike ? <><span className="pe-[0.3em]">{"\u00a0·"}</span> {feelsLikeLink}</> : null}
          </span>
        ) : null}

        {feelsLike && !(since || direction || earlier) ? feelsLikeLink : null}

        {move && !(since || direction || earlier) ? <ReplayMoveButton since={move.since} /> : null}
      </div>
    </>
  );

  const heading = (
    <>
      {/* The homepage's `h1`. It was an `h2` under a visually hidden `h1`
          reading "Weekly Brief", so the one heading a crawler and a
          screen-reader user meet first said nothing this week that it did
          not say every week. The call is the page. On a page that asks a
          question, the question is the heading and the call answers it, in
          the same size and place. */}
      {question ? (
        <>
          <h1
            id="weekly-call-title"
            style={{ viewTransitionName: "page-title" }}
            className="max-w-2xl text-pretty text-fluid-lg font-semibold text-[var(--app-text-secondary)]"
          >
            {question}
          </h1>
          <p className="max-w-[50rem] text-pretty text-display font-bold leading-[1.06] tracking-[-0.018em] text-[var(--app-text)]">
            {call}
          </p>
        </>
      ) : (
        <h1
          id="weekly-call-title"
          style={{ viewTransitionName: "page-title" }}
          className="max-w-[50rem] text-balance text-display font-bold leading-[1.06] tracking-[-0.018em] text-[var(--app-text)]"
        >
          {call}
        </h1>
      )}
    </>
  );

  /* The one link to the basis (2026-12-08). Where the card says how sure it is, the link
     closes that sentence: "how sure" and "why" are one thought, and on its own line it
     was a thin row between the caveat and the areas. */
  const whyLink = reading ? (
    <Link
      href={reading.whyHref}
      data-hero-why
      className="weather-hit text-fluid-sm font-semibold leading-snug text-[var(--app-text)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--app-text-secondary)]"
    >
      {whyLabel}
    </Link>
  ) : null;
  const confidenceLine = confidence ? (
    <p className="weather-caveat-mark max-w-2xl text-pretty text-fluid-sm leading-snug text-[var(--app-text-secondary)]" data-hero-confidence>
      <span className="font-semibold text-caveat-fg">Before you act:</span> {confidence.text}
      {whyLink ? <> {whyLink}</> : null}
    </p>
  ) : null;

  const phoneScoresAndFacts = (
    <>
      {/* On a phone the two scores follow the guidance as figures, the number and where it
          stands. On the homepage the margin carries them from `md` up, and the rail's "Why
          this call" carries the link the facts line used to: printing the numbers under the
          call as well said one fact twice on the same screen (2026-11-21). */}
      {phoneFigure ? (
        <div className={aside ? "weather-hero-sky-panel md:hidden" : "md:hidden"} data-hero-phone-figure>
          {phoneFigure}
        </div>
      ) : null}

      {regimeKey && !aside ? (
        <p className={`max-w-xl text-pretty text-fluid-base leading-snug text-[var(--app-text-secondary)] ${phoneFigure ? "max-md:hidden" : ""}`.trim()} data-regime-meaning>
          {reading?.facts ? null : REGIME_WEATHER_RATIONALES[regimeKey]}
          {reading ? (
            <>
              {reading.facts ? null : " "}
              <span className="tabular-nums" data-reading-numbers>
                {reading.facts ? withDefinedScores(reading.facts) : reading.numbers}
              </span>{" "}
              <Link href={reading.whyHref} className="weather-hit text-[var(--accent-action)] underline underline-offset-4">
                Why<span className="sr-only">{` ${whyLabel.replace(/^Why\s*/, "")}`}</span>
              </Link>
            </>
          ) : null}
        </p>
      ) : null}
    </>
  );

  const bodyItems = (
    <>
      {areaStrip}

      {/* Whose rules these are, under the areas they scale (2026-11-10). It was a boxed
          chip beside the condition word, a second box on the line that names the week.
          Still the control that opens stage and runway, and it still says so in words. */}
      {/* The reader's settings open in place under the line that names them (2026-12-08). */}
      {calibration ? calibration : location ? (
        <p className="text-fluid-sm leading-snug text-[var(--app-text-muted)]">
          Rules for{" "}
          <Link
            href={location.href}
            title={location.hint}
            data-reading-location
            className="weather-hit font-medium text-[var(--app-text-secondary)] underline decoration-slate-600 underline-offset-4 hover:text-[var(--app-text)]"
          >
            <span>{location.label}</span>
            <span aria-hidden="true" className="text-[var(--app-text-muted)]"> · </span>
            <span>
              change<span className="sr-only"> stage and runway</span>
            </span>
          </Link>
        </p>
      ) : null}

      {published ? (
        <p className="weather-caveat-mark max-w-xl text-sm leading-relaxed text-caveat-fg" data-published-differs>
          {published.text}{" "}
          <Link href={published.href} className="weather-hit underline decoration-slate-600 underline-offset-4">
            Read the published brief
          </Link>
        </p>
      ) : null}

      {lines && lines.length > 0 ? (
        <dl className="grid max-w-2xl gap-x-5 gap-y-2 text-sm @lg:grid-cols-[max-content_1fr]">
          {lines.map((line) => (
            <div key={line.label} className="space-y-0.5 @lg:contents @lg:space-y-0">
              <dt className="font-semibold text-[var(--app-text-secondary)]">{line.label}</dt>
              <dd className="text-[var(--app-text)]">{line.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {detail ? (
        <div className="max-w-xl border-l-2 border-[color:var(--border-strong)] pl-3 py-0.5">
          <p className="text-sm leading-relaxed text-[var(--app-text-secondary)]"><DatedText text={detail} dates={dates} /></p>
        </div>
      ) : null}

    </>
  );

  return (
    /*
     * `id="share-ready-artifact"` lives here, on the card that actually is the
     * share-ready artifact. It used to sit on a visually hidden `h1` in
     * `app/page.tsx`, which meant the screenshot capture waited on a zero-size
     * element and the "copy weekly brief" anchor jumped to nothing.
     */
    <section
      id="share-ready-artifact"
      className="weather-hero-card relative weather-editorial-hero"
      aria-labelledby="weekly-call-title"
      data-regime={regimeKey ?? undefined}
      data-week-move={move ? "arrival" : undefined}
      style={turnStyle}
    >
      <div className="relative z-10 min-w-0 space-y-3">
        {aside ? (
          <>
            {/* The brief's two columns (2026-11-21, the approved one-page comp): one
                reading column on the left, one quiet evidence rail on the right. The
                week's statement sits on its condition in a contained block, not across
                the page: the sky is the call's ground, and the scores are the rail's,
                drawn on the page's own paper. The clouds are drawn, never read. */}
            <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,21.5rem)] md:items-start md:gap-x-6 lg:gap-x-8">
              <div className="min-w-0">
                <div className="weather-hero-sky" data-hero-sky>
                  <span aria-hidden="true" className="weather-hero-sky-clouds">
                    <span />
                    <span />
                    <span />
                    <span />
                  </span>
                  <div className="@container flex min-w-0 flex-col gap-2 sm:gap-3">
                    {weekLine}
                    {conditionRow}
                    {heading}
                    {confidenceLine}
                    {notice ? <LineStateBand model={notice} /> : null}
                    {/* The one link to the basis, under the call it explains, at every width
                        (2026-12-08). It was printed twice, in the phone's score panel and in
                        the rail from `md` up, one copy hidden at each width; once here, the
                        rail has room for the plan button without the brief growing. */}
                    {whyLink && !confidenceLine ? <span className="self-start">{whyLink}</span> : null}
                  </div>
                </div>
                <div className="@container mt-4 flex min-w-0 flex-col gap-3 sm:mt-5">
                  {bodyItems}
                  {/* The phone's two scores after the areas (2026-12-08): the first screen is
                      the call, what is on hold and when it restarts; the scores are the
                      evidence for it, under "Why" and here, a scroll below. */}
                  {phoneFigure ? (
                    <div className="weather-hero-sheet p-4 md:hidden" data-hero-phone-figure>
                      {phoneFigure}
                    </div>
                  ) : null}
                </div>
              </div>
              <aside className="weather-hero-aside mt-4 flex min-w-0 flex-col gap-4 md:mt-0">
                <div className="max-md:hidden">{aside}</div>
                {trust || reading ? (
                  <div className="weather-hero-sheet flex flex-col gap-3 p-4 sm:p-5">
                    {trust ? (
                      <TrustStrip
                        {...trust}
                        regime={regime}
                        href="/trust"
                        phoneLayout="line"
                        compactLabels={Boolean(periodControl)}
                      />
                    ) : null}
                    {reading ? (
                      <nav aria-label="Why this reading" className={`weather-hero-rail-links flex flex-wrap gap-x-5 gap-y-1 text-sm ${trust ? "border-t border-[color:var(--border-faint)] pt-3" : ""}`.trim()}>
                        {/* "Why Freezing?" is the sky's now, under the call at every width (2026-12-08). */}
                        <Link href="/history" className="weather-hit font-semibold text-[var(--app-text)] underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--app-text-secondary)]">
                          History
                        </Link>
                      </nav>
                    ) : null}
                  </div>
                ) : null}
                {nextStep ? (
                  <div data-print-hide data-hero-next-step>
                    {nextStep}
                  </div>
                ) : null}
              </aside>
            </div>
          </>
        ) : (
          <div className="@container flex min-w-0 flex-col gap-2 sm:gap-3">
            {weekLine}
            {conditionRow}
            {heading}
            {confidenceLine}
            {notice ? <LineStateBand model={notice} /> : null}
            {phoneScoresAndFacts}
            {bodyItems}
            {/* With no margin (the answer pages), the trust facts close the column as before. */}
            {trust ? trustStrip : null}
          </div>
        )}

        {/* The card is the block people screenshot and crop, so it names its
            own source inside its border. */}
        <ScreenshotCaption
          detail={captionDetail}
          className="mt-1 border-t border-[color:var(--border-faint)] pt-2.5"
        />
      </div>
    </section>
  );
}
