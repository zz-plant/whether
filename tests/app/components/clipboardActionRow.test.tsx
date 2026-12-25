import assert from "node:assert/strict";
import { describe, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ClipboardActionRow } from "../../../app/components/clipboardActionRow";

const buttonClass = (buttonVariant: "button" | "primary" | "pill") => {
  const markup = renderToStaticMarkup(
    createElement(ClipboardActionRow, { label: "Copy", state: "idle", onClick: () => {}, buttonVariant }),
  );
  return /<button[^>]*class="([^"]*)"/.exec(markup)?.[1] ?? "";
};

describe("ClipboardActionRow", () => {
  /* `text-slate-*` is ink on the light theme and the primary button is filled with that ink,
     so any slate text class on it, in any state, hides the label. */
  it("leaves the primary button's label colour to its own class in every state", () => {
    assert.match(buttonClass("primary"), /\bweather-button-primary\b/);
    assert.doesNotMatch(buttonClass("primary"), /text-slate-/);
  });

  it("keeps the hover ink on the outlined buttons", () => {
    assert.match(buttonClass("button"), /hover:text-slate-100/);
    assert.match(buttonClass("pill"), /hover:text-slate-100/);
  });
});
