import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { TermDefinitionLayer } from "../../../app/components/ui/definedTerm";

const tokens = readFileSync("app/styles/tokens.css", "utf8");
const controls = readFileSync("app/styles/controls.css", "utf8");
const feedback = readFileSync("app/styles/feedback.css", "utf8");
const masthead = readFileSync("app/styles/masthead.css", "utf8");
const layoutEffects = readFileSync("app/styles/layout-effects.css", "utf8");
const recordBand = readFileSync("app/styles/record-band.css", "utf8");

describe("motion tokens remain valid CSS durations", () => {
  it("defines --transition-press, --transition-fast, and --transition-base as pure durations without embedded easing", () => {
    for (const token of ["--transition-press", "--transition-fast", "--transition-base"]) {
      const match = tokens.match(new RegExp(`${token}:\\s*([^;]+);`));
      const value = match?.[1]?.trim();
      assert.ok(value, `${token} is defined in tokens.css`);
      assert.match(
        value,
        /^\d+ms$/,
        `${token} must be a duration alone (got "${value}") so var(${token}) var(--ease-out) stays valid CSS`,
      );
    }
    assert.match(tokens, /--ease-out:\s*cubic-bezier\(/);
    assert.match(tokens, /--ease-in:\s*cubic-bezier\(/);
  });
});

describe("compositor-only shimmer and disclosure reveals", () => {
  it("animates the loading shimmer via GPU transform, never background-position", () => {
    const shimmerAt = feedback.indexOf("@keyframes weather-shimmer");
    assert.ok(shimmerAt >= 0, "weather-shimmer keyframes exist");
    const shimmerBlock = feedback.slice(shimmerAt, feedback.indexOf("}", feedback.indexOf("}", shimmerAt) + 1) + 1);
    assert.match(shimmerBlock, /transform:\s*translate3d\(/);
    assert.doesNotMatch(shimmerBlock, /background-position/);
    assert.doesNotMatch(feedback, /will-change:\s*background-position/);
  });

  it("reveals disclosure bodies inside reduced-motion opt-in without affecting SSR-open record band or screenshot mode", () => {
    assert.match(
      controls,
      /html:not\(\[data-screenshot="true"\]\) details:not\(\.record-band-details\)\[open\] > :not\(summary\)/,
    );
    assert.match(controls, /@starting-style/);
  });

  it("fades the record-band reading card without adding easing to cursor tracking", () => {
    assert.match(recordBand, /\.record-band-reading:not\(\[hidden\]\)\s*\{[^}]*transition:\s*opacity 120ms var\(--ease-out\)/);
    assert.doesNotMatch(recordBand, /\.record-band-reading[^{]*\{[^}]*transition:[^;]*(?:left|transform)/);
  });
});

describe("top-layer popovers follow discrete transition and asymmetric exit rules", () => {
  it("keeps allow-discrete out of transition shorthands across stylesheets", () => {
    for (const [name, css] of [
      ["masthead.css", masthead],
      ["feedback.css", feedback],
    ] as const) {
      assert.doesNotMatch(
        css,
        /transition:\s*[^;]*allow-discrete/,
        `${name} must declare transition-behavior: allow-discrete separately from the transition shorthand`,
      );
      assert.match(css, /transition-behavior:\s*allow-discrete;/, `${name} declares separate transition-behavior: allow-discrete`);
    }
  });

  it("animates native term-definition popovers into and out of the top layer with faster exits", () => {
    const html = renderToStaticMarkup(createElement(TermDefinitionLayer));
    assert.match(html, /<dialog[^>]*popover="auto"[^>]*class="weather-term-popover /);
    assert.match(feedback, /\[popover\]\.weather-term-popover:is\(:popover-open, \.\\:popover-open\)/);
    assert.match(feedback, /\[popover\]\.weather-term-popover::backdrop/);
    assert.match(feedback, /opacity 120ms var\(--ease-in\)/);
    assert.match(feedback, /opacity 180ms var\(--ease-out\)/);
    assert.match(feedback, /overlay 180ms/);
  });

  it("uses quicker exits than entrances on masthead navigation popovers", () => {
    assert.match(masthead, /opacity 110ms var\(--ease-in\)/);
    assert.match(masthead, /opacity 160ms var\(--ease-out\)/);
  });
});

describe("deterministic headless screenshot freeze", () => {
  it("freezes animations and transitions under html[data-screenshot='true']", () => {
    assert.match(layoutEffects, /html\[data-screenshot="true"\] \*/);
    assert.match(layoutEffects, /animation-duration:\s*0\.01ms !important;/);
    assert.match(layoutEffects, /transition-duration:\s*0\.01ms !important;/);
  });
});
