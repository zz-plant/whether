import { NextRequest, NextResponse } from "next/server";
import { buildRestructuringHeatIndex } from "../../../../lib/companies/restructuringIndex";

export const revalidate = 3600;

/**
 * Public Tech Restructuring Heat Index derived from SEC EDGAR Item 2.05 8-K filings
 * across the 50 tracked public tech companies. Supports JSON (default) and `?format=md`.
 */
export async function GET(request: NextRequest) {
  const index = await buildRestructuringHeatIndex();
  const format = request.nextUrl.searchParams.get("format");

  if (format === "md") {
    return new NextResponse(index.markdown, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  }

  return NextResponse.json(index, {
    status: 200,
    headers: {
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
