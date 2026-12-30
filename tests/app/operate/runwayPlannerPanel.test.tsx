import assert from "node:assert/strict";
import { beforeEach, describe, it, mock } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import * as nextNavigation from "next/navigation";
import { buildCanonicalBoundedDecisionRules } from "../../../lib/report/decisions/boundedDecisionRules";
import { DEFAULT_THRESHOLDS, evaluateRegime } from "../../../lib/regimeEngine";
import { RunwayAction } from "../../../app/operate/components/runwayAnswer";
import { RunwayPlannerPanel } from "../../../app/operate/components/runwayPlannerPanel";
import type { TreasuryData } from "../../../lib/types";

let query = "";
const mockAny: any = mock;
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  usePathname: () => "/operate/financial",
  useSearchParams: () => new URLSearchParams(query),
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
}));

/*
 * The planner answers from three figures (2026-12-22). Server-rendered, so a plan in the link is
 * sized but not yet dated: the dates count from the reader's own today and wait for the browser.
 */
const treasury: TreasuryData = {
  source: "https://fred.stlouisfed.org/series/DGS1MO",
  record_date: "2026-12-18",
  fetched_at: "2026-12-22T00:00:00Z",
  isLive: true,
  yields: { oneMonth: 4.31, twoYear: 4.81, tenYear: 4.98 },
};
const assessment = evaluateRegime(treasury, DEFAULT_THRESHOLDS, []);

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replaceAll("&#x27;", "'").replace(/\s+/g, " ");
const render = (search = "") => {
  query = search;
  return renderToStaticMarkup(<RunwayPlannerPanel assessment={assessment} />);
};
const section = (html: string, id: string) => html.slice(html.indexOf(`id="${id}"`));

describe("runway planner panel", () => {
  beforeEach(() => {
    query = "";
  });

  it("asks for cash, spend and revenue before anything else, and folds the rest", () => {
    const html = render();
    const beforeAnswer = html.slice(0, html.indexOf('id="ops-runway-risk"'));
    assert.deepEqual(
      [...beforeAnswer.matchAll(/<label[^>]*>([^<]+)/g)].map((match) => match[1]),
      ["Cash in the bank ($)", "Monthly spend ($)", "Monthly revenue ($)"],
    );
    assert.doesNotMatch(beforeAnswer, /<details/, "nothing to open between the figures and the answer");
    assert.ok(html.indexOf('data-testid="company-filing-lookup"') > html.indexOf("Fill from an SEC filing"), "the ticker lookup is inside its fold");
  });

  it("draws the range to hold, and no runway, before a figure is in", () => {
    const answer = text(section(render(), "ops-runway-risk"));
    assert.match(answer, /Enter three figures to see how long your cash lasts\./);
    assert.match(answer, /conditions, a Series A B2B SaaS company should keep \d+–\d+ months of runway\./);
    assert.doesNotMatch(answer, /\bYou\b|Budget memo/);
  });

  it("leads with the months, the sum behind them and where they stand", () => {
    const html = render("cash=2100000&burn=180000&revenue=40000");
    const answer = text(section(html, "ops-runway-risk"));
    assert.match(answer, /^.*Your runway 15 months/);
    assert.match(answer, /\$2\.1M in the bank, falling \$140k a month\./);
    assert.match(answer, /6 months under the 21-month floor\./);
    for (const fold of ["Your own line for hiring", "How is this worked out?", "Budget memo"]) {
      assert.ok(answer.includes(fold), fold);
    }
  });

  it("answers from cash and spend alone, as the least it can be", () => {
    const answer = text(section(render("cash=2100000&burn=180000"), "ops-runway-risk"));
    assert.match(answer, /At least 11\.7 months/);
    assert.match(answer, /Enter monthly revenue to size the plan\./);
    assert.doesNotMatch(answer, /under the \d+-month floor/, "no verdict on a figure that can only grow");
  });

  it("draws the cash running out when the runway does, typed in months or worked out from cash", () => {
    // 26 typed months ran out at 34: cash was counted in total spend and drawn falling at net burn.
    for (const search of ["runway=26&burn=180000&revenue=40000", "cash=3640000&burn=180000&revenue=40000"]) {
      assert.match(render(search), /data-runway-cash-chart="true" data-cash-out="26"/, search);
    }
  });

  it("draws the falling cash in the answer, over the actions, with nothing to open", () => {
    const answer = section(render("cash=2100000&burn=180000&revenue=40000"), "ops-runway-risk");
    const chart = answer.indexOf("data-runway-cash-chart");
    assert.ok(chart > 0 && chart < answer.indexOf("months under the 21-month floor"), "the chart, then where the runway stands");
    assert.ok(chart < answer.indexOf("<details"), "outside every fold");
    assert.doesNotMatch(answer, /data-runway-scale/, "the range to hold is drawn once");
    assert.match(text(answer), /\$2\.1M in the bank, falling/, "no day named until the browser gives one");
  });

  it("marks no raise for a company that funds itself", () => {
    const answer = section(render("cash=2100000&burn=180000&revenue=40000&stage=bootstrapped"), "ops-runway-risk");
    assert.match(answer, /data-runway-cash-chart/);
    assert.doesNotMatch(answer, /data-raise-date|Months to close a round|When to raise/);
    assert.match(text(answer), /Past \w+ stretches lasted a median of \d+ months\. The longest was \d+\./);
  });

  it("shows no runway for a company whose revenue covers its spending", () => {
    const answer = text(section(render("cash=2100000&burn=180000&revenue=200000"), "ops-runway-risk"));
    assert.match(answer, /Your revenue covers your spending/);
    assert.doesNotMatch(answer, /should keep|Budget memo/);
  });

  it("asks for months when a link or a saved profile states the runway that way", () => {
    const html = render("runway=14&burn=180000&revenue=40000");
    assert.match(html, />Runway \(months\)</);
    assert.doesNotMatch(html, />Cash in the bank \(\$\)</);
    assert.match(html, /Enter cash instead/);
  });

  it("says when a plan came from a link, and claims nothing about it being saved here", () => {
    const linked = text(render("cash=2100000&burn=180000&revenue=40000"));
    assert.match(linked, /This plan came from a link\. Your changes stay in the link and don't touch your own figures\./);
    assert.doesNotMatch(linked, /Your figures stay in this browser|Same stage as the weekly guidance/);
    for (const own of ["", "stage=seed"]) assert.doesNotMatch(text(render(own)), /came from a link/, own || "no link");
  });

  it("offers an example only where there are no figures to write over, and names it as one", () => {
    assert.match(render(), /Try an example:/);
    assert.doesNotMatch(render("cash=2100000"), /Try an example:/);
    const example = text(render("cash=3500000&burn=220000&revenue=60000"));
    assert.match(example, /Example Series A figures, not yours\. Clear the example to enter your own\./);
    assert.match(example, /Clear the example/);
    assert.doesNotMatch(example, /Clear these figures|came from a link/);
  });
});

describe("an action over the week's published line", () => {
  const rule = buildCanonicalBoundedDecisionRules({ regime: "SCARCITY", thresholds: DEFAULT_THRESHOLDS, scores: { tightness: 90, riskAppetite: 47 } })
    .find((entry) => entry.area === "capital-raising");
  const row = (scores: { tightness: number; riskAppetite: number }) =>
    text(renderToStaticMarkup(
      <RunwayAction label="Raise" testId="t" rule={rule} scores={scores}>Start the raise now.</RunwayAction>,
    ));

  it("says the area is on hold and where it restarts", () => {
    assert.match(
      row({ tightness: 90, riskAppetite: 47 }),
      /Start the raise now\. Fundraising on hold this week Restart when: funding pressure below 66 \(now 90\) and risk appetite above 54 \(now 47\) ?\./,
    );
  });

  it("prints the pause line of an area that is not on hold", () => {
    const open = row({ tightness: 40, riskAppetite: 70 });
    assert.match(open, /Pause if: funding pressure above 76/);
    assert.doesNotMatch(open, /on hold/);
  });
});
