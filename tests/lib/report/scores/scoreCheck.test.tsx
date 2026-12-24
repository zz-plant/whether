import assert from "node:assert/strict";
import { describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";
import { AreaStrip } from "../../../../app/components/home/AreaStrip";
import { DEFAULT_THRESHOLDS, computeRiskAppetiteScore, computeTightnessScore } from "../../../../lib/regimeEngineCore";
import { buildCanonicalBoundedDecisionRules, buildRuleCondition } from "../../../../lib/report/decisions/boundedDecisionRules";
import { buildAreaDecision, formatAreaNote } from "../../../../lib/report/home/areaDecision";
import { getPublishedBriefs } from "../../../../lib/report/brief/publishedBriefs";
import { dateDirectionLabel } from "../../../../lib/report/data/reportEvidence";
import { buildScoreChecks, describeRateForLine, type ScoreCheckPart } from "../../../../lib/report/scores/scoreCheck";

const mockAny: any = mock;
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
}));

/* The week of Dec 14, 2026, as the live brief scored it. */
const baseRateLine = DEFAULT_THRESHOLDS.baseRateTightness;
const scores = { tightness: 90, riskAppetite: 47 };
const yields = { oneMonth: 4.31, threeMonth: 4.42, twoYear: 4.81, tenYear: 4.98 };
const reading = { scores, yields, baseRateLine };
const textOf = (parts: readonly ScoreCheckPart[]) => parts.map((part) => part.text).join("");
const seriesOf = (parts: readonly ScoreCheckPart[]) => parts.flatMap((part) => (part.href ? [part.href.split("/").at(-1)] : []));

describe("each score as a sum a reader can redo", () => {
  it("states the rate, its date, the arithmetic and the series each figure is in", () => {
    const [pressure, appetite] = buildScoreChecks({ ...reading, recordDate: "2026-12-18" });
    assert.ok(pressure && appetite);
    assert.equal(textOf(pressure.reading), "US 1-month rate 4.31% on Dec 18.");
    assert.equal(textOf(pressure.sum), "(4.31 − 3.5) × 180 = 146, capped at 90.");
    assert.deepEqual(seriesOf(pressure.reading), ["DGS1MO"]);
    assert.equal(textOf(appetite.reading), "US 10-year rate 4.98% less 2-year 4.81% on Dec 18: 0.17.");
    assert.equal(textOf(appetite.sum), "(0.17 + 1) ÷ 2.5 × 100 = 47.");
    assert.deepEqual(seriesOf(appetite.reading), ["DGS10", "DGS2"], "the gap links the two rates in it, not the 1-month bill");
  });

  it("takes the same sum one step at a time, ending on the score", () => {
    const [pressure, appetite] = buildScoreChecks({ ...reading, recordDate: "2026-12-18" });
    assert.ok(pressure && appetite);
    assert.deepEqual(pressure.steps.map((step) => step.figure), ["4.31%", "0.81", "146", "90"]);
    assert.deepEqual(appetite.steps.map((step) => step.figure), ["4.98%", "0.17", "1.17", "47"]);
    for (const brief of getPublishedBriefs()) {
      if (!brief.inputs || !brief.scores) continue;
      for (const check of buildScoreChecks({ scores: brief.scores, yields: brief.inputs.yields, baseRateLine, recordDate: brief.recordDate })) {
        assert.equal(check.steps.at(-1)?.figure, String(brief.scores[check.metric]), `${brief.slug} ${check.metric}`);
      }
    }
  });

  it("prints nothing for a rate it does not have", () => {
    const checks = buildScoreChecks({ scores, yields: { oneMonth: null, twoYear: null, tenYear: 4.98 }, baseRateLine, recordDate: "2026-12-18" });
    assert.deepEqual(checks, []);
  });

  /* Redone the way a reader would, from the printed text alone. */
  it("adds up to the published score for every week that stored its rates", () => {
    const stored = getPublishedBriefs().filter((brief) => brief.inputs && brief.scores);
    assert.ok(stored.length >= 7, "the record holds weeks to check");
    for (const brief of stored) {
      assert.ok(brief.inputs && brief.scores);
      const checks = buildScoreChecks({ scores: brief.scores, yields: brief.inputs.yields, baseRateLine, recordDate: brief.recordDate });
      assert.equal(checks.length, 2, brief.slug);
      for (const check of checks) {
        const sum = textOf(check.sum);
        const [, a, sign, b, op, factor] = /^\((−?[\d.]+) (−|\+) ([\d.]+)\) (×|÷) ([\d.]+)/.exec(sum) ?? [];
        assert.ok(a && b && factor, sum);
        const inner = Number(a.replace("−", "-")) + (sign === "−" ? -1 : 1) * Number(b);
        const raw = Math.round(op === "×" ? inner * Number(factor) : (inner / Number(factor)) * 100);
        const own = Number(/(?:capped at|so) (\d+)/.exec(sum)?.[1] ?? raw);
        const rest = /, (less|plus) (\d+) for/.exec(sum);
        assert.equal(own + (rest ? (rest[1] === "less" ? -1 : 1) * Number(rest[2]) : 0), brief.scores[check.metric], `${brief.slug}: ${sum}`);
      }
    }
  });
});

describe("the market rate a line stands for", () => {
  it("names the first rate at which the engine's own score crosses the line", () => {
    const restart = describeRateForLine(buildRuleCondition("tightness", "<", 66), reading);
    assert.equal(restart, "That is a US 1-month rate below 3.87%. It is 4.31%, more than one quarter-point Fed cut away.");
    assert.ok(computeTightnessScore(3.86, 0, baseRateLine) < 66 && computeTightnessScore(3.87, 0, baseRateLine) >= 66);

    const appetite = describeRateForLine(buildRuleCondition("riskAppetite", ">", 54), reading);
    assert.equal(appetite, "That is a US 10-year rate at least 0.37 points above the 2-year. It is 0.17 points above now.");
    assert.ok(computeRiskAppetiteScore(0.37) > 54 && computeRiskAppetiteScore(0.36) <= 54);

    const pause = describeRateForLine(buildRuleCondition("riskAppetite", "<", 44), reading);
    assert.equal(pause, "That is a US 10-year rate at most 0.08 points above the 2-year. It is 0.17 points above now.");
    assert.ok(computeRiskAppetiteScore(0.08) < 44 && computeRiskAppetiteScore(0.09) >= 44);
  });

  it("says nothing where one rate would not stand for the line", () => {
    assert.equal(describeRateForLine(buildRuleCondition("riskAppetite", ">", 54), { ...reading, scores: { ...scores, riskAppetite: 41 } }), null, "volatility is in the score");
    assert.equal(describeRateForLine(buildRuleCondition("tightness", ">", 76), reading), null, "the line is already met");
  });
});

describe("an area opened in its row", () => {
  const rules = buildCanonicalBoundedDecisionRules({ regime: "SCARCITY", thresholds: DEFAULT_THRESHOLDS, scores });
  const decide = (area: string, held: boolean) => {
    const rule = rules.find((entry) => entry.area === area);
    assert.ok(rule);
    return buildAreaDecision({ rule, action: rule.doNow[0] ?? "", held, scores, yields, baseRateLine });
  };

  it("gives a held area what not to do, both restart lines and a note that carries them", () => {
    const hiring = decide("hiring", true);
    assert.match(hiring.notNow ?? "", /^Don't add roles/);
    assert.equal(hiring.heading, "To restart, both of these:");
    assert.deepEqual(hiring.lines.map((line) => line.text), ["Funding pressure is 90 and has to fall below 66.", "Risk appetite is 47 and has to rise above 54."]);
    const note = formatAreaNote(hiring.note, " (Series A · 12–24 months runway)");
    assert.match(note, /^\*Hiring this week \(Series A · 12–24 months runway\): only replace people who leave/);
    for (const line of hiring.lines) assert.ok(note.includes(line.text) && note.includes(line.rate ?? "-"), line.text);
    assert.match(note, /https:\/\/whether\.work\/\?decision=hiring$/);
  });

  it("gives a running area its pause line, with the condition that has no number", () => {
    const roadmap = decide("product-tempo", false);
    assert.equal(roadmap.heading, "What would pause it:");
    assert.deepEqual(roadmap.lines.map((line) => line.text), ["Risk appetite is 47. Falling below 44 pauses it."]);
    assert.equal(roadmap.also, "Or two weekly readings in a row are weaker.");
  });

  it("opens in place, under the row that was pressed, and works as a link without script", () => {
    const model = {
      cells: [
        { area: "hiring" as const, state: "crossed" as const, label: "On hold", href: "/?decision=hiring#area-hiring" },
        { area: "product-tempo" as const, state: "near" as const, label: "Close to pausing", href: "/?decision=product-tempo#area-product-tempo" },
      ],
      restart: null,
    };
    const decisions = [decide("hiring", true), decide("product-tempo", false)];
    const html = renderToStaticMarkup(<AreaStrip model={model} decisions={decisions} initialSelected="hiring" />);
    const panel = html.indexOf('id="area-hiring-detail"');
    assert.ok(panel > html.indexOf('id="area-hiring"') && panel < html.indexOf('id="area-product-tempo"'), "between its own row and the next");
    assert.match(html, /href="\/\?decision=hiring#area-hiring"[^>]*aria-expanded="true" aria-controls="area-hiring-detail"/);
    assert.equal(html.match(/data-area-decision=/g)?.length, 1, "one area open at a time");
    assert.match(html, /Copy for Monday’s meeting/);
    /* A phone's cards: every area's standing in one row over them, each a link to its card. */
    assert.match(html, /<ul data-area-pager="true" aria-label="Areas">/);
    assert.match(html, /href="#area-hiring"[^>]*aria-label="Hiring: On hold"/);
    assert.match(html, /href="#area-product-tempo"[^>]*aria-label="Roadmap: Close to pausing"/);
  });
});

describe("the week's direction names what it is measured from", () => {
  const nov30 = { recordDate: "2026-11-30", label: "Nov 30" };
  it("dates a move measured from further back than last week", () => {
    assert.equal(dateDirectionLabel("Tightening this week", "2026-12-18", nov30), "Tightening since Nov 30");
    assert.equal(dateDirectionLabel("Tightening this week", "2026-12-07", nov30), "Tightening this week");
    assert.equal(dateDirectionLabel("Tightening this week", "2026-12-18", null), "Tightening this week");
  });
});
