import Link from "next/link";
import { HomeSection } from "./HomeSection";
import { LastTimeCallChangedCard } from "./LastTimeCallChangedCard";
import { MonthStrip } from "../history/monthStrip";
import { SpellLengthPlot } from "./SpellLengthPlot";
import { HOME_SECTIONS, type HomeQuestion } from "../../../lib/report/home/homeSectionModel";
import { DatedText } from "../ui/datedText";
import type { LastTimeCallChanged, SpellLengthPlot as SpellLengthPlotModel } from "../../../lib/report/history/lastTimeCallChanged";

/**
 * "Has this happened before?", seventh (2026-10-09): on a week conditions changed,
 * the last time they moved the same way and where the scores stood three months on;
 * on every week, how long these conditions lasted before (2026-10-13) and the
 * last turns in the record as links. It was an h3 inside the
 * picker on a first visit and a card under "What would change this guidance" for
 * everyone else, so the page answered the question twice in two places.
 *
 * The record drawn, not only counted (2026-10-21): every month-end since 2012 as
 * one band in its weather, the strip /history opens on. The sentences under it
 * say how long a spell lasts and where the last turns were; the band shows both
 * at once, and shows how rarely conditions change, which no sentence here says.
 */
export function RecordSection({
  lastTime,
  callChangeLines,
  turningPoints,
  spellLengths,
  record,
  comparisons,
  query,
  question,
}: {
  lastTime: LastTimeCallChanged | null;
  /** Every change the card offers, for switching in place (`findCallChangeComparisons`). */
  comparisons?: { byKey: Readonly<Record<string, LastTimeCallChanged>>; defaultKey: string } | null;
  /** The page's query, for the card's compare links (`?compare=`). */
  query?: Readonly<Record<string, string | undefined>>;
  callChangeLines: { tightness: number; riskAppetite: number };
  turningPoints: readonly { label: string; href: string }[];
  /**
   * How long these conditions lasted before (`describeSpellLengths`): its lead heads the
   * section, and its plot draws every stretch beside the sentences. Null on an archived view.
   */
  spellLengths?: { lead: string; rest: string; plot?: SpellLengthPlotModel | null } | null;
  /** Every month-end on record, for the band; left out of an archived view, whose record would end at its month. */
  record?: readonly { recordDate: string; regime: string; tightness?: number; riskAppetite?: number }[];
  /** The heading and its answer (`buildHomeQuestions`): the spell lengths' lead, which the JSON-LD quotes. */
  question?: HomeQuestion | null;
}) {
  if (!lastTime && turningPoints.length === 0 && !spellLengths && !record?.length) return null;
  return (
    /* The answer leads (2026-10-27): this spell beside the earlier ones, over the band
       that is its evidence. It sat under the band and a sampling note, so a frame of
       the section showed the band and the question, and the answer was a scroll away. */
    <HomeSection id={HOME_SECTIONS.record.id} heading={question?.question ?? HOME_SECTIONS.record.heading} lead={question?.answer ?? spellLengths?.lead}>
      {lastTime ? <LastTimeCallChangedCard record={lastTime} comparisons={comparisons} callChangeLines={callChangeLines} query={query} /> : null}
      {/* Every stretch by how long it lasted (2026-11-18), with the months under each
          condition on its rows: the count the key printed, so the key is not printed too. */}
      {spellLengths?.plot ? (
        <SpellLengthPlot plot={spellLengths.plot} />
      ) : record && record.length > 0 ? (
        <>
          {/* The count under each condition; the band itself is the frame's now, under the
              navigation, and a second strip here drew the record twice (2026-11-10). */}
          {/* No sampling note under the counts (2026-11-11): the record band's own caption
              says its fields are month-end readings, a scroll above. */}
          <MonthStrip entries={record} band={false} />
        </>
      ) : null}
      {/* How long spells last beside the last few changes, wherever the column holds
          two at 20rem: two short answers that stacked under a full-width band left
          half a laptop screen empty. */}
      <div className="weather-switch items-start gap-x-8 gap-y-4 [--col-min:20rem]">
        {spellLengths?.rest ? <p className="max-w-[60ch] text-fluid-sm leading-relaxed text-slate-300">{spellLengths.rest}</p> : null}
        {/* A line of links that wraps: each reaches up 2px, short of the words on the line
            above (`--weather-hit-up`, controls.css), whose link boxes end about 3px over it. */}
        {turningPoints.length > 0 ? (
          <p className="max-w-[60ch] text-fluid-sm leading-relaxed text-slate-300 [--weather-hit-up:2px]">
            Last changes:{" "}
            {turningPoints.map((point, index) => (
              <span key={point.href}>
                {index > 0 ? " · " : null}
                <Link href={point.href} className="weather-hit text-sky-300 underline decoration-sky-700 underline-offset-4 hover:text-sky-200">
                  <DatedText text={point.label} />
                </Link>
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </HomeSection>
  );
}
