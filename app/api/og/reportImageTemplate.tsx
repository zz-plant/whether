import type { CSSProperties, ReactElement } from "react";
import type { HomeSharePreview } from "../../../lib/report/home/homeSharePreview";
import { DECISION_CONTRACT_LABELS } from "../../../lib/report/wording/reportCopy";
import { formatMarginStamp } from "../../../lib/report/wording/reportFormatting";
import { BeeScene } from "../../../lib/image/beeMascot";
import { SANS_EM, DISPLAY_EM, fitLines, wrappedLines } from "../../../lib/image/textFit";
import { CARD_PAPER, GlyphMotif, OG_FONT_BODY, OG_FONT_DISPLAY, OG_FONT_STAMP, cardSky } from "./ogTheme";

/*
 * The weekly card, drawn for the size it is seen at.
 *
 * A feed shows this at roughly 500px wide, so everything on it prints at about
 * 40% of its drawn size. It carried twelve boxes and chips with most labels at
 * 13–17px — about 6px in a feed — so the headline was the only readable thing
 * and the rest read as clutter: two trend chips saying the same thing
 * ("Deteriorating", "Worse than last week"), an audience chip, two raw yield
 * tiles and a freshness line with a UTC timestamp. What remains is what a
 * reader decides on: the conditions, the call, why, what moved, and what would
 * change it, with nothing smaller than 22px.
 *
 * It sits on the week's sky since 2026-11-17, and on the day sky since 2026-12-22,
 * the one the homepage opens on: until then it was the night sky, a dark card in front
 * of a light page. The condition is a word in the display voice and the two boxes are
 * sheets of paper on it, the way the homepage's first screen is built.
 * Until then it was the page colour under an 8px rule with the word in a ruled
 * box, and a Sunny week's unfurl and a Freezing week's were the same picture.
 */
const frameStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  width: "100%",
  height: "100%",
  padding: "44px 56px 38px",
  fontFamily: `${OG_FONT_BODY}, ui-sans-serif, system-ui, sans-serif`,
  position: "relative",
};

/*
 * The card's height budget. The canvas is 630px and nothing on it scrolls, and
 * satori cannot measure text, so a block that wraps further than planned does
 * not push the rest down — it draws over it. Until 2026-09-29 the headline
 * switched size at 70 characters, and the week that shipped a 69-character
 * call ("Conditions are tightening. Freeze new commitments and protect
 * runway.") set it at 62px, where it takes three lines, and its third line
 * sat on top of the sentence under it.
 *
 * So each variable block is sized by estimating its wrap, with the estimate
 * the brief card shares (`lib/image/textFit.ts`, which says why it errs high).
 */
const CONTENT_WIDTH = 1200 - 56 * 2;
/*
 * The bee in the week's pose (2026-12-08), on its day sky in the top-right corner,
 * level with the condition word. The condition, the headline and the sentence under
 * it set in the width left of it, so a long call wraps short of the picture rather
 * than under it; the boxes below keep the full width.
 */
const BEE_SIZE = 148;
/* Drawn round the picture in the sky's ink: its ground is the same day sky as the card's,
   a step out of phase, so without a frame it read as a faint smudge of a square. */
const BEE_BORDER = 3;
const BEE_GAP = 28;
const BEE_TOP = 44 + 32 + 26;
const TOP_TEXT_WIDTH = CONTENT_WIDTH - BEE_SIZE - BEE_GAP;
const BOX_TEXT_WIDTH = (CONTENT_WIDTH - 16) / 2 - 22 * 2 - 2;
/* The least air between the sentence under the headline and the boxes; the
   spacer between them takes whatever the budget leaves over. */
const BOX_ROW_GAP = 12;
/* What the rows other than the headline, the sentence under it and the boxes
   take: padding (44 + 38), the header row (32), the condition word and its margin
   (26 + 52), the gap above the boxes, and the source line and its margin
   (16 + 24). */
const VARIABLE_HEIGHT = 630 - (44 + 38) - 32 - (26 + 52) - BOX_ROW_GAP - (16 + 24);
const HEADLINE_SIZES = [62, 54, 48, 42] as const;
const BOX_VALUE_SIZES = [25, 22] as const;
const WHY_SIZE = 27;
const MAX_BOX_LINES = 3;
const MAX_WHY_LINES = 2;

type ReportCardLayout = {
  headlineSize: number;
  whyItMatters: string;
  boxValueSize: number;
  changeSummary: string;
  flipCondition: string;
};

/** Sizes and fits the card's variable blocks so their total stays inside the canvas. */
export const layoutReportCard = (
  preview: Pick<HomeSharePreview, "headline" | "whyItMatters" | "changeSummary" | "flipCondition">,
): ReportCardLayout => {
  const boxValueSize =
    BOX_VALUE_SIZES.find((size) =>
      [preview.changeSummary, preview.flipCondition].every(
        (text) => wrappedLines(text, size, BOX_TEXT_WIDTH, SANS_EM).length <= MAX_BOX_LINES,
      ),
    ) ?? BOX_VALUE_SIZES[BOX_VALUE_SIZES.length - 1];
  if (boxValueSize === undefined) {
    throw new Error("BOX_VALUE_SIZES must not be empty.");
  }
  const changeSummary = fitLines(preview.changeSummary, boxValueSize, BOX_TEXT_WIDTH, SANS_EM, MAX_BOX_LINES);
  const flipCondition = fitLines(preview.flipCondition, boxValueSize, BOX_TEXT_WIDTH, SANS_EM, MAX_BOX_LINES);
  const boxLines = Math.max(
    wrappedLines(changeSummary, boxValueSize, BOX_TEXT_WIDTH, SANS_EM).length,
    wrappedLines(flipCondition, boxValueSize, BOX_TEXT_WIDTH, SANS_EM).length,
  );
  /* Padding (18 + 18), the label (20px at 1.2) and the gap under it (8), a border (2). */
  const boxHeight = 36 + 24 + 8 + 2 + boxLines * boxValueSize * 1.3;

  const whyItMatters = fitLines(preview.whyItMatters, WHY_SIZE, TOP_TEXT_WIDTH, SANS_EM, MAX_WHY_LINES);
  const whyHeight = 14 + wrappedLines(whyItMatters, WHY_SIZE, TOP_TEXT_WIDTH, SANS_EM).length * WHY_SIZE * 1.3;

  const room = VARIABLE_HEIGHT - boxHeight - whyHeight;
  const headlineSize =
    HEADLINE_SIZES.find((size) => {
      const lines = wrappedLines(preview.headline, size, TOP_TEXT_WIDTH, DISPLAY_EM).length;
      return lines <= 3 && 18 + lines * size * 1.06 <= room;
    }) ?? HEADLINE_SIZES[HEADLINE_SIZES.length - 1];
  if (headlineSize === undefined) {
    throw new Error("HEADLINE_SIZES must not be empty.");
  }

  return { headlineSize, whyItMatters, boxValueSize, changeSummary, flipCondition };
};

const box = (label: string, value: string, valueSize: number, labelColor: string) => (
  <div
    style={{
      display: "flex",
      flexDirection: "column",
      flex: 1,
      gap: 8,
      padding: "18px 22px",
      borderRadius: 4,
      background: CARD_PAPER.panel,
      border: `1px solid ${CARD_PAPER.border}`,
    }}
  >
    <div style={{ display: "flex", fontSize: 20, fontWeight: 600, color: labelColor }}>{label}</div>
    <div style={{ display: "flex", fontSize: valueSize, lineHeight: 1.3, color: CARD_PAPER.secondary }}>{value}</div>
  </div>
);

export const renderReportOgImage = (preview: HomeSharePreview): ReactElement => {
  const sky = cardSky(preview.regime);
  /* The card travels furthest of anything the site makes; "MED" is the engine's code, not a word. */
  const confidence = formatMarginStamp(preview.confidenceLabel);
  const layout = layoutReportCard(preview);

  return (
    <div style={{ ...frameStyle, background: sky.ground, color: sky.ink }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <GlyphMotif tone={sky.ink} size={32} />
          <div style={{ display: "flex", fontSize: 22, fontWeight: 600, letterSpacing: "0.12em", color: sky.muted }}>
            {preview.eyebrow.toUpperCase()}
          </div>
        </div>
        {/* The week-ending Friday (`formatWeekEndingUTC`), not the record date: printed
            bare, a Monday card read "Sep 25" two days before it, which looked like a
            reading from the future. */}
        <div style={{ display: "flex", fontSize: 22, color: sky.muted }}>{`Week of ${preview.weekLabel}`}</div>
      </div>

      <div
        style={{ display: "flex", position: "absolute", top: BEE_TOP, right: 56, border: `${BEE_BORDER}px solid ${sky.ink}`, borderRadius: 4 }}
      >
        <BeeScene regime={preview.regime} size={BEE_SIZE - BEE_BORDER * 2} radius={2} decorative />
      </div>

      <div style={{ display: "flex", flexDirection: "column", width: TOP_TEXT_WIDTH }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 16, marginTop: 26 }}>
          {/* The condition as the first screen sets it: a word in the display voice, no box. */}
          <div
            style={{
              display: "flex",
              color: sky.ink,
              fontSize: 44,
              lineHeight: 1.16,
              fontWeight: 700,
              fontFamily: `${OG_FONT_STAMP}, ui-sans-serif, system-ui, sans-serif`,
              letterSpacing: "-0.02em",
            }}
          >
            {preview.statusLabel}
          </div>
          {/* Only when the card is not this week's live reading, and why. A caution, in
              the sky's ink as cautions on the homepage's sky are: the front red is a
              line's colour and falls under 4.5:1 on every day sky. */}
          {preview.contextLabel ? (
            <div style={{ display: "flex", fontSize: 22, fontWeight: 600, color: sky.ink }}>
              {preview.contextLabel}
            </div>
          ) : null}
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 18,
            fontSize: layout.headlineSize,
            lineHeight: 1.06,
            fontWeight: 700,
            fontFamily: `${OG_FONT_DISPLAY}, ui-sans-serif, system-ui, sans-serif`,
            letterSpacing: "-0.01em",
          }}
        >
          {preview.headline}
        </div>
        <div style={{ display: "flex", marginTop: 14, fontSize: WHY_SIZE, lineHeight: 1.3, color: sky.muted }}>
          {layout.whyItMatters}
        </div>
      </div>

      <div style={{ display: "flex", flex: 1 }} />

      <div style={{ display: "flex", gap: 16, marginTop: BOX_ROW_GAP }}>
        {box("What changed", layout.changeSummary, layout.boxValueSize, CARD_PAPER.muted)}
        {/* Neutral, as the site prints it: the line where the call changes is
            not a line crossed, so its label takes the ink rather
            than the front red (it was amber until 2026-10-09). */}
        {box(DECISION_CONTRACT_LABELS.watch.postureFlips, layout.flipCondition, layout.boxValueSize, CARD_PAPER.text)}
      </div>

      {/* Single expression on purpose: satori rejects a div holding mixed text
          and expression children unless it declares flex. */}
      <div style={{ display: "flex", marginTop: 16, fontSize: 20, color: sky.muted }}>
        {`${confidence} · Source: ${preview.sourceLabel}`}
      </div>
    </div>
  );
};
