import type { CSSProperties, ReactElement } from "react";
import type { RegimeKey } from "../../../lib/regimeEngine";
import { getRegimePublicLabel } from "../../../lib/regimePresentation";
import { CARD_PAPER, GlyphMotif, OG_FONT_BODY, OG_FONT_DISPLAY, cardSky } from "./ogTheme";

/**
 * The social card for an answer page.
 *
 * Answers used to unfurl through the shared `solutions` lens, whose right-hand
 * panel is three fixed lines — "SOLUTIONS LENS / Decision support / Turn
 * climate calls into role-based operating guardrails for teams" — on every
 * card. An answer page is a question with a dated call, and neither half of
 * that appeared: the panel said the same thing for "Should startups raise
 * capital now?" as for "When should startups cut burn?".
 *
 * Here both columns carry the page. The question leads, its own short answer
 * sits under it, and the panel carries this week's call and the action it
 * implies — the two lines someone scrolling a channel needs to decide whether
 * to open the link.
 *
 * It opens on the week's sky, as the page does (2026-12-22), with the call on a sheet
 * of paper that names the condition in words. A card with no condition (a stale
 * reading, an older cached URL) is the plain paper.
 */
const frameStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  width: "100%",
  height: "100%",
  padding: "60px 64px",
  fontFamily: `${OG_FONT_BODY}, ui-sans-serif, system-ui, sans-serif`,
};

export const renderAnswerOgImage = ({
  question,
  shortAnswer,
  call,
  action,
  kicker,
  regime,
}: {
  question: string;
  shortAnswer: string;
  call: string;
  action: string;
  kicker: string;
  regime?: RegimeKey;
}): ReactElement => {
  const ground = regime ? cardSky(regime) : { ground: CARD_PAPER.ground, ink: CARD_PAPER.text, muted: CARD_PAPER.muted };
  return (
    <div style={{ ...frameStyle, background: ground.ground, color: ground.ink }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <GlyphMotif tone={ground.ink} size={34} />
        <div style={{ display: "flex", fontSize: 24, fontWeight: 600, letterSpacing: "0.16em", color: ground.muted }}>
          OPERATOR ANSWER
        </div>
      </div>

      <div style={{ display: "flex", height: 3, background: ground.ink, marginTop: 20 }} />

      <div style={{ display: "flex", flex: 1, gap: 40, marginTop: 36 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 54, fontWeight: 700, lineHeight: 1.08, fontFamily: `${OG_FONT_DISPLAY}, ui-sans-serif, system-ui, sans-serif`, color: ground.ink }}>
            {question}
          </div>
          <div style={{ display: "flex", fontSize: 27, lineHeight: 1.35, color: ground.ink, marginTop: 22 }}>
            {shortAnswer}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 380,
            padding: "28px 30px",
            borderRadius: 4,
            border: `1px solid ${CARD_PAPER.border}`,
            background: CARD_PAPER.panel,
          }}
        >
          <div style={{ display: "flex", fontSize: 20, fontWeight: 600, letterSpacing: "0.12em", color: CARD_PAPER.muted }}>
            {regime ? `THIS WEEK · ${getRegimePublicLabel(regime).toUpperCase()}` : "THIS WEEK"}
          </div>
          <div style={{ display: "flex", fontSize: call.length > 100 ? 23 : call.length > 70 ? 25 : 28, fontWeight: 700, lineHeight: 1.2, color: CARD_PAPER.text, marginTop: 14 }}>
            {call}
          </div>
          <div style={{ display: "flex", fontSize: 21, lineHeight: 1.4, color: CARD_PAPER.muted, marginTop: 14 }}>
            {action}
          </div>
        </div>
      </div>

      <div style={{ display: "flex", fontSize: 22, color: ground.muted, marginTop: 28 }}>{kicker}</div>
    </div>
  );
};
