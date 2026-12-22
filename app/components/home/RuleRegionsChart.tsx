"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { decisionAreaLabel, type DecisionArea } from "../../../lib/report/boundedDecisionRules";
import { buildHomeDecisionCookie } from "../../../lib/report/home/homeSectionModel";
import { DECISION_CONTRACT_LABELS } from "../../../lib/report/reportCopy";
import {
  RULE_CHART_AREA_PARAM,
  RULE_CHART_COUNTED_PARAM,
  RULE_CHART_DECISION_PARAM,
  RULE_CHART_READING_PARAM,
  buildRuleChartHref,
  type RuleChartReadingKey,
} from "../../../lib/report/ruleChartParams";
import type { RuleChartArea, RuleChartReading } from "../../../lib/report/ruleRegions";
import { TabRow, type TabRowItem } from "../ui/tabRow";
import { BoundedValue } from "../ui/boundedValue";

/**
 * What the homepage's weather map can be asked (`WeatherMap.tsx`; the conditions chart's until
 * 2026-12-22): which area's pause and restart lines it draws, and which reading it opens the
 * point on. The map, the readings under it and the "Pause if" / "Restart when" lines in "What
 * would change our mind?" share one state, so an area chosen in one is chosen in all.
 *
 * The state is the URL's (§V): `?decision=` names the area, as the decision picker's does,
 * and `?reading=` the reading (`ruleChartParams.ts`; `?rule=` and `?counted=1` still open
 * theirs). The choices are links to those URLs: each works before the script loads and copies
 * as the picture it shows. Once the page is live a plain click is taken here and the URL
 * replaced rather than pushed, as the decision picker does. Choosing an area is choosing the
 * brief's decision, so it is remembered in the picker's cookie and announced to the page as a
 * `whether:decision` event, which this also hears. Where a reader drags the point is not in
 * the URL: it is a question asked in passing.
 */

/** The page event an area choice is announced with, and heard on: `detail: { area, source }`. */
const DECISION_EVENT = "whether:decision";
const SOURCE = "conditions-chart";

type RuleChartState = {
  selected: DecisionArea | null;
  /** What the chart shades: an option under the pointer or focus, else the chosen one. */
  shown: DecisionArea | null;
  select: (area: DecisionArea) => void;
  preview: (area: DecisionArea | null) => void;
  reading: RuleChartReadingKey | null;
  setReading: (reading: RuleChartReadingKey | null) => void;
  /** The link to a state of the chart, keeping the rest of the page's query. */
  hrefFor: (next: { area?: DecisionArea; reading?: RuleChartReadingKey | null }) => string;
};

const RuleChartContext = createContext<RuleChartState | null>(null);

export const useRuleChart = () => useContext(RuleChartContext);

const writeParams = (updates: Record<string, string | null>) => {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(updates)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  window.history.replaceState(window.history.state, "", url);
};

/* A click that asks for a new tab or window, or a download, is the browser's to follow. */
export const isPlainClick = (event: MouseEvent<HTMLAnchorElement>) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

const isAreaDetail = (detail: unknown): detail is { area: DecisionArea; source?: string } =>
  typeof detail === "object" && detail !== null && "area" in detail && typeof detail.area === "string";

export function RuleChartProvider({
  defaultArea,
  initialArea,
  initialReading,
  areas,
  query,
  children,
}: {
  defaultArea: DecisionArea | null;
  /** The area the URL or the remembered decision names, read on the server so the first paint shades it. */
  initialArea?: DecisionArea;
  /** The reading the URL names, null for this week's. */
  initialReading: RuleChartReadingKey | null;
  /** The areas the chart can shade: an announced area outside them is ignored. */
  areas: readonly DecisionArea[];
  /** The page's query, which every link the chart draws keeps. */
  query?: Record<string, string | undefined>;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<DecisionArea | null>(initialArea ?? defaultArea);
  /* Whether a reader chose the area: until then a reading's link leaves the decision out. */
  const [chosen, setChosen] = useState(Boolean(initialArea));
  const [previewed, setPreviewed] = useState<DecisionArea | null>(null);
  const [reading, setReadingState] = useState(initialReading);
  const select = useCallback((area: DecisionArea) => {
    setSelected(area);
    setChosen(true);
    setPreviewed(null);
    writeParams({ [RULE_CHART_DECISION_PARAM]: area, [RULE_CHART_AREA_PARAM]: null });
    document.cookie = buildHomeDecisionCookie(area);
    document.dispatchEvent(new CustomEvent(DECISION_EVENT, { detail: { area, source: SOURCE } }));
  }, []);
  /* Another part of the page choosing the decision moves the chart with it. */
  useEffect(() => {
    const follow = (event: Event) => {
      if (!(event instanceof CustomEvent) || !isAreaDetail(event.detail) || event.detail.source === SOURCE) return;
      const { area } = event.detail;
      if (!areas.includes(area)) return;
      setSelected(area);
      setChosen(true);
    };
    document.addEventListener(DECISION_EVENT, follow);
    return () => document.removeEventListener(DECISION_EVENT, follow);
  }, [areas]);
  const setReading = useCallback((next: RuleChartReadingKey | null) => {
    setReadingState(next);
    writeParams({ [RULE_CHART_READING_PARAM]: next, [RULE_CHART_COUNTED_PARAM]: null });
  }, []);
  const hrefFor = useCallback(
    (next: { area?: DecisionArea; reading?: RuleChartReadingKey | null }) =>
      buildRuleChartHref(query, {
        area: next.area ?? (chosen ? selected : null),
        reading: next.reading === undefined ? reading : next.reading,
      }),
    [query, selected, chosen, reading],
  );
  const value = useMemo<RuleChartState>(
    () => ({ selected, shown: previewed ?? selected, select, preview: setPreviewed, reading, setReading, hrefFor }),
    [selected, previewed, select, reading, setReading, hrefFor],
  );
  return <RuleChartContext.Provider value={value}>{children}</RuleChartContext.Provider>;
}

/* A row of choices: its question, then the choices as links, the current one marked. */
function ChoiceRow({ id, question, items }: { id: string; question: string; items: readonly TabRowItem[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <p className="text-fluid-sm font-semibold text-slate-200" id={id}>
        {question}
      </p>
      {/* A control, not navigation, but it changes the URL, so a shared link opens on the
          picture the sender was reading (the phase map's window chooser does the same).
          Plain anchors: the script reads the URL it lands on. */}
      <TabRow variant="pill" linkKind="anchor" aria-labelledby={id} items={items} />
    </div>
  );
}

/**
 * Which reading the chart plots: this week's, or one of the others the server scored
 * (`RuleChartReading`). Only where there is another to plot.
 */
export function RuleChartReadings({ readings, moved = false }: { readings: readonly Pick<RuleChartReading, "key" | "label" | "name">[]; /** A reader has dragged the point off every one of these. */ moved?: boolean }) {
  const state = useRuleChart();
  if (!state || readings.length === 0) return null;
  const choices: Array<{ key: RuleChartReadingKey | null; label: string; name?: string }> = [
    { key: null, label: "This week" },
    ...readings,
  ];
  return (
    <div data-reading-choices="">
      <ChoiceRow
        id="rule-chart-reading-label"
        question="Or start from"
        items={choices.map((choice) => ({
          key: choice.key ?? "this-week",
          href: state.hrefFor({ reading: choice.key }),
          label: choice.label,
          current: !moved && choice.key === state.reading,
          /* "After two" in full for a listener who meets it alone; only where the full name
             starts with the words shown, so a spoken "After two" still finds it (WCAG 2.5.3). */
          "aria-label": choice.name && choice.name !== choice.label && choice.name.startsWith(choice.label) ? choice.name : undefined,
          "data-reading": choice.key ?? "this-week",
          onClick: (event) => {
            if (!isPlainClick(event)) return;
            event.preventDefault();
            state.setReading(choice.key);
          },
        }))}
      />
    </div>
  );
}

/** The guidance's pause or restart line, or both, as the section has always printed them. */
export function RuleLines({
  pauseLine,
  resumeLine,
  area,
}: {
  pauseLine?: string;
  resumeLine?: string;
  /** Names the area in each label when the lines are not the guidance's lead rule's. */
  area?: DecisionArea;
}) {
  if (!pauseLine && !resumeLine) return null;
  const areaName = area ? decisionAreaLabel(area) : null;
  return (
    <div className="space-y-2" data-rule-lines={area ?? "lead"}>
      <dl className="space-y-3 text-fluid-sm">
        {pauseLine ? (
          <div className="space-y-0.5">
            <dt className="font-semibold text-slate-200">{areaName ? `${areaName} pauses if` : DECISION_CONTRACT_LABELS.threshold.pauseIf}</dt>
            <dd className="text-slate-300"><BoundedValue>{pauseLine}</BoundedValue></dd>
          </div>
        ) : null}
        {resumeLine ? (
          <div className="space-y-0.5">
            <dt className="font-semibold text-slate-200">{areaName ? `${areaName} restarts when` : DECISION_CONTRACT_LABELS.reversal.resumeWhen}</dt>
            <dd className="text-slate-300"><BoundedValue>{resumeLine}</BoundedValue></dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

/**
 * The lines beside the chart, for the chosen area: the guidance's own sentences for its
 * lead area, as before; another area's own rule otherwise, on the side that can change it
 * (its restart while it is paused, its pause otherwise), as the rules table prints it.
 */
export function RuleChartLines({
  areas,
  defaultArea,
  pauseLine,
  resumeLine,
}: {
  areas: readonly Pick<RuleChartArea, "area" | "pauseLine" | "resumeLine" | "held">[];
  defaultArea: DecisionArea | null;
  /** The guidance's lines, as the section printed them before the chart could choose. */
  pauseLine?: string;
  resumeLine?: string;
}) {
  const state = useRuleChart();
  const chosen = state?.selected && state.selected !== defaultArea
    ? areas.find((candidate) => candidate.area === state.selected)
    : undefined;
  if (!chosen) return <RuleLines pauseLine={pauseLine} resumeLine={resumeLine} />;
  return (
    <RuleLines
      area={chosen.area}
      pauseLine={chosen.held ? undefined : chosen.pauseLine}
      resumeLine={chosen.held ? chosen.resumeLine : undefined}
    />
  );
}
