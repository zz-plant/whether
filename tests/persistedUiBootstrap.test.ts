import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "bun:test";

describe("persisted UI bootstrap", () => {
  it("boots theme and dismissed orientation before hydration", () => {
    const layoutSource = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
    const homeFlowSource = readFileSync(new URL("../app/styles/home-flow.css", import.meta.url), "utf8");

    // The keys come from the one registry, not literals retyped in the bootstrap.
    assert.match(layoutSource, /STORAGE_KEYS\.theme/);
    assert.match(layoutSource, /STORAGE_KEYS\.homeOrientationDismissed/);
    assert.match(layoutSource, /root\.dataset\.homeOrientationDismissed = dismissed \? "true" : "false"/);
    assert.match(layoutSource, /root\.dataset\.homeReturning = seenBefore \? "true" : "false"/);
    // The rule that consumes the dismissed flag lives in CSS now, not an injected style.
    assert.match(homeFlowSource, /html\[data-home-orientation-dismissed="true"\]\s*\[data-weather-first-run-orientation="true"\]/);
  });

  it("does not bootstrap a display mode nothing styles", () => {
    const layoutSource = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");

    // The removed script wrote `data-display-mode` and `data-display-preference`,
    // which no stylesheet in the repo has ever selected on. Reintroducing the
    // writer without the reader is the failure this pins.
    assert.doesNotMatch(layoutSource, /displayMode|displayPreference/);
  });
});
