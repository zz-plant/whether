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
  "Cash only,,,250000,,,0",
  "Profitable,bootstrapped,consumer,250000.55,90000,120000.25,6.4",
  "",
  ",,,,,,",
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

  it("answers null when there are no rows", () => {
    const week = { assessment: { regime: "SCARCITY", scores: { tightness: 90, riskAppetite: 48 } }, recordDate: "2026-12-28" } as const;
    assert.equal(triagePortfolioCsv(week, ""), null);
    assert.equal(triagePortfolioCsv(week, "name,stage\n,,"), null);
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
      assert.deepEqual(parsePortfolioCsv(row), { companies: [plain], unread: [], notes: [] }, row);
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

  it("goes by the header when there is one", () => {
    for (const paste of [
      "name,sector,stage,monthlySpendUsd,cashUsd,headcount,monthlyRevenueUsd\nAcme,b2b-saas,growth,620000,18000000,32,540000",
      "Company,Cash ($),Monthly spend,MRR,Headcount,Stage,Sector\nAcme,$18M,620k,540k,32,Growth,B2B SaaS",
      "Cash_USD\tSpend (USD)\tRevenue\tEmployees\tStage\tSector\tCompany name\n18,000,000\t620,000\t540,000\t32\tgrowth\tB2B SaaS\tAcme",
    ]) {
      assert.deepEqual(parsePortfolioCsv(paste), { companies: [plain], unread: [], notes: [] }, paste);
    }
    assert.deepEqual(parsePortfolioCsv("name,cash,spend,headcount,other\nAcme,18M,620k,24,240k").unread, []);
    /* Columns nothing uses can sit side by side, unless a comma in one of them has moved the rest along. */
    const extras = "name,Employee ID,Cost code,cash,spend\n";
    assert.deepEqual(parsePortfolioCsv(`${extras}Acme,123,456,18M,620k`).companies.map((company) => [company.cashUsd, company.monthlySpendUsd]), [[18_000_000, 620_000]]);
    assert.equal(parsePortfolioCsv(`${extras}Acme,1,234,456,18M,620k`).unread.length, 1);
    assert.match(parsePortfolioCsv("Spend,Cash,Name\n620,000,18,000,000,Acme").unread[0]?.reason ?? "", /620,000.*one number or two/);
  });

  it("names a column it can't place, and never reads burn as spend", () => {
    const burn = parsePortfolioCsv("name,cash,burn,ARR,Cash ($k)\nAcme,18M,80k,6.5M,18000");
    assert.deepEqual(burn.companies, [{ name: "Acme", cashUsd: 18_000_000 }]);
    assert.match(burn.notes[0] ?? "", /.burn. column wasn't used.*before or after revenue/);
    assert.match(burn.notes[1] ?? "", /.ARR., .Cash \(\$k\)./);
    assert.match(parsePortfolioCsv("name,cash,spend\nAcme,18M,620k,540k").notes[0] ?? "", /Column 4 has no heading/);
    for (const [paste, reason] of [
      ["name,revenue,MRR\nAcme,1,1", /.revenue. and .MRR. are both read as monthly revenue/],
      ["cash,spend\n18M,620k", /no company name column/],
    ] as const) {
      const { companies, notes } = parsePortfolioCsv(paste);
      assert.equal(companies.length, 0);
      assert.match(notes[0] ?? "", reason);
    }
  });

  it("names a sector or stage it doesn't know, and a row with no company name", () => {
    const { companies, unread, notes } = parsePortfolioCsv("A,Series A,DeepTech / AI,250000\nB,pre-seed,fintech,250000\n,seed,consumer,1000\nC,n/a,fintech");
    assert.deepEqual(companies.map(({ stage, sector }) => [stage, sector]), [["series-a", "deeptech-ai"], [undefined, undefined], [undefined, undefined]]);
    assert.deepEqual(unread, [{ row: 3, name: "", reason: "there's no company name." }]);
    assert.match(notes.join("\n"), /.fintech. \(rows 2 and 4\) isn't a sector/);
    assert.match(notes.join("\n"), /.pre-seed. \(row 2\) isn't one of the stages/);
    assert.match(triagePortfolioCsv(week, "B,,fintech,250000,9000")?.report?.markdown ?? "", /\*\*Worth checking:\*\*\n- .fintech./);
  });
});
