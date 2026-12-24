import assert from "node:assert/strict";
import { describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";

import { RuleChartProvider } from "../../../../app/components/home/RuleRegionsChart";
import { WeatherMapSection } from "../../../../app/components/home/WeatherMapSection";
import { WhatWouldChangeSection } from "../../../../app/components/home/WhatWouldChangeSection";
import { WhyConditionsSection } from "../../../../app/components/home/WhyConditionsSection";
import { AreaTable } from "../../../../app/components/ui/areaTable";
import { RuleRegionMap } from "../../../../app/components/ui/ruleRegionMap";
import { AreaStateHistory } from "../../../../app/operate/components/areaStateHistory";
import { PlanLinesForm } from "../../../../app/operate/components/planLinesForm";
import { buildAreaRows } from "../../../../app/operate/areaRows";
import { planLinesFromRules } from "../../../../lib/alert/planLines";
import { buildCanonicalBoundedDecisionRules, type DecisionArea } from "../../../../lib/report/decisions/boundedDecisionRules";
import type { RuleChartReadingKey } from "../../../../lib/report/decisions/ruleChartParams";
import { buildActionStripItems } from "../../../../lib/report/decisions/operatingCalls";
import {
  buildAreaStateHistory,
  buildRuleChartModel,
  buildRuleRegions,
  compareOwnRule,
  describeRegionsAt,
  ruleFromStripItem,
} from "../../../../lib/report/decisions/ruleRegions";

/* The section's client pieces mount no router; spread the real module, as every stub here does. */
const mockAny: any = mock;
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
}));

const week = { tightness: 90, riskAppetite: 44 };
const changeLines = { tightness: 70, riskAppetite: 50 };
const rules = buildCanonicalBoundedDecisionRules({ regime: "SCARCITY", thresholds: { tightnessRegime: 70, riskAppetiteRegime: 50 }, scores: week });
const model = buildRuleChartModel({
  rules,
  scores: week,
  leadArea: "hiring",
  notCounted: [{ metric: "riskAppetite", score: 33 }],
  changeLines,
  regime: "SCARCITY",
  rateMoves: [
    {
      key: "cut-1",
      tightness: 63,
      riskAppetite: 44,
      label: "After one Fed cut",
      name: "After one quarter-point Fed cut",
      how: "One quarter-point Fed cut would take the 1-month rate to 3.85% and funding pressure to 63, if nothing else changed.",
    },
    {
      key: "cut-2",
      tightness: 18,
      riskAppetite: 44,
      label: "After two",
      name: "After two quarter-point Fed cuts",
      how: "Two quarter-point Fed cuts would take the 1-month rate to 3.60% and funding pressure to 18, if nothing else changed.",
    },
  ],
  /* The engine's ramp, as `fundingPressureRateLookup` scans it: 180 points a point above 3.5%. */
  rateAtFundingPressure: { name: "1-month rate", at: (value) => (value > 0 && value < 90 ? Math.ceil((3.5 + (value - 0.5) / 180) * 100) / 100 : null) },
});
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

const sectionProps: Parameters<typeof WhatWouldChangeSection>[0] = {
  ladders: [
    { metric: "tightness", label: "Funding pressure", value: 90, previous: 90, lines: [{ kind: "callChange", value: 70 }] },
    { metric: "riskAppetite", label: "Risk appetite", value: 44, previous: 55, lines: [{ kind: "callChange", value: 50 }] },
  ],
  flipProximity: [
    {
      axis: "tightness",
      sentence: "Less than one quarter-point Fed cut turns conditions Stormy.",
      instrument: "That is the 1-month Treasury bill rate falling 0.21 percentage points.",
      scale: "The 1-month rate moved that far in about 1 month in 10 since 2012.",
    },
  ],
  guardrail: "Funding pressure is above 76. Funding pressure is 90 now.",
  leadResume: "Funding pressure falls below 66 and risk appetite is above 54",
  leadHeld: true,
  reversalTrigger: "Funding pressure falls 20 pts from 90 to 70 or below, or risk appetite rises 6 pts from 44 to clear 50.",
  callChangeLines: changeLines,
  regime: "SCARCITY",
  conditionsTrail: { points: [{ tightness: 63, riskAppetite: 56, label: "Aug 31, 2026", month: "2026-08" }], caption: "Trail: month-ends, Aug 2026.", caveat: null },
  feelsLike: { regime: "SCARCITY", tightness: 90, riskAppetite: 33 },
};
const section = () => renderToStaticMarkup(<WhatWouldChangeSection {...sectionProps} />);

const nearLine = { today: 6, points: 10, near: { changed: 45, total: 183 }, far: { changed: 20, total: 257 }, since: 1990 };
const map = (chart: { reading?: RuleChartReadingKey; area?: DecisionArea; query?: Record<string, string>; rates?: null } = {}) =>
  renderToStaticMarkup(
    <RuleChartProvider defaultArea="hiring" initialArea={chart.area} initialReading={chart.reading ?? null} areas={model.areas.map((entry) => entry.area)} query={chart.query}>
      <WeatherMapSection
        scores={week}
        regime="SCARCITY"
        lines={changeLines}
        areas={model.areas}
        readings={model.readings}
        trail={[{ tightness: 63, riskAppetite: 56, label: "Aug 31, 2026", month: "2026-08" }]}
        rates={chart.rates === null ? null : model.fundingPressureRates}
        nearLine={nearLine}
        readingName="This week"
      />
    </RuleChartProvider>,
  );
describe("the weather map on the brief", () => {
  it("opens on the page with this week's point, and repeats neither the scores nor where the areas stand", () => {
    const html = map({ query: { cadence: "weekly" } });
    assert.match(html, /<section id="weather-map"/);
    assert.ok(html.indexOf("<details") > html.indexOf('type="range"'), "only the count of past months is folded");
    /* The sky says the scores and the brief's rows where each area stands (2026-12-23). */
    assert.doesNotMatch(text(html), /On hold|Close to pausing/);
    assert.doesNotMatch(html, /data-map-verdict|type-figure/);
    assert.match(text(html), /Funding pressure lower is better Risk appetite higher is better/);
    assert.match(html, /<p[^>]*data-reading-answer="true" aria-live="polite"><\/p>/, "nothing is answered before something is asked");
    const choices = [...html.matchAll(/<a href="([^"]+)" data-map-lines="[a-z-]+" aria-label="[^"]+"( aria-current="true")?/g)];
    assert.equal(choices.length, 5, "one choice of whose lines to draw, as links that work before any script");
    assert.ok(choices.every(([, href]) => href?.endsWith("#weather-map")));
    assert.deepEqual(choices.map(([, , current]) => Boolean(current)), [true, false, false, false, false], "hiring's, until another is chosen");
  });

  it("gives each score a slider of its own, so the point needs no pointer", () => {
    const sliders = [...map().matchAll(/<input[^>]*type="range"[^>]*>/g)].map((match) => match[0]);
    assert.equal(sliders.length, 2);
    assert.match(sliders[0] ?? "", /value="90"/);
    assert.match(sliders[0] ?? "", /aria-valuetext="90, as published"/);
    assert.match(sliders[1] ?? "", /value="44"/);
    assert.match(map(), /<div aria-hidden="true" class="weather-map-plane"/, "the picture is the sliders' own numbers drawn");
  });

  it("offers each reading as a link, this week's current", () => {
    const html = map({ query: { cadence: "weekly" } });
    assert.match(text(html), /Or start from This week Startup-market inputs counted After one Fed cut After two/);
    assert.match(html, /<a href="\/\?cadence=weekly#weather-map"[^>]*aria-current="page"[^>]*data-reading="this-week"/);
    assert.match(html, /<a href="\/\?cadence=weekly&amp;reading=counted#weather-map"[^>]*>Startup-market inputs counted</);
    assert.match(html, /<a href="\/\?cadence=weekly&amp;reading=cut-2#weather-map"[^>]*aria-label="After two quarter-point Fed cuts"[^>]*>After two</);
    assert.match(html, /<button[^>]*aria-label="Copy link to this map"[^>]*>Copy link<\/button>/);
  });

  it("names each line where it sits, with the 1-month rate it comes at", () => {
    const names = [...map().matchAll(/class="weather-map-line-name"[^>]*>([^<]*)</g)].map((match) => match[1] ?? "").sort((a, b) => a.localeCompare(b));
    assert.deepEqual(names, ["pauses at 44", "pauses at 76 (3.92%)", "restarts at 54", "restarts at 66 (3.87%)"]);
    assert.match(text(map()), /In brackets, the 1-month rate/);
    assert.doesNotMatch(map({ rates: null }), /\(3\.\d+%\)|In brackets/);
  });

  it("marks each month of the path, for the page's month cursor", () => {
    assert.match(map(), /class="weather-map-month" data-month="2026-08"/);
  });

  it("draws a chosen area's lines, and says the condition no line can draw", () => {
    const html = map({ area: "product-tempo" });
    assert.match(html, /data-map-lines="product-tempo" aria-label="Draw Roadmap’s lines" aria-current="true"/);
    assert.match(text(html), /Not on the chart: Roadmap also pauses if two weekly readings in a row are weaker/);
  });

  it("answers a chosen reading: the condition it lands in, what would pause or restart, and this week still drawn", () => {
    const counted = map({ reading: "counted" });
    assert.match(counted, /aria-current="page"[^>]*data-reading="counted"/);
    assert.match(text(counted), /If the scores were here Freezing/);
    assert.match(text(counted), /Roadmap would pause\. With startup-market inputs counted, risk appetite would be 33\./);
    assert.match(text(counted), /Risk appetite 33 instead of 44/);
    assert.match(counted, /class="weather-map-today"/, "this week's place stays on the map");
    assert.match(counted, /aria-valuetext="33, published at 44"/);

    const cut = map({ reading: "cut-1" });
    assert.match(text(cut), /If the scores were here Stormy/);
    assert.match(text(cut), /Spending would restart\. Conditions would turn Stormy\. One quarter-point Fed cut would take the 1-month rate to 3\.85%/);
  });

  it("counts past months this close to a line beside the rest, and says it is a count", () => {
    const html = text(map());
    assert.match(html, /Within 10 points of a line 45 of 183 months Farther away 20 of 257 months/);
    assert.match(html, /Every month since 1990, scored with today’s formula\. This week is 6 points from a line\. These are past months, and they don’t predict this one\./);
  });
});

describe("the lines in 'What would change this guidance?'", () => {
  const withArea = (area?: DecisionArea) =>
    renderToStaticMarkup(
      <RuleChartProvider defaultArea="hiring" initialArea={area} initialReading={null} areas={model.areas.map((entry) => entry.area)}>
        <WhatWouldChangeSection {...sectionProps} ruleChart={model} />
      </RuleChartProvider>,
    );

  it("prints the guidance's own line, and an area's own side under its name once one is chosen on the map", () => {
    assert.match(text(withArea()), /Restart when Funding pressure falls below 66 and risk appetite is above 54/);
    const roadmap = withArea("product-tempo");
    /* Roadmap is not paused at risk appetite 44 (not below 44), so its pause side is the one that can change it. */
    assert.match(text(roadmap), /Roadmap pauses if Risk appetite falls below 44 or two weekly readings in a row are weaker/);
    assert.doesNotMatch(roadmap, />Restart when</);
  });

  it("draws no second map, and leaves the bill's rate to the map's lines", () => {
    const html = withArea();
    assert.doesNotMatch(html, /Conditions map:|Explore the chart/);
    assert.doesNotMatch(html, /Treasury bill/);
    assert.match(text(html), /Less than one quarter-point Fed cut turns conditions Stormy\. The 1-month rate moved that far/);
  });

  it("keeps its small chart for a read with no rules to draw", () => {
    const html = section();
    assert.match(html, /Conditions map:/);
    assert.match(html, />Restart when</);
  });

  it("links the boxed note in 'Why conditions are' to the map, counted", () => {
    const html = renderToStaticMarkup(
      <WhyConditionsSection
        regime="SCARCITY"
        tightness={90}
        riskAppetite={44}
        changeLines={changeLines}
        notCounted={[{ metric: "riskAppetite", label: "startup-market inputs", score: 33, published: 44, line: "44" }]}
        warning={null}
        chartHref="/?reading=counted#weather-map"
      />,
    );
    assert.match(html, /<a href="\/\?reading=counted#weather-map"[^>]*data-counted-chart-link/);
    assert.match(text(html), /See it on the chart/);
  });
});

describe("the rules table on /operate", () => {
  const items = buildActionStripItems(rules, week);
  const stripRules = items.map(ruleFromStripItem);

  it("judges a pause by its crossed line, so Fundraising at 90 reads in effect, not at the line", () => {
    const rows = buildAreaRows(items, week);
    for (const area of ["hiring", "capital-raising", "burn-discipline", "expansion-bets"] as const) {
      assert.equal(rows.find((row) => row.area === area)?.pause?.state, "crossed", area);
    }
    assert.equal(rows.find((row) => row.area === "product-tempo")?.pause?.distance, "at the line");
  });

  it("draws each row's rule as a small chart in place of the proximity rail", () => {
    const rows = buildAreaRows(items, week).map((row) => {
      const rule = stripRules.find((candidate) => candidate.area === row.area)!;
      return {
        ...row,
        map: (
          <RuleRegionMap area={row.area} regions={buildRuleRegions(rule)} scores={week} changeLines={changeLines} label={describeRegionsAt(rule, week, "This week's reading")} />
        ),
      };
    });
    const html = renderToStaticMarkup(<AreaTable rows={rows} caption="Rules" bothSides />);
    assert.match(html, />On the chart</);
    assert.equal(html.match(/data-rule-region-map=/g)?.length, 5);
    assert.match(html, /<span class="sr-only">Fundraising pauses where Risk appetite &lt; 44 or Funding pressure &gt; 76/);
    assert.doesNotMatch(html, /rounded-full bg-\[color:var\(--border-faint\)\]/, "no rail beside a row that has a map");
    const plain = renderToStaticMarkup(<AreaTable rows={buildAreaRows(items, week)} caption="Rules" bothSides />);
    assert.match(plain, /rounded-full bg-\[color:var\(--border-faint\)\]/, "other callers keep the rail");
    assert.doesNotMatch(plain, /On the chart/);
  });

  it("draws each area by month-end, one link per month into the time machine", () => {
    const history = Array.from({ length: 14 }, (_, index) => {
      const date = new Date(Date.UTC(2025, 8 + index + 1, 0));
      return { record_date: date.toISOString().slice(0, 10), tightness: index % 3 === 0 ? 90 : 60, riskAppetite: 56 };
    });
    const months = buildAreaStateHistory(stripRules, history);
    assert.equal(months.length, 12);
    const html = renderToStaticMarkup(<AreaStateHistory months={months} />);
    assert.match(text(html), /What this week’s rules would have done at the end of each of the last \d+ months, .+Past scores use today’s formula\./);
    /* Every piece of a month's column names its month, for the page-wide active month. */
    const latest = months.at(-1)!.recordDate.slice(0, 7);
    assert.equal(html.match(new RegExp(`data-month="${latest}"`, "g"))?.length, 1 + 5 + 2 + 1, "head, five areas, two scores, the link");
    /* The months it prints are dates: the caption's two and each column's head. */
    assert.equal(html.match(new RegExp(`<time[^>]*dateTime="${latest}"`, "gi"))?.length, 2, "the caption's last month and its column head");
    const links = html.match(/<a href="\/operate\?month=\d+&amp;year=\d+#ops-monthly-action-summary"/g) ?? [];
    assert.ok(links.length > 0 && links.length <= 12, `${links.length} month links`);
    assert.equal(html.match(/data-area-state="crossed"/g)?.length, 4 * 4, "four paused months for the four areas on funding pressure");
    assert.match(text(html), /Hiring, Fundraising, Spending and New bets paused; Roadmap clear\. Funding pressure 90, risk appetite 56\./);
  });

  it("draws the same chart beside each area's numbers in the form, with no outline until a number moves", () => {
    const defaults = planLinesFromRules(rules);
    const html = renderToStaticMarkup(<PlanLinesForm defaults={defaults} reading={{ scores: week, changeLines }} />);
    assert.equal(html.match(/data-rule-region-map=/g)?.length, 5);
    /* Its own hatch ids, so the table's charts on the same page keep theirs. */
    assert.match(html, /id="plan-map-hiring-pause-hatch"/);
    assert.doesNotMatch(html, /id="rule-map-/);
    assert.doesNotMatch(html, /data-rule-outline/);
    assert.match(text(html), /On each chart, risk appetite runs 0–100 across and funding pressure 0–100 down\. Our rule is shaded/);
    assert.match(html, /<span class="sr-only">Hiring pauses where Funding pressure &gt; 76 or Risk appetite &lt; 44/);
    /* The words, read aloud or on screen, never name the drawing's parts. */
    assert.doesNotMatch(text(html), /\b(outline|overlay|ghost|diff|regions?|mini-map|delta|toggle)\b/i);
    /* Without this week's reading the form is as it was. */
    const bare = renderToStaticMarkup(<PlanLinesForm defaults={defaults} />);
    assert.doesNotMatch(bare, /data-rule-region-map=|data-rule-map-key/);
  });

  it("outlines a reader's moved numbers dashed in the ink, over the published shading", () => {
    const hiring = planLinesFromRules(rules).find((line) => line.area === "hiring")!;
    const own = { ...hiring, resume: [{ ...hiring.resume[0]!, value: 60 }, hiring.resume[1]!] };
    const comparison = compareOwnRule({ published: hiring, own, scores: week });
    const html = renderToStaticMarkup(
      <RuleRegionMap area="hiring" regions={comparison.regions} outline={comparison.outline} scores={week} changeLines={changeLines} label={comparison.description} />,
    );
    const outline = html.match(/<g data-rule-outline="">(.*?)<\/g>/)?.[1] ?? "";
    assert.equal(outline.match(/<line /g)?.length, 2, "the moved restart box's two edges");
    assert.match(outline, /stroke="var\(--app-text\)"/);
    assert.match(outline, /stroke-dasharray="6 4"/);
    assert.doesNotMatch(outline, /--line-crossed|--line-clear/, "a reader's own lines take no line-state colour");
  });
});
