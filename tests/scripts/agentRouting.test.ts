import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { existsSync } from "node:fs";

import { classifyTask } from "../../scripts/agent-workflow-lib.ts";
import { TASK_AREAS } from "../../scripts/agent-workflow.areas.ts";
import { parseHistory, rankSimilarChanges } from "../../scripts/similar-changes.ts";

const covers = (targets: string[], file: string) =>
  targets.some((target) => target === file || (target.endsWith("/") && file.startsWith(target)));

/*
 * Subjects of changes merged in December 2026, each with a file it changed. The router answered
 * "General engineering" to 27 of the 40 newest, and named a file the change touched for 5, because
 * it knew kinds of work and not places. A request is worded like these, so they are the test set.
 */
const REAL_CHANGES: Array<[subject: string, changed: string]> = [
  ["Back up saved data daily and read weekly Safari checks", "worker/index.ts"],
  ["Date plan links copied from older saved figures", "app/operate/components/runwayPlanLink.ts"],
  ["Give founders one date to start raising by", "app/operate/components/raisePlan.tsx"],
  ["Say when a source is out of date on every page that states source status", "lib/report/data/sourceHealth.ts"],
  ["Let the decision box follow its own rule in a held week", "lib/decisionShield.ts"],
  ["Draw cash against debt and growth against the other companies", "app/companies/companyPositionCharts.tsx"],
  ["Draw the falling cash first on the runway planner, with the raise window", "app/operate/components/runwayCashChart.tsx"],
  ["Chart the long and short rates since 1990 on the gauge's page", "app/signals/[cluster]/page.tsx"],
  ["Write a board memo, team note and vendor terms around your own figures", "lib/export/privateArtifacts.ts"],
  ["Check past decisions against the month-end record on /history", "app/history/decisionReplayPanel.tsx"],
  ["Check a plan in Slack, with /whether or on a message", "lib/slack/planCheck.ts"],
  ["Put each week's agenda in a meeting you already have", "lib/export/calendarFeed.ts"],
  ["Let a caller send a plan as figures, so its words stay private", "lib/agent/tools.ts"],
  ["Use three plainer names", "lib/report/wording/reportCopy.ts"],
  ["Drag the sky back to 1990, and carry it from page to page", "app/components/home/"],
  ["Give each brief its own cover, and let a reader check it hasn't changed", "app/brief/[week]/briefUnchangedCheck.tsx"],
  ["Draw whether.work's own icons and drop the stock set", "packages/ui/src/index.ts"],
  ["Check each release and undo a broken one; merge what the owner marks routine", "scripts/cloudflare-run.ts"],
  ["Ask who /share is for, and give each audience one version ready to send", "app/share/page.tsx"],
  ["Keep runway figures in the browser, and fix two planner readings", "lib/report/company/runwayPlanner.ts"],
];

describe("routing a plainly worded request", () => {
  it("names a file the change went on to touch, and never the generic profile", () => {
    for (const [subject, changed] of REAL_CHANGES) {
      const route = classifyTask(subject);
      assert.ok(covers(route.targets, changed), `"${subject}" should lead to ${changed}; got ${route.targets.join(", ")}`);
      assert.notEqual(route.id, "generic-engineering", subject);
    }
  });

  it("sends a request for one page to that page, not to the home page", () => {
    const route = classifyTask("Export the investor update as a slide");
    assert.ok(!route.targets.includes("app/page.tsx"));
    assert.equal(route.areas[0]?.id, "share");
  });

  it("asks for a file when the words name no place", () => {
    const route = classifyTask("tidy things up");
    assert.deepEqual(route.areas, []);
    assert.equal(route.id, "generic-engineering");
  });

  it("points every area at files, tests and a profile that exist", () => {
    for (const area of TASK_AREAS) {
      for (const file of [...area.targets, ...area.tests]) assert.ok(existsSync(file), `${area.id} names a missing file: ${file}`);
      const [keyword = ""] = area.keywords;
      assert.ok(classifyTask(keyword).areas.some(({ id }) => id === area.id), `${area.id} does not match its own first keyword`);
    }
  });

  it("names the guide of the folder an area lives in", () => {
    assert.ok(classifyTask("shorten the runway answer").agentGuides.includes("app/operate/components/AGENTS.md"));
  });
});

describe("finding a similar past change", () => {
  const history = parseHistory(
    [
      "\u0000aaa1111\tDraw cash against debt on company pages\n\napp/companies/charts.tsx\ntests/companyPages.test.tsx\n",
      "\u0000bbb2222\tKeep the page open\n\napp/a/one.tsx\napp/a/two.tsx\napp/a/three.tsx\nlib/report/x.ts\n",
      "\u0000ccc3333\tUpdate the page docs\n\ndocs/README.md\n",
      ...Array.from({ length: 200 }, (_, index) => `\u0000ddd${index}\tKeep the page number${index}\n\napp/b.tsx\n`),
    ].join(""),
  );

  it("ranks on the rare words two subjects share, and names source before tests", () => {
    const [first] = rankSimilarChanges("Chart each company's debt", history);
    assert.equal(first?.commit, "aaa1111");
    assert.deepEqual(first?.files, ["app/companies/charts.tsx"]);
  });

  it("finds nothing when only common words match", () => {
    assert.deepEqual(rankSimilarChanges("keep the page", history), []);
  });

  it("names a folder once when a change touched several of its files", () => {
    const [first] = rankSimilarChanges("open", history);
    assert.deepEqual(first?.files, ["app/a/", "lib/report/x.ts"]);
  });
});
