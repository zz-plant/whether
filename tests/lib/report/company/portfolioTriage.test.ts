import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { NextRequest } from "next/server";

import { POST } from "../../../../app/api/export/portfolio-matrix/route";
import { loadExportSnapshot } from "../../../../lib/export/exportSnapshot";
import { parsePortfolioCsv, triagePortfolioCsv } from "../../../../lib/report/company/portfolioTriage";

const CSV = [
  "name,stage,sector,cashUsd,monthlySpendUsd,monthlyRevenueUsd,headcount",
  "Vektor AI,series-a,deeptech-ai,3200000,410000,90000,18",
  "LedgerFlow,Series-A,B2B-SaaS,5400000,380000,140000,24",
  "ClearDesk,growth,b2b-saas,18000000,620000,540000,32",
  "No figures,seed",
  "Bad figures,unknown,retail,-5,abc,,0",
  "Profitable,bootstrapped,consumer,250000.55,90000,120000.25,6.4",
  "",
  ",seed,consumer,1,1,1,1",
].join("\r\n");

const fromServer = async (format: string) =>
  POST(new NextRequest(`https://whether.work/api/export/portfolio-matrix?format=${format}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companies: parsePortfolioCsv(CSV) }),
  }));

describe("portfolio triage in the browser", () => {
  it("gives the answer and the downloads the API gives", async () => {
    const snapshot = await loadExportSnapshot();
    assert.ok(snapshot);
    const { assessment, recordDate } = snapshot;
    const report = triagePortfolioCsv(
      { assessment: { regime: assessment.regime, scores: assessment.scores }, recordDate },
      CSV,
    );
    assert.equal(report?.summary.total, 6);
    assert.deepEqual(report, await (await fromServer("json")).json());
    assert.equal(report?.markdown, await (await fromServer("md")).text());
    assert.equal(report?.csv, await (await fromServer("csv")).text());
  });

  it("answers null when no row names a company", () => {
    const week = { assessment: { regime: "SCARCITY", scores: { tightness: 90, riskAppetite: 48 } }, recordDate: "2026-12-28" } as const;
    assert.equal(triagePortfolioCsv(week, ""), null);
    assert.equal(triagePortfolioCsv(week, "name,stage\n,seed"), null);
  });
});
