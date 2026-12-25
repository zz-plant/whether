"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { toMonthKey } from "../../../lib/monthCursor";
import { REGIME_LABELS, REGIME_WEATHER_RATIONALES } from "../../../lib/regimePresentation";
import type { SkyTravelRecord } from "../../../lib/report/home/skyTravel";
import { buildSkyWeather, type SkyWeather } from "../../../lib/report/home/skyWeather";
import { decodeRecordBandMonth, recordBandMonthAt, recordBandMonthCount } from "../../../lib/report/history/recordBandCodec";
import type { RegimeKey } from "../../../lib/types";
import { followPageMonth, setPageMonth } from "../monthCursor";
import { ConditionIcon } from "../ui/conceptIcons";
import { LivingSky } from "./livingSky";

const MONTH = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** A call past this many characters steps the headline's size down once (forecast.css). */
const lengthOf = (characters: number) => (characters > 88 ? "long" : undefined);

/** One month of the record, as the sky says it. */
const readMonth = (record: SkyTravelRecord, index: number) => {
  const reading = decodeRecordBandMonth(record.months, index);
  if (!reading) return null;
  const { year, month } = recordBandMonthAt(record.first, index);
  return {
    ...reading,
    year,
    month,
    label: MONTH.format(new Date(Date.UTC(year, month - 1, 1))),
    call: record.calls[Number.parseInt(record.callOf[index] ?? "0", 36)] ?? "",
  };
};

/** The record's stretches of one condition, each as long as it lasted. */
const stretchesOf = (record: SkyTravelRecord) => {
  const stretches: { regime: RegimeKey; from: number; months: number }[] = [];
  for (let index = 0; index < recordBandMonthCount(record.months); index += 1) {
    const regime = decodeRecordBandMonth(record.months, index)?.regime;
    const last = stretches.at(-1);
    if (!regime) continue;
    if (last?.regime === regime) last.months += 1;
    else stretches.push({ regime, from: index, months: 1 });
  }
  return stretches;
};

/**
 * The homepage's first screen, and the way back through the record from it (2026-12-22).
 *
 * The slider at its foot runs from January 1990 to this week. Drag it, and the sky, the
 * condition, the headline and the two scores are that month's, in this week's own places.
 * They are readings scored with today's formula, and a line says so for as long as a past
 * month shows: nobody was sent that call at the time. Letting go keeps the month, so it can
 * be read and opened. "Back to this week", Escape or the slider's right end returns.
 *
 * This week's words are the server's and stay in the page, unseen while a month shows, so the
 * heading, the links and the share card's markup are never this component's to rebuild. The
 * month is the page's (`setPageMonth`), so the map below marks it too.
 */
export function HeroSky({
  weather,
  travel,
  callLength,
  period,
  notices,
  call,
  scores,
  next,
}: {
  weather?: SkyWeather;
  travel?: SkyTravelRecord;
  callLength: number;
  period: ReactNode;
  notices?: ReactNode;
  call: ReactNode;
  scores: ReactNode;
  next?: ReactNode;
}) {
  const months = travel ? recordBandMonthCount(travel.months) : 0;
  const [index, setIndex] = useState(months);
  const month = travel && index < months ? readMonth(travel, index) : null;

  const go = (to: number) => {
    const at = Math.min(Math.max(to, 0), months);
    setIndex(at);
    const visited = travel && at < months ? recordBandMonthAt(travel.first, at) : null;
    setPageMonth(visited ? toMonthKey(visited.year, visited.month) : null);
  };

  /* Escape lets go of the page's month (KeyboardShortcuts.tsx), and the sky goes with it. */
  useEffect(() => followPageMonth((held) => {
    if (!held) setIndex(months);
  }), [months]);

  const sky = month
    ? buildSkyWeather({ regime: month.regime, tightness: month.tightness, riskAppetite: month.riskAppetite, recordDate: "" })
    : null;
  /* This week's words keep their place while a month shows, so the slider stays under the finger. */
  const week = month ? "invisible" : "";
  const text = month
    ? `${month.label}, ${REGIME_LABELS[month.regime]}, funding pressure ${month.tightness}, risk appetite ${month.riskAppetite}`
    : "This week";

  return (
    <div
      className="weather-hero-sky"
      data-hero-sky
      data-regime={month?.regime}
      data-sky-month={month ? toMonthKey(month.year, month.month) : undefined}
    >
      {weather ? <LivingSky weather={sky ? { ...sky, seed: weather.seed } : weather} /> : null}
      <div className="weather-sky-frame @container">
        <div className="weather-sky-stack">
          <div className={`${week} flex flex-col gap-3`}>
            {period}
            {notices ? <div className="weather-sky-notices">{notices}</div> : null}
          </div>
          {month ? (
            <div className="weather-hero-period flex flex-wrap items-center gap-x-4 gap-y-1">
              <p className="text-fluid-base font-semibold">{month.label}</p>
              <button type="button" className="weather-sky-link weather-hit" onClick={() => go(months)}>Back to this week</button>
            </div>
          ) : null}
        </div>
        <div className="weather-sky-stack flex-1">
          <div className={`${week} weather-sky-call`} data-call-length={lengthOf(callLength)}>{call}</div>
          {month ? (
            <div className="weather-sky-call" data-call-length={lengthOf(month.call.length)}>
              <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <span className="type-stamp weather-tag-placard inline-flex items-center gap-2 leading-none">
                  <ConditionIcon regime={month.regime} />
                  <span>{REGIME_LABELS[month.regime]}</span>
                </span>
                <span className="text-fluid-base leading-snug">{REGIME_WEATHER_RATIONALES[month.regime]}</span>
              </p>
              <p className="text-display text-balance font-bold" data-sky-month-call>{month.call}</p>
            </div>
          ) : null}
        </div>
        <div className="weather-sky-stack">
          <div className={`${week} weather-sky-foot`}>
            {scores}
            {next}
          </div>
          {month ? (
            <div className="weather-sky-foot">
              <dl className="weather-sky-scores">
                <div>
                  <dt>Funding pressure <span className="block">lower is better</span></dt>
                  <dd className="type-figure">{month.tightness}</dd>
                </div>
                <div>
                  <dt>Risk appetite <span className="block">higher is better</span></dt>
                  <dd className="type-figure">{month.riskAppetite}</dd>
                </div>
              </dl>
              <p className="weather-sky-then">
                {travel && toMonthKey(month.year, month.month) < travel.firstBrief.key
                  ? `Scored with today’s formula. Our first brief came out in ${travel.firstBrief.label}, and nobody was sent this at the time.`
                  : "This is the end of the month, scored with today’s formula."}{" "}
                <Link href={`/?month=${month.month}&year=${month.year}`} className="weather-sky-link weather-hit">Open {month.label}</Link>
              </p>
            </div>
          ) : null}
        </div>
        {travel ? (
          <div className="weather-sky-travel" data-sky-travel data-print-hide>
            <span aria-hidden="true">{travel.first.slice(0, 4)}</span>
            <span className="weather-sky-track">
              <span aria-hidden="true">
                {stretchesOf(travel).map((stretch) => (
                  <span key={stretch.from} data-regime={stretch.regime} style={{ flexGrow: stretch.months }} />
                ))}
              </span>
              <input
                type="range"
                min={0}
                max={months}
                value={index}
                aria-label={`Go back through the record, to ${travel.first.slice(0, 4)}`}
                aria-valuetext={text}
                onChange={(event) => go(Number(event.target.value))}
                onKeyDown={(event) => {
                  if (event.key === "Escape") go(months);
                }}
              />
            </span>
            <span aria-hidden="true">This week</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
