import { NextRequest, NextResponse } from "next/server";
import { buildExportSlidePayload, loadExportSnapshot } from "../../../../lib/export/exportSnapshot";
import {
  BOARD_MEMO_FORMATS,
  boardMemoFileName,
  buildBoardPreReadMemoMarkdown,
  buildBoardPreReadMemoPdf,
  isBoardMemoFormat,
} from "../../../../lib/export/boardPreReadMemo";
import { isStartupVariantMode, type StartupVariantMode } from "../../../../lib/report/decisions/boundedDecisionRules";
import { isRunwayBand, type RunwayBand } from "../../../../lib/report/company/operatorRunway";

export const revalidate = 3600;

/**
 * Structured 2-page Board Pre-Read Memo: `?format=md` (default) or `?format=pdf`,
 * with optional `?stage=`, `?runway=`, `?whiteLabel=1`, and `?brand=`.
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const rawFormat = searchParams.get("format") ?? "md";
  const format = isBoardMemoFormat(rawFormat) ? rawFormat : "md";
  const rawStage = searchParams.get("stage");
  const stage: StartupVariantMode | null = rawStage && isStartupVariantMode(rawStage) ? rawStage : null;
  const rawRunway = searchParams.get("runway");
  const runway: RunwayBand | null = rawRunway && isRunwayBand(rawRunway) ? rawRunway : null;
  const whiteLabel = searchParams.get("whiteLabel") === "1" || searchParams.get("whiteLabel") === "true";
  const brandLabel = searchParams.get("brand")?.trim().slice(0, 60) || undefined;

  const snapshot = await loadExportSnapshot();
  if (!snapshot) {
    return new NextResponse("Operating snapshot unavailable", { status: 503 });
  }

  const slide = buildExportSlidePayload(snapshot, stage, request.nextUrl.origin);
  const memoInput = {
    recordDate: snapshot.recordDate,
    slots: {
      actionNow: slide.actionNow,
      pauseIf: slide.pauseIf,
      callChangesIf: slide.callChangesIf,
      whatChanged: snapshot.weeklyCall.currentCall,
    },
    regime: snapshot.assessment.regime,
    scores: {
      tightness: snapshot.assessment.scores.tightness,
      riskAppetite: snapshot.assessment.scores.riskAppetite,
    },
    thresholds: snapshot.assessment.thresholds,
    stage,
    runway,
    whiteLabel,
    brandLabel,
  };

  const fileName = boardMemoFileName(snapshot.recordDate, format, whiteLabel);
  if (format === "pdf") {
    const bytes = await buildBoardPreReadMemoPdf(memoInput);
    const body = new Uint8Array(bytes).buffer;
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": BOARD_MEMO_FORMATS.pdf.contentType,
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  }

  const markdown = buildBoardPreReadMemoMarkdown(memoInput);
  return new NextResponse(markdown, {
    status: 200,
    headers: {
      "Content-Type": BOARD_MEMO_FORMATS.md.contentType,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
