"use client";

import Link from "next/link";
import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { classifyRegime } from "../../../lib/regimeEngineCore";
import { decisionAreaLabel, type DecisionArea } from "../../../lib/report/decisions/boundedDecisionRules";
import { areaChangesAt, describeAreaChanges, type Scores } from "../../../lib/report/decisions/ruleStates";
import type { NearLineRecord } from "../../../lib/report/home/nearLineRecord";
import type { RuleChartArea, RuleChartModel, RuleChartReading } from "../../../lib/report/decisions/ruleRegions";
import type { RegimeKey } from "../../../lib/types";
import { formatShortRate } from "../../../lib/report/scores/fedSteps";
import { getRegimePublicLabel } from "../../../lib/regimePresentation";
import { ClipboardActionRow } from "../clipboardActionRow";
import { AreaIcon, ConditionIcon } from "../ui/conceptIcons";
import { Fold } from "../ui/fold";
import { getClipboardUiState, useClipboardCopy } from "../useClipboardCopy";
import { RuleChartReadings, isPlainClick, useRuleChart } from "./RuleRegionsChart";

/**
 * The weather map (2026-12-22): the two scores as one place under four skies, with the path
 * the year took to get there, open on the page. A reader drags the point, or pulls either
 * score, and the condition and what would pause or restart answer as they move. It was a small
 * chart behind "Explore the chart", inside another fold.
 *
 * At rest it repeats nothing (2026-12-23): the scores are the sky's, and where each area stands
 * is its row's, so the figures, the condition and the areas' answer show once a point is moved.
 * It listed all five areas with their standing under the scores until then, the third such list
 * on the page.
 *
 * Easier is up and to the right, as on every drawing on the site. The map is a picture with
 * no text alternative of its own to keep in step: the two sliders are the same two numbers
 * for a keyboard or a screen reader, and everything the point changes is said in the words
 * beside it. A point a reader moves is a question, never a reading: the word over it says
 * "If", this week's stays drawn where it is, and nothing is saved.
 *
 * Areas are judged with the predicates the server judged this week with (`ruleStates.ts`).
 */
export type WeatherMapProps = {
  scores: Scores;
  /** This week's published condition. */
  regime: RegimeKey;
  /** The two lines conditions change at. */
  lines: Scores;
  areas: readonly RuleChartArea[];
  readings: readonly RuleChartReading[];
  /** The month-ends that led here, oldest first. */
  trail: ReadonlyArray<Scores & { label: string; month: string }>;
  trailCaveat?: string | null;
  rates: RuleChartModel["fundingPressureRates"];
  nearLine: NearLineRecord | null;
  /** "This week", or the archived month's name. */
  readingName: string;
};

const CORNERS: ReadonlyArray<{ regime: RegimeKey; corner: string }> = [
  { regime: "VOLATILE", corner: "top left" },
  { regime: "EXPANSION", corner: "top right" },
  { regime: "SCARCITY", corner: "bottom left" },
  { regime: "DEFENSIVE", corner: "bottom right" },
];

const clamp = (value: number) => Math.round(Math.min(100, Math.max(0, value)));

/* A smooth line through the month-ends (Catmull-Rom as cubics), in the map's own 0 to 100. Each
   bend is held inside the two months it joins, so the line never visits a score no month had. */
const pathThrough = (points: ReadonlyArray<{ x: number; y: number }>) => {
  const at = (index: number) => points[Math.min(points.length - 1, Math.max(0, index))] ?? { x: 0, y: 0 };
  return points
    .map((point, index) => {
      if (index === 0) return `M${point.x} ${point.y}`;
      const [before, from, after] = [at(index - 2), at(index - 1), at(index + 1)];
      const held = (value: number, one: number, two: number) => Math.round(Math.min(Math.max(value, Math.min(one, two)), Math.max(one, two)) * 10) / 10;
      const control = (a: number, b: number, sign: number, base: number, end: number) => held(base + (sign * (b - a)) / 7, base, end);
      return `C${control(before.x, point.x, 1, from.x, point.x)} ${control(before.y, point.y, 1, from.y, point.y)} ${control(from.x, after.x, -1, point.x, from.x)} ${control(from.y, after.y, -1, point.y, from.y)} ${point.x} ${point.y}`;
    })
    .join("");
};

/* Which side of the point its name sits on, so the name clears the word in each corner. */
const nameSide = ({ tightness, riskAppetite }: Scores) =>
  tightness > 75 ? "above" : tightness < 20 && riskAppetite > 65 ? "left" : tightness < 20 && riskAppetite < 35 ? "right" : "below";

const at = (scores: Scores) => ({ left: `${scores.riskAppetite}%`, top: `${scores.tightness}%` });

function ScoreSlider({ label, value, better, today, onChange }: { label: string; value: number; better: "higher" | "lower"; today: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <div className="weather-map-slider">
      <span className="flex items-baseline justify-between gap-3 text-fluid-sm">
        <label htmlFor={id} className="font-semibold">{label}</label>
        {/* The published score is the sky's to say; a slider prints a number only once it is moved. */}
        <span className="tabular-nums text-[var(--app-text-muted)]">
          {value === today ? `${better} is better` : <><b className="text-[var(--app-text)]">{value}</b> instead of {today}</>}
        </span>
      </span>
      <span className="flex items-center gap-3">
        <input id={id} type="range" min={0} max={100} step={1} value={value} onChange={(event) => onChange(Number(event.target.value))} aria-valuetext={value === today ? `${value}, as published` : `${value}, published at ${today}`} />
      </span>
    </div>
  );
}

const NEAR_LINE_QUESTION = "How often did conditions change within three months?";

/** Two counts as bars on one scale: months this close to a line, and the rest. */
function NearLineCount({ record }: { record: NearLineRecord }) {
  const rows = [
    { key: "near", label: `Within ${record.points} points of a line`, ...record.near },
    { key: "far", label: "Farther away", ...record.far },
  ];
  return (
    <Fold tone="inline" className="text-fluid-sm" summary={NEAR_LINE_QUESTION} data-near-line-record>
    <figure className="weather-map-count pt-3" aria-label={NEAR_LINE_QUESTION}>
      <dl>
        {rows.map(({ key, label, changed, total }) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>
              <span aria-hidden="true" className="weather-map-count-bar"><i style={{ width: `${Math.round((changed / Math.max(1, total)) * 100)}%` }} /></span>
              <span className="tabular-nums">{changed} of {total} months</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-fluid-sm text-[var(--app-text-muted)]">Every month since {record.since}, scored with today’s formula. This week is {record.today === 1 ? "1 point" : `${record.today} points`} from a line. These are past months, and they don’t predict this one.</p>
    </figure>
    </Fold>
  );
}

export function WeatherMap({ scores, regime, lines, areas, readings, trail, trailCaveat, rates, nearLine, readingName }: WeatherMapProps) {
  const state = useRuleChart();
  const plane = useRef<HTMLDivElement>(null);
  const [moved, setMoved] = useState<Scores | null>(null);
  const { status, error, activeTarget, copiedTarget, copyToClipboard } = useClipboardCopy({ commitment: null });
  const plotted = readings.find((reading) => reading.key === state?.reading) ?? null;
  const point: Scores = moved ?? plotted ?? scores;
  const asked = point.tightness !== scores.tightness || point.riskAppetite !== scores.riskAppetite;
  const landing = asked ? classifyRegime(point.tightness, point.riskAppetite, { tightnessRegime: lines.tightness, riskAppetiteRegime: lines.riskAppetite }) : regime;
  const rules = areas.map((entry) => entry.lines);
  const shown = areas.find((candidate) => candidate.area === state?.selected) ?? areas[0] ?? null;
  const rateAt = new Map((rates?.values ?? []).map((entry) => [entry.value, entry.rate]));

  const move = (next: Scores) => {
    if (state?.reading) state.setReading(null);
    setMoved({ tightness: clamp(next.tightness), riskAppetite: clamp(next.riskAppetite) });
  };
  const reset = () => {
    setMoved(null);
    if (state?.reading) state.setReading(null);
  };
  const follow = (event: ReactPointerEvent<HTMLElement>) => {
    const box = plane.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    move({ tightness: ((event.clientY - box.top) / box.height) * 100, riskAppetite: ((event.clientX - box.left) / box.width) * 100 });
  };

  const edges = shown
    ? (["pause", "resume"] as const).flatMap((side) =>
        shown.regions[side].edges.map((edge) => ({ ...edge, side, key: `${side}-${edge.metric}-${edge.value}-${edge.span.join("-")}` })))
    : [];
  const steps = trail.map((month) => ({ ...month, x: month.riskAppetite, y: month.tightness }));
  const path = steps.length > 0 ? pathThrough([...steps, { x: scores.riskAppetite, y: scores.tightness }]) : null;
  const answer = plotted && !moved ? plotted.answer : asked ? `${describeAreaChanges(areaChangesAt(rules, scores, point))}.` : null;

  return (
    <div className="weather-map" data-weather-map data-asked={asked ? "" : undefined}>
      <div className="weather-map-picture">
        <p aria-hidden="true" className="weather-map-axis"><span>↑ Money gets cheaper</span><span>Investors take more risk →</span></p>
        <div
          ref={plane}
          aria-hidden="true"
          className="weather-map-plane"
          onClick={(event) => {
            /* A tap on the map asks about that place. The handle's own drag ends in a click on it, which is not one. */
            if (event.target instanceof Element && event.target.closest("[data-map-handle]")) return;
            const box = event.currentTarget.getBoundingClientRect();
            move({ tightness: ((event.clientY - box.top) / box.height) * 100, riskAppetite: ((event.clientX - box.left) / box.width) * 100 });
          }}
        >
          {CORNERS.map(({ regime: corner, corner: place }) => {
            const [vertical, side] = place.split(" ");
            const height = vertical === "top" ? lines.tightness : 100 - lines.tightness;
            const width = side === "left" ? lines.riskAppetite : 100 - lines.riskAppetite;
            return (
              <div key={corner} data-regime={corner} data-corner={place} data-here={corner === landing ? "" : undefined} className="weather-map-sky" style={{ [vertical === "top" ? "top" : "bottom"]: 0, [side === "left" ? "left" : "right"]: 0, width: `${width}%`, height: `${height}%` }}>
                <span className="weather-map-word"><ConditionIcon regime={corner} />{getRegimePublicLabel(corner)}</span>
              </div>
            );
          })}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="weather-map-lines">
            {edges.map((edge) =>
              edge.metric === "tightness"
                ? <line key={edge.key} data-side={edge.side} x1={edge.span[0]} x2={edge.span[1]} y1={edge.value} y2={edge.value} />
                : <line key={edge.key} data-side={edge.side} x1={edge.value} x2={edge.value} y1={edge.span[0]} y2={edge.span[1]} />)}
            {path ? <><path d={path} className="weather-map-path-casing" /><path d={path} className="weather-map-path" /></> : null}
            {asked ? <line x1={scores.riskAppetite} y1={scores.tightness} x2={point.riskAppetite} y2={point.tightness} className="weather-map-lead" /> : null}
          </svg>
          {edges.map((edge) => {
            const rate = edge.metric === "tightness" ? rateAt.get(edge.value) : undefined;
            const words = `${edge.side === "pause" ? "pauses" : "restarts"} at ${edge.value}${rate === undefined ? "" : ` (${formatShortRate(rate)})`}`;
            return <span key={edge.key} className="weather-map-line-name" data-side={edge.side} data-metric={edge.metric} style={edge.metric === "tightness" ? { top: `${edge.value}%` } : { left: `${edge.value}%` }}>{words}</span>;
          })}
          {steps.map((month, index) => (
            <span key={month.month} className="weather-map-month" data-month={month.month} data-first={index === 0 ? "" : undefined} style={at(month)} title={`${month.label}: funding pressure ${month.tightness}, risk appetite ${month.riskAppetite}`}>
              {index === 0 ? <span>{month.label}</span> : null}
            </span>
          ))}
          {asked ? <span className="weather-map-today" style={at(scores)} /> : null}
          <span
            data-map-handle
            data-name={nameSide(point)}
            className="weather-map-handle"
            style={at(point)}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) follow(event);
            }}
          >
            <span>{asked ? "What if" : readingName}</span>
          </span>
        </div>
        {shown ? (
          <p className="weather-map-key text-fluid-sm text-[var(--app-text-muted)]">
            <AreaLines areas={areas} shown={shown.area} />
            <span><i data-side="pause" /> Pauses</span>
            <span><i data-side="resume" /> Restarts</span>
            {trail.length > 0 ? <span><i data-side="path" /> <Link href="/history" className="weather-hit underline underline-offset-4">Month-ends</Link> since {trail[0]?.label}</span> : null}
            {rates && edges.some((edge) => edge.metric === "tightness" && rateAt.has(edge.value)) ? <span>In brackets, the {rates.name}</span> : null}
          </p>
        ) : null}
        {shown?.note ? <p className="text-fluid-sm text-[var(--app-text-muted)]" data-rule-note>{shown.note}</p> : null}
        {trailCaveat ? <p className="weather-caveat-mark text-fluid-sm text-caveat-fg">{trailCaveat}</p> : null}
      </div>

      <div className="weather-map-answer" data-regime={landing}>
        <div className="space-y-4">
          <ScoreSlider label="Funding pressure" value={point.tightness} better="lower" today={scores.tightness} onChange={(tightness) => move({ ...point, tightness })} />
          <ScoreSlider label="Risk appetite" value={point.riskAppetite} better="higher" today={scores.riskAppetite} onChange={(riskAppetite) => move({ ...point, riskAppetite })} />
        </div>
        {/* Under the sliders, so nothing moves from under a hand that is pulling one. */}
        {asked ? (
          <p className="weather-map-verdict" data-map-verdict>
            <span className="text-fluid-sm text-[var(--app-text-muted)]">If the scores were here</span>
            <span className="weather-map-condition"><ConditionIcon regime={landing} />{getRegimePublicLabel(landing)}</span>
          </p>
        ) : null}
        <p className="text-fluid-base empty:hidden" data-reading-answer aria-live="polite">{answer}</p>
        {readings.length > 0 ? <div onClickCapture={() => setMoved(null)}><RuleChartReadings readings={readings} moved={Boolean(moved)} /></div> : null}
        <div className="flex flex-wrap items-center gap-3">
          {asked && readings.length === 0 ? <button type="button" className="weather-button weather-pill" onClick={reset}>Back to the actual scores</button> : null}
          {state ? (
            <ClipboardActionRow
              label="Copy link"
              state={getClipboardUiState("chart-link", { status, error, activeTarget, copiedTarget })}
              buttonVariant="pill"
              compact
              onClick={() => {
                void copyToClipboard(new URL(state.hrefFor({}), window.location.origin).toString(), "chart-link");
              }}
              showStatus
              statusClassName="sr-only"
              statusMessages={{ copied: "Link to this map copied" }}
              buttonProps={{ "aria-label": "Copy link to this map", "data-copy-chart-link": "" }}
            />
          ) : null}
        </div>
      </div>

      {nearLine ? <NearLineCount record={nearLine} /> : null}
    </div>
  );
}

const possessive = (name: string) => (name.endsWith("s") ? `${name}’` : `${name}’s`);

/* Which area's lines the map draws: the five icons the rows carry, as links, so a choice works
   before any script and can be shared. Only the chosen one prints its name. */
function AreaLines({ areas, shown }: { areas: readonly RuleChartArea[]; shown: DecisionArea }) {
  const state = useRuleChart();
  const name = decisionAreaLabel(shown);
  if (!state) return <span>{possessive(name)} lines</span>;
  return (
    <span className="weather-map-lines-for">
      {areas.map(({ area }) => (
        <a
          key={area}
          href={state.hrefFor({ area })}
          data-map-lines={area}
          aria-label={`Draw ${possessive(decisionAreaLabel(area))} lines`}
          aria-current={area === shown ? "true" : undefined}
          title={decisionAreaLabel(area)}
          onClick={(event) => {
            if (!isPlainClick(event)) return;
            event.preventDefault();
            state.select(area);
          }}
        >
          <AreaIcon area={area} />
        </a>
      ))}
      <span aria-hidden="true">{name}</span>
    </span>
  );
}
