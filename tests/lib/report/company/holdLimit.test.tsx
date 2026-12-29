import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { Toast } from "@base-ui/react/toast";
import { matchDecisionPage } from "../../../../app/answers/decisionPages";
import { AskDecision } from "../../../../app/components/home/AskDecision";
import { AreaStrip } from "../../../../app/components/home/AreaStrip";
import { buildCallStripEmbedModel, renderCallStripEmbedDocument } from "../../../../lib/export/callStripEmbed";
import { buildOperatingSnapshot } from "../../../../lib/operatingState/snapshot";
import { evaluateRegime } from "../../../../lib/regimeEngine";
import { DEFAULT_THRESHOLDS } from "../../../../lib/regimeEngineCore";
import { describeHoldLimit, RAISE_LINE_PARTS, resolveRaiseLine, STARTING_RAISE_LINE } from "../../../../lib/report/company/raiseDate";
import { buildCanonicalBoundedDecisionRules, decisionAreaOrder } from "../../../../lib/report/decisions/boundedDecisionRules";
import { operatingLeverToDecisionArea } from "../../../../lib/report/decisions/businessAreaMap";
import { buildActionStripItems } from "../../../../lib/report/decisions/operatingCalls";
import { answerAskedDecision } from "../../../../lib/report/home/askDecision";
import { assembleHomePage } from "../../../../lib/report/home/homePageAssembler";
import { buildAreaStrip, buildHomeAreaRows } from "../../../../lib/report/home/homeSectionModel";
import { snapshotData } from "../../../../lib/snapshot";
import { mailedBriefText, postedBriefText } from "../../../fixtures/mondaySends";
import { buildReportDataFixture, liveMacroSeries } from "../../../fixtures/reportFixtures";

/*
 * "Fundraising is on hold" read as "wait", to a founder whose cash had already set the date
 * (2026-12-29). Wherever the hold is stated on its own, this sentence follows it. It is only
 * fundraising's: a hiring freeze has no date of the reader's to give way to.
 */

const NOTE = /start raising when runway is down to about 12 months, even if fundraising is still on hold/;
const HELD = { tightness: 90, riskAppetite: 47 };
const OPEN = { tightness: 40, riskAppetite: 70 };
/* The rates behind 90 and 47: every area but Roadmap on hold. */
const freezing = { ...snapshotData, yields: { ...snapshotData.yields, oneMonth: 4.31, threeMonth: 4.42, twoYear: 4.81, tenYear: 4.98 } };
const rowsAt = (scores: typeof HELD) => {
  const decisionRules = buildCanonicalBoundedDecisionRules({ regime: "SCARCITY", thresholds: DEFAULT_THRESHOLDS, scores });
  const actionStripItems = buildActionStripItems(decisionRules, scores);
  return { actionStripItems, rows: buildHomeAreaRows({ decisionRules, scores, movement: null, actionStripItems }) };
};

describe("what a fundraising hold leaves to the reader's cash", () => {
  it("names the months the runway planner starts from", () => {
    assert.deepEqual(STARTING_RAISE_LINE, resolveRaiseLine({}));
    assert.match(describeHoldLimit("capital-raising", true) ?? "", new RegExp(`about ${STARTING_RAISE_LINE.atMonths} months`));
    assert.ok(RAISE_LINE_PARTS.includes(`${STARTING_RAISE_LINE.closeMonths} months to close`));
    assert.ok(RAISE_LINE_PARTS.includes(`${STARTING_RAISE_LINE.cushionMonths} months of cash left`));
  });

  it("belongs to fundraising, and only while it is on hold", () => {
    for (const area of decisionAreaOrder) {
      assert.equal(describeHoldLimit(area, false), undefined);
      assert.equal(Boolean(describeHoldLimit(area, true)), area === "capital-raising", area);
    }
  });

  it("reaches the brief's rows and the weekly texts from one place", () => {
    for (const [scores, expected] of [[HELD, ["capital-raising"]], [OPEN, []]] as const) {
      const { actionStripItems, rows } = rowsAt(scores);
      assert.deepEqual(actionStripItems.flatMap((item) => (item.holdLimit ? [operatingLeverToDecisionArea[item.lever]] : [])), [...expected]);
      assert.deepEqual(rows.flatMap((row) => (row.holdLimit ? [row.area] : [])), [...expected]);
    }
  });

  it("is printed under the fundraising row on the brief, once", () => {
    const strip = (scores: typeof HELD) => {
      const model = buildAreaStrip(rowsAt(scores).rows);
      assert.ok(model);
      return renderToStaticMarkup(<AreaStrip model={model} />);
    };
    assert.equal(strip(HELD).match(new RegExp(NOTE, "g"))?.length, 1);
    assert.doesNotMatch(strip(OPEN), NOTE);
  });

  it("is in the strip other people's documents embed", async () => {
    const embed = async (scores: typeof HELD) => {
      const data = buildReportDataFixture({ assessment: { regime: "SCARCITY", regimeTransition: null, scores, diagnostics: { confidence: "HIGH", transitionWatch: false } } });
      return renderCallStripEmbedDocument(
        buildCallStripEmbedModel(await assembleHomePage({ searchParams: undefined }, { loadHomePageReportData: async () => ({ ok: true, data }) })),
        { theme: "light" },
      );
    };
    assert.match(await embed(HELD), NOTE);
    assert.doesNotMatch(await embed(OPEN), NOTE);
  });

  it("goes out with the hold in the Monday email and the Slack post", async () => {
    const now = new Date(`${freezing.record_date}T12:00:00.000Z`);
    const snapshot = buildOperatingSnapshot({ treasury: { ...freezing, isLive: true }, macroSeries: liveMacroSeries, now });
    assert.equal(snapshot.assessment.regime, "SCARCITY");
    const mail = await mailedBriefText(snapshot, { now, force: true });
    assert.match(mail, NOTE);
    const post = await postedBriefText(snapshot, { webhookUrls: ["https://hooks.slack.com/services/T/B/X"], now, force: true });
    assert.match(post, NOTE);
  });

  it("answers a raise typed into the decision check by cash, and leaves a hire to the hold", () => {
    const assessment = evaluateRegime(freezing);
    const { rows } = rowsAt(assessment.scores);
    const areas = buildAreaStrip(rows)?.cells;
    assert.ok(areas);
    const ask = (text: string) =>
      renderToStaticMarkup(
        <Toast.Provider>
          <AskDecision
            assessment={assessment}
            areas={areas}
            decisions={[]}
            linked={{ text, answer: answerAskedDecision({ text, assessment, profile: { version: 1 }, stage: null, findAnswer: matchDecisionPage }) }}
          />
        </Toast.Provider>,
      );
    const raise = ask("Raise our Series A");
    assert.match(raise, /Go by your cash first/);
    assert.match(raise, NOTE);
    assert.doesNotMatch(raise, /Fundraising: on hold/);
    assert.doesNotMatch(ask("Hire two engineers"), /Go by your cash first/);
  });
});
