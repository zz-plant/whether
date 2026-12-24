import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";

import { DecisionHero } from "../../../../app/components/DecisionHero";
import { isLightField } from "../../../../lib/report/history/recordBandCodec";
import type { RegimeKey } from "../../../../lib/types";

/*
 * The Forecast visual world (2026-11-12; .impeccable/surfaces/app-page-tsx.md).
 *
 * The homepage's first screen is a sky tinted by the week's condition, edge to edge, with
 * the two scores as type at its foot (2026-12-22); cards and buttons carry a layered depth. The
 * palette and the two voices are the token layer itself (tokens.css, fonts.css), held by
 * tests/app/styles/regimeColourContract.test.tsx and tests/app/styles/fontAssets.test.ts. These hold the sky:
 * where it is drawn, what is on it, and that every condition has one in both themes that the
 * text can be read on. What the sky draws from the scores is tests/lib/report/home/skyWeather.test.tsx.
 */

const tokens = readFileSync("app/styles/tokens.css", "utf8");
const forecast = readFileSync("app/styles/forecast.css", "utf8");
const surfaces = readFileSync("app/styles/surfaces.css", "utf8");
const controls = readFileSync("app/styles/controls.css", "utf8");
const globals = readFileSync("app/globals.css", "utf8");

const REGIMES: readonly RegimeKey[] = ["EXPANSION", "DEFENSIVE", "VOLATILE", "SCARCITY"];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* Every rule whose selector is exactly this, at the start of a line, run together: the
   sky's tokens share their selectors with the regime map's. */
const ruleBody = (css: string, selector: string) => {
  const bodies = [...css.matchAll(new RegExp(`^${escape(selector)} \\{([^}]*)\\}`, "gm"))].map((match) => match[1] ?? "");
  assert.ok(bodies.length > 0, `${selector} has a rule`);
  return bodies.join("\n");
};

const declarations = (body: string) =>
  new Map([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((match) => [match[1] ?? "", (match[2] ?? "").trim()]));

/* WCAG 2 relative luminance and contrast, on #rrggbb. */
const luminance = (hex: string) => {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
};

const sky = (theme: "dark" | "light", regime: RegimeKey) => {
  const selector = theme === "light" ? `html[data-theme="light"] [data-regime="${regime}"]` : `[data-regime="${regime}"]`;
  const values = declarations(ruleBody(tokens, selector));
  const read = (name: string) => {
    const value = values.get(name);
    assert.ok(value && /^#[0-9a-f]{6}$/i.test(value), `${theme} ${regime} sets ${name} as a hex`);
    return value;
  };
  return { top: read("--regime-sky-top"), base: read("--regime-sky"), ink: read("--regime-sky-ink"), muted: read("--regime-sky-muted") };
};

describe("the sky is drawn where the hero has a margin", () => {
  const hero = (aside?: React.ReactNode) =>
    renderToStaticMarkup(<DecisionHero weeklyCall="Hold." regime="VOLATILE" skyScores={<dl data-test-scores />} notices={<p>archived</p>} skyNext={{ label: "4 of 5 areas are on hold", href: "#areas-this-week" }} aside={aside} />);

  it("puts the condition, the call and the two scores on the sky, and what qualifies them under it", () => {
    const html = hero(<p>the scores</p>);
    const skyAt = html.indexOf('<div class="weather-hero-sky" data-hero-sky="true">');
    assert.ok(skyAt >= 0, "the homepage hero draws the sky");
    assert.ok(skyAt < html.indexOf('id="weekly-call-title"'), "the guidance is on the sky");
    const order = ["archived", 'id="weekly-call-title"', "data-test-scores", "4 of 5 areas are on hold", "weather-hero-notes", "<aside"].map((mark) => html.indexOf(mark));
    assert.ok(order.every((at) => at > skyAt), "each part is drawn");
    assert.deepEqual(order, [...order].sort((a, b) => a - b), "a caveat, the call, the scores, the way down, then the notes");
    assert.match(html, /<aside class="weather-hero-aside [^"]*">(?:(?!<\/aside>)[\s\S])*<p>the scores<\/p>/, "the aside is one copy at every width");
  });

  it("fills the first screen edge to edge, and leaves a strip of the page under it", () => {
    const body = ruleBody(forecast, ".weather-hero-sky");
    assert.match(body, /margin-inline: calc\(50% - 50vw\)/);
    assert.match(body, /min-height: calc\(100svh - var\(--sky-peek/);
    assert.doesNotMatch(body, /^\s*(?:border|box-shadow|border-radius):/m, "the sky is no box");
  });

  it("draws nothing over the paper of a page with no margin", () => {
    assert.doesNotMatch(hero(), /weather-hero-sky|data-test-scores/);
  });
});

describe("every condition has a sky in both themes, and the text on it can be read", () => {
  for (const theme of ["dark", "light"] as const) {
    for (const regime of REGIMES) {
      it(`${theme} ${regime}: both inks clear 4.5:1 at both ends of the gradient`, () => {
        const { top, base, ink, muted } = sky(theme, regime);
        for (const ground of [top, base]) {
          assert.ok(contrast(ink, ground) >= 4.5, `${ink} on ${ground}: ${contrast(ink, ground).toFixed(2)}`);
          assert.ok(contrast(muted, ground) >= 4.5, `${muted} on ${ground}: ${contrast(muted, ground).toFixed(2)}`);
        }
      });
    }
  }

  it("on the light theme, a sky is light where its fill is, so Stormy is the one dark sky (as on the record band)", () => {
    for (const regime of REGIMES) {
      const { base, ink } = sky("light", regime);
      assert.equal(luminance(ink) < luminance(base), isLightField(regime), regime);
    }
  });

  it("falls back to the paper under no regime, so an unknown week draws no colour", () => {
    const fallback = declarations(ruleBody(tokens, ":root"));
    assert.equal(fallback.get("--regime-sky-top"), "var(--bg-panel)");
    assert.equal(fallback.get("--regime-sky"), "var(--bg-body)");
    assert.equal(fallback.get("--regime-sky-ink"), "var(--app-text)");
  });
});

describe("every page that reads the week opens on its sky (2026-12-22)", () => {
  const openings = [".weather-report-banner", ".weather-page-sky", ".weather-hero-card:not(:has(.weather-hero-sky))"];
  const opening = ruleBody(forecast, openings.join(",\n"));
  const values = declarations(opening);

  it("draws the three openings from the homepage sky's own tokens, in one rule", () => {
    assert.match(opening, /linear-gradient\(180deg, var\(--regime-sky-top\), var\(--regime-sky\)\)/);
    assert.match(opening, /var\(--regime-sky-motif, none\)/);
    assert.match(ruleBody(forecast, ".weather-hero-sky::before"), /background: var\(--regime-sky-motif\)/);
    for (const regime of REGIMES) {
      assert.match(ruleBody(forecast, `[data-regime="${regime}"]`), /--regime-sky-motif:/, `${regime} has a motif, so the sky reads in shape too`);
    }
  });

  it("changes every ink the homepage's sky changes, so nothing keeps a page ink on Stormy's dark sky", () => {
    for (const [name, value] of declarations(ruleBody(forecast, ".weather-hero-sky"))) {
      /* The living sky moves behind its small text, so it takes no muted ink; an opening is still. */
      if (name === "--app-text-muted") assert.deepEqual([value, values.get(name)], ["var(--regime-sky-ink)", "var(--regime-sky-muted)"]);
      else assert.equal(values.get(name), value, name);
    }
    assert.equal(values.get("--cta-fill"), "var(--regime-sky-ink)");
    assert.equal(values.get("--cta-ink"), "var(--regime-sky-top)");
  });
});

describe("a crossed line is a filled stamp, a close one an outline", () => {
  it("clears 4.5:1 for the stamp's label in both themes", () => {
    const fill = /--line-crossed-fill: light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)/.exec(tokens);
    const label = /--line-crossed-on-fill: (#[0-9a-f]{6})/.exec(tokens)?.[1];
    assert.ok(fill?.[1] && fill[2] && label);
    for (const ground of [fill[1], fill[2]]) {
      assert.ok(contrast(label, ground) >= 4.5, `${label} on ${ground}: ${contrast(label, ground).toFixed(2)}`);
    }
  });
});

describe("everything on the sky takes the sky's inks", () => {
  it("gives the condition's glyph and an earlier week's stamp the sky's ink, not their own condition's", () => {
    assert.match(forecast, /\.weather-hero-sky :is\(\.weather-tag-placard, \.weather-tag-placard \[data-regime\]\) \{\s*--regime-ink: var\(--app-text\);/);
  });

  it("loads after the tokens it reads", () => {
    assert.ok(globals.indexOf("forecast.css") > globals.indexOf("tokens.css"));
  });
});

describe("the sky cross-fades, and the record band reads out as a weather strip", () => {
  const band = readFileSync("app/components/recordBand.tsx", "utf8");
  const readout = readFileSync("app/components/recordBandReadout.tsx", "utf8");
  const bandCss = readFileSync("app/styles/record-band.css", "utf8");

  it("registers the sky's colours, so a change of condition interpolates instead of jumping", () => {
    for (const name of ["--regime-sky-top", "--regime-sky", "--regime-sky-ink", "--regime-sky-muted", "--regime-sky-cloud"]) {
      assert.match(tokens, new RegExp(`@property ${name} \\{ syntax: "<color>"; inherits: true;`), name);
      assert.match(forecast, new RegExp(`${name} 300ms var\\(--ease-out\\)`), `${name} cross-fades in 300ms`);
    }
    assert.match(forecast, /@media \(prefers-reduced-motion: reduce\) \{\s*\.weather-hero-sky \{ transition: none; \}/);
  });

  it("draws each field as a sky in its own condition, one gradient per condition", () => {
    assert.match(band, /<linearGradient key=\{regime\} id=\{`record-sky-\$\{regime\}`\} data-regime=\{regime\}/);
    assert.match(band, /style=\{\{ fill: `url\(#record-sky-\$\{run\.regime\}\)` \}\}/);
    assert.match(bandCss, /\.record-band-sky-base \{ stop-color: var\(--regime-accent\); \}/);
  });

  it("reads a month out as a card with the condition's glyph and the two scores as figures, hidden from assistive tech", () => {
    assert.match(band, /<div className="record-band-reading" data-record-band-reading aria-hidden="true" hidden>/);
    assert.match(band, /<ConditionIcon regime=\{regime\} \/>/);
    assert.match(band, /className="type-figure" data-reading-pressure/);
    assert.match(band, /className="type-figure" data-reading-risk/);
    assert.match(readout, /plate\.setAttribute\("aria-valuetext", text\)/, "the slider says the same in words");
    assert.match(bandCss, /\.record-band-reading \{[^}]*width: max-content;/, "the card keeps its own width wherever it sits");
  });

  it("tints the homepage's sky to the month while it is read, and gives it back when the reading ends", () => {
    assert.match(readout, /sky\(\)\?\.setAttribute\("data-regime", reading\.regime\)/);
    const clear = readout.slice(readout.indexOf("const clear = () => {"), readout.indexOf("};", readout.indexOf("const clear = () => {")));
    assert.match(clear, /sky\(\)\?\.removeAttribute\("data-regime"\)/);
    assert.match(clear, /card\.hidden = true/);
  });
});

describe("cards and buttons carry a layered depth", () => {
  const layers = (token: string) => {
    const start = tokens.indexOf(`${token}:`);
    assert.ok(start >= 0, `${token} is declared`);
    return tokens.slice(start + token.length + 1, tokens.indexOf(";", start)).split(/,\s*(?![^()]*\))/);
  };

  it("draws three layers, each offset downward, for a card and for a control", () => {
    for (const token of ["--elev-card", "--elev-control"]) {
      const stack = layers(token);
      assert.equal(stack.length, 3, token);
      for (const layer of stack) {
        assert.match(layer.trim(), /^0 calc\([1-9]\d* \* var\(--sh\)\)/, `${token}: no zero-offset layer (a glow), ${layer}`);
      }
    }
  });

  it("puts the card depth on the outermost surfaces and the control depth on buttons", () => {
    assert.match(ruleBody(surfaces, ".weather-surface"), /box-shadow: var\(--elev-card\)/);
    assert.match(ruleBody(controls, ".weather-button"), /box-shadow: var\(--elev-control\)/);
    assert.match(tokens, /--cta-shadow: var\(--elev-control\);\s*--cta-shadow-hover: var\(--elev-card\);/);
  });

  it("sets the notes under the sky as type, with no frame round the rail", () => {
    assert.doesNotMatch(forecast, /\.weather-hero-aside > div:first-child|\.weather-hero-sheet \{/);
    const html = renderToStaticMarkup(
      <DecisionHero
        weeklyCall="Hold."
        regime="SCARCITY"
        aside={<p>the scores</p>}
        reading={{ numbers: "Funding pressure 90.", whyHref: "#why-conditions" }}
      />,
    );
    assert.match(html, /class="weather-hero-sheet [^"]*"[^>]*><nav aria-label="Why this reading"/);
  });
});
