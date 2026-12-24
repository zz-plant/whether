import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { loadExportSnapshot } from "../../../../lib/export/exportSnapshot";
import { evaluatePortfolioHealth } from "../../../../lib/report/company/portfolioMatrix";
import { SECTOR_KEYS } from "../../../../lib/report/company/sectorOverlays";
import { readJsonObject } from "../../../../lib/api/jsonBody";

const portfolioRequestSchema = z.object({
  companies: z.array(
    z.object({
      name: z.string().min(1).max(120),
      stage: z.enum(["seed", "series-a", "growth", "bootstrapped"]).optional(),
      sector: z.enum(SECTOR_KEYS).optional(),
      cashUsd: z.number().min(0).optional(),
      monthlySpendUsd: z.number().min(0).optional(),
      monthlyRevenueUsd: z.number().min(0).optional(),
      runwayMonths: z.number().min(0).optional(),
      headcount: z.number().int().positive().optional(),
    }),
  ).min(1).max(100),
});

/**
 * Stateless multi-company portfolio health matrix evaluator.
 * Accepts JSON `{ companies: [...] }` and returns JSON (default), `?format=md`, or `?format=csv`.
 * Stores nothing server-side.
 */
export async function POST(request: NextRequest) {
  try {
    const raw = await readJsonObject(request);
    const parsed = portfolioRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid portfolio payload.", details: parsed.error.issues },
        { status: 400 },
      );
    }

    const snapshot = await loadExportSnapshot();
    if (!snapshot) {
      return NextResponse.json({ ok: false, error: "Operating snapshot unavailable" }, { status: 503 });
    }

    const report = evaluatePortfolioHealth(
      snapshot.assessment,
      snapshot.recordDate,
      parsed.data.companies,
    );

    const format = request.nextUrl.searchParams.get("format") ?? "json";
    if (format === "md") {
      return new NextResponse(report.markdown, {
        status: 200,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="portfolio-health-matrix-${report.recordDate}.md"`,
        },
      });
    }
    if (format === "csv") {
      return new NextResponse(report.csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="portfolio-health-matrix-${report.recordDate}.csv"`,
        },
      });
    }

    return NextResponse.json(report, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : String(error) },
      { status: 400 },
    );
  }
}
