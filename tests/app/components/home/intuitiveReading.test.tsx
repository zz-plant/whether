import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { DecisionHero } from "../../../../app/components/DecisionHero";
import { RegimeRadar } from "../../../../app/components/home/RegimeRadar";
import { WhatChangedSection } from "../../../../app/components/home/WhatChangedSection";
import { ScoreLadder } from "../../../../app/components/ui/scoreLadder";
import { AreaStrip } from "../../../../app/components/home/AreaStrip";
import { buildAreaStrip, buildHomeAreaRows, formatAreaLineForPaste, type SignalChangeRow } from "../../../../lib/report/home/homeSectionModel";
import { buildCanonicalBoundedDecisionRules } from "../../../../lib/report/decisions/boundedDecisionRules";
import { buildActionStripItems } from "../../../../lib/report/decisions/operatingCalls";
import { DEFAULT_THRESHOLDS } from "../../../../lib/regimeEngineCore";
import { describeLatitudeAgainstConditions } from "../../../../lib/report/history/trackRecordCopy";

/*
 * What a first reader could not work out from the page alone (2026-10-14):
 * which way each score is bad, how the weather word relates to the five
 * areas, which corner of the conditions map is which, and that a score at the
 * top of its scale is not "unchanged".
 */

const slot = (met: boolean) => ({ line: "Funding pressure > 76", distance: "", points: 4, met, metric: "tightness" as const });

describe("the card ties the weather word to the areas", () => {
  for (const source of ["rules", "action strip"] as const) {
    it(`keeps both restart requirements in the visible brief from ${source}`, () => {
      for (const scores of [{ tightness: 90, riskAppetite: 38 }, { tightness: 65, riskAppetite: 38 }]) {
        const decisionRules = buildCanonicalBoundedDecisionRules({ regime: "SCARCITY", thresholds: DEFAULT_THRESHOLDS, scores });
        const rows = buildHomeAreaRows({
          decisionRules, scores, movement: null,
          actionStripItems: source === "action strip" ? buildActionStripItems(decisionRules, scores) : undefined,
        });
        const model = buildAreaStrip(rows);
        for (const area of ["hiring", "capital-raising", "expansion-bets"]) {
          const cell = model?.cells.find((entry) => entry.area === area);
          assert.equal(cell?.line?.label, "Restart when");
          const text = cell?.line?.text ?? "";
          assert.match(text, /funding pressure.*66/i, `${area} retains its funding-pressure requirement`);
          assert.match(text, /risk appetite.*54/i, `${area} retains its risk-appetite requirement`);
          assert.match(text, / and /, `${area} requires both scores even when one already meets its line`);
        }
        const html = renderToStaticMarkup(<AreaStrip model={model!} />);
        assert.match(html, /data-area-line[^>]*>[\s\S]*?funding pressure[\s\S]*?risk appetite/i);
      }
    });
  }

  const held = (metric: "tightness" | "riskAppetite", value: number, holdsAbove: boolean) => ({
    ...slot(true),
    metric,
    value,
    holdsAbove,
  });

  it("gives each area with a line a column saying where it stands", () => {
    const model = buildAreaStrip([
      { area: "hiring", pause: slot(true) },
      { area: "product-tempo", pause: { ...slot(false), points: 40 } },
      { area: "capital-raising" },
    ]);
    assert.deepEqual(model?.cells.map(({ area, label, href }) => ({ area, label, href })), [
      { area: "hiring", label: "On hold", href: "/?decision=hiring#area-hiring" },
      { area: "product-tempo", label: "Clear", href: "/?decision=product-tempo#area-product-tempo" },
    ]);
    assert.equal(buildAreaStrip([]), null, "no area states a line");
  });

  it("says what the holds wait on when they share one restart line", () => {
    const restart = { ...slot(false), line: "Funding pressure < 66", points: 24, value: 66, holdsAbove: false };
    const strip = (rows: Parameters<typeof buildAreaStrip>[0]) => buildAreaStrip(rows)?.restart;
    assert.match(
      strip([
        { area: "hiring", pause: held("tightness", 76, true), resume: restart },
        { area: "product-tempo", pause: slot(false) },
        { area: "capital-raising", pause: held("tightness", 76, true), resume: restart },
      ]) ?? "",
      /^No restart until funding pressure falls below 66, an? [a-z]+ move\.$/,
    );
    assert.equal(
      strip([
        { area: "hiring", pause: held("tightness", 76, true), resume: restart },
        { area: "capital-raising", pause: held("riskAppetite", 44, false), resume: { ...restart, value: 54, holdsAbove: true } },
      ]),
      null,
      "two restart lines name neither",
    );
    assert.equal(strip([{ area: "hiring", pause: slot(false) }]), null, "nothing held");
  });

  it("prints each area's action and the line that can change its standing", () => {
    const model = buildAreaStrip([
      {
        area: "hiring",
        rule: "Only replace people who leave, and hire for roles you can't deliver without",
        pause: { ...slot(true), line: "Funding pressure > 76", value: 76, holdsAbove: true },
        resume: { ...slot(false), line: "Funding pressure < 66", points: 24, value: 66, holdsAbove: false },
        resumeQualifier: "the weekly reading is the same or better",
      },
      {
        area: "burn-discipline",
        rule: "Before optional spend, work out how long it takes to pay back",
        pause: { ...slot(false), line: "Funding pressure > 76", value: 76, holdsAbove: true, points: 14 },
      },
      {
        area: "product-tempo",
        rule: "Keep the core roadmap on schedule",
        pause: { ...slot(false), line: "Risk appetite < 44", value: 44, holdsAbove: false, points: 0.4 },
        pauseQualifier: "two weekly readings in a row are weaker",
      },
    ]);
    assert.equal(model?.cells[0]?.action, "Only replace people who leave, and hire for roles you can't deliver without");
    assert.deepEqual(model?.cells[0]?.line, {
      kind: "resume",
      label: "Restart when",
      text: "Funding pressure < 66 and the weekly reading is the same or better",
    });
    assert.deepEqual(model?.cells[1]?.line, { kind: "pause", label: "Pause if", text: "Funding pressure > 76" });
    /* A clear area names its nearest pause line alone; production glued the qualifier on
       after a full stop: "Pause if Risk appetite < 44. two weekly readings in a row…". */
    const roadmap = model?.cells.find((cell) => cell.area === "product-tempo");
    assert.deepEqual(roadmap?.line, { kind: "pause", label: "Pause if", text: "Risk appetite < 44" });
    for (const cell of model?.cells ?? []) {
      assert.doesNotMatch(cell.line?.text ?? "", /\. [a-z]/, `${cell.area}: a sentence restarts in lower case`);
    }
    const html = renderToStaticMarkup(<AreaStrip model={model!} />);
    assert.match(html, /data-area-rule[^>]*>Only replace people who leave/);
    assert.match(html, /data-area-line[^>]*>[\s\S]*?Restart when[\s\S]*?Funding pressure &lt; 66/);
    assert.match(html, /data-area-line[^>]*>[\s\S]*?Pause if[\s\S]*?Funding pressure &gt; 76/);
    assert.doesNotMatch(html, /aria-expanded/, "a row with nothing to open says so");
  });

  it("pastes an area's whole rule, with the distance on the line it measures", () => {
    const restart = { line: "Risk appetite > 54", distance: "10 pts away" };
    assert.equal(
      formatAreaLineForPaste(restart, "Funding pressure falls below 66 and risk appetite is above 54"),
      "Funding pressure falls below 66 and risk appetite is above 54 (Risk appetite > 54: 10 pts away)",
      "a two-score restart names both scores",
    );
    assert.equal(formatAreaLineForPaste(restart, undefined), "Risk appetite > 54 (10 pts away)");
    assert.equal(formatAreaLineForPaste({ line: "Funding pressure > 76", distance: "" }, "Funding pressure > 76"), "Funding pressure > 76");
  });

  it("links each column on the card to its area's rule", () => {
    const html = renderToStaticMarkup(
      <AreaStrip model={{ cells: [{ area: "hiring", state: "crossed", label: "On hold", href: "#area-hiring" }], restart: null }} />,
    );
    assert.match(html, /data-line-state="crossed"[^>]*href="#area-hiring"|href="#area-hiring"[^>]*data-line-state="crossed"/);
    assert.ok(html.includes("On hold"));
  });

  it("sets the left-out inputs' conditions beside the published ones, only when passed", () => {
    const withLine = renderToStaticMarkup(
      <DecisionHero weeklyCall="Hold." regime="DEFENSIVE" feelsLike={{ regime: "SCARCITY", href: "#why-conditions" }} />,
    );
    assert.match(withLine, /data-feels-like[^>]*>Feels like/);
    assert.ok(withLine.includes("Freezing"));
    assert.doesNotMatch(renderToStaticMarkup(<DecisionHero weeklyCall="Hold." regime="DEFENSIVE" />), /data-feels-like/);
  });
});

describe("the ladder and the map draw the weather's own devices", () => {
  const lines = [{ kind: "pause", value: 44 }, { kind: "resume", value: 54 }, { kind: "callChange", value: 50 }] as const;

  it("draws a month's range around the dot, and names it", () => {
    const html = renderToStaticMarkup(<ScoreLadder label="Risk appetite" value={53} lines={lines} monthRange={{ common: 5, unusual: 13 }} />);
    assert.match(html, /data-ladder-month-range="common"[^>]*left:48%;width:10%/);
    assert.match(html, /data-ladder-month-range="unusual"[^>]*left:40%;width:26%/);
    assert.ok(html.includes("Common move") && html.includes("Unusual move"));
  });

  it("draws no band for a move most months do not make", () => {
    const html = renderToStaticMarkup(<ScoreLadder label="Funding pressure" value={90} lines={lines} monthRange={{ common: 0, unusual: 3 }} />);
    assert.doesNotMatch(html, /data-ladder-month-range="common"/);
    assert.ok(html.includes("Unusual move") && !html.includes("Common move"));
  });

  it("plots what it feels like in that condition's glyph, on the ladder and the map", () => {
    const ladder = renderToStaticMarkup(<ScoreLadder label="Risk appetite" value={53} lines={lines} feelsLike={{ value: 42, regime: "SCARCITY" }} />);
    assert.match(ladder, /data-ladder-feels-like/);
    assert.ok(ladder.includes("Feels like 42"));
    const map = renderToStaticMarkup(
      <RegimeRadar tightness={90} riskAppetite={53} tightnessThreshold={70} riskAppetiteThreshold={50} currentRegime="DEFENSIVE" feelsLike={{ regime: "SCARCITY", tightness: 90, riskAppetite: 42 }} />,
    );
    assert.match(map, /data-feels-like-point/);
    assert.doesNotMatch(renderToStaticMarkup(<ScoreLadder label="Risk appetite" value={53} lines={lines} />), /data-ladder-feels-like|data-ladder-range-key/);
  });
});

describe("each ladder says which way is worse", () => {
  it("reads the direction off the pause and restart lines", () => {
    const pressure = renderToStaticMarkup(
      <ScoreLadder label="Funding pressure" value={90} lines={[{ kind: "pause", value: 76 }, { kind: "resume", value: 66 }, { kind: "callChange", value: 70 }]} />,
    );
    assert.ok(pressure.includes('data-ladder-direction="higher"') && pressure.includes("(higher is worse)"));
    const appetite = renderToStaticMarkup(
      <ScoreLadder label="Risk appetite" value={58} lines={[{ kind: "pause", value: 44 }, { kind: "resume", value: 54 }, { kind: "callChange", value: 50 }]} />,
    );
    assert.ok(appetite.includes('data-ladder-direction="lower"') && appetite.includes("(higher is better)"));
    const bare = renderToStaticMarkup(<ScoreLadder label="Funding pressure" value={90} lines={[{ kind: "callChange", value: 70 }]} />);
    assert.doesNotMatch(bare, /data-ladder-direction/, "a ladder without both lines does not guess");
  });
});

describe("the conditions map says which corner is which", () => {
  it("names the easiest and hardest corners", () => {
    const html = renderToStaticMarkup(
      <RegimeRadar tightness={90} riskAppetite={58} tightnessThreshold={70} riskAppetiteThreshold={50} currentRegime="DEFENSIVE" />,
    );
    assert.match(html, /Sunny \(top right\) is the easiest and Freezing \(bottom left\) is the hardest\./);
  });
});

describe("operating latitude against the four conditions", () => {
  it("states the value the two change lines fix, from the lines", () => {
    assert.match(describeLatitudeAgainstConditions({ tightnessRegime: 70, riskAppetiteRegime: 50 }), /When the scores are Sunny, Room to move is always 44 or higher\. When they're Freezing, it's 44 or lower\./);
    assert.match(describeLatitudeAgainstConditions({ tightnessRegime: 60, riskAppetiteRegime: 40 }), /always 40 or higher/);
  });
});

describe("a score at the top of its scale", () => {
  it("says so where the row's meaning leads instead of showing a flat move", () => {
    const row: SignalChangeRow = {
      key: "tightness",
      label: "Funding pressure",
      value: 100,
      valueLabel: "100",
      previous: 100,
      previousLabel: "100",
      delta: 0,
      increaseIsPositive: false,
      lines: [{ kind: "callChange", value: 70 }],
      saturatedPressure: 113,
    };
    const html = renderToStaticMarkup(<WhatChangedSection rows={[row]} comparisonUnavailable={false} />);
    const capped = html.slice(html.indexOf("data-delta-capped"));
    assert.ok(html.includes("data-delta-capped") && capped.includes(">Money is as hard to raise as this score can show.<"), html);
    assert.ok(!html.includes("No change."), "a pinned score is not an unmoved one");
  });
});
