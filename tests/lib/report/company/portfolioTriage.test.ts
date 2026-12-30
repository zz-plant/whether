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
  "Unknown sector,unknown,retail,250000,,,0",
  "Profitable,bootstrapped,consumer,250000.55,90000,120000.25,6.4",
  "",
  ",seed,consumer,1,1,1,1",
].join("\r\n");

const fromServer = async (format: string) =>
  POST(new NextRequest(`https://whether.work/api/export/portfolio-matrix?format=${format}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ companies: parsePortfolioCsv(CSV).companies }),
  }));

describe("portfolio triage in the browser", () => {
  it("gives the answer and the downloads the API gives", async () => {
    const snapshot = await loadExportSnapshot();
    assert.ok(snapshot);
    const { assessment, recordDate } = snapshot;
    const result = triagePortfolioCsv(
      { assessment: { regime: assessment.regime, scores: assessment.scores }, recordDate },
      CSV,
    );
    assert.deepEqual(result?.unread, []);
    const report = result?.report;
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

  const week = { assessment: { regime: "SCARCITY", scores: { tightness: 90, riskAppetite: 48 } }, recordDate: "2026-12-28" } as const;
  const plain = { name: "Acme", stage: "growth", sector: "b2b-saas", cashUsd: 18_000_000, monthlySpendUsd: 620_000, monthlyRevenueUsd: 540_000, headcount: 32 };

  it("reads numbers the way a spreadsheet writes them", () => {
    for (const row of [
      "Acme,growth,b2b-saas,18000000,620000,540000,32",
      'Acme,growth,b2b-saas,"18,000,000","620,000","540,000",32',
      '"Acme",growth,b2b-saas,"$18,000,000.00","$620,000","$540,000",32',
      "Acme,growth,b2b-saas,$18000000,$620000,$540000,32",
      "Acme,growth,b2b-saas,18M,620k,0.54m,32",
      "Acme,growth,b2b-saas,$18M,$620K,$ 540 k,32",
      "Acme\tgrowth\tb2b-saas\t18,000,000\t$620,000\t540k\t32",
      "Acme,\tgrowth,\tb2b-saas,\t18000000,\t620000,\t540000,\t32",
    ]) {
      assert.deepEqual(parsePortfolioCsv(row), { companies: [plain], unread: [] }, row);
    }
    assert.deepEqual(parsePortfolioCsv("Name\tStage\nAcme\t\t\t4.35M").companies, [{ name: "Acme", cashUsd: 4_350_000 }]);
    assert.deepEqual(parsePortfolioCsv('"Acme, Inc.",seed,,0,n/a').companies, [{ name: "Acme, Inc.", stage: "seed", cashUsd: 0 }]);
  });

  it("leaves out a row it would have to guess at, and says which and why", () => {
    const { companies, unread } = parsePortfolioCsv([
      "name,stage,sector,cashUsd,monthlySpendUsd,monthlyRevenueUsd,headcount",
      "Commas,growth,b2b-saas,18,000,000,620,000,540,000,32",
      "SevenCells,seed,b2b-saas,250,000,90,000",
      "",
      "Words,seed,b2b-saas,12 months,90000",
      "Negative,seed,b2b-saas,-5,90000",
      'Open,seed,b2b-saas,"18,000,000,620000',
      "Fine,seed,b2b-saas,250000,90000,0,120",
    ].join("\n"));
    assert.deepEqual(companies.map((company) => company.name), ["Fine"]);
    assert.deepEqual(unread.map(({ row, name }) => [row, name]), [[2, "Commas"], [3, "SevenCells"], [5, "Words"], [6, "Negative"], [7, "Open"]]);
    assert.match(unread[0]?.reason ?? "", /18,000.*one number or two/);
    assert.match(unread[1]?.reason ?? "", /250,000.*one number or two/);
    assert.match(unread[2]?.reason ?? "", /.12 months. isn't a number for cash/);
    assert.match(unread[3]?.reason ?? "", /below zero/);
    assert.match(unread[4]?.reason ?? "", /never closed/);
  });

  it("names the rows it left out in both downloads", () => {
    const result = triagePortfolioCsv(week, "Fine,seed,b2b-saas,250000,90000\nWords,seed,b2b-saas,lots");
    assert.equal(result?.report?.summary.total, 1);
    assert.match(result?.report?.markdown ?? "", /\*\*Not scored:\*\*\n- Row 2, Words: .lots. isn't a number for cash/);
    assert.match(result?.report?.csv ?? "", /\nWords,,,,,,,NOT_READ,/);
    assert.equal(triagePortfolioCsv(week, "Words,seed,b2b-saas,lots")?.report, null);
  });
});
