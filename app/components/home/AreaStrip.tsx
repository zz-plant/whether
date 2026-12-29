"use client";

import { ChevronDown } from "../../../packages/ui/src/icons";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { decisionAreaLabel, type DecisionArea } from "../../../lib/report/decisions/boundedDecisionRules";
import type { AreaDecision } from "../../../lib/report/home/areaDecision";
import { HOME_DECISION_PARAM, HOME_SECTIONS, parseHomeDecision, type AreaStripModel } from "../../../lib/report/home/homeSectionModel";
import type { WeekMove } from "../../../lib/report/home/weekMove";
import type { RegimeKey } from "../../../lib/regimeEngine";
import { AreaIcon, LineStateIcon } from "../ui/conceptIcons";
import { AreaDecisionPanel } from "./AreaDecisionPanel";
import { isPlainClick, recordDecision, useAreaLinks, useHomeView } from "./homeView";

/**
 * The five areas under the call, as five ruled rows (docs/design/rebuild-covenant.md,
 * one-page brief 2026-11-21): the area's number and name in the binding voice, where it
 * stands, the action that goes with it, and the one canonical line that can change that
 * standing — pause if it is running, restart when it is held.
 *
 * The action and the line used to live only in "Your decisions this week", a scroll
 * below the call, so a screenshot of the brief carried five states and no instruction.
 * They are in the row now, and since 2026-12-22 the row opens where it is, on what not to
 * say yes to, what each line takes in market terms and a note for the meeting
 * (`AreaDecisionPanel`). It was a jump two screens down, away from the lines it promised.
 * A row is one link, so the whole row is the target: with script it opens in place, and
 * without it the link loads the brief with that area open (`/?decision=hiring`).
 *
 * Rows and no boxes: a card inside the block is a list (§XXV). Numbered in the one order
 * the areas are always given, so "area 3" can be cited.
 *
 * On a phone the same rows are cards (2026-12-22, area-cards.css): one area fills the screen,
 * a swipe brings the next, and the row of five icons above keeps every standing in view. The
 * markup is one list at every width, so a screen reader and a print read what they always did.
 */
const STATE_INK = (state: AreaStripModel["cells"][number]["state"]) =>
  state === "clear" ? "text-line-clear-fg" : "text-line-crossed-fg";

/* The two reds are two standings (2026-12-22): a crossed line is the filled stamp, one that
   is only close is the outline. Both wore the same pink tint until then, so "On hold" and
   "Close to pausing" could be told apart only by reading them. */
const STATE_STAMP: Record<AreaStripModel["cells"][number]["state"], string> = {
  clear: "border-[color:var(--border-subtle)] bg-[var(--bg-nested)]/70 text-line-clear-fg",
  near: "border-[color:var(--line-crossed)] bg-transparent text-line-crossed-fg",
  crossed: "border-[color:var(--line-crossed-fill)] bg-[var(--line-crossed-fill)] text-[var(--line-crossed-on-fill)] [&_svg]:text-[var(--line-crossed-on-fill)]",
};

export function AreaStrip({
  model,
  decisions = [],
  regime,
  initialSelected,
  calibration = "",
  earlier,
}: {
  model: AreaStripModel;
  /** What opens in each row (`buildAreaDecision`); an area without one is a row that stays shut. */
  decisions?: readonly AreaDecision[];
  /** This week's conditions, which pick the runway note an open row quotes. */
  regime?: RegimeKey;
  /** The area the URL names, or the one the reader last opened: open on first paint. */
  initialSelected?: DecisionArea;
  /** " (Series A · 12–24 months runway)", after the area's name in the pasted note. */
  calibration?: string;
  /** Each moved area's standing at the earlier reading: the cell ticks from it to this week's (week-move.css). */
  earlier?: WeekMove["areas"];
}) {
  const selected = parseHomeDecision(useHomeView(HOME_DECISION_PARAM, initialSelected ?? null) ?? undefined);
  useAreaLinks({ areas: model.cells.map((cell) => cell.area) });
  const movedAreas = model.cells.filter((cell) => earlier?.[cell.area]).map((cell) => cell.area);
  const list = useRef<HTMLOListElement>(null);
  const [shown, setShown] = useState(0);
  /* The cards open on the area the reader has open: a link to it, or their last visit's. */
  const openAt = model.cells.findIndex((cell) => cell.area === selected);
  useEffect(() => {
    if (openAt > 0) showCard(list.current, openAt, "instant");
  }, [openAt]);
  return (
    <section
      id={HOME_SECTIONS.areas.id}
      data-page-section={HOME_SECTIONS.areas.id}
      data-area-strip
      tabIndex={-1}
      aria-label="Where each area stands"
      className="weather-hero-sheet focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-400"
    >
      <ul data-area-pager aria-label="Areas">
        {model.cells.map((cell, index) => (
          <li key={cell.area}>
            <a
              href={`#area-${cell.area}`}
              data-area-card-link
              data-line-state={cell.state}
              aria-label={`${decisionAreaLabel(cell.area)}: ${cell.label}`}
              aria-current={index === shown ? "true" : undefined}
              onClick={(event) => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                showCard(list.current, index, "smooth");
              }}
            >
              <AreaIcon area={cell.area} />
            </a>
          </li>
        ))}
      </ul>
      <ol
        ref={list}
        data-area-cards
        data-regime={regime}
        className="space-y-3 sm:space-y-4"
        onScroll={(event) => {
          const pane = event.currentTarget;
          setShown(Math.round((pane.scrollLeft / Math.max(1, pane.scrollWidth)) * model.cells.length));
        }}
      >
        {model.cells.map((cell, index) => {
          const decision = decisions.find((entry) => entry.area === cell.area);
          const open = Boolean(decision) && selected === cell.area;
          const panelId = `area-${cell.area}-detail`;
          return (
          <li key={cell.area} id={`area-${cell.area}`} className="max-w-none">
            <a
              href={cell.href}
              data-line-state={cell.state}
              aria-expanded={decision ? open : undefined}
              aria-controls={open ? panelId : undefined}
              onClick={(event) => {
                if (!decision || !isPlainClick(event)) return;
                event.preventDefault();
                recordDecision(open ? null : cell.area);
              }}
              className="group grid min-h-11 grid-cols-[1.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 rounded-xl py-3 text-fluid-sm leading-snug no-underline transition-colors duration-150 hover:bg-[var(--bg-nested)]/55 active:bg-[var(--bg-nested)]/80 motion-reduce:transition-none sm:-mx-4 sm:px-4 @[44rem]:grid-cols-[1.5rem_7.25rem_8.5rem_minmax(0,1fr)_auto] @[44rem]:gap-x-4"
            >
              <AreaIcon area={cell.area} data-area-emblem />
              <span aria-hidden="true" data-area-number className="mono col-start-1 row-start-1 text-xs tabular-nums text-[var(--app-text-muted)]">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span data-area-name className="col-start-2 row-start-1 font-[family-name:var(--font-display)] text-[1.25rem] font-bold leading-none tracking-[-0.015em] text-[var(--app-text)] group-hover:underline group-hover:underline-offset-4">
                {decisionAreaLabel(cell.area)}
              </span>
              <span data-area-standing className="col-start-3 row-start-1 justify-self-end @[44rem]:col-start-3 @[44rem]:justify-self-start">
                <AreaStanding cell={cell} was={earlier?.[cell.area]} order={movedAreas.indexOf(cell.area)} />
              </span>
              <span
                className={`${decision ? "pr-7 @[44rem]:pr-0 " : ""}col-span-2 col-start-2 row-start-2 space-y-1 @[44rem]:col-span-1 @[44rem]:col-start-4 @[44rem]:row-start-1`}
                data-area-copy
              >
                {cell.action ? (
                  <span className="block text-fluid-sm leading-[1.32] text-[var(--app-text)]" data-area-rule>
                    {cell.action}
                  </span>
                ) : null}
                {cell.line ? (
                  <span
                    className={`flex flex-wrap items-baseline gap-x-2 text-fluid-sm leading-[1.3] text-[var(--app-text-muted)] ${cell.action ? "pt-0.5" : ""}`.trim()}
                    data-area-line
                  >
                    <span className="font-semibold text-[var(--app-text-secondary)]">{cell.line.label}</span>
                    <span className="tabular-nums">{cell.line.text}</span>
                  </span>
                ) : null}
                {cell.holdLimit ? (
                  <span className="block text-fluid-sm leading-[1.32] text-[var(--app-text)]" data-area-hold-limit>
                    {cell.holdLimit}
                  </span>
                ) : null}
              </span>
              {decision ? (
                <span data-area-more className="col-start-3 row-start-2 inline-flex items-center gap-1 justify-self-end text-fluid-sm font-semibold text-[var(--app-text-secondary)] transition-colors duration-150 group-hover:text-[var(--app-text)] motion-reduce:transition-none @[44rem]:col-start-5 @[44rem]:row-start-1">
                  <span className="sr-only @[44rem]:not-sr-only">{open ? "Close" : "What to do"}</span>
                  <ChevronDown aria-hidden="true" className={`size-4 transition-transform duration-150 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
                </span>
              ) : null}
            </a>
            {open && decision ? (
              <div id={panelId} aria-live="polite">
                <AreaDecisionPanel decision={decision} regime={regime} calibration={calibration} />
              </div>
            ) : null}
          </li>
          );
        })}
      </ol>
    </section>
  );
}

/* A phone's cards sit side by side in one scrolling list; the wide rows have nothing to scroll. */
const showCard = (list: HTMLOListElement | null, index: number, how: "instant" | "smooth") => {
  const card = list?.children[index];
  if (!list || !(card instanceof HTMLElement) || list.scrollWidth <= list.clientWidth) return;
  const still = how === "instant" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  list.scrollTo({ left: card.offsetLeft - list.offsetLeft, behavior: still ? "instant" : "smooth" });
};

/* An area's standing. On a week it moved, the earlier standing sits over it until its
   turn, printed from an attribute so the cell's text is this week's alone. */
function AreaStanding({
  cell,
  was,
  order,
}: {
  cell: AreaStripModel["cells"][number];
  was?: NonNullable<WeekMove["areas"][AreaStripModel["cells"][number]["area"]]>;
  order: number;
}) {
  const standing = (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-0.5 text-fluid-nano font-semibold leading-tight ${STATE_STAMP[cell.state]} ${was ? "week-move-flip-new" : ""}`}>
      <LineStateIcon state={cell.state} />
      {cell.label}
    </span>
  );
  if (!was) return standing;
  const turn: CSSProperties & { "--week-move-i": number } = { "--week-move-i": order };
  return (
    <span className="relative inline-flex" style={turn} data-week-move-area={was.state}>
      <span aria-hidden="true" className={`week-move-old week-move-flip-old inline-flex items-center gap-1.5 ${STATE_INK(was.state)}`}>
        <LineStateIcon state={was.state} />
        <span className="week-move-attr" data-text={was.label} />
      </span>
      {standing}
    </span>
  );
}
