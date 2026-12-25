import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, it } from "bun:test";
import RootLayout from "../../app/layout";
import { activationLastWeekStorageKey } from "../../lib/activationFunnel";
import { STORAGE_KEYS } from "../../lib/storage/keys";
import { mountRouter, renderToHtml } from "../fixtures/renderPage";

mountRouter();

/** Runs the scripts the layout's head serves, as a browser would before the page paints, and returns what they set on <html>. */
const boot = async (stored: Record<string, string>, prefersDark = false): Promise<Record<string, string>> => {
  const page = await renderToHtml(RootLayout({ children: null }));
  const root = { dataset: {}, style: {} };
  const context = {
    document: { documentElement: root },
    window: {
      localStorage: { getItem: (key: string) => stored[key] ?? null },
      matchMedia: () => ({ matches: prefersDark }),
    },
  };
  const scripts = [...page.matchAll(/<script id="whether-[^"]*">([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length > 0 && page.indexOf("</head>") > (scripts.at(-1)?.index ?? Infinity), "the scripts run before the body");
  for (const [, code] of scripts) runInNewContext(code ?? "", context);
  return { ...root.dataset, ...root.style };
};

describe("persisted UI bootstrap", () => {
  it("boots theme and dismissed orientation before hydration", async () => {
    assert.deepEqual(await boot({}), { theme: "light", colorScheme: "light", homeOrientationDismissed: "false", homeReturning: "false" });
    assert.equal((await boot({}, true)).theme, "dark", "the device setting picks when nothing is stored");
    // The keys are the registry's, so what a control stores is what the next page boots.
    const returning = await boot({ [STORAGE_KEYS.theme]: "light", [STORAGE_KEYS.homeOrientationDismissed]: "1", [activationLastWeekStorageKey]: "2026-12-21" }, true);
    assert.deepEqual(returning, { theme: "light", colorScheme: "light", homeOrientationDismissed: "true", homeReturning: "true" });

    // The rule that consumes the dismissed flag lives in CSS now, not an injected style.
    const homeFlowSource = readFileSync(new URL("../../app/styles/home-flow.css", import.meta.url), "utf8");
    assert.match(homeFlowSource, /html\[data-home-orientation-dismissed="true"\]\s*\[data-weather-first-run-orientation="true"\]/);
  });

  it("does not bootstrap a display mode nothing styles", async () => {
    // The removed script wrote `data-display-mode` and `data-display-preference`,
    // which no stylesheet in the repo has ever selected on. Reintroducing the
    // writer without the reader is the failure this pins.
    assert.deepEqual(Object.keys(await boot({})).sort(), ["colorScheme", "homeOrientationDismissed", "homeReturning", "theme"]);
  });
});
