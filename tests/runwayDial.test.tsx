import assert from "node:assert/strict";
import { describe, it, mock } from "bun:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { RunwayConditionedNotes } from "../app/components/RunwayConditionedNotes";
import * as nextNavigation from "next/navigation";

const mockAny: any = mock;

/* The notes read the app router; renderToStaticMarkup mounts none. Installed
   here so the file answers for its own dependencies rather than passing on
   another suite's ordering luck. */
mockAny.module("next/navigation", () => ({
  ...nextNavigation,
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
}));

/*
 * Server-rendered, so no band and no figure: what every reader sees before
 * hydration and what a reader who has not chosen sees after it.
 */
describe("runway notes on the homepage", () => {
  it("print nothing until a runway is chosen, under the one control that chooses it", () => {
    /* They carried a four-band picker of their own, then a line sending the reader to the
       control; they sit under it now (`CompanyCalibration`), which says what the default is. */
    assert.equal(renderToStaticMarkup(<RunwayConditionedNotes regime="DEFENSIVE" />), "");
    assert.match(readFileSync("app/page.tsx", "utf8"), /runwayNotes=\{<RunwayConditionedNotes /);
  });
});
