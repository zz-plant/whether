/**
 * The palette for every surface that cannot read the CSS tokens: the generated
 * images (/api/og, /api/image/brief), the meeting slide, the board deck and the
 * emails. These first constants mirror the dark theme in app/styles/tokens.css,
 * Forecast's night slate (2026-11-12, .impeccable/surfaces/app-page-tsx.md); the
 * emails and the dark brief card still use them. The link-preview cards
 * (/api/og) are drawn in the light theme since 2026-12-22, like the slide and the
 * deck: `OG_BG_LIGHT`, `OG_SKY.light` and `OG_SKY_PAPER.light`, below. Every format
 * is set in the site's two voices (lib/image/ogFonts.ts).
 *
 * Colour means one of two things here, as on the site. A condition takes its
 * fill from REGIME_HEX_COLORS (lib/regimePhaseSpace.ts); a line takes its state,
 * the front red when crossed or close and the ink when clear. Labels, links and
 * actions are the ink.
 */
import type { RegimeKey } from "../types";

export const OG_BG = "#10141c";
export const OG_PANEL = "#161b26";
export const OG_BORDER = "rgba(232, 236, 244, 0.13)";
export const OG_BORDER_STRONG = "rgba(232, 236, 244, 0.20)";
/** OG_BORDER_STRONG as a solid colour on the panel, for formats that take no alpha (the slide, the deck). */
export const OG_RULE = "#40454f";
export const OG_TEXT = "#e8ecf4";
export const OG_TEXT_SECONDARY = "#b8c2d4";
export const OG_TEXT_MUTED = "#9aa8c0";
/** The action colour, which is the ink: a card's motif and eyebrow when it names no condition. */
export const OG_ACCENT = OG_TEXT;
/** A pause line crossed or close: the front red as text, as a mark, and as a box's fill. */
export const OG_LINE_CROSSED = "#f0666a";
export const OG_LINE_CROSSED_MARK = "#e5484d";
export const OG_LINE_CROSSED_BG = "#2a1719";

/**
 * Each condition as text on this ground: the dark theme's condition inks in
 * tokens.css (--color-condition-*-ink, Forecast since 2026-11-12), which clear
 * 8.2:1 on the panel. The fill (REGIME_HEX_COLORS) is for rules, borders and
 * bars; Stormy's fill is 2.4:1 here, legible as a 26px stamp but not as a
 * sentence.
 */
export const OG_CONDITION_INK: Record<RegimeKey, string> = {
  EXPANSION: "#f0c95a",
  DEFENSIVE: "#a9bdd1",
  VOLATILE: "#aab4ec",
  SCARCITY: "#a3d6fa",
};

/** The light theme's ground and condition inks (tokens.css `html[data-theme="light"]`), for the formats drawn in both themes. */
export const OG_BG_LIGHT = "#f6f8fb";

/**
 * The board slide, the deck files and the pasted slide block in the site's
 * light theme (2026-12-02): the paper sheet a reader crops from the page, not
 * the old dark dashboard. The card is white on the page ground, its rule a
 * hairline, and the pause line the front red the light theme uses.
 */
export const OG_SLIDE = {
  background: OG_BG_LIGHT,
  card: "#ffffff",
  rule: "#d5dae3",
  ink: "#0f1419",
  secondary: "#2a3442",
  muted: "#4a5568",
  crossed: "#b81f27",
} as const;

export const OG_CONDITION_INK_LIGHT: Record<RegimeKey, string> = {
  EXPANSION: "#765600",
  DEFENSIVE: "#46607a",
  VOLATILE: "#3d4880",
  SCARCITY: "#1a5e94",
};

/**
 * The homepage's sky on a card: the eight gradients and their inks, the same values as
 * `--regime-sky-top`, `--regime-sky`, `--regime-sky-ink` and `--regime-sky-muted` per
 * condition and theme in app/styles/tokens.css (tests/regimeColourContract.test.tsx holds
 * the two together). The weekly card and the brief card sit on it, so the picture that
 * leaves the site shows which weather it is before a word of it is read, as the first
 * screen does; their figures stand on a panel of paper (`OG_SKY_PAPER`).
 */
type OgSky = { top: string; base: string; ink: string; muted: string };

export const OG_SKY: Record<"dark" | "light", Record<RegimeKey, OgSky>> = {
  dark: {
    EXPANSION: { top: "#523d0e", base: "#342608", ink: "#faedd0", muted: "#d9c28e" },
    DEFENSIVE: { top: "#273545", base: "#19232f", ink: "#e6eef6", muted: "#aec0d4" },
    VOLATILE: { top: "#262f54", base: "#161c34", ink: "#edf0fa", muted: "#b4bfdc" },
    SCARCITY: { top: "#1a3856", base: "#102438", ink: "#e6f2ff", muted: "#a5c8e8" },
  },
  light: {
    EXPANSION: { top: "#fae08c", base: "#e8b133", ink: "#1b1404", muted: "#47350c" },
    DEFENSIVE: { top: "#c0ceda", base: "#97acc0", ink: "#0e1620", muted: "#26384b" },
    VOLATILE: { top: "#36426e", base: "#222a49", ink: "#eef2f9", muted: "#c4cde3" },
    SCARCITY: { top: "#cde6f8", base: "#9acbec", ink: "#0a1b34", muted: "#203f64" },
  },
};

/**
 * The paper a card's figures stand on, and its inks: the panel, text and crossed-line
 * roles of each theme in tokens.css. A line state is printed on the paper, never on the
 * sky: the front red is under 4.5:1 on every day sky (2.4:1 at the foot of Cloudy's).
 */
export const OG_SKY_PAPER = {
  dark: { panel: OG_PANEL, border: OG_BORDER_STRONG, text: OG_TEXT, secondary: OG_TEXT_SECONDARY, muted: OG_TEXT_MUTED, crossed: OG_LINE_CROSSED },
  light: { panel: "#ffffff", border: "rgba(15, 20, 25, 0.14)", text: "#0f1419", secondary: "#2a3442", muted: "#4a5568", crossed: "#b81f27" },
} as const;

/** A card's ground: the condition's sky, or the theme's plain ground for a reading that names none. */
export const ogSkyGround = (sky: OgSky | null, plain: string): string =>
  sky ? `linear-gradient(180deg, ${sky.top}, ${sky.base})` : plain;
