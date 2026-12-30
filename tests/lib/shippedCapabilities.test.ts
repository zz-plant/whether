import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { alertMatchesRolePreset, parseRolePresets } from "../../lib/alert/alertEvaluator";
import { buildBoardSlidePdf, buildBoardSlidePptx, boardSlideFileName } from "../../lib/export/boardSlideDeck";
import {
  boardMemoFileName,
  buildBoardPreReadMemoMarkdown,
  buildBoardPreReadMemoPdf,
} from "../../lib/export/boardPreReadMemo";
import type { MeetingSlidePayload } from "../../lib/export/meetingSlideExport";
import { getSectorOverlay, SECTOR_KEYS } from "../../lib/report/company/sectorOverlays";
import { evaluatePortfolioHealth } from "../../lib/report/company/portfolioMatrix";
import { evaluateRegime } from "../../lib/regimeEngine";
import { buildMonthlySummary } from "../../lib/summary/monthlySummary";
import { runAgentTool } from "../../lib/agent/tools";
import { buildRestructuringHeatIndex } from "../../lib/companies/restructuringIndex";
import { buildCounterevidenceView } from "../../lib/report/signals/counterevidenceSummary";
import { buildWeekCallChangesIf } from "../../lib/report/data/reportEvidence";
import { createWhetherClient } from "@whether/sdk";

const sampleSlidePayload: MeetingSlidePayload = {
  recordDate: "2026-12-14",
  recordDateIso: "2026-12-14",
  regime: "DEFENSIVE",
  tightness: 74,
  riskAppetite: 48,
  actionNow: "Hold net-new headcount and protect cash payback under 15 months.",
  pauseIf: "Funding pressure rises above 76 or risk appetite falls below 44.",
  callChangesIf: "Funding pressure drops below 70 for two consecutive readings.",
  resumeWhen: "Funding pressure falls below 66 and risk appetite clears 54.",
  confidence: "HIGH",
  stageLabel: "",
  provenance: "FRED & U.S. Treasury",
  url: "https://whether.work",
};

const sampleAssessment = evaluateRegime({
  record_date: "2026-12-14",
  fetched_at: "2026-12-14T12:00:00Z",
  source: "https://fred.stlouisfed.org",
  isLive: true,
  yields: { oneMonth: 5.25, threeMonth: 5.2, twoYear: 4.9, tenYear: 4.35 },
});

describe("Role-specific alert routing", () => {
  it("matches all alerts when no role presets are configured", () => {
    assert.equal(alertMatchesRolePreset({ rolePreset: "CFO" }, undefined), true);
    assert.equal(alertMatchesRolePreset({ rolePreset: "COO" }, []), true);
  });

  it("filters alerts by configured role presets", () => {
    assert.equal(alertMatchesRolePreset({ rolePreset: "CFO" }, ["CFO"]), true);
    assert.equal(alertMatchesRolePreset({ rolePreset: "COO" }, ["CFO"]), false);
    assert.equal(alertMatchesRolePreset({ rolePreset: "COO" }, ["CFO", "COO"]), true);
    assert.deepEqual(parseRolePresets(["CFO", "INVALID", "CFO", "CTO"]), ["CFO", "CTO"]);
  });
});

describe("White-label board deck and 2-page pre-read memo", () => {
  it("removes Whether branding from white-label PPTX and PDF board slides", async () => {
    const pptx = buildBoardSlidePptx(sampleSlidePayload, { whiteLabel: true, brandLabel: "Acme Advisory" });
    const pptxText = new TextDecoder().decode(pptx);
    assert.ok(pptxText.includes("ACME ADVISORY"));
    assert.ok(!pptxText.includes("whether.work"));
    assert.equal(
      boardSlideFileName(sampleSlidePayload, "pptx", { whiteLabel: true }),
      "operating-guidance-board-slide-2026-12-14.pptx",
    );

    const pdf = await buildBoardSlidePdf(sampleSlidePayload, { whiteLabel: true });
    assert.ok(pdf.byteLength > 1000);
  });

  it("builds a 2-page Board Pre-Read Memo in Markdown and PDF", async () => {
    const slots = {
      actionNow: sampleSlidePayload.actionNow,
      pauseIf: sampleSlidePayload.pauseIf,
      callChangesIf: sampleSlidePayload.callChangesIf,
      whatChanged: "Funding pressure rose 2 pts; no change line crossed.",
    };
    const md = buildBoardPreReadMemoMarkdown({
      recordDate: "2026-12-14",
      slots,
      regime: "DEFENSIVE",
      scores: { tightness: 74, riskAppetite: 48 },
      stage: "series-a",
      runway: "balanced",
      whiteLabel: true,
      brandLabel: "Northstar Partners",
    });
    assert.ok(md.includes("Northstar Partners — Board Pre-Read Memo"));
    assert.ok(md.includes("Page 1 — This week's guidance"));
    assert.ok(md.includes("Page 2 — Rules by area"));
    assert.ok(!md.includes("whether.work"));
    assert.equal(boardMemoFileName("2026-12-14", "pdf", true), "board-pre-read-memo-2026-12-14.pdf");

    const pdf = await buildBoardPreReadMemoPdf({
      recordDate: "2026-12-14",
      slots,
      regime: "DEFENSIVE",
      scores: { tightness: 74, riskAppetite: 48 },
      whiteLabel: true,
    });
    assert.ok(pdf.byteLength > 1500);
  });
});

describe("Sector overlays and portfolio health matrix", () => {
  it("returns bounded overlays for every sector", () => {
    for (const sector of SECTOR_KEYS) {
      const overlay = getSectorOverlay(sector, "SCARCITY");
      assert.ok(overlay.benchmarks.cacPaybackCapMonths > 0);
      assert.ok(overlay.benchmarks.maxBurnMultiple > 0);
      assert.ok(overlay.actionNow.length > 10);
      assert.ok(overlay.pauseIf.length > 10);
      assert.ok(overlay.resumeWhen.length > 10);
    }
  });

  it("classifies portfolio companies and emits Markdown and CSV", () => {
    const report = evaluatePortfolioHealth(sampleAssessment, "2026-12-14", [
      {
        name: "TightCo",
        stage: "series-a",
        sector: "b2b-saas",
        cashUsd: 1_500_000,
        monthlySpendUsd: 350_000,
        monthlyRevenueUsd: 50_000,
        headcount: 25,
      },
      {
        name: "SolidCo",
        stage: "growth",
        sector: "b2b-saas",
        cashUsd: 20_000_000,
        monthlySpendUsd: 500_000,
        monthlyRevenueUsd: 450_000,
        headcount: 20,
      },
    ]);
    assert.equal(report.summary.total, 2);
    assert.equal(report.companies[0]?.riskBand, "CRITICAL");
    assert.equal(report.companies[1]?.riskBand, "RESILIENT");
    assert.ok(report.markdown.includes("| TightCo |"));
    assert.ok(report.csv.includes("TightCo,series-a,b2b-saas"));
  });

  it("scores a company that gave figures by its figures, in every condition", () => {
    const companies = [
      { name: "Tight", sector: "b2b-saas" as const, cashUsd: 1_500_000, monthlySpendUsd: 350_000, monthlyRevenueUsd: 50_000, headcount: 25 },
      { name: "Middling", sector: "consumer" as const, cashUsd: 4_000_000, monthlySpendUsd: 300_000, monthlyRevenueUsd: 50_000, headcount: 20 },
      { name: "Solid", sector: "b2b-saas" as const, cashUsd: 20_000_000, monthlySpendUsd: 500_000, monthlyRevenueUsd: 450_000, headcount: 20 },
      // No runway to count, because revenue covers spending. It is still judged.
      { name: "Profitable", cashUsd: 250_000, monthlySpendUsd: 90_000, monthlyRevenueUsd: 120_000 },
    ];
    const bands = (regime: "SCARCITY" | "DEFENSIVE" | "VOLATILE" | "EXPANSION") =>
      evaluatePortfolioHealth({ ...sampleAssessment, regime }, "2026-12-14", companies).companies.map((c) => c.riskBand);
    for (const regime of ["SCARCITY", "DEFENSIVE"] as const) {
      assert.deepEqual(bands(regime), ["CRITICAL", "CRITICAL", "RESILIENT", "RESILIENT"], regime);
    }
    for (const regime of ["VOLATILE", "EXPANSION"] as const) {
      assert.deepEqual(bands(regime), ["CRITICAL", "WATCH", "RESILIENT", "RESILIENT"], regime);
    }
  });

  it("counts a company with no figures apart from the resilient ones", () => {
    const report = evaluatePortfolioHealth(sampleAssessment, "2026-12-14", [
      { name: "NameOnly" },
      { name: "SectorOnly", stage: "seed", sector: "b2b-saas", headcount: 12 },
      { name: "SolidCo", cashUsd: 20_000_000, monthlySpendUsd: 500_000, monthlyRevenueUsd: 450_000 },
    ]);
    assert.deepEqual(report.companies.map((c) => c.riskBand), ["NO_FIGURES", "NO_FIGURES", "RESILIENT"]);
    assert.deepEqual(report.summary, { total: 3, critical: 0, watch: 0, resilient: 1, noFigures: 2, notEnoughFigures: 0 });
    for (const company of report.companies.slice(0, 2)) {
      assert.equal(company.action, "Add cash and monthly spend to see where this company stands.");
    }
    assert.match(report.markdown, /1 resilient, 2 with no figures/);
    assert.match(report.markdown, /\| NameOnly \|.*\*\*No figures\*\*/);
    assert.match(report.csv, /NameOnly,unspecified,,,,,,NO_FIGURES/);
  });

  it("calls a company that has run out of cash critical, unless revenue covers its spend", () => {
    for (const regime of ["SCARCITY", "EXPANSION"] as const) {
      const { companies } = evaluatePortfolioHealth({ ...sampleAssessment, regime }, "2026-12-14", [
        { name: "Broke", cashUsd: 0, monthlySpendUsd: 90_000, monthlyRevenueUsd: 20_000 },
        { name: "BrokeNoRevenue", cashUsd: 0, monthlySpendUsd: 90_000 },
        { name: "NoMonthsLeft", runwayMonths: 0 },
        { name: "Covered", cashUsd: 0, monthlySpendUsd: 90_000, monthlyRevenueUsd: 90_000 },
        { name: "ZeroCashOnly", cashUsd: 0 },
      ]);
      assert.deepEqual(companies.map((c) => [c.riskBand, c.runwayMonths]), [
        ["CRITICAL", 0], ["CRITICAL", 0], ["CRITICAL", 0], ["RESILIENT", null], ["NOT_ENOUGH_FIGURES", null],
      ]);
    }
  });

  it("says which figure is missing when there is no runway to count", () => {
    const report = evaluatePortfolioHealth(sampleAssessment, "2026-12-14", [
      { name: "CashOnly", cashUsd: 250_000 },
      { name: "SpendOnly", monthlySpendUsd: 90_000 },
      { name: "RevenueOnly", monthlyRevenueUsd: 40_000 },
      { name: "CashAndRevenue", cashUsd: 250_000, monthlyRevenueUsd: 40_000 },
      { name: "LossNoCash", sector: "b2b-saas", monthlySpendUsd: 90_000, monthlyRevenueUsd: 80_000 },
    ]);
    assert.deepEqual(report.companies.map((c) => c.riskBand), Array(5).fill("NOT_ENOUGH_FIGURES"));
    assert.deepEqual(report.companies.map((c) => c.action.replace(" to see where this company stands.", "")), [
      "Add monthly spend", "Add cash", "Add cash and monthly spend", "Add monthly spend", "Add cash",
    ]);
    assert.deepEqual(report.summary, { total: 5, critical: 0, watch: 0, resilient: 0, noFigures: 0, notEnoughFigures: 5 });
    assert.match(report.markdown, /0 resilient, 5 without enough figures/);
    assert.match(report.markdown, /\| CashOnly \|.*\*\*Not enough figures\*\*/);
    assert.match(report.csv, /CashOnly,unspecified,,,,,,NOT_ENOUGH_FIGURES/);
  });

  it("keeps the score of a company that has a flag, a runway or a profit, whatever else is missing", () => {
    const report = evaluatePortfolioHealth(sampleAssessment, "2026-12-14", [
      { name: "FlagOnly", sector: "b2b-saas", monthlyRevenueUsd: 10_000, headcount: 20 },
      { name: "RunwayOnly", runwayMonths: 30 },
      { name: "ProfitNoCash", monthlySpendUsd: 90_000, monthlyRevenueUsd: 120_000 },
    ]);
    assert.deepEqual(report.companies.map((c) => c.riskBand), ["WATCH", "RESILIENT", "RESILIENT"]);
  });
});

describe("Monthly summary parity", () => {
  it("includes watchouts and governanceParameters alongside weekly summaries", () => {
    const monthly = buildMonthlySummary({
      assessment: sampleAssessment,
      provenance: {
        sourceLabel: "FRED",
        timestampLabel: "2026-12-14",
        ageLabel: "current",
        statusLabel: "Live",
      },
      recordDateLabel: "2026-12-14",
    });
    assert.ok((monthly.structured.watchouts?.length ?? 0) > 0);
    assert.ok(Boolean(monthly.structured.governanceParameters?.hiringThreshold));
  });
});

describe("New MCP tools and @whether/sdk", () => {
  it("runs get_company_filings, get_sector_overlay, and audit_decision_trail", async () => {
    const filing = await runAgentTool("get_company_filings", { company: "MSFT" }, "http");
    assert.ok(typeof filing === "object" && filing !== null);
    const company = Reflect.get(filing, "company");
    assert.ok(typeof company === "object" && company !== null);
    assert.equal(Reflect.get(company, "ticker"), "MSFT");

    const overlay = await runAgentTool("get_sector_overlay", { sector: "deeptech-ai", regime: "SCARCITY" }, "http");
    assert.ok(typeof overlay === "object" && overlay !== null);
    assert.equal(Reflect.get(overlay, "sector"), "deeptech-ai");
    assert.equal(Reflect.get(overlay, "regime"), "SCARCITY");

    const trail = await runAgentTool(
      "audit_decision_trail",
      {
        decisions: [
          {
            title: "Approve 3 net-new hires",
            recordedDate: "2026-08-10",
            recordedTightness: 45,
            recordedRiskAppetite: 70,
          },
        ],
      },
      "http",
    );
    assert.ok(typeof trail === "object" && trail !== null);
    const counts = Reflect.get(trail, "counts");
    assert.ok(typeof counts === "object" && counts !== null);
    assert.equal(Reflect.get(counts, "total"), 1);
    const digest = Reflect.get(trail, "digestSha256");
    assert.equal(typeof digest, "string");
    assert.equal(typeof digest === "string" ? digest.length : 0, 64);
  });

  it("calls endpoints cleanly through @whether/sdk", async () => {
    const calls: string[] = [];
    const client = createWhetherClient({
      baseUrl: "https://example.test",
      fetchImpl: async (input: string) => {
        calls.push(input);
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      },
    });
    await client.getState();
    await client.getSectorOverlay("b2b-saas");
    await client.getCompanyFilings("SNOW");
    assert.deepEqual(calls, [
      "https://example.test/api/agent?view=state",
      "https://example.test/api/mcp?tool=get_sector_overlay&sector=b2b-saas",
      "https://example.test/api/mcp?tool=get_company_filings&company=SNOW",
    ]);
  });

  it("computes the SEC 8-K Restructuring Heat Index and structural counterevidence", async () => {
    const heat = await buildRestructuringHeatIndex();
    assert.equal(heat.trackedCompanies, 50);
    assert.ok(["ELEVATED", "MODERATE", "CALM"].includes(heat.heatBand));
    assert.ok(heat.markdown.includes("Tech Restructuring Heat Index"));

    const heatTool = await runAgentTool("get_restructuring_index", {}, "http");
    assert.ok(typeof heatTool === "object" && heatTool !== null);
    assert.equal(Reflect.get(heatTool, "trackedCompanies"), 50);

    const counter = buildCounterevidenceView({
      assessment: sampleAssessment,
      recordDate: "2026-12-14",
    });
    assert.equal(counter.recordDate, "2026-12-14");
    assert.equal(counter.reconsiderationLine, buildWeekCallChangesIf(sampleAssessment));
    /* Cloudy ends when risk appetite falls to its line, not when it clears it. */
    const { policyAssessment } = sampleAssessment;
    const cloudy = {
      ...sampleAssessment,
      regime: "DEFENSIVE" as const,
      scores: { ...sampleAssessment.scores, tightness: 90, riskAppetite: 57 },
      policyAssessment: { ...policyAssessment, refusal: { ...policyAssessment.refusal, refused: false } },
    };
    assert.match(
      buildCounterevidenceView({ assessment: cloudy, recordDate: "2026-12-14" }).reconsiderationLine,
      /risk appetite falls 13 pts from 57 to 44/,
    );

    const counterTool = await runAgentTool("get_counterevidence", {}, "http");
    assert.ok(typeof counterTool === "object" && counterTool !== null);
    assert.ok(Array.isArray(Reflect.get(counterTool, "signals")));
  });
});
