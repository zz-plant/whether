import type { ReactElement } from "react";

/**
 * Shared visual identity for the OG image templates.
 *
 * The share card is the product artifact most people see first (Slack unfurl,
 * link preview), so it renders with the site's own faces and surfaces rather
 * than generic system type. Fonts and their family names both come from
 * lib/image/ogFonts.ts, which every generated image route shares.
 */
export { OG_FONT_BODY, OG_FONT_DISPLAY, OG_FONT_STAMP } from "../../../lib/image/ogFonts";

import { OG_BG_LIGHT, OG_SKY, OG_SKY_PAPER, ogSkyGround } from "../../../lib/image/ogTheme";
import type { RegimeKey } from "../../../lib/types";

/**
 * The cards' own surfaces: the light theme, which is what the link opens on.
 *
 * They were drawn in the night slate until 2026-12-22, so a shared link was a dark
 * card in front of a light page. `CARD_PAPER` is the page ground and the sheet on
 * it; `cardSky` is the opening sky a page that reads the week starts on, and a card
 * for such a page starts on it too. Stormy's sky is the one dark one, as on the site.
 */
export const CARD_PAPER = { ground: OG_BG_LIGHT, ...OG_SKY_PAPER.light } as const;

/** A condition's sky for a card: its ground and the two inks that read on it. */
export const cardSky = (regime: RegimeKey) => {
  const sky = OG_SKY.light[regime];
  return { ground: ogSkyGround(sky, CARD_PAPER.ground), ink: sky.ink, muted: sky.muted };
};

/**
 * The share cards' signature: a horizon line with rising strokes, tinted by
 * the card's accent, beside the wordmark or eyebrow. It is a brand mark and
 * names no condition; the site's conditions carry weather glyphs
 * (`REGIME_ICONS`), which these Satori templates do not draw.
 */
export const GlyphMotif = ({
  tone,
  horizon = tone,
  size = 36,
}: {
  tone: string;
  horizon?: string;
  size?: number;
}): ReactElement => (
  <svg width={size} height={size} viewBox="0 0 32 32">
    <line x1={4} y1={26} x2={28} y2={26} stroke={horizon} strokeWidth={2.4} strokeLinecap="round" />
    <line x1={6} y1={22} x2={11} y2={16} stroke={tone} strokeWidth={2.4} strokeLinecap="round" />
    <line x1={13} y1={19} x2={18} y2={12} stroke={tone} strokeWidth={2.4} strokeLinecap="round" />
    <line x1={20} y1={15} x2={25} y2={7} stroke={tone} strokeWidth={2.4} strokeLinecap="round" />
  </svg>
);
