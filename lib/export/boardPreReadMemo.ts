/**
 * Structured 2-page Board Pre-Read Memo (Markdown and PDF), rendered from the
 * canonical BriefDocument + bounded decision rules + optional stage/runway/white-label options.
 */
import { getRegimePublicLabel } from "../regimePresentation";
import {
  buildCanonicalBoundedDecisionRules,
  formatStandingRuleTriplet,
  type StartupVariantMode,
} from "../report/decisions/boundedDecisionRules";
import { DEFAULT_THRESHOLDS, type RegimeKey } from "../regimeEngineCore";
import { runwayBandPhrase, type RunwayBand } from "../report/company/operatorRunway";
import { DECISION_CONTRACT_LABELS } from "../report/wording/reportCopy";

type BoardPreReadMemoInput = {
  recordDate: string;
  slots: {
    actionNow: string;
    pauseIf: string;
    callChangesIf: string;
    whatChanged: string;
  };
  regime: RegimeKey;
  scores: { tightness: number; riskAppetite: number };
  thresholds?: { tightnessRegime: number; riskAppetiteRegime: number };
  stage?: StartupVariantMode | null;
  runway?: RunwayBand | null;
  whiteLabel?: boolean;
  brandLabel?: string;
};

export const BOARD_MEMO_FORMATS = {
  md: { contentType: "text/markdown; charset=utf-8", extension: "md" },
  pdf: { contentType: "application/pdf", extension: "pdf" },
} as const;

type BoardMemoFormat = keyof typeof BOARD_MEMO_FORMATS;

export const isBoardMemoFormat = (value: string | null | undefined): value is BoardMemoFormat =>
  value === "md" || value === "pdf";

export const boardMemoFileName = (recordDate: string, format: BoardMemoFormat, whiteLabel?: boolean): string => {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(recordDate) ? recordDate : "current";
  return `${whiteLabel ? "board-pre-read-memo" : "whether-board-pre-read"}-${safeDate}.${BOARD_MEMO_FORMATS[format].extension}`;
};

const toWinAnsi = (text: string) =>
  text
    .replace(/→/g, "->")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/−/g, "-")
    .replace(/[^ -~ -ÿ–—‘’“”•…€™]/g, "");

export const buildBoardPreReadMemoMarkdown = (input: BoardPreReadMemoInput): string => {
  const { recordDate, slots, regime, scores, thresholds = DEFAULT_THRESHOLDS, stage, runway, whiteLabel, brandLabel } = input;
  const headerBrand = whiteLabel ? (brandLabel?.trim() || "Board Pre-Read") : "Whether";
  const conditionLabel = getRegimePublicLabel(regime);
  const rules = buildCanonicalBoundedDecisionRules({
    regime,
    thresholds,
    scores,
  }).map((rule) => ({ area: rule.area, ...formatStandingRuleTriplet(rule) }));

  const calibrationParts = [
    stage ? `Stage: ${stage}` : null,
    runway ? `Runway: ${runwayBandPhrase(runway)}` : null,
  ].filter(Boolean);

  const lines = [
    `# ${headerBrand} — Board Pre-Read Memo`,
    "",
    `**Reading date:** ${recordDate} · **Conditions:** ${conditionLabel} (${regime}) · **Funding pressure:** ${scores.tightness}/100 · **Risk appetite:** ${scores.riskAppetite}/100`,
    ...(calibrationParts.length > 0 ? [`**Calibration:** ${calibrationParts.join(" · ")}`] : []),
    "",
    "---",
    "",
    "## Page 1 — This week's guidance",
    "",
    `### ${DECISION_CONTRACT_LABELS.action.actionNow}`,
    slots.actionNow,
    "",
    `### ${DECISION_CONTRACT_LABELS.threshold.pauseIf}`,
    slots.pauseIf,
    "",
    `### ${DECISION_CONTRACT_LABELS.watch.postureFlips}`,
    slots.callChangesIf,
    "",
    `### What changed this week`,
    slots.whatChanged,
    "",
    "---",
    "",
    "## Page 2 — Rules by area",
    "",
    ...rules.flatMap((rule) => [
      `### ${rule.area}`,
      `- **${DECISION_CONTRACT_LABELS.action.actionNow}:** ${rule.action}`,
      `- **${DECISION_CONTRACT_LABELS.threshold.pauseIf}:** ${rule.threshold}`,
      `- **${DECISION_CONTRACT_LABELS.reversal.resumeWhen}:** ${rule.reverse}`,
      "",
    ]),
    "### Board discussion prompts",
    "1. Which of our current hiring, spending or product plans cross a pause line above?",
    "2. If conditions stay here for two quarters, what month do we run out of cash, and when do we start raising?",
    "3. What could we approve now and still undo, ready for the week a restart line is met?",
    "",
    "---",
    whiteLabel
      ? `*Data provenance: public U.S. Treasury & FRED market series (${recordDate}). Informational operating guidance, not financial advice.*`
      : `*Source: Whether (${recordDate}) · https://whether.work · Public U.S. Treasury & FRED series. Informational operating guidance, not financial advice.*`,
  ];

  return lines.join("\n");
};

export const buildBoardPreReadMemoPdf = async (input: BoardPreReadMemoInput): Promise<Uint8Array> => {
  const { PDFDocument, StandardFonts, rgb } = await import("@cantoo/pdf-lib");
  const { recordDate, slots, regime, scores, thresholds = DEFAULT_THRESHOLDS, stage, runway, whiteLabel, brandLabel } = input;
  const pdf = await PDFDocument.create();
  const headerBrand = whiteLabel ? (brandLabel?.trim() || "Board Pre-Read") : "Whether";
  pdf.setTitle(`${headerBrand} — Board Pre-Read Memo (${recordDate})`);
  pdf.setAuthor(whiteLabel ? (brandLabel?.trim() || "Operating Brief") : "Whether");

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 52;
  const contentWidth = pageWidth - margin * 2;
  const ink = rgb(0.08, 0.11, 0.1);
  const muted = rgb(0.32, 0.37, 0.35);
  const accent = rgb(0.55, 0.14, 0.12);

  const wrap = (text: string, font: typeof regular, size: number, maxWidth: number): string[] => {
    const words = toWinAnsi(text).split(/\s+/).filter(Boolean);
    const out: string[] = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || !current) {
        current = candidate;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current) out.push(current);
    return out;
  };

  // Page 1: Executive Call & Reversal Lines
  const p1 = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;
  const writeParagraph = (
    page: typeof p1,
    text: string,
    opts: { size?: number; font?: typeof regular; color?: typeof ink; gap?: number } = {},
  ) => {
    const size = opts.size ?? 10.5;
    const font = opts.font ?? regular;
    const color = opts.color ?? ink;
    const lines = wrap(text, font, size, contentWidth);
    for (const line of lines) {
      page.drawText(line, { x: margin, y, size, font, color });
      y -= size * 1.38;
    }
    y -= opts.gap ?? 8;
  };

  writeParagraph(p1, `${headerBrand.toUpperCase()} · BOARD PRE-READ MEMO (PAGE 1 OF 2)`, { size: 9, font: bold, color: muted, gap: 6 });
  writeParagraph(p1, `Weekly Operating Guidance — ${getRegimePublicLabel(regime)}`, { size: 20, font: bold, gap: 6 });
  const metaParts = [
    `Reading date: ${recordDate}`,
    `Funding pressure: ${scores.tightness}/100`,
    `Risk appetite: ${scores.riskAppetite}/100`,
    ...(stage ? [`Stage: ${stage}`] : []),
    ...(runway ? [`Runway: ${runwayBandPhrase(runway)}`] : []),
  ];
  writeParagraph(p1, metaParts.join("  ·  "), { size: 9.5, color: muted, gap: 18 });

  writeParagraph(p1, "1. ACTION NOW", { size: 10, font: bold, gap: 4 });
  writeParagraph(p1, slots.actionNow, { size: 12, font: bold, gap: 16 });

  writeParagraph(p1, "2. PAUSE IF", { size: 10, font: bold, color: accent, gap: 4 });
  writeParagraph(p1, slots.pauseIf, { size: 11, gap: 16 });

  writeParagraph(p1, "3. CONDITIONS CHANGE IF", { size: 10, font: bold, gap: 4 });
  writeParagraph(p1, slots.callChangesIf, { size: 11, gap: 16 });

  writeParagraph(p1, "4. WHAT CHANGED THIS WEEK", { size: 10, font: bold, gap: 4 });
  writeParagraph(p1, slots.whatChanged, { size: 10.5, color: muted, gap: 16 });

  // Page 2: Bounded Operating Rules by Area
  const p2 = pdf.addPage([pageWidth, pageHeight]);
  y = pageHeight - margin;
  writeParagraph(p2, `${headerBrand.toUpperCase()} · RULES BY AREA (PAGE 2 OF 2)`, { size: 9, font: bold, color: muted, gap: 6 });
  writeParagraph(p2, "When each area pauses and restarts", { size: 16, font: bold, gap: 14 });

  const rules = buildCanonicalBoundedDecisionRules({ regime, thresholds, scores }).map((rule) => ({
    area: rule.area,
    ...formatStandingRuleTriplet(rule),
  }));

  for (const rule of rules) {
    if (y < margin + 90) break;
    writeParagraph(p2, rule.area.toUpperCase(), { size: 10, font: bold, gap: 3 });
    writeParagraph(p2, `${DECISION_CONTRACT_LABELS.action.actionNow}: ${rule.action}`, { size: 9.5, gap: 2 });
    writeParagraph(p2, `${DECISION_CONTRACT_LABELS.threshold.pauseIf}: ${rule.threshold}`, { size: 9.5, color: accent, gap: 2 });
    writeParagraph(p2, `${DECISION_CONTRACT_LABELS.reversal.resumeWhen}: ${rule.reverse}`, { size: 9.5, color: muted, gap: 10 });
  }

  const footerText = whiteLabel
    ? `Public U.S. Treasury & FRED market series (${recordDate}). Informational operating guidance, not financial advice.`
    : `Whether (${recordDate}) · whether.work · Public U.S. Treasury & FRED series. Not financial advice.`;
  p2.drawText(toWinAnsi(footerText), { x: margin, y: margin - 14, size: 8, font: regular, color: muted });

  return pdf.save();
};
